import { ArrowLeft, BookOpen, Check, Gift, Heart, Lock, Swords } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { CheatsheetModal } from "@/components/ui/CheatsheetModal";
import { ModeBadge } from "@/components/ui/ModeBadge";
import { RelicBadge } from "@/components/ui/RelicBadge";
import { Sprite } from "@/components/ui/Sprite";
import { CHAPTER_1 } from "@/data/chapter1";
import { strings } from "@/data/strings";
import type { EncounterConfig } from "@/engine/combatEngine";
import { currentSave, isUnlocked, playerFor, useGameStore } from "@/store/gameStore";

type NodeState = "locked" | "unlocked" | "completed";

/** Node centers, in percent of the map canvas. */
const POSITIONS = [
  { x: 18, y: 64 },
  { x: 50, y: 32 },
  { x: 82, y: 64 },
];
/** Path that leads into each node. */
const EDGES = [
  null,
  `M18 64 C 32 64, 34 32, 50 32`,
  `M50 32 C 66 32, 68 64, 82 64`,
];

const NODE_STYLE: Record<NodeState, string> = {
  locked: "border-slate-700 bg-slate-900",
  unlocked: "border-amber-400 bg-slate-800 animate-glow",
  completed: "border-emerald-500 bg-slate-800",
};

const t = strings.map;

export function ChapterMap() {
  const completed = useGameStore((s) => currentSave(s).completed);
  const stateOf = (e: EncounterConfig): NodeState =>
    completed.includes(e.id) ? "completed" : isUnlocked(e, completed) ? "unlocked" : "locked";
  const [selectedId, setSelectedId] = useState(
    () => (CHAPTER_1.find((e) => stateOf(e) === "unlocked") ?? CHAPTER_1[0]).id,
  );
  const selected = CHAPTER_1.find((e) => e.id === selectedId)!;

  return (
    <div className="grid h-full grid-cols-[minmax(0,1fr)] grid-rows-[56px_minmax(0,1fr)_auto]">
      <MapHud />
      <section
        aria-label={t.chapter}
        className="relative bg-[radial-gradient(circle_at_1px_1px,rgb(51_65_85/0.45)_1px,transparent_0)] bg-[size:28px_28px]"
      >
        <svg
          viewBox="0 0 100 100"
          preserveAspectRatio="none"
          aria-hidden
          className="absolute inset-0 h-full w-full"
        >
          {CHAPTER_1.map((e, i) =>
            EDGES[i] ? (
              <path
                key={e.id}
                d={EDGES[i]}
                fill="none"
                strokeWidth={4}
                strokeDasharray={stateOf(e) === "locked" ? "8 8" : undefined}
                vectorEffect="non-scaling-stroke"
                className={stateOf(e) === "locked" ? "stroke-slate-600" : "stroke-emerald-500"}
              />
            ) : null,
          )}
        </svg>
        {CHAPTER_1.map((e, i) => (
          <MapNode
            key={e.id}
            encounter={e}
            state={stateOf(e)}
            position={POSITIONS[i]}
            selected={e.id === selectedId}
            onSelect={() => setSelectedId(e.id)}
          />
        ))}
      </section>
      <PreviewDrawer encounter={selected} state={stateOf(selected)} />
    </div>
  );
}

function MapHud() {
  const player = playerFor(useGameStore(currentSave));
  const openMenu = useGameStore((s) => s.openMenu);
  const [showCheatsheet, setShowCheatsheet] = useState(false);
  return (
    <header className="flex items-center gap-6 border-b border-slate-800 whitespace-nowrap bg-zinc-900 px-5">
      <Button onClick={openMenu}>
        <ArrowLeft className="size-4" aria-hidden />
        {t.menu}
      </Button>
      <h1 className="font-pixel text-3xl text-emerald-300">{strings.meta.title}</h1>
      <ModeBadge />
      <p className="min-w-0 truncate text-sm text-slate-400">{t.chapter}</p>
      <div className="ml-auto flex shrink-0 items-center gap-5 text-sm tabular-nums">
        <span className="flex items-center gap-1.5">
          <Heart className="size-4 text-red-400" aria-hidden />
          {strings.common.hp} {player.maxHp}
        </span>
        <span className="flex items-center gap-1.5">
          <Swords className="size-4 text-amber-300" aria-hidden />
          {strings.common.atk} {player.atk}
        </span>
        {player.relics.length ? (
          player.relics.map((r) => <RelicBadge key={r.id} relic={r} />)
        ) : (
          <span className="text-slate-500">{strings.common.noRelics}</span>
        )}
        <Button onClick={() => setShowCheatsheet(true)}>
          <BookOpen className="size-4" aria-hidden />
          {strings.common.cheatsheet}
        </Button>
      </div>
      {showCheatsheet && <CheatsheetModal onClose={() => setShowCheatsheet(false)} />}
    </header>
  );
}

