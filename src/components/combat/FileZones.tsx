import { AnimatePresence, LayoutGroup, motion } from "framer-motion";
import { Bug, FolderOpen, Layers, Sword, Trash2 } from "lucide-react";
import type { ReactNode } from "react";
import { strings } from "@/data/strings";
import { isValidTarget, useGameStore } from "@/store/gameStore";
import { type GameFile, type GitState, dirtyFiles, isRestorable } from "@/engine/gitSimulator";

const t = strings.combat;

const CARD = {
  weapon: { style: "border-emerald-600 bg-emerald-950 text-emerald-200", Icon: Sword },
  trash: { style: "border-zinc-600 bg-zinc-800 text-zinc-300", Icon: Trash2 },
  poisoned: { style: "border-fuchsia-600 bg-fuchsia-950 text-fuchsia-200", Icon: Bug },
  clean: { style: "border-slate-700 bg-slate-800 text-slate-300", Icon: Sword },
};

export function FileZones({ git, statusTick }: { git: GitState; statusTick: number }) {
  const tracked = git.workingDir.length - dirtyFiles(git).length;
  return (
    <LayoutGroup>
      <div className="grid min-h-0 grid-cols-2 divide-x divide-slate-800 border-r border-slate-800">
        <Zone
          title={t.workingDir}
          icon={<FolderOpen className="size-4 text-amber-300" aria-hidden />}
          note={tracked ? t.tracked(tracked) : undefined}
          files={dirtyFiles(git)}
          empty={t.workingEmpty}
          targetable
          statusTick={statusTick}
        />
        <Zone
          title={t.staging}
          icon={<Layers className="size-4 text-sky-300" aria-hidden />}
          files={git.stagingArea}
          empty={t.stagingEmpty}
          statusTick={statusTick}
        />
      </div>
    </LayoutGroup>
  );
}

interface ZoneProps {
  title: string;
  icon: ReactNode;
  note?: string;
  files: GameFile[];
  empty: string;
  statusTick: number;
  /** Files here can be picked by the `git add` and `git restore` cards. */
  targetable?: boolean;
}

function Zone({ title, icon, note, files, empty, statusTick, targetable = false }: ZoneProps) {
  return (
    <section aria-label={title} className="flex min-h-0 flex-col">
      <h2 className="flex h-8 shrink-0 items-center gap-1.5 whitespace-nowrap border-b border-slate-800 px-2.5 text-xs font-bold text-slate-200">
        {icon}
        {title}
        {note && <span className="ml-auto truncate font-normal text-slate-500">{note}</span>}
      </h2>
      {/* Only clip when scrolling is needed, so cards can fly between the two zones. */}
      <ul className={`min-h-0 flex-1 space-y-1.5 p-2 ${files.length > 4 ? "overflow-y-auto" : ""}`}>
        <AnimatePresence mode="popLayout">
          {files.map((file) => (
            <FileCard
              key={file.id}
              file={file}
              statusTick={statusTick}
              targetable={targetable}
            />
          ))}
        </AnimatePresence>
        {!files.length && <li className="p-2 text-xs text-slate-500">{empty}</li>}
      </ul>
    </section>
  );
}

interface FileCardProps {
  file: GameFile;
  statusTick: number;
  targetable: boolean;
}

function FileCard({ file, statusTick, targetable }: FileCardProps) {
  const targeting = useGameStore((s) => (targetable ? s.targeting : null));
  const runCommand = useGameStore((s) => s.runCommand);
  const isTarget = targeting !== null && isValidTarget(targeting, file);
  const { style, Icon } = CARD[file.status];
  return (
    <motion.li
      layout
      layoutId={file.id}
      initial={{ opacity: 0, scale: 0.8 }}
      animate={{ opacity: 1, scale: 1 }}
      exit={{ opacity: 0, scale: 0.8, transition: { duration: 0.15 } }}
      transition={{ type: "spring", stiffness: 380, damping: 32 }}
      className="relative"
    >
      <button
        type="button"
        disabled={!isTarget}
        onClick={() => void runCommand(`git ${targeting} ${file.name}`)}
        // Remount on each `git status` so the flash plays again.
        key={statusTick}
        className={`flex w-full items-center gap-2 border px-2 py-1.5 text-left text-xs transition-opacity ${style} ${
          isTarget
            ? "animate-target hover:brightness-150"
            : targeting
              ? "opacity-40"
              : statusTick && isRestorable(file)
                ? "animate-flash"
                : ""
        }`}
      >
        <Icon className="size-4 shrink-0" aria-hidden />
        <span className="truncate" title={file.name}>
          {file.name}
        </span>
        <span className="sr-only">{strings.fileTag[file.status]}</span>
      </button>
      {file.status === "poisoned" &&
        [0, 1, 2].map((i) => (
          <span
            key={i}
            aria-hidden
            style={{ right: 10 + i * 13, animationDelay: `${i * 0.7}s` }}
            className="pointer-events-none absolute top-1 size-2.5 animate-smoke rounded-full bg-fuchsia-500 opacity-0 blur-[2px]"
          />
        ))}
    </motion.li>
  );
}
