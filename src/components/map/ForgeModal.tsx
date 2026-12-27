import { nodeTitle } from "@/i18n/content";
import { GitBranch, type LucideIcon, Package } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Modal } from "@/components/ui/Modal";
import { chapterOf } from "@/data/chapters";
import { useTranslation } from "react-i18next";
import { FORGE_RULES, type RestConfig, applyForge, forgeOutcome } from "@/engine/combatEngine";
import { currentSave, playerFor, useGameStore } from "@/store/gameStore";

/** The rest node: pick one of two upgrades, no fight. */
export function ForgeModal({ node, onClose }: { node: RestConfig; onClose: () => void }) {
  const { t } = useTranslation();
  const player = playerFor(useGameStore(currentSave));
  const chooseForge = useGameStore((s) => s.chooseForge);
  const rules = node.rest ?? FORGE_RULES;
  const stash = forgeOutcome("stash", player, rules);
  // A forge without a bonus for full HP has nothing to offer a hero who needs no rest.
  const rested = player.hp === player.maxHp && !rules.fullHpMaxHp;
  const choose = (option: "stash" | "rebase") => {
    chooseForge(node.id, option);
    onClose();
  };
  const stashEffect = rested
    ? t("forge.alreadyFull")
    : stash.choice === "vitality"
      ? t("forge.vitality", { from: player.maxHp, to: applyForge(player, "vitality", rules).maxHp })
      : t("forge.heal", { from: player.hp, to: player.maxHp - stash.missing, max: player.maxHp });

  return (
    <Modal title={nodeTitle(node)} titleClass="text-amber-300" onClose={onClose}>
      <p className="mt-2 text-sm leading-6 text-slate-300">
        {t("forge.intro", { chapter: chapterOf(node.id).id })}
      </p>
      <div className="mt-4 grid grid-cols-2 gap-4">
        <Option
          Icon={Package}
          title={t("forge.stashTitle")}
          command={t("forge.stashCommand")}
          lore={t("forge.stashLore")}
          effect={stashEffect}
          disabled={rested}
          onClick={() => choose("stash")}
        />
        <Option
          Icon={GitBranch}
          title={t("forge.rebaseTitle")}
          command={t("forge.rebaseCommand")}
          lore={t("forge.rebaseLore")}
          effect={t("forge.attack", { from: player.atk, to: applyForge(player, "rebase", rules).atk })}
          onClick={() => choose("rebase")}
        />
      </div>
      <div className="mt-5 flex justify-end">
        <Button onClick={onClose}>{t("forge.later")}</Button>
      </div>
    </Modal>
  );
}

interface OptionProps {
  Icon: LucideIcon;
  title: string;
  command: string;
  lore: string;
  /** What this choice does to the hero right now. */
  effect: string;
  disabled?: boolean;
  onClick: () => void;
}

function Option({ Icon, title, command, lore, effect, disabled, onClick }: OptionProps) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      className="flex flex-col items-center gap-2 border-2 border-slate-700 bg-slate-800 p-4 text-center transition enabled:hover:-translate-y-1 enabled:hover:border-amber-400 enabled:hover:bg-slate-700 disabled:opacity-50"
    >
      <Icon className="size-8 text-amber-300" aria-hidden />
      <span className="font-pixel text-2xl leading-6 text-slate-100">{title}</span>
      <code className="bg-slate-950 px-1.5 text-xs leading-5 text-emerald-300">{command}</code>
      <span className="text-xs leading-5 text-slate-400">{lore}</span>
      <span className="text-sm font-bold leading-5 text-emerald-300">{effect}</span>
    </button>
  );
}
