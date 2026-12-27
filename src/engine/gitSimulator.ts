/**
 * Lightweight, deterministic Git state machine.
 * Pure functions only: every operation returns a new GitState.
 */

/** Files worth committing: attack, block, damage buff, heal. */
export type UsefulStatus = "weapon" | "shield" | "buff" | "heal";
export type FileStatus = "clean" | UsefulStatus | "trash" | "poisoned";

export interface GameFile {
  /** Stable identity, used by the UI to animate a card between zones. */
  id: string;
  name: string;
  status: FileStatus;
  /** What `git restore` turns this file back into. Undefined = the file disappears. */
  restoresTo?: "clean" | UsefulStatus;
  /** Extra attack until the turn ends, earned by `git stash pop`. */
  boost?: number;
}

/** A file as described by encounter config, before it enters the repo. */
export type FileSpec = Omit<GameFile, "id">;

export interface Commit {
  id: string;
  message: string;
  parentId: string | null;
  files: GameFile[];
  isPoisoned: boolean;
  /** Branch it was written on. The graph draws each branch in its own lane. */
  branch: string;
  /** Second parent, which only a merge commit has. */
  mergeParentId?: string;
  /** Brought into main by a merge, so it strikes with the Merge Burst. */
  burst?: boolean;
  /** Put there by an enemy: on a local commit, or forced onto origin/main. */
  curse?: "local" | "remote";
  /** A remote curse that `git revert` has undone. */
  reverted?: boolean;
  /** The counter-commit of `git revert`. */
  revert?: boolean;
  /** Who wrote it, when it was not the hero. */
  author?: "remote" | "teammate";
  /** Cherry-picked: its effect already landed, so pushing it does nothing more. */
  applied?: boolean;
}

export interface GitState {
  /** Includes tracked, unchanged files (status `clean`). */
  workingDir: GameFile[];
  stagingArea: GameFile[];
  commits: Commit[];
  /** Branch name to the id of its last commit. `main` always exists. */
  branches: Record<string, string>;
  /** Name of the branch checked out. */
  HEAD: string;
  /** File the enemy changed on main. The next merge stops on it. */
  conflict: string | null;
  /** Branch whose merge is waiting for the conflict to be resolved. */
  merging: string | null;
  /** Commit id that origin/main points to. */
  remoteHead: string;
  /** Monotonic counter behind deterministic ids. */
  seq: number;
  /** The Stash Vault, latest entry last. */
  stash?: GameFile[][];
  /** A curse that is waiting for the next commit. */
  hexed?: boolean;
  /** Teammate commits already cherry-picked. */
  picked?: string[];
  /** `git rebase main` ran: the next push gets the bigger combo. */
  rebased?: boolean;
  /** The enemy protected main on the remote: `git push` is refused this turn. */
  pushLocked?: boolean;
  /** Remote commands this chapter adds on top of the basic ones. */
  unlocked?: ("pull" | "cherry-pick" | "rebase")[];
}

export const MAIN = "main";
/** A teammate's branch to cherry-pick from. The hero never works on it or merges it. */
export const TEAMMATE_BRANCH = "teammate/fix";

/** Deterministic 7-char hex id (FNV-1a), so replays always look the same. */
export function shortHash(input: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16).padStart(8, "0").slice(0, 7);
}

export function createGitState(files: FileSpec[] = [], branches: string[] = []): GitState {
  const root: Commit = {
    id: shortHash("root"),
    message: "init",
    parentId: null,
    files: [],
    isPoisoned: false,
    branch: MAIN,
  };
  const base: GitState = {
    workingDir: [],
    stagingArea: [],
    commits: [root],
    branches: Object.fromEntries([MAIN, ...branches].map((name) => [name, root.id])),
    HEAD: MAIN,
    conflict: null,
    merging: null,
    remoteHead: root.id,
    seq: 0,
  };
  return injectFiles(base, files).git;
}

export const isDirty = (file: GameFile) => file.status !== "clean";
export const isUseful = (file: GameFile) =>
  file.status === "weapon" ||
  file.status === "shield" ||
  file.status === "buff" ||
  file.status === "heal";
export const isRestorable = (file: GameFile) =>
  file.status === "poisoned" || file.status === "trash";

/** Not cursed, and nothing but useful files: no trash, no poison. */
export const isCleanCommit = (commit: Commit) => !commit.isPoisoned && commit.files.every(isUseful);

