import { chapterTitle, nodeBriefing, nodeSubtitle, nodeTitle, rewardLabel } from "@/i18n/content";
import { Anvil, ArrowLeft, BookOpen, Check, Gift, Heart, Layers, Lock, Swords } from "lucide-react";
import { useState } from "react";
import { ChapterModal } from "@/components/map/ChapterModal";
import { ForgeModal } from "@/components/map/ForgeModal";
import { Button } from "@/components/ui/Button";
import { CheatsheetModal } from "@/components/ui/CheatsheetModal";
import { Glossed } from "@/components/ui/Glossed";
import { ModeBadge } from "@/components/ui/ModeBadge";
import { RelicBadge } from "@/components/ui/RelicBadge";
import { Sprite } from "@/components/ui/Sprite";
import { type Chapter, chapterById } from "@/data/chapters";
import { useTranslation } from "react-i18next";
import { type ChapterNode, isEncounter } from "@/engine/combatEngine";
import { currentSave, isUnlocked, playerFor, useGameStore } from "@/store/gameStore";

type NodeState = "locked" | "unlocked" | "completed";

/** Node centers, in percent of the map canvas: every chapter branches after 1 and merges at 3. */
const POSITIONS: Record<string, { x: number; y: number }> = {
  "mini-slime": { x: 9, y: 44 },
  "toxic-bug": { x: 28, y: 20 },
  "staging-mimic": { x: 28, y: 68 },
  "repo-forge": { x: 49, y: 44 },
  "bloated-golem": { x: 69, y: 44 },
  "syntax-slime": { x: 90, y: 44 },
  branchling: { x: 9, y: 44 },
  "twin-hydra": { x: 28, y: 20 },
  "conflict-imp": { x: 28, y: 68 },
  "branch-camp": { x: 49, y: 44 },
  "deadlock-knight": { x: 69, y: 44 },
  "merge-hydra": { x: 90, y: 44 },
  "time-wisp": { x: 9, y: 44 },
  "glitch-phantom": { x: 28, y: 20 },
  "regression-golem": { x: 28, y: 68 },
  "time-forge": { x: 49, y: 44 },
  "paradox-warden": { x: 69, y: 44 },
  "chronos-bug": { x: 90, y: 44 },
  "outdated-daemon": { x: 9, y: 44 },
  "legacy-monolith": { x: 28, y: 20 },
  "spaghetti-wyrm": { x: 28, y: 68 },
  "staging-deploy": { x: 49, y: 44 },
  "force-push-titan": { x: 69, y: 44 },
  "friday-dragon": { x: 90, y: 44 },
};

function edgePath(from: string, to: string) {
  const a = POSITIONS[from];
  const b = POSITIONS[to];
  const mid = (a.x + b.x) / 2;
  return `M${a.x} ${a.y} C ${mid} ${a.y}, ${mid} ${b.y}, ${b.x} ${b.y}`;
}

const NODE_STYLE: Record<NodeState, string> = {
  locked: "border-slate-700 bg-slate-900",
  unlocked: "border-amber-400 bg-slate-800 animate-glow",
  completed: "border-emerald-500 bg-slate-800",
};

export function ChapterMap() {
  const chapter = chapterById(useGameStore((s) => currentSave(s).chapter));
  // Keyed, so switching chapters starts from that chapter's next open node.
  return <ChapterView key={chapter.id} chapter={chapter} />;
}

