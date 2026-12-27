import React, { useState } from "react";
import { Link, matchPath, Navigate, useNavigate, useSearchParams } from "react-router-dom";
import { Volleyball } from "lucide-react";
import type { PlayerPosition } from "@teamplaner/shared";
import { PlayerPositionField } from "../components/PlayerPositionField";
import { useAuth } from "../context/AuthContext";
import { ApiError } from "../lib/api";
import { useTranslation } from "../i18n/translations";

export function AuthPage({ mode }: { mode: "login" | "register" }) {
  const { t } = useTranslation();
  const { user, loading, login, register } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const redirect = searchParams.get("redirect") || "/";

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [playerPosition, setPlayerPosition] = useState<PlayerPosition | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const getErrorMessage = (err: unknown) => {
    if (err instanceof ApiError) {
      if (err.status === 401 && mode === "login") return t.auth.invalidCredentials;
      if (err.status === 409 && mode === "register") return t.auth.accountAlreadyExists;
      if (err.status === 400) return t.auth.invalidInput;
      if (err.status === 429) return t.auth.tooManyAttempts;
      if (err.status >= 500) return t.auth.serverError(err.status);
      return t.auth.requestFailed(err.status);
    }

    if (err instanceof TypeError) return t.auth.connectionFailed;
    return t.auth.unexpectedError;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      if (mode === "login") {
        await login({ email, password });
        navigate(redirect, { replace: true });
        return;
      }

      const user = await register({ email, password, displayName, playerPosition });
      navigate(redirect, {
        replace: true,
        state: matchPath("/join/:token", redirect) ? { acceptInviteFor: user.id } : undefined,
      });
    } catch (err) {
      setError(getErrorMessage(err));
      setSubmitting(false);
    }
  };

  if (loading) return null;
  if (user && !submitting) return <Navigate to="/" replace />;

  return (
    <div className="mx-auto max-w-md pt-4 sm:pt-10">
      <div className="rounded-2xl border border-slate-200 bg-white p-6 sm:p-8 shadow-sm">
        <div className="mb-6 flex flex-col items-center text-center">
          <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-court-600 text-white shadow">
            <Volleyball className="h-6 w-6" />
          </div>
          <h1 className="text-2xl font-bold text-slate-900">
            {mode === "login" ? t.auth.welcomeBack : t.auth.createAccountTitle}
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            {mode === "login"
              ? t.auth.loginSubtitle
              : t.auth.registerSubtitle}
          </p>
        </div>

        {error && (
          <div className="mb-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          {mode === "register" && (
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">
                {t.auth.displayName}
              </label>
              <input
                type="text"
                required
                minLength={2}
                maxLength={60}
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder={t.auth.displayNamePlaceholder}
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-court-500 focus:outline-none focus:ring-2 focus:ring-court-500/20"
              />
            </div>
          )}

          {mode === "register" && (
            <PlayerPositionField value={playerPosition} onChange={setPlayerPosition} />
          )}

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">{t.auth.email}</label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder={t.auth.emailPlaceholder}
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-court-500 focus:outline-none focus:ring-2 focus:ring-court-500/20"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">{t.auth.password}</label>
            <input
              type="password"
              required
              minLength={mode === "register" ? 8 : 1}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder={mode === "register" ? t.auth.passwordPlaceholderRegister : t.auth.passwordPlaceholderLogin}
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-court-500 focus:outline-none focus:ring-2 focus:ring-court-500/20"
            />
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full rounded-xl bg-court-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-court-700 disabled:opacity-60"
          >
            {submitting
              ? mode === "login"
                ? t.auth.signingIn
                : t.auth.creatingAccount
              : mode === "login"
                ? t.auth.logInButton
                : t.auth.createAccountButton}
          </button>
        </form>

        <div className="mt-6 text-center text-sm text-slate-600">
          {mode === "login" ? (
            <>
              {t.auth.newHere}{" "}
              <Link
                to={`/register${redirect !== "/" ? `?redirect=${encodeURIComponent(redirect)}` : ""}`}
                className="font-semibold text-court-600 hover:underline"
              >
                {t.auth.createAccountLink}
              </Link>
            </>
          ) : (
            <>
              {t.auth.alreadyHaveAccount}{" "}
              <Link
                to={`/login${redirect !== "/" ? `?redirect=${encodeURIComponent(redirect)}` : ""}`}
                className="font-semibold text-court-600 hover:underline"
              >
                {t.auth.logInButton}
              </Link>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
