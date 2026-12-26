/** Short-lived pixel effects. Each plays once when mounted; `Burst` takes it away again. */
import { AnimatePresence, motion } from "framer-motion";
import { type ReactNode, useEffect, useState } from "react";

interface BurstProps {
  /** The beat that triggers the effect. Undefined = nothing to show. */
  id: number | undefined;
  ms: number;
  /** Where the effect sits inside its positioned parent. */
  className?: string;
  children: ReactNode;
}

/** Mounts its children once per `id`, then removes them so nothing lingers in the DOM. */
export function Burst({ id, ms, className = "inset-0", children }: BurstProps) {
  const [spent, setSpent] = useState<number>();
  useEffect(() => {
    if (id === undefined) return;
    const timer = setTimeout(() => setSpent(id), ms);
    return () => clearTimeout(timer);
  }, [id, ms]);
  return (
    <AnimatePresence>
      {id !== undefined && id !== spent && (
        <motion.div
          key={id}
          aria-hidden
          className={`pointer-events-none absolute z-10 ${className}`}
          exit={{ opacity: 0, transition: { duration: 0.1 } }}
        >
          {children}
        </motion.div>
      )}
    </AnimatePresence>
  );
}

type Cell = [x: number, y: number];

/** A crescent on a 32x32 grid, cut into segments that light up one after another. */
const SLASH = (() => {
  const seen = new Set<string>();
  return Array.from({ length: 8 }, (_, segment) => {
    const cells: (Cell & { core?: boolean })[] = [];
    for (let step = 0; step < 12; step++) {
      const t = (segment * 12 + step) / 95;
      const angle = ((-115 + 135 * t) * Math.PI) / 180;
      const width = 1 + 4 * Math.sin(Math.PI * t);
      for (let inset = 0; inset <= width; inset += 0.5) {
        const x = Math.floor(10 + (17 - inset) * Math.cos(angle));
        const y = Math.floor(23 + (17 - inset) * Math.sin(angle));
        if (seen.has(`${x},${y}`)) continue;
        seen.add(`${x},${y}`);
        cells.push(Object.assign<Cell, { core: boolean }>([x, y], { core: inset < width / 2 }));
      }
    }
    return cells;
  });
})();

export function SlashArc() {
  return (
    // The hard shadow keeps the arc readable while the sprite under it flashes white.
    <svg
      viewBox="0 0 32 32"
      shapeRendering="crispEdges"
      className="h-full w-full drop-shadow-[3px_3px_0_#7c2d12]"
    >
      {SLASH.map((cells, i) => (
        <motion.g
          key={i}
          initial={{ opacity: 0 }}
          animate={{ opacity: [0, 1, 1, 0] }}
          transition={{ duration: 0.3, delay: i * 0.012, times: [0, 0.1, 0.7, 1] }}
        >
          {cells.map((cell) => (
            <rect
              key={cell.join()}
              x={cell[0]}
              y={cell[1]}
              width={1.05}
              height={1.05}
              fill={cell.core ? "#ffffff" : "#fbbf24"}
            />
          ))}
        </motion.g>
      ))}
    </svg>
  );
}

/** A pointy-topped hexagon rasterised on a 17x20 grid. */
const HEX = (() => {
  const inside = (x: number, y: number) => {
    const dx = Math.abs(x - 8);
    const dy = Math.abs(y - 9.5);
    return dx <= 8 && dy <= 10 - dx * 0.55;
  };
  const edge: Cell[] = [];
  const fill: Cell[] = [];
  for (let y = 0; y < 20; y++) {
    for (let x = 0; x < 17; x++) {
      if (!inside(x, y)) continue;
      const border = !(inside(x - 1, y) && inside(x + 1, y) && inside(x, y - 1) && inside(x, y + 1));
      (border ? edge : fill).push([x, y]);
    }
  }
  return { edge, fill };
})();

function Hexagon({ edge, fill }: { edge: string; fill?: string }) {
  const cell = ([x, y]: Cell, color: string, opacity = 1) => (
    <rect key={`${x},${y}`} x={x} y={y} width={1.05} height={1.05} fill={color} opacity={opacity} />
  );
  return (
    <svg viewBox="0 0 17 20" shapeRendering="crispEdges" className="h-full w-full">
      {/* A checker of brighter pixels reads as an energy field. */}
      {fill && HEX.fill.map(([x, y]) => cell([x, y], fill, (x + y) % 3 === 0 ? 0.55 : 0.25))}
      {HEX.edge.map((c) => cell(c, edge))}
    </svg>
  );
}

export function BarrierRaise() {
  return (
    <motion.div
      className="h-full w-full drop-shadow-[0_0_8px_#22d3ee]"
      initial={{ scale: 0.8, opacity: 0 }}
      animate={{ scale: [0.8, 1.05, 1], opacity: [0, 0.9, 0.35] }}
      transition={{ duration: 0.45 }}
    >
      <Hexagon edge="#a5f3fc" fill="#22d3ee" />
    </motion.div>
  );
}

const CRACK = "8,1 8,4 6,6 9,9 7,11 10,14 8,16 8,19";

