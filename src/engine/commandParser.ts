import { fileStat } from "@/data/fileStats";
import { strings } from "@/data/strings";
import { RESTORE_ALL_COST, STAGING_CAP } from "./combatEngine";
import {
  type Commit,
  type GameFile,
  type GitState,
  commitStaged,
  dirtyFiles,
  isRestorable,
  isUseful,
  pushCommits,
  restoreFiles,
  stageFiles,
  unpushedCommits,
  unstageFiles,
} from "./gitSimulator";

export type LineTone =
  | "input"
  | "info"
  | "success"
  | "error"
  | "hint"
  | "weapon"
  | "shield"
  | "buff"
  | "heal"
  | "trash"
  | "poison"
  | "combat";

export interface OutputLine {
  text: string;
  tone: LineTone;
}

export type GitVerb = "status" | "add" | "commit" | "push" | "restore";
/** `unstage` is `git restore --staged`; `end` is not Git at all: it ends the player turn. */
export type Verb = GitVerb | "unstage" | "end";
const END_WORDS = ["end", "next"];
export const GIT_VERBS: GitVerb[] = ["status", "add", "commit", "push", "restore"];

export type CommandResult =
  | { ok: false; lines: OutputLine[] }
  | {
      ok: true;
      verb: Verb;
      git: GitState;
      lines: OutputLine[];
      /** Energy spent. `add` and `restore` pay per file; `restore .` has a flat price. */
      cost: number;
      /** Commits sent to origin/main. Only for `git push`. */
      pushed?: Commit[];
      /** Number of files cleansed. Only for `git restore`. */
      restored?: number;
    };

const t = strings.parser;

const line = (text: string, tone: LineTone = "info"): OutputLine => ({ text, tone });
const fail = (text: string, hint?: string): CommandResult => ({
  ok: false,
  lines: [line(text, "error"), ...(hint ? [line(hint, "hint")] : [])],
});

const FILE_TONE: Record<GameFile["status"], LineTone> = {
  clean: "info",
  weapon: "weapon",
  shield: "shield",
  buff: "buff",
  heal: "heal",
  trash: "trash",
  poisoned: "poison",
};
const fileLine = (f: GameFile, atk?: number) =>
  line(`  ${f.name.padEnd(16)} [${fileStat(f.status, atk)}]`, FILE_TONE[f.status]);

/** Shell-like split that keeps quoted text together. Null = unclosed quote. */
export function tokenize(input: string): string[] | null {
  const normalized = input.replace(/[\u201c\u201d]/g, '"').replace(/[\u2018\u2019]/g, "'");
  const tokens: string[] = [];
  let current = "";
  let started = false;
  let quote: string | null = null;
  for (const ch of normalized) {
    if (quote) {
      if (ch === quote) quote = null;
      else current += ch;
    } else if (ch === '"' || ch === "'") {
      quote = ch;
      started = true;
    } else if (/\s/.test(ch)) {
      if (started) tokens.push(current);
      current = "";
      started = false;
    } else {
      current += ch;
      started = true;
    }
  }
  if (quote) return null;
  if (started) tokens.push(current);
  return tokens;
}

/** Run one command. Fails, changing nothing, when it costs more than `energy`. */
export function executeCommand(
  git: GitState,
  input: string,
  energy = Number.POSITIVE_INFINITY,
  /** The hero's attack, which `git status` prints next to weapon files. */
  atk?: number,
): CommandResult {
  const result = parseCommand(git, input, atk);
  if (!result.ok || result.cost <= energy) return result;
  return energy < 1 ? fail(t.noEnergy) : fail(t.notEnoughEnergy(result.cost, energy), t.energyHint);
}

function parseCommand(git: GitState, input: string, atk?: number): CommandResult {
  const tokens = tokenize(input);
  if (!tokens) return fail(t.unclosedQuote, t.unclosedQuoteHint);
  const [program, verb, ...args] = tokens;
  if (END_WORDS.includes(program)) {
    return verb
      ? fail(t.endArgs)
      : { ok: true, verb: "end", git, cost: 0, lines: [line(t.ended)] };
  }
  if (program !== "git") return fail(t.notGit(program ?? ""), t.notGitHint);
  if (!verb) return fail(t.missingVerb, t.missingVerbHint);
  switch (verb) {
    case "status":
      return args.length ? fail(t.statusArgs) : runStatus(git, atk);
    case "add":
      return runAdd(git, args);
    case "commit":
      return runCommit(git, args);
    case "push":
      return runPush(git, args);
    case "restore":
      return runRestore(git, args);
    default:
      return fail(t.unknownVerb(verb), t.missingVerbHint);
  }
}

