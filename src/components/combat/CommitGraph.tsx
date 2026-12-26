import { motion } from "framer-motion";
import { GitGraph } from "lucide-react";
import { useEffect, useRef } from "react";
import { strings } from "@/data/strings";
import { type Commit, type GitState, headCommitId, unpushedCommits } from "@/engine/gitSimulator";

const t = strings.combat;

const GAP = 104;
const START_X = 64;
const Y = 98;
const HEIGHT = 186;
const RADIUS = 15;

const COLORS = {
  clean: { fill: "#10b981", stroke: "#6ee7b7" },
  trash: { fill: "#52525b", stroke: "#a1a1aa" },
  poison: { fill: "#a21caf", stroke: "#f87171" },
};
const kindOf = (c: Commit): keyof typeof COLORS =>
  c.isPoisoned ? "poison" : c.files.some((f) => f.status === "trash") ? "trash" : "clean";
const truncate = (s: string) => (s.length > 13 ? `${s.slice(0, 12)}…` : s);

export function CommitGraph({ git }: { git: GitState }) {
  const scroller = useRef<HTMLDivElement>(null);
  const count = git.commits.length;
  useEffect(() => {
    scroller.current?.scrollTo({ left: scroller.current.scrollWidth, behavior: "smooth" });
  }, [count]);

  const xOf = (id: string) => START_X + git.commits.findIndex((c) => c.id === id) * GAP;
  const unpushed = new Set(unpushedCommits(git).map((c) => c.id));

  return (
    <section aria-label={t.graph} className="flex min-h-0 min-w-0 flex-col">
      <h2 className="flex h-8 shrink-0 items-center gap-1.5 border-b border-slate-800 px-3 text-xs font-bold text-slate-200">
        <GitGraph className="size-4 text-emerald-300" aria-hidden />
        {t.graph}
        <span className={`font-normal ${unpushed.size ? "text-amber-300" : "text-slate-500"}`}>
          {t.unpushed(unpushed.size)}
        </span>
        <span className="ml-auto flex gap-3 font-normal text-slate-400">
          <Legend color={COLORS.clean.fill} label={t.legendClean} />
          <Legend color={COLORS.trash.fill} label={t.legendTrash} />
          <Legend color={COLORS.poison.fill} label={t.legendPoison} />
        </span>
      </h2>
      <div ref={scroller} className="flex min-h-0 flex-1 items-center overflow-auto bg-slate-950">
        <svg
          width={START_X * 2 + (count - 1) * GAP}
          height={HEIGHT}
          className="shrink-0 font-mono"
          role="img"
          aria-label={git.commits.map((c) => c.message).join(" → ")}
        >
          {git.commits.map((c) =>
            c.parentId ? (
              <motion.line
                key={c.id}
                x1={xOf(c.parentId) + RADIUS}
                x2={xOf(c.id) - RADIUS}
                y1={Y}
                y2={Y}
                strokeWidth={3}
                stroke={COLORS[kindOf(c)].fill}
                initial={{ pathLength: 0 }}
                animate={{ pathLength: 1 }}
                transition={{ duration: 0.3 }}
              />
            ) : null,
          )}
          {git.commits.map((c) => (
            <CommitNode key={c.id} commit={c} x={xOf(c.id)} unpushed={unpushed.has(c.id)} />
          ))}
          <RefLabel x={xOf(headCommitId(git))} y={26} text="HEAD → main" color="#fbbf24" side="above" />
          <RefLabel x={xOf(git.remoteHead)} y={166} text="origin/main" color="#38bdf8" side="below" />
        </svg>
      </div>
    </section>
  );
}

const Legend = ({ color, label }: { color: string; label: string }) => (
  <span className="flex items-center gap-1">
    <span className="size-2 rounded-full" style={{ background: color }} />
    {label}
  </span>
);

function CommitNode({ commit, x, unpushed }: { commit: Commit; x: number; unpushed: boolean }) {
  const color = COLORS[kindOf(commit)];
  return (
    <g transform={`translate(${x} ${Y})`}>
      <title>{[commit.message, ...commit.files.map((f) => f.name)].join("\n")}</title>
      <motion.g
        initial={{ scale: 0 }}
        animate={{ scale: 1 }}
        transition={{ type: "spring", stiffness: 400, damping: 18, delay: 0.15 }}
      >
        {unpushed && (
          <circle r={RADIUS + 6} fill="none" stroke="#fbbf24" strokeWidth={1.5} strokeDasharray="4 4" />
        )}
        <circle r={RADIUS} fill={color.fill} stroke={color.stroke} strokeWidth={3} />
      </motion.g>
      <text y={-28} textAnchor="middle" fontSize={11} fill="#94a3b8">
        {commit.id}
      </text>
      <text y={38} textAnchor="middle" fontSize={11} fill="#e2e8f0">
        {truncate(commit.message)}
      </text>
    </g>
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
