import { useEffect, useState, type FormEvent } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { ArrowLeft } from "lucide-react";
import { maxResponseDeadlineHours, type UpdateSeriesInput } from "@teamplaner/shared";
import { api, ApiError, type EventSeriesDTO, type SeriesOccurrenceConflict } from "../lib/api";
import { useTranslation } from "../i18n/translations";
import { EventTimeInput } from "../components/EventTimeInput";

type SeriesDetails = Pick<EventSeriesDTO, "title" | "type" | "location" | "description" | "minParticipants" | "responseDeadlineHours">;
type SeriesSchedule = Pick<EventSeriesDTO, "weekday" | "startTime" | "endTime" | "validUntil">;

const inputClass = "block w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm focus:border-court-500 focus:outline-none focus:ring-2 focus:ring-court-500/20";
const labelClass = "space-y-1 text-sm font-medium text-slate-700";
const secondaryButtonClass = "rounded-xl border border-slate-300 px-4 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50";

function getSeriesSchedule(series: EventSeriesDTO): SeriesSchedule {
  const { weekday, startTime, endTime, validUntil } = series;
  return { weekday, startTime, endTime, validUntil };
}

function getSeriesPatch(details: SeriesDetails, schedule: SeriesSchedule, series: EventSeriesDTO): UpdateSeriesInput {
  const { type, minParticipants, responseDeadlineHours } = details;
  const title = details.title === series.title ? series.title : details.title.trim();
  const location = details.location === series.location ? series.location : details.location?.trim() || null;
  const description = details.description === series.description
    ? series.description
    : details.description?.trim() || null;
  const { weekday, startTime, endTime, validUntil } = schedule;

  return {
    ...(title !== series.title ? { title } : {}),
    ...(type !== series.type ? { type } : {}),
    ...(location !== series.location ? { location } : {}),
    ...(description !== series.description ? { description } : {}),
    ...(minParticipants !== series.minParticipants ? { minParticipants } : {}),
    ...(responseDeadlineHours !== series.responseDeadlineHours ? { responseDeadlineHours } : {}),
    ...(weekday !== series.weekday ? { weekday } : {}),
    ...(startTime !== series.startTime ? { startTime } : {}),
    ...(endTime !== series.endTime ? { endTime } : {}),
    ...(validUntil !== series.validUntil ? { validUntil } : {}),
  };
}

