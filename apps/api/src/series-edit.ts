import type { Models } from "./prisma/contract.d.js";
import type { Transaction } from "./db.js";
type Event = Omit<Models.Event, "attendances" | "guests" | "series" | "team">;
type EventSeries = Omit<Models.EventSeries, "events" | "team" | "createdBy">;
import type { UpdateSeriesInput } from "@teamplaner/shared";
import { DateTime } from "luxon";
import {
  backfillSeriesOccurrenceWeeks,
  computeOccurrenceForWeek,
  materializeSeriesEventsInTransaction,
  withSeriesTransaction,
} from "./series.js";

function localDate(date: Date, series: EventSeries) {
  return DateTime.fromJSDate(date, { zone: series.timezone });
}

function isOccurrenceWeek(value: string) {
  const date = DateTime.fromISO(value, { zone: "UTC" });
  return date.toISODate() === value && date.weekday === 1;
}

function occurrenceConflict(event: Event, series: EventSeries) {
  return {
    id: event.id,
    title: event.title,
    startsAt: event.startsAt,
    suggestedWeek: localDate(event.startsAt, series).startOf("week").toISODate(),
  };
}

function eventScheduleUpdate(event: Event, series: EventSeries, now: Date, moveDates: boolean) {
  const scheduled = moveDates && !event.scheduleOverride && event.occurrenceWeek
    ? computeOccurrenceForWeek(series, event.occurrenceWeek)
    : null;
  const startsAt = scheduled && scheduled.startsAt >= now &&
    localDate(scheduled.startsAt, series).toISODate()! >= series.validFrom
    ? scheduled.startsAt
    : event.startsAt;
  const endsAt = scheduled && startsAt === scheduled.startsAt ? scheduled.endsAt : event.endsAt;
  const date = localDate(startsAt, series).toISODate()!;
  const manuallyCancelled = event.cancelled && !event.cancelledBySeriesEnd;
  const cancelledBySeriesEnd = !manuallyCancelled && series.validUntil !== null && date > series.validUntil;
  const responseDeadline = event.responseDeadline
    ? new Date(event.responseDeadline.getTime() + startsAt.getTime() - event.startsAt.getTime())
    : null;

  return {
    startsAt,
    endsAt,
    responseDeadline,
    cancelled: manuallyCancelled || cancelledBySeriesEnd,
    cancelledBySeriesEnd,
  };
}

export function editSeries(
  seriesId: string,
  input: UpdateSeriesInput,
  rollingWeeks: number,
) {
  return withSeriesTransaction(async (tx) => {
    const existing = await tx.orm.EventSeries.where({ id: seriesId }).first();
    if (!existing) return { status: 404, error: "Event series not found" } as const;

    const { occurrenceWeeks = {}, ...fields } = input;
    const {
      title, type, location, description, minParticipants, responseDeadlineHours,
      weekday, startTime, endTime, validUntil,
    } = fields;
    const metadata = {
      ...(title !== undefined && title !== existing.title ? { title } : {}),
      ...(type !== undefined && type !== existing.type ? { type } : {}),
      ...(location !== undefined && location !== existing.location ? { location } : {}),
      ...(description !== undefined && description !== existing.description ? { description } : {}),
      ...(minParticipants !== undefined && minParticipants !== existing.minParticipants
        ? { minParticipants }
        : {}),
      ...(responseDeadlineHours !== undefined && responseDeadlineHours !== existing.responseDeadlineHours
        ? { responseDeadlineHours }
        : {}),
    };
    const next = {
      ...existing,
      weekday: weekday ?? existing.weekday,
      startTime: startTime ?? existing.startTime,
      endTime: endTime ?? existing.endTime,
      validUntil: validUntil === undefined ? existing.validUntil : validUntil,
    };
    if (next.endTime <= next.startTime) {
      return { status: 400, error: "End time must be after start time" } as const;
    }
    if (validUntil && (DateTime.fromISO(validUntil).toISODate() !== validUntil ||
      validUntil < existing.validFrom)) {
      return { status: 400, error: "Series end must be a valid date on or after the series start" } as const;
    }

    const datesChanged = next.weekday !== existing.weekday ||
      next.startTime !== existing.startTime || next.endTime !== existing.endTime;
    const scheduleChanged = datesChanged || next.validUntil !== existing.validUntil;
    const now = new Date();
    let events: Event[] = [];

    if (scheduleChanged) {
      const currentEvents = await tx.orm.Event.where({ seriesId }).all();
      const allEvents = await backfillSeriesOccurrenceWeeks(tx, existing, currentEvents);
      events = allEvents.filter((event) => event.startsAt >= now);
      const unassigned = events.filter((event) => !event.occurrenceWeek);
      const usedWeeks = new Set(allEvents.map((event) => event.occurrenceWeek).filter(Boolean));
      const firstWeek = DateTime.fromISO(existing.validFrom, { zone: existing.timezone })
        .startOf("week").toISODate()!;
      const conflicts = unassigned.flatMap((event) => {
        const week = occurrenceWeeks[event.id];
        if (week === null) return [];
        if (!week || !isOccurrenceWeek(week) || week < firstWeek || usedWeeks.has(week)) {
          return [occurrenceConflict(event, existing)];
        }
        usedWeeks.add(week);
        return [];
      });

      if (conflicts.length > 0) {
        return {
          status: 409,
          error: "Choose how to handle each listed event before changing the schedule.",
          conflicts,
        } as const;
      }

      const detachedIds = new Set<string>();
      for (const event of unassigned) {
        const week = occurrenceWeeks[event.id];
        if (week === null) {
          await tx.orm.Event.where({ id: event.id }).updateFirst({
              seriesId: null,
              responseDeadlineHours: null,
              scheduleOverride: false,
              cancelledBySeriesEnd: false,
          });
          detachedIds.add(event.id);
        } else {
          event.occurrenceWeek = week;
          event.scheduleOverride = true;
          await tx.orm.Event.where({ id: event.id }).updateFirst({ occurrenceWeek: week, scheduleOverride: true });
        }
      }
      events = events.filter((event) => !detachedIds.has(event.id));
    }

    const changes: Partial<Pick<EventSeries,
      "title" | "type" | "location" | "description" | "minParticipants" | "responseDeadlineHours" |
      "weekday" | "startTime" | "endTime" | "validUntil"
    >> = {
      ...metadata,
      ...(scheduleChanged
        ? {
            weekday: next.weekday,
            startTime: next.startTime,
            endTime: next.endTime,
            validUntil: next.validUntil,
          }
        : {}),
    };
    const series = Object.keys(changes).length
      ? await tx.orm.EventSeries.where({ id: seriesId }).updateFirst(changes)
      : existing;
    if (!series) return { status: 404, error: "Event series not found" } as const;

    if (Object.keys(metadata).length > 0) {
      await tx.orm.Event.where({ seriesId }).where((event) => event.startsAt.gte(now)).updateAll(metadata);
    }
    if (scheduleChanged) {
      for (const event of events) {
        await tx.orm.Event.where({ id: event.id }).updateFirst(eventScheduleUpdate(event, series, now, datesChanged));
      }
      await materializeSeriesEventsInTransaction(tx, seriesId, rollingWeeks, now);
    }

    return { status: 200, series } as const;
  });
}
