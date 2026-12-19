import type { EventType } from "@teamplaner/shared";
import { useTranslation } from "../i18n/translations";

const TYPE_STYLES: Record<EventType, string> = {
  TRAINING: "bg-sky-100 text-sky-800 border-sky-200",
  MATCH: "bg-emerald-100 text-emerald-800 border-emerald-200",
  CUP: "bg-amber-100 text-amber-900 border-amber-200",
  TOURNAMENT: "bg-purple-100 text-purple-800 border-purple-200",
  OTHER: "bg-slate-100 text-slate-700 border-slate-200",
};

export function EventBadge({
  type,
  cancelled,
  seriesId,
}: {
  type: EventType;
  cancelled?: boolean;
  seriesId?: string | null;
}) {
  const { t } = useTranslation();
  return (
    <div className="flex items-center gap-1.5 flex-wrap">
      <span
        className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold ${TYPE_STYLES[type]}`}
      >
        {t.eventTypes[type]}
      </span>
      {seriesId !== undefined && (
        <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-600">
          {seriesId ? t.badge.weeklySeries : t.badge.singleEvent}
        </span>
      )}
      {cancelled && (
        <span className="inline-flex items-center rounded-full border border-rose-200 bg-rose-100 px-2.5 py-0.5 text-xs font-semibold text-rose-800">
          {t.badge.cancelled}
        </span>
      )}
    </div>
  );
}