function SeriesEditForm({ series, eventPath }: { series: EventSeriesDTO; eventPath: string }) {
  const { language, t } = useTranslation();
  const navigate = useNavigate();
  const [details, setDetails] = useState<SeriesDetails>(series);
  const [schedule, setSchedule] = useState(() => getSeriesSchedule(series));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [conflicts, setConflicts] = useState<SeriesOccurrenceConflict[]>([]);
  const [occurrenceWeeks, setOccurrenceWeeks] = useState<Record<string, string | null>>({});
  const patch = getSeriesPatch(details, schedule, series);
  const hasChanges = Object.keys(patch).length > 0;
  const scheduleChanged = patch.weekday !== undefined || patch.startTime !== undefined ||
    patch.endTime !== undefined || patch.validUntil !== undefined;
  const unresolvedConflicts = scheduleChanged && conflicts.length > 0;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (saving || !hasChanges) return;
    if (scheduleChanged && schedule.endTime <= schedule.startTime) {
      setError(t.seriesEdit.invalidTime);
      return;
    }
    const invalidWeek = unresolvedConflicts && conflicts.some(({ id }) =>
      occurrenceWeeks[id] !== null && new Date(`${occurrenceWeeks[id]}T00:00:00Z`).getUTCDay() !== 1
    );
    if (invalidWeek) {
      setError(t.seriesEdit.invalidWeek);
      return;
    }

    setError(null);
    setSaving(true);
    try {
      await api.updateSeries(series.id, unresolvedConflicts ? { ...patch, occurrenceWeeks } : patch);
      navigate(`/teams/${series.teamId}`);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : t.seriesEdit.saveFailed);
      if (err instanceof ApiError && err.status === 409 && err.conflicts?.length) {
        const reportedConflicts = err.conflicts;
        setConflicts((previous) => [...new Map(
          [...previous, ...reportedConflicts].map((conflict) => [conflict.id, conflict])
        ).values()]);
      }
    } finally {
      setSaving(false);
    }
  };

  const resetSchedule = () => {
    setSchedule(getSeriesSchedule(series));
    setConflicts([]);
    setOccurrenceWeeks({});
    setError(null);
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      {error && (
        <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {error}
        </div>
      )}
      <fieldset disabled={saving} className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <label className={labelClass}>
            <span>{t.eventForm.eventType}</span>
            <select
              className={inputClass}
              value={details.type}
              onChange={(e) => setDetails({ ...details, type: e.target.value as SeriesDetails["type"] })}
            >
              {Object.entries(t.eventTypes).map(([type, label]) => (
                <option key={type} value={type}>{label}</option>
              ))}
            </select>
          </label>
          <label className={labelClass}>
            <span>{t.eventForm.minParticipants}</span>
            <input
              className={inputClass}
              type="number"
              min={1}
              max={100}
              value={details.minParticipants ?? ""}
              onChange={(e) => setDetails({ ...details, minParticipants: e.target.value ? Number(e.target.value) : null })}
            />
          </label>
        </div>

        <label className={`block ${labelClass}`}>
          <span>{t.eventForm.title}</span>
          <input
            className={inputClass}
            required
            minLength={2}
            maxLength={120}
            value={details.title}
            onChange={(e) => setDetails({ ...details, title: e.target.value })}
          />
        </label>

        <div className="grid gap-4 sm:grid-cols-3">
          <label className={labelClass}>
            <span>{t.eventForm.weekday}</span>
            <select
              className={inputClass}
              value={schedule.weekday}
              onChange={(e) => setSchedule({ ...schedule, weekday: Number(e.target.value) })}
            >
              {t.weekdays.map(({ value, label }) => (
                <option key={value} value={value}>{label}</option>
              ))}
            </select>
          </label>
          <div className={`${labelClass} min-w-0`}>
            <label htmlFor="seriesStartTime">{t.eventForm.startTime}</label>
            <EventTimeInput
              id="seriesStartTime"
              label={t.eventForm.startTime}
              required
              value={schedule.startTime}
              onChange={(value) => setSchedule({ ...schedule, startTime: value })}
            />
          </div>
          <div className={`${labelClass} min-w-0`}>
            <label htmlFor="seriesEndTime">{t.eventForm.endTime}</label>
            <EventTimeInput
              id="seriesEndTime"
              label={t.eventForm.endTime}
              required
              value={schedule.endTime}
              onChange={(value) => setSchedule({ ...schedule, endTime: value })}
            />
          </div>
        </div>

        <label className={`block ${labelClass}`}>
          <span>{t.seriesEdit.endDate}</span>
          <input
            className={inputClass}
            type="date"
            min={series.validFrom}
            value={schedule.validUntil ?? ""}
            onChange={(e) => setSchedule({ ...schedule, validUntil: e.target.value || null })}
          />
        </label>

        <label className={`block ${labelClass}`}>
          <span>{t.eventForm.responseDeadlineHours}</span>
          <input
            className={inputClass}
            type="number"
            min={0}
            max={maxResponseDeadlineHours}
            step={1}
            value={details.responseDeadlineHours ?? ""}
            onChange={(e) => setDetails({
              ...details,
              responseDeadlineHours: e.target.value === "" ? null : e.target.valueAsNumber,
            })}
          />
        </label>

        <label className={`block ${labelClass}`}>
          <span>{t.eventForm.location}</span>
          <input
            className={inputClass}
            maxLength={160}
            value={details.location ?? ""}
            onChange={(e) => setDetails({ ...details, location: e.target.value || null })}
          />
        </label>

        <label className={`block ${labelClass}`}>
          <span>{t.eventForm.description}</span>
          <textarea
            className={inputClass}
            rows={3}
            maxLength={2000}
            value={details.description ?? ""}
            onChange={(e) => setDetails({ ...details, description: e.target.value || null })}
          />
        </label>

        {unresolvedConflicts && (
          <section aria-labelledby="occurrence-conflicts" className="space-y-3 rounded-xl border border-amber-200 bg-amber-50 p-4">
            <h2 id="occurrence-conflicts" className="font-semibold text-slate-900">{t.seriesEdit.resolveConflicts}</h2>
            <p className="text-sm text-slate-700">
              {t.seriesEdit.conflictInstructions}
            </p>
            {conflicts.map(({ id, title, startsAt, suggestedWeek }) => (
              <fieldset key={id} className="space-y-2 border-t border-amber-200 pt-2">
                <legend className="text-sm font-semibold text-slate-800">
                  {title} · {new Date(startsAt).toLocaleString(language === "de" ? "de-DE" : "en-GB", {
                    dateStyle: "medium",
                    timeStyle: "short",
                    timeZone: series.timezone,
                  })}
                </legend>
                <label className="flex items-center gap-2 text-sm text-slate-700">
                  <input
                    type="checkbox"
                    checked={occurrenceWeeks[id] === null}
                    onChange={(e) => setOccurrenceWeeks({ ...occurrenceWeeks, [id]: e.target.checked ? null : "" })}
                  />
                  {t.seriesEdit.keepSingle}
                </label>
                {occurrenceWeeks[id] !== null && (
                  <div className="space-y-1">
                    <label className={`block ${labelClass}`}>
                      <span>{t.seriesEdit.originalWeek}</span>
                      <input
                        className={inputClass}
                        type="date"
                        required
                        value={occurrenceWeeks[id] ?? ""}
                        onChange={(e) => setOccurrenceWeeks({ ...occurrenceWeeks, [id]: e.target.value })}
                      />
                    </label>
                    {suggestedWeek && (
                      <button
                        className="text-sm font-medium text-court-700 hover:underline"
                        type="button"
                        onClick={() => setOccurrenceWeeks({ ...occurrenceWeeks, [id]: suggestedWeek })}
                      >
                        {t.seriesEdit.useSuggestedWeek} ({suggestedWeek})
                      </button>
                    )}
                  </div>
                )}
              </fieldset>
            ))}
            <button type="button" className={secondaryButtonClass} onClick={resetSchedule}>
              {t.seriesEdit.resetSchedule}
            </button>
          </section>
        )}
      </fieldset>

      <div className="flex justify-end gap-2 pt-2">
        <Link to={eventPath} className={secondaryButtonClass}>{t.common.cancel}</Link>
        <button
          type="submit"
          disabled={saving || !hasChanges}
          className="rounded-xl bg-court-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-court-700 disabled:opacity-60"
        >
          {saving ? t.common.saving : t.seriesEdit.saveChanges}
        </button>
      </div>
    </form>
  );
}

