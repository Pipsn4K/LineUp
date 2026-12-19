import React from "react";
import { Link, useNavigate } from "react-router-dom";
import { LogOut, User, Users, Volleyball } from "lucide-react";
import { InstallApp } from "./InstallApp";
import { useAuth } from "../context/AuthContext";
import { useTranslation } from "../i18n/translations";

export function Layout({ children }: { children: React.ReactNode }) {
  const { t } = useTranslation();
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  const handleLogout = async () => {
    await logout();
    navigate("/login");
  };

  return (
    <div className="min-h-screen flex flex-col bg-slate-50">
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-4xl items-center justify-between px-4 py-3">
          <Link
            to={user ? "/teams" : "/login"}
            className="flex items-center gap-2 font-bold text-slate-900 tracking-tight"
          >
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-court-600 text-white shadow-sm">
              <Volleyball className="h-5 w-5" />
            </span>
            <span className="text-lg">{t.common.appName}</span>
          </Link>

          {user ? (
            <nav className="flex items-center gap-1 sm:gap-2">
              <Link
                to="/teams"
                className="flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-100"
              >
                <Users className="h-4 w-4" />
                <span className="hidden sm:inline">{t.common.teams}</span>
              </Link>
              <Link
                to="/profile"
                className="flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-100"
              >
                <User className="h-4 w-4" />
                <span className="max-w-[110px] truncate">{user.displayName}</span>
              </Link>
              <button
                type="button"
                onClick={handleLogout}
                title={t.common.logOut}
                className="flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-sm font-medium text-slate-600 hover:bg-rose-50 hover:text-rose-700"
              >
                <LogOut className="h-4 w-4" />
                <span className="hidden sm:inline">{t.common.logOut}</span>
              </button>
            </nav>
          ) : (
            <div className="flex items-center gap-2">
              <Link
                to="/login"
                className="rounded-lg px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-100"
              >
                {t.common.logIn}
              </Link>
              <Link
                to="/register"
                className="rounded-lg bg-court-600 px-3 py-1.5 text-sm font-semibold text-white hover:bg-court-700"
              >
                {t.common.signUp}
              </Link>
            </div>
          )}
        </div>
      </header>

      <main className="mx-auto w-full max-w-4xl flex-1 px-4 py-5 sm:py-7">{children}</main>
      <InstallApp />
    </div>
  );
}
