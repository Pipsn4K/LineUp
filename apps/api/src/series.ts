import type { Event, EventSeries, Prisma } from "@prisma/client";
import { DateTime } from "luxon";
import { prisma } from "./db.js";

type SeriesSchedule = Pick<EventSeries, "weekday" | "startTime" | "endTime" | "timezone">;
type SeriesEventSchedule = Pick<Event, "id" | "occurrenceWeek" | "scheduleOverride" | "startsAt" | "endsAt">;

interface SeriesOccurrence {
  occurrenceWeek: string; // Local Monday, YYYY-MM-DD
  startsAt: Date;
  endsAt: Date;
}

function localWeek(date: DateTime): string {
  return date.startOf("week").toFormat("yyyy-MM-dd");
}

function occurrenceDate(week: DateTime, weekday: number): DateTime {
  // Luxon starts the ISO week on Monday. The series uses 0 for Sunday.
  return week.plus({ days: (weekday + 6) % 7 });
}

export function seriesOccurrenceDate(week: string, weekday: number, timezone: string): DateTime {
  return occurrenceDate(DateTime.fromISO(week, { zone: timezone }), weekday);
}

function occurrenceOnDate(date: DateTime, schedule: SeriesSchedule): SeriesOccurrence | null {
  const [startHour, startMinute] = schedule.startTime.split(":").map(Number);
  const [endHour, endMinute] = schedule.endTime.split(":").map(Number);
  const startsAt = date.set({ hour: startHour, minute: startMinute });
  const endsAt = date.set({ hour: endHour, minute: endMinute });

  if (!startsAt.isValid || !endsAt.isValid || endsAt <= startsAt) return null;
  return { occurrenceWeek: localWeek(date), startsAt: startsAt.toJSDate(), endsAt: endsAt.toJSDate() };
}

export function computeOccurrenceForWeek(schedule: SeriesSchedule, week: string): SeriesOccurrence | null {
  return occurrenceOnDate(seriesOccurrenceDate(week, schedule.weekday, schedule.timezone), schedule);
}

/**
 * Generates weekly occurrences in the series' IANA timezone, preserving local
 * wall-clock time across daylight saving transitions.
 */
export function computeSeriesOccurrences(params: SeriesSchedule & {
  validFrom: string;
  validUntil?: string | null;
  windowStartDate: DateTime;
  windowEndDate: DateTime;
}): SeriesOccurrence[] {
  const { validFrom, validUntil, timezone, windowStartDate, windowEndDate } = params;
  const validFromDate = DateTime.fromISO(validFrom, { zone: timezone }).startOf("day");
  const windowStart = windowStartDate.setZone(timezone).startOf("day");
  const windowEnd = windowEndDate.setZone(timezone).endOf("day");
  const effectiveStart = DateTime.max(validFromDate, windowStart);
  const effectiveEnd = validUntil
    ? DateTime.min(DateTime.fromISO(validUntil, { zone: timezone }).endOf("day"), windowEnd)
    : windowEnd;

  let date = occurrenceDate(effectiveStart.startOf("week"), params.weekday);
  if (date < effectiveStart) date = date.plus({ weeks: 1 });

  const results: SeriesOccurrence[] = [];
  while (date <= effectiveEnd) {
    const occurrence = occurrenceOnDate(date, params);
    if (occurrence) results.push(occurrence);
    date = date.plus({ weeks: 1 });
  }
  return results;
}

export function withSeriesTransaction<T>(work: (tx: Prisma.TransactionClient) => Promise<T>): Promise<T> {
  return prisma.$transaction(async (tx) => {
    // SQLite allows a single writer. Reserve the write transaction before any
    // reads so generation and series edits never make decisions on stale rows.
    await tx.$executeRaw`UPDATE event_series SET id = id WHERE 0`;
    return work(tx);
  });
}

export function updateEventWithCurrentState<T>(
  existing: Event,
  update: (tx: Prisma.TransactionClient, event: Event) => Promise<T>,
) {
  if (!existing.seriesId) return update(prisma, existing);
  return withSeriesTransaction(async (tx) => {
    const event = await tx.event.findUnique({ where: { id: existing.id } });
    return event ? update(tx, event) : null;
  });
}

export function getEventResponseDeadline(
  event: Pick<Event, "startsAt" | "responseDeadline" | "responseDeadlineHours">,
) {
  const hours = event.responseDeadlineHours;
  return {
    responseDeadline: hours === null
      ? event.responseDeadline
      : new Date(event.startsAt.getTime() - hours * 60 * 60 * 1000),
    allowsLateResponses: hours !== null,
  };
}

