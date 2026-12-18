import React, { useState } from "react";
import { Link, matchPath, useNavigate, useSearchParams } from "react-router-dom";
import { Volleyball } from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { ApiError } from "../lib/api";

export function AuthPage({ mode }: { mode: "login" | "register" }) {
  const { login, register } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const redirect = searchParams.get("redirect") || "/teams";

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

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

      const user = await register({ email, password, displayName });
      navigate(redirect, {
        replace: true,
        state: matchPath("/join/:token", redirect) ? { acceptInviteFor: user.id } : undefined,
      });
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Something went wrong. Please try again.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-md pt-4 sm:pt-10">
      <div className="rounded-2xl border border-slate-200 bg-white p-6 sm:p-8 shadow-sm">
        <div className="mb-6 flex flex-col items-center text-center">
          <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-court-600 text-white shadow">
            <Volleyball className="h-6 w-6" />
          </div>
          <h1 className="text-2xl font-bold text-slate-900">
            {mode === "login" ? "Welcome back" : "Create your account"}
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            {mode === "login"
              ? "Sign in to manage trainings, matches, and attendance."
              : "Join your volleyball team or create a new one."}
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
                Display Name
              </label>
              <input
                type="text"
                required
                minLength={2}
                maxLength={60}
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder="e.g. Lena"
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-court-500 focus:outline-none focus:ring-2 focus:ring-court-500/20"
              />
            </div>
          )}

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Email</label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="lena@volleyball.local"
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-court-500 focus:outline-none focus:ring-2 focus:ring-court-500/20"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Password</label>
            <input
              type="password"
              required
              minLength={mode === "register" ? 8 : 1}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder={mode === "register" ? "At least 8 characters" : "Your password"}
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
                ? "Signing in..."
                : "Creating account..."
              : mode === "login"
                ? "Log in"
                : "Create account"}
          </button>
        </form>

        <div className="mt-6 text-center text-sm text-slate-600">
          {mode === "login" ? (
            <>
              New here?{" "}
              <Link
                to={`/register${redirect !== "/teams" ? `?redirect=${encodeURIComponent(redirect)}` : ""}`}
                className="font-semibold text-court-600 hover:underline"
              >
                Create an account
              </Link>
            </>
          ) : (
            <>
              Already have an account?{" "}
              <Link
                to={`/login${redirect !== "/teams" ? `?redirect=${encodeURIComponent(redirect)}` : ""}`}
                className="font-semibold text-court-600 hover:underline"
              >
                Log in
              </Link>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
