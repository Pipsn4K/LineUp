import type { EventType } from "@teamplaner/shared";

const DISPLAY_TZ = "Europe/Berlin";

export const WEEKDAYS = [
  { value: 1, label: "Monday" },
  { value: 2, label: "Tuesday" },
  { value: 3, label: "Wednesday" },
  { value: 4, label: "Thursday" },
  { value: 5, label: "Friday" },
  { value: 6, label: "Saturday" },
  { value: 0, label: "Sunday" },
];

export const EVENT_TYPE_LABELS: Record<EventType, string> = {
  TRAINING: "Training",
  MATCH: "Match Day",
  CUP: "Cup Game",
  TOURNAMENT: "Tournament",
  OTHER: "Other",
};

export function formatEventDateRange(startsAtIso: string, endsAtIso: string): {
  dateLabel: string;
  timeLabel: string;
} {
  const start = new Date(startsAtIso);
  const end = new Date(endsAtIso);

  const dateLabel = new Intl.DateTimeFormat("en-GB", {
    timeZone: DISPLAY_TZ,
    weekday: "short",
    day: "2-digit",
    month: "short",
    year: "numeric",
  }).format(start);

  const timeFmt = new Intl.DateTimeFormat("en-GB", {
    timeZone: DISPLAY_TZ,
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });

  return {
    dateLabel,
    timeLabel: `${timeFmt.format(start)} – ${timeFmt.format(end)}`,
  };
}

export function formatDateTimeShort(iso: string): string {
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: DISPLAY_TZ,
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(new Date(iso));
}

export function toLocalInputValue(iso: string): string {
  const d = new Date(iso);
  const parts = new Intl.DateTimeFormat("sv-SE", {
    timeZone: DISPLAY_TZ,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(d);
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? "";
  return `${get("year")}-${get("month")}-${get("day")}T${get("hour")}:${get("minute")}`;
}

export function localInputToIso(localValue: string): string {
  // Interpret datetime-local input in Europe/Berlin or browser local
  return new Date(localValue).toISOString();
}
