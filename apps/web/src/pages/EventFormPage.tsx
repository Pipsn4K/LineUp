import React, { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { maxResponseDeadlineHours, type EventType } from "@teamplaner/shared";
import { ArrowLeft } from "lucide-react";
import { EventDateTimeField } from "../components/EventDateTimeField";
import { EventTimeInput } from "../components/EventTimeInput";
import { api, ApiError } from "../lib/api";
import { localInputToIso, toLocalInputValue } from "../lib/format";
import { useTranslation } from "../i18n/translations";

export function EventFormPage({ mode }: { mode: "create" | "edit" }) {
  const { t } = useTranslation();
  const { teamId, eventId } = useParams<{ teamId?: string; eventId?: string }>();
  const navigate = useNavigate();

  const [isSeries, setIsSeries] = useState(false);
  const [type, setType] = useState<EventType>("TRAINING");
  const [title, setTitle] = useState("");
  const [location, setLocation] = useState("");
  const [description, setDescription] = useState("");
  const [minParticipants, setMinParticipants] = useState("");

  // One-off fields
  const [eventDate, setEventDate] = useState("");
  const [eventStartTime, setEventStartTime] = useState("");
  const [eventEndTime, setEventEndTime] = useState("");
  const [savedSchedule, setSavedSchedule] = useState<{ startsAt: string; endsAt: string }>();
  const [responseDeadline, setResponseDeadline] = useState("");
  const [usesSeriesDeadline, setUsesSeriesDeadline] = useState(false);
  const startsAt = `${eventDate}T${eventStartTime}`;
  const endsAt = `${eventDate}T${eventEndTime}`;
  const initialDependentDateTime = mode === "create" && eventDate && /^(?:[01][0-9]|2[0-3]):[0-5][0-9]$/.test(eventStartTime)
    ? startsAt
    : undefined;
  const scheduleChanged = !savedSchedule ||
    startsAt !== savedSchedule.startsAt ||
    eventEndTime !== savedSchedule.endsAt.split("T")[1];
  const savedEndDate = savedSchedule?.endsAt.split("T")[0];
  const legacyEndDate = savedEndDate !== savedSchedule?.startsAt.split("T")[0] ? savedEndDate : undefined;

  // Weekly series fields
  const [weekday, setWeekday] = useState(2); // Tuesday
  const [startTime, setStartTime] = useState("19:30");
  const [endTime, setEndTime] = useState("21:30");
  const [validFrom, setValidFrom] = useState(() => new Date().toISOString().slice(0, 10));
  const [validUntil, setValidUntil] = useState("");
  const [responseDeadlineHours, setResponseDeadlineHours] = useState("");

  const [resolvedTeamId, setResolvedTeamId] = useState<string | undefined>(teamId);
  const [loading, setLoading] = useState(mode === "edit");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (mode !== "edit" || !eventId) return;
    setLoading(true);
    api
      .getEvent(eventId)
      .then((res) => {
        const ev = res.event;
        setResolvedTeamId(ev.teamId);
        setType(ev.type);
        setTitle(ev.title);
        setLocation(ev.location ?? "");
        setDescription(ev.description ?? "");
        setMinParticipants(ev.minParticipants ? String(ev.minParticipants) : "");
        const startsAt = toLocalInputValue(ev.startsAt);
        const endsAt = toLocalInputValue(ev.endsAt);
        const [date, startTime] = startsAt.split("T");
        setEventDate(date);
        setEventStartTime(startTime);
        setEventEndTime(endsAt.split("T")[1]);
        setSavedSchedule({ startsAt, endsAt });
        setUsesSeriesDeadline(ev.allowsLateResponses);
        setResponseDeadline(ev.responseDeadline ? toLocalInputValue(ev.responseDeadline) : "");
      })
      .catch((err) => setError(err instanceof ApiError ? err.message : t.eventForm.failedToLoad))
      .finally(() => setLoading(false));
  }, [mode, eventId, t.eventForm.failedToLoad]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!isSeries && scheduleChanged && eventEndTime <= eventStartTime) {
      setError(t.eventForm.endAfterStart);
      return;
    }
    setSaving(true);

    const parsedMin = minParticipants.trim() ? Number(minParticipants) : null;

    try {
      if (mode === "edit" && eventId) {
        await api.updateEvent(eventId, {
          type,
          title,
          ...(scheduleChanged ? {
            startsAt: localInputToIso(startsAt),
            endsAt: localInputToIso(endsAt),
          } : {}),
          location: location.trim() || null,
          description: description.trim() || null,
          minParticipants: parsedMin,
          ...(!usesSeriesDeadline
            ? { responseDeadline: responseDeadline ? localInputToIso(responseDeadline) : null }
            : {}),
        });
        navigate(`/events/${eventId}`);
      } else if (resolvedTeamId) {
        if (isSeries) {
          await api.createSeries(resolvedTeamId, {
            title,
            type,
            weekday,
            startTime,
            endTime,
            location: location.trim() || null,
            description: description.trim() || null,
            minParticipants: parsedMin,
            validFrom,
            validUntil: validUntil || null,
            responseDeadlineHours: responseDeadlineHours === "" ? null : Number(responseDeadlineHours),
            timezone: "Europe/Berlin",
          });
          navigate(`/teams/${resolvedTeamId}`);
        } else {
          const created = await api.createEvent(resolvedTeamId, {
            type,
            title,
            startsAt: localInputToIso(startsAt),
            endsAt: localInputToIso(endsAt),
            location: location.trim() || null,
            description: description.trim() || null,
            minParticipants: parsedMin,
            responseDeadline: responseDeadline ? localInputToIso(responseDeadline) : null,
          });
          navigate(`/events/${created.event.id}`);
        }
      }
    } catch (err) {
      setError(err instanceof ApiError ? err.message : t.eventForm.couldNotSave);
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return <div className="h-64 animate-pulse rounded-2xl bg-slate-200/70" />;
  }

  return (
    <div className="mx-auto max-w-2xl space-y-5">
      <Link
        to={mode === "edit" && eventId ? `/events/${eventId}` : `/teams/${resolvedTeamId ?? ""}`}
        className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-slate-900"
      >
        <ArrowLeft className="h-4 w-4" />
        {t.common.back}
      </Link>

      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-5">
        <div>
          <h1 className="text-xl font-bold text-slate-900">
            {mode === "edit" ? t.eventForm.editEventTitle : t.eventForm.createEventTitle}
          </h1>
          <p className="text-sm text-slate-500">
            {mode === "edit"
              ? t.eventForm.editEventSubtitle
              : t.eventForm.createEventSubtitle}
          </p>
        </div>

        {mode === "create" && (
          <div className="grid grid-cols-2 rounded-xl bg-slate-100 p-1 text-sm font-semibold">
            <button
              type="button"
              onClick={() => setIsSeries(false)}
              className={`rounded-lg py-2 transition ${
                !isSeries ? "bg-white text-slate-900 shadow-sm" : "text-slate-600"
              }`}
            >
              {t.eventForm.oneOffEvent}
            </button>
            <button
              type="button"
              onClick={() => {
                setIsSeries(true);
                setType("TRAINING");
              }}
              className={`rounded-lg py-2 transition ${
                isSeries ? "bg-white text-slate-900 shadow-sm" : "text-slate-600"
              }`}
            >
              {t.eventForm.weeklySeries}
            </button>
          </div>
        )}

        {error && (
          <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">{t.eventForm.eventType}</label>
              <select
                value={type}
                onChange={(e) => setType(e.target.value as EventType)}
                className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm focus:border-court-500 focus:outline-none focus:ring-2 focus:ring-court-500/20"
              >
                {(Object.keys(t.eventTypes) as EventType[]).map((eventType) => (
                  <option key={eventType} value={eventType}>
                    {t.eventTypes[eventType]}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="minParticipants" className="block text-sm font-medium text-slate-700 mb-1">
                {t.eventForm.minParticipants}
              </label>
              <input
                id="minParticipants"
                type="number"
                min={1}
                max={100}
                value={minParticipants}
                onChange={(e) => setMinParticipants(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-court-500 focus:outline-none focus:ring-2 focus:ring-court-500/20"
              />
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">{t.eventForm.title}</label>
            <input
              type="text"
              required
              minLength={2}
              maxLength={120}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={isSeries ? t.eventForm.titlePlaceholderSeries : t.eventForm.titlePlaceholderOneOff}
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-court-500 focus:outline-none focus:ring-2 focus:ring-court-500/20"
            />
          </div>

          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">
            {isSeries ? (
              <div className="col-span-2 sm:col-span-1">
                <label className="block text-sm font-medium text-slate-700 mb-1">{t.eventForm.weekday}</label>
                <select
                  value={weekday}
                  onChange={(e) => setWeekday(Number(e.target.value))}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm focus:border-court-500 focus:outline-none focus:ring-2 focus:ring-court-500/20"
                >
                  {t.weekdays.map((w) => (
                    <option key={w.value} value={w.value}>
                      {w.label}
                    </option>
                  ))}
                </select>
              </div>
            ) : (
              <div className="col-span-2 sm:col-span-1">
                <label htmlFor="eventDate" className="block text-sm font-medium text-slate-700 mb-1">
                  {t.eventForm.date}
                </label>
                <input
                  id="eventDate"
                  type="date"
                  required
                  value={eventDate}
                  onChange={(event) => setEventDate(event.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-base focus:border-court-500 focus:outline-none focus:ring-2 focus:ring-court-500/20"
                />
              </div>
            )}
            <div className="min-w-0">
              <label htmlFor="startTime" className="block text-sm font-medium text-slate-700 mb-1">
                {t.eventForm.startTime}
              </label>
              <EventTimeInput
                id="startTime"
                label={t.eventForm.startTime}
                required
                value={isSeries ? startTime : eventStartTime}
                onChange={isSeries ? setStartTime : setEventStartTime}
              />
            </div>
            <div className="min-w-0">
              <label htmlFor="endTime" className="block text-sm font-medium text-slate-700 mb-1">
                {t.eventForm.endTime}
              </label>
              <EventTimeInput
                id="endTime"
                label={t.eventForm.endTime}
                required
                value={isSeries ? endTime : eventEndTime}
                onChange={isSeries ? setEndTime : setEventEndTime}
              />
            </div>
          </div>
          {legacyEndDate && !scheduleChanged && (
            <p className="text-sm text-slate-600">{t.eventForm.legacyEndDate} {legacyEndDate}</p>
          )}

          {isSeries ? (
            <>
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">
                    {t.eventForm.validFrom}
                  </label>
                  <input
                    type="date"
                    required
                    value={validFrom}
                    onChange={(e) => setValidFrom(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-court-500 focus:outline-none focus:ring-2 focus:ring-court-500/20"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">
                    {t.eventForm.validUntil}
                  </label>
                  <input
                    type="date"
                    value={validUntil}
                    onChange={(e) => setValidUntil(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-court-500 focus:outline-none focus:ring-2 focus:ring-court-500/20"
                  />
                </div>
              </div>
              <label className="block text-sm font-medium text-slate-700">
                {t.eventForm.responseDeadlineHours}
                <input
                  type="number"
                  min={0}
                  max={maxResponseDeadlineHours}
                  step={1}
                  value={responseDeadlineHours}
                  onChange={(e) => setResponseDeadlineHours(e.target.value)}
                  className="mt-1 block w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-court-500 focus:outline-none focus:ring-2 focus:ring-court-500/20"
                />
              </label>
            </>
          ) : !usesSeriesDeadline ? (
            <EventDateTimeField
              label={t.eventForm.responseDeadline}
              value={responseDeadline}
              onChange={setResponseDeadline}
              initialValue={initialDependentDateTime}
            />
          ) : null}

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">
              {t.eventForm.location}
            </label>
            <input
              type="text"
              maxLength={160}
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              placeholder={t.eventForm.locationPlaceholder}
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-court-500 focus:outline-none focus:ring-2 focus:ring-court-500/20"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">
              {t.eventForm.description}
            </label>
            <textarea
              rows={3}
              maxLength={2000}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder={t.eventForm.descriptionPlaceholder}
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-court-500 focus:outline-none focus:ring-2 focus:ring-court-500/20"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Link
              to={mode === "edit" && eventId ? `/events/${eventId}` : `/teams/${resolvedTeamId ?? ""}`}
              className="rounded-xl border border-slate-300 px-4 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              {t.common.cancel}
            </Link>
            <button
              type="submit"
              disabled={saving}
              className="rounded-xl bg-court-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-court-700 disabled:opacity-60"
            >
              {saving
                ? t.common.saving
                : mode === "edit"
                  ? t.eventForm.saveChanges
                  : isSeries
                    ? t.eventForm.createSeries
                    : t.eventForm.createEvent}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
