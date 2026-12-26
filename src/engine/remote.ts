/**
 * The remote side of the Git state machine: an origin/main that moves on its own,
 * a teammate's branch, and the three commands that deal with them.
 * Pure functions only, like `gitSimulator`.
 *
 * Simplification: there is no `git checkout` here, so the commits you have not
 * pushed yet play the part of the side branch once origin/main has moved.
 */
import {
  type Commit,
  type FileSpec,
  type GameFile,
  type GitState,
  MAIN,
  TEAMMATE_BRANCH,
  history,
  headCommitId,
  shortHash,
  unpushedCommits,
} from "./gitSimulator";

export { TEAMMATE_BRANCH };

/** Commits on origin/main that the local branch does not have, oldest first. */
export function incomingCommits(git: GitState): Commit[] {
  const local = history(git, headCommitId(git));
  const byId = new Map(git.commits.map((c) => [c.id, c]));
  const result: Commit[] = [];
  let cursor: string | null = git.remoteHead;
  while (cursor && !local.has(cursor)) {
    const commit = byId.get(cursor);
    if (!commit) break;
    result.unshift(commit);
    cursor = commit.parentId;
  }
  return result;
}

/** origin/main is ahead, so a push would be rejected as non-fast-forward. */
export const isDiverged = (git: GitState) => incomingCommits(git).length > 0;

/** Someone else pushes one commit to origin/main. */
export function pushFromRemote(git: GitState, message: string): { git: GitState; commit: Commit } {
  const seq = git.seq + 1;
  const commit: Commit = {
    id: shortHash(`remote:${seq}:${git.remoteHead}:${message}`),
    message,
    parentId: git.remoteHead,
    files: [],
    isPoisoned: false,
    branch: MAIN,
    author: "remote",
  };
  return {
    commit,
    git: { ...git, seq, commits: [...git.commits, commit], remoteHead: commit.id },
  };
}

/**
 * Replay the unpushed commits on top of origin/main. They get new ids, as a real
 * rebase would. `git pull` here behaves like `git pull --rebase`.
 */
export function replayOnRemote(git: GitState): GitState {
  const local = unpushedCommits(git);
  const dropped = new Set(local.map((c) => c.id));
  let seq = git.seq;
  let parentId = git.remoteHead;
  const replayed = local.map((commit) => {
    const id = shortHash(`replay:${++seq}:${parentId}:${commit.message}`);
    const next: Commit = { ...commit, id, parentId };
    parentId = id;
    return next;
  });
  return {
    ...git,
    seq,
    commits: [...git.commits.filter((c) => !dropped.has(c.id)), ...replayed],
    branches: { ...git.branches, main: parentId },
  };
}

/**
 * A teammate publishes a fix on their own branch. It replaces the previous one,
 * picked or not.
 */
export function spawnTeammateFix(git: GitState, message: string, specs: FileSpec[]): GitState {
  let { seq } = git;
  const files: GameFile[] = specs.map((spec) => ({ ...spec, id: `tm${++seq}` }));
  const commit: Commit = {
    id: shortHash(`teammate:${++seq}:${message}`),
    message,
    parentId: git.remoteHead,
    files,
    isPoisoned: false,
    branch: TEAMMATE_BRANCH,
    author: "teammate",
  };
  const previous = git.branches[TEAMMATE_BRANCH];
  return {
    ...git,
    seq,
    commits: [...git.commits.filter((c) => c.id !== previous), commit],
    branches: { ...git.branches, [TEAMMATE_BRANCH]: commit.id },
  };
}

/** The teammate's commit, while it has not been copied onto main yet. */
export function pickableCommit(git: GitState): Commit | undefined {
  const id = git.branches[TEAMMATE_BRANCH];
  if (!id || git.picked?.includes(id)) return undefined;
  return git.commits.find((c) => c.id === id);
}

/**
 * Copy a commit onto main. The copy is marked `applied`: its effect lands at once,
 * so pushing it later only publishes it.
 */
export function cherryPick(git: GitState, source: Commit): { git: GitState; commit: Commit } {
  const seq = git.seq + 1;
  const parentId = headCommitId(git);
  const commit: Commit = {
    ...source,
    id: shortHash(`pick:${seq}:${parentId}:${source.id}`),
    parentId,
    branch: MAIN,
    applied: true,
  };
  return {
    commit,
    git: {
      ...git,
      seq,
      commits: [...git.commits, commit],
      branches: { ...git.branches, main: commit.id },
      picked: [...(git.picked ?? []), source.id],
    },
  };
}
