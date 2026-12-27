import { motion } from "framer-motion";
import { GitGraph, Lock, TriangleAlert, Zap } from "lucide-react";
import { useEffect, useRef } from "react";
import { useTranslation } from "react-i18next";
import {
  type Commit,
  type GitState,
  history,
  headCommitId,
  unpushedCommits,
} from "@/engine/gitSimulator";
import { isCombo } from "@/engine/combatEngine";
import { TEAMMATE_BRANCH, isDiverged, pickableCommit } from "@/engine/remote";
import { COLORS as BASE_COLORS, Legend, truncate } from "./graphParts";

const GAP = 104;
const START_X = 64;
/** One row per line of history: yours once it forks off, origin's, the teammate's. */
const LANE = { local: 58, main: 112, teammate: 162 };
/** Ref labels sit this far above HEAD's commit and below origin/main's. */
const HEAD_OFFSET = 46;
const ORIGIN_OFFSET = 52;
const RADIUS = 15;

const COLORS = {
  ...BASE_COLORS,
  remote: { fill: "#0369a1", stroke: "#38bdf8" },
  teammate: { fill: "#d97706", stroke: "#fde047" },
};
type Kind = keyof typeof COLORS;
const kindOf = (c: Commit): Kind => {
  if (c.author) return c.author;
  if (c.isPoisoned) return "poison";
  return c.files.some((f) => f.status === "trash") ? "trash" : "clean";
};

/** Where every commit goes: across by its depth in history, down by its line. */
function layout(git: GitState) {
  const byId = new Map(git.commits.map((c) => [c.id, c]));
  const depth = new Map<string, number>();
  const depthOf = (c: Commit): number => {
    let d = depth.get(c.id);
    if (d === undefined) {
      const parent = c.parentId ? byId.get(c.parentId) : undefined;
      d = parent ? depthOf(parent) + 1 : 0;
      depth.set(c.id, d);
    }
    return d;
  };
  const local = history(git, headCommitId(git));
  const remote = history(git, git.remoteHead);
  const forked = isDiverged(git);
  const mine = git.commits.filter((c) => local.has(c.id) || remote.has(c.id));
  const last = Math.max(...mine.map(depthOf));
  return new Map(
    git.commits.map((c) => {
      // A branch you are not on gets a column of its own, clear of the ref labels.
      if (!local.has(c.id) && !remote.has(c.id)) {
        return [c.id, { x: START_X + (last + 1) * GAP, y: LANE.teammate }];
      }
      const y = forked && !remote.has(c.id) ? LANE.local : LANE.main;
      return [c.id, { x: START_X + depthOf(c) * GAP, y }];
    }),
  );
}

