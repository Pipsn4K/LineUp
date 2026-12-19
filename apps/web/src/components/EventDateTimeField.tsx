import React from "react";
import { useTranslation } from "../i18n/translations";

const quarterHourTimes = Array.from({ length: 96 }, (_, index) => {
  const hour = String(Math.floor(index / 4)).padStart(2, "0");
  const minute = String((index % 4) * 15).padStart(2, "0");
  return `${hour}:${minute}`;
});

const inputClass = "min-w-0 rounded-xl border border-slate-300 bg-white px-2.5 py-2.5 text-sm focus:border-court-500 focus:outline-none focus:ring-2 focus:ring-court-500/20";

export function EventDateTimeField({
  label,
  value,
  onChange,
  initialValue,
  required = false,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  initialValue?: string;
  required?: boolean;
}) {
  const { t } = useTranslation();
  const [date, time = ""] = value.split("T");

  const initialize = () => {
    if (!value && initialValue) onChange(initialValue);
  };

  const initializeOnKey = (event: React.KeyboardEvent) => {
    if (event.key === " " || (event.altKey && event.key === "ArrowDown")) initialize();
  };

  const initializeOnPointer = (event: React.PointerEvent) => {
    if (event.button === 0) initialize();
  };

  const changeDate = (nextDate: string) => {
    onChange((nextDate || (required && time)) ? `${nextDate}T${time}` : "");
  };

  const changeTime = (nextTime: string) => {
    onChange((nextTime || (required && date)) ? `${date}T${nextTime}` : "");
  };

  return (
    <fieldset className="min-w-0">
      <legend className="mb-1 text-sm font-medium text-slate-700">{label}</legend>
      <div className="flex gap-2">
        <input
          type="date"
          aria-label={`${label} · ${t.eventForm.date}`}
          required={required || Boolean(time)}
          value={date}
          onPointerDown={initializeOnPointer}
          onKeyDown={initializeOnKey}
          onChange={(event) => changeDate(event.target.value)}
          className={`${inputClass} flex-1`}
        />
        <select
          aria-label={`${label} · ${t.eventForm.time}`}
          required={required || Boolean(date)}
          value={time}
          onPointerDown={initializeOnPointer}
          onKeyDown={initializeOnKey}
          onChange={(event) => changeTime(event.target.value)}
          className={inputClass}
        >
          <option value="">{t.eventForm.time}</option>
          {time && !quarterHourTimes.includes(time) && (
            <option value={time} disabled>{time}</option>
          )}
          {quarterHourTimes.map((option) => (
            <option key={option} value={option}>{option}</option>
          ))}
        </select>
      </div>
    </fieldset>
  );
}
