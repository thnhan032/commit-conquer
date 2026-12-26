import { strings } from "@/data/strings";
import {
  type AttackOptions,
  type CombatState,
  MAX_ENERGY,
  RESTORE_ALL_COST,
  SHIELD_BLOCK,
  STAGING_CAP,
  WORKING_DIR_CAP,
  incomingDamage,
  isCombo,
  resolvePush,
} from "./combatEngine";
import { type GitState, dirtyFiles, isRestorable, unpushedCommits } from "./gitSimulator";

export interface Hint {
  concept: string;
  command: string;
}

/** Below this share of max HP, healing comes before attacking. */
const LOW_HP = 0.5;

/** Suggest the next sensible step from the repo, the energy left and the enemy intent. */
export function getHint(git: GitState, combat: CombatState, options: AttackOptions = {}): Hint {
  const t = strings.hints;
  const { player, energy, block } = combat;
  const find = (status: string) => git.workingDir.find((f) => f.status === status);
  const staged = (status: string) => git.stagingArea.some((f) => f.status === status);
  const add = (concept: string, name: string): Hint => ({ concept, command: `git add ${name}` });
  const push = (concept: string): Hint => ({ concept, command: "git push" });

  if (energy < 1) return { concept: t.end, command: "end" };

  const waiting = unpushedCommits(git);
  const preview = resolvePush(combat, waiting, options).combat;
  if (waiting.length && preview.status === "won") return push(t.lethal);

  const threatened = incomingDamage(combat) > block;
  const blockWaiting = preview.block > block;
  if (threatened && blockWaiting && energy === 1) return push(t.pushBlock);

  // A bad file in the Staging Area would spoil the next commit. Poison goes first.
  const stagedBad =
    git.stagingArea.find((f) => f.status === "poisoned") ?? git.stagingArea.find(isRestorable);
  if (stagedBad) {
    return {
      concept: stagedBad.status === "poisoned" ? t.unstagePoison : t.unstageTrash,
      command: `git restore --staged ${stagedBad.name}`,
    };
  }

  const weapon = find("weapon");
  const buff = find("buff");
  const shield = find("shield");
  if (git.stagingArea.length) {
    if (energy >= 2 && git.stagingArea.length < STAGING_CAP && !staged("shield")) {
      if (staged("weapon") && !staged("buff") && buff) return add(t.pairBuff, buff.name);
      if (staged("buff") && !staged("weapon") && weapon) return add(t.pairBuff, weapon.name);
    }
    return { concept: t.commit, command: `git commit -m "${t.sampleMessage}"` };
  }

  // Poison costs more every turn it stays, so it comes before everything else.
  const bad = git.workingDir.filter(isRestorable);
  const poison = find("poisoned");
  if (poison) {
    if (bad.length >= 2 && energy >= RESTORE_ALL_COST) {
      return { concept: t.restoreAll, command: "git restore ." };
    }
    const infected = poison.restoresTo && poison.restoresTo !== "clean";
    return {
      concept: infected ? t.restoreInfected : t.restorePoison,
      command: `git restore ${poison.name}`,
    };
  }

  // A full add, commit, push needs the whole turn, so blocking has to come first.
  const heavy = incomingDamage(combat) - block >= SHIELD_BLOCK;
  if (heavy && !blockWaiting && shield && energy >= MAX_ENERGY) return add(t.addShield, shield.name);

  // Clear trash once it would keep new files from being drawn.
  const total = dirtyFiles(git).length;
  if (bad.length && (total >= WORKING_DIR_CAP || (energy === 1 && total + 3 > WORKING_DIR_CAP))) {
    return { concept: t.restoreTrash, command: `git restore ${bad[0].name}` };
  }
  // Push ends the turn, so with a full turn left there is room to stack one more commit first.
  const roomForMore = energy >= MAX_ENERGY && weapon !== undefined;
  if (isCombo(waiting) && !roomForMore) return push(t.pushCombo);
  if (threatened && blockWaiting && !roomForMore) return push(t.pushBlock);

  const heal = find("heal");
  if (heal && player.hp < player.maxHp * LOW_HP) return add(t.addHeal, heal.name);
  if (weapon) return add(t.addAttack, weapon.name);
  if (waiting.length) return push(t.push);
  const other = shield ?? heal ?? buff;
  if (other) return add(t.addAny, other.name);
  return { concept: t.endIdle, command: "end" };
}