/** Your commits against origin/main, plus a teammate's branch to pick from. */
export function RemoteGraph({ git }: { git: GitState }) {
  const { t } = useTranslation();
  const scroller = useRef<HTMLDivElement>(null);
  const count = git.commits.length;
  useEffect(() => {
    scroller.current?.scrollTo({ left: scroller.current.scrollWidth, behavior: "smooth" });
  }, [count]);

  const places = layout(git);
  const at = (id: string) => places.get(id)!;
  const unpushed = new Set(unpushedCommits(git).map((c) => c.id));
  const diverged = isDiverged(git);
  const teammate = git.branches[TEAMMATE_BRANCH];
  const pickable = pickableCommit(git)?.id;
  // The teammate branch also needs room for its name beside the last commit.
  const width = Math.max(...[...places.values()].map((p) => p.x)) + START_X + (teammate ? 56 : 0);
  const head = at(headCommitId(git));
  const origin = at(git.remoteHead);
  // Only as tall as what is drawn, so the graph fits a short panel without scrolling.
  const rows = [...places.values()].map((p) => p.y);
  const top = Math.min(head.y - HEAD_OFFSET - 12, ...rows.map((y) => y - 34));
  const bottom = Math.max(origin.y + ORIGIN_OFFSET + 12, ...rows.map((y) => y + 36));

  return (
    <section aria-label={t("combat.graph")} className="flex min-h-0 min-w-0 flex-col">
      <h2 className="flex h-8 shrink-0 items-center gap-1.5 overflow-hidden whitespace-nowrap border-b border-slate-800 px-3 text-xs font-bold text-slate-200">
        <GitGraph className="size-4 shrink-0 text-emerald-300" aria-hidden />
        {t("combat.graph")}
        <span className={`font-normal ${unpushed.size ? "text-amber-300" : "text-slate-500"}`}>
          {t("combat.unpushed", { count: unpushed.size })}
        </span>
        {diverged && (
          <span role="alert" className="flex animate-pulse items-center gap-1 bg-red-600 px-1.5 leading-5 text-white">
            <TriangleAlert className="size-3.5" aria-hidden />
            {t("combat.divergedBadge")}
          </span>
        )}
        {git.pushLocked && (
          <span className="flex items-center gap-1 border border-red-500 px-1.5 leading-4 text-red-300">
            <Lock className="size-3" aria-hidden />
            {t("combat.pushLockedBadge")}
          </span>
        )}
        {git.rebased && (
          <span className="flex items-center gap-1 border border-amber-400 px-1.5 leading-4 text-amber-300">
            <Zap className="size-3 fill-current" aria-hidden />
            {isCombo(unpushedCommits(git)) ? t("combat.rebasedBadge") : t("combat.rebasedWaiting")}
          </span>
        )}
        {/* The badges need the room, so the legend steps aside. */}
        <span
          className={`ml-auto gap-3 font-normal text-slate-400 ${
            diverged || git.pushLocked || git.rebased ? "hidden 2xl:flex" : "flex"
          }`}
        >
          <Legend color={COLORS.clean.fill} label={t("combat.legendClean")} />
          <Legend color={COLORS.trash.fill} label={t("combat.legendTrash")} />
          <Legend color={COLORS.poison.fill} label={t("combat.legendPoison")} />
        </span>
      </h2>
      <div ref={scroller} className="flex min-h-0 flex-1 overflow-auto bg-slate-950">
        <svg
          width={width}
          height={bottom - top}
          viewBox={`0 ${top} ${width} ${bottom - top}`}
          className="my-auto shrink-0 font-mono"
          role="img"
          aria-label={git.commits.map((c) => c.message).join(" → ")}
        >
          {git.commits.map((c) => {
            if (!c.parentId) return null;
            const from = at(c.parentId);
            const to = at(c.id);
            const mid = from.x + (to.x - from.x) / 2;
            return (
              <motion.path
                key={c.id}
                d={
                  from.y === to.y
                    ? `M${from.x + RADIUS} ${to.y} H${to.x - RADIUS}`
                    : `M${from.x + RADIUS} ${from.y} C${mid} ${from.y} ${mid} ${to.y} ${to.x - RADIUS} ${to.y}`
                }
                fill="none"
                strokeWidth={3}
                stroke={COLORS[kindOf(c)].fill}
                initial={{ pathLength: 0 }}
                animate={{ pathLength: 1 }}
                transition={{ duration: 0.3 }}
              />
            );
          })}
          {git.commits.map((c) => (
            <CommitNode
              key={c.id}
              commit={c}
              {...at(c.id)}
              unpushed={unpushed.has(c.id)}
              glow={c.id === pickable}
              // On the forked lane the message would collide with the lane below.
              caption={at(c.id).y !== LANE.local}
            />
          ))}
          <RefLabel x={head.x} y={head.y - HEAD_OFFSET} text="HEAD → main" color="#fbbf24" side="above" />
          <RefLabel x={origin.x} y={origin.y + ORIGIN_OFFSET} text="origin/main" color="#38bdf8" side="below" />
          {teammate && places.has(teammate) && (
            <text
              x={at(teammate).x + RADIUS + 8}
              y={at(teammate).y + 4}
              fontSize={11}
              fontWeight={700}
              fill="#fde047"
            >
              {TEAMMATE_BRANCH}
            </text>
          )}
        </svg>
      </div>
    </section>
  );
}

interface CommitNodeProps {
  commit: Commit;
  x: number;
  y: number;
  unpushed: boolean;
  /** Ready to be cherry-picked. */
  glow: boolean;
  /** Show the commit message under the node. */
  caption: boolean;
}

function CommitNode({ commit, x, y, unpushed, glow, caption }: CommitNodeProps) {
  const color = COLORS[kindOf(commit)];
  return (
    <motion.g initial={false} animate={{ x, y }} transition={{ type: "spring", stiffness: 160, damping: 22 }}>
      <title>{[commit.message, ...commit.files.map((f) => f.name)].join("\n")}</title>
      <motion.g
        initial={{ scale: 0 }}
        animate={{ scale: 1 }}
        transition={{ type: "spring", stiffness: 400, damping: 18, delay: 0.15 }}
      >
        {(unpushed || glow) && (
          <circle
            r={RADIUS + 6}
            fill="none"
            stroke={glow ? "#fde047" : "#fbbf24"}
            strokeWidth={glow ? 2.5 : 1.5}
            strokeDasharray="4 4"
            className={glow ? "animate-pulse" : undefined}
          />
        )}
        <circle r={RADIUS} fill={color.fill} stroke={color.stroke} strokeWidth={3} />
      </motion.g>
      <text y={-22} textAnchor="middle" fontSize={11} fill="#94a3b8">
        {commit.id}
      </text>
      {caption && (
        <text y={31} textAnchor="middle" fontSize={11} fill="#e2e8f0">
          {truncate(commit.message)}
        </text>
      )}
    </motion.g>
  );
}

interface RefLabelProps {
  x: number;
  y: number;
  text: string;
  color: string;
  side: "above" | "below";
}

function RefLabel({ x, y, text, color, side }: RefLabelProps) {
  const width = text.length * 7 + 14;
  const tip = side === "above" ? 10 : -10;
  return (
    <motion.g initial={false} animate={{ x, y }} transition={{ type: "spring", stiffness: 160, damping: 22 }}>
      <rect x={-width / 2} y={-10} width={width} height={20} fill="#0f172a" stroke={color} strokeWidth={1.5} />
      <path d={`M-5 ${tip} L5 ${tip} L0 ${tip * 1.6} Z`} fill={color} />
      <text y={4} textAnchor="middle" fontSize={11} fontWeight={700} fill={color}>
        {text}
      </text>
    </motion.g>
  );
}
