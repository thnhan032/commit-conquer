import { fileStat } from "@/data/fileStats";
import { strings } from "@/data/strings";
import { CURSE_DAMAGE, MAX_SIDE_BRANCHES, RESTORE_ALL_COST, REVERT_HEAL, STAGING_CAP } from "./combatEngine";
import {
  type Commit,
  type GameFile,
  type GitState,
  commitStaged,
  createBranch,
  dirtyFiles,
  isRestorable,
  isUseful,
  localCommits,
  MAIN,
  mergeBranch,
  pushCommits,
  restoreFiles,
  sideBranches,
  stageFiles,
  switchBranch,
  unmergedCommits,
  unpushedCommits,
  unstageFiles,
} from "./gitSimulator";
import {
  TEAMMATE_BRANCH,
  cherryPick,
  incomingCommits,
  isDiverged,
  pickableCommit,
  replayOnRemote,
} from "./remote";
import {
  POP_BONUS,
  activeCurses,
  isCurseRef,
  resetSoft,
  revertCurse,
  stashPop,
  stashPush,
  stashedFiles,
} from "./timeTravel";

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
/** Git verbs that only work from the branching chapter on. `checkout` is an alias of `switch`. */
export type BranchVerb = "switch" | "merge";
/** Git verbs a chapter lists in `GitState.unlocked`. */
export type RemoteVerb = NonNullable<GitState["unlocked"]>[number];
/** Chapter 3 commands. `pop` is `git stash pop`, `reset` is `git reset --soft`. */
export type TimeVerb = "stash" | "pop" | "reset" | "revert";
/**
 * `unstage` is `git restore --staged`. `resolve` and `end` are not Git at all: one picks
 * a side of a merge conflict, the other ends the player turn.
 */
export type Verb = GitVerb | BranchVerb | TimeVerb | RemoteVerb | "unstage" | "resolve" | "end";
const END_WORDS = ["end", "next"];
export const GIT_VERBS: GitVerb[] = ["status", "add", "commit", "push", "restore"];
const BRANCH_VERBS = ["switch", "merge"];
const TIME_VERBS = ["stash", "reset", "revert"];
const RESET_TARGETS = ["HEAD~1", "HEAD^"];
const SIDES = ["ours", "theirs"] as const;
export type Side = (typeof SIDES)[number];

/** What the chapter and the hero's relics change about the commands. */
export interface CommandRules {
  chapter: number;
  /** Energy price of `git switch -c`. */
  branchCost: number;
  /** A relic makes `git stash` free. */
  freeStash?: boolean;
}

export const DEFAULT_RULES: CommandRules = { chapter: 1, branchCost: 1 };
/** First chapter with `git switch` and `git merge`. */
export const BRANCHING_CHAPTER = 2;
/** The remote chapter has its own commands and was not built around side branches. */
export const REMOTE_CHAPTER = 4;
export const canBranch = ({ chapter }: CommandRules) =>
  chapter >= BRANCHING_CHAPTER && chapter < REMOTE_CHAPTER;
/** First chapter with `git stash`, `git reset --soft` and `git revert`. */
export const TIME_TRAVEL_CHAPTER = 3;
export const canTimeTravel = ({ chapter }: CommandRules) =>
  chapter >= TIME_TRAVEL_CHAPTER && chapter < REMOTE_CHAPTER;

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
      /** The push follows a `git rebase main`. Only for `git push`. */
      rebased?: boolean;
      /** The copy made on main. Only for `git cherry-pick`. */
      picked?: Commit;
      /** Number of files cleansed. Only for `git restore`. */
      restored?: number;
      /** The new commit. Only for `git commit`. */
      commit?: Commit;
      /** The side that was kept. Only for `resolve`. */
      side?: Side;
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
  line(`  ${f.name.padEnd(16)} [${fileStat(f.status, atk, f.boost)}]`, FILE_TONE[f.status]);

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
  rules: CommandRules = DEFAULT_RULES,
): CommandResult {
  const result = parseCommand(git, input, atk, rules);
  if (!result.ok || result.cost <= energy) return result;
  return energy < 1 ? fail(t.noEnergy) : fail(t.notEnoughEnergy(result.cost, energy), t.energyHint);
}

