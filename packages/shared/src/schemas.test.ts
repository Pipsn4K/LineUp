import { describe, it, expect } from "vitest";
import {
  createEventSchema,
  createSeriesSchema,
  registerSchema,
  upsertAttendanceSchema,
} from "./schemas.js";

describe("shared schemas", () => {
  it("validates registration input", () => {
    const valid = registerSchema.safeParse({
      email: "alex@example.com",
      password: "securepassword123",
      displayName: "Alex",
    });
    expect(valid.success).toBe(true);

    const invalid = registerSchema.safeParse({
      email: "bad-email",
      password: "123",
      displayName: "A",
    });
    expect(invalid.success).toBe(false);
  });

  it("rejects events where end time is not after start time", () => {
    const res = createEventSchema.safeParse({
      type: "MATCH",
      title: "League Match",
      startsAt: "2026-12-20T18:00:00.000Z",
      endsAt: "2026-12-20T18:00:00.000Z",
    });
    expect(res.success).toBe(false);
  });

  it("validates recurring series input", () => {
    const res = createSeriesSchema.safeParse({
      title: "Tuesday Training",
      weekday: 2,
      startTime: "19:30",
      endTime: "21:30",
      validFrom: "2026-12-15",
    });
    expect(res.success).toBe(true);
  });

  it("validates attendance status and optional comment", () => {
    expect(
      upsertAttendanceSchema.safeParse({ status: "YES", comment: "Bringing balls" }).success
    ).toBe(true);
    expect(upsertAttendanceSchema.safeParse({ status: "INVALID" }).success).toBe(false);
  });
});
