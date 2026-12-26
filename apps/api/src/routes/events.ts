import type { FastifyInstance } from "fastify";
import type { Event, Prisma } from "@prisma/client";
import {
  createEventSchema,
  createSeriesSchema,
  updateEventSchema,
  updateSeriesSchema,
} from "@teamplaner/shared";
import { DateTime } from "luxon";
import { prisma } from "../db.js";
import type { AppConfig } from "../env.js";
import { makeRequireAuth } from "../auth.js";
import { parseBody, requireTeamRole } from "../http.js";
import {
  backfillSeriesOccurrenceWeeks,
  computeOccurrenceForWeek,
  ensureRollingEventsForTeam,
  getEventResponseDeadline,
  materializeSeriesEvents,
  updateEventWithCurrentState,
} from "../series.js";
import { editSeries } from "../series-edit.js";

async function outsideSeriesEnd(tx: Prisma.TransactionClient, event: Event, startsAt: Date) {
  if (!event.seriesId) return false;
  const series = await tx.eventSeries.findUnique({
    where: { id: event.seriesId },
    select: { validUntil: true, timezone: true },
  });
  return !!series?.validUntil &&
    DateTime.fromJSDate(startsAt, { zone: series.timezone }).toISODate()! > series.validUntil;
}

function shareCalendarDay(startsAt: Date, endsAt: Date) {
  const zone = "Europe/Berlin";
  return DateTime.fromJSDate(startsAt, { zone }).hasSame(DateTime.fromJSDate(endsAt, { zone }), "day");
}