export async function backfillSeriesOccurrenceWeeks<T extends SeriesEventSchedule>(
  tx: Prisma.TransactionClient,
  series: SeriesSchedule,
  events: T[],
): Promise<T[]> {
  const candidates = events.filter((event) => event.occurrenceWeek === null && !event.scheduleOverride);
  if (candidates.length === 0) return events;

  const occupiedWeeks = new Set(events.map((event) => event.occurrenceWeek));
  const exactMatches = new Map<string, string[]>();

  for (const event of candidates) {
    const week = localWeek(DateTime.fromJSDate(event.startsAt, { zone: series.timezone }));
    const expected = computeOccurrenceForWeek(series, week);
    if (
      !occupiedWeeks.has(week) &&
      expected?.startsAt.getTime() === event.startsAt.getTime() &&
      expected.endsAt.getTime() === event.endsAt.getTime()
    ) {
      const matches = exactMatches.get(week) ?? [];
      matches.push(event.id);
      exactMatches.set(week, matches);
    }
  }

  const weeksByEvent = new Map<string, string>();
  for (const [week, ids] of exactMatches) {
    if (ids.length === 1) weeksByEvent.set(ids[0], week);
  }

  const unresolvedIds: string[] = [];
  for (const event of candidates) {
    const week = weeksByEvent.get(event.id);
    if (week) {
      await tx.event.update({ where: { id: event.id }, data: { occurrenceWeek: week } });
    } else {
      unresolvedIds.push(event.id);
    }
  }

  // Classify ambiguous rows permanently so a later recipe edit cannot make a
  // previously moved legacy event appear to match the recurrence.
  if (unresolvedIds.length > 0) {
    await tx.event.updateMany({
      where: { id: { in: unresolvedIds } },
      data: { scheduleOverride: true },
    });
  }

  const unresolved = new Set(unresolvedIds);
  return events.map((event) => ({
    ...event,
    occurrenceWeek: weeksByEvent.get(event.id) ?? event.occurrenceWeek,
    scheduleOverride: unresolved.has(event.id) || event.scheduleOverride,
  }));
}

export async function materializeSeriesEventsInTransaction(
  tx: Prisma.TransactionClient,
  seriesId: string,
  rollingWeeks = 10,
  now = new Date(),
): Promise<number> {
  const series = await tx.eventSeries.findUnique({
    where: { id: seriesId },
    include: {
      events: {
        select: { id: true, occurrenceWeek: true, scheduleOverride: true, startsAt: true, endsAt: true },
      },
    },
  });
  if (!series) return 0;

  const events = await backfillSeriesOccurrenceWeeks(tx, series, series.events);
  const occupiedWeeks = new Set<string>();
  for (const event of events) {
    if (event.occurrenceWeek !== null) {
      occupiedWeeks.add(event.occurrenceWeek);
      continue;
    }

    // A moved legacy occurrence may belong to a different week from its
    // current date. Defer extending the series while that slot is ambiguous.
    if (event.startsAt >= now) return 0;
    occupiedWeeks.add(localWeek(DateTime.fromJSDate(event.startsAt, { zone: series.timezone })));
  }

  const windowStartDate = DateTime.fromJSDate(now, { zone: series.timezone }).startOf("day");
  const windowEndDate = windowStartDate.plus({ weeks: rollingWeeks });
  const occurrences = computeSeriesOccurrences({ ...series, windowStartDate, windowEndDate });
  const toCreate = occurrences.filter(
    (occurrence) => occurrence.startsAt >= now && !occupiedWeeks.has(occurrence.occurrenceWeek),
  );
  if (toCreate.length === 0) return 0;

  const result = await tx.event.createMany({
    data: toCreate.map((occurrence) => ({
      ...occurrence,
      teamId: series.teamId,
      seriesId: series.id,
      type: series.type,
      title: series.title,
      location: series.location,
      description: series.description,
      minParticipants: series.minParticipants,
      responseDeadlineHours: series.responseDeadlineHours,
    })),
  });
  return result.count;
}

export function materializeSeriesEvents(
  seriesId: string,
  rollingWeeks = 10,
  now = new Date(),
): Promise<number> {
  return withSeriesTransaction((tx) => materializeSeriesEventsInTransaction(tx, seriesId, rollingWeeks, now));
}

export async function ensureRollingEventsForTeam(teamId: string, rollingWeeks = 10): Promise<void> {
  const seriesList = await prisma.eventSeries.findMany({
    where: { teamId },
    select: { id: true },
  });
  for (const s of seriesList) {
    await materializeSeriesEvents(s.id, rollingWeeks);
  }
}

export async function ensureRollingEventsForAllSeries(rollingWeeks = 10): Promise<number> {
  const seriesList = await prisma.eventSeries.findMany({
    select: { id: true },
  });
  let created = 0;
  for (const s of seriesList) {
    created += await materializeSeriesEvents(s.id, rollingWeeks);
  }
  return created;
}
