import React, { useState } from "react";
import type { PlayerPosition } from "@teamplaner/shared";
import { PlayerPositionField } from "../components/PlayerPositionField";
import { useAuth } from "../context/AuthContext";
import { api, ApiError } from "../lib/api";
import { useTranslation } from "../i18n/translations";

export function ProfilePage() {
  const { language, setLanguage, t } = useTranslation();
  const { user, refreshUser } = useAuth();
  const [displayName, setDisplayName] = useState(user?.displayName ?? "");
  const [playerPosition, setPlayerPosition] = useState<PlayerPosition | null>(user?.playerPosition ?? null);
  const [profileSaved, setProfileSaved] = useState(false);
  const [profileErr, setProfileErr] = useState<string | null>(null);
  const [savingProfile, setSavingProfile] = useState(false);

  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [passwordSaved, setPasswordSaved] = useState(false);
  const [pwErr, setPwErr] = useState<string | null>(null);
  const [savingPw, setSavingPw] = useState(false);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setProfileErr(null);
    setProfileSaved(false);
    setSavingProfile(true);
    try {
      await api.updateProfile({ displayName, playerPosition });
      await refreshUser();
      setProfileSaved(true);
    } catch (err) {
      setProfileErr(err instanceof ApiError ? err.message : t.profile.failedUpdateProfile);
    } finally {
      setSavingProfile(false);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setPwErr(null);
    setPasswordSaved(false);
    setSavingPw(true);
    try {
      await api.changePassword(currentPassword, newPassword);
      setCurrentPassword("");
      setNewPassword("");
      setPasswordSaved(true);
    } catch (err) {
      setPwErr(err instanceof ApiError ? err.message : t.profile.failedChangePassword);
    } finally {
      setSavingPw(false);
    }
  };

  return (
    <div className="mx-auto max-w-xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">{t.profile.title}</h1>
        <p className="text-sm text-slate-500">{user?.email}</p>
      </div>

      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <label htmlFor="profile-language" className="block text-base font-bold text-slate-900">
          {t.profile.language}
        </label>
        <select
          id="profile-language"
          value={language}
          onChange={(event) => {
            const value = event.currentTarget.value;
            if (value === "de" || value === "en") setLanguage(value);
          }}
          className="mt-2 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm focus:border-court-500 focus:outline-none"
        >
          <option value="de" lang="de">Deutsch</option>
          <option value="en" lang="en">English</option>
        </select>
      </div>

      <form
        onSubmit={handleSaveProfile}
        className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-4"
      >
        <h2 className="text-base font-bold text-slate-900">{t.profile.playerDetails}</h2>
        {profileErr && (
          <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700">
            {profileErr}
          </div>
        )}
        {profileSaved && (
          <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-700">
            {t.profile.profileUpdated}
          </div>
        )}
        <div>
          <label className="block text-sm font-medium text-slate-700 mb-1">{t.profile.nameShownToTeam}</label>
          <input
            type="text"
            required
            minLength={2}
            maxLength={60}
            value={displayName}
            onChange={(e) => setDisplayName(e.target.value)}
            className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-court-500 focus:outline-none"
          />
        </div>
        <PlayerPositionField value={playerPosition} onChange={setPlayerPosition} />
        <button
          type="submit"
          disabled={savingProfile}
          className="rounded-xl bg-court-600 px-4 py-2 text-sm font-semibold text-white hover:bg-court-700 disabled:opacity-60"
        >
          {savingProfile ? t.common.saving : t.profile.saveProfile}
        </button>
      </form>

      <form
        onSubmit={handleChangePassword}
        className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-4"
      >
        <h2 className="text-base font-bold text-slate-900">{t.profile.changePasswordHeading}</h2>
        {pwErr && (
          <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700">
            {pwErr}
          </div>
        )}
        {passwordSaved && (
          <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-700">
            {t.profile.passwordUpdated}
          </div>
        )}
        <div>
          <label className="block text-sm font-medium text-slate-700 mb-1">{t.profile.currentPassword}</label>
          <input
            type="password"
            required
            value={currentPassword}
            onChange={(e) => setCurrentPassword(e.target.value)}
            className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-court-500 focus:outline-none"
          />
        </div>
        <div>
          <label className="block text-sm font-medium text-slate-700 mb-1">{t.profile.newPassword}</label>
          <input
            type="password"
            required
            minLength={8}
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-court-500 focus:outline-none"
          />
        </div>
        <button
          type="submit"
          disabled={savingPw}
          className="rounded-xl bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-60"
        >
          {savingPw ? t.profile.updating : t.profile.updatePassword}
        </button>
      </form>
    </div>
  );
}
