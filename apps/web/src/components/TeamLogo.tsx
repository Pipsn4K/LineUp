import { useEffect, useState } from "react";
import { api } from "../lib/api";

interface TeamLogoProps {
  teamId: string;
  alt?: string;
  className: string;
}

export function TeamLogo({ teamId, alt = "", className }: TeamLogoProps) {
  const [logo, setLogo] = useState<{ teamId: string; url: string } | null>(null);

  useEffect(() => {
    const request = new AbortController();
    let url: string | undefined;

    void api.getTeamLogo(teamId, request.signal).then((image) => {
      if (request.signal.aborted) return;
      url = URL.createObjectURL(image);
      setLogo({ teamId, url });
    }).catch(() => {
      // Fall back to the team name if the logo is unavailable.
      if (!request.signal.aborted) setLogo(null);
    });

    return () => {
      request.abort();
      if (url) URL.revokeObjectURL(url);
    };
  }, [teamId]);

  if (!logo || logo.teamId !== teamId) return null;

  return (
    <img
      src={logo.url}
      alt={alt}
      className={`shrink-0 rounded-lg border border-slate-200 bg-white object-contain ${className}`}
      onError={() => setLogo(null)}
    />
  );
}
