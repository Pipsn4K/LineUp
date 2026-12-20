import React, { useSyncExternalStore } from "react";
import { useTranslation } from "../i18n/translations";

const desktopQuery = "(hover: hover) and (pointer: fine)";

function subscribe(onChange: () => void) {
  const media = window.matchMedia?.(desktopQuery);
  media?.addEventListener("change", onChange);
  return () => media?.removeEventListener("change", onChange);
}

function hasDesktopPointer() {
  return window.matchMedia?.(desktopQuery).matches ?? true;
}

const quarterHourTimes = Array.from({ length: 96 }, (_, index) => {
  const hour = String(Math.floor(index / 4)).padStart(2, "0");
  const minute = String((index % 4) * 15).padStart(2, "0");
  return `${hour}:${minute}`;
});

const inputClass = "min-w-0 rounded-xl border border-slate-300 bg-white px-2.5 py-2.5 text-base focus:border-court-500 focus:outline-none focus:ring-2 focus:ring-court-500/20";

export function EventTimeInput({
  label,
  onChange,
  ...inputProps
}: Pick<React.ComponentPropsWithoutRef<"input">, "id" | "value" | "required" | "onPointerDown" | "onKeyDown"> & {
  label: string;
  onChange: (value: string) => void;
}) {
  const { t } = useTranslation();
  const desktop = useSyncExternalStore(subscribe, hasDesktopPointer);

  return (
    <div className="flex min-w-0 flex-1 gap-1">
      <input
        {...inputProps}
        aria-label={label}
        type={desktop ? "text" : "time"}
        placeholder={desktop ? "HH:MM" : undefined}
        pattern={desktop ? "(?:[01][0-9]|2[0-3]):[0-5][0-9]" : undefined}
        maxLength={desktop ? 5 : undefined}
        onChange={(event) => onChange(event.target.value)}
        className={`${inputClass} w-full flex-1`}
      />
      {desktop && (
        <select
          aria-label={`${label} · ${t.eventForm.quarterHourOptions}`}
          value=""
          onChange={(event) => onChange(event.target.value)}
          className={`${inputClass} text-sm`}
        >
          <option value="" disabled>15 min</option>
          {quarterHourTimes.map((time) => (
            <option key={time} value={time}>{time}</option>
          ))}
        </select>
      )}
    </div>
  );
}
