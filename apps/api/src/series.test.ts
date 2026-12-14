import { describe, it, expect } from "vitest";
import { DateTime } from "luxon";
import { computeSeriesOccurrences } from "./series.js";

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
});
