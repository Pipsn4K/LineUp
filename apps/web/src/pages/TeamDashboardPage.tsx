import { useCallback, useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import type { AttendanceStatus } from "@teamplaner/shared";
import {
  AlertTriangle,
  ArrowLeft,
  Calendar,
  Check,
  Clock,
  HelpCircle,
  ListFilter,
  Plus,
  Settings,
  UserPlus,
  X,
} from "lucide-react";
import { api, ApiError, type EventSummaryDTO, type TeamSummaryDTO } from "../lib/api";
import { formatDateTimeShort, formatEventDateRange } from "../lib/format";
import { EventBadge } from "../components/EventBadge";
import { EventLocation } from "../components/EventLocation";
import { TeamLogo } from "../components/TeamLogo";
import { useTranslation } from "../i18n/translations";

export function TeamDashboardPage() {
  const { language, t } = useTranslation();
  const { teamId } = useParams<{ teamId: string }>();
  const [team, setTeam] = useState<TeamSummaryDTO | null>(null);
  const [events, setEvents] = useState<EventSummaryDTO[]>([]);
  const [historyTeamId, setHistoryTeamId] = useState<string>();
  const [oneOffOnly, setOneOffOnly] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [updatingEventId, setUpdatingEventId] = useState<string | null>(null);

  const isAdmin = team?.id === teamId && team?.role === "ADMIN";
  const includePast = isAdmin && historyTeamId === teamId;

  const loadData = useCallback(async () => {
    if (!teamId) return;
    try {
      setLoading(true);
      const [teamRes, eventsRes] = await Promise.all([
        api.getTeam(teamId),
        api.getTeamEvents(teamId, includePast),
      ]);
      setTeam(teamRes.team);
      setEvents(eventsRes.events);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : t.teamDashboard.failedToLoad);
    } finally {
      setLoading(false);
    }
  }, [teamId, includePast, t.teamDashboard.failedToLoad]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const handleQuickAttendance = async (event: EventSummaryDTO, status: AttendanceStatus) => {
    setUpdatingEventId(event.id);
    setError(null);
    try {
      await api.upsertAttendance(event.id, {
        status,
        comment: event.myAttendance?.comment ?? null,
      });
      await loadData();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : t.teamDashboard.couldNotUpdateResponse);
    } finally {
      setUpdatingEventId(null);
    }
  };

  if (loading && !team) {
    return (
      <div className="space-y-4">
        <div className="h-24 animate-pulse rounded-2xl bg-slate-200/70" />
        <div className="h-40 animate-pulse rounded-2xl bg-slate-200/70" />
      </div>
    );
  }

  if (!team) {
    return (
      <div className="rounded-2xl border border-rose-200 bg-rose-50 p-6 text-rose-700">
        {error ?? t.teamDashboard.teamNotFound}
      </div>
    );
  }

  const visibleEvents = oneOffOnly ? events.filter((event) => event.seriesId === null) : events;

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <Link
            to="/teams"
            className="inline-flex items-center gap-1 text-xs font-medium text-slate-500 hover:text-slate-800 mb-1"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> {t.teamDashboard.allTeams}
          </Link>
          <div className="flex items-center gap-3">
            {team.hasLogo && <TeamLogo teamId={team.id} className="h-12 w-12" />}
            <div className="min-w-0">
              <h1 className="text-2xl font-bold text-slate-900">{team.name}</h1>
              <p className="text-sm text-slate-500">
                {team.memberCount} {team.memberCount === 1 ? t.common.memberSingular : t.common.memberPlural} ·{" "}
                {isAdmin ? t.common.admin : t.common.member}
              </p>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link
            to={`/teams/${team.id}/manage`}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            <Settings className="h-4 w-4" />
            {isAdmin ? t.teamDashboard.manageAndInvites : t.teamDashboard.members}
          </Link>
          {isAdmin && (
            <Link
              to={`/teams/${team.id}/events/new`}
              className="inline-flex items-center gap-1.5 rounded-xl bg-court-600 px-3.5 py-2 text-sm font-semibold text-white shadow-sm hover:bg-court-700"
            >
              <Plus className="h-4 w-4" />
              {t.teamDashboard.newEvent}
            </Link>
          )}
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {error}
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-3">
        <div className="flex flex-wrap items-center gap-2">
          {isAdmin ? (
            <div className="inline-flex rounded-xl bg-slate-200/70 p-1 text-xs font-semibold">
              <button
                type="button"
                aria-pressed={!includePast}
                onClick={() => setHistoryTeamId(undefined)}
                className={`rounded-lg px-3 py-1.5 transition ${
                  !includePast ? "bg-white text-slate-900 shadow-sm" : "text-slate-600"
                }`}
              >
                {t.teamDashboard.upcoming}
              </button>
              <button
                type="button"
                aria-pressed={includePast}
                onClick={() => setHistoryTeamId(teamId)}
                className={`rounded-lg px-3 py-1.5 transition ${
                  includePast ? "bg-white text-slate-900 shadow-sm" : "text-slate-600"
                }`}
              >
                {t.teamDashboard.allEvents}
              </button>
            </div>
          ) : (
            <span className="text-xs font-semibold text-slate-700">{t.teamDashboard.upcoming}</span>
          )}
          <button
            type="button"
            aria-pressed={oneOffOnly}
            onClick={() => setOneOffOnly((enabled) => !enabled)}
            className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold transition ${
              oneOffOnly
                ? "border-court-500 bg-court-50 text-court-700 hover:bg-court-100"
                : "border-slate-300 bg-white text-slate-600 hover:bg-slate-50"
            }`}
          >
            <ListFilter aria-hidden="true" className="h-4 w-4" />
            {t.teamDashboard.oneOffOnly}
          </button>
        </div>
        <span className="text-xs text-slate-500">
          {visibleEvents.length} {visibleEvents.length === 1 ? t.common.eventSingular : t.common.eventPlural}
        </span>
      </div>

      {visibleEvents.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center">
          <Calendar className="mx-auto h-10 w-10 text-slate-400" />
          <h2 className="mt-3 text-base font-semibold text-slate-900">
            {oneOffOnly ? t.teamDashboard.noOneOffEvents : t.teamDashboard.noUpcomingTitle}
          </h2>
          {!oneOffOnly && (
            <p className="mt-1 text-sm text-slate-500">
              {isAdmin ? t.teamDashboard.noUpcomingAdmin : t.teamDashboard.noUpcomingMember}
            </p>
          )}
        </div>
      ) : (
        <div className="space-y-3">
          {visibleEvents.map((ev) => {
            const { dateLabel, timeLabel } = formatEventDateRange(ev.startsAt, ev.endsAt, language);
            const myStatus = ev.myAttendance?.status;
            const deadlinePassed =
              ev.responseDeadline !== null && new Date() > new Date(ev.responseDeadline);
            const disabled = ev.cancelled || (deadlinePassed && !ev.allowsLateResponses) ||
              updatingEventId === ev.id;

            return (
              <div
                key={ev.id}
                className={`rounded-2xl border bg-white p-4 sm:p-5 shadow-sm transition ${
                  ev.cancelled ? "border-rose-200 bg-rose-50/30 opacity-80" : "border-slate-200"
                }`}
              >
                <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                  <div className="relative flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <EventBadge type={ev.type} cancelled={ev.cancelled} seriesId={ev.seriesId} />
                      {ev.belowMinParticipants && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 border border-amber-200 px-2.5 py-0.5 text-xs font-medium text-amber-800">
                          <AlertTriangle className="h-3 w-3" />
                          {t.teamDashboard.tooFew(ev.counts.totalConfirmed, ev.minParticipants)}
                        </span>
                      )}
                    </div>

                    <h2 className="mt-2 text-lg font-bold text-slate-900 truncate">
                      <Link
                        to={`/events/${ev.id}`}
                        className="hover:text-court-700 after:absolute after:inset-0"
                      >
                        {ev.title}
                      </Link>
                    </h2>

                    <div className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-slate-600">
                      <span className="inline-flex items-center gap-1.5">
                        <Calendar className="h-4 w-4 text-slate-400" />
                        {dateLabel} · {timeLabel}
                      </span>
                      <EventLocation location={ev.location} />
                      {ev.allowsLateResponses && ev.responseDeadline && (
                        <span className="inline-flex items-center gap-1.5">
                          <Clock className="h-4 w-4 text-slate-400" />
                          {t.eventDetail.rsvpBy} {formatDateTimeShort(ev.responseDeadline, language)}
                          {deadlinePassed && t.eventDetail.deadlinePassed}
                        </span>
                      )}
                    </div>

                    <div className="mt-3 flex flex-wrap items-center gap-2 text-xs font-medium">
                      <span className="rounded-lg bg-emerald-50 px-2.5 py-1 text-emerald-700">
                        {t.teamDashboard.goingCount(ev.counts.yes)}
                      </span>
                      <span className="rounded-lg bg-amber-50 px-2.5 py-1 text-amber-700">
                        {t.teamDashboard.maybeCount(ev.counts.maybe)}
                      </span>
                      <span className="rounded-lg bg-rose-50 px-2.5 py-1 text-rose-700">
                        {t.teamDashboard.declinedCount(ev.counts.no)}
                      </span>
                      <span className="rounded-lg bg-slate-100 px-2.5 py-1 text-slate-600">
                        {t.teamDashboard.openCount(ev.counts.open)}
                      </span>
                      {ev.counts.guests > 0 && (
                        <span className="inline-flex items-center gap-1 rounded-lg bg-indigo-50 px-2.5 py-1 text-indigo-700">
                          <UserPlus className="h-3 w-3" />
                          {ev.counts.guests} {ev.counts.guests === 1 ? t.common.guestSingular : t.common.guestPlural}
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="flex sm:flex-col items-stretch sm:items-end justify-between gap-2 pt-2 sm:pt-0 border-t sm:border-t-0 border-slate-100">
                    <div className="grid grid-cols-3 gap-1.5 flex-1 sm:flex-initial">
                      <button
                        type="button"
                        disabled={disabled}
                        onClick={() => handleQuickAttendance(ev, "YES")}
                        aria-label={t.teamDashboard.acceptAria}
                        className={`inline-flex items-center justify-center gap-1 rounded-xl border px-3 py-2 text-xs font-semibold transition disabled:opacity-50 ${
                          myStatus === "YES"
                            ? "border-emerald-600 bg-emerald-600 text-white shadow-sm"
                            : "border-slate-200 bg-white text-slate-700 hover:border-emerald-300 hover:bg-emerald-50"
                        }`}
                      >
                        <Check className="h-4 w-4" />
                        <span>{t.teamDashboard.yes}</span>
                      </button>

                      <button
                        type="button"
                        disabled={disabled}
                        onClick={() => handleQuickAttendance(ev, "MAYBE")}
                        aria-label={t.teamDashboard.maybeAria}
                        className={`inline-flex items-center justify-center gap-1 rounded-xl border px-3 py-2 text-xs font-semibold transition disabled:opacity-50 ${
                          myStatus === "MAYBE"
                            ? "border-amber-500 bg-amber-500 text-white shadow-sm"
                            : "border-slate-200 bg-white text-slate-700 hover:border-amber-300 hover:bg-amber-50"
                        }`}
                      >
                        <HelpCircle className="h-4 w-4" />
                        <span>{t.teamDashboard.maybe}</span>
                      </button>

                      <button
                        type="button"
                        disabled={disabled}
                        onClick={() => handleQuickAttendance(ev, "NO")}
                        aria-label={t.teamDashboard.declineAria}
                        className={`inline-flex items-center justify-center gap-1 rounded-xl border px-3 py-2 text-xs font-semibold transition disabled:opacity-50 ${
                          myStatus === "NO"
                            ? "border-rose-600 bg-rose-600 text-white shadow-sm"
                            : "border-slate-200 bg-white text-slate-700 hover:border-rose-300 hover:bg-rose-50"
                        }`}
                      >
                        <X className="h-4 w-4" />
                        <span>{t.teamDashboard.no}</span>
                      </button>
                    </div>

                    {ev.myAttendance?.isLate && (
                      <span className="self-center text-xs font-medium text-amber-800 sm:self-end">
                        {t.eventDetail.lateResponse}
                      </span>
                    )}

                    <Link
                      to={`/events/${ev.id}`}
                      className="inline-flex items-center justify-center rounded-xl px-3 py-1.5 text-xs font-semibold text-court-600 hover:bg-court-50"
                    >
                      {t.teamDashboard.detailsAndGuests}
                    </Link>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
