import { motion } from "framer-motion";
import { GitGraph, GitMerge, Lock, Skull } from "lucide-react";
import { useEffect, useRef } from "react";
import { useTranslation } from "react-i18next";
import { CURSE_DAMAGE } from "@/engine/combatEngine";
import { canBranch } from "@/engine/commandParser";
import {
  type Commit,
  type GitState,
  MAIN,
  headCommitId,
  isMerge,
  sideBranches,
  unmergedCommits,
  unpushedCommits,
} from "@/engine/gitSimulator";
import { activeCurses } from "@/engine/timeTravel";
import { type Battle, commandRules, useGameStore } from "@/store/gameStore";
import { COLORS as BASE_COLORS, Legend, truncate } from "./graphParts";
import { RemoteGraph } from "./RemoteGraph";

const GAP = 104;
const START_X = 64;
const RADIUS = 15;
/** With only main, the refs sit above and below it. */
const FLAT = { main: 98, head: 26, origin: 166, height: 186 };
/**
 * With side branches, both of main's refs move above it to leave room for the lanes below.
 * Commit hashes and a tip's message are left out so that two lanes fit a short screen.
 */
const BRANCHED = { main: 76, head: 11, origin: 39 };
const LANE_GAP = 52;
/** Below the last lane: its branch label. */
const LANE_FOOT = 48;

const COLORS = {
  ...BASE_COLORS,
  curse: { fill: "#b91c1c", stroke: "#fbbf24" },
  reverted: { fill: "#334155", stroke: "#64748b" },
};
/** Side lanes: cyan first, then purple. */
const LANE_COLORS = ["#22d3ee", "#c084fc"];
const laneColor = (lane: number) => LANE_COLORS[(lane - 1) % LANE_COLORS.length];

function kindOf(c: Commit): keyof typeof COLORS {
  if (c.reverted) return "reverted";
  if (c.curse) return "curse";
  if (c.isPoisoned) return "poison";
  return c.files.some((f) => f.status === "trash") ? "trash" : "clean";
}

export function CommitGraph({ battle }: { battle: Battle }) {
  // A chapter about the remote draws your commits against origin's, not side branches.
  return battle.git.unlocked ? <RemoteGraph git={battle.git} /> : <BranchGraph battle={battle} />;
}