/** The barrier takes a hit: it flashes white, cracks and sends out a ripple. */
export function BlockImpact() {
  return (
    <div className="relative h-full w-full">
      <motion.div
        className="absolute inset-0 drop-shadow-[0_0_14px_#ffffff]"
        animate={{ scale: [1, 1.12, 0.97, 1], opacity: [1, 1, 0.7, 0] }}
        transition={{ duration: 0.45 }}
      >
        <Hexagon edge="#ffffff" fill="#e0f2fe" />
      </motion.div>
      <motion.svg
        viewBox="0 0 17 20"
        shapeRendering="crispEdges"
        className="absolute inset-0 h-full w-full"
        animate={{ opacity: [0, 1, 1, 0] }}
        transition={{ duration: 0.45, times: [0, 0.2, 0.7, 1] }}
      >
        <polyline points={CRACK} fill="none" stroke="#0e7490" strokeWidth={0.8} />
      </motion.svg>
      <motion.div
        className="absolute inset-0"
        initial={{ scale: 1, opacity: 0.9 }}
        animate={{ scale: 1.5, opacity: 0 }}
        transition={{ duration: 0.4, ease: "easeOut" }}
      >
        <Hexagon edge="#67e8f9" />
      </motion.div>
    </div>
  );
}

/** [left %, bottom %, size px, delay s] */
const BUBBLES = [
  [12, 8, 8, 0],
  [26, 30, 6, 0.08],
  [38, 4, 11, 0.04],
  [50, 42, 7, 0.12],
  [62, 14, 9, 0.02],
  [74, 34, 6, 0.1],
  [84, 10, 10, 0.06],
  [20, 52, 5, 0.12],
  [68, 56, 8, 0],
];

export function PoisonBubbles() {
  return BUBBLES.map(([left, bottom, size, delay], i) => (
    <motion.span
      key={i}
      style={{ left: `${left}%`, bottom: `${bottom}%`, width: size, height: size }}
      // Alternate solid smoke puffs with hollow bubbles.
      className={`absolute ${i % 2 ? "border-2 border-fuchsia-300" : "bg-purple-500"}`}
      initial={{ opacity: 0, y: 0 }}
      animate={{ opacity: [0, 1, 0], y: -56, x: i % 2 ? 6 : -6 }}
      transition={{ duration: 0.35, delay, ease: "easeOut" }}
    />
  ));
}

/** [left %, top %, delay s] */
const SPARKLES = [
  [8, 20, 0.05],
  [30, 70, 0.12],
  [52, 10, 0.16],
  [72, 65, 0.22],
  [92, 25, 0.26],
];

function Sweep() {
  return (
    <>
      <motion.div
        className="absolute inset-0 overflow-hidden border-2 border-emerald-300"
        animate={{ opacity: [0, 1, 1, 0] }}
        transition={{ duration: 0.45, times: [0, 0.15, 0.7, 1] }}
      >
        <motion.div
          className="absolute inset-y-0 left-0 w-1/2 -skew-x-12 bg-linear-to-r from-transparent via-emerald-300/80 to-transparent"
          initial={{ x: "-120%" }}
          animate={{ x: "260%" }}
          transition={{ duration: 0.35, ease: "easeOut" }}
        />
      </motion.div>
      {SPARKLES.map(([left, top, delay]) => (
        <motion.span
          key={left}
          style={{ left: `${left}%`, top: `${top}%` }}
          // A plus-shaped pixel star.
          className="absolute size-2.5 bg-emerald-200 [clip-path:polygon(33%_0,67%_0,67%_33%,100%_33%,100%_67%,67%_67%,67%_100%,33%_100%,33%_67%,0_67%,0_33%,33%_33%)]"
          initial={{ scale: 0 }}
          animate={{ scale: [0, 1.4, 0] }}
          transition={{ duration: 0.2, delay }}
        />
      ))}
    </>
  );
}

/** Horizontal slices that jump sideways: [top %, height %, color] */
const SLICES = [
  [8, 22, "bg-fuchsia-400"],
  [42, 14, "bg-cyan-300"],
  [68, 24, "bg-purple-500"],
] as const;

function Glitch() {
  return (
    <>
      <motion.div
        className="absolute inset-0 bg-fuchsia-500 mix-blend-screen"
        animate={{ opacity: [0, 0.9, 0.1, 0.7, 0] }}
        transition={{ duration: 0.45 }}
      />
      {SLICES.map(([top, height, color], i) => (
        <motion.span
          key={top}
          style={{ top: `${top}%`, height: `${height}%` }}
          className={`absolute inset-x-0 ${color} mix-blend-screen`}
          animate={{ x: i % 2 ? [8, -10, 6, -3, 0] : [-10, 8, -6, 3, 0], opacity: [0.8, 0.8, 0.8, 0.6, 0] }}
          transition={{ duration: 0.4, ease: "linear" }}
        />
      ))}
    </>
  );
}

/** Flash over a file card that was just infected or cleansed. */
export function FileFlash({ id, kind }: { id: number | undefined; kind?: "infected" | "cleansed" }) {
  return (
    <Burst id={id} ms={500}>
      {kind === "infected" ? <Glitch /> : <Sweep />}
    </Burst>
  );
}
