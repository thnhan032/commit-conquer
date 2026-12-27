import type {
  ChapterNode,
  EnemyAction,
  EnemyIntent,
  Relic,
  RestRules,
} from "@/engine/combatEngine";
import type { FileSpec } from "@/engine/gitSimulator";

const weapon = (name: string): FileSpec => ({ name, status: "weapon" });
const shield = (name: string): FileSpec => ({ name, status: "shield" });
const buff = (name: string): FileSpec => ({ name, status: "buff" });
const heal = (name: string): FileSpec => ({ name, status: "heal" });
const trash = (name: string): FileSpec => ({ name, status: "trash" });

const attack = (damage: number): EnemyAction => ({ type: "attack", damage });
const pierce = (damage: number): EnemyAction => ({ type: "attack", damage, pierce: true });
const injectStaged = (...files: FileSpec[]): EnemyAction => ({ type: "inject_staged", files });
const lockMain = (turns: number): EnemyAction => ({ type: "lock_main", turns });
const conflict = (file: string): EnemyAction => ({ type: "conflict", file });

/** An intent that is just one hit. */
const hit = (id: string, damage: number): EnemyIntent => ({ id, actions: [attack(damage)] });

export const NOISE_CANCELLING_HEADPHONES: Relic = {
  id: "headphones",
  sprite: "relic-headphones",
  freeBranch: true,
};

export const SECOND_MONITOR: Relic = {
  id: "monitor",
  sprite: "relic-monitor",
  workingDirBonus: 1,
};

export const BACKUP_BRANCH: Relic = {
  id: "backup-branch",
  sprite: "relic-branch",
  startBranch: "hotfix",
};

/** A bigger attack bonus than the Chapter 1 forge, and no Max HP for a hero who is already full. */
export const CAMP_RULES: RestRules = { atk: 8, fullHpMaxHp: 0 };

/** In map order: the last node is the chapter boss. */
export const CHAPTER_2: ChapterNode[] = [
  {
    id: "branchling",
    step: "1",
    kind: "mob",
    requires: [],
    commands: ["git switch -c hotfix", "git switch main", "git merge hotfix"],
    enemy: {
      name: "Branchling",
      sprite: "mob-branchling",
      maxHp: 120,
      turnPattern: [
        {
          id: "lockAndLash",
          actions: [attack(6), lockMain(1)],
        },
        hit("branchWhip", 12),
        hit("canopyDrop", 16),
      ],
    },
    setup: [weapon("router.ts"), weapon("cache.ts"), shield("guard.ts")],
    supply: [
      [weapon("worker.ts"), shield("firewall.ts")],
      [weapon("queue.ts"), buff("boost.ts")],
      [weapon("cron.ts"), shield("retry.ts"), heal("hotfix.ts")],
    ],
    reward: { type: "maxHp", amount: 15 },
  },
  {
    id: "twin-hydra",
    step: "2A",
    kind: "side",
    requires: ["branchling"],
    commands: ["git switch -c feature", "git merge feature", "git push"],
    enemy: {
      name: "Twin Hydra",
      sprite: "side-twin-hydra",
      maxHp: 150,
      startBlock: 60,
      burstOnly: true,
      turnPattern: [hit("headBite", 10), hit("doubleBite", 14), hit("headBite", 10), hit("doubleSlam", 18)],
    },
    setup: [weapon("parser.ts"), weapon("lexer.ts"), shield("guard.ts")],
    supply: [
      [weapon("token.ts"), buff("boost.ts")],
      [weapon("ast.ts"), shield("firewall.ts")],
      [weapon("linter.ts"), shield("armor.ts"), heal("hotfix.ts")],
    ],
    reward: {
      type: "relic",
      relic: NOISE_CANCELLING_HEADPHONES,
    },
  },
  {
    id: "conflict-imp",
    step: "2B",
    kind: "side",
    requires: ["branchling"],
    commands: ["git merge <branch>", "resolve ours", "resolve theirs"],
    enemy: {
      name: "Conflict Imp",
      sprite: "side-conflict-imp",
      maxHp: 145,
      turnPattern: [
        {
          id: "sneakyEdit",
          actions: [attack(8), conflict("app.ts")],
        },
        {
          id: "lockAndHit",
          actions: [attack(8), lockMain(1)],
        },
        hit("diffThrow", 20),
        hit("claw", 12),
      ],
    },
    setup: [weapon("api.ts"), weapon("auth.ts"), shield("guard.ts")],
    supply: [
      [weapon("session.ts"), shield("firewall.ts")],
      [weapon("token.ts"), buff("boost.ts")],
      [weapon("proxy.ts"), shield("armor.ts"), heal("hotfix.ts")],
    ],
    reward: { type: "relic", relic: SECOND_MONITOR },
  },
  {
    id: "branch-camp",
    step: "3",
    kind: "rest",
    requires: ["twin-hydra", "conflict-imp"],
    commands: ["git stash", "git rebase"],
    reward: { type: "forge" },
    rest: CAMP_RULES,
  },
  {
    id: "deadlock-knight",
    step: "4",
    kind: "elite",
    requires: ["branch-camp"],
    commands: ["git switch -c hotfix", "git restore --staged <file>", "git merge hotfix"],
    enemy: {
      name: "Deadlock Knight",
      sprite: "boss-knight",
      maxHp: 190,
      turnPattern: [
        {
          id: "lockMain",
          actions: [lockMain(1)],
        },
        {
          id: "litterLog",
          actions: [injectStaged(trash("deadlock.log"))],
        },
        hit("shieldSlam", 20),
      ],
    },
    setup: [weapon("mutex.ts"), weapon("thread.ts"), shield("guard.ts"), buff("boost.ts")],
    supply: [
      [weapon("pool.ts"), shield("firewall.ts")],
      [weapon("lock.ts"), weapon("sync.ts"), buff("crit.ts")],
      [weapon("async.ts"), shield("armor.ts"), heal("hotfix.ts")],
    ],
    reward: { type: "relic", relic: BACKUP_BRANCH },
  },
  {
    id: "merge-hydra",
    step: "5",
    kind: "boss",
    requires: ["deadlock-knight"],
    commands: ["git switch -c <branch>", "git merge <branch>", "resolve ours", "resolve theirs"],
    enemy: {
      name: "The Merge Hydra",
      sprite: "boss-merge-hydra",
      maxHp: 230,
      turnPattern: [
        {
          id: "lockAndHit",
          actions: [attack(6), lockMain(1)],
        },
        {
          id: "mergeConflict",
          actions: [attack(8), conflict("app.ts")],
        },
        {
          id: "venomSpit",
          actions: [pierce(6)],
        },
        hit("tripleSlam", 18),
      ],
      enrage: {
        below: 0.5,
        turnPattern: [
          {
            id: "longLock",
            actions: [pierce(4), lockMain(2)],
          },
          {
            id: "editConfig",
            actions: [attack(12), conflict("config.ts")],
          },
          {
            id: "venomSpit",
            actions: [pierce(8)],
          },
          hit("mergeStorm", 22),
        ],
      },
    },
    setup: [weapon("release.ts"), weapon("deploy.ts"), shield("guard.ts"), buff("boost.ts")],
    supply: [
      [weapon("pipeline.ts"), shield("firewall.ts")],
      [weapon("rollout.ts"), weapon("canary.ts"), heal("hotfix.ts")],
      [shield("barrier.ts"), weapon("docker.ts"), buff("crit.ts")],
      [weapon("merge.ts"), shield("armor.ts"), heal("patch.ts")],
    ],
    reward: { type: "victory" },
  },
];
