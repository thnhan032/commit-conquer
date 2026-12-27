import type { ChapterNode, EnemyAction, Relic } from "@/engine/combatEngine";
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
const remote = (message: string): EnemyAction => ({ type: "remote_commit", message });
const lockPush: EnemyAction = { type: "lock_push" };
const wipe: EnemyAction = { type: "wipe_working_dir" };
/** The golden commit on `teammate/fix`: two attack files and a buff. */
const teammateFix: EnemyAction = {
  type: "teammate_fix",
  message: "crit_patch",
  files: [weapon("crit_patch.ts"), weapon("rootcause.ts"), buff("review.ts")],
};

export const CICD_PIPELINE: Relic = {
  id: "cicd",
  sprite: "relic-cicd",
  pullDamage: 15,
};

export const REVIEW_LGTM: Relic = {
  id: "lgtm",
  sprite: "relic-lgtm",
  pushHeal: 8,
};

export const PROD_ADMIN: Relic = {
  id: "admin",
  sprite: "relic-admin",
  turnEnergy: 1,
};

/** In map order: the last node is the chapter boss. */
export const CHAPTER_4: ChapterNode[] = [
  {
    id: "outdated-daemon",
    step: "1",
    kind: "mob",
    requires: [],
    commands: ["git pull", "git push"],
    enemy: {
      name: "Outdated Daemon",
      sprite: "mob-daemon",
      maxHp: 180,
      turnPattern: [
        {
          id: "sneakyPush",
          actions: [remote("cron: bump"), attack(8)],
        },
        { id: "hit", actions: [attack(14)] },
      ],
    },
    setup: [weapon("api.ts"), weapon("auth.ts"), shield("shield.ts")],
    supply: [
      [weapon("router.ts"), shield("firewall.ts")],
      [weapon("cache.ts"), buff("boost.ts")],
      [weapon("queue.ts"), shield("guard.ts"), heal("hotfix.ts")],
    ],
    reward: { type: "maxHp", amount: 20 },
  },
  {
    id: "legacy-monolith",
    step: "2A",
    kind: "side",
    requires: ["outdated-daemon"],
    commands: ["git cherry-pick <id>", "git pull"],
    enemy: {
      name: "Legacy Monolith",
      sprite: "mob-monolith",
      maxHp: 210,
      turnPattern: [
        {
          id: "teammateSends",
          actions: [teammateFix, attack(8)],
        },
        { id: "grind", actions: [attack(20)] },
        {
          id: "sloppyMerge",
          actions: [remote("legacy: quick fix"), attack(8)],
        },
        {
          id: "techDebt",
          actions: [inject(trash("dead-code.ts")), attack(10)],
        },
      ],
    },
    setup: [weapon("adapter.ts"), weapon("facade.ts"), shield("shield.ts")],
    supply: [
      [weapon("proxy.ts"), shield("firewall.ts")],
      [weapon("bridge.ts"), buff("boost.ts")],
      [weapon("mapper.ts"), shield("guard.ts"), heal("hotfix.ts")],
    ],
    reward: { type: "relic", relic: CICD_PIPELINE },
  },
  {
    id: "spaghetti-wyrm",
    step: "2B",
    kind: "side",
    requires: ["outdated-daemon"],
    commands: ["git rebase main", "git push"],
    enemy: {
      name: "Spaghetti Wyrm",
      sprite: "mob-wyrm",
      maxHp: 215,
      startBlock: 12,
      turnPattern: [
        {
          id: "tangle",
          actions: [remote("spaghetti: tangle"), armor(8)],
        },
        { id: "coil", actions: [attack(16)] },
        {
          id: "scales",
          actions: [armor(8), attack(8)],
        },
      ],
    },
    setup: [weapon("loop.ts"), weapon("goto.ts"), shield("shield.ts")],
    supply: [
      [weapon("callback.ts"), shield("firewall.ts")],
      [weapon("promise.ts"), buff("boost.ts")],
      [weapon("async.ts"), shield("guard.ts"), heal("hotfix.ts")],
    ],
    reward: { type: "relic", relic: REVIEW_LGTM },
  },
  {
    id: "staging-deploy",
    step: "3",
    kind: "rest",
    requires: ["legacy-monolith", "spaghetti-wyrm"],
    commands: ["git pull", "git rebase main"],
    reward: { type: "forge" },
    rest: { atk: 12, fullHpMaxHp: 20, healShare: 0.6 },
  },
  {
    id: "force-push-titan",
    step: "4",
    kind: "elite",
    requires: ["staging-deploy"],
    commands: ["git pull", "git rebase main", "git commit"],
    enemy: {
      name: "Force-Push Titan",
      sprite: "boss-knight",
      maxHp: 270,
      turnPattern: [
        {
          id: "overwriteMain",
          actions: [remote("titan: force push"), attack(10)],
        },
        { id: "prodSlam", actions: [attack(28)] },
        {
          id: "pushLock",
          actions: [lockPush, remote("titan: lock branch")],
        },
        { id: "prodSlam", actions: [attack(28)] },
      ],
    },
    setup: [weapon("deploy.ts"), weapon("rollback.ts"), shield("shield.ts"), buff("crit.ts")],
    supply: [
      [weapon("canary.ts"), shield("firewall.ts"), shield("armor.ts")],
      [weapon("monitor.ts"), buff("boost.ts"), shield("guard.ts")],
      [weapon("alert.ts"), weapon("probe.ts"), heal("hotfix.ts")],
    ],
    reward: { type: "relic", relic: PROD_ADMIN },
  },
  {
    id: "friday-dragon",
    step: "5",
    kind: "boss",
    requires: ["force-push-titan"],
    commands: ["git restore --staged <file>", "git pull", "git cherry-pick <id>", "git rebase main"],
    enemy: {
      name: "Friday Deploy Dragon",
      sprite: "boss-dragon",
      maxHp: 350,
      turnPattern: [
        {
          id: "toxicBreath",
          actions: [attack(8), inject(infected(buff("crit.ts")))],
        },
        {
          id: "disguise",
          actions: [injectStaged(poison("mimic.ts")), attack(6)],
        },
        { id: "deployFire", actions: [attack(20)] },
        {
          id: "lockAndFix",
          actions: [lockPush, teammateFix, attack(8)],
        },
      ],
      enrage: {
        below: 0.5,
        id: "fridayFive",
        turnPattern: [
          {
            id: "wipeAndPush",
            actions: [wipe, remote("friday: hotfix on prod")],
          },
          {
            id: "fireStorm",
            actions: [attack(24)],
          },
          {
            id: "cascade",
            actions: [lockPush, injectStaged(poison("trojan.ts")), teammateFix, attack(8)],
          },
          {
            id: "junkPoison",
            actions: [
              inject(poison("memory-leak.ts"), trash("error.log")),
              remote("friday: revert the revert"),
              attack(10),
            ],
          },
        ],
      },
    },
    setup: [weapon("release.ts"), weapon("migration.ts"), shield("shield.ts"), buff("crit.ts")],
    supply: [
      [weapon("patch.ts"), shield("firewall.ts"), shield("armor.ts")],
      [weapon("feature.ts"), weapon("test.ts"), heal("hotfix.ts")],
      [weapon("docs.ts"), buff("boost.ts"), shield("barrier.ts")],
      [weapon("config.ts"), shield("guard.ts"), heal("rollback.ts")],
    ],
    reward: { type: "victory" },
  },
];
