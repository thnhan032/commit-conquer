import { MousePointerClick, SquareTerminal } from "lucide-react";
import { useTranslation } from "react-i18next";
import { type ControlMode, useGameStore } from "@/store/gameStore";

export const MODE_ICONS = { cards: MousePointerClick, terminal: SquareTerminal } satisfies Record<
  ControlMode,
  unknown
>;

/** The mode of the current run. It is chosen in the menu and fixed for the run. */
export function ModeBadge() {
  const { t } = useTranslation();
  const mode = useGameStore((s) => s.controlMode);
  const Icon = MODE_ICONS[mode];
  return (
    <span
      title={t("menu.modeBadgeTitle")}
      className="flex shrink-0 items-center gap-1.5 whitespace-nowrap border border-sky-400/50 bg-sky-950 px-2 py-1 text-xs text-sky-300"
    >
      <Icon className="size-3.5" aria-hidden />
      {t(`menu.modeNames.${mode}`)}
    </span>
  );
}