export const dirtyFiles = (git: GitState) => git.workingDir.filter(isDirty);
/** How many more changes the Working Directory takes before it reaches `cap`. */
export const roomLeft = (git: GitState, cap: number) => Math.max(0, cap - dirtyFiles(git).length);
export const headCommitId = (git: GitState) => git.branches[git.HEAD];
export const isMerge = (commit: Commit) => commit.mergeParentId !== undefined;

/** Every commit id reachable from `from`, including it. */
export function history(git: GitState, from: string): Set<string> {
  const byId = new Map(git.commits.map((c) => [c.id, c]));
  const seen = new Set<string>();
  const queue = [from];
  while (queue.length) {
    const commit = byId.get(queue.pop()!);
    if (!commit || seen.has(commit.id)) continue;
    seen.add(commit.id);
    if (commit.parentId) queue.push(commit.parentId);
    if (commit.mergeParentId) queue.push(commit.mergeParentId);
  }
  return seen;
}

/** Commits reachable from `tip` but not from `base`, oldest first. */
function commitsBetween(git: GitState, base: string, tip: string): Commit[] {
  const known = history(git, base);
  const wanted = history(git, tip);
  // `commits` is in the order they were written, so parents come before children.
  return git.commits.filter((c) => wanted.has(c.id) && !known.has(c.id));
}

/** Commits on main that origin/main does not have yet, oldest first. */
export const unpushedCommits = (git: GitState): Commit[] =>
  commitsBetween(git, git.remoteHead, git.branches[MAIN]);

/** Commits origin/main does not have, on any branch, oldest first. */
export function localCommits(git: GitState): Commit[] {
  const pushed = history(git, git.remoteHead);
  return git.commits.filter((c) => !pushed.has(c.id));
}

/** Commits on `branch` that main does not have yet, oldest first. */
export const unmergedCommits = (git: GitState, branch: string): Commit[] =>
  commitsBetween(git, git.branches[MAIN], git.branches[branch]);

/** The branches the hero works on besides main. */
export const sideBranches = (git: GitState) =>
  Object.keys(git.branches).filter((b) => b !== MAIN && b !== TEAMMATE_BRANCH);

/** `git switch -c`: a new branch at the current commit, checked out. */
export function createBranch(git: GitState, name: string): GitState {
  return { ...git, branches: { ...git.branches, [name]: headCommitId(git) }, HEAD: name };
}

export const switchBranch = (git: GitState, name: string): GitState => ({ ...git, HEAD: name });

/**
 * Merge `branch` into main with a merge commit, as `git merge --no-ff` would.
 * With `burst` the commits it brings in carry the Merge Burst.
 */
export function mergeBranch(
  git: GitState,
  branch: string,
  { burst }: { burst: boolean },
): { git: GitState; commit: Commit; merged: Commit[] } {
  const seq = git.seq + 1;
  const parentId = git.branches[MAIN];
  const merged = unmergedCommits(git, branch);
  const ids = new Set(merged.map((c) => c.id));
  const commit: Commit = {
    id: shortHash(`${seq}:${parentId}:merge:${branch}`),
    message: `merge ${branch}`,
    parentId,
    mergeParentId: git.branches[branch],
    files: [],
    isPoisoned: false,
    branch: MAIN,
  };
  return {
    commit,
    merged,
    git: {
      ...git,
      seq,
      commits: [...git.commits.map((c) => (ids.has(c.id) ? { ...c, burst } : c)), commit],
      branches: { ...git.branches, [MAIN]: commit.id },
      conflict: null,
      merging: null,
    },
  };
}

/** `bug.ts` -> `bug-2.ts` when another uncommitted change already uses the name. */
export function uniqueName(name: string, taken: Set<string>): string {
  if (!taken.has(name)) return name;
  const dot = name.lastIndexOf(".");
  const stem = dot > 0 ? name.slice(0, dot) : name;
  const ext = dot > 0 ? name.slice(dot) : "";
  let n = 2;
  while (taken.has(`${stem}-${n}${ext}`)) n++;
  return `${stem}-${n}${ext}`;
}

/** Put new or modified files into the Working Directory. */
export function injectFiles(
  git: GitState,
  specs: FileSpec[],
): { git: GitState; added: GameFile[] } {
  let { workingDir, seq } = git;
  const added: GameFile[] = [];
  for (const spec of specs) {
    const taken = new Set(
      // Stashed names stay reserved, so `git stash pop` never collides.
      [...workingDir.filter(isDirty), ...git.stagingArea, ...(git.stash ?? []).flat()].map((f) => f.name),
    );
    const name = uniqueName(spec.name, taken);
    const wasTracked = workingDir.some((f) => f.name === name);
    const file: GameFile = {
      ...spec,
      id: `f${++seq}`,
      name,
      restoresTo:
        spec.restoresTo ??
        (spec.status === "poisoned" && wasTracked ? "clean" : undefined),
    };
    workingDir = [...workingDir.filter((f) => f.name !== name), file];
    added.push(file);
  }
  return { git: { ...git, workingDir, seq }, added };
}