function parseCommand(
  git: GitState,
  input: string,
  atk: number | undefined,
  rules: CommandRules,
): CommandResult {
  const tokens = tokenize(input);
  if (!tokens) return fail(t.unclosedQuote, t.unclosedQuoteHint);
  const [program, verb, ...args] = tokens;
  if (END_WORDS.includes(program)) {
    return verb
      ? fail(t.endArgs)
      : { ok: true, verb: "end", git, cost: 0, lines: [line(t.ended)] };
  }
  const branching = canBranch(rules);
  const timeTravel = canTimeTravel(rules);
  const help = t.missingVerbHint(rules.chapter, branching, timeTravel, git.unlocked);
  if (program === "resolve" && branching) return runResolve(git, [verb, ...args].filter(Boolean));
  if (program !== "git") return fail(t.notGit(program ?? ""), t.notGitHint);
  if (!verb) return fail(t.missingVerb, help);
  // Anything that moves a branch has to wait until the merge is finished.
  if (git.merging && ["commit", "push", "switch", "checkout", "merge", ...TIME_VERBS].includes(verb)) {
    return fail(t.mergeUnfinished, t.resolveHint);
  }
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
    case "switch":
    case "checkout":
      if (branching) return runSwitch(git, verb, args, rules);
      break;
    case "merge":
      if (branching) return runMerge(git, args);
      break;
    case "stash":
      if (timeTravel) return runStash(git, args, rules);
      break;
    case "reset":
      if (timeTravel) return runReset(git, args);
      break;
    case "revert":
      if (timeTravel) return runRevert(git, args);
      break;
    case "pull":
      if (git.unlocked?.includes(verb)) return runPull(git, args);
      break;
    case "rebase":
      if (git.unlocked?.includes(verb)) return runRebase(git, args);
      break;
    case "cherry-pick":
      if (git.unlocked?.includes(verb)) return runCherryPick(git, args);
      break;
  }
  return fail(t.unknownVerb(verb, rules.chapter), help);
}

/** `git stash` / `git stash pop`. */
function runStash(git: GitState, args: string[], { freeStash }: CommandRules): CommandResult {
  const action = args.join(" ");
  if (action === "pop") {
    const { git: next, files } = stashPop(git);
    if (!files.length) return fail(t.popEmpty, t.popEmptyHint);
    const lines = [line(t.popped(files.map((f) => f.name).join(", ")), "success")];
    if (files.some((f) => f.boost)) lines.push(line(t.popBonus(POP_BONUS), "weapon"));
    return { ok: true, verb: "pop", git: next, lines, cost: 1 };
  }
  if (action && action !== "push") return fail(t.stashUnknown(action), t.stashHint);
  const { git: next, files } = stashPush(git);
  if (!files.length) return fail(t.stashNothing, t.stashHint);
  const lines = [line(t.stashed(files.map((f) => f.name).join(", ")), "success")];
  if (next.workingDir.some(isRestorable) || next.stagingArea.length) {
    lines.push(line(t.stashLeftovers, "hint"));
  }
  return { ok: true, verb: "stash", git: next, lines, cost: freeStash ? 0 : 1 };
}

/** `git reset --soft HEAD~1`, the only form of reset the game has. */
function runReset(git: GitState, args: string[]): CommandResult {
  if (args.includes("--hard")) return fail(t.resetHard, t.resetHint);
  const targets = args.filter((a) => a !== "--soft");
  if (targets.length === args.length || targets.length !== 1 || !RESET_TARGETS.includes(targets[0])) {
    return fail(t.resetForm, t.resetHint);
  }
  const { git: next, commit, problem } = resetSoft(git);
  if (!commit) {
    if (problem.reason === "shared") return fail(t.resetShared(problem.branch), t.resetSharedHint);
    const elsewhere = localCommits(git).findLast((c) => c.curse && c.branch !== git.HEAD);
    return fail(
      t.resetNothing,
      elsewhere ? t.resetOtherBranchHint(elsewhere.branch) : t.resetNothingHint,
    );
  }
  if (next.stagingArea.length > STAGING_CAP) return fail(t.resetNoRoom, t.resetNoRoomHint);
  const lines = [
    line(
      commit.mergeParentId
        ? t.resetMerge(commit.id)
        : t.reset(commit.id, commit.files.map((f) => f.name).join(", ")),
      "success",
    ),
  ];
  if (commit.curse) lines.push(line(t.resetCurse, "success"));
  if (commit.files.some((f) => f.status === "poisoned")) lines.push(line(t.stagedPoison, "poison"));
  return { ok: true, verb: "reset", git: next, lines, cost: 1 };
}

