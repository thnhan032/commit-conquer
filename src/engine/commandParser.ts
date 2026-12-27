import { fileStat } from "@/data/fileStats";
import { t } from "@/i18n";
import {
  CURSE_DAMAGE,
  MAX_SIDE_BRANCHES,
  RESTORE_ALL_COST,
  REVERT_HEAL,
  STAGING_CAP,
  WORKING_DIR_CAP,
} from "./combatEngine";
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
  roomLeft,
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
  /** Room in the Working Directory, when a relic makes it bigger than usual. */
  workingDirCap?: number;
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
  return energy < 1
    ? fail(t("parser.noEnergy"))
    : fail(t("parser.notEnoughEnergy", { cost: result.cost, energy }), t("parser.energyHint"));
}

function parseCommand(
  git: GitState,
  input: string,
  atk: number | undefined,
  rules: CommandRules,
): CommandResult {
  const tokens = tokenize(input);
  if (!tokens) return fail(t("parser.unclosedQuote"), t("parser.unclosedQuoteHint"));
  const [program, verb, ...args] = tokens;
  if (END_WORDS.includes(program)) {
    return verb
      ? fail(t("parser.endArgs"))
      : { ok: true, verb: "end", git, cost: 0, lines: [line(t("parser.ended"))] };
  }
  const branching = canBranch(rules);
  const timeTravel = canTimeTravel(rules);
  const verbs = [
    "status, add, commit, push, restore, restore --staged",
    ...(branching ? ["switch, merge"] : []),
    ...(timeTravel ? ["stash, stash pop, reset --soft, revert"] : []),
    ...(git.unlocked ?? []),
  ].join(", ");
  const help = t("parser.missingVerbHint", { chapter: rules.chapter, verbs });
  if (program === "resolve" && branching) return runResolve(git, [verb, ...args].filter(Boolean));
  if (program !== "git") return fail(t("parser.notGit", { cmd: program ?? "" }), t("parser.notGitHint"));
  if (!verb) return fail(t("parser.missingVerb"), help);
  // Anything that moves a branch has to wait until the merge is finished.
  if (git.merging && ["commit", "push", "switch", "checkout", "merge", ...TIME_VERBS].includes(verb)) {
    return fail(t("parser.mergeUnfinished"), t("parser.resolveHint"));
  }
  switch (verb) {
    case "status":
      return args.length ? fail(t("parser.statusArgs")) : runStatus(git, atk);
    case "add":
      return runAdd(git, args);
    case "commit":
      return runCommit(git, args);
    case "push":
      return runPush(git, args);
    case "restore":
      return runRestore(git, args, rules);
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
  return fail(t("parser.unknownVerb", { verb, chapter: rules.chapter }), help);
}

/** `git stash` / `git stash pop`. */
function runStash(
  git: GitState,
  args: string[],
  { freeStash, workingDirCap = WORKING_DIR_CAP }: CommandRules,
): CommandResult {
  const action = args.join(" ");
  if (action === "pop") {
    const { git: next, files, left } = stashPop(git, roomLeft(git, workingDirCap));
    if (!files.length) {
      return left.length
        ? fail(t("parser.popNoRoom"), t("parser.popNoRoomHint"))
        : fail(t("parser.popEmpty"), t("parser.popEmptyHint"));
    }
    const lines = [line(t("parser.popped", { file: files.map((f) => f.name).join(", ") }), "success")];
    if (left.length) lines.push(line(t("parser.popLeft", { file: left.map((f) => f.name).join(", ") }), "hint"));
    if (files.some((f) => f.boost)) lines.push(line(t("parser.popBonus", { n: POP_BONUS }), "weapon"));
    return { ok: true, verb: "pop", git: next, lines, cost: 1 };
  }
  if (action && action !== "push") return fail(t("parser.stashUnknown", { action }), t("parser.stashHint"));
  const { git: next, files } = stashPush(git);
  if (!files.length) return fail(t("parser.stashNothing"), t("parser.stashHint"));
  const lines = [line(t("parser.stashed", { file: files.map((f) => f.name).join(", ") }), "success")];
  if (next.workingDir.some(isRestorable) || next.stagingArea.length) {
    lines.push(line(t("parser.stashLeftovers"), "hint"));
  }
  return { ok: true, verb: "stash", git: next, lines, cost: freeStash ? 0 : 1 };
}

/** `git reset --soft HEAD~1`, the only form of reset the game has. */
function runReset(git: GitState, args: string[]): CommandResult {
  if (args.includes("--hard")) return fail(t("parser.resetHard"), t("parser.resetHint"));
  const targets = args.filter((a) => a !== "--soft");
  if (targets.length === args.length || targets.length !== 1 || !RESET_TARGETS.includes(targets[0])) {
    return fail(t("parser.resetForm"), t("parser.resetHint"));
  }
  const { git: next, commit, problem } = resetSoft(git);
  if (!commit) {
    if (problem.reason === "shared")
      return fail(t("parser.resetShared", { branch: problem.branch }), t("parser.resetSharedHint"));
    const elsewhere = localCommits(git).findLast((c) => c.curse && c.branch !== git.HEAD);
    return fail(
      t("parser.resetNothing"),
      elsewhere
        ? t("parser.resetOtherBranchHint", { branch: elsewhere.branch })
        : t("parser.resetNothingHint"),
    );
  }
  if (next.stagingArea.length > STAGING_CAP)
    return fail(t("parser.resetNoRoom"), t("parser.resetNoRoomHint"));
  const lines = [
    line(
      commit.mergeParentId
        ? t("parser.resetMerge", { id: commit.id })
        : t("parser.reset", { id: commit.id, file: commit.files.map((f) => f.name).join(", ") }),
      "success",
    ),
  ];
  if (commit.curse) lines.push(line(t("parser.resetCurse"), "success"));
  if (commit.files.some((f) => f.status === "poisoned")) lines.push(line(t("parser.stagedPoison"), "poison"));
  return { ok: true, verb: "reset", git: next, lines, cost: 1 };
}

const revertHint = (id?: string) => (id ? t("parser.revertHintId", { id }) : t("parser.revertHint"));

/** `git revert HEAD`, or `git revert <id>` once local commits sit on top of the curse. */
function runRevert(git: GitState, args: string[]): CommandResult {
  const target = activeCurses(git).at(-1);
  if (args.length !== 1) return fail(t("parser.revertForm"), revertHint(target?.id));
  if (!target) return fail(t("parser.revertNothing"), t("parser.revertNothingHint"));
  const [ref] = args;
  if (!isCurseRef(git, ref)) {
    return fail(
      ref === "HEAD" ? t("parser.revertHeadIsLocal", { id: target.id }) : t("parser.revertUnknown", { ref }),
      revertHint(target.id),
    );
  }
  const { git: next, commit } = revertCurse(git);
  return {
    ok: true,
    verb: "revert",
    git: next,
    cost: 1,
    lines: [
      line(t("parser.reverted", { id: commit!.id, target: target.id }), "success"),
      line(t("parser.revertHeals", { n: REVERT_HEAL }), "heal"),
    ],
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
  if (name?.startsWith("-"))
    return fail(t("parser.unsupportedFlag", { cmd: command, flag: name }), t("parser.switchHint"));
  if (!name || rest.length)
    return fail(t("parser.switchNeedsName", { cmd: command }), t("parser.switchHint"));
  const exists = Object.hasOwn(git.branches, name);

  if (create) {
    if (exists)
      return fail(t("parser.branchExists", { branch: name }), t("parser.branchExistsHint", { branch: name }));
    if (!BRANCH_NAME.test(name) || name === "HEAD")
      return fail(t("parser.branchNameBad", { branch: name }), t("parser.switchHint"));
    if (sideBranches(git).length >= MAX_SIDE_BRANCHES) {
      const branches = sideBranches(git).join(` ${t("common.or")} `);
      return fail(
        t("parser.branchLimit", { count: MAX_SIDE_BRANCHES }),
        t("parser.branchLimitHint", { branches }),
      );
    }
    return {
      ok: true,
      verb: "switch",
      git: createBranch(git, name),
      cost: rules.branchCost,
      lines: [line(t("parser.created", { branch: name }), "success")],
    };
  }

  if (!exists) {
    // Real Git would treat this as restoring a file.
    return git.workingDir.some((f) => f.name === name)
      ? fail(t("parser.checkoutFile", { file: name }), t("parser.restoreNothingHint"))
      : fail(t("parser.noBranch", { branch: name }), t("parser.noBranchHint", { branch: name }));
  }
  if (name === git.HEAD) return fail(t("parser.alreadyOn", { branch: name }));
  return {
    ok: true,
    verb: "switch",
    git: switchBranch(git, name),
    cost: 0,
    lines: [line(t("parser.switched", { branch: name }), "success")],
  };
}

function runMerge(git: GitState, args: string[]): CommandResult {
  const flag = args.find((a) => a.startsWith("-"));
  if (flag) return fail(t("parser.unsupportedFlag", { cmd: "git merge", flag }), t("parser.mergeHint"));
  const [branch, ...rest] = args;
  if (!branch || rest.length) return fail(t("parser.mergeNeedsName"), t("parser.mergeHint"));
  if (!Object.hasOwn(git.branches, branch))
    return fail(t("parser.noBranch", { branch }), t("parser.noBranchHint", { branch }));
  if (git.HEAD !== MAIN)
    return fail(t("parser.mergeNotOnMain", { branch: git.HEAD }), t("parser.mergeNotOnMainHint"));
  if (branch === MAIN) return fail(t("parser.mergeSelf"), t("parser.mergeHint"));
  const incoming = unmergedCommits(git, branch);
  if (!incoming.length)
    return fail(t("parser.mergeUpToDate", { branch }), t("parser.mergeUpToDateHint", { branch }));
  if (git.conflict) {
    return {
      ok: true,
      verb: "merge",
      git: { ...git, merging: branch },
      cost: 1,
      lines: [
        line(t("parser.conflict", { file: git.conflict }), "error"),
        line(t("parser.resolveHint"), "hint"),
      ],
    };
  }
  return {
    ok: true,
    verb: "merge",
    git: mergeBranch(git, branch, { burst: true }).git,
    cost: 1,
    lines: [
      line(t("parser.merged", { branch, count: incoming.length }), "success"),
      line(t("parser.burstReady"), "hint"),
    ],
  };
}

/** Finish a merge that stopped on a conflict, keeping the new branch (`ours`) or main (`theirs`). */
function runResolve(git: GitState, args: string[]): CommandResult {
  if (!git.merging) return fail(t("parser.resolveNothing"));
  const [side, ...rest] = args;
  if (rest.length || !SIDES.includes(side as Side))
    return fail(t("parser.resolveUsage"), t("parser.resolveHint"));
  const ours = side === "ours";
  return {
    ok: true,
    verb: "resolve",
    side: side as Side,
    git: mergeBranch(git, git.merging, { burst: ours }).git,
    cost: 0,
    lines: [
      line(ours ? t("parser.resolvedOurs", { branch: git.merging }) : t("parser.resolvedTheirs"), "success"),
    ],
  };
}

function runStatus(git: GitState, atk?: number): CommandResult {
  const dirty = dirtyFiles(git);
  const ahead = unpushedCommits(git).length;
  const branch = git.HEAD;
  const lines = [
    line(
      ahead ? t("parser.onBranchAhead", { branch, count: ahead }) : t("parser.onBranchSynced", { branch }),
    ),
  ];
  const behind = incomingCommits(git).length;
  if (behind) lines.push(line(t("parser.behind", { count: behind }), "error"));
  if (git.pushLocked) lines.push(line(t("parser.pushLockedNote"), "error"));
  const fix = pickableCommit(git);
  if (fix) lines.push(line(t("parser.teammateNote", { id: fix.id, message: fix.message }), "success"));
  for (const branch of sideBranches(git)) {
    const waiting = unmergedCommits(git, branch).length;
    if (waiting) lines.push(line(t("parser.awaitingMerge", { branch, count: waiting }), "hint"));
  }
  if (git.merging)
    lines.push(line(t("parser.mergeUnfinished"), "error"), line(t("parser.resolveHint"), "hint"));
  else if (git.conflict) lines.push(line(t("parser.conflictAhead", { file: git.conflict }), "hint"));
  if (git.stagingArea.length) {
    lines.push(line(t("parser.stagedHeader")), ...git.stagingArea.map((f) => fileLine(f, atk)));
  }
  if (dirty.length) lines.push(line(t("parser.unstagedHeader")), ...dirty.map((f) => fileLine(f, atk)));
  if (!dirty.length && !git.stagingArea.length) lines.push(line(t("parser.treeClean"), "success"));
  const vault = stashedFiles(git);
  if (vault.length)
    lines.push(line(t("parser.statusStash", { file: vault.map((f) => f.name).join(", ") }), "hint"));
  const curses = activeCurses(git);
  if (curses.length) {
    lines.push(
      line(t("parser.statusCurse", { n: curses.length * CURSE_DAMAGE, id: curses.at(-1)!.id }), "poison"),
    );
  }
  if (localCommits(git).some((c) => c.curse)) lines.push(line(t("parser.statusCursedCommit"), "poison"));
  if (git.hexed) lines.push(line(t("parser.statusHexed"), "poison"));
  const bad = dirty.filter(isRestorable);
  if (bad.length) lines.push(line(t("parser.statusWarning", { count: bad.length }), "hint"));
  else if (dirty.length || git.stagingArea.length) {
    lines.push(
      line(t("parser.statusSummary", { unstaged: dirty.length, staged: git.stagingArea.length }), "success"),
    );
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
        ? fail(t("parser.alreadyStaged", { file: name }), t("parser.alreadyStagedHint"))
        : fail(t("parser.restoreStaged", { file: name }), t("parser.restoreStagedHint"));
    }
    if (file) return fail(t("parser.noChange", { file: name }));
    const near = dirtyFiles(git).find(
      (f) =>
        f.name.toLowerCase() === name.toLowerCase() ||
        f.name.startsWith(`${name}.`),
    );
    return fail(
      t("parser.noSuchFile", { file: name }),
      near ? t("parser.didYouMean", { file: near.name }) : t("parser.noSuchFileHint"),
    );
  }
  return null;
}

function runAdd(git: GitState, args: string[]): CommandResult {
  if (!args.length) return fail(t("parser.addNothing"), t("parser.addNothingHint"));
  const flag = args.find((a) => a.startsWith("-"));
  if (flag) return fail(t("parser.unsupportedFlag", { cmd: "git add", flag }), t("parser.addNothingHint"));
  const all = args.includes(".");
  const wanted = all ? dirtyFiles(git).map((f) => f.name) : [...new Set(args)];
  if (!wanted.length) return fail(t("parser.addDotEmpty"), t("parser.addDotEmptyHint"));
  const bad = findBadPath(git, wanted, "add");
  if (bad) return bad;
  const room = STAGING_CAP - git.stagingArea.length;
  if (room <= 0) return fail(t("parser.stagingFull", { cap: STAGING_CAP }));
  if (!all && wanted.length > room) return fail(t("parser.stagingRoom", { room, cap: STAGING_CAP }));
  // `git add .` takes what fits and leaves the rest.
  const names = wanted.slice(0, room);

  const staged = git.workingDir.filter((f) => names.includes(f.name));
  const lines = [line(t("parser.staged", { file: names.join(", ") }), "success")];
  if (names.length < wanted.length) {
    lines.push(
      line(t("parser.stagedPartly", { n: names.length, total: wanted.length, cap: STAGING_CAP }), "hint"),
    );
  }
  if (staged.some((f) => f.status === "poisoned")) lines.push(line(t("parser.stagedPoison"), "poison"));
  if (staged.some((f) => f.status === "trash")) lines.push(line(t("parser.stagedTrash"), "trash"));
  return { ok: true, verb: "add", git: stageFiles(git, names), lines, cost: names.length };
}

function runCommit(git: GitState, args: string[]): CommandResult {
  const [flag, message, ...rest] = args;
  if (!flag) return fail(t("parser.commitNoMessage"), t("parser.commitHint"));
  if (flag !== "-m" && flag !== "--message") {
    return flag.startsWith("-")
      ? fail(t("parser.unsupportedFlag", { cmd: "git commit", flag }), t("parser.commitHint"))
      : fail(t("parser.commitNoMessage"), t("parser.commitHint"));
  }
  if (!message?.trim()) return fail(t("parser.commitEmptyMessage"), t("parser.commitHint"));
  if (rest.length)
    return fail(
      t("parser.commitUnquoted"),
      t("parser.commitUnquotedHint", { message: [message, ...rest].join(" ") }),
    );
  if (!git.stagingArea.length) {
    return fail(
      t("parser.commitNothingStaged"),
      dirtyFiles(git).length ? t("parser.commitNothingStagedHint") : t("parser.commitTreeCleanHint"),
    );
  }
  const { git: next, commit } = commitStaged(git, message.trim());
  const lines = [
    line(
      t("parser.committed", {
        branch: commit.branch,
        id: commit.id,
        message: commit.message,
        count: commit.files.length,
      }),
      "success",
    ),
  ];
  if (commit.curse) lines.push(line(t("parser.committedCursed"), "poison"));
  else if (commit.isPoisoned) lines.push(line(t("parser.committedPoison"), "poison"));
  else if (commit.files.some((f) => f.status === "trash")) {
    lines.push(line(t("parser.committedTrash"), "trash"));
  }
  return { ok: true, verb: "commit", git: next, commit, lines, cost: 1 };
}

function runPush(git: GitState, args: string[]): CommandResult {
  const flag = args.find((a) => a.startsWith("-"));
  if (flag) return fail(t("parser.unsupportedFlag", { cmd: "git push", flag }), t("parser.pushHint"));
  const explicit = args.join(" ") === "origin main";
  if (args.length && !explicit)
    return fail(t("parser.pushTarget", { target: args.join(" ") }), t("parser.pushHint"));
  // A bare `git push` would push the branch checked out, and the game only has origin/main.
  if (git.HEAD !== MAIN && !explicit)
    return fail(t("parser.pushOffMain", { branch: git.HEAD }), t("parser.pushOffMainHint"));
  if (git.pushLocked) return fail(t("parser.pushLocked"), t("parser.pushLockedHint"));
  if (isDiverged(git)) return fail(t("parser.pushRejected"), t("parser.pushRejectedHint"));
  const { git: next, pushed } = pushCommits(git);
  if (!pushed.length) {
    const unmerged = sideBranches(git).find((b) => unmergedCommits(git, b).length);
    return fail(
      t("parser.pushNothing"),
      unmerged
        ? t("parser.pushNothingMergeHint", { branch: unmerged })
        : git.stagingArea.length
          ? t("parser.pushNothingStagedHint")
          : t("parser.pushNothingHint"),
    );
  }
  return {
    ok: true,
    verb: "push",
    git: git.rebased ? { ...next, rebased: false } : next,
    pushed,
    rebased: git.rebased,
    cost: 1,
    lines: [line(t("parser.pushed", { count: pushed.length }), "success")],
  };
}

function runPull(git: GitState, args: string[]): CommandResult {
  const rest = args.filter((a) => a !== "--rebase").join(" ");
  if (rest && rest !== "origin main") return fail(t("parser.pullArgs"), t("parser.pullHint"));
  const incoming = incomingCommits(git).length;
  if (!incoming) return fail(t("parser.pullUpToDate"), t("parser.pullUpToDateHint"));
  return {
    ok: true,
    verb: "pull",
    git: replayOnRemote(git),
    cost: 1,
    lines: [line(t("parser.pulled", { count: incoming }), "success")],
  };
}

function runRebase(git: GitState, args: string[]): CommandResult {
  if (args.length !== 1 || (args[0] !== "main" && args[0] !== "origin/main")) {
    return fail(t("parser.rebaseArgs"), t("parser.rebaseHint"));
  }
  if (!isDiverged(git)) return fail(t("parser.rebaseUpToDate"), t("parser.rebaseUpToDateHint"));
  const count = unpushedCommits(git).length;
  if (!count) return fail(t("parser.rebaseNothing"), t("parser.rebaseNothingHint"));
  return {
    ok: true,
    verb: "rebase",
    git: { ...replayOnRemote(git), rebased: true },
    cost: 1,
    lines: [line(t("parser.rebased", { count }), "success")],
  };
}

function runCherryPick(git: GitState, args: string[]): CommandResult {
  const [target, ...rest] = args;
  if (!target || rest.length) return fail(t("parser.pickArgs"), t("parser.pickHint"));
  const source = pickableCommit(git);
  if (!source) {
    return git.branches[TEAMMATE_BRANCH]
      ? fail(t("parser.pickDone"), t("parser.pickDoneHint"))
      : fail(t("parser.pickNoBranch"), t("parser.pickNoBranchHint"));
  }
  const matches = target === TEAMMATE_BRANCH || (target.length >= 4 && source.id.startsWith(target));
  if (!matches) return fail(t("parser.pickUnknown", { ref: target }), t("parser.pickFound", { id: source.id }));
  const { git: next, commit } = cherryPick(git, source);
  return {
    ok: true,
    verb: "cherry-pick",
    git: next,
    picked: commit,
    cost: 1,
    lines: [line(t("parser.picked", { from: source.id, id: commit.id, message: commit.message }), "success")],
  };
}

const STAGED_FLAGS = ["--staged", "-S"];

/** `git restore --staged`: back to the Working Directory, contents untouched. */
function runUnstage(git: GitState, args: string[], cap: number): CommandResult {
  if (!args.length) return fail(t("parser.unstageNothing"), t("parser.unstageHint"));
  const flag = args.find((a) => a.startsWith("-"));
  if (flag)
    return fail(t("parser.unsupportedFlag", { cmd: "git restore --staged", flag }), t("parser.unstageHint"));

  const all = args.includes(".");
  const names = all ? git.stagingArea.map((f) => f.name) : [...new Set(args)];
  if (!names.length) return fail(t("parser.unstageEmpty"));
  const missing = names.find((name) => !git.stagingArea.some((f) => f.name === name));
  if (missing) return fail(t("parser.notStaged", { file: missing }), t("parser.unstageHint"));
  if (names.length > roomLeft(git, cap))
    return fail(t("parser.unstageNoRoom"), t("parser.unstageNoRoomHint"));
  return {
    ok: true,
    verb: "unstage",
    git: unstageFiles(git, names),
    lines: [line(t("parser.unstaged", { file: names.join(", ") }), "success")],
    cost: all ? RESTORE_ALL_COST : names.length,
  };
}

function runRestore(
  git: GitState,
  args: string[],
  { workingDirCap = WORKING_DIR_CAP }: CommandRules,
): CommandResult {
  if (args.some((a) => STAGED_FLAGS.includes(a))) {
    return runUnstage(git, args.filter((a) => !STAGED_FLAGS.includes(a)), workingDirCap);
  }
  if (!args.length) return fail(t("parser.restoreNothing"), t("parser.restoreNothingHint"));
  const flag = args.find((a) => a.startsWith("-"));
  if (flag)
    return fail(t("parser.unsupportedFlag", { cmd: "git restore", flag }), t("parser.restoreNothingHint"));

  const all = args.includes(".");
  const names = all
    ? dirtyFiles(git).filter(isRestorable).map((f) => f.name)
    : [...new Set(args)];
  if (!names.length) return fail(t("parser.restoreDotEmpty"));
  const bad = findBadPath(git, names, "restore");
  if (bad) return bad;
  const good = git.workingDir.find((f) => isUseful(f) && names.includes(f.name));
  if (good) return fail(t("parser.restoreGood", { file: good.name }), t("parser.restoreGoodHint"));

  const recovered = git.workingDir.filter(
    (f) => names.includes(f.name) && f.restoresTo && f.restoresTo !== "clean",
  );
  const lines = [line(t("parser.restored", { file: names.join(", ") }), "success")];
  if (recovered.length) {
    lines.push(line(t("parser.recovered", { file: recovered.map((f) => f.name).join(", ") }), "success"));
  }
  if (all && git.workingDir.some(isUseful)) {
    lines.push(line(t("parser.restoreDotNote"), "hint"));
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
