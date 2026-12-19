import type { FastifyInstance } from "fastify";
import { createGuestSchema, upsertAttendanceSchema, type PlayerPosition } from "@teamplaner/shared";
import { prisma } from "../db.js";
import type { AppConfig } from "../env.js";
import { makeRequireAuth } from "../auth.js";
import { parseBody, requireTeamRole } from "../http.js";
import { getEventResponseDeadline, updateEventWithCurrentState } from "../series.js";

export async function registerAttendanceRoutes(app: FastifyInstance, config: AppConfig) {
  const requireAuth = makeRequireAuth(config);

  app.put<{ Params: { eventId: string } }>(
    "/events/:eventId/attendance",
    { preHandler: requireAuth },
    async (request, reply) => {
      const event = await prisma.event.findUnique({
        where: { id: request.params.eventId },
      });
      if (!event) {
        return reply.code(404).send({ error: "Event not found" });
      }

      const membership = await requireTeamRole(request, reply, event.teamId);
      if (!membership) return;

      const result = await updateEventWithCurrentState(event, async (tx, current) => {
        if (current.cancelled) {
          return { error: "Cannot change attendance for a cancelled event" } as const;
        }

        const { responseDeadline, allowsLateResponses } = getEventResponseDeadline(current);
        const isLate = responseDeadline !== null && new Date() > responseDeadline;
        if (isLate && !allowsLateResponses) {
          return { error: "The response deadline for this event has passed" } as const;
        }

        const input = parseBody(upsertAttendanceSchema, request.body, reply);
        if (!input) return {};

        const userId = request.authUser!.id;
        const response = { status: input.status, comment: input.comment ?? null, isLate };
        const attendance = await tx.attendance.upsert({
          where: { eventId_userId: { eventId: current.id, userId } },
          create: { eventId: current.id, userId, ...response },
          update: response,
        });

        return { attendance };
      });

      if (!result) return reply.code(404).send({ error: "Event not found" });
      if (result.error) return reply.code(400).send({ error: result.error });
      if (result.attendance) return { attendance: result.attendance };
    }
  );

  app.get<{ Params: { eventId: string } }>(
    "/events/:eventId/attendance",
    { preHandler: requireAuth },
    async (request, reply) => {
      const event = await prisma.event.findUnique({
        where: { id: request.params.eventId },
      });
      if (!event) {
        return reply.code(404).send({ error: "Event not found" });
      }

      const membership = await requireTeamRole(request, reply, event.teamId);
      if (!membership) return;

      const [members, attendances, guests] = await Promise.all([
        prisma.membership.findMany({
          where: { teamId: event.teamId },
          include: {
            user: { select: { id: true, displayName: true, playerPosition: true } },
          },
          orderBy: { joinedAt: "asc" },
        }),
        prisma.attendance.findMany({
          where: { eventId: event.id },
          orderBy: { updatedAt: "asc" },
        }),
        prisma.guestPlayer.findMany({
          where: { eventId: event.id },
          include: {
            addedBy: { select: { id: true, displayName: true } },
          },
          orderBy: { createdAt: "asc" },
        }),
      ]);

      const attendanceMap = new Map(attendances.map((a) => [a.userId, a]));

      type Participant = {
        userId: string;
        displayName: string;
        playerPosition: PlayerPosition | null;
      };
      const yes: Array<Participant & {
        status: string;
        comment: string | null;
        updatedAt: Date;
        isLate: boolean;
      }> = [];
      const maybe: typeof yes = [];
      const no: typeof yes = [];
      const open: Array<Participant & { role: string }> = [];

      for (const member of members) {
        const att = attendanceMap.get(member.userId);
        const participant = {
          userId: member.user.id,
          displayName: member.user.displayName,
          playerPosition: member.user.playerPosition,
        };
        if (!att) {
          open.push({ ...participant, role: member.role });
        } else {
          const item = {
            ...participant,
            status: att.status,
            comment: att.comment,
            updatedAt: att.updatedAt,
            isLate: att.isLate,
          };
          if (att.status === "YES") yes.push(item);
          else if (att.status === "MAYBE") maybe.push(item);
          else no.push(item);
        }
      }

      return {
        yes,
        maybe,
        no,
        open,
        guests: guests.map((g) => ({
          id: g.id,
          eventId: g.eventId,
          name: g.name,
          note: g.note,
          addedById: g.addedById,
          addedByName: g.addedBy.displayName,
          createdAt: g.createdAt,
        })),
        counts: {
          yes: yes.length,
          maybe: maybe.length,
          no: no.length,
          open: open.length,
          guests: guests.length,
          totalConfirmed: yes.length + guests.length,
          memberCount: members.length,
        },
      };
    }
  );

  app.post<{ Params: { eventId: string } }>(
    "/events/:eventId/guests",
    { preHandler: requireAuth },
    async (request, reply) => {
      const event = await prisma.event.findUnique({
        where: { id: request.params.eventId },
      });
      if (!event) {
        return reply.code(404).send({ error: "Event not found" });
      }

      const membership = await requireTeamRole(request, reply, event.teamId);
      if (!membership) return;

      if (event.cancelled) {
        return reply.code(400).send({ error: "Cannot add guests to a cancelled event" });
      }

      const input = parseBody(createGuestSchema, request.body, reply);
      if (!input) return;

      const guest = await prisma.guestPlayer.create({
        data: {
          eventId: event.id,
          name: input.name,
          note: input.note ?? null,
          addedById: request.authUser!.id,
        },
        include: {
          addedBy: { select: { id: true, displayName: true } },
        },
      });

      return reply.code(201).send({
        guest: {
          id: guest.id,
          eventId: guest.eventId,
          name: guest.name,
          note: guest.note,
          addedById: guest.addedById,
          addedByName: guest.addedBy.displayName,
          createdAt: guest.createdAt,
        },
      });
    }
  );

  app.delete<{ Params: { eventId: string; guestId: string } }>(
    "/events/:eventId/guests/:guestId",
    { preHandler: requireAuth },
    async (request, reply) => {
      const { eventId, guestId } = request.params;
      const guest = await prisma.guestPlayer.findFirst({
        where: { id: guestId, eventId },
        include: { event: { select: { teamId: true } } },
      });

      if (!guest) {
        return reply.code(404).send({ error: "Guest player not found" });
      }

      const membership = await requireTeamRole(request, reply, guest.event.teamId);
      if (!membership) return;

      const isCreator = guest.addedById === request.authUser!.id;
      const isAdmin = membership.role === "ADMIN";
      if (!isCreator && !isAdmin) {
        return reply
          .code(403)
          .send({ error: "Only the member who added this guest or a team admin can remove them" });
      }

      await prisma.guestPlayer.delete({ where: { id: guest.id } });
      return { ok: true };
    }
  );
}
