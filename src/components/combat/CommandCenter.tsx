import {
  Archive,
  ArchiveRestore,
  CherryIcon,
  CloudDownload,
  CloudUpload,
  GitBranch,
  GitBranchPlus,
  GitCommitHorizontal,
  GitMerge,
  type LucideIcon,
  Plus,
  Search,
  Undo2,
  History,
  ListMinus,
  RotateCcw,
  Zap,
} from "lucide-react";
import { Fragment, type KeyboardEvent, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { branchCost, hasFreeStash } from "@/engine/combatEngine";
import {
  type BranchVerb,
  type GitVerb,
  type LineTone,
  type RemoteVerb,
  type TimeVerb,
  canBranch,
  canTimeTravel,
  completeInput,
} from "@/engine/commandParser";
import { type GitState, MAIN, headCommitId, sideBranches, unmergedCommits } from "@/engine/gitSimulator";
import { TEAMMATE_BRANCH, isDiverged, pickableCommit } from "@/engine/remote";
import { activeCurses } from "@/engine/timeTravel";
import { type Battle, type LogLine, type TargetVerb, commandRules, useGameStore } from "@/store/gameStore";

type CardId = GitVerb | BranchVerb | TimeVerb | RemoteVerb | "unstage" | "switchMain";

const CARDS: Record<CardId, { Icon: LucideIcon; color: string; cost: number; command: string }> = {
  status: { Icon: Search, color: "text-sky-300", cost: 0, command: "git status" },
  switch: { Icon: GitBranchPlus, color: "text-cyan-300", cost: 1, command: "git switch -c" },
  switchMain: { Icon: GitBranch, color: "text-cyan-300", cost: 0, command: "git switch main" },
  merge: { Icon: GitMerge, color: "text-violet-300", cost: 1, command: "git merge" },
  add: { Icon: Plus, color: "text-emerald-300", cost: 1, command: "git add" },
  commit: { Icon: GitCommitHorizontal, color: "text-amber-300", cost: 1, command: "git commit" },
  push: { Icon: CloudUpload, color: "text-red-300", cost: 1, command: "git push" },
  restore: { Icon: Undo2, color: "text-fuchsia-300", cost: 1, command: "git restore" },
  unstage: { Icon: ListMinus, color: "text-cyan-300", cost: 1, command: "git restore --staged" },
  stash: { Icon: Archive, color: "text-violet-300", cost: 1, command: "git stash" },
  pop: { Icon: ArchiveRestore, color: "text-violet-300", cost: 1, command: "git stash pop" },
  reset: { Icon: History, color: "text-orange-300", cost: 1, command: "git reset --soft" },
  revert: { Icon: RotateCcw, color: "text-rose-300", cost: 1, command: "git revert" },
  pull: { Icon: CloudDownload, color: "text-sky-300", cost: 1, command: "git pull" },
  "cherry-pick": { Icon: CherryIcon, color: "text-yellow-300", cost: 1, command: "git cherry-pick" },
  rebase: { Icon: GitMerge, color: "text-violet-300", cost: 1, command: "git rebase main" },
};
/** In the order they are dealt. */
const DECK: CardId[] = ["status", "add", "commit", "push", "restore", "unstage"];
const BRANCH_DECK: CardId[] = [
  "status",
  "switch",
  "add",
  "commit",
  "switchMain",
  "merge",
  "push",
  "restore",
  "unstage",
];
/** Dealt as a second row from Chapter 3. */
const TIME_DECK: CardId[] = ["stash", "pop", "reset", "revert"];
/** Names the `git switch -c` card hands out, in order. */
const BRANCH_NAMES = ["hotfix", "feature"];

const nextBranch = (git: GitState) =>
  BRANCH_NAMES.find((name) => !Object.hasOwn(git.branches, name)) ?? BRANCH_NAMES[0];

/** What the `git merge` card merges: the branch checked out, else the first one with work waiting. */
function mergeTarget(git: GitState): string {
  if (git.HEAD !== MAIN) return git.HEAD;
  const side = sideBranches(git);
  return side.find((b) => unmergedCommits(git, b).length) ?? side[0] ?? BRANCH_NAMES[0];
}
const needsFile = (id: CardId): id is TargetVerb =>
  id === "add" || id === "restore" || id === "unstage";

/** A remote card lights up when playing it would do something. */
function isCalling(id: CardId, git: GitState) {
  if (id === "pull") return isDiverged(git);
  if (id === "cherry-pick") return pickableCommit(git) !== undefined;
  return false;
}

const TONE: Record<LineTone, string> = {
  input: "text-slate-100",
  info: "text-slate-300",
  success: "text-emerald-300",
  error: "text-red-400",
  hint: "text-amber-300",
  weapon: "text-orange-300",
  shield: "text-sky-300",
  buff: "text-yellow-300",
  heal: "text-emerald-300",
  trash: "text-zinc-400",
  poison: "text-fuchsia-300",
  combat: "text-orange-300",
};

export function CommandCenter({ battle }: { battle: Battle }) {
  const controlMode = useGameStore((s) => s.controlMode);
  return (
    <section className="flex min-h-0 flex-col bg-slate-950">
      {controlMode === "cards" ? (
        <>
          <ActionCards battle={battle} />
          <CommandTicker log={battle.log} branch={battle.git.HEAD} />
        </>
      ) : (
        <Terminal battle={battle} />
      )}
    </section>
  );
}

function ActionCards({ battle }: { battle: Battle }) {
  const { t } = useTranslation();
  const { git, combat } = battle;
  const { energy } = combat;
  const disabled = battle.phase !== "player";
  const rules = commandRules(battle);
  const branching = canBranch(rules);
  const timeTravel = canTimeTravel(rules);
  const topRow: CardId[] = [...(branching ? BRANCH_DECK : DECK), ...(git.unlocked ?? [])];
  const { targeting, runCommand, toggleTargeting, cancelTargeting } = useGameStore();

  useEffect(() => {
    if (!targeting) return;
    const onKeyDown = (e: globalThis.KeyboardEvent) => e.key === "Escape" && cancelTargeting();
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [targeting, cancelTargeting]);

  const play = (verb: CardId) => {
    if (needsFile(verb)) return toggleTargeting(verb);
    // `git revert HEAD` only names the curse while nothing local sits on top of it.
    const curse = activeCurses(git).at(-1);
    const commands: Partial<Record<CardId, string>> = {
      switch: `git switch -c ${nextBranch(git)}`,
      switchMain: `git switch ${MAIN}`,
      merge: `git merge ${mergeTarget(git)}`,
      commit: `git commit -m "${t("cards.commitMessage")}"`,
      pop: "git stash pop",
      reset: "git reset --soft HEAD~1",
      revert: `git revert ${curse && curse.id !== headCommitId(git) ? curse.id : "HEAD"}`,
      rebase: "git rebase main",
      "cherry-pick": `git cherry-pick ${pickableCommit(git)?.id ?? TEAMMATE_BRANCH}`,
    };
    void runCommand(commands[verb] ?? `git ${verb}`);
  };

  const renderCard = (verb: CardId) => {
    const { Icon, color, command } = CARDS[verb];
    const cost =
      verb === "switch"
        ? branchCost(combat.player)
        : verb === "stash" && hasFreeStash(combat.player)
          ? 0
          : CARDS[verb].cost;
    const timeCard = TIME_DECK.includes(verb);
    // Nine to a flat row leaves room for the command only; its note moves to the tooltip.
    const tight = timeTravel && !timeCard;
    /** Committing right now would recoil off the locked main. */
    const risky = verb === "commit" && combat.lockedTurns > 0 && git.HEAD === MAIN;
    /** Nothing to do: main is already checked out. */
    const idle = verb === "switchMain" && git.HEAD === MAIN;
    const label = risky
      ? t("cards.lockedMain")
      : verb === "switch"
        ? t("cards.switch", { branch: nextBranch(git) })
        : verb === "merge"
          ? t("cards.merge", { branch: mergeTarget(git) })
          : t(`cards.${verb}`);
    const active = targeting === verb;
    return (
      <button
        key={verb}
        type="button"
        disabled={disabled}
        aria-pressed={needsFile(verb) ? active : undefined}
        onClick={() => play(verb)}
        className={`relative flex min-h-0 min-w-0 items-center justify-center border-2 px-1 transition disabled:cursor-not-allowed disabled:opacity-50 ${
          !timeTravel
            ? "flex-col gap-1"
            : timeCard
              ? "gap-2"
              : "flex-col pt-4 2xl:flex-row 2xl:gap-2 2xl:pt-0"
        } ${
          cost > energy || idle ? "opacity-50" : ""
        } ${
          active || (!disabled && isCalling(verb, git))
            ? "-translate-y-1 animate-glow border-amber-400 bg-slate-700"
            : `bg-slate-800 enabled:hover:-translate-y-1 enabled:hover:bg-slate-700 ${
                // Amber marks the card that ends the turn.
                risky
                  ? "border-red-500 enabled:hover:border-red-300"
                  : verb === "push"
                    ? "border-amber-600 enabled:hover:border-amber-400"
                    : "border-slate-700 enabled:hover:border-slate-400"
              }`
        }`}
        title={verb === "push" ? t("cards.pushTitle") : tight ? label : undefined}
      >
        <span
          title={t("cards.cost", { n: cost })}
          className={`absolute flex items-center gap-0.5 rounded-full px-1.5 text-xs font-bold ${
            timeTravel ? "left-1 top-1 leading-4" : "left-1.5 top-1.5 leading-5"
          } ${cost ? "bg-amber-500 text-slate-950" : "bg-slate-700 text-slate-300"}`}
        >
          <Zap className="size-3 fill-current" aria-label={t("combat.energy")} />
          {cost}
        </span>
        <Icon
          className={`shrink-0 ${
            !timeTravel ? "size-7" : timeCard ? "ml-7 size-5" : "size-5 max-2xl:hidden 2xl:ml-7"
          } ${color}`}
          aria-hidden
        />
        <span
          className={`flex min-w-0 flex-col ${
            !timeTravel ? "items-center gap-1" : timeCard ? "items-start" : "items-center 2xl:items-start"
          }`}
        >
          <span
            className={`text-center text-sm font-bold leading-4 text-slate-100 ${tight ? "max-2xl:text-xs" : ""}`}
          >
            {/* Keeps a flag such as --staged in one piece when the name wraps. */}
            {command.split(" ").map((word, i) => (
              <Fragment key={word}>
                {i > 0 && " "}
                <span className="whitespace-nowrap">{word}</span>
              </Fragment>
            ))}
          </span>
          <span
            className={`max-w-full text-center text-xs leading-4 ${
              active ? "text-amber-300" : risky ? "text-red-300" : "text-slate-400"
            } ${tight && !active ? "hidden" : ""}`}
          >
            {active ? t("cards.pickTarget") : label}
          </span>
        </span>
      </button>
    );
  };

  return (
    <div
      className={`grid min-h-0 flex-1 gap-2 bg-zinc-900 px-4 ${
        // Two rows: the everyday cards above the four time cards, so each row has to be flatter.
        timeTravel ? "grid-rows-2 py-2" : "py-3"
      }`}
      style={{ gridTemplateColumns: `repeat(${topRow.length}, minmax(0, 1fr)) minmax(96px, 0.8fr)` }}
    >
      {topRow.map(renderCard)}
      {timeTravel && (
        <div className="grid min-h-0 grid-cols-4 gap-2" style={{ gridColumn: `1 / span ${topRow.length}` }}>
          {TIME_DECK.map(renderCard)}
        </div>
      )}
      <button
        type="button"
        disabled={disabled}
        title={t("combat.endTurnTitle")}
        onClick={() => void runCommand("end")}
        style={timeTravel ? { gridColumnStart: topRow.length + 1 } : undefined}
        className={`border-2 border-emerald-400 bg-emerald-500 px-2 font-pixel text-3xl leading-7 text-slate-950 transition enabled:hover:bg-emerald-400 disabled:cursor-not-allowed disabled:opacity-50 ${
          timeTravel ? "row-span-2 row-start-1" : ""
        } ${
          energy < 1 && !disabled ? "animate-target" : ""
        }`}
      >
        [{t("combat.endTurn")}]
      </button>
    </div>
  );
}

/** Shows the Git command behind the last card, so players pick up the syntax. */
function CommandTicker({ log, branch }: { log: LogLine[]; branch: string }) {
  const { t } = useTranslation();
  const lastInput = log.findLastIndex((l) => l.tone === "input");
  const command = log[lastInput]?.text;
  const output = log.slice(lastInput + 1);
  // These print many lines or narrate the fight: only the latest line fits. A refusal is shown whole.
  const long = /^(git (status|push)|end|next)/.test(command ?? "") && output[0]?.tone !== "error";
  const shown = long ? output.slice(-1) : output;
  const text = shown.map((l) => l.text).join(" ");
  return (
    <div
      role="status"
      aria-label={t("cards.ticker")}
      className="shrink-0 border-t border-slate-800 px-4 py-1.5 text-[13px] leading-5"
    >
      <p className="truncate text-slate-100">
        <span className="text-emerald-400">
          {t("terminal.prompt", { branch: log[lastInput]?.branch ?? branch })}
        </span>{" "}
        {command}
      </p>
      <p className="truncate" title={text}>
        {shown.map((l) => (
          <span key={l.id} className={TONE[l.tone]}>
            {l.text}{" "}
          </span>
        ))}
      </p>
    </div>
  );
}

function Terminal({ battle }: { battle: Battle }) {
  const { t } = useTranslation();
  const { input, focusTick, history, setInput, runCommand, print } = useGameStore();
  const inputRef = useRef<HTMLInputElement>(null);
  const logRef = useRef<HTMLDivElement>(null);
  /** Steps back from the newest history entry; 0 = the line being typed. */
  const [historyOffset, setHistoryOffset] = useState(0);
  const busy = battle.phase !== "player";

  useEffect(() => {
    const el = inputRef.current;
    if (!el) return;
    el.focus();
    el.setSelectionRange(el.value.length, el.value.length);
  }, [focusTick]);

  useEffect(() => {
    logRef.current?.scrollTo({ top: logRef.current.scrollHeight });
  }, [battle.log]);

  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    // Vietnamese IMEs use Enter/Tab/arrows while composing.
    if (busy || e.nativeEvent.isComposing) return;
    if (e.key === "Enter") {
      setHistoryOffset(0);
      void runCommand(input);
    } else if (e.key === "Tab" && !e.shiftKey && input.trim()) {
      e.preventDefault();
      const result = completeInput(battle.git, input, commandRules(battle));
      setInput(result.input);
      if (result.candidates.length) {
        print([{ text: result.candidates.join("   "), tone: "info" }]);
      }
    } else if (e.key === "ArrowUp" || e.key === "ArrowDown") {
      e.preventDefault();
      const next = Math.min(history.length, Math.max(0, historyOffset + (e.key === "ArrowUp" ? 1 : -1)));
      if (next === historyOffset) return;
      setHistoryOffset(next);
      setInput(next === 0 ? "" : history[history.length - next]);
    }
  };

  return (
    <div
      className="flex min-h-0 flex-1 cursor-text flex-col px-4 py-1.5 text-[13px] leading-5"
      // Keep text in the log selectable: only focus on a plain click.
      onClick={() => !window.getSelection()?.toString() && inputRef.current?.focus()}
    >
      {/* The log height snaps to whole 20px lines, so the top line is never cut in half. */}
      <div className="flex min-h-0 flex-1 flex-col justify-end">
        <div
          ref={logRef}
          role="log"
          aria-label={t("terminal.label")}
          className="h-full overflow-y-auto supports-[height:round(down,1px,1px)]:h-[round(down,100%,20px)]"
        >
          {battle.log.map((l) => (
            <p key={l.id} className={`whitespace-pre-wrap ${TONE[l.tone]}`}>
              {l.tone === "input" && (
                <span className="text-emerald-400">
                  {t("terminal.prompt", { branch: l.branch ?? MAIN })}{" "}
                </span>
              )}
              {l.text}
            </p>
          ))}
        </div>
      </div>
      <label className="flex shrink-0 items-center gap-2 border-t border-slate-800 pt-1.5">
        <span className="whitespace-nowrap text-emerald-400">
          {t("terminal.prompt", { branch: battle.git.HEAD })}
        </span>
        <input
          ref={inputRef}
          value={input}
          onChange={(e) => {
            setHistoryOffset(0);
            setInput(e.target.value);
          }}
          onKeyDown={onKeyDown}
          readOnly={busy}
          aria-label={t("terminal.label")}
          placeholder={busy ? t("terminal.waiting") : t("terminal.placeholder")}
          autoComplete="off"
          autoCapitalize="off"
          autoCorrect="off"
          spellCheck={false}
          className="min-w-0 flex-1 bg-transparent text-slate-100 caret-emerald-400 outline-none placeholder:text-slate-600"
        />
      </label>
    </div>
  );
}