function runStatus(git: GitState, atk?: number): CommandResult {
  const dirty = dirtyFiles(git);
  const ahead = unpushedCommits(git).length;
  const lines = [line(t.onBranch(ahead))];
  if (git.stagingArea.length) {
    lines.push(line(t.stagedHeader), ...git.stagingArea.map((f) => fileLine(f, atk)));
  }
  if (dirty.length) lines.push(line(t.unstagedHeader), ...dirty.map((f) => fileLine(f, atk)));
  if (!dirty.length && !git.stagingArea.length) lines.push(line(t.treeClean, "success"));
  const bad = dirty.filter(isRestorable);
  if (bad.length) lines.push(line(t.statusWarning(bad.length), "hint"));
  else if (dirty.length || git.stagingArea.length) {
    lines.push(line(t.statusSummary(dirty.length, git.stagingArea.length), "success"));
  }
  return { ok: true, verb: "status", git, lines, cost: 0 };
}

/** First problem with a list of file arguments shared by `add` and `restore`. */
function findBadPath(git: GitState, names: string[], verb: "add" | "restore") {
  for (const name of names) {
    const file = git.workingDir.find((f) => f.name === name);
    if (file && file.status !== "clean") continue;
    if (git.stagingArea.some((f) => f.name === name)) {
      return verb === "add"
        ? fail(t.alreadyStaged(name), t.alreadyStagedHint)
        : fail(t.restoreStaged(name), t.restoreStagedHint);
    }
    if (file) return fail(t.noChange(name));
    const near = dirtyFiles(git).find(
      (f) =>
        f.name.toLowerCase() === name.toLowerCase() ||
        f.name.startsWith(`${name}.`),
    );
    return fail(t.noSuchFile(name), near ? t.didYouMean(near.name) : t.noSuchFileHint);
  }
  return null;
}

function runAdd(git: GitState, args: string[]): CommandResult {
  if (!args.length) return fail(t.addNothing, t.addNothingHint);
  const flag = args.find((a) => a.startsWith("-"));
  if (flag) return fail(t.unsupportedFlag("git add", flag), t.addNothingHint);
  const all = args.includes(".");
  const wanted = all ? dirtyFiles(git).map((f) => f.name) : [...new Set(args)];
  if (!wanted.length) return fail(t.addDotEmpty, t.addDotEmptyHint);
  const bad = findBadPath(git, wanted, "add");
  if (bad) return bad;
  const room = STAGING_CAP - git.stagingArea.length;
  if (room <= 0) return fail(t.stagingFull(STAGING_CAP));
  if (!all && wanted.length > room) return fail(t.stagingRoom(room, STAGING_CAP));
  // `git add .` takes what fits and leaves the rest.
  const names = wanted.slice(0, room);

  const staged = git.workingDir.filter((f) => names.includes(f.name));
  const lines = [line(t.staged(names.join(", ")), "success")];
  if (names.length < wanted.length) {
    lines.push(line(t.stagedPartly(names.length, wanted.length, STAGING_CAP), "hint"));
  }
  if (staged.some((f) => f.status === "poisoned")) lines.push(line(t.stagedPoison, "poison"));
  if (staged.some((f) => f.status === "trash")) lines.push(line(t.stagedTrash, "trash"));
  return { ok: true, verb: "add", git: stageFiles(git, names), lines, cost: names.length };
}

function runCommit(git: GitState, args: string[]): CommandResult {
  const [flag, message, ...rest] = args;
  if (!flag) return fail(t.commitNoMessage, t.commitHint);
  if (flag !== "-m" && flag !== "--message") {
    return flag.startsWith("-")
      ? fail(t.unsupportedFlag("git commit", flag), t.commitHint)
      : fail(t.commitNoMessage, t.commitHint);
  }
  if (!message?.trim()) return fail(t.commitEmptyMessage, t.commitHint);
  if (rest.length) return fail(t.commitUnquoted, t.commitUnquotedHint([message, ...rest].join(" ")));
  if (!git.stagingArea.length) {
    return fail(
      t.commitNothingStaged,
      dirtyFiles(git).length ? t.commitNothingStagedHint : t.commitTreeCleanHint,
    );
  }
  const { git: next, commit } = commitStaged(git, message.trim());
  const lines = [
    line(t.committed(commit.id, commit.message, commit.files.length), "success"),
  ];
  if (commit.isPoisoned) lines.push(line(t.committedPoison, "poison"));
  else if (commit.files.some((f) => f.status === "trash")) {
    lines.push(line(t.committedTrash, "trash"));
  }
  return { ok: true, verb: "commit", git: next, lines, cost: 1 };
}