interface MapNodeProps {
  encounter: EncounterConfig;
  state: NodeState;
  position: { x: number; y: number };
  selected: boolean;
  onSelect: () => void;
}

function MapNode({ encounter, state, position, selected, onSelect }: MapNodeProps) {
  const { enemy } = encounter;
  return (
    <button
      type="button"
      onClick={onSelect}
      aria-pressed={selected}
      style={{ left: `${position.x}%`, top: `${position.y}%` }}
      // The box is centered on the path; the caption hangs below it.
      className="group absolute -translate-x-1/2 -translate-y-14"
    >
      <span
        className={`relative mx-auto flex size-28 items-center justify-center border-4 transition-transform group-hover:scale-105 ${NODE_STYLE[state]} ${
          selected ? "outline-2 outline-offset-4 outline-slate-200" : ""
        }`}
      >
        <Sprite
          name={enemy.sprite}
          label={enemy.name}
         
          compact
          className={`size-24 ${state === "locked" ? "brightness-0 opacity-50" : ""}`}
        />
        {state !== "unlocked" && (
          <span
            className={`absolute -right-3 -top-3 p-1 ${
              state === "completed" ? "bg-emerald-500 text-slate-950" : "bg-slate-700 text-slate-300"
            }`}
          >
            {state === "completed" ? <Check className="size-4" /> : <Lock className="size-4" />}
          </span>
        )}
      </span>
      <span className="mt-4 block bg-slate-950 px-2 font-pixel text-2xl leading-6 text-slate-100">
        {encounter.stage}. {encounter.title}
      </span>
      <span className="block bg-slate-950 px-2 text-xs text-slate-400">
        {t.kinds[encounter.kind]} · {t[state]}
      </span>
    </button>
  );
}

function PreviewDrawer({ encounter, state }: { encounter: EncounterConfig; state: NodeState }) {
  const startBattle = useGameStore((s) => s.startBattle);
  const { enemy } = encounter;
  const blocker = CHAPTER_1.find((e) => encounter.requires.includes(e.id));
  return (
    <section
      aria-live="polite"
      className="grid min-h-52 grid-cols-[auto_minmax(0,1fr)_240px_auto] items-center gap-8 border-t border-slate-800 bg-zinc-900 px-8 py-5"
    >
      <Sprite name={enemy.sprite} label={enemy.name} className="size-32" />
      <div>
        <p className="text-xs text-amber-300">
          {t.kinds[encounter.kind]} · {encounter.subtitle}
        </p>
        <h2 className="font-pixel text-4xl text-slate-100">
          {enemy.name}{" "}
          <span className="text-2xl text-red-300">
            {enemy.maxHp} {strings.common.hp}
          </span>
        </h2>
        <p className="mt-1 max-w-2xl text-sm leading-6 text-slate-300">{encounter.briefing}</p>
      </div>
      <div className="space-y-3 text-xs">
        <div>
          <p className="mb-1.5 text-slate-400">{t.practice}</p>
          <div className="flex flex-wrap gap-1.5">
            {encounter.commands.map((c) => (
              <code key={c} className="border border-slate-700 bg-slate-950 px-1.5 py-0.5 text-emerald-300">
                {c}
              </code>
            ))}
          </div>
        </div>
        <div>
          <p className="mb-1 text-slate-400">{strings.common.reward}</p>
          <p className="flex items-center gap-1.5 text-sm text-amber-300">
            <Gift className="size-4" aria-hidden />
            {encounter.reward.label}
          </p>
        </div>
      </div>
      <div className="w-52 text-center">
        <Button
          variant="primary"
          disabled={state === "locked"}
          onClick={() => startBattle(encounter)}
          className="w-full py-3! font-pixel text-3xl! font-normal!"
        >
          [{state === "completed" ? t.replay : t.enter}]
        </Button>
        {state === "locked" && blocker && (
          <p className="mt-2 text-xs text-slate-400">{t.lockedHint(blocker.title)}</p>
        )}
      </div>
    </section>
  );
}
