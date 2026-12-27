/**
 * Chapter 3 Git operations: the Stash Vault, `reset --soft`, `revert`, and the
 * curses enemies put on history. Pure functions, like `gitSimulator`.
 */
import {
  type Commit,
  type GameFile,
  type GitState,
  type UsefulStatus,
  MAIN,
  headCommitId,
  history,
  isDirty,
  isMerge,
  isUseful,
  localCommits,
  shortHash,
  uniqueName,
  unpushedCommits,
} from "./gitSimulator";

/** Extra attack of a weapon file for the turn it comes back from the vault. */
export const POP_BONUS = 5;

export const stashedFiles = (git: GitState) => (git.stash ?? []).flat();

/** Hide every useful file, staged or not. Trash and poison stay where they are. */
export function stashPush(git: GitState): { git: GitState; files: GameFile[] } {
  const files = [...git.workingDir, ...git.stagingArea].filter(isUseful);
  if (!files.length) return { git, files };
  return {
    files,
    git: {
      ...git,
      workingDir: git.workingDir.filter((f) => !isUseful(f)),
      stagingArea: git.stagingArea.filter((f) => !isUseful(f)),
      stash: [...(git.stash ?? []), files],
    },
  };
}

/**
 * Bring back the latest stash entry into the Working Directory, weapons sharpened.
 * Only `room` files come back; the rest stay in the vault.
 */
export function stashPop(
  git: GitState,
  room = Number.POSITIVE_INFINITY,
): { git: GitState; files: GameFile[]; left: GameFile[] } {
  const stash = git.stash ?? [];
  const entry = stash.at(-1);
  if (!entry || !room) return { git, files: [], left: entry ?? [] };
  const left = entry.slice(room);
  const files = entry.slice(0, room).map((f) => (f.status === "weapon" ? { ...f, boost: POP_BONUS } : f));
  const names = new Set(files.map((f) => f.name));
  return {
    files,
    left,
    git: {
      ...git,
      // A returning file replaces its unchanged, tracked copy.
      workingDir: [...git.workingDir.filter((f) => f.status !== "clean" || !names.has(f.name)), ...files],
      stash: left.length ? [...stash.slice(0, -1), left] : stash.slice(0, -1),
    },
  };
}

const unboosted = ({ boost, ...file }: GameFile): GameFile => (boost ? file : { ...file });

/**
 * The pop bonus has to be committed in the turn it was earned. A commit keeps it,
 * since popping, adding and committing already takes all the Energy of a turn.
 */
export function clearBoosts(git: GitState): GitState {
  return {
    ...git,
    workingDir: git.workingDir.map(unboosted),
    stagingArea: git.stagingArea.map(unboosted),
    stash: git.stash?.map((entry) => entry.map(unboosted)),
  };
}

/** Why `git reset --soft HEAD~1` cannot run. */
export type ResetProblem = { reason: "nothing" } | { reason: "shared"; branch: string };

/**
 * `git reset --soft HEAD~1`: take the checked out branch back one commit and keep
 * that commit's files staged. Undoing a merge stages nothing, since the merged
 * commits are still on their branch.
 */
export function resetSoft(
  git: GitState,
): { git: GitState; commit: Commit; problem?: undefined } | { git: GitState; commit?: undefined; problem: ResetProblem } {
  const tip = headCommitId(git);
  const commit = localCommits(git).find((c) => c.id === tip);
  const refuse = { git, problem: { reason: "nothing" } as const };
  // A side branch with no commit of its own has nothing to give back.
  if (!commit?.parentId || commit.branch !== git.HEAD) return refuse;
  const parent = commit.parentId;

  // A branch that only points here moves back too; one with work on top keeps the commit.
  const others = Object.keys(git.branches).filter((b) => b !== git.HEAD);
  const holder = others.find((b) => git.branches[b] !== tip && history(git, git.branches[b]).has(tip));
  if (holder) return { git, problem: { reason: "shared", branch: holder } };
  const branches = Object.fromEntries(
    Object.entries(git.branches).map(([name, id]) => [name, id === tip ? parent : id]),
  );
  const commits = git.commits.filter((c) => c.id !== tip);

  if (isMerge(commit)) {
    const stillMain = history({ ...git, commits, branches }, parent);
    const unburst = commits.map((c) => (c.burst && !stillMain.has(c.id) ? { ...c, burst: false } : c));
    return { commit, git: { ...git, commits: unburst, branches } };
  }

  const names = new Set(commit.files.map((f) => f.name));
  // A newer file may have taken one of these names since the commit: that one gets renamed.
  const taken = new Set([...names, ...[...git.workingDir.filter(isDirty), ...git.stagingArea].map((f) => f.name)]);
  const renamed = (file: GameFile): GameFile => {
    if (!names.has(file.name)) return file;
    const name = uniqueName(file.name, taken);
    taken.add(name);
    return { ...file, name };
  };
  return {
    commit,
    git: {
      ...git,
      commits,
      branches,
      // The tracked, unchanged copies are the changes coming back: drop them.
      workingDir: git.workingDir.filter((f) => f.status !== "clean" || !names.has(f.name)).map(renamed),
      stagingArea: [...git.stagingArea.map(renamed), ...commit.files],
    },
  };
}