function BranchGraph({ battle }: { battle: Battle }) {
  const { t } = useTranslation();
  const { git, combat } = battle;
  const branching = canBranch(commandRules(battle));
  const scroller = useRef<HTMLDivElement>(null);
  const count = git.commits.length;
  const lanes = [MAIN, ...sideBranches(git)];
  const headLane = lanes.indexOf(git.HEAD);
  const flat = lanes.length === 1;
  const mainY = flat ? FLAT.main : BRANCHED.main;
  const yOf = (lane: number) => mainY + lane * LANE_GAP;
  // Follow the newest commit and, when the lanes do not all fit, the one HEAD is on.
  const headY = yOf(headLane);
  useEffect(() => {
    const el = scroller.current;
    el?.scrollTo({ left: el.scrollWidth, top: headY - el.clientHeight / 2, behavior: "smooth" });
  }, [count, headY]);
  const byId = new Map(git.commits.map((c, index) => [c.id, { commit: c, index }]));
  const laneOf = (c: Commit) => Math.max(0, lanes.indexOf(c.branch));
  const point = (id: string) => {
    const { commit, index } = byId.get(id)!;
    return { x: START_X + index * GAP, y: yOf(laneOf(commit)), lane: laneOf(commit) };
  };

  const unpushed = new Set(unpushedCommits(git).map((c) => c.id));
  const curses = activeCurses(git).length;
  const unmerged = new Set(sideBranches(git).flatMap((b) => unmergedCommits(git, b).map((c) => c.id)));

  // A branch with no commit of its own at its tip gets a dashed stub into its lane.
  const tips = sideBranches(git).map((name) => {
    const lane = lanes.indexOf(name);
    const from = point(git.branches[name]);
    const stub = from.lane !== lane;
    return { name, lane, from, stub, x: stub ? from.x + GAP / 2 : from.x, y: yOf(lane) };
  });

  const width = START_X * 2 + (count - 1) * GAP + (tips.some((tip) => tip.stub) ? GAP / 2 : 0);
  const height = flat ? FLAT.height : yOf(lanes.length - 1) + LANE_FOOT;
  const refs = flat ? FLAT : BRANCHED;

  return (
    <section aria-label={t("combat.graph")} className="flex min-h-0 min-w-0 flex-col">
      <h2 className="flex h-8 shrink-0 items-center gap-1.5 whitespace-nowrap border-b border-slate-800 px-3 text-xs font-bold text-slate-200">
        <GitGraph className="size-4 text-emerald-300" aria-hidden />
        {t("combat.graph")}
        <span className={`font-normal ${unpushed.size ? "text-amber-300" : "text-slate-500"}`}>
          {unpushed.size ? t("combat.unpushed", { count: unpushed.size }) : t("combat.synced")}
        </span>
        {branching ? (
          <>
            <BranchChips git={git} locked={combat.lockedTurns > 0} busy={battle.phase !== "player"} />
            <span className="ml-auto flex gap-2">
              {curses > 0 && <CurseTag label={t("combat.curseTag", { damage: curses * CURSE_DAMAGE })} />}
              {git.hexed && <CurseTag label={t("combat.hexTag")} />}
              {combat.lockedTurns > 0 && (
                <span className="flex items-center gap-1 bg-red-950 px-1.5 text-red-300">
                  <Lock className="size-3" aria-hidden />
                  {t("combat.mainLocked", { count: combat.lockedTurns })}
                </span>
              )}
              {git.conflict && (
                <span className="flex items-center gap-1 bg-amber-950 px-1.5 text-amber-300">
                  <GitMerge className="size-3" aria-hidden />
                  {t("combat.mainChanged", { file: git.conflict })}
                </span>
              )}
            </span>
          </>
        ) : (
          <span className="ml-auto flex gap-3 font-normal text-slate-400">
            <Legend color={COLORS.clean.fill} label={t("combat.legendClean")} />
            <Legend color={COLORS.trash.fill} label={t("combat.legendTrash")} />
            <Legend color={COLORS.poison.fill} label={t("combat.legendPoison")} />
          </span>
        )}
      </h2>
      <div ref={scroller} className="flex min-h-0 flex-1 overflow-auto bg-slate-950">
        {/* `my-auto` centers the graph and, unlike `items-center`, keeps its top reachable. */}
        <svg
          width={width}
          height={height}
          className="my-auto shrink-0 font-mono"
          role="img"
          aria-label={git.commits.map((c) => c.message).join(" → ")}
        >
          {git.commits.flatMap((c) =>
            [c.parentId, c.mergeParentId].map((parentId) => {
              if (!parentId) return null;
              const a = point(parentId);
              const b = point(c.id);
              const lane = Math.max(a.lane, b.lane);
              return (
                <Edge
                  key={`${parentId}-${c.id}`}
                  from={a}
                  to={b}
                  color={lane ? laneColor(lane) : COLORS[kindOf(c)].fill}
                />
              );
            }),
          )}
          {tips
            .filter((tip) => tip.stub)
            .map((tip) => (
              <g key={tip.name} stroke={laneColor(tip.lane)} fill="none" strokeWidth={2}>
                <path d={curve(tip.from, tip)} strokeDasharray="5 4" />
                <circle cx={tip.x} cy={tip.y} r={7} fill="#020617" />
              </g>
            ))}
          {git.commits.map((c) => {
            const { x, y, lane } = point(c.id);
            return (
              <CommitNode
                key={c.id}
                commit={c}
                x={x}
                y={y}
                lane={lane}
                unpushed={unpushed.has(c.id) || unmerged.has(c.id)}
                showId={flat}
                // A side branch's label takes the place of its tip's message.
                showMessage={!lane || git.branches[c.branch] !== c.id}
              />
            );
          })}
          <RefLabel
            x={point(git.branches[MAIN]).x}
            y={refs.head}
            text={git.HEAD === MAIN ? "HEAD → main" : "main"}
            color={git.HEAD === MAIN ? "#fbbf24" : "#6ee7b7"}
            side="above"
          />
          <RefLabel
            x={point(git.remoteHead).x}
            y={refs.origin}
            text="origin/main"
            color="#38bdf8"
            side={flat ? "below" : "above"}
          />
          {tips.map((tip) => (
            <RefLabel
              key={tip.name}
              x={tip.x}
              // A stub's circle is smaller than a commit, so its label sits closer.
              y={tip.y + (tip.stub ? 30 : 36)}
              text={git.HEAD === tip.name ? `HEAD → ${tip.name}` : tip.name}
              color={headCommitId(git) && git.HEAD === tip.name ? "#fbbf24" : laneColor(tip.lane)}
              side="below"
            />
          ))}
        </svg>
      </div>
    </section>
  );
}