/** `git revert HEAD`, or `git revert <id>` once local commits sit on top of the curse. */
function runRevert(git: GitState, args: string[]): CommandResult {
  const target = activeCurses(git).at(-1);
  if (args.length !== 1) return fail(t.revertForm, t.revertHint(target?.id));
  if (!target) return fail(t.revertNothing, t.revertNothingHint);
  const [ref] = args;
  if (!isCurseRef(git, ref)) {
    return fail(ref === "HEAD" ? t.revertHeadIsLocal(target.id) : t.revertUnknown(ref), t.revertHint(target.id));
  }
  const { git: next, commit } = revertCurse(git);
  return {
    ok: true,
    verb: "revert",
    git: next,
    cost: 1,
    lines: [line(t.reverted(commit!.id, target.id), "success"), line(t.revertHeals(REVERT_HEAL), "heal")],
  };
}

const BRANCH_NAME = /^[A-Za-z0-9][A-Za-z0-9._/-]{0,11}$/;

/** `git switch <branch>` moves HEAD for free; with `-c` (or `checkout -b`) it creates it first. */
function runSwitch(
  git: GitState,
  verb: "switch" | "checkout",
  args: string[],
  rules: CommandRules,
): CommandResult {
  const createFlags = verb === "switch" ? ["-c", "--create"] : ["-b"];
  const create = createFlags.includes(args[0]);
  const [name, ...rest] = create ? args.slice(1) : args;
  const command = `git ${verb}${create ? ` ${args[0]}` : ""}`;
  if (name?.startsWith("-")) return fail(t.unsupportedFlag(command, name), t.switchHint);
  if (!name || rest.length) return fail(t.switchNeedsName(command), t.switchHint);
  const exists = Object.hasOwn(git.branches, name);

  if (create) {
    if (exists) return fail(t.branchExists(name), t.branchExistsHint(name));
    if (!BRANCH_NAME.test(name) || name === "HEAD") return fail(t.branchNameBad(name), t.switchHint);
    if (sideBranches(git).length >= MAX_SIDE_BRANCHES) {
      return fail(t.branchLimit(MAX_SIDE_BRANCHES), t.branchLimitHint(sideBranches(git)));
    }
    return {
      ok: true,
      verb: "switch",
      git: createBranch(git, name),
      cost: rules.branchCost,
      lines: [line(t.created(name), "success")],
    };
  }

  if (!exists) {
    // Real Git would treat this as restoring a file.
    return git.workingDir.some((f) => f.name === name)
      ? fail(t.checkoutFile(name), t.restoreNothingHint)
      : fail(t.noBranch(name), t.noBranchHint(name));
  }
  if (name === git.HEAD) return fail(t.alreadyOn(name));
  return {
    ok: true,
    verb: "switch",
    git: switchBranch(git, name),
    cost: 0,
    lines: [line(t.switched(name), "success")],
  };
}

function runMerge(git: GitState, args: string[]): CommandResult {
  const flag = args.find((a) => a.startsWith("-"));
  if (flag) return fail(t.unsupportedFlag("git merge", flag), t.mergeHint);
  const [branch, ...rest] = args;
  if (!branch || rest.length) return fail(t.mergeNeedsName, t.mergeHint);
  if (!Object.hasOwn(git.branches, branch)) return fail(t.noBranch(branch), t.noBranchHint(branch));
  if (git.HEAD !== MAIN) return fail(t.mergeNotOnMain(git.HEAD), t.mergeNotOnMainHint);
  if (branch === MAIN) return fail(t.mergeSelf, t.mergeHint);
  const incoming = unmergedCommits(git, branch);
  if (!incoming.length) return fail(t.mergeUpToDate(branch), t.mergeUpToDateHint(branch));
  if (git.conflict) {
    return {
      ok: true,
      verb: "merge",
      git: { ...git, merging: branch },
      cost: 1,
      lines: [line(t.conflict(git.conflict), "error"), line(t.resolveHint, "hint")],
    };
  }
  return {
    ok: true,
    verb: "merge",
    git: mergeBranch(git, branch, { burst: true }).git,
    cost: 1,
    lines: [line(t.merged(branch, incoming.length), "success"), line(t.burstReady, "hint")],
  };
}

