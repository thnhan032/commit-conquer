import { type ChapterNode, type EnemyAction, type Relic, type RestRules, REST_MAX_HP } from "@/engine/combatEngine";
import type { FileSpec } from "@/engine/gitSimulator";

const weapon = (name: string): FileSpec => ({ name, status: "weapon" });
const shield = (name: string): FileSpec => ({ name, status: "shield" });
const buff = (name: string): FileSpec => ({ name, status: "buff" });
const heal = (name: string): FileSpec => ({ name, status: "heal" });

const attack = (damage: number): EnemyAction => ({ type: "attack", damage });
const corrupt: EnemyAction = { type: "corrupt_working_dir" };
const curseCommit: EnemyAction = { type: "curse_commit" };
const curseRemote: EnemyAction = { type: "curse_remote" };

const strike = (damage: number) => ({ id: "heavyHit", actions: [attack(damage)] });
const jab = (damage: number) => ({ id: "jab", actions: [attack(damage)] });
const wipe = { id: "timeStatic", actions: [corrupt] };
const hex = { id: "curseCommit", actions: [curseCommit] };
const forcePush = { id: "forcePush", actions: [curseRemote] };

export const HOURGLASS: Relic = {
  id: "hourglass",
  sprite: "relic-hourglass",
  freeStash: true,
};

export const BACKUP_COPY: Relic = {
  id: "backup",
  sprite: "relic-backup",
  reviveShare: 0.3,
};

export const CTRL_Z: Relic = {
  id: "ctrlz",
  sprite: "relic-ctrlz",
  resetRefund: true,
};

/** A much bigger attack bonus than the earlier forges. Full HP still turns rest into Max HP. */
export const TIME_FORGE_RULES: RestRules = { atk: 10, fullHpMaxHp: REST_MAX_HP };

/** In map order: the last node is the chapter boss. */
export const CHAPTER_3: ChapterNode[] = [
  {
    id: "time-wisp",
    step: "1",
    kind: "mob",
    requires: [],
    commands: ["git stash", "git stash pop"],
    enemy: {
      name: "Time Wisp",
      sprite: "mob-wisp",
      maxHp: 150,
      turnPattern: [wipe, jab(10), strike(18)],
    },
    setup: [weapon("rewind.ts"), weapon("tick.ts"), shield("shield.ts"), buff("boost.ts")],
    supply: [
      [weapon("pulse.ts"), shield("firewall.ts")],
      [weapon("echo.ts"), buff("crit.ts")],
      [weapon("flux.ts"), shield("guard.ts"), heal("hotfix.ts")],
    ],
    reward: { type: "maxHp", amount: 15 },
  },
  {
    id: "glitch-phantom",
    step: "2A",
    kind: "side",
    requires: ["time-wisp"],
    commands: ["git commit", "git reset --soft HEAD~1", "git push"],
    enemy: {
      name: "Glitch Phantom",
      sprite: "side-phantom",
      maxHp: 180,
      turnPattern: [hex, jab(10), strike(16)],
    },
    setup: [weapon("blink.ts"), weapon("static.ts"), shield("shield.ts")],
    supply: [
      [weapon("glint.ts"), shield("firewall.ts")],
      [weapon("shard.ts"), buff("boost.ts"), shield("guard.ts")],
      [weapon("prism.ts"), shield("armor.ts"), heal("hotfix.ts")],
    ],
    reward: { type: "relic", relic: HOURGLASS },
  },
  {
    id: "regression-golem",
    step: "2B",
    kind: "side",
    requires: ["time-wisp"],
    commands: ["git revert HEAD", "git push"],
    enemy: {
      name: "Regression Golem",
      sprite: "side-regression",
      maxHp: 185,
      turnPattern: [forcePush, jab(10), strike(18), jab(10)],
    },
    setup: [weapon("anvil.ts"), shield("shield.ts"), shield("guard.ts"), buff("boost.ts")],
    supply: [
      [weapon("chisel.ts"), shield("firewall.ts")],
      [weapon("rivet.ts"), heal("hotfix.ts")],
      [weapon("maul.ts"), buff("crit.ts"), shield("armor.ts")],
    ],
    reward: { type: "relic", relic: BACKUP_COPY },
  },
  {
    id: "time-forge",
    step: "3",
    kind: "rest",
    requires: ["glitch-phantom", "regression-golem"],
    commands: ["git stash", "git rebase"],
    rest: TIME_FORGE_RULES,
    reward: { type: "forge" },
  },
  {
    id: "paradox-warden",
    step: "4",
    kind: "elite",
    requires: ["time-forge"],
    commands: ["git stash", "git stash pop", "git reset --soft HEAD~1"],
    enemy: {
      name: "Paradox Warden",
      sprite: "elite-warden",
      maxHp: 230,
      turnPattern: [wipe, strike(24), hex, jab(8), strike(24)],
    },
    setup: [weapon("paradox.ts"), weapon("loop.ts"), shield("shield.ts"), buff("boost.ts")],
    supply: [
      [weapon("epoch.ts"), buff("boost.ts"), shield("firewall.ts")],
      [weapon("cycle.ts"), buff("crit.ts"), shield("armor.ts")],
      [weapon("era.ts"), heal("hotfix.ts"), shield("guard.ts")],
    ],
    reward: { type: "relic", relic: CTRL_Z },
  },
  {
    id: "chronos-bug",
    step: "5",
    kind: "boss",
    requires: ["paradox-warden"],
    commands: ["git stash", "git reset --soft HEAD~1", "git revert HEAD", "git push"],
    enemy: {
      name: "Chronos Bug",
      sprite: "boss-chronos",
      maxHp: 280,
      turnPattern: [wipe, strike(20), hex, jab(8), forcePush, strike(24)],
    },
    setup: [weapon("chrono.ts"), weapon("delta.ts"), shield("shield.ts"), buff("boost.ts")],
    supply: [
      [weapon("omega.ts"), buff("boost.ts"), shield("firewall.ts")],
      [weapon("sigma.ts"), weapon("gamma.ts"), heal("hotfix.ts")],
      [shield("barrier.ts"), shield("armor.ts"), buff("crit.ts")],
      [weapon("zeta.ts"), weapon("theta.ts"), heal("patch.ts")],
    ],
    reward: { type: "victory" },
  },
];