function ChapterView({ chapter }: { chapter: Chapter }) {
  const { t } = useTranslation();
  const { nodes } = chapter;
  const edges = nodes.flatMap((to) => to.requires.map((from) => ({ from, to: to.id })));
  const completed = useGameStore((s) => currentSave(s).completed);
  const stateOf = (e: ChapterNode): NodeState =>
    completed.includes(e.id) ? "completed" : isUnlocked(e, completed) ? "unlocked" : "locked";
  const [selectedId, setSelectedId] = useState(
    () => (nodes.find((e) => stateOf(e) === "unlocked") ?? nodes[0]).id,
  );
  const selected = nodes.find((e) => e.id === selectedId)!;

  return (
    <div className="grid h-full grid-cols-[minmax(0,1fr)] grid-rows-[56px_minmax(0,1fr)_auto]">
      <MapHud chapter={chapter} />
      <section
        aria-label={t("map.chapter", { n: chapter.id, title: chapterTitle(chapter.id) })}
        className="relative bg-[radial-gradient(circle_at_1px_1px,rgb(51_65_85/0.45)_1px,transparent_0)] bg-[size:28px_28px]"
      >
        <svg
          viewBox="0 0 100 100"
          preserveAspectRatio="none"
          aria-hidden
          className="absolute inset-0 h-full w-full"
        >
          {/* A path lights up once the node it leaves is done, so only the branch taken does. */}
          {edges.map(({ from, to }) => {
            const walked = completed.includes(from);
            return (
              <path
                key={`${from}-${to}`}
                d={edgePath(from, to)}
                fill="none"
                strokeWidth={4}
                strokeDasharray={walked ? undefined : "8 8"}
                vectorEffect="non-scaling-stroke"
                className={walked ? "stroke-emerald-500" : "stroke-slate-600"}
              />
            );
          })}
        </svg>
        {nodes.map((e) => (
          <MapNode
            key={e.id}
            node={e}
            state={stateOf(e)}
            position={POSITIONS[e.id]}
            selected={e.id === selectedId}
            onSelect={() => setSelectedId(e.id)}
          />
        ))}
      </section>
      <PreviewDrawer key={selected.id} chapter={chapter} node={selected} state={stateOf(selected)} />
    </div>
  );
}

function MapHud({ chapter }: { chapter: Chapter }) {
  const { t } = useTranslation();
  const [selecting, setSelecting] = useState(false);
  const player = playerFor(useGameStore(currentSave));
  const openMenu = useGameStore((s) => s.openMenu);
  const [showCheatsheet, setShowCheatsheet] = useState(false);
  return (
    <header className="flex items-center gap-6 border-b border-slate-800 whitespace-nowrap bg-zinc-900 px-5">
      <Button onClick={openMenu}>
        <ArrowLeft className="size-4" aria-hidden />
        {t("map.menu")}
      </Button>
      <h1 className="font-pixel text-3xl text-emerald-300 max-xl:sr-only">{t("meta.title")}</h1>
      <ModeBadge />
      <p className="min-w-0 truncate text-sm text-slate-400">
        {t("map.chapter", { n: chapter.id, title: chapterTitle(chapter.id) })}
      </p>
      <Button onClick={() => setSelecting(true)}>
        <Layers className="size-4 text-emerald-300" aria-hidden />[{t("map.selectChapter")}]
      </Button>
      <div className="ml-auto flex shrink-0 items-center gap-5 text-sm tabular-nums">
        <span className="flex items-center gap-1.5">
          <Heart className="size-4 text-red-400" aria-hidden />
          {t("common.hp")} {player.hp}/{player.maxHp}
        </span>
        <span className="flex items-center gap-1.5">
          <Swords className="size-4 text-amber-300" aria-hidden />
          {t("common.atk")} {player.atk}
        </span>
        {player.relics.length ? (
          player.relics.map((r) => <RelicBadge key={r.id} relic={r} />)
        ) : (
          <span className="text-slate-500">{t("common.noRelics")}</span>
        )}
        <Button onClick={() => setShowCheatsheet(true)}>
          <BookOpen className="size-4" aria-hidden />
          {t("common.cheatsheet")}
        </Button>
      </div>
      {showCheatsheet && (
        <CheatsheetModal chapter={chapter.id} onClose={() => setShowCheatsheet(false)} />
      )}
      {selecting && <ChapterModal onClose={() => setSelecting(false)} />}
    </header>
  );
}

/** The enemy, or the anvil for a rest stop. */
function NodeArt({ node, className, compact }: { node: ChapterNode; className: string; compact?: boolean }) {
  const { t } = useTranslation();
  if (isEncounter(node)) {
    const { enemy } = node;
    return <Sprite name={enemy.sprite} label={enemy.name} compact={compact} className={className} />;
  }
  return (
    <span className={`flex items-center justify-center ${className}`}>
      <Anvil role="img" aria-label={nodeTitle(node)} className="size-3/4 text-amber-300" />
    </span>
  );
}

interface MapNodeProps {
  node: ChapterNode;
  state: NodeState;
  position: { x: number; y: number };
  selected: boolean;
  onSelect: () => void;
}

