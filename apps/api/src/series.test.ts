import { describe, it, expect } from "vitest";
import { DateTime } from "luxon";
import { computeOccurrenceForWeek, computeSeriesOccurrences } from "./series.js";

describe("computeSeriesOccurrences", () => {
  it("preserves Europe/Berlin local wall-clock time across spring DST transition", () => {
    // 2027-03-28 is spring forward in Europe/Berlin (CET +01:00 -> CEST +02:00)
    const occurrences = computeSeriesOccurrences({
      weekday: 2, // Tuesday
      startTime: "19:30",
      endTime: "21:30",
      validFrom: "2027-03-20",
      timezone: "Europe/Berlin",
      windowStartDate: DateTime.fromISO("2027-03-20", { zone: "Europe/Berlin" }),
      windowEndDate: DateTime.fromISO("2027-04-05", { zone: "Europe/Berlin" }),
    });

    expect(occurrences).toHaveLength(2);
    expect(occurrences.map((occurrence) => occurrence.occurrenceWeek)).toEqual([
      "2027-03-22",
      "2027-03-29",
    ]);
    const firstBerlin = DateTime.fromJSDate(occurrences[0].startsAt, { zone: "Europe/Berlin" });
    const secondBerlin = DateTime.fromJSDate(occurrences[1].startsAt, { zone: "Europe/Berlin" });

    expect(firstBerlin.toISODate()).toBe("2027-03-23");
    expect(firstBerlin.hour).toBe(19);
    expect(firstBerlin.minute).toBe(30);
    expect(firstBerlin.offset).toBe(60); // CET

    expect(secondBerlin.toISODate()).toBe("2027-03-30");
    expect(secondBerlin.hour).toBe(19);
    expect(secondBerlin.minute).toBe(30);
    expect(secondBerlin.offset).toBe(120); // CEST
  });

  it("uses the local Monday for a Sunday occurrence even if UTC is already Monday", () => {
    const occurrence = computeOccurrenceForWeek({
      weekday: 0,
      startTime: "23:00",
      endTime: "23:30",
      timezone: "America/New_York",
    }, "2027-04-05");

    expect(occurrence).toEqual({
      occurrenceWeek: "2027-04-05",
      startsAt: new Date("2027-04-12T03:00:00Z"),
      endsAt: new Date("2027-04-12T03:30:00Z"),
    });
  });

  it("keeps the occurrence week when moving from Sunday to Monday", () => {
    const schedule = {
      weekday: 0,
      startTime: "19:00",
      endTime: "20:00",
      timezone: "Europe/Berlin",
    };
    const occurrence = computeOccurrenceForWeek(schedule, "2027-03-22");
    const rescheduled = computeOccurrenceForWeek({ ...schedule, weekday: 1 }, "2027-03-22");

    expect(occurrence?.occurrenceWeek).toBe("2027-03-22");
    expect(rescheduled?.occurrenceWeek).toBe(occurrence?.occurrenceWeek);
    expect(occurrence?.startsAt).toEqual(new Date("2027-03-28T17:00:00Z"));
    expect(rescheduled?.startsAt).toEqual(new Date("2027-03-22T18:00:00Z"));
  });
});
