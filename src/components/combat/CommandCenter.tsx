import {
  CloudUpload,
  GitCommitHorizontal,
  type LucideIcon,
  Plus,
  Search,
  Undo2,
  ListMinus,
  Zap,
} from "lucide-react";
import { Fragment, type KeyboardEvent, useEffect, useRef, useState } from "react";
import { strings } from "@/data/strings";
import { type GitVerb, type LineTone, completeInput } from "@/engine/commandParser";
import { type Battle, type LogLine, type TargetVerb, useGameStore } from "@/store/gameStore";

const t = strings.terminal;

type CardId = GitVerb | "unstage";

/** In the order they are dealt. */
const CARDS: Record<CardId, { Icon: LucideIcon; color: string; cost: number; command: string }> = {
  status: { Icon: Search, color: "text-sky-300", cost: 0, command: "git status" },
  add: { Icon: Plus, color: "text-emerald-300", cost: 1, command: "git add" },
  commit: { Icon: GitCommitHorizontal, color: "text-amber-300", cost: 1, command: "git commit" },
  push: { Icon: CloudUpload, color: "text-red-300", cost: 1, command: "git push" },
  restore: { Icon: Undo2, color: "text-fuchsia-300", cost: 1, command: "git restore" },
  unstage: { Icon: ListMinus, color: "text-cyan-300", cost: 1, command: "git restore --staged" },
};
const CARD_IDS = Object.keys(CARDS) as CardId[];
const needsFile = (id: CardId): id is TargetVerb =>
  id === "add" || id === "restore" || id === "unstage";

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
          <ActionCards energy={battle.combat.energy} disabled={battle.phase !== "player"} />
          <CommandTicker log={battle.log} />
        </>
      ) : (
        <Terminal battle={battle} />
      )}
    </section>
  );
}

function ActionCards({ energy, disabled }: { energy: number; disabled: boolean }) {
  const { targeting, runCommand, toggleTargeting, cancelTargeting } = useGameStore();

  useEffect(() => {
    if (!targeting) return;
    const onKeyDown = (e: globalThis.KeyboardEvent) => e.key === "Escape" && cancelTargeting();
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [targeting, cancelTargeting]);

  const play = (verb: CardId) => {
    if (needsFile(verb)) toggleTargeting(verb);
    else if (verb === "commit") void runCommand(`git commit -m "${strings.cards.commitMessage}"`);
    else void runCommand(`git ${verb}`);
  };

  return (
    <div className="grid min-h-0 flex-1 grid-cols-[repeat(6,minmax(0,1fr))_minmax(96px,0.8fr)] gap-2 bg-zinc-900 px-4 py-3">
      {CARD_IDS.map((verb) => {
        const { Icon, color, cost, command } = CARDS[verb];
        const active = targeting === verb;
        return (
          <button
            key={verb}
            type="button"
            disabled={disabled}
            aria-pressed={needsFile(verb) ? active : undefined}
            onClick={() => play(verb)}
            className={`relative flex min-h-0 min-w-0 flex-col items-center justify-center gap-1 border-2 px-1 transition disabled:cursor-not-allowed disabled:opacity-50 ${
              cost > energy ? "opacity-50" : ""
            } ${
              active
                ? "-translate-y-1 animate-glow border-amber-400 bg-slate-700"
                : `bg-slate-800 enabled:hover:-translate-y-1 enabled:hover:bg-slate-700 ${
                    // Amber marks the card that ends the turn.
                    verb === "push"
                      ? "border-amber-600 enabled:hover:border-amber-400"
                      : "border-slate-700 enabled:hover:border-slate-400"
                  }`
            }`}
            title={verb === "push" ? strings.cards.pushTitle : undefined}
          >
            <span
              title={strings.cards.cost(cost)}
              className={`absolute left-1.5 top-1.5 flex items-center gap-0.5 rounded-full px-1.5 text-xs font-bold leading-5 ${
                cost ? "bg-amber-500 text-slate-950" : "bg-slate-700 text-slate-300"
              }`}
            >
              <Zap className="size-3 fill-current" aria-label={strings.combat.energy} />
              {cost}
            </span>
            <Icon className={`size-7 shrink-0 ${color}`} aria-hidden />
            <span className="text-center text-sm font-bold leading-4 text-slate-100">
              {/* Keeps a flag such as --staged in one piece when the name wraps. */}
              {command.split(" ").map((word, i) => (
                <Fragment key={word}>
                  {i > 0 && " "}
                  <span className="whitespace-nowrap">{word}</span>
                </Fragment>
              ))}
            </span>
            <span className={`max-w-full text-center text-xs leading-4 ${active ? "text-amber-300" : "text-slate-400"}`}>
              {active ? strings.cards.pickTarget : strings.cards[verb]}
            </span>
          </button>
        );
      })}
      <button
        type="button"
        disabled={disabled}
        title={strings.combat.endTurnTitle}
        onClick={() => void runCommand("end")}
        className={`border-2 border-emerald-400 bg-emerald-500 px-2 font-pixel text-3xl leading-7 text-slate-950 transition enabled:hover:bg-emerald-400 disabled:cursor-not-allowed disabled:opacity-50 ${
          energy < 1 && !disabled ? "animate-target" : ""
        }`}
      >
        [{strings.combat.endTurn}]
      </button>
    </div>
  );
}

/** Shows the Git command behind the last card, so players pick up the syntax. */
function CommandTicker({ log }: { log: LogLine[] }) {
  const lastInput = log.findLastIndex((l) => l.tone === "input");
  const command = log[lastInput]?.text;
  const output = log.slice(lastInput + 1);
  // These print many lines or narrate the fight: only the latest line fits.
  const shown = /^(git (status|push)|end|next)/.test(command ?? "") ? output.slice(-1) : output;
  const text = shown.map((l) => l.text).join(" ");
  return (
    <div
      role="status"
      aria-label={strings.cards.ticker}
      className="shrink-0 border-t border-slate-800 px-4 py-1.5 text-[13px] leading-5"
    >
      <p className="truncate text-slate-100">
        <span className="text-emerald-400">{t.prompt}</span> {command}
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
      const result = completeInput(battle.git, input);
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
          aria-label={t.label}
          className="h-full overflow-y-auto supports-[height:round(down,1px,1px)]:h-[round(down,100%,20px)]"
        >
          {battle.log.map((l) => (
            <p key={l.id} className={`whitespace-pre-wrap ${TONE[l.tone]}`}>
              {l.tone === "input" && <span className="text-emerald-400">{t.prompt} </span>}
              {l.text}
            </p>
          ))}
        </div>
      </div>
      <label className="flex shrink-0 items-center gap-2 border-t border-slate-800 pt-1.5">
        <span className="whitespace-nowrap text-emerald-400">{t.prompt}</span>
        <input
          ref={inputRef}
          value={input}
          onChange={(e) => {
            setHistoryOffset(0);
            setInput(e.target.value);
          }}
          onKeyDown={onKeyDown}
          readOnly={busy}
          aria-label={t.label}
          placeholder={busy ? t.waiting : t.placeholder}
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
