import { useId, useState, type FormEvent } from "react";
import { MAX_TEAM_LOGO_BYTES, TEAM_LOGO_CONTENT_TYPES } from "@teamplaner/shared";
import { api, ApiError } from "../lib/api";
import { useTranslation } from "../i18n/translations";
import { TeamLogo } from "./TeamLogo";

interface TeamLogoSettingsProps {
  teamId: string;
  hasLogo: boolean;
}

const logoTypesByExtension: Record<string, string> = {
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  webp: "image/webp",
};

export function TeamLogoSettings({ teamId, hasLogo }: TeamLogoSettingsProps) {
  const { t } = useTranslation();
  const inputId = useId();
  const [logoPresent, setLogoPresent] = useState(hasLogo);
  const [logoRevision, setLogoRevision] = useState(0);
  const [file, setFile] = useState<File | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function uploadLogo(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!file || saving) return;

    const extension = file.name.match(/\.([a-z0-9]+)$/i)?.[1].toLowerCase();
    const contentType = file.type || (extension && logoTypesByExtension[extension]);
    if (!contentType || !TEAM_LOGO_CONTENT_TYPES.some((type) => type === contentType)) {
      setError(t.teamLogo.invalidFormat);
      return;
    }
    if (file.size === 0 || file.size > MAX_TEAM_LOGO_BYTES) {
      setError(t.teamLogo.invalidSize);
      return;
    }

    const form = event.currentTarget;
    setSaving(true);
    setError(null);
    try {
      await api.uploadTeamLogo(teamId, file, contentType);
      setLogoPresent(true);
      setLogoRevision((revision) => revision + 1);
      setFile(null);
      form.reset();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : t.teamLogo.uploadFailed);
    } finally {
      setSaving(false);
    }
  }

  async function removeLogo() {
    setSaving(true);
    setError(null);
    try {
      await api.removeTeamLogo(teamId);
      setLogoPresent(false);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : t.teamLogo.removeFailed);
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={uploadLogo} className="space-y-3 border-t border-slate-200 pt-4">
      <label htmlFor={inputId} className="block text-sm font-semibold text-slate-700">
        {t.teamLogo.label}
      </label>
      <div className="flex flex-wrap items-center gap-3">
        {logoPresent && (
          <TeamLogo
            key={logoRevision}
            teamId={teamId}
            alt={t.teamLogo.currentLogo}
            className="h-14 w-14"
          />
        )}
        <input
          id={inputId}
          type="file"
          accept={`${TEAM_LOGO_CONTENT_TYPES.join(",")},.png,.jpg,.jpeg,.webp`}
          aria-describedby={`${inputId}-formats`}
          disabled={saving}
          onChange={(event) => {
            setFile(event.currentTarget.files?.[0] ?? null);
            setError(null);
          }}
          className="min-w-0 max-w-full text-sm text-slate-600 file:mr-2 file:rounded-lg file:border-0 file:bg-slate-100 file:px-3 file:py-2 file:font-semibold file:text-slate-700"
        />
      </div>
      <p id={`${inputId}-formats`} className="text-xs text-slate-500">
        {t.teamLogo.formats}
      </p>
      {error && <p role="alert" className="text-sm text-rose-700">{error}</p>}
      <div className="flex flex-wrap gap-2">
        <button
          type="submit"
          disabled={!file || saving}
          className="rounded-xl bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-60"
        >
          {logoPresent ? t.teamLogo.replace : t.teamLogo.upload}
        </button>
        {logoPresent && (
          <button
            type="button"
            disabled={saving}
            onClick={() => void removeLogo()}
            className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60"
          >
            {t.teamLogo.remove}
          </button>
        )}
        {saving && <p role="status" className="self-center text-sm text-slate-500">{t.teamLogo.saving}</p>}
      </div>
    </form>
  );
}
