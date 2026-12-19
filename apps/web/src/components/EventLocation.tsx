import { MapPin, Navigation } from "lucide-react";

export function EventLocation({ location }: { location: string | null }) {
  const destination = location?.trim();
  if (!destination) return null;

  const params = new URLSearchParams({
    api: "1",
    destination,
    dir_action: "navigate",
  });

  return (
    <span className="inline-flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
      <span className="inline-flex min-w-0 items-center gap-1.5">
        <MapPin aria-hidden="true" className="h-4 w-4 shrink-0 text-slate-400" />
        <span className="min-w-0 break-words">{destination}</span>
      </span>
      <a
        href={`https://www.google.com/maps/dir/?${params}`}
        className="relative inline-flex min-h-8 items-center gap-1.5 rounded-lg border border-court-100 px-2.5 text-xs font-semibold text-court-700 hover:bg-court-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-court-700"
      >
        <Navigation aria-hidden="true" className="h-3.5 w-3.5" />
        Google Maps
      </a>
    </span>
  );
}
