import React, { useCallback, useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Calendar, ChevronRight, Plus, Shield, Users } from "lucide-react";
import { api, ApiError, type TeamSummaryDTO } from "../lib/api";
import { TeamLogo } from "../components/TeamLogo";
import { formatDateTimeShort } from "../lib/format";

export function TeamsPage() {
  const navigate = useNavigate();
  const [teams, setTeams] = useState<TeamSummaryDTO[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [showCreate, setShowCreate] = useState(false);
  const [name, setName] = useState("");
  const [sport, setSport] = useState("volleyball");
  const [creating, setCreating] = useState(false);

  const loadTeams = useCallback(async () => {
    try {
      setLoading(true);
      const res = await api.getTeams();
      setTeams(res.teams);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to load teams");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadTeams();
  }, [loadTeams]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setCreating(true);
    try {
      const res = await api.createTeam({ name, sport });
      setName("");
      setShowCreate(false);
      navigate(`/teams/${res.team.id}`);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to create team");
    } finally {
      setCreating(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">My Teams</h1>
          <p className="text-sm text-slate-500">Select a team or create a new squad.</p>
        </div>
        <button
          type="button"
          onClick={() => setShowCreate((v) => !v)}
          className="inline-flex items-center gap-1.5 rounded-xl bg-court-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-court-700"
        >
          <Plus className="h-4 w-4" />
          Create Team
        </button>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {error}
        </div>
      )}

      {showCreate && (
        <form
          onSubmit={handleCreate}
          className="rounded-2xl border border-court-200 bg-white p-5 shadow-sm space-y-4"
        >
          <h2 className="text-base font-semibold text-slate-900">Create a new team</h2>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Team Name</label>
              <input
                type="text"
                required
                minLength={2}
                maxLength={80}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. VC Smash Mixed 1"
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm focus:border-court-500 focus:outline-none focus:ring-2 focus:ring-court-500/20"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Sport</label>
              <input
                type="text"
                required
                minLength={2}
                maxLength={40}
                value={sport}
                onChange={(e) => setSport(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm focus:border-court-500 focus:outline-none focus:ring-2 focus:ring-court-500/20"
              />
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowCreate(false)}
              className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={creating}
              className="rounded-xl bg-court-600 px-4 py-2 text-sm font-semibold text-white hover:bg-court-700 disabled:opacity-60"
            >
              {creating ? "Creating..." : "Create Team"}
            </button>
          </div>
        </form>
      )}

      {loading ? (
        <div className="grid gap-4 sm:grid-cols-2">
          {[1, 2].map((n) => (
            <div key={n} className="h-32 animate-pulse rounded-2xl bg-slate-200/70" />
          ))}
        </div>
      ) : teams.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center">
          <Users className="mx-auto h-10 w-10 text-slate-400" />
          <h2 className="mt-3 text-lg font-semibold text-slate-900">No teams yet</h2>
          <p className="mt-1 text-sm text-slate-500">
            Create your first team above or ask a captain for an invite link.
          </p>
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2">
          {teams.map((team) => (
            <Link
              key={team.id}
              to={`/teams/${team.id}`}
              className="group flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition hover:border-court-300 hover:shadow"
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-3">
                    {team.hasLogo && <TeamLogo teamId={team.id} className="h-10 w-10" />}
                    <div className="min-w-0">
                      <h2 className="text-lg font-bold text-slate-900 group-hover:text-court-700">
                        {team.name}
                      </h2>
                      <p className="text-xs uppercase tracking-wider text-slate-400 font-semibold mt-0.5">
                        {team.sport}
                      </p>
                    </div>
                  </div>
                  {team.role === "ADMIN" ? (
                    <span className="inline-flex items-center gap-1 rounded-full bg-court-50 px-2.5 py-0.5 text-xs font-semibold text-court-700 border border-court-200">
                      <Shield className="h-3 w-3" /> Admin
                    </span>
                  ) : (
                    <span className="inline-flex items-center rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-600">
                      Member
                    </span>
                  )}
                </div>

                <div className="mt-4 flex items-center gap-4 text-sm text-slate-600">
                  <span className="inline-flex items-center gap-1.5">
                    <Users className="h-4 w-4 text-slate-400" />
                    {team.memberCount} {team.memberCount === 1 ? "member" : "members"}
                  </span>
                </div>
              </div>

              <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3 text-xs text-slate-500">
                {team.nextEvent ? (
                  <span className="inline-flex items-center gap-1.5 truncate">
                    <Calendar className="h-3.5 w-3.5 text-court-500 shrink-0" />
                    <span className="truncate">
                      Next: <strong className="text-slate-700">{team.nextEvent.title}</strong> (
                      {formatDateTimeShort(team.nextEvent.startsAt)})
                    </span>
                  </span>
                ) : (
                  <span>No upcoming events</span>
                )}
                <ChevronRight className="h-4 w-4 shrink-0 text-slate-400 group-hover:text-court-600" />
              </div>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
