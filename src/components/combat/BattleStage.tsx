import { intentDescription, intentLabel } from "@/i18n/content";
import { AnimatePresence, motion } from "framer-motion";
import {
  Bug,
  CloudUpload,
  Eraser,
  FileWarning,
  GitBranch,
  GitMerge,
  Lock,
  Shield,
  Skull,
  Swords,
  Trash2,
  Zap,
} from "lucide-react";
import { Fighter, useTimedPose } from "@/components/combat/Fighter";
import { HpBar } from "@/components/ui/HpBar";
import { Sprite } from "@/components/ui/Sprite";
import { useTranslation } from "react-i18next";
import { CLI_BONUS, type EnemyIntent, cleanCommitBonus, maxEnergy } from "@/engine/combatEngine";
import { type Battle, useGameStore } from "@/store/gameStore";

export function BattleStage({ battle }: { battle: Battle }) {
  const { t } = useTranslation();
  const { combat, fx, encounter } = battle;
  const { player, enemy } = combat;
  const bonus = cleanCommitBonus(player);
  const controlMode = useGameStore((s) => s.controlMode);
  const heroPose = useTimedPose(fx.key, fx.hero);
  return (
    <section className="relative min-h-0 overflow-hidden bg-linear-to-b from-slate-900 via-slate-900 to-slate-800">
      <div
        aria-hidden
        className="absolute inset-x-0 bottom-0 h-1/2 bg-[linear-gradient(rgb(100_116_139/0.12)_1px,transparent_1px)] bg-[size:100%_12px]"
      />

      {/* Each side owns half of the stage, so the two HUDs can never meet. */}
      <div className="absolute inset-0 grid grid-cols-2 grid-rows-1">
        <div className="mb-3 flex h-[76%] min-w-0 items-end gap-6 self-end pl-[6vw] pr-3">
          <Fighter fx={fx} side="hero" shielded={combat.block > 0}>
            <Sprite
              name={`hero-${heroPose}`}
              base="hero-idle"
              label={t("combat.hero")}
              className="h-full w-full object-bottom"
            />
          </Fighter>
          <div className="min-w-0 max-w-72 flex-1 border border-slate-600 bg-slate-950/80 px-3 py-2">
            <div className="flex flex-wrap items-center justify-between gap-x-2 whitespace-nowrap">
              <p className="font-pixel text-2xl leading-6">{t("combat.hero")}</p>
              <span className="flex items-center gap-1 text-xs tabular-nums text-amber-300">
                <Swords className="size-3.5" aria-hidden />
                {player.atk}
                {bonus > 0 && <span className="text-emerald-300">+{bonus}</span>}
                {controlMode === "terminal" && (
                  <span
                    title={t("combat.cliBadgeTitle")}
                    className="ml-1 border border-sky-400/60 bg-sky-950 px-1 text-[11px] leading-4 text-sky-300"
                  >
                    {t("combat.cliBadge", { percent: CLI_BONUS * 100 })}
                  </span>
                )}
              </span>
            </div>
            <div className="flex items-center gap-2">
              <div className="min-w-0 flex-1">
                <HpBar hp={player.hp} maxHp={player.maxHp} />
              </div>
              <BlockBadge block={combat.block} title={t("combat.block")} />
            </div>
            <div className="mt-1.5">
              <EnergyMeter energy={combat.energy} max={maxEnergy(player)} />
            </div>
          </div>
        </div>

        <div className="mt-4 flex h-[72%] min-w-0 flex-row-reverse items-start gap-6 pl-3 pr-[6vw]">
          <Fighter fx={fx} side="enemy" shielded={combat.enemyBlock > 0}>
            <Sprite
              name={enemy.sprite}
              label={enemy.name}
              className={`h-full w-full origin-bottom object-bottom ${encounter.kind === "mob" ? "scale-[0.8]" : ""}`}
            />
          </Fighter>
          <div className="min-w-0 max-w-72 flex-1 space-y-2">
            <div className="border border-slate-600 bg-slate-950/80 px-3 py-2">
              <p className="font-pixel text-2xl leading-6">{enemy.name}</p>
              <div className="flex items-center gap-2">
                <div className="min-w-0 flex-1">
                  <HpBar hp={enemy.hp} maxHp={encounter.enemy.maxHp} />
                </div>
                <BlockBadge
                  block={combat.enemyBlock}
                  title={enemy.burstOnly ? t("combat.burstArmor") : t("combat.enemyBlock")}
                />
              </div>
            </div>
            <IntentBadge intent={enemy.intent} />
          </div>
        </div>
      </div>
      <AnimatePresence>
        {fx.banner && (
          <motion.p
            key={fx.banner}
            className="pointer-events-none absolute left-1/2 top-1/3 z-30 whitespace-nowrap border-y-4 border-amber-300 bg-slate-950/90 px-10 py-1 font-pixel text-6xl text-amber-300"
            initial={{ opacity: 0, x: "-50%", scale: 2 }}
            animate={{ opacity: 1, x: "-50%", scale: 1, rotate: -3 }}
            exit={{ opacity: 0, x: "-50%", scale: 0.8 }}
            transition={{ type: "spring", stiffness: 420, damping: 20 }}
          >
            {fx.banner}
          </motion.p>
        )}
      </AnimatePresence>
    </section>
  );
}

