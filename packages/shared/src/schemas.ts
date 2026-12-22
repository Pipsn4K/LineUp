import { z } from "zod";

export const TeamRoleEnum = z.enum(["ADMIN", "MEMBER"]);
export type TeamRole = z.infer<typeof TeamRoleEnum>;

export const PlayerPositionEnum = z.enum(["MIDDLE", "OUTSIDE", "SETTER", "LIBERO"]);
export type PlayerPosition = z.infer<typeof PlayerPositionEnum>;

export const EventTypeEnum = z.enum(["TRAINING", "MATCH", "CUP", "TOURNAMENT", "OTHER"]);
export type EventType = z.infer<typeof EventTypeEnum>;

export const AttendanceStatusEnum = z.enum(["YES", "NO", "MAYBE"]);
export type AttendanceStatus = z.infer<typeof AttendanceStatusEnum>;

export const registerSchema = z.object({
  email: z.string().trim().email("Please enter a valid email address").max(255),
  password: z
    .string()
    .min(8, "Password must be at least 8 characters")
    .max(128, "Password must be at most 128 characters"),
  displayName: z
    .string()
    .trim()
    .min(2, "Display name must be at least 2 characters")
    .max(60, "Display name must be at most 60 characters"),
  playerPosition: PlayerPositionEnum.nullish(),
});
export type RegisterInput = z.infer<typeof registerSchema>;

export const loginSchema = z.object({
  email: z.string().trim().email("Please enter a valid email address"),
  password: z.string().min(1, "Password is required").max(128),
});
export type LoginInput = z.infer<typeof loginSchema>;

export const updateProfileSchema = z.object({
  displayName: z
    .string()
    .trim()
    .min(2, "Display name must be at least 2 characters")
    .max(60, "Display name must be at most 60 characters"),
  playerPosition: PlayerPositionEnum.nullish(),
});
export type UpdateProfileInput = z.infer<typeof updateProfileSchema>;

export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, "Current password is required").max(128),
  newPassword: z
    .string()
    .min(8, "New password must be at least 8 characters")
    .max(128, "New password must be at most 128 characters"),
});
export type ChangePasswordInput = z.infer<typeof changePasswordSchema>;

export const createTeamSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "Team name must be at least 2 characters")
    .max(80, "Team name must be at most 80 characters"),
  sport: z.string().trim().min(2).max(40).default("volleyball"),
});
export type CreateTeamInput = z.infer<typeof createTeamSchema>;

export const updateTeamSchema = z.object({
  name: z.string().trim().min(2).max(80).optional(),
  sport: z.string().trim().min(2).max(40).optional(),
});
export type UpdateTeamInput = z.infer<typeof updateTeamSchema>;

export const updateMemberRoleSchema = z.object({
  role: TeamRoleEnum,
});
export type UpdateMemberRoleInput = z.infer<typeof updateMemberRoleSchema>;

export const updateMemberSchema = updateMemberRoleSchema
  .partial()
  .extend({ isTrainer: z.boolean().optional() })
  .refine((input) => input.role !== undefined || input.isTrainer !== undefined, {
    message: "Provide a role or Trainer label to update",
  });
export type UpdateMemberInput = z.infer<typeof updateMemberSchema>;

export const createInviteSchema = z.object({
  expiresAt: z.string().datetime().nullable().optional(),
  expiresInDays: z.number().int().min(1).max(365).nullable().optional(),
  maxUses: z.number().int().min(1).max(1000).nullable().optional(),
});
export type CreateInviteInput = z.infer<typeof createInviteSchema>;

const timeRegex = /^([01]\d|2[0-3]):([0-5]\d)$/;
const dateOnlyRegex = /^\d{4}-\d{2}-\d{2}$/;

export function timeStringToMinutes(time: string): number {
  const [h, m] = time.split(":").map(Number);
  return h * 60 + m;
}

export const createEventSchema = z
  .object({
    type: EventTypeEnum,
    title: z.string().trim().min(2, "Title must be at least 2 characters").max(120),
    startsAt: z.string().datetime({ message: "Valid start date/time is required" }),
    endsAt: z.string().datetime({ message: "Valid end date/time is required" }),
    location: z.string().trim().max(160).nullable().optional(),
    description: z.string().trim().max(2000).nullable().optional(),
    responseDeadline: z.string().datetime().nullable().optional(),
    minParticipants: z.number().int().min(1).max(100).nullable().optional(),
  })
  .refine((data) => new Date(data.endsAt).getTime() > new Date(data.startsAt).getTime(), {
    message: "End time must be after start time",
    path: ["endsAt"],
  });
