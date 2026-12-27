import {
  type ChapterNode,
  type EnemyAction,
  REBASE_ATK,
  REST_MAX_HP,
  type Relic,
} from "@/engine/combatEngine";
import type { FileSpec, UsefulStatus } from "@/engine/gitSimulator";

const weapon = (name: string): FileSpec => ({ name, status: "weapon" });
const shield = (name: string): FileSpec => ({ name, status: "shield" });
const buff = (name: string): FileSpec => ({ name, status: "buff" });
const heal = (name: string): FileSpec => ({ name, status: "heal" });
const trash = (name: string): FileSpec => ({ name, status: "trash" });
const poison = (name: string): FileSpec => ({ name, status: "poisoned" });
/** One of the hero's own files, corrupted. `git restore` gives it back. */
const infected = (file: FileSpec): FileSpec => ({
  name: file.name,
  status: "poisoned",
  restoresTo: file.status as UsefulStatus,
});

const attack = (damage: number): EnemyAction => ({ type: "attack", damage });
const inject = (...files: FileSpec[]): EnemyAction => ({ type: "inject", files });
const injectStaged = (...files: FileSpec[]): EnemyAction => ({ type: "inject_staged", files });
const armor = (amount: number): EnemyAction => ({ type: "block", amount });

export const MECHANICAL_KEYBOARD: Relic = {
  id: "keyboard",
  sprite: "relic-keyboard",
  cleanCommitBonus: 5,
};

export const COFFEE: Relic = {
  id: "coffee",
  sprite: "relic-coffee",
  firstTurnEnergy: 1,
};

export const FIREWALL_SHIELD: Relic = {
  id: "firewall",
  sprite: "relic-shield",
  turnBlock: 5,
};

/** In map order: the last node is the chapter boss. */
export const CHAPTER_1: ChapterNode[] = [
  {
    id: "mini-slime",
    step: "1",
    kind: "mob",
    requires: [],
    commands: ["git add", "git commit", "git push"],
    enemy: {
      name: "Mini Slime",
      sprite: "mob-slime",
      maxHp: 50,
      turnPattern: [
        { id: "headbutt", actions: [attack(8)] },
        {
          id: "bodySlam",
          actions: [attack(18)],
        },
      ],
    },
    setup: [weapon("sword.ts"), weapon("slash.ts"), shield("shield.ts")],
    supply: [
      [weapon("dagger.ts"), shield("firewall.ts")],
      [weapon("arrow.ts"), buff("boost.ts")],
      [weapon("spear.ts"), shield("guard.ts"), heal("hotfix.ts")],
    ],
    reward: { type: "maxHp", amount: 10 },
  },
  {
    id: "toxic-bug",
    step: "2A",
    kind: "side",
    requires: ["mini-slime"],
    commands: ["git status", "git add <file>", "git restore"],
    enemy: {
      name: "Toxic Bug",
      sprite: "mob-snake",
      maxHp: 95,
      turnPattern: [
        {
          id: "venomDump",
          actions: [inject(poison("bug.ts"), trash("temp.log"))],
        },
        { id: "bite", actions: [attack(8)] },
        {
          id: "constrict",
          actions: [attack(18)],
        },
      ],
    },
    setup: [weapon("hammer.ts"), buff("crit.ts"), shield("shield.ts"), trash("debug.log")],
    supply: [
      [weapon("bow.ts"), weapon("axe.ts"), shield("firewall.ts")],
      [weapon("lance.ts"), shield("armor.ts"), heal("hotfix.ts")],
      [weapon("whip.ts"), buff("boost.ts")],
    ],
    reward: { type: "relic", relic: MECHANICAL_KEYBOARD },
  },
  {
    id: "staging-mimic",
    step: "2B",
    kind: "side",
    requires: ["mini-slime"],
    commands: ["git status", "git restore --staged <file>", "git restore"],
    enemy: {
      name: "Staging Mimic",
      sprite: "mob-mimic",
      maxHp: 90,
      turnPattern: [
        {
          id: "litterJunk",
          actions: [injectStaged(trash("junk.tmp"))],
        },
        { id: "chomp", actions: [attack(10)] },
        {
          id: "mimicry",
          actions: [injectStaged(poison("mimic.ts"))],
        },
        { id: "chomp", actions: [attack(10)] },
      ],
    },
    setup: [weapon("saber.ts"), weapon("dart.ts"), shield("shield.ts")],
    supply: [
      [weapon("claw.ts"), shield("firewall.ts")],
      [weapon("spark.ts"), buff("boost.ts")],
      [weapon("mace.ts"), shield("guard.ts"), heal("hotfix.ts")],
    ],
    reward: { type: "relic", relic: COFFEE },
  },
  {
    id: "repo-forge",
    step: "3",
    kind: "rest",
    requires: ["toxic-bug", "staging-mimic"],
    commands: ["git stash", "git rebase"],
    reward: { type: "forge" },
  },
  {
    id: "bloated-golem",
    step: "4",
    kind: "elite",
    requires: ["repo-forge"],
    commands: ["git add <file>", "git commit", "git push"],
    enemy: {
      name: "Bloated Golem",
      sprite: "elite-golem",
      maxHp: 140,
      startBlock: 15,
      turnPattern: [
        {
          id: "hammer",
          actions: [attack(16)],
        },
        { id: "armorUp", actions: [armor(12)] },
        {
          id: "hammer",
          actions: [attack(16)],
        },
      ],
    },
    setup: [weapon("pickaxe.ts"), weapon("drill.ts"), buff("boost.ts"), shield("shield.ts")],
    supply: [
      [weapon("chisel.ts"), shield("firewall.ts")],
      [weapon("crowbar.ts"), buff("crit.ts"), shield("armor.ts")],
      [weapon("maul.ts"), heal("hotfix.ts"), shield("guard.ts")],
    ],
    reward: { type: "relic", relic: FIREWALL_SHIELD },
  },
  {
    id: "syntax-slime",
    step: "5",
    kind: "boss",
    requires: ["bloated-golem"],
    commands: ["git restore", "git restore --staged <file>", "git add <file>", "git commit", "git push"],
    enemy: {
      name: "Syntax Slime",
      sprite: "boss-slime",
      maxHp: 170,
      turnPattern: [
        {
          id: "infect",
          actions: [attack(8), inject(infected(buff("crit.ts")))],
        },
        {
          id: "crash",
          actions: [attack(18)],
        },
        {
          id: "commitTheft",
          actions: [attack(8), injectStaged(poison("trojan.ts"))],
        },
        {
          id: "trashAndPoison",
          actions: [inject(poison("syntax-error.ts"), trash("cache.tmp"))],
        },
        {
          id: "errorStorm",
          actions: [attack(26)],
        },
      ],
    },
    setup: [weapon("excalibur.ts"), infected(weapon("fireball.ts")), shield("shield.ts"), trash("temp.log")],
    supply: [
      [weapon("thunder.ts"), shield("firewall.ts")],
      [weapon("meteor.ts"), weapon("blizzard.ts"), heal("hotfix.ts")],
      [shield("barrier.ts"), shield("armor.ts"), buff("boost.ts")],
      [weapon("quake.ts"), weapon("laser.ts"), heal("patch.ts")],
    ],
    reward: { type: "victory" },
  },
];
