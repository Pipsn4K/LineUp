import React, { useCallback, useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import type { TeamRole } from "@teamplaner/shared";
import {
  ArrowLeft,
  Check,
  Copy,
  Link2,
  Shield,
  ShieldOff,
  Trash2,
  UserMinus,
} from "lucide-react";
import {
  api,
  ApiError,
  type InviteDTO,
  type TeamMemberDTO,
  type TeamSummaryDTO,
} from "../lib/api";
import { useAuth } from "../context/AuthContext";
import { formatDateTimeShort } from "../lib/format";
import { TeamLogoSettings } from "../components/TeamLogoSettings";
import { useTranslation } from "../i18n/translations";

export function TeamManagePage() {
  const { language, t } = useTranslation();
  const { teamId } = useParams<{ teamId: string }>();
  const { user } = useAuth();
  const navigate = useNavigate();

  const [team, setTeam] = useState<TeamSummaryDTO | null>(null);
  const [members, setMembers] = useState<TeamMemberDTO[]>([]);
  const [invites, setInvites] = useState<InviteDTO[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [expiresInDays, setExpiresInDays] = useState("14");
  const [maxUses, setMaxUses] = useState("");
  const [creatingInvite, setCreatingInvite] = useState(false);
  const [copiedToken, setCopiedToken] = useState<string | null>(null);

  const [teamNameEdit, setTeamNameEdit] = useState("");
  const [savingTeam, setSavingTeam] = useState(false);

  const loadData = useCallback(async () => {
    if (!teamId) return;
    try {
      setLoading(true);
      const [teamRes, membersRes] = await Promise.all([
        api.getTeam(teamId),
        api.getMembers(teamId),
      ]);
      setTeam(teamRes.team);
      setTeamNameEdit(teamRes.team.name);
      setMembers(membersRes.members);

      if (teamRes.team.role === "ADMIN") {
        const invRes = await api.getInvites(teamId);
        setInvites(invRes.invites);
      }
    } catch (err) {
      setError(err instanceof ApiError ? err.message : t.teamManage.failedToLoad);
    } finally {
      setLoading(false);
    }
  }, [teamId, t.teamManage.failedToLoad]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const isAdmin = team?.role === "ADMIN";
  const adminCount = members.filter((m) => m.role === "ADMIN").length;

  const buildJoinUrl = (token: string) => {
    const base = import.meta.env.BASE_URL || "/";
    const normalizedBase = base.endsWith("/") ? base.slice(0, -1) : base;
    if (import.meta.env.VITE_USE_HASH_ROUTER === "true") {
      return `${window.location.origin}${normalizedBase}/#/join/${token}`;
    }
    return `${window.location.origin}${normalizedBase}/join/${token}`;
  };

  const handleCopy = async (token: string) => {
    const url = buildJoinUrl(token);
    await navigator.clipboard.writeText(url);
    setCopiedToken(token);
    setTimeout(() => setCopiedToken(null), 2000);
  };

  const handleCreateInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!teamId) return;
    setCreatingInvite(true);
    setError(null);
    try {
      await api.createInvite(teamId, {
        expiresInDays: expiresInDays.trim() ? Number(expiresInDays) : null,
        maxUses: maxUses.trim() ? Number(maxUses) : null,
      });
      await loadData();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : t.teamManage.failedCreateInvite);
    } finally {
      setCreatingInvite(false);
    }
  };

  const handleRevokeInvite = async (inviteId: string) => {
    if (!teamId) return;
    setError(null);
    try {
      await api.revokeInvite(teamId, inviteId);
      await loadData();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : t.teamManage.failedRevokeInvite);
    }
  };

  const handleToggleRole = async (member: TeamMemberDTO) => {
    if (!teamId) return;
    setError(null);
    const nextRole: TeamRole = member.role === "ADMIN" ? "MEMBER" : "ADMIN";
    try {
      await api.updateMember(teamId, member.userId, { role: nextRole });
      await loadData();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : t.teamManage.couldNotChangeRole);
    }
  };

  const handleToggleTrainer = async (member: TeamMemberDTO) => {
    if (!teamId) return;
    setError(null);
    try {
      await api.updateMember(teamId, member.userId, { isTrainer: !member.isTrainer });
      await loadData();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : t.teamManage.failedChangeTrainer);
    }
  };

  const handleRemoveMember = async (member: TeamMemberDTO) => {
    if (!teamId) return;
    const isSelf = member.userId === user?.id;
    const confirmed = window.confirm(
      isSelf
        ? t.teamManage.confirmLeave(team?.name)
        : t.teamManage.confirmRemove(member.displayName, team?.name)
    );
    if (!confirmed) return;

    setError(null);
    try {
      await api.removeMember(teamId, member.userId);
      if (isSelf) {
        navigate("/teams", { replace: true });
      } else {
        await loadData();
      }
    } catch (err) {
      setError(err instanceof ApiError ? err.message : t.teamManage.couldNotRemoveMember);
    }
  };

  const handleUpdateTeam = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!teamId) return;
    setSavingTeam(true);
    setError(null);
    try {
      await api.updateTeam(teamId, { name: teamNameEdit });
      await loadData();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : t.teamManage.failedUpdateTeam);
    } finally {
      setSavingTeam(false);
    }
  };

  const handleDeleteTeam = async () => {
    if (!teamId || !team) return;
    if (!window.confirm(t.teamManage.confirmDeleteTeam(team.name))) {
      return;
    }
    try {
      await api.deleteTeam(teamId);
      navigate("/teams", { replace: true });
    } catch (err) {
      setError(err instanceof ApiError ? err.message : t.teamManage.failedDeleteTeam);
    }
  };

  if (loading && !team) {
    return <div className="h-64 animate-pulse rounded-2xl bg-slate-200/70" />;
  }

  if (!team) {
    return (
      <div className="rounded-2xl border border-rose-200 bg-rose-50 p-6 text-rose-700">
        {error ?? t.teamManage.teamNotFound}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <Link
          to={`/teams/${team.id}`}
          className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-slate-900"
        >
          <ArrowLeft className="h-4 w-4" />
          {t.teamManage.backToTeam(team.name)}
        </Link>
        <h1 className="mt-2 text-2xl font-bold text-slate-900">
          {isAdmin ? t.teamManage.titleAdmin : t.teamManage.titleMember}
        </h1>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {error}
        </div>
      )}

      {/* Invite Links (Admin only) */}
      {isAdmin && (
        <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 shadow-sm space-y-4">
          <div>
            <h2 className="text-lg font-bold text-slate-900">{t.teamManage.inviteLinksHeading}</h2>
            <p className="text-sm text-slate-500">
              {t.teamManage.inviteLinksSubtitle(team.name)}
            </p>
          </div>

          <form onSubmit={handleCreateInvite} className="grid gap-3 sm:grid-cols-[1fr_1fr_auto] items-end">
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                {t.teamManage.expiresInDays}
              </label>
              <input
                type="number"
                min={1}
                max={365}
                value={expiresInDays}
                onChange={(e) => setExpiresInDays(e.target.value)}
                placeholder={t.teamManage.neverPlaceholder}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-court-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                {t.teamManage.maxUses}
              </label>
              <input
                type="number"
                min={1}
                max={1000}
                value={maxUses}
                onChange={(e) => setMaxUses(e.target.value)}
                placeholder={t.teamManage.unlimitedPlaceholder}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-court-500 focus:outline-none"
              />
            </div>
            <button
              type="submit"
              disabled={creatingInvite}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-court-600 px-4 py-2 text-sm font-semibold text-white hover:bg-court-700 disabled:opacity-60"
            >
              <Link2 className="h-4 w-4" />
              {creatingInvite ? t.teamManage.creatingInvite : t.teamManage.createInviteLink}
            </button>
          </form>

          {invites.length > 0 && (
            <div className="divide-y divide-slate-100 rounded-xl border border-slate-200">
              {invites.map((inv) => (
                <div
                  key={inv.id}
                  className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-4 py-3"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span
                        className={`rounded-full px-2 py-0.5 text-xs font-semibold ${
                          inv.valid
                            ? "bg-emerald-100 text-emerald-800"
                            : "bg-slate-200 text-slate-600"
                        }`}
                      >
                        {inv.valid ? t.teamManage.active : t.teamManage.inactive}
                      </span>
                      <span className="text-xs text-slate-600">
                        {t.teamManage.usesLabel} <strong>{inv.usesCount}</strong>
                        {inv.maxUses !== null ? ` / ${inv.maxUses}` : ""}
                      </span>
                      {inv.expiresAt && (
                        <span className="text-xs text-slate-500">
                          {t.teamManage.expiresLabel} {formatDateTimeShort(inv.expiresAt, language)}
                        </span>
                      )}
                    </div>
                    <p className="mt-1 truncate font-mono text-xs text-slate-500">
                      {buildJoinUrl(inv.token)}
                    </p>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {inv.valid && (
                      <>
                        <button
                          type="button"
                          onClick={() => handleCopy(inv.token)}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                        >
                          {copiedToken === inv.token ? (
                            <>
                              <Check className="h-3.5 w-3.5 text-emerald-600" /> {t.teamManage.copied}
                            </>
                          ) : (
                            <>
                              <Copy className="h-3.5 w-3.5" /> {t.teamManage.copyLink}
                            </>
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => handleRevokeInvite(inv.id)}
                          className="rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-100"
                        >
                          {t.teamManage.revoke}
                        </button>
                      </>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* Members */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 shadow-sm space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-lg font-bold text-slate-900">{t.teamManage.membersHeading(members.length)}</h2>
            <p className="text-xs text-slate-500">
              {t.teamManage.membersHint}
            </p>
          </div>
        </div>

        <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200">
          {members.map((m) => {
            const isSelf = m.userId === user?.id;
            const isLastAdmin = m.role === "ADMIN" && adminCount <= 1;

            return (
              <li
                key={m.id}
                className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-4 py-3"
              >
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-semibold text-slate-900 text-sm">
                    {m.displayName}
                  </span>
                  {m.isTrainer && (
                    <span className="rounded-full bg-indigo-50 border border-indigo-200 px-2 py-0.5 text-xs font-semibold text-indigo-700">
                      {t.teamManage.trainer}
                    </span>
                  )}
                  {isSelf && <span className="text-xs text-slate-400">{t.teamManage.youSuffix}</span>}
                  {m.role === "ADMIN" ? (
                    <span className="inline-flex items-center gap-1 rounded-full bg-court-50 border border-court-200 px-2 py-0.5 text-xs font-semibold text-court-700">
                      <Shield className="h-3 w-3" /> {t.common.admin}
                    </span>
                  ) : (
                    <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-600">
                      {t.common.member}
                    </span>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {isAdmin && (
                    <button
                      type="button"
                      onClick={() => handleToggleTrainer(m)}
                      className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      {m.isTrainer ? t.teamManage.removeTrainer : t.teamManage.makeTrainer}
                    </button>
                  )}
                  {isAdmin && (
                    <button
                      type="button"
                      disabled={isLastAdmin}
                      title={
                        isLastAdmin
                          ? t.teamManage.cannotDemoteLastAdmin
                          : m.role === "ADMIN"
                            ? t.teamManage.revokeAdminTitle
                            : t.teamManage.grantAdminTitle
                      }
                      onClick={() => handleToggleRole(m)}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40"
                    >
                      {m.role === "ADMIN" ? (
                        <>
                          <ShieldOff className="h-3.5 w-3.5" /> {t.teamManage.revokeAdmin}
                        </>
                      ) : (
                        <>
                          <Shield className="h-3.5 w-3.5" /> {t.teamManage.makeAdmin}
                        </>
                      )}
                    </button>
                  )}

                  {(isAdmin || isSelf) && (
                    <button
                      type="button"
                      disabled={isLastAdmin}
                      title={isLastAdmin ? t.teamManage.lastAdminCannotLeave : undefined}
                      onClick={() => handleRemoveMember(m)}
                      className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-100 disabled:opacity-40"
                    >
                      <UserMinus className="h-3.5 w-3.5" />
                      {isSelf ? t.common.leave : t.common.remove}
                    </button>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      </section>

      {/* Team Settings & Danger Zone (Admin only) */}
      {isAdmin && (
        <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 shadow-sm space-y-5">
          <h2 className="text-lg font-bold text-slate-900">{t.teamManage.teamSettingsHeading}</h2>
          <form onSubmit={handleUpdateTeam} className="flex flex-col sm:flex-row gap-2">
            <input
              type="text"
              required
              minLength={2}
              maxLength={80}
              value={teamNameEdit}
              onChange={(e) => setTeamNameEdit(e.target.value)}
              className="flex-1 rounded-xl border border-slate-300 px-3.5 py-2 text-sm focus:border-court-500 focus:outline-none"
            />
            <button
              type="submit"
              disabled={savingTeam}
              className="rounded-xl bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-60"
            >
              {savingTeam ? t.common.saving : t.teamManage.renameTeam}
            </button>
          </form>

          <TeamLogoSettings key={team.id} teamId={team.id} hasLogo={team.hasLogo ?? false} />

          <div className="border-t border-slate-200 pt-4 flex items-center justify-between">
            <div>
              <p className="text-sm font-semibold text-rose-700">{t.teamManage.deleteTeamTitle}</p>
              <p className="text-xs text-slate-500">
                {t.teamManage.deleteTeamWarning}
              </p>
            </div>
            <button
              type="button"
              onClick={handleDeleteTeam}
              className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-rose-700"
            >
              <Trash2 className="h-3.5 w-3.5" /> {t.teamManage.deleteTeamTitle}
            </button>
          </div>
        </section>
      )}
    </div>
  );
}