/** The branches of the repo. In card mode, clicking one runs the free `git switch`. */
function BranchChips({ git, locked, busy }: { git: GitState; locked: boolean; busy: boolean }) {
  const { t } = useTranslation();
  const clickable = useGameStore((s) => s.controlMode === "cards");
  const runCommand = useGameStore((s) => s.runCommand);
  return (
    <span className="ml-1 flex gap-1">
      {[MAIN, ...sideBranches(git)].map((name, lane) => {
        const current = git.HEAD === name;
        return (
          <button
            key={name}
            type="button"
            disabled={!clickable || current || busy}
            aria-pressed={current}
            title={
              current ? t("combat.currentBranch", { branch: name }) : t("combat.switchTo", { branch: name })
            }
            onClick={() => void runCommand(`git switch ${name}`)}
            style={{ borderColor: lane ? laneColor(lane) : COLORS.clean.fill }}
            className={`flex items-center gap-1 border px-1.5 leading-4 ${
              current
                ? "bg-amber-400 text-slate-950"
                : "text-slate-200 enabled:hover:bg-slate-700"
            }`}
          >
            {name === MAIN && locked && <Lock className="size-3" aria-hidden />}
            {name}
          </button>
        );
      })}
    </span>
  );
}

const CurseTag = ({ label }: { label: string }) => (
  <span role="status" className="flex items-center gap-1 border border-red-500 bg-red-950 px-1 font-normal leading-4 text-red-200">
    <Skull className="size-3.5" aria-hidden />
    {label}
  </span>
);

interface Point {
  x: number;
  y: number;
}

/** Straight within a lane, an S-bend between lanes. */
const curve = (a: Point, b: Point) => {
  const mid = (a.x + b.x) / 2;
  return `M${a.x} ${a.y} C ${mid} ${a.y}, ${mid} ${b.y}, ${b.x} ${b.y}`;
};

function Edge({ from, to, color }: { from: Point; to: Point; color: string }) {
  return (
    <motion.path
      // Lines stop at the circles, which also cover the ends of the bends.
      d={curve({ x: from.x + RADIUS, y: from.y }, { x: to.x - RADIUS, y: to.y })}
      fill="none"
      strokeWidth={3}
      stroke={color}
      initial={{ pathLength: 0 }}
      animate={{ pathLength: 1 }}
      transition={{ duration: 0.3 }}
    />
  );
}

interface CommitNodeProps {
  commit: Commit;
  x: number;
  y: number;
  lane: number;
  unpushed: boolean;
  showId: boolean;
  showMessage: boolean;
}

function CommitNode({ commit, x, y, lane, unpushed, showId, showMessage }: CommitNodeProps) {
  const color = COLORS[kindOf(commit)];
  const merge = isMerge(commit);
  return (
    <motion.g initial={false} animate={{ x, y }}>
      <title>{[commit.message, ...commit.files.map((f) => f.name)].join("\n")}</title>
      <motion.g
        initial={{ scale: 0 }}
        animate={{ scale: 1 }}
        transition={{ type: "spring", stiffness: 400, damping: 18, delay: 0.15 }}
      >
        {unpushed && (
          <circle r={RADIUS + 6} fill="none" stroke="#fbbf24" strokeWidth={1.5} strokeDasharray="4 4" />
        )}
        {/* A merged commit that has not struck yet glows violet: it carries the burst. */}
        {unpushed && commit.burst && (
          <circle r={RADIUS + 2} fill="none" stroke="#e879f9" strokeWidth={3} />
        )}
        <circle
          r={merge ? RADIUS - 4 : RADIUS}
          fill={merge ? "#020617" : color.fill}
          stroke={merge ? laneColor(1) : lane ? laneColor(lane) : color.stroke}
          strokeWidth={3}
        />
        {kindOf(commit) === "curse" && (
          <text y={5} textAnchor="middle" fontSize={15} fill="#fef2f2">
            ☠
          </text>
        )}
      </motion.g>
      {showId && (
        <text y={-24} textAnchor="middle" fontSize={11} fill="#94a3b8">
          {commit.id}
        </text>
      )}
      {showMessage && (
        <text y={32} textAnchor="middle" fontSize={11} fill="#e2e8f0">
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
    <motion.g initial={false} animate={{ x }} transition={{ type: "spring", stiffness: 160, damping: 22 }}>
      <rect x={-width / 2} y={y - 10} width={width} height={20} fill="#0f172a" stroke={color} strokeWidth={1.5} />
      <path d={`M-5 ${y + tip} L5 ${y + tip} L0 ${y + tip * 1.6} Z`} fill={color} />
      <text y={y + 4} textAnchor="middle" fontSize={11} fontWeight={700} fill={color}>
        {text}
      </text>
    </motion.g>
  );
}