function runPush(git: GitState, args: string[]): CommandResult {
  const flag = args.find((a) => a.startsWith("-"));
  if (flag) return fail(t.unsupportedFlag("git push", flag), t.pushHint);
  if (args.length && args.join(" ") !== "origin main") {
    return fail(t.pushTarget(args.join(" ")), t.pushHint);
  }
  const { git: next, pushed } = pushCommits(git);
  if (!pushed.length) {
    return fail(
      t.pushNothing,
      git.stagingArea.length ? t.pushNothingStagedHint : t.pushNothingHint,
    );
  }
  return {
    ok: true,
    verb: "push",
    git: next,
    pushed,
    cost: 1,
    lines: [line(t.pushed(pushed.length), "success")],
  };
}

const STAGED_FLAGS = ["--staged", "-S"];

/** `git restore --staged`: back to the Working Directory, contents untouched. */
function runUnstage(git: GitState, args: string[]): CommandResult {
  if (!args.length) return fail(t.unstageNothing, t.unstageHint);
  const flag = args.find((a) => a.startsWith("-"));
  if (flag) return fail(t.unsupportedFlag("git restore --staged", flag), t.unstageHint);

  const all = args.includes(".");
  const names = all ? git.stagingArea.map((f) => f.name) : [...new Set(args)];
  if (!names.length) return fail(t.unstageEmpty);
  const missing = names.find((name) => !git.stagingArea.some((f) => f.name === name));
  if (missing) return fail(t.notStaged(missing), t.unstageHint);
  return {
    ok: true,
    verb: "unstage",
    git: unstageFiles(git, names),
    lines: [line(t.unstaged(names.join(", ")), "success")],
    cost: all ? RESTORE_ALL_COST : names.length,
  };
}

function runRestore(git: GitState, args: string[]): CommandResult {
  if (args.some((a) => STAGED_FLAGS.includes(a))) {
    return runUnstage(git, args.filter((a) => !STAGED_FLAGS.includes(a)));
  }
  if (!args.length) return fail(t.restoreNothing, t.restoreNothingHint);
  const flag = args.find((a) => a.startsWith("-"));
  if (flag) return fail(t.unsupportedFlag("git restore", flag), t.restoreNothingHint);

  const all = args.includes(".");
  const names = all
    ? dirtyFiles(git).filter(isRestorable).map((f) => f.name)
    : [...new Set(args)];
  if (!names.length) return fail(t.restoreDotEmpty);
  const bad = findBadPath(git, names, "restore");
  if (bad) return bad;
  const good = git.workingDir.find((f) => isUseful(f) && names.includes(f.name));
  if (good) return fail(t.restoreGood(good.name), t.restoreGoodHint);

  const recovered = git.workingDir.filter(
    (f) => names.includes(f.name) && f.restoresTo && f.restoresTo !== "clean",
  );
  const lines = [line(t.restored(names.join(", ")), "success")];
  if (recovered.length) {
    lines.push(line(t.recovered(recovered.map((f) => f.name).join(", ")), "success"));
  }
  if (all && git.workingDir.some(isUseful)) {
    lines.push(line(t.restoreDotNote, "hint"));
  }
  return {
    ok: true,
    verb: "restore",
    git: restoreFiles(git, names),
    lines,
    restored: names.length,
    cost: all ? RESTORE_ALL_COST : names.length,
  };
}

/**
 * Tab completion. Returns the completed input, plus the candidates when
 * several still match (the terminal prints them, like bash does).
 */
export function completeInput(
  git: GitState,
  input: string,
): { input: string; candidates: string[] } {
  const parts = input.trimStart().split(/\s+/);
  const last = parts[parts.length - 1];
  let pool: string[] = [];
  let suffix = " ";
  if (parts.length === 1) pool = ["git", "end"];
  else if (parts[0] !== "git") return { input, candidates: [] };
  else if (parts.length === 2) pool = GIT_VERBS;
  else if (parts[1] === "add" || parts[1] === "restore") {
    const typed = parts.slice(2, -1);
    const unstaging = typed.some((p) => STAGED_FLAGS.includes(p));
    if (parts[1] === "restore" && last.startsWith("-")) pool = ["--staged"];
    else {
      const files = unstaging
        ? git.stagingArea
        : dirtyFiles(git).filter((f) => parts[1] === "add" || isRestorable(f));
      pool = files.map((f) => f.name).filter((name) => !typed.includes(name));
    }
  } else if (parts[1] === "commit" && parts.length === 3) {
    pool = ["-m"];
    suffix = ' "';
  }
  const matches = pool.filter((c) => c.startsWith(last));
  if (!matches.length) return { input, candidates: [] };
  const head = input.slice(0, input.length - last.length);
  if (matches.length === 1) return { input: head + matches[0] + suffix, candidates: [] };
  let prefix = matches[0];
  while (!matches.every((m) => m.startsWith(prefix))) prefix = prefix.slice(0, -1);
  return { input: head + prefix, candidates: matches };
}
