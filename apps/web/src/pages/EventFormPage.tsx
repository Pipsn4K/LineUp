import React, { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import type { EventType } from "@teamplaner/shared";
import { ArrowLeft } from "lucide-react";
import { api, ApiError } from "../lib/api";
import { EVENT_TYPE_LABELS, localInputToIso, toLocalInputValue, WEEKDAYS } from "../lib/format";

export function EventFormPage({ mode }: { mode: "create" | "edit" }) {
  const { teamId, eventId } = useParams<{ teamId?: string; eventId?: string }>();
  const navigate = useNavigate();

  const [isSeries, setIsSeries] = useState(false);
  const [type, setType] = useState<EventType>("TRAINING");
  const [title, setTitle] = useState("");
  const [location, setLocation] = useState("");
  const [description, setDescription] = useState("");
  const [minParticipants, setMinParticipants] = useState("6");

  // One-off fields
  const defaultStart = new Date(Date.now() + 24 * 60 * 60 * 1000);
  defaultStart.setHours(19, 30, 0, 0);
  const defaultEnd = new Date(defaultStart.getTime() + 2 * 60 * 60 * 1000);

  const [startsAt, setStartsAt] = useState(() => toLocalInputValue(defaultStart.toISOString()));
  const [endsAt, setEndsAt] = useState(() => toLocalInputValue(defaultEnd.toISOString()));
  const [responseDeadline, setResponseDeadline] = useState("");

  // Weekly series fields
  const [weekday, setWeekday] = useState(2); // Tuesday
  const [startTime, setStartTime] = useState("19:30");
  const [endTime, setEndTime] = useState("21:30");
  const [validFrom, setValidFrom] = useState(() => new Date().toISOString().slice(0, 10));
  const [validUntil, setValidUntil] = useState("");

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
        setStartsAt(toLocalInputValue(ev.startsAt));
        setEndsAt(toLocalInputValue(ev.endsAt));
        setResponseDeadline(ev.responseDeadline ? toLocalInputValue(ev.responseDeadline) : "");
      })
      .catch((err) => setError(err instanceof ApiError ? err.message : "Failed to load event"))
      .finally(() => setLoading(false));
  }, [mode, eventId]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSaving(true);

    const parsedMin = minParticipants.trim() ? Number(minParticipants) : null;

    try {
      if (mode === "edit" && eventId) {
        await api.updateEvent(eventId, {
          type,
          title,
          startsAt: localInputToIso(startsAt),
          endsAt: localInputToIso(endsAt),
          location: location.trim() || null,
          description: description.trim() || null,
          minParticipants: parsedMin,
          responseDeadline: responseDeadline ? localInputToIso(responseDeadline) : null,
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
      setError(err instanceof ApiError ? err.message : "Could not save event");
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
        Back
      </Link>

      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-5">
        <div>
          <h1 className="text-xl font-bold text-slate-900">
            {mode === "edit" ? "Edit Event" : "Create Event or Weekly Training"}
          </h1>
          <p className="text-sm text-slate-500">
            {mode === "edit"
              ? "Update this event's details."
              : "Schedule a one-off match/cup game or a recurring weekly training."}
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
              One-off Event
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
              Weekly Training Series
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
              <label className="block text-sm font-medium text-slate-700 mb-1">Event Type</label>
              <select
                value={type}
                onChange={(e) => setType(e.target.value as EventType)}
                className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm focus:border-court-500 focus:outline-none focus:ring-2 focus:ring-court-500/20"
              >
                {(Object.keys(EVENT_TYPE_LABELS) as EventType[]).map((t) => (
                  <option key={t} value={t}>
                    {EVENT_TYPE_LABELS[t]}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">
                Min. Participants (optional)
              </label>
              <input
                type="number"
                min={1}
                max={100}
                value={minParticipants}
                onChange={(e) => setMinParticipants(e.target.value)}
                placeholder="e.g. 6"
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-court-500 focus:outline-none focus:ring-2 focus:ring-court-500/20"
              />
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Title</label>
            <input
              type="text"
              required
              minLength={2}
              maxLength={120}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={isSeries ? "e.g. Tuesday Hall Training" : "e.g. Cup Quarterfinal"}
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-court-500 focus:outline-none focus:ring-2 focus:ring-court-500/20"
            />
          </div>

          {isSeries ? (
            <>
              <div className="grid gap-4 sm:grid-cols-3">
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">Weekday</label>
                  <select
                    value={weekday}
                    onChange={(e) => setWeekday(Number(e.target.value))}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm focus:border-court-500 focus:outline-none focus:ring-2 focus:ring-court-500/20"
                  >
                    {WEEKDAYS.map((w) => (
                      <option key={w.value} value={w.value}>
                        {w.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">
                    Start Time
                  </label>
                  <input
                    type="time"
                    required
                    value={startTime}
                    onChange={(e) => setStartTime(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-court-500 focus:outline-none focus:ring-2 focus:ring-court-500/20"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">End Time</label>
                  <input
                    type="time"
                    required
                    value={endTime}
                    onChange={(e) => setEndTime(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-court-500 focus:outline-none focus:ring-2 focus:ring-court-500/20"
                  />
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">
                    Valid From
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
                    Valid Until (optional)
                  </label>
                  <input
                    type="date"
                    value={validUntil}
                    onChange={(e) => setValidUntil(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-court-500 focus:outline-none focus:ring-2 focus:ring-court-500/20"
                  />
                </div>
              </div>
            </>
          ) : (
            <>
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">Starts</label>
                  <input
                    type="datetime-local"
                    required
                    value={startsAt}
                    onChange={(e) => setStartsAt(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-court-500 focus:outline-none focus:ring-2 focus:ring-court-500/20"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">Ends</label>
                  <input
                    type="datetime-local"
                    required
                    value={endsAt}
                    onChange={(e) => setEndsAt(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-court-500 focus:outline-none focus:ring-2 focus:ring-court-500/20"
                  />
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">
                  Response Deadline (optional)
                </label>
                <input
                  type="datetime-local"
                  value={responseDeadline}
                  onChange={(e) => setResponseDeadline(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-court-500 focus:outline-none focus:ring-2 focus:ring-court-500/20"
                />
              </div>
            </>
          )}

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">
              Location / Venue (optional)
            </label>
            <input
              type="text"
              maxLength={160}
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              placeholder="e.g. Sporthalle Nord, Court 2"
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-court-500 focus:outline-none focus:ring-2 focus:ring-court-500/20"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">
              Description / Notes (optional)
            </label>
            <textarea
              rows={3}
              maxLength={2000}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Meeting point, jersey colors, equipment..."
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-court-500 focus:outline-none focus:ring-2 focus:ring-court-500/20"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Link
              to={mode === "edit" && eventId ? `/events/${eventId}` : `/teams/${resolvedTeamId ?? ""}`}
              className="rounded-xl border border-slate-300 px-4 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </Link>
            <button
              type="submit"
              disabled={saving}
              className="rounded-xl bg-court-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-court-700 disabled:opacity-60"
            >
              {saving
                ? "Saving..."
                : mode === "edit"
                  ? "Save Changes"
                  : isSeries
                    ? "Create Weekly Series"
                    : "Create Event"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