/** Every useful file in the Working Directory turns poisonous. `git restore` gives it back. */
export function corruptWorkingDir(git: GitState): { git: GitState; files: GameFile[] } {
  const files: GameFile[] = [];
  const workingDir = git.workingDir.map((f): GameFile => {
    if (!isUseful(f)) return f;
    const bad: GameFile = {
      id: f.id,
      name: f.name,
      status: "poisoned",
      restoresTo: f.status as UsefulStatus,
    };
    files.push(bad);
    return bad;
  });
  return { files, git: { ...git, workingDir } };
}

/**
 * Poison the latest unpushed commit, on whichever branch. With nothing to poison, the
 * curse waits and lands on the next commit, so holding no commit does not dodge it.
 */
export function curseCommit(git: GitState): { git: GitState; commit?: Commit } {
  // A merge commit never strikes, so cursing one would do nothing.
  const target = localCommits(git).filter((c) => !isMerge(c)).at(-1);
  if (!target || target.isPoisoned) return { git: { ...git, hexed: true } };
  const cursed: Commit = { ...target, isPoisoned: true, curse: "local" };
  return {
    commit: cursed,
    git: { ...git, commits: git.commits.map((c) => (c.id === target.id ? cursed : c)) },
  };
}

/** Cursed commits on origin/main that still bite, oldest first. */
export const activeCurses = (git: GitState) =>
  git.commits.filter((c) => c.curse === "remote" && !c.reverted);

/** Put a commit on origin/main, underneath any local commits still waiting. */
function appendToRemote(git: GitState, commit: Commit): GitState {
  // The local commit on main sitting directly on origin/main, which moves on top of the new one.
  const first = unpushedCommits(git).find((c) => c.branch === MAIN && c.parentId === git.remoteHead);
  const commits = git.commits.map((c) => (c.id === first?.id ? { ...c, parentId: commit.id } : c));
  // The graph draws `commits` in order, so the new one goes before the local ones.
  commits.splice(first ? commits.findIndex((c) => c.id === first.id) : commits.length, 0, commit);
  return {
    ...git,
    commits,
    branches: first ? git.branches : { ...git.branches, [MAIN]: commit.id },
    remoteHead: commit.id,
  };
}

/** An enemy forces a cursed commit onto origin/main. */
export function curseRemote(git: GitState, message: string): { git: GitState; commit: Commit } {
  const seq = git.seq + 1;
  const commit: Commit = {
    id: shortHash(`${seq}:${git.remoteHead}:${message}`),
    message,
    parentId: git.remoteHead,
    files: [],
    isPoisoned: true,
    curse: "remote",
    branch: MAIN,
  };
  return { commit, git: { ...appendToRemote(git, commit), seq } };
}

/** `git revert`: one counter-commit on origin/main lifts every curse, waiting ones included. */
export function revertCurse(git: GitState): { git: GitState; commit?: Commit } {
  const target = activeCurses(git).at(-1);
  if (!target) return { git };
  const seq = git.seq + 1;
  const message = `Revert "${target.message}"`;
  const commit: Commit = {
    id: shortHash(`${seq}:${git.remoteHead}:${message}`),
    message,
    parentId: git.remoteHead,
    files: [],
    isPoisoned: false,
    revert: true,
    branch: MAIN,
  };
  const next = appendToRemote(git, commit);
  return {
    commit,
    git: {
      ...next,
      seq,
      hexed: false,
      commits: next.commits.map((c) => (c.curse === "remote" ? { ...c, reverted: true } : c)),
    },
  };
}

/** Whether `ref` names the newest active curse: its id, or HEAD while nothing sits on top. */
export function isCurseRef(git: GitState, ref: string): boolean {
  const target = activeCurses(git).at(-1);
  if (!target) return false;
  return ref === target.id || (ref === "HEAD" && headCommitId(git) === target.id);
}
