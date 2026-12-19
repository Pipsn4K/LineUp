import React, { useCallback, useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import type { AttendanceStatus, TeamRole } from "@teamplaner/shared";
import {
  AlertTriangle,
  ArrowLeft,
  Ban,
  Calendar,
  Check,
  Clock,
  Download,
  Edit3,
  HelpCircle,
  MapPin,
  RotateCcw,
  Trash2,
  UserPlus,
  X,
} from "lucide-react";
import {
  api,
  API_BASE,
  ApiError,
  getStoredTokens,
  type AttendanceOverviewDTO,
  type EventDetailDTO,
} from "../lib/api";
import { useAuth } from "../context/AuthContext";
import { formatDateTimeShort, formatEventDateRange } from "../lib/format";
import { EventBadge } from "../components/EventBadge";

export function EventDetailPage() {
  const { eventId } = useParams<{ eventId: string }>();
  const { user } = useAuth();

  const [event, setEvent] = useState<EventDetailDTO | null>(null);
  const [myRole, setMyRole] = useState<TeamRole>("MEMBER");
  const [overview, setOverview] = useState<AttendanceOverviewDTO | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [selectedStatus, setSelectedStatus] = useState<AttendanceStatus>("YES");
  const [comment, setComment] = useState("");
  const [savingAttendance, setSavingAttendance] = useState(false);

  const [guestName, setGuestName] = useState("");
  const [guestNote, setGuestNote] = useState("");
  const [addingGuest, setAddingGuest] = useState(false);

  const loadData = useCallback(async () => {
    if (!eventId) return;
    try {
      setLoading(true);
      const [evRes, attRes] = await Promise.all([
        api.getEvent(eventId),
        api.getAttendance(eventId),
      ]);
      setEvent(evRes.event);
      setMyRole(evRes.myRole);
      setOverview(attRes);

      const mine = [...attRes.yes, ...attRes.maybe, ...attRes.no].find(
        (p) => p.userId === user?.id
      );
      if (mine) {
        setSelectedStatus(mine.status);
        setComment(mine.comment ?? "");
      }
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to load event");
    } finally {
      setLoading(false);
    }
  }, [eventId, user?.id]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const handleSaveAttendance = async (status: AttendanceStatus) => {
    if (!event) return;
    setSelectedStatus(status);
    setSavingAttendance(true);
    setError(null);
    try {
      await api.upsertAttendance(event.id, {
        status,
        comment: comment.trim() || null,
      });
      await loadData();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not save response");
    } finally {
      setSavingAttendance(false);
    }
  };

  const handleAddGuest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!event) return;
    setAddingGuest(true);
    setError(null);
    try {
      await api.addGuest(event.id, {
        name: guestName,
        note: guestNote.trim() || null,
      });
      setGuestName("");
      setGuestNote("");
      await loadData();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not add guest player");
    } finally {
      setAddingGuest(false);
    }
  };

  const handleRemoveGuest = async (guestId: string) => {
    if (!event) return;
    setError(null);
    try {
      await api.removeGuest(event.id, guestId);
      await loadData();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not remove guest player");
    }
  };

  const handleToggleCancel = async () => {
    if (!event) return;
    setError(null);
    try {
      await api.cancelEvent(event.id, !event.cancelled);
      await loadData();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not update event status");
    }
  };

  const handleDownloadIcs = async () => {
    if (!event) return;
    const { accessToken } = getStoredTokens();
    const res = await fetch(`${API_BASE}/events/${event.id}/ics`, {
      headers: accessToken ? { Authorization: `Bearer ${accessToken}` } : {},
      credentials: "include",
    });
    if (!res.ok) return;
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${event.title.toLowerCase().replace(/[^a-z0-9]+/g, "-")}.ics`;
    a.click();
    URL.revokeObjectURL(url);
  };

  if (loading && !event) {
    return (
      <div className="space-y-4">
        <div className="h-36 animate-pulse rounded-2xl bg-slate-200/70" />
        <div className="h-56 animate-pulse rounded-2xl bg-slate-200/70" />
      </div>
    );
  }

  if (!event || !overview) {
    return (
      <div className="rounded-2xl border border-rose-200 bg-rose-50 p-6 text-rose-700">
        {error ?? "Event not found"}
      </div>
    );
  }

  const { dateLabel, timeLabel } = formatEventDateRange(event.startsAt, event.endsAt);
  const isAdmin = myRole === "ADMIN";
  const deadlinePassed =
    event.responseDeadline !== null && new Date() > new Date(event.responseDeadline);
  const responseLocked = event.cancelled || deadlinePassed;
  const belowMin =
    !event.cancelled &&
    event.minParticipants !== null &&
    overview.counts.totalConfirmed < event.minParticipants;

  const myCurrent = [...overview.yes, ...overview.maybe, ...overview.no].find(
    (p) => p.userId === user?.id
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Link
          to={`/teams/${event.teamId}`}
          className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-slate-900"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to {event.team.name}
        </Link>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleDownloadIcs}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <Download className="h-3.5 w-3.5" />
            Calendar (.ics)
          </button>

          {isAdmin && (
            <>
              <Link
                to={`/events/${event.id}/edit`}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                <Edit3 className="h-3.5 w-3.5" />
                Edit Event
              </Link>
              {event.seriesId && (
                <Link
                  to={`/events/${event.id}/series/edit`}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  <Edit3 className="h-3.5 w-3.5" />
                  Edit Series
                </Link>
              )}
              {!event.cancelledBySeriesEnd && (
                <button
                  type="button"
                  onClick={handleToggleCancel}
                  className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold ${
                    event.cancelled
                      ? "border-emerald-300 bg-emerald-50 text-emerald-800 hover:bg-emerald-100"
                      : "border-rose-300 bg-rose-50 text-rose-700 hover:bg-rose-100"
                  }`}
                >
                  {event.cancelled ? (
                    <>
                      <RotateCcw className="h-3.5 w-3.5" /> Restore Event
                    </>
                  ) : (
                    <>
                      <Ban className="h-3.5 w-3.5" /> Cancel Event
                    </>
                  )}
                </button>
              )}
            </>
          )}
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {error}
        </div>
      )}

      {/* Header card */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 shadow-sm space-y-4">
        <div className="flex flex-wrap items-center gap-2">
          <EventBadge type={event.type} cancelled={event.cancelled} seriesId={event.seriesId} />
          {belowMin && (
            <span className="inline-flex items-center gap-1 rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-xs font-semibold text-amber-800">
              <AlertTriangle className="h-3.5 w-3.5" />
              Too few confirmations ({overview.counts.totalConfirmed}/{event.minParticipants})
            </span>
          )}
        </div>

        <div>
          <h1 className="text-2xl font-bold text-slate-900">{event.title}</h1>
          <div className="mt-2 flex flex-wrap gap-x-5 gap-y-1.5 text-sm text-slate-600">
            <span className="inline-flex items-center gap-1.5">
              <Calendar className="h-4 w-4 text-slate-400" />
              {dateLabel} · {timeLabel}
            </span>
            {event.location && (
              <span className="inline-flex items-center gap-1.5">
                <MapPin className="h-4 w-4 text-slate-400" />
                {event.location}
              </span>
            )}
            {event.responseDeadline && (
              <span className="inline-flex items-center gap-1.5">
                <Clock className="h-4 w-4 text-slate-400" />
                RSVP by {formatDateTimeShort(event.responseDeadline)}
                {deadlinePassed && " (closed)"}
              </span>
            )}
          </div>
          {event.description && (
            <p className="mt-3 whitespace-pre-line text-sm text-slate-700 bg-slate-50 rounded-xl p-3.5 border border-slate-100">
              {event.description}
            </p>
          )}
        </div>
      </div>

      {/* My response */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-bold text-slate-900">Your Response</h2>
          {myCurrent && (
            <span className="text-xs font-medium text-slate-500">
              Current: <strong className="text-slate-800">{myCurrent.status}</strong>
            </span>
          )}
        </div>

        <div className="grid grid-cols-3 gap-2">
          <button
            type="button"
            disabled={responseLocked || savingAttendance}
            onClick={() => handleSaveAttendance("YES")}
            className={`flex items-center justify-center gap-1.5 rounded-xl border py-2.5 text-sm font-semibold transition disabled:opacity-50 ${
              myCurrent?.status === "YES"
                ? "border-emerald-600 bg-emerald-600 text-white shadow-sm"
                : "border-slate-300 bg-white text-slate-700 hover:bg-emerald-50"
            }`}
          >
            <Check className="h-4 w-4" /> Going
          </button>
          <button
            type="button"
            disabled={responseLocked || savingAttendance}
            onClick={() => handleSaveAttendance("MAYBE")}
            className={`flex items-center justify-center gap-1.5 rounded-xl border py-2.5 text-sm font-semibold transition disabled:opacity-50 ${
              myCurrent?.status === "MAYBE"
                ? "border-amber-500 bg-amber-500 text-white shadow-sm"
                : "border-slate-300 bg-white text-slate-700 hover:bg-amber-50"
            }`}
          >
            <HelpCircle className="h-4 w-4" /> Maybe
          </button>
          <button
            type="button"
            disabled={responseLocked || savingAttendance}
            onClick={() => handleSaveAttendance("NO")}
            className={`flex items-center justify-center gap-1.5 rounded-xl border py-2.5 text-sm font-semibold transition disabled:opacity-50 ${
              myCurrent?.status === "NO"
                ? "border-rose-600 bg-rose-600 text-white shadow-sm"
                : "border-slate-300 bg-white text-slate-700 hover:bg-rose-50"
            }`}
          >
            <X className="h-4 w-4" /> Decline
          </button>
        </div>

        <div className="flex flex-col sm:flex-row gap-2">
          <input
            type="text"
            maxLength={500}
            disabled={responseLocked}
            value={comment}
            onChange={(e) => setComment(e.target.value)}
            placeholder="Optional comment (e.g. arriving 10 min late, bringing balls)"
            className="flex-1 rounded-xl border border-slate-300 px-3.5 py-2 text-sm focus:border-court-500 focus:outline-none focus:ring-2 focus:ring-court-500/20 disabled:bg-slate-100"
          />
          <button
            type="button"
            disabled={responseLocked || savingAttendance}
            onClick={() => handleSaveAttendance(myCurrent?.status ?? selectedStatus)}
            className="rounded-xl bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
          >
            Save Note
          </button>
        </div>
      </div>

      {/* Participant groups */}
      <div className="grid gap-4 md:grid-cols-2">
        <ParticipantGroup
          title={`Going (${overview.counts.yes})`}
          badgeClass="bg-emerald-100 text-emerald-800"
          items={overview.yes}
          emptyText="No confirmations yet."
        />
        <ParticipantGroup
          title={`Maybe (${overview.counts.maybe})`}
          badgeClass="bg-amber-100 text-amber-800"
          items={overview.maybe}
          emptyText="Nobody marked maybe."
        />
        <ParticipantGroup
          title={`Declined (${overview.counts.no})`}
          badgeClass="bg-rose-100 text-rose-800"
          items={overview.no}
          emptyText="No declines."
        />
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-sm font-bold text-slate-900">
              Not Responded Yet ({overview.counts.open})
            </h3>
            <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-600">
              Open
            </span>
          </div>
          {overview.open.length === 0 ? (
            <p className="text-sm text-slate-400">Everyone has responded!</p>
          ) : (
            <ul className="space-y-2">
              {overview.open.map((m) => (
                <li
                  key={m.userId}
                  className="flex items-center justify-between rounded-xl bg-slate-50 px-3 py-2 text-sm text-slate-700"
                >
                  <span>{m.displayName}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      {/* Guest Players */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-base font-bold text-slate-900">
              Guest Players ({overview.guests.length})
            </h2>
            <p className="text-xs text-slate-500">
              Total confirmed players (members + guests):{" "}
              <strong>{overview.counts.totalConfirmed}</strong>
            </p>
          </div>
        </div>

        {overview.guests.length > 0 && (
          <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200">
            {overview.guests.map((g) => {
              const canRemove = isAdmin || g.addedById === user?.id;
              return (
                <li
                  key={g.id}
                  className="flex items-center justify-between gap-3 px-4 py-3 text-sm"
                >
                  <div className="min-w-0">
                    <p className="font-semibold text-slate-900">{g.name}</p>
                    <p className="text-xs text-slate-500">
                      Added by {g.addedByName}
                      {g.note ? ` · "${g.note}"` : ""}
                    </p>
                  </div>
                  {canRemove && (
                    <button
                      type="button"
                      onClick={() => handleRemoveGuest(g.id)}
                      title="Remove guest"
                      className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  )}
                </li>
              );
            })}
          </ul>
        )}

        {!event.cancelled && (
          <form onSubmit={handleAddGuest} className="grid gap-2 sm:grid-cols-[1fr_1fr_auto]">
            <input
              type="text"
              required
              maxLength={80}
              value={guestName}
              onChange={(e) => setGuestName(e.target.value)}
              placeholder="Guest name (e.g. Max)"
              className="rounded-xl border border-slate-300 px-3.5 py-2 text-sm focus:border-court-500 focus:outline-none focus:ring-2 focus:ring-court-500/20"
            />
            <input
              type="text"
              maxLength={300}
              value={guestNote}
              onChange={(e) => setGuestNote(e.target.value)}
              placeholder="Optional note (e.g. setter)"
              className="rounded-xl border border-slate-300 px-3.5 py-2 text-sm focus:border-court-500 focus:outline-none focus:ring-2 focus:ring-court-500/20"
            />
            <button
              type="submit"
              disabled={addingGuest}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-court-600 px-4 py-2 text-sm font-semibold text-white hover:bg-court-700 disabled:opacity-60"
            >
              <UserPlus className="h-4 w-4" />
              Add Guest
            </button>
          </form>
        )}
      </div>
    </div>
  );
}

function ParticipantGroup({
  title,
  badgeClass,
  items,
  emptyText,
}: {
  title: string;
  badgeClass: string;
  items: AttendanceOverviewDTO["yes"];
  emptyText: string;
}) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="flex items-center justify-between mb-3">
        <h3 className="text-sm font-bold text-slate-900">{title}</h3>
        <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${badgeClass}`}>
          {items.length}
        </span>
      </div>
      {items.length === 0 ? (
        <p className="text-sm text-slate-400">{emptyText}</p>
      ) : (
        <ul className="space-y-2">
          {items.map((p) => (
            <li key={p.userId} className="rounded-xl bg-slate-50 px-3 py-2 text-sm">
              <div className="font-medium text-slate-900">{p.displayName}</div>
              {p.comment && <p className="mt-0.5 text-xs text-slate-600">“{p.comment}”</p>}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