export type CreateEventInput = z.infer<typeof createEventSchema>;

export const updateEventSchema = z
  .object({
    type: EventTypeEnum.optional(),
    title: z.string().trim().min(2).max(120).optional(),
    startsAt: z.string().datetime().optional(),
    endsAt: z.string().datetime().optional(),
    location: z.string().trim().max(160).nullable().optional(),
    description: z.string().trim().max(2000).nullable().optional(),
    responseDeadline: z.string().datetime().nullable().optional(),
    minParticipants: z.number().int().min(1).max(100).nullable().optional(),
    cancelled: z.boolean().optional(),
  })
  .refine(
    (data) => {
      if (data.startsAt && data.endsAt) {
        return new Date(data.endsAt).getTime() > new Date(data.startsAt).getTime();
      }
      return true;
    },
    {
      message: "End time must be after start time",
      path: ["endsAt"],
    }
  );
export type UpdateEventInput = z.infer<typeof updateEventSchema>;

export const maxResponseDeadlineHours = 2_147_483_647; // Prisma Int limit
const responseDeadlineHoursSchema = z.number().int().min(0).max(maxResponseDeadlineHours).nullable().optional();

export const createSeriesSchema = z
  .object({
    title: z.string().trim().min(2, "Title must be at least 2 characters").max(120),
    type: EventTypeEnum.default("TRAINING"),
    weekday: z.number().int().min(0).max(6), // 0 = Sunday .. 6 = Saturday
    startTime: z.string().regex(timeRegex, "Start time must be HH:MM"),
    endTime: z.string().regex(timeRegex, "End time must be HH:MM"),
    location: z.string().trim().max(160).nullable().optional(),
    description: z.string().trim().max(2000).nullable().optional(),
    minParticipants: z.number().int().min(1).max(100).nullable().optional(),
    responseDeadlineHours: responseDeadlineHoursSchema,
    validFrom: z.string().regex(dateOnlyRegex, "validFrom must be YYYY-MM-DD"),
    validUntil: z.string().regex(dateOnlyRegex, "validUntil must be YYYY-MM-DD").nullable().optional(),
    timezone: z.string().trim().min(1).max(64).default("Europe/Berlin"),
  })
  .refine((data) => timeStringToMinutes(data.endTime) > timeStringToMinutes(data.startTime), {
    message: "End time must be after start time",
    path: ["endTime"],
  })
  .refine(
    (data) => {
      if (data.validUntil) {
        return data.validUntil >= data.validFrom;
      }
      return true;
    },
    {
      message: "validUntil must be on or after validFrom",
      path: ["validUntil"],
    }
  );
export type CreateSeriesInput = z.infer<typeof createSeriesSchema>;

export const updateSeriesSchema = z
  .object({
    title: z.string().trim().min(2).max(120).optional(),
    type: EventTypeEnum.optional(),
    weekday: z.number().int().min(0).max(6).optional(),
    startTime: z.string().regex(timeRegex, "Start time must be HH:MM").optional(),
    endTime: z.string().regex(timeRegex, "End time must be HH:MM").optional(),
    location: z.string().trim().max(160).nullable().optional(),
    description: z.string().trim().max(2000).nullable().optional(),
    minParticipants: z.number().int().min(1).max(100).nullable().optional(),
    responseDeadlineHours: responseDeadlineHoursSchema,
    validUntil: z.string().regex(dateOnlyRegex, "validUntil must be YYYY-MM-DD").nullable().optional(),
    occurrenceWeeks: z
      .record(z.string(), z.string().regex(dateOnlyRegex, "Use YYYY-MM-DD for the occurrence week").nullable())
      .optional(),
  })
  .refine(
    (data) => {
      if (data.startTime && data.endTime) {
        return timeStringToMinutes(data.endTime) > timeStringToMinutes(data.startTime);
      }
      return true;
    },
    {
      message: "End time must be after start time",
      path: ["endTime"],
    }
  );
export type UpdateSeriesInput = z.infer<typeof updateSeriesSchema>;

export const upsertAttendanceSchema = z.object({
  status: AttendanceStatusEnum,
  comment: z.string().trim().max(500).nullable().optional(),
});
export type UpsertAttendanceInput = z.infer<typeof upsertAttendanceSchema>;

export const createGuestSchema = z.object({
  name: z.string().trim().min(1, "Guest name is required").max(80),
  note: z.string().trim().max(300).nullable().optional(),
});
export type CreateGuestInput = z.infer<typeof createGuestSchema>;
