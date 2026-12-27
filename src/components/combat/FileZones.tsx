import type { TFunction } from "i18next";
import { AnimatePresence, LayoutGroup, motion } from "framer-motion";
import { Archive, FileCheck, FolderOpen, HeartPulse, Layers, Shield, Sword, Trash2, TriangleAlert, Zap } from "lucide-react";
import type { ReactNode } from "react";
import { FileFlash } from "@/components/combat/Vfx";
import { fileStat } from "@/data/fileStats";
import { useTranslation } from "react-i18next";
import { BUFF_MULTIPLIER, POISON_DAMAGE, RESTORE_ALL_COST, STAGING_CAP } from "@/engine/combatEngine";
import { isValidTarget, targetCommand, useGameStore } from "@/store/gameStore";
import { type GameFile, type GitState, dirtyFiles, isRestorable } from "@/engine/gitSimulator";
import { stashedFiles } from "@/engine/timeTravel";

const CARD = {
  weapon: { style: "border-orange-600 bg-orange-950 text-orange-200", Icon: Sword },
  shield: { style: "border-sky-600 bg-sky-950 text-sky-200", Icon: Shield },
  buff: { style: "border-yellow-500 bg-yellow-950 text-yellow-200", Icon: Zap },
  heal: { style: "border-emerald-600 bg-emerald-950 text-emerald-200", Icon: HeartPulse },
  trash: { style: "border-zinc-600 bg-zinc-800 text-zinc-300", Icon: Trash2 },
  poisoned: { style: "border-fuchsia-600 bg-fuchsia-950 text-fuchsia-200", Icon: TriangleAlert },
  clean: { style: "border-slate-700 bg-slate-800 text-slate-300", Icon: FileCheck },
};

export function FileZones({
  git,
  statusTick,
  atk,
  capacity,
  timeTravel,
}: {
  git: GitState;
  statusTick: number;
  /** What a weapon file hits for. */
  atk: number;
  /** Room in the Working Directory. */
  capacity: number;
  /** Shows the Stash Vault. */
  timeTravel: boolean;
}) {
  const { t } = useTranslation();
  return (
    <LayoutGroup>
      <div className="grid min-h-0 grid-cols-2 divide-x divide-slate-800 border-r border-slate-800">
        <Zone
          title={t("combat.workingDir")}
          icon={<FolderOpen className="size-4 text-amber-300" aria-hidden />}
          capacity={capacity}
          capacityTitle={t("combat.capacityTitle")}
          files={dirtyFiles(git)}
          empty={t("combat.workingEmpty")}
          zone="working"
          extra={timeTravel && <StashVault files={stashedFiles(git)} />}
          statusTick={statusTick}
          atk={atk}
        />
        <Zone
          title={t("combat.staging")}
          icon={<Layers className="size-4 text-sky-300" aria-hidden />}
          capacity={STAGING_CAP}
          capacityTitle={t("combat.stagingCapacityTitle")}
          files={git.stagingArea}
          empty={t("combat.stagingEmpty")}
          zone="staging"
          statusTick={statusTick}
          atk={atk}
        />
      </div>
    </LayoutGroup>
  );
}

type ZoneId = "working" | "staging";

interface ZoneProps {
  title: string;
  icon: ReactNode;
  /** Shows a counter that warns when the zone is full. */
  capacity: number;
  capacityTitle: string;
  files: GameFile[];
  empty: string;
  statusTick: number;
  atk: number;
  /** `git add` and `git restore` pick from "working", `git restore --staged` from "staging". */
  zone: ZoneId;
  /** Sits at the right end of the header. */
  extra?: ReactNode;
}

/** How many files are safely out of the enemy's reach. */
function StashVault({ files }: { files: GameFile[] }) {
  const { t } = useTranslation();
  return (
    <span
      role="status"
      aria-label={t("combat.stashVaultCount", { count: files.length })}
      title={
        files.length
          ? t("combat.stashVaultTitle", { files: files.map((f) => f.name).join(", ") })
          : t("combat.stashVaultEmpty")
      }
      className={`ml-auto flex shrink-0 items-center gap-1 border px-1 leading-4 tabular-nums ${
        files.length
          ? "border-violet-400 bg-violet-950 text-violet-200"
          : "border-slate-700 text-slate-500"
      }`}
    >
      <Archive className="size-3.5" aria-hidden />
      <span className="max-2xl:hidden">{t("combat.stashVault")}</span>
      {files.length}
    </span>
  );
}

function Zone({
  title,
  icon,
  capacity,
  capacityTitle,
  files,
  empty,
  statusTick,
  atk,
  zone,
  extra,
}: ZoneProps) {
  return (
    <section aria-label={title} className="flex min-h-0 flex-col">
      <h2 className="flex h-8 shrink-0 items-center gap-1.5 whitespace-nowrap border-b border-slate-800 px-2.5 text-xs font-bold text-slate-200">
        {icon}
        {title}
        <span
          title={capacityTitle}
          className={`tabular-nums ${
            files.length > capacity
              ? "bg-red-600 px-1 text-white"
              : files.length === capacity
                ? "bg-amber-400 px-1 text-slate-950"
                : "text-slate-400"
          }`}
        >
          ({files.length}/{capacity})
        </span>
        {extra}
      </h2>
      {zone === "working" && <RestoreAllButton files={files} />}
      {/* Only clip when scrolling is needed, so cards can fly between the two zones. */}
      <ul className={`min-h-0 flex-1 space-y-1.5 p-2 ${files.length > 4 ? "overflow-y-auto" : ""}`}>
        <AnimatePresence mode="popLayout">
          {files.map((file) => (
            <FileCard
              key={file.id}
              file={file}
              statusTick={statusTick}
              atk={atk}
              zone={zone}
            />
          ))}
        </AnimatePresence>
        {!files.length && <li className="p-2 text-xs text-slate-500">{empty}</li>}
      </ul>
    </section>
  );
}

