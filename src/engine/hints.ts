import { t } from "@/i18n";
import {
  type AttackOptions,
  type CombatState,
  MAX_ENERGY,
  RESTORE_ALL_COST,
  SHIELD_BLOCK,
  STAGING_CAP,
  branchCost,
  hasFreeStash,
  incomingDamage,
  isCombo,
  resolvePush,
  workingDirCap,
} from "./combatEngine";
import { isDiverged, pickableCommit } from "./remote";
import {
  type GameFile,
  type GitState,
  MAIN,
  dirtyFiles,
  headCommitId,
  isRestorable,
  isUseful,
  localCommits,
  mergeBranch,
  roomLeft,
  sideBranches,
  unmergedCommits,
  unpushedCommits,
} from "./gitSimulator";
import { activeCurses, resetSoft, stashedFiles } from "./timeTravel";

export interface Hint {
  concept: string;
  command: string;
}

/** Below this share of max HP, healing comes before attacking. */
const LOW_HP = 0.5;

/** Suggest the next sensible step from the repo, the energy left and the enemy intent. */
export function getHint(git: GitState, combat: CombatState, options: AttackOptions = {}): Hint {
  const { player, energy, block } = combat;
  const find = (status: string) => git.workingDir.find((f) => f.status === status);
  const staged = (status: string) => git.stagingArea.some((f) => f.status === status);
  const add = (concept: string, name: string): Hint => ({ concept, command: `git add ${name}` });
  const onMain = git.HEAD === MAIN;
  // A bare push from a side branch is refused, so name the target there.
  const push = (concept: string): Hint => ({
    concept,
    command: onMain ? "git push" : "git push origin main",
  });
  /** Nothing can be unstaged or popped until a file leaves the Working Directory. */
  const full = !roomLeft(git, workingDirCap(player));

  const locked = combat.lockedTurns > 0;
  const armored = !!combat.enemy.burstOnly && combat.enemyBlock > 0;
  /** Whether a commit of these files belongs on a side branch: main is locked, or armor needs a burst. */
  const wantsBranch = (files: GameFile[]) =>
    locked || (armored && files.some((file) => file.status === "weapon"));

  // Resolving is free, so it comes before the Energy check.
  if (git.merging) {
    const ours = mergeBranch(git, git.merging, { burst: true }).git;
    const wins = resolvePush(combat, unpushedCommits(ours), options).combat.status === "won";
    const guard = !armored && !wins && incomingDamage(combat) - block >= SHIELD_BLOCK;
    return guard
      ? { concept: t("hints.resolveTheirs"), command: "resolve theirs" }
      : { concept: t("hints.resolveOurs"), command: "resolve ours" };
  }

  // Only Chapter 3 enemies do any of this, so earlier chapters never reach these hints.
  const { intent } = combat.enemy;
  const corrupting = intent.actions.some((a) => a.type === "corrupt_working_dir");
  const exposed = corrupting && git.workingDir.some(isUseful);
  const stash: Hint = { concept: t("hints.stash"), command: "git stash" };
  // A free stash still works with no Energy left.
  if (energy < 1)
    return exposed && hasFreeStash(player) ? stash : { concept: t("hints.end"), command: "end" };

  const waiting = unpushedCommits(git);
  const diverged = isDiverged(git);
  const canPush = !diverged && !git.pushLocked;
  const preview = resolvePush(combat, waiting, { ...options, rebased: git.rebased }).combat;
  if (canPush && waiting.length && preview.status === "won") return push(t("hints.lethal"));

  const fix = pickableCommit(git);
  if (fix && git.unlocked?.includes("cherry-pick")) {
    return { concept: t("hints.cherryPick"), command: `git cherry-pick ${fix.id}` };
  }
  if (diverged && git.unlocked) {
    // Two or more waiting commits make the bigger combo worth more than the block.
    if (isCombo(waiting) && !git.rebased) return { concept: t("hints.rebase"), command: "git rebase main" };
    // With one commit waiting and a whole turn left, a second one sets that rebase up.
    const second =
      waiting.length === 1 &&
      !git.rebased &&
      energy >= MAX_ENERGY &&
      incomingDamage(combat) <= block &&
      (git.stagingArea.length > 0 || git.workingDir.some((f) => f.status === "weapon"));
    if (!second) return { concept: t("hints.pull"), command: "git pull" };
  }

  const cursed = activeCurses(git).at(-1);
  if (cursed) {
    const ref = headCommitId(git) === cursed.id ? "HEAD" : cursed.id;
    return { concept: t("hints.revert"), command: `git revert ${ref}` };
  }
  const hexed = localCommits(git).findLast((c) => c.curse);
  if (hexed) {
    if (hexed.branch !== git.HEAD) {
      return { concept: t("hints.resetBranch"), command: `git switch ${hexed.branch}` };
    }
    const undone = resetSoft(git);
    if (undone.commit && (undone.git.stagingArea.length <= STAGING_CAP || !full)) {
      return undone.git.stagingArea.length <= STAGING_CAP
        ? { concept: t("hints.reset"), command: "git reset --soft HEAD~1" }
        : { concept: t("hints.resetRoom"), command: `git restore --staged ${git.stagingArea[0].name}` };
    }
  }
  const stashCost = hasFreeStash(player) ? 0 : 1;
  if (exposed && energy >= stashCost) {
    // Attack first with the Energy to spare, but stash before anything that ends the turn.
    const calm = { ...intent, actions: intent.actions.filter((a) => a.type !== "corrupt_working_dir") };
    const spare: CombatState = { ...combat, energy: energy - stashCost, enemy: { ...combat.enemy, intent: calm } };
    const first = spare.energy ? getHint(git, spare, options) : undefined;
    return first && /^git (add|commit|restore) /.test(first.command) ? first : stash;
  }
  // Popping is only worth it with the Energy left to add and commit what comes back.
  const armed = [...git.workingDir, ...git.stagingArea].some((f) => f.status === "weapon");
  if (!corrupting && !armed && !full && energy >= MAX_ENERGY && stashedFiles(git).length) {
    return { concept: t("hints.pop"), command: "git stash pop" };
  }

  // Files left unstaged when a wipe lands are lost, so get them into a commit.
  if (combat.enemy.intent.actions.some((a) => a.type === "wipe_working_dir")) {
    const useful = git.workingDir.find(isUseful);
    const room = git.stagingArea.length < STAGING_CAP;
    if (useful && room && energy >= 2) return add(t("hints.beatWipe"), useful.name);
    if (git.stagingArea.length && !git.stagingArea.some(isRestorable)) {
      return { concept: t("hints.beatWipe"), command: `git commit -m "${t("hints.sampleMessage")}"` };
    }
  }

  const threatened = incomingDamage(combat) > block;
  const blockWaiting = canPush && preview.block > block;
  if (threatened && blockWaiting && energy === 1) return push(t("hints.pushBlock"));

  // A bad file in the Staging Area would spoil the next commit. Poison goes first.
  const stagedBad =
    git.stagingArea.find((f) => f.status === "poisoned") ?? git.stagingArea.find(isRestorable);
  if (stagedBad && full) {
    const junk = git.workingDir.find(isRestorable);
    if (junk) return { concept: t("hints.makeRoom"), command: `git restore ${junk.name}` };
    const useful = git.workingDir.find(isUseful);
    if (useful && git.stagingArea.length < STAGING_CAP && energy >= 2)
      return add(t("hints.makeRoom"), useful.name);
  }
  if (stagedBad && !full) {
    return {
      concept: stagedBad.status === "poisoned" ? t("hints.unstagePoison") : t("hints.unstageTrash"),
      command: `git restore --staged ${stagedBad.name}`,
    };
  }

  // Making room to unstage leaves a file staged: take the poison out before committing it.
  const rot = full && git.stagingArea.length ? find("poisoned") : undefined;
  if (rot) return { concept: t("hints.restorePoison"), command: `git restore ${rot.name}` };

  const weapon = find("weapon");
  const buff = find("buff");
  const shield = find("shield");
  const side = sideBranches(git);
  // The branch with work waiting for a merge, preferring the one checked out.
  const pending = [git.HEAD, ...side].find((b) => b !== MAIN && unmergedCommits(git, b).length);
  if (git.stagingArea.length) {
    const toBranch = wantsBranch(git.stagingArea);
    const newBranch = toBranch && onMain && !side.length;
    const commitCost = 1 + (newBranch ? branchCost(player) : 0);
    if (energy > commitCost && git.stagingArea.length < STAGING_CAP && !staged("shield")) {
      if (staged("weapon") && !staged("buff") && buff) return add(t("hints.pairBuff"), buff.name);
      if (staged("buff") && !staged("weapon") && weapon) return add(t("hints.pairBuff"), weapon.name);
      // These fights are long: fill the commit while there is still Energy to make it.
      if (git.unlocked && weapon) return add(t("hints.fillCommit"), weapon.name);
    }
    if (energy < commitCost) return { concept: t("hints.holdStaged"), command: "end" };
    if (newBranch) {
      return {
        concept: locked ? t("hints.branchLocked") : t("hints.branchArmor"),
        command: "git switch -c hotfix",
      };
    }
    if (toBranch && onMain) {
      return {
        concept: locked ? t("hints.branchLocked") : t("hints.branchArmor"),
        command: `git switch ${side[0]}`,
      };
    }
    // Nothing forces a branch, so do not leave a lone commit where it still needs a merge.
    if (!toBranch && !onMain && !pending)
      return { concept: t("hints.backToMain"), command: "git switch main" };
    return { concept: t("hints.commit"), command: `git commit -m "${t("hints.sampleMessage")}"` };
  }

  // Poison costs more every turn it stays, so it comes before everything else.
  const bad = git.workingDir.filter(isRestorable);
  const poison = find("poisoned");
  if (poison) {
    if (bad.length >= 2 && energy >= RESTORE_ALL_COST) {
      return { concept: t("hints.restoreAll"), command: "git restore ." };
    }
    const infected = poison.restoresTo && poison.restoresTo !== "clean";
    return {
      concept: infected ? t("hints.restoreInfected") : t("hints.restorePoison"),
      command: `git restore ${poison.name}`,
    };
  }

  const bursting = waiting.some((c) => c.burst);
  if (pending) {
    // Shield-only work cannot break armor, so wait for a weapon before merging.
    const breaks = unmergedCommits(git, pending).some((c) => c.files.some((x) => x.status === "weapon"));
    if (!armored || breaks || !weapon) {
      return onMain
        ? { concept: t("hints.merge"), command: `git merge ${pending}` }
        : { concept: t("hints.backToMerge"), command: "git switch main" };
    }
  }

  // A full add, commit, push needs the whole turn, so blocking has to come first.
  const heavy = incomingDamage(combat) - block >= SHIELD_BLOCK;
  if (heavy && !blockWaiting && !locked && shield && energy >= MAX_ENERGY) {
    return add(t("hints.addShield"), shield.name);
  }

  // Clear trash once it would keep new files from being drawn.
  const total = dirtyFiles(git).length;
  const cap = workingDirCap(player);
  if (bad.length && (total >= cap || (energy === 1 && total + 3 > cap))) {
    return { concept: t("hints.restoreTrash"), command: `git restore ${bad[0].name}` };
  }
  // Push ends the turn, so with a full turn left there is room to stack one more commit first.
  const roomForMore = energy >= MAX_ENERGY && weapon !== undefined;
  if (bursting && (!roomForMore || locked)) return push(t("hints.pushBurst"));
  if (canPush && isCombo(waiting) && !roomForMore) return push(t("hints.pushCombo"));
  if (threatened && blockWaiting && !roomForMore) return push(t("hints.pushBlock"));

  const heal = find("heal");
  if (heal && player.hp < player.maxHp * LOW_HP) return add(t("hints.addHeal"), heal.name);
  if (weapon) return add(t("hints.addAttack"), weapon.name);
  if (canPush && waiting.length) return push(t("hints.push"));
  const other = shield ?? heal ?? buff;
  if (other) return add(t("hints.addAny"), other.name);
  return {
    concept: git.pushLocked && waiting.length ? t("hints.pushLocked") : t("hints.endIdle"),
    command: "end",
  };
}