export function stageFiles(git: GitState, names: string[]): GitState {
  const picked = new Set(names);
  const moving = git.workingDir.filter((f) => isDirty(f) && picked.has(f.name));
  return {
    ...git,
    workingDir: git.workingDir.filter((f) => !moving.includes(f)),
    stagingArea: [...git.stagingArea, ...moving],
  };
}

export function unstageFiles(git: GitState, names: string[]): GitState {
  const picked = new Set(names);
  const moving = git.stagingArea.filter((f) => picked.has(f.name));
  return {
    ...git,
    stagingArea: git.stagingArea.filter((f) => !moving.includes(f)),
    workingDir: [...git.workingDir, ...moving],
  };
}

/** Put new files straight into the Staging Area; what does not fit lands in the Working Directory. */
export function injectStaged(
  git: GitState,
  specs: FileSpec[],
  capacity: number,
): { git: GitState; added: GameFile[]; staged: GameFile[] } {
  const injected = injectFiles(git, specs);
  const staged = injected.added.slice(0, Math.max(0, capacity - git.stagingArea.length));
  return {
    added: injected.added,
    staged,
    git: {
      ...injected.git,
      workingDir: injected.git.workingDir.filter((f) => !staged.includes(f)),
      stagingArea: [...injected.git.stagingArea, ...staged],
    },
  };
}

/** Lose every useful file that is not staged. Trash, poison and tracked files stay. */
export function wipeWorkingDir(git: GitState): { git: GitState; removed: GameFile[] } {
  const removed = git.workingDir.filter(isUseful);
  return { removed, git: { ...git, workingDir: git.workingDir.filter((f) => !removed.includes(f)) } };
}

export function commitStaged(
  git: GitState,
  message: string,
): { git: GitState; commit: Commit } {
  const seq = git.seq + 1;
  const parentId = headCommitId(git);
  const commit: Commit = {
    id: shortHash(`${seq}:${parentId}:${message}`),
    message,
    parentId,
    files: git.stagingArea,
    isPoisoned: git.hexed === true || git.stagingArea.some((f) => f.status === "poisoned"),
    ...(git.hexed && { curse: "local" as const }),
    branch: git.HEAD,
  };
  // Once committed, a file is tracked and has no pending change.
  const committed = new Set(git.stagingArea.map((f) => f.name));
  const tracked = git.stagingArea.map(
    (f, i): GameFile => ({ id: `t${seq}-${i}`, name: f.name, status: "clean" }),
  );
  return {
    commit,
    git: {
      ...git,
      seq,
      hexed: false,
      workingDir: [
        ...git.workingDir.filter((f) => isDirty(f) || !committed.has(f.name)),
        ...tracked,
      ],
      stagingArea: [],
      commits: [...git.commits, commit],
      branches: { ...git.branches, [git.HEAD]: commit.id },
    },
  };
}

/** Cleanse poisoned/trash files in the Working Directory. Useful files are untouched. */
export function restoreFiles(git: GitState, names: string[]): GitState {
  const picked = new Set(names);
  return {
    ...git,
    workingDir: git.workingDir.flatMap((f) => {
      if (!isRestorable(f) || !picked.has(f.name)) return [f];
      if (!f.restoresTo) return [];
      return [{ id: f.id, name: f.name, status: f.restoresTo }];
    }),
  };
}

/**
 * Poison one useful file in the Working Directory. It keeps its name, and
 * `git restore` gives it back. The pick looks random but is deterministic,
 * so rewinding a stage replays the same fight.
 */
export function spreadPoison(git: GitState): { git: GitState; infected?: GameFile } {
  const targets = git.workingDir.filter(isUseful);
  if (!targets.length) return { git };
  const seq = git.seq + 1;
  const target = targets[parseInt(shortHash(`spread:${seq}`), 16) % targets.length];
  const infected: GameFile = {
    ...target,
    status: "poisoned",
    restoresTo: target.status as UsefulStatus,
  };
  return {
    infected,
    git: { ...git, seq, workingDir: git.workingDir.map((f) => (f === target ? infected : f)) },
  };
}

export function pushCommits(git: GitState): { git: GitState; pushed: Commit[] } {
  return {
    pushed: unpushedCommits(git),
    git: { ...git, remoteHead: git.branches[MAIN] },
  };
}
