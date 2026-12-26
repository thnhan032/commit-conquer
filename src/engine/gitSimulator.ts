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
}

/** A file as described by encounter config, before it enters the repo. */
export type FileSpec = Omit<GameFile, "id">;

export interface Commit {
  id: string;
  message: string;
  parentId: string | null;
  files: GameFile[];
  isPoisoned: boolean;
}

export interface GitState {
  /** Includes tracked, unchanged files (status `clean`). */
  workingDir: GameFile[];
  stagingArea: GameFile[];
  commits: Commit[];
  branches: { main: string };
  HEAD: "main";
  /** Commit id that origin/main points to. */
  remoteHead: string;
  /** Monotonic counter behind deterministic ids. */
  seq: number;
}

/** Deterministic 7-char hex id (FNV-1a), so replays always look the same. */
function shortHash(input: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16).padStart(8, "0").slice(0, 7);
}

export function createGitState(files: FileSpec[] = []): GitState {
  const root: Commit = {
    id: shortHash("root"),
    message: "init",
    parentId: null,
    files: [],
    isPoisoned: false,
  };
  const base: GitState = {
    workingDir: [],
    stagingArea: [],
    commits: [root],
    branches: { main: root.id },
    HEAD: "main",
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

/** Nothing but useful files: no trash, no poison. */
export const isCleanCommit = (commit: Commit) => commit.files.every(isUseful);

export const dirtyFiles = (git: GitState) => git.workingDir.filter(isDirty);
export const headCommitId = (git: GitState) => git.branches[git.HEAD];

/** Local commits missing from origin/main, oldest first. */
export function unpushedCommits(git: GitState): Commit[] {
  const byId = new Map(git.commits.map((c) => [c.id, c]));
  const result: Commit[] = [];
  let cursor: string | null = headCommitId(git);
  while (cursor && cursor !== git.remoteHead) {
    const commit = byId.get(cursor);
    if (!commit) break;
    result.unshift(commit);
    cursor = commit.parentId;
  }
  return result;
}

/** `bug.ts` -> `bug-2.ts` when another uncommitted change already uses the name. */
function uniqueName(name: string, taken: Set<string>): string {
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
      [...workingDir.filter(isDirty), ...git.stagingArea].map((f) => f.name),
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
    isPoisoned: git.stagingArea.some((f) => f.status === "poisoned"),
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
      workingDir: [
        ...git.workingDir.filter((f) => isDirty(f) || !committed.has(f.name)),
        ...tracked,
      ],
      stagingArea: [],
      commits: [...git.commits, commit],
      branches: { ...git.branches, main: commit.id },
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
    git: { ...git, remoteHead: headCommitId(git) },
  };
}