function SeriesEdit({ eventId }: { eventId: string }) {
  const { t } = useTranslation();
  const [series, setSeries] = useState<EventSeriesDTO | null>(null);
  const [error, setError] = useState<string | null>(null);
  const eventPath = `/events/${eventId}`;

  useEffect(() => {
    let active = true;
    async function loadSeries() {
      try {
        const { event, myRole } = await api.getEvent(eventId);
        if (!active) return;
        if (myRole !== "ADMIN") {
          setError(t.seriesEdit.adminOnly);
          return;
        }
        if (!event.seriesId) {
          setError(t.seriesEdit.noSeries);
          return;
        }
        const { series: teamSeries } = await api.getTeamSeries(event.teamId);
        if (!active) return;
        const template = teamSeries.find(({ id }) => id === event.seriesId);
        if (template) {
          setSeries(template);
        } else {
          setError(t.seriesEdit.notFound);
        }
      } catch (err) {
        if (active) setError(err instanceof ApiError ? err.message : t.seriesEdit.loadFailed);
      }
    }
    void loadSeries();
    return () => { active = false; };
  }, [eventId, t.seriesEdit]);

  return (
    <div className="mx-auto max-w-2xl space-y-5">
      <Link
        to={eventPath}
        className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-slate-900"
      >
        <ArrowLeft className="h-4 w-4" />
        {t.seriesEdit.backToEvent}
      </Link>
      <div className="space-y-5 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <div>
          <h1 className="text-xl font-bold text-slate-900">{t.seriesEdit.title}</h1>
          <p className="text-sm text-slate-500">{t.seriesEdit.subtitle}</p>
          {series && <p className="text-sm text-slate-500">{t.seriesEdit.timeZone} {series.timezone}</p>}
        </div>
        {error && <p role="alert" className="text-sm text-rose-700">{error}</p>}
        {series && <SeriesEditForm series={series} eventPath={eventPath} />}
        {!series && !error && <div role="status" aria-label={t.seriesEdit.loading} className="h-64 animate-pulse rounded-2xl bg-slate-200/70" />}
      </div>
    </div>
  );
}

export function SeriesEditPage() {
  const { eventId } = useParams<{ eventId: string }>();
  return eventId ? <SeriesEdit key={eventId} eventId={eventId} /> : null;
}