/** Finish a merge that stopped on a conflict, keeping the new branch (`ours`) or main (`theirs`). */
function runResolve(git: GitState, args: string[]): CommandResult {
  if (!git.merging) return fail(t.resolveNothing);
  const [side, ...rest] = args;
  if (rest.length || !SIDES.includes(side as Side)) return fail(t.resolveUsage, t.resolveHint);
  const ours = side === "ours";
  return {
    ok: true,
    verb: "resolve",
    side: side as Side,
    git: mergeBranch(git, git.merging, { burst: ours }).git,
    cost: 0,
    lines: [line(ours ? t.resolvedOurs(git.merging) : t.resolvedTheirs, "success")],
  };
}

function runStatus(git: GitState, atk?: number): CommandResult {
  const dirty = dirtyFiles(git);
  const ahead = unpushedCommits(git).length;
  const lines = [line(t.onBranch(git.HEAD, ahead))];
  const behind = incomingCommits(git).length;
  if (behind) lines.push(line(t.behind(behind), "error"));
  if (git.pushLocked) lines.push(line(t.pushLockedNote, "error"));
  const fix = pickableCommit(git);
  if (fix) lines.push(line(t.teammateNote(fix.id, fix.message), "success"));
  for (const branch of sideBranches(git)) {
    const waiting = unmergedCommits(git, branch).length;
    if (waiting) lines.push(line(t.awaitingMerge(branch, waiting), "hint"));
  }
  if (git.merging) lines.push(line(t.mergeUnfinished, "error"), line(t.resolveHint, "hint"));
  else if (git.conflict) lines.push(line(t.conflictAhead(git.conflict), "hint"));
  if (git.stagingArea.length) {
    lines.push(line(t.stagedHeader), ...git.stagingArea.map((f) => fileLine(f, atk)));
  }
  if (dirty.length) lines.push(line(t.unstagedHeader), ...dirty.map((f) => fileLine(f, atk)));
  if (!dirty.length && !git.stagingArea.length) lines.push(line(t.treeClean, "success"));
  const vault = stashedFiles(git);
  if (vault.length) lines.push(line(t.statusStash(vault.map((f) => f.name).join(", ")), "hint"));
  const curses = activeCurses(git);
  if (curses.length) {
    lines.push(line(t.statusCurse(curses.length * CURSE_DAMAGE, curses.at(-1)!.id), "poison"));
  }
  if (localCommits(git).some((c) => c.curse)) lines.push(line(t.statusCursedCommit, "poison"));
  if (git.hexed) lines.push(line(t.statusHexed, "poison"));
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
    line(t.committed(commit.branch, commit.id, commit.message, commit.files.length), "success"),
  ];
  if (commit.curse) lines.push(line(t.committedCursed, "poison"));
  else if (commit.isPoisoned) lines.push(line(t.committedPoison, "poison"));
  else if (commit.files.some((f) => f.status === "trash")) {
    lines.push(line(t.committedTrash, "trash"));
  }
  return { ok: true, verb: "commit", git: next, commit, lines, cost: 1 };
}

function runPush(git: GitState, args: string[]): CommandResult {
  const flag = args.find((a) => a.startsWith("-"));
  if (flag) return fail(t.unsupportedFlag("git push", flag), t.pushHint);
  const explicit = args.join(" ") === "origin main";
  if (args.length && !explicit) return fail(t.pushTarget(args.join(" ")), t.pushHint);
  // A bare `git push` would push the branch checked out, and the game only has origin/main.
  if (git.HEAD !== MAIN && !explicit) return fail(t.pushOffMain(git.HEAD), t.pushOffMainHint);
  if (git.pushLocked) return fail(t.pushLocked, t.pushLockedHint);
  if (isDiverged(git)) return fail(t.pushRejected, t.pushRejectedHint);
  const { git: next, pushed } = pushCommits(git);
  if (!pushed.length) {
    const unmerged = sideBranches(git).find((b) => unmergedCommits(git, b).length);
    return fail(
      t.pushNothing,
      unmerged
        ? t.pushNothingMergeHint(unmerged)
        : git.stagingArea.length
          ? t.pushNothingStagedHint
          : t.pushNothingHint,
    );
  }
  return {
    ok: true,
    verb: "push",
    git: git.rebased ? { ...next, rebased: false } : next,
    pushed,
    rebased: git.rebased,
    cost: 1,
    lines: [line(t.pushed(pushed.length), "success")],
  };
}