function BlockBadge({ block, title }: { block: number; title: string }) {
  if (block <= 0) return null;
  return (
    <motion.span
      key={block}
      initial={{ scale: 1.5 }}
      animate={{ scale: 1 }}
      title={title}
      className="flex shrink-0 items-center gap-0.5 border border-sky-400 bg-sky-950 px-1 text-xs font-bold leading-4 tabular-nums text-sky-200"
    >
      <Shield className="size-3.5" aria-label={title} />
      {block}
    </motion.span>
  );
}

function EnergyMeter({ energy, max }: { energy: number; max: number }) {
  const { t } = useTranslation();
  return (
    <p
      role="img"
      aria-label={`${t("combat.energy")}: ${energy}/${max}`}
      className="flex items-center gap-1 text-sm font-bold tabular-nums text-amber-300"
    >
      {/* A relic can push Energy past the usual maximum. */}
      {Array.from({ length: Math.max(max, energy) }, (_, i) => (
        <span
          key={i}
          className={`flex size-6 items-center justify-center rounded-full border transition-all ${
            i < energy
              ? "border-amber-300 bg-amber-500 text-slate-950 shadow-[0_0_10px_rgb(251_191_36/0.7)]"
              : "border-slate-700 bg-slate-900 text-slate-700"
          }`}
        >
          <Zap className="size-3.5 fill-current" aria-hidden />
        </span>
      ))}
      <span className="ml-1">
        {energy}/{max}
      </span>
    </p>
  );
}

function IntentBadge({ intent }: { intent: EnemyIntent }) {
  const { t } = useTranslation();
  const files = intent.actions.flatMap((a) => ("files" in a ? a.files : []));
  const has = (type: EnemyIntent["actions"][number]["type"]) =>
    intent.actions.some((a) => a.type === type);
  return (
    <div className="animate-glow border border-amber-400/70 bg-slate-950/90 px-3 py-1.5">
      <p className="flex items-center gap-2 text-sm font-bold text-amber-300">
        {intent.actions.some((a) => a.type === "attack") && (
          <Swords className="size-4 text-red-400" aria-hidden />
        )}
        {files.some((f) => f.status === "trash") && (
          <Trash2 className="size-4 text-slate-300" aria-hidden />
        )}
        {(files.some((f) => f.status === "poisoned") ||
          intent.actions.some((a) => a.type === "attack" && a.pierce)) && (
          <Bug className="size-4 text-fuchsia-400" aria-hidden />
        )}
        {(has("lock_main") || has("lock_push")) && (
          <Lock className="size-4 text-red-300" aria-hidden />
        )}
        {has("remote_commit") && <CloudUpload className="size-4 text-sky-300" aria-hidden />}
        {has("wipe_working_dir") && <Eraser className="size-4 text-red-400" aria-hidden />}
        {has("teammate_fix") && <GitBranch className="size-4 text-yellow-300" aria-hidden />}
        {has("conflict") && <GitMerge className="size-4 text-amber-300" aria-hidden />}
        {has("corrupt_working_dir") && <FileWarning className="size-4 text-fuchsia-400" aria-hidden />}
        {(has("curse_commit") || has("curse_remote")) && (
          <Skull className="size-4 text-red-400" aria-hidden />
        )}
        {intent.actions.some((a) => a.type === "block") && (
          <Shield className="size-4 text-sky-300" aria-hidden />
        )}
        {t("combat.nextIntent")}: {intentLabel(intent)}
      </p>
      <p className="mt-0.5 text-xs leading-4 text-slate-300">{intentDescription(intent)}</p>
    </div>
  );
}
