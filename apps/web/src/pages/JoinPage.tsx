import { useEffect, useRef, useState } from "react";
import { Link, useLocation, useNavigate, useParams } from "react-router-dom";
import { CheckCircle2, Users, XCircle } from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { api, ApiError, type InvitePreviewDTO } from "../lib/api";
import { useTranslation } from "../i18n/translations";

export function JoinPage() {
  const { t } = useTranslation();
  const { token } = useParams<{ token: string }>();
  const { user, loading: authLoading } = useAuth();
  const { key: locationKey, state } = useLocation();
  const navigate = useNavigate();

  const [preview, setPreview] = useState<InvitePreviewDTO | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [requestedLocation, setRequestedLocation] = useState<string | null>(null);
  const joinRequest = useRef<{
    locationKey: string;
    userId: string;
    result: ReturnType<typeof api.acceptInvite>;
  } | null>(null);

  useEffect(() => {
    if (!token) return;
    let active = true;
    setLoading(true);
    setError(null);
    api
      .previewInvite(token)
      .then((res) => {
        if (active) setPreview(res.invite);
      })
      .catch((err) => {
        if (!active) return;
        setPreview(null);
        setError(err instanceof ApiError ? err.message : t.join.inviteNotFound);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [token, t.join.inviteNotFound]);

  const userId = user?.id;
  const canJoin = !authLoading && preview?.token === token && preview?.valid;
  const autoJoin = !!userId && state?.acceptInviteFor === userId;
  const joining = autoJoin || requestedLocation === locationKey;

  useEffect(() => {
    if (!token || !userId || !canJoin || !joining) return;
    let active = true;
    setError(null);
    if (joinRequest.current?.locationKey !== locationKey || joinRequest.current.userId !== userId) {
      joinRequest.current = { locationKey, userId, result: api.acceptInvite(token) };
    }
    joinRequest.current.result.then(
      (res) => {
        if (active) navigate(`/teams/${res.team.id}`, { replace: true });
      },
      (err) => {
        if (!active) return;
        joinRequest.current = null;
        setError(err instanceof ApiError ? err.message : t.join.couldNotJoin);
        setRequestedLocation(null);
        if (autoJoin) navigate(`/join/${token}`, { replace: true });
      }
    );
    return () => {
      active = false;
    };
  }, [autoJoin, canJoin, joining, locationKey, navigate, token, userId, t.join.couldNotJoin]);

  if (loading || authLoading) {
    return (
      <div className="mx-auto max-w-md pt-10">
        <div className="h-56 animate-pulse rounded-2xl bg-slate-200/70" />
      </div>
    );
  }

  const redirectParam = encodeURIComponent(`/join/${token}`);

  return (
    <div className="mx-auto max-w-md pt-6 sm:pt-12">
      <div className="rounded-2xl border border-slate-200 bg-white p-6 sm:p-8 shadow-sm text-center">
        {!preview ? (
          <>
            <XCircle className="mx-auto h-12 w-12 text-rose-500" />
            <h1 className="mt-4 text-xl font-bold text-slate-900">{t.join.inviteNotAvailable}</h1>
            <p className="mt-2 text-sm text-slate-600">{error ?? t.join.invalidLinkFallback}</p>
            <Link
              to="/teams"
              className="mt-6 inline-block rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white"
            >
              {t.join.goToMyTeams}
            </Link>
          </>
        ) : !preview.valid ? (
          <>
            <XCircle className="mx-auto h-12 w-12 text-rose-500" />
            <h1 className="mt-4 text-xl font-bold text-slate-900">{preview.teamName}</h1>
            <p className="mt-2 text-sm text-rose-600">
              {preview.reason ?? t.join.noLongerValidFallback}
            </p>
            <Link
              to="/teams"
              className="mt-6 inline-block rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white"
            >
              {t.join.goToMyTeams}
            </Link>
          </>
        ) : (
          <>
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-court-100 text-court-700">
              <Users className="h-7 w-7" />
            </div>
            <p className="mt-4 text-xs font-semibold uppercase tracking-wider text-court-600">
              {t.join.teamInvitation} · {preview.sport}
            </p>
            <h1 className="mt-1 text-2xl font-bold text-slate-900">{preview.teamName}</h1>
            <p className="mt-2 text-sm text-slate-500">
              {t.join.membersCurrently(preview.memberCount)}
            </p>

            {error && (
              <div role="alert" className="mt-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-sm text-rose-700">
                {error}
              </div>
            )}

            {user ? (
              <div className="mt-6 space-y-3">
                <p className="text-xs text-slate-500">
                  {t.join.signedInAs} <strong>{user.displayName}</strong>
                </p>
                <button
                  type="button"
                  onClick={() => setRequestedLocation(locationKey)}
                  disabled={joining}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-court-600 px-4 py-3 text-sm font-semibold text-white shadow-sm hover:bg-court-700 disabled:opacity-60"
                >
                  <CheckCircle2 className="h-4 w-4" />
                  {joining ? t.join.joining : t.join.joinTeam(preview.teamName)}
                </button>
              </div>
            ) : (
              <div className="mt-6 space-y-3">
                <p className="text-sm text-slate-600">
                  {t.join.loginOrRegisterPrompt}
                </p>
                <div className="grid grid-cols-2 gap-3">
                  <Link
                    to={`/login?redirect=${redirectParam}`}
                    className="rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-800 hover:bg-slate-50"
                  >
                    {t.common.logIn}
                  </Link>
                  <Link
                    to={`/register?redirect=${redirectParam}`}
                    className="rounded-xl bg-court-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-court-700"
                  >
                    {t.common.signUp}
                  </Link>
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
