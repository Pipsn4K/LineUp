import { PlayerPositionEnum, type PlayerPosition } from "@teamplaner/shared";
import { useTranslation } from "../i18n/translations";

export function PlayerPositionField({
  value,
  onChange,
}: {
  value: PlayerPosition | null;
  onChange: (position: PlayerPosition | null) => void;
}) {
  const { t } = useTranslation();

  return (
    <label className="block text-sm font-medium text-slate-700">
      {t.playerPositions.label}
      <select
        value={value ?? ""}
        onChange={(event) => {
          const selected = event.currentTarget.value;
          onChange(PlayerPositionEnum.options.find((position) => position === selected) ?? null);
        }}
        className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm focus:border-court-500 focus:outline-none focus:ring-2 focus:ring-court-500/20"
      >
        <option value="">{t.playerPositions.none}</option>
        {PlayerPositionEnum.options.map((position) => (
          <option key={position} value={position}>{t.playerPositions.names[position]}</option>
        ))}
      </select>
    </label>
  );
}