function runPull(git: GitState, args: string[]): CommandResult {
  const rest = args.filter((a) => a !== "--rebase").join(" ");
  if (rest && rest !== "origin main") return fail(t.pullArgs, t.pullHint);
  const incoming = incomingCommits(git).length;
  if (!incoming) return fail(t.pullUpToDate, t.pullUpToDateHint);
  return {
    ok: true,
    verb: "pull",
    git: replayOnRemote(git),
    cost: 1,
    lines: [line(t.pulled(incoming), "success")],
  };
}

function runRebase(git: GitState, args: string[]): CommandResult {
  if (args.length !== 1 || (args[0] !== "main" && args[0] !== "origin/main")) {
    return fail(t.rebaseArgs, t.rebaseHint);
  }
  if (!isDiverged(git)) return fail(t.rebaseUpToDate, t.rebaseUpToDateHint);
  const count = unpushedCommits(git).length;
  if (!count) return fail(t.rebaseNothing, t.rebaseNothingHint);
  return {
    ok: true,
    verb: "rebase",
    git: { ...replayOnRemote(git), rebased: true },
    cost: 1,
    lines: [line(t.rebased(count), "success")],
  };
}

function runCherryPick(git: GitState, args: string[]): CommandResult {
  const [target, ...rest] = args;
  if (!target || rest.length) return fail(t.pickArgs, t.pickHint);
  const source = pickableCommit(git);
  if (!source) {
    return git.branches[TEAMMATE_BRANCH]
      ? fail(t.pickDone, t.pickDoneHint)
      : fail(t.pickNoBranch, t.pickNoBranchHint);
  }
  const matches = target === TEAMMATE_BRANCH || (target.length >= 4 && source.id.startsWith(target));
  if (!matches) return fail(t.pickUnknown(target), t.pickFound(source.id));
  const { git: next, commit } = cherryPick(git, source);
  return {
    ok: true,
    verb: "cherry-pick",
    git: next,
    picked: commit,
    cost: 1,
    lines: [line(t.picked(source.id, commit.id, commit.message), "success")],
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
  rules: CommandRules = DEFAULT_RULES,
): { input: string; candidates: string[] } {
  const branching = canBranch(rules);
  const timeTravel = canTimeTravel(rules);
  const parts = input.trimStart().split(/\s+/);
  const last = parts[parts.length - 1];
  let pool: string[] = [];
  let suffix = " ";
  if (parts.length === 1) pool = git.merging ? ["git", "end", "resolve"] : ["git", "end"];
  else if (parts[0] === "resolve" && git.merging && parts.length === 2) pool = [...SIDES];
  else if (parts[0] !== "git") return { input, candidates: [] };
  else if (parts.length === 2) {
    pool = [
      ...GIT_VERBS,
      ...(branching ? BRANCH_VERBS : []),
      ...(timeTravel ? TIME_VERBS : []),
      ...(git.unlocked ?? []),
    ];
  } else if (parts[1] === "rebase" && parts.length === 3) pool = ["main"];
  else if (parts[1] === "cherry-pick" && parts.length === 3) {
    const fix = pickableCommit(git);
    pool = fix ? [fix.id] : [];
  } else if (timeTravel && parts[1] === "stash") pool = parts.length === 3 ? ["pop"] : [];
  else if (timeTravel && parts[1] === "reset") pool = last.startsWith("-") ? ["--soft"] : ["HEAD~1"];
  else if (timeTravel && parts[1] === "revert") pool = ["HEAD"];
  else if (branching && ["switch", "checkout", "merge"].includes(parts[1]) && parts.length === 3) {
    pool = Object.keys(git.branches).filter((b) => b !== git.HEAD);
  }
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