/** Offered while the `git restore` card is active and there is more than one file to clean. */
function RestoreAllButton({ files }: { files: GameFile[] }) {
  const { t } = useTranslation();
  const show = useGameStore((s) => s.targeting === "restore");
  const energy = useGameStore((s) => s.battle?.combat.energy ?? 0);
  const runCommand = useGameStore((s) => s.runCommand);
  if (!show || files.filter(isRestorable).length < 2) return null;
  return (
    <button
      type="button"
      disabled={energy < RESTORE_ALL_COST}
      title={
        energy < RESTORE_ALL_COST
          ? t("parser.notEnoughEnergy", { cost: RESTORE_ALL_COST, energy })
          : "git restore ."
      }
      onClick={() => void runCommand("git restore .")}
      className="mx-2 mt-2 shrink-0 border border-amber-400 bg-amber-500 px-2 py-1 text-xs font-bold text-slate-950 transition-colors enabled:hover:bg-amber-400 disabled:cursor-not-allowed disabled:opacity-50"
    >
      [{t("combat.restoreAll", { cost: RESTORE_ALL_COST })}]
    </button>
  );
}

/** What the player cannot tell from the card alone. */
function noteFor(file: GameFile, t: TFunction): string | undefined {
  if (file.status === "buff") return t("combat.buffInfo", { n: BUFF_MULTIPLIER });
  if (file.status === "trash") return t("combat.trashWarning");
  if (file.status !== "poisoned") return undefined;
  const warning = t("combat.poisonWarning", { n: POISON_DAMAGE });
  return file.restoresTo && file.restoresTo !== "clean"
    ? `${warning} ${t("combat.restoresTo", { kind: t(`fileTag.${file.restoresTo}`) })}`
    : warning;
}

interface FileCardProps {
  file: GameFile;
  statusTick: number;
  atk: number;
  zone: ZoneId;
}

function FileCard({ file, statusTick, atk, zone }: FileCardProps) {
  const { t } = useTranslation();
  const targeting = useGameStore((s) =>
    s.targeting && (s.targeting === "unstage") === (zone === "staging") ? s.targeting : null,
  );
  const runCommand = useGameStore((s) => s.runCommand);
  const isTarget = targeting !== null && isValidTarget(targeting, file);
  const { style, Icon } = CARD[file.status];
  const note = noteFor(file, t);
  // A staged card only reacts to being slipped in, so a cleanse is not replayed after moving.
  const flash = useGameStore((s) => {
    const fx = s.battle?.fx;
    if (!fx?.files?.ids.includes(file.id)) return undefined;
    return zone === "working" || fx.files.kind === "infected" ? fx.files.kind : undefined;
  });
  const flashKey = useGameStore((s) => (flash ? s.battle?.fx.key : undefined));
  // A cleansed file that leaves the zone stays long enough to show the sweep.
  const vanishing = flash === "cleansed" && isRestorable(file);
  return (
    <motion.li
      title={`${file.name} (${t(`fileTag.${file.status}`)})${note ? `\n${note}` : ""}`}
      layout
      layoutId={file.id}
      initial={{ opacity: 0, scale: 0.8 }}
      animate={{ opacity: 1, scale: 1 }}
      exit={
        vanishing
          ? { opacity: [1, 1, 0], scale: [1, 1.04, 0.9], transition: { duration: 0.45 } }
          : { opacity: 0, scale: 0.8, transition: { duration: 0.15 } }
      }
      transition={{ type: "spring", stiffness: 380, damping: 32 }}
      className="relative"
    >
      <motion.div
        className="relative"
        animate={{ x: flash === "infected" ? [-6, 6, -4, 4, 0] : 0 }}
        transition={{ duration: 0.35 }}
      >
        <button
          type="button"
          disabled={!isTarget}
          onClick={() => targeting && void runCommand(`git ${targetCommand(targeting)} ${file.name}`)}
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
          <Icon
            className={`size-4 shrink-0 ${file.status === "poisoned" ? "text-amber-300" : ""}`}
            aria-hidden
          />
          <span className="min-w-0 flex-1 truncate">
            {file.name}
          </span>
          <span
            className={`shrink-0 px-1.5 text-[11px] font-bold leading-4 ${
              file.boost ? "bg-amber-400 text-slate-950" : "bg-slate-950/50"
            }`}
          >
            {fileStat(file.status, atk, file.boost)}
          </span>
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
          <FileFlash id={flashKey} kind={flash} />
      </motion.div>
    </motion.li>
  );
}
