import { motion } from "framer-motion";
import { useTranslation } from "react-i18next";
import { MERGE_BURST, SHIELD_BLOCK } from "@/engine/combatEngine";
import { type Battle, useGameStore } from "@/store/gameStore";

/** Shown while a merge waits on a conflict. Not modal, so the terminal stays usable. */
export function ConflictCard({ battle }: { battle: Battle }) {
  const { t } = useTranslation();
  const runCommand = useGameStore((s) => s.runCommand);
  const { merging, conflict } = battle.git;
  if (!merging || !conflict) return null;

  const sides = [
    {
      command: "resolve ours",
      label: t("combat.keepOurs"),
      note: t("combat.keepOursNote", { percent: MERGE_BURST * 100 }),
      style: "border-violet-400 hover:bg-violet-950",
    },
    {
      command: "resolve theirs",
      label: t("combat.keepTheirs"),
      note: t("combat.keepTheirsNote", { block: SHIELD_BLOCK }),
      style: "border-sky-400 hover:bg-sky-950",
    },
  ];

  return (
    <motion.div
      role="alertdialog"
      aria-label={t("combat.conflictTitle", { file: conflict })}
      className="absolute left-1/2 top-1/2 z-20 w-[460px] max-w-[95%] border-2 border-amber-400 bg-slate-900 p-3 shadow-2xl shadow-slate-950"
      initial={{ opacity: 0, scale: 0.9, x: "-50%", y: "-50%" }}
      animate={{ opacity: 1, scale: 1, x: "-50%", y: "-50%" }}
    >
      <h2 className="font-pixel text-3xl leading-7 text-amber-300">
        {t("combat.conflictTitle", { file: conflict })}
      </h2>
      <p className="mt-1 text-xs leading-5 text-slate-300">{t("combat.conflictBody", { branch: merging })}</p>
      <div className="mt-2 grid grid-cols-2 gap-2">
        {sides.map((side) => (
          <button
            key={side.command}
            type="button"
            disabled={battle.phase !== "player"}
            onClick={() => void runCommand(side.command)}
            className={`border-2 bg-slate-800 px-2 py-1.5 text-center disabled:opacity-50 ${side.style}`}
          >
            <span className="block text-sm font-bold text-slate-100">[{side.label}]</span>
            <span className="block text-xs leading-4 text-slate-300">{side.note}</span>
          </button>
        ))}
      </div>
      <p className="mt-2 text-[11px] leading-4 text-emerald-300">{t("combat.conflictTyped")}</p>
      <p className="text-[11px] leading-4 text-slate-400">{t("combat.conflictRealGit")}</p>
    </motion.div>
  );
}
