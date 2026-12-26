import { AnimatePresence, type TargetAndTransition, motion } from "framer-motion";
import type { ReactNode } from "react";
import { Bug, Swords, Trash2 } from "lucide-react";
import { HpBar } from "@/components/ui/HpBar";
import { RelicBadge } from "@/components/ui/RelicBadge";
import { Sprite } from "@/components/ui/Sprite";
import { strings } from "@/data/strings";
import { CLI_BONUS, type EnemyIntent, cleanCommitBonus } from "@/engine/combatEngine";
import { type Battle, type FloatTone, type Fx, type Pose, useGameStore } from "@/store/gameStore";

const t = strings.combat;

const FLOAT_COLOR: Record<FloatTone, string> = {
  damage: "text-red-400",
  poison: "text-fuchsia-400",
  muted: "text-slate-300",
  file: "text-amber-300",
};

/** `direction` points toward the opponent: 1 = up-right (hero), -1 = down-left (enemy). */
function poseMotion(pose: Pose, direction: 1 | -1): TargetAndTransition {
  if (pose === "attack") {
    return {
      x: [0, -12 * direction, 90 * direction, 0],
      y: [0, 4 * direction, -24 * direction, 0],
      transition: { duration: 0.62, times: [0, 0.2, 0.55, 1] },
    };
  }
  if (pose === "hit") {
    return {
      x: [0, -10, 10, -8, 8, 0],
      y: 0,
      opacity: [1, 0.4, 1, 0.4, 1],
      transition: { duration: 0.45 },
    };
  }
  return { x: 0, y: 0, opacity: 1 };
}

export function BattleStage({ battle }: { battle: Battle }) {
  const { combat, fx, encounter } = battle;
  const { player, enemy } = combat;
  const bonus = cleanCommitBonus(player);
  const controlMode = useGameStore((s) => s.controlMode);
  return (
    <section className="relative min-h-0 overflow-hidden bg-linear-to-b from-slate-900 via-slate-900 to-slate-800">
      <div
        aria-hidden
        className="absolute inset-x-0 bottom-0 h-1/2 bg-[linear-gradient(rgb(100_116_139/0.12)_1px,transparent_1px)] bg-[size:100%_12px]"
      />

      {/* Each side owns half of the stage, so the two HUDs can never meet. */}
      <div className="absolute inset-0 grid grid-cols-2 grid-rows-1">
        <div className="mb-3 flex h-[76%] min-w-0 items-end gap-6 self-end pl-[6vw] pr-3">
          <Fighter fx={fx} side="hero">
            <Sprite
              name={`hero-${fx.hero}`}
              base="hero-idle"
              label={t.hero}
              className="h-full w-full object-bottom"
            />
          </Fighter>
          <div className="min-w-0 max-w-72 flex-1 border border-slate-600 bg-slate-950/80 px-3 py-2">
            <div className="flex flex-wrap items-center justify-between gap-x-2 whitespace-nowrap">
              <p className="font-pixel text-2xl leading-6">{t.hero}</p>
              <span className="flex items-center gap-1 text-xs tabular-nums text-amber-300">
                <Swords className="size-3.5" aria-hidden />
                {player.atk}
                {bonus > 0 && <span className="text-emerald-300">+{bonus}</span>}
                {controlMode === "terminal" && (
                  <span
                    title={t.cliBadgeTitle}
                    className="ml-1 border border-sky-400/60 bg-sky-950 px-1 text-[11px] leading-4 text-sky-300"
                  >
                    {t.cliBadge(CLI_BONUS * 100)}
                  </span>
                )}
              </span>
            </div>
            <HpBar hp={player.hp} maxHp={player.maxHp} />
            {player.relics.length > 0 && (
              <div className="mt-1.5 flex gap-1.5">
                {player.relics.map((r) => (
                  <RelicBadge key={r.id} relic={r} tooltip="above" />
                ))}
              </div>
            )}
          </div>
        </div>

        <div className="mt-4 flex h-[72%] min-w-0 flex-row-reverse items-start gap-6 pl-3 pr-[6vw]">
          <Fighter fx={fx} side="enemy">
            <Sprite
              name={enemy.sprite}
              label={enemy.name}
              className={`h-full w-full origin-bottom object-bottom ${encounter.kind === "mob" ? "scale-[0.8]" : ""}`}
            />
          </Fighter>
          <div className="min-w-0 max-w-72 flex-1 space-y-2">
            <div className="border border-slate-600 bg-slate-950/80 px-3 py-2">
              <p className="font-pixel text-2xl leading-6">{enemy.name}</p>
              <HpBar hp={enemy.hp} maxHp={encounter.enemy.maxHp} />
            </div>
            <IntentBadge intent={enemy.intent} />
          </div>
        </div>
      </div>
    </section>
  );
}

interface FighterProps {
  fx: Fx;
  side: "hero" | "enemy";
  children: ReactNode;
}

function Fighter({ fx, side, children }: FighterProps) {
  const float = fx.float?.target === side ? fx.float : undefined;
  return (
    <div className="relative z-10 aspect-square h-full max-w-[44%] shrink-0">
      <div
        aria-hidden
        className="absolute -inset-x-5 -bottom-[10%] -z-10 h-[34%] rounded-[50%] border-2 border-slate-600/50 bg-slate-700/50"
      />
      <motion.div
        className="h-full w-full"
        initial={false}
        animate={poseMotion(fx[side], side === "hero" ? 1 : -1)}
      >
        {children}
      </motion.div>
      <AnimatePresence>
        {float && (
          <motion.p
            key={fx.key}
            className={`pointer-events-none absolute left-1/2 top-1/4 z-20 whitespace-nowrap font-pixel text-4xl [text-shadow:2px_2px_0_#020617] ${FLOAT_COLOR[float.tone]}`}
            initial={{ opacity: 0, y: 16, x: "-50%", scale: 0.7 }}
            animate={{ opacity: 1, y: -14, x: "-50%", scale: 1 }}
            exit={{ opacity: 0, y: -34, x: "-50%" }}
            transition={{ duration: 0.35 }}
          >
            {float.text}
          </motion.p>
        )}
      </AnimatePresence>
    </div>
  );
}

function IntentBadge({ intent }: { intent: EnemyIntent }) {
  const files = intent.actions.flatMap((a) => (a.type === "inject" ? a.files : []));
  return (
    <div className="animate-glow border border-amber-400/70 bg-slate-950/90 px-3 py-1.5">
      <p className="flex items-center gap-2 text-sm font-bold text-amber-300">
        {intent.actions.some((a) => a.type === "attack") && (
          <Swords className="size-4 text-red-400" aria-hidden />
        )}
        {files.some((f) => f.status === "trash") && (
          <Trash2 className="size-4 text-slate-300" aria-hidden />
        )}
        {files.some((f) => f.status === "poisoned") && (
          <Bug className="size-4 text-fuchsia-400" aria-hidden />
        )}
        {t.nextIntent}: {intent.label}
      </p>
      <p className="mt-0.5 text-xs leading-4 text-slate-300">{intent.description}</p>
    </div>
  );
}
