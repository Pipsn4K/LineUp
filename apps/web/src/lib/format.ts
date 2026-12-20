import { DateTime } from "luxon";
import type { Language } from "../i18n/translations";

const DISPLAY_TZ = "Europe/Berlin";

export function formatEventDateRange(startsAtIso: string, endsAtIso: string, language: Language): {
  dateLabel: string;
  timeLabel: string;
} {
  const start = new Date(startsAtIso);
  const end = new Date(endsAtIso);

  const dateLabel = new Intl.DateTimeFormat(language === "de" ? "de-DE" : "en-GB", {
    timeZone: DISPLAY_TZ,
    weekday: "short",
    day: "2-digit",
    month: "short",
    year: "numeric",
  }).format(start);

  const timeFmt = new Intl.DateTimeFormat(language === "de" ? "de-DE" : "en-GB", {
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

export function formatDateTimeShort(iso: string, language: Language): string {
  return new Intl.DateTimeFormat(language === "de" ? "de-DE" : "en-GB", {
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
  const dateTime = DateTime.fromISO(localValue, { zone: DISPLAY_TZ });
  const iso = dateTime.toUTC().toISO();
  if (!iso || dateTime.toFormat("yyyy-MM-dd'T'HH:mm") !== localValue) {
    throw new RangeError("Invalid calendar date or time");
  }
  return iso;
}
