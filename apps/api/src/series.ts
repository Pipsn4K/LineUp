import { DateTime } from "luxon";
import { prisma } from "./db.js";

/**
 * Generates concrete UTC start/end timestamps for a weekly recurring series
 * in the series' configured IANA timezone (e.g. Europe/Berlin), properly
 * preserving local wall-clock time across daylight saving transitions.
 */
export function computeSeriesOccurrences(params: {
  weekday: number; // 0 = Sunday .. 6 = Saturday
  startTime: string; // HH:MM
  endTime: string; // HH:MM
  validFrom: string; // YYYY-MM-DD
  validUntil?: string | null; // YYYY-MM-DD
  timezone: string;
  windowStartDate: DateTime; // in series timezone
  windowEndDate: DateTime; // in series timezone
}): Array<{ startsAt: Date; endsAt: Date }> {
  const { weekday, startTime, endTime, validFrom, validUntil, timezone, windowStartDate, windowEndDate } =
    params;

  const [startHour, startMinute] = startTime.split(":").map(Number);
  const [endHour, endMinute] = endTime.split(":").map(Number);

  const validFromDt = DateTime.fromISO(validFrom, { zone: timezone }).startOf("day");
  const validUntilDt = validUntil
    ? DateTime.fromISO(validUntil, { zone: timezone }).endOf("day")
    : null;

  const effectiveStart = validFromDt > windowStartDate.startOf("day") ? validFromDt : windowStartDate.startOf("day");
  const effectiveEnd =
    validUntilDt && validUntilDt < windowEndDate.endOf("day")
      ? validUntilDt
      : windowEndDate.endOf("day");

  if (effectiveEnd < effectiveStart) {
    return [];
  }

  // Luxon weekday: 1 = Monday .. 7 = Sunday; schema weekday: 0 = Sunday .. 6 = Saturday
  const targetLuxonWeekday = weekday === 0 ? 7 : weekday;

  let cursor = effectiveStart;
  const diff = (targetLuxonWeekday - cursor.weekday + 7) % 7;
  cursor = cursor.plus({ days: diff });

  const results: Array<{ startsAt: Date; endsAt: Date }> = [];
  while (cursor <= effectiveEnd) {
    const startsLocal = cursor.set({
      hour: startHour,
      minute: startMinute,
      second: 0,
      millisecond: 0,
    });
    const endsLocal = cursor.set({
      hour: endHour,
      minute: endMinute,
      second: 0,
      millisecond: 0,
    });

    if (startsLocal.isValid && endsLocal.isValid && endsLocal > startsLocal) {
      results.push({
        startsAt: startsLocal.toJSDate(),
        endsAt: endsLocal.toJSDate(),
      });
    }
    cursor = cursor.plus({ weeks: 1 });
  }

  return results;
}

export async function materializeSeriesEvents(
  seriesId: string,
  rollingWeeks = 10,
  now = new Date()
): Promise<number> {
  const series = await prisma.eventSeries.findUnique({
    where: { id: seriesId },
    include: {
      events: {
        select: { startsAt: true },
      },
    },
  });
  if (!series) return 0;

  const tz = series.timezone || "Europe/Berlin";
  const windowStart = DateTime.fromJSDate(now, { zone: tz }).startOf("day");
  const windowEnd = windowStart.plus({ weeks: rollingWeeks }).endOf("day");

  const occurrences = computeSeriesOccurrences({
    weekday: series.weekday,
    startTime: series.startTime,
    endTime: series.endTime,
    validFrom: series.validFrom,
    validUntil: series.validUntil,
    timezone: tz,
    windowStartDate: windowStart,
    windowEndDate: windowEnd,
  });

  const existingStarts = new Set(series.events.map((e) => e.startsAt.getTime()));
  const toCreate = occurrences.filter((occ) => !existingStarts.has(occ.startsAt.getTime()));

  if (toCreate.length === 0) return 0;

  await prisma.event.createMany({
    data: toCreate.map((occ) => ({
      teamId: series.teamId,
      seriesId: series.id,
      type: series.type,
      title: series.title,
      startsAt: occ.startsAt,
      endsAt: occ.endsAt,
      location: series.location,
      description: series.description,
      minParticipants: series.minParticipants,
    })),
  });

  return toCreate.length;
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