export async function registerEventRoutes(app: FastifyInstance, config: AppConfig) {
  const requireAuth = makeRequireAuth(config);

  app.get<{
    Params: { teamId: string };
    Querystring: { from?: string; to?: string; includePast?: string };
  }>("/teams/:teamId/events", { preHandler: requireAuth }, async (request, reply) => {
    const { teamId } = request.params;
    const membership = await requireTeamRole(request, reply, teamId);
    if (!membership) return;

    await ensureRollingEventsForTeam(teamId, config.rollingWeeks);

    const { from, to, includePast } = request.query;
    const where: {
      teamId: string;
      startsAt?: { gte?: Date; lte?: Date };
      endsAt?: { gte?: Date };
    } = { teamId };

    if (from || to) {
      where.startsAt = {};
      if (from) where.startsAt.gte = new Date(from);
      if (to) where.startsAt.lte = new Date(to);
    }

    const hasAdminDateRange = membership.role === "ADMIN" && (from || to);
    if (includePast !== "true" && !hasAdminDateRange) {
      // Default: events ending now or later (plus today's recent events within last 2 hours)
      where.endsAt = { gte: new Date(Date.now() - 2 * 60 * 60 * 1000) };
    }

    const [memberCount, events] = await Promise.all([
      prisma.membership.count({ where: { teamId } }),
      prisma.event.findMany({
        where,
        orderBy: { startsAt: "asc" },
        include: {
          attendances: {
            select: { userId: true, status: true, comment: true, updatedAt: true, isLate: true },
          },
          _count: {
            select: { guests: true },
          },
        },
      }),
    ]);

    const userId = request.authUser!.id;
    const enriched = events.map((ev) => {
      let yesCount = 0;
      let noCount = 0;
      let maybeCount = 0;
      let myAttendance: { status: string; comment: string | null; updatedAt: Date; isLate: boolean } | null = null;

      for (const att of ev.attendances) {
        if (att.status === "YES") yesCount++;
        else if (att.status === "NO") noCount++;
        else if (att.status === "MAYBE") maybeCount++;

        if (att.userId === userId) {
          myAttendance = {
            status: att.status,
            comment: att.comment,
            updatedAt: att.updatedAt,
            isLate: att.isLate,
          };
        }
      }

      const respondedCount = yesCount + noCount + maybeCount;
      const openCount = Math.max(0, memberCount - respondedCount);
      const guestCount = ev._count.guests;
      const totalConfirmed = yesCount + guestCount;

      return {
        id: ev.id,
        teamId: ev.teamId,
        seriesId: ev.seriesId,
        type: ev.type,
        title: ev.title,
        startsAt: ev.startsAt,
        endsAt: ev.endsAt,
        location: ev.location,
        description: ev.description,
        ...getEventResponseDeadline(ev),
        minParticipants: ev.minParticipants,
        cancelled: ev.cancelled,
        createdAt: ev.createdAt,
        counts: {
          yes: yesCount,
          no: noCount,
          maybe: maybeCount,
          open: openCount,
          guests: guestCount,
          totalConfirmed,
          memberCount,
        },
        belowMinParticipants:
          !ev.cancelled &&
          ev.minParticipants !== null &&
          totalConfirmed < ev.minParticipants,
        myAttendance,
      };
    });

    return { events: enriched };
  });

  app.post<{ Params: { teamId: string } }>(
    "/teams/:teamId/events",
    { preHandler: requireAuth },
    async (request, reply) => {
      const { teamId } = request.params;
      const membership = await requireTeamRole(request, reply, teamId, "ADMIN");
      if (!membership) return;

      const input = parseBody(createEventSchema, request.body, reply);
      if (!input) return;

      const startsAt = new Date(input.startsAt);
      const endsAt = new Date(input.endsAt);
      if (!shareCalendarDay(startsAt, endsAt)) {
        return reply.code(400).send({ error: "One-off events must start and end on the same day" });
      }

      const event = await prisma.event.create({
        data: {
          teamId,
          type: input.type,
          title: input.title,
          startsAt,
          endsAt,
          location: input.location ?? null,
          description: input.description ?? null,
          responseDeadline: input.responseDeadline ? new Date(input.responseDeadline) : null,
          minParticipants: input.minParticipants ?? null,
        },
      });

      return reply.code(201).send({ event: { ...event, ...getEventResponseDeadline(event) } });
    }
  );

  app.get<{ Params: { eventId: string } }>(
    "/events/:eventId",
    { preHandler: requireAuth },
    async (request, reply) => {
      const event = await prisma.event.findUnique({
        where: { id: request.params.eventId },
        include: {
          team: { select: { id: true, name: true, sport: true } },
          series: {
            select: {
              id: true,
              title: true,
              weekday: true,
              startTime: true,
              endTime: true,
              validFrom: true,
              validUntil: true,
            },
          },
        },
      });

      if (!event) {
        return reply.code(404).send({ error: "Event not found" });
      }

      const membership = await requireTeamRole(request, reply, event.teamId);
      if (!membership) return;

      return {
        event: { ...event, ...getEventResponseDeadline(event) },
        myRole: membership.role,
      };
    }
  );

  app.patch<{ Params: { eventId: string } }>(
    "/events/:eventId",
    { preHandler: requireAuth },
    async (request, reply) => {
      const existing = await prisma.event.findUnique({
        where: { id: request.params.eventId },
      });
      if (!existing) {
        return reply.code(404).send({ error: "Event not found" });
      }

      const membership = await requireTeamRole(request, reply, existing.teamId, "ADMIN");
      if (!membership) return;

      const input = parseBody(updateEventSchema, request.body, reply);
      if (!input) return;

      const result = await updateEventWithCurrentState(existing, async (tx, current) => {
        const nextStartsAt = input.startsAt ? new Date(input.startsAt) : current.startsAt;
        const nextEndsAt = input.endsAt ? new Date(input.endsAt) : current.endsAt;
        if (nextEndsAt <= nextStartsAt) {
          return { status: 400, error: "End time must be after start time" } as const;
        }
        const scheduleChanged = +nextStartsAt !== +current.startsAt || +nextEndsAt !== +current.endsAt;
        if (!current.seriesId && scheduleChanged && !shareCalendarDay(nextStartsAt, nextEndsAt)) {
          return { status: 400, error: "One-off events must start and end on the same day" } as const;
        }
        if (input.cancelled === false && current.cancelled &&
          await outsideSeriesEnd(tx, current, nextStartsAt)) {
          return { status: 409, error: "Extend the series to restore this event" } as const;
        }

        let scheduleOverride: boolean | undefined;
        if (current.seriesId && scheduleChanged) {
          const series = await tx.eventSeries.findUnique({ where: { id: current.seriesId } });
          if (series) {
            let week = current.occurrenceWeek;
            if (!week) {
              const relatedEvents = await tx.event.findMany({ where: { seriesId: series.id } });
              await backfillSeriesOccurrenceWeeks(tx, series, relatedEvents);
              const resolved = await tx.event.findUnique({ where: { id: current.id } });
              week = resolved?.occurrenceWeek ?? null;
            }
            const regular = week ? computeOccurrenceForWeek(series, week) : null;
            scheduleOverride = !regular ||
              +regular.startsAt !== +nextStartsAt || +regular.endsAt !== +nextEndsAt;
          }
        }

        const event = await tx.event.update({
          where: { id: current.id },
          data: {
            ...(input.type !== undefined ? { type: input.type } : {}),
            ...(input.title !== undefined ? { title: input.title } : {}),
            ...(input.startsAt !== undefined ? { startsAt: nextStartsAt } : {}),
            ...(input.endsAt !== undefined ? { endsAt: nextEndsAt } : {}),
            ...(scheduleOverride !== undefined ? { scheduleOverride } : {}),
            ...(input.location !== undefined ? { location: input.location } : {}),
            ...(input.description !== undefined ? { description: input.description } : {}),
            ...(current.responseDeadlineHours === null && input.responseDeadline !== undefined
              ? { responseDeadline: input.responseDeadline ? new Date(input.responseDeadline) : null }
              : {}),
            ...(input.minParticipants !== undefined ? { minParticipants: input.minParticipants } : {}),
            ...(input.cancelled !== undefined ? { cancelled: input.cancelled } : {}),
            ...(input.cancelled === false ? { cancelledBySeriesEnd: false } : {}),
          },
        });

        return { status: 200, event } as const;
      });
      if (!result) return reply.code(404).send({ error: "Event not found" });
      if (result.status !== 200) return reply.code(result.status).send({ error: result.error });
      return { event: { ...result.event, ...getEventResponseDeadline(result.event) } };
    }
  );

  app.post<{ Params: { eventId: string } }>(
    "/events/:eventId/cancel",
    { preHandler: requireAuth },
    async (request, reply) => {
      const existing = await prisma.event.findUnique({
        where: { id: request.params.eventId },
      });
      if (!existing) {
        return reply.code(404).send({ error: "Event not found" });
      }

      const membership = await requireTeamRole(request, reply, existing.teamId, "ADMIN");
      if (!membership) return;

      const body = (request.body as { cancelled?: boolean } | undefined) ?? {};
      const result = await updateEventWithCurrentState(existing, async (tx, current) => {
        const cancelled = typeof body.cancelled === "boolean" ? body.cancelled : !current.cancelled;
        if (!cancelled && current.cancelled && await outsideSeriesEnd(tx, current, current.startsAt)) {
          return { status: 409, error: "Extend the series to restore this event" } as const;
        }
        const event = await tx.event.update({
          where: { id: current.id },
          data: { cancelled, ...(!cancelled ? { cancelledBySeriesEnd: false } : {}) },
        });
        return { status: 200, event } as const;
      });
      if (!result) return reply.code(404).send({ error: "Event not found" });
      if (result.status !== 200) return reply.code(result.status).send({ error: result.error });
      return { event: { ...result.event, ...getEventResponseDeadline(result.event) } };
    }
  );

  app.get<{ Params: { teamId: string } }>(
    "/teams/:teamId/series",
    { preHandler: requireAuth },
    async (request, reply) => {
      const { teamId } = request.params;
      const membership = await requireTeamRole(request, reply, teamId);
      if (!membership) return;

      const series = await prisma.eventSeries.findMany({
        where: { teamId },
        orderBy: [{ weekday: "asc" }, { startTime: "asc" }],
      });

      return { series };
    }
  );

  app.post<{ Params: { teamId: string } }>(
    "/teams/:teamId/series",
    { preHandler: requireAuth },
    async (request, reply) => {
      const { teamId } = request.params;
      const membership = await requireTeamRole(request, reply, teamId, "ADMIN");
      if (!membership) return;

      const input = parseBody(createSeriesSchema, request.body, reply);
      if (!input) return;

      const series = await prisma.eventSeries.create({
        data: {
          teamId,
          title: input.title,
          type: input.type,
          weekday: input.weekday,
          startTime: input.startTime,
          endTime: input.endTime,
          location: input.location ?? null,
          description: input.description ?? null,
          minParticipants: input.minParticipants ?? null,
          responseDeadlineHours: input.responseDeadlineHours ?? null,
          validFrom: input.validFrom,
          validUntil: input.validUntil ?? null,
          timezone: input.timezone,
          createdById: request.authUser!.id,
        },
      });

      const createdCount = await materializeSeriesEvents(series.id, config.rollingWeeks);

      return reply.code(201).send({ series, materializedCount: createdCount });
    }
  );

  app.patch<{ Params: { seriesId: string } }>(
    "/series/:seriesId",
    { preHandler: requireAuth },
    async (request, reply) => {
      const existing = await prisma.eventSeries.findUnique({
        where: { id: request.params.seriesId },
      });
      if (!existing) {
        return reply.code(404).send({ error: "Event series not found" });
      }

      const membership = await requireTeamRole(request, reply, existing.teamId, "ADMIN");
      if (!membership) return;

      const input = parseBody(updateSeriesSchema, request.body, reply);
      if (!input) return;

      const result = await editSeries(existing.id, input, config.rollingWeeks);
      if (result.status === 409) {
        return reply.code(409).send({ error: result.error, conflicts: result.conflicts });
      }
      if (result.status !== 200) return reply.code(result.status).send({ error: result.error });
      return { series: result.series };
    }
  );

  app.get<{ Params: { eventId: string } }>(
    "/events/:eventId/ics",
    { preHandler: requireAuth },
    async (request, reply) => {
      const event = await prisma.event.findUnique({
        where: { id: request.params.eventId },
        include: { team: { select: { name: true } } },
      });
      if (!event) {
        return reply.code(404).send({ error: "Event not found" });
      }

      const membership = await requireTeamRole(request, reply, event.teamId);
      if (!membership) return;

      const fmt = (d: Date) =>
        DateTime.fromJSDate(d).toUTC().toFormat("yyyyMMdd'T'HHmmss'Z'");
      const escapeIcs = (s: string) =>
        s.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\n/g, "\\n");

      const lines = [
        "BEGIN:VCALENDAR",
        "VERSION:2.0",
        "PRODID:-//TeamPlaner//Volleyball Team Planner//EN",
        "BEGIN:VEVENT",
        `UID:${event.id}@teamplaner.local`,
        `DTSTAMP:${fmt(new Date())}`,
        `DTSTART:${fmt(event.startsAt)}`,
        `DTEND:${fmt(event.endsAt)}`,
        `SUMMARY:${escapeIcs(`[${event.team.name}] ${event.title}`)}`,
        ...(event.location ? [`LOCATION:${escapeIcs(event.location)}`] : []),
        ...(event.description ? [`DESCRIPTION:${escapeIcs(event.description)}`] : []),
        ...(event.cancelled ? ["STATUS:CANCELLED"] : ["STATUS:CONFIRMED"]),
        "END:VEVENT",
        "END:VCALENDAR",
      ];

      reply
        .header("Content-Type", "text/calendar; charset=utf-8")
        .header("Content-Disposition", `attachment; filename="event-${event.id}.ics"`)
        .send(lines.join("\r\n"));
    }
  );
}