function MapNode({ node, state, position, selected, onSelect }: MapNodeProps) {
  const { t } = useTranslation();
  return (
    <button
      type="button"
      onClick={onSelect}
      aria-pressed={selected}
      style={{ left: `${position.x}%`, top: `${position.y}%` }}
      // The box is centered on the path; the caption hangs below it.
      className="group absolute -translate-x-1/2 -translate-y-12"
    >
      <span
        className={`relative mx-auto flex size-24 items-center justify-center border-4 transition-transform group-hover:scale-105 ${NODE_STYLE[state]} ${
          selected ? "outline-2 outline-offset-4 outline-slate-200" : ""
        }`}
      >
        <NodeArt
          node={node}
          compact
          className={`size-20 ${state === "locked" ? "brightness-0 opacity-50" : ""}`}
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
      <span className="mt-2 block whitespace-nowrap bg-slate-950 px-2 font-pixel text-xl leading-5 text-slate-100">
        {node.step}. {nodeTitle(node)}
      </span>
      <span className="block whitespace-nowrap bg-slate-950 px-1 text-[11px] leading-4 text-slate-400">
        {t(`map.kinds.${node.kind}`)} · {t(`map.${state}`)}
      </span>
    </button>
  );
}

interface PreviewProps {
  chapter: Chapter;
  node: ChapterNode;
  state: NodeState;
}

function PreviewDrawer({ chapter, node, state }: PreviewProps) {
  const { t } = useTranslation();
  const startBattle = useGameStore((s) => s.startBattle);
  const [forging, setForging] = useState(false);
  const blockers = chapter.nodes.filter((e) => node.requires.includes(e.id)).map(nodeTitle);
  // A rest stop can only be used once.
  const spent = !isEncounter(node) && state === "completed";
  const action = isEncounter(node)
    ? state === "completed"
      ? t("map.replay")
      : t("map.enter")
    : spent
      ? t("map.restUsed")
      : t("map.enterRest");
  return (
    <section
      aria-live="polite"
      className="grid min-h-52 grid-cols-[auto_minmax(0,1fr)_240px_auto] items-center gap-8 border-t border-slate-800 bg-zinc-900 px-8 py-5"
    >
      <NodeArt node={node} className="size-32" />
      <div>
        <p className="text-xs text-amber-300">
          {t(`map.kinds.${node.kind}`)} · <Glossed text={nodeSubtitle(node)} />
        </p>
        <h2 className="font-pixel text-4xl text-slate-100">
          {nodeTitle(node)}{" "}
          {isEncounter(node) && (
            <span className="text-2xl text-red-300">
              {node.enemy.maxHp} {t("common.hp")}
            </span>
          )}
        </h2>
        <p className="mt-1 max-w-2xl text-sm leading-6 text-slate-300">
          <Glossed text={nodeBriefing(node)} />
        </p>
      </div>
      <div className="space-y-3 text-xs">
        <div>
          <p className="mb-1.5 text-slate-400">{t("map.practice")}</p>
          <div className="flex flex-wrap gap-1.5">
            {node.commands.map((c) => (
              <code key={c} className="border border-slate-700 bg-slate-950 px-1.5 py-0.5 text-emerald-300">
                {c}
              </code>
            ))}
          </div>
        </div>
        <div>
          <p className="mb-1 text-slate-400">{t("common.reward")}</p>
          <p className="flex items-center gap-1.5 text-sm text-amber-300">
            <Gift className="size-4" aria-hidden />
            <span>
              <Glossed text={rewardLabel(node)} />
            </span>
          </p>
        </div>
      </div>
      <div className="w-52 text-center">
        <Button
          variant="primary"
          disabled={state === "locked" || spent}
          onClick={() => (isEncounter(node) ? startBattle(node) : setForging(true))}
          className="w-full py-3! font-pixel text-3xl! font-normal!"
        >
          [{action}]
        </Button>
        {state === "locked" && blockers.length > 0 && (
          <p className="mt-2 text-xs text-slate-400">
            {t("map.lockedHint", { titles: blockers.join(`" ${t("common.or")} "`) })}
          </p>
        )}
      </div>
      {forging && !isEncounter(node) && <ForgeModal node={node} onClose={() => setForging(false)} />}
    </section>
  );
}
