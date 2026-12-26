import { strings } from "@/data/strings";
import { type GitState, dirtyFiles, isRestorable, unpushedCommits } from "./gitSimulator";

export interface Hint {
  concept: string;
  command: string;
}

/** Suggest the next sensible step from the current repo state. */
export function getHint(git: GitState): Hint {
  const t = strings.hints;
  const dirty = dirtyFiles(git);
  if (git.stagingArea.length) {
    const dirtyStage = git.stagingArea.some(isRestorable);
    return {
      concept: dirtyStage ? t.commitDirty : t.commit,
      command: `git commit -m "${t.sampleMessage}"`,
    };
  }
  const bad = dirty.find(isRestorable);
  if (bad) {
    const concept =
      bad.restoresTo === "weapon" ? t.restoreWeapon : bad.status === "trash" ? t.restoreTrash : t.restorePoison;
    return { concept, command: `git restore ${bad.name}` };
  }
  const weapon = dirty.find((f) => f.status === "weapon");
  if (weapon) return { concept: t.add, command: `git add ${weapon.name}` };
  if (unpushedCommits(git).length) return { concept: t.push, command: "git push" };
  return { concept: t.status, command: "git status" };
}
