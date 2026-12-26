import { type Commit, type FileSpec, type GameFile, type GitState, injectFiles } from "./gitSimulator";

export const BASE_ATK = 25;
export const BASE_HP = 100;
export const POISON_RECOIL = 15;
/** Extra damage on clean commits pushed by typing instead of clicking. */
export const CLI_BONUS = 0.2;

export interface Relic {
  id: string;
  name: string;
  description: string;
  sprite: string;
  /** Extra damage for each commit with no trash and no poison. */
  cleanCommitBonus: number;
}

export interface PlayerState {
  hp: number;
  maxHp: number;
  atk: number;
  relics: Relic[];
}

export type EnemyAction =
  | { type: "inject"; files: FileSpec[] }
  | { type: "attack"; damage: number };

export interface EnemyIntent {
  label: string;
  description: string;
  actions: EnemyAction[];
}

export interface EnemyConfig {
  name: string;
  sprite: string;
  maxHp: number;
  /** Loops forever. */
  turnPattern: EnemyIntent[];
}

export interface EnemyState extends EnemyConfig {
  hp: number;
  intent: EnemyIntent;
}

export type Reward =
  | { type: "maxHp"; amount: number; label: string }
  | { type: "relic"; relic: Relic; label: string }
  | { type: "victory"; label: string };

export interface EncounterConfig {
  id: string;
  stage: number;
  kind: "mob" | "side" | "boss";
  title: string;
  subtitle: string;
  briefing: string;
  /** Encounter ids that must be completed first. */
  requires: string[];
  commands: string[];
  enemy: EnemyConfig;
  setup: FileSpec[];
  /** New work the hero writes at the start of each later turn. Loops forever. */
  weaponSupply: string[];
  reward: Reward;
}

export interface CombatState {
  player: PlayerState;
  enemy: EnemyState;
  turn: number;
  status: "ongoing" | "won" | "lost";
}

/** One visible beat of a turn. Carries the HP totals after it lands. */
export type CombatEvent = { playerHp: number; enemyHp: number } & (
  | { type: "hit"; commit: Commit; amount: number }
  | { type: "recoil"; commit: Commit; amount: number }
  | { type: "enemyAttack"; amount: number }
  | { type: "inject"; files: GameFile[]; git: GitState }
);

export function createPlayer(): PlayerState {
  return { hp: BASE_HP, maxHp: BASE_HP, atk: BASE_ATK, relics: [] };
}

export function createCombat(encounter: EncounterConfig, player: PlayerState): CombatState {
  const { enemy } = encounter;
  return {
    player: { ...player, hp: player.maxHp },
    enemy: { ...enemy, hp: enemy.maxHp, intent: enemy.turnPattern[0] },
    turn: 1,
    status: "ongoing",
  };
}

export const cleanCommitBonus = (player: PlayerState) =>
  player.relics.reduce((sum, r) => sum + r.cleanCommitBonus, 0);

export interface AttackOptions {
  /** The push was typed in Terminal mode. */
  cli?: boolean;
}

/** Damage one commit deals to the enemy. */
export function commitDamage(
  commit: Commit,
  player: PlayerState,
  { cli = false }: AttackOptions = {},
): number {
  if (commit.isPoisoned) return 0;
  // Junk on its own is not an attack.
  if (!commit.files.some((f) => f.status === "weapon")) return 0;
  const trash = commit.files.filter((f) => f.status === "trash").length;
  if (trash === 0) {
    const base = player.atk + cleanCommitBonus(player);
    return cli ? Math.round(base * (1 + CLI_BONUS)) : base;
  }
  return Math.floor(player.atk * 0.5 ** trash);
}

/** Resolve commits in order; stops as soon as either side drops to 0 HP. */
export function resolvePush(
  combat: CombatState,
  commits: Commit[],
  options: AttackOptions = {},
): { combat: CombatState; events: CombatEvent[] } {
  let playerHp = combat.player.hp;
  let enemyHp = combat.enemy.hp;
  let status: CombatState["status"] = combat.status;
  const events: CombatEvent[] = [];
  for (const commit of commits) {
    if (commit.isPoisoned) {
      playerHp = Math.max(0, playerHp - POISON_RECOIL);
      events.push({ type: "recoil", commit, amount: POISON_RECOIL, playerHp, enemyHp });
    } else {
      const amount = commitDamage(commit, combat.player, options);
      enemyHp = Math.max(0, enemyHp - amount);
      events.push({ type: "hit", commit, amount, playerHp, enemyHp });
    }
    if (enemyHp === 0) status = "won";
    else if (playerHp === 0) status = "lost";
    if (status !== "ongoing") break;
  }
  return { combat: withHp(combat, playerHp, enemyHp, status), events };
}

/** Execute the telegraphed intent, then set up the next player turn. */
export function resolveEnemyTurn(
  combat: CombatState,
  git: GitState,
  encounter: EncounterConfig,
): { combat: CombatState; git: GitState; events: CombatEvent[] } {
  let playerHp = combat.player.hp;
  const enemyHp = combat.enemy.hp;
  const events: CombatEvent[] = [];
  for (const action of combat.enemy.intent.actions) {
    if (action.type === "attack") {
      playerHp = Math.max(0, playerHp - action.damage);
      events.push({ type: "enemyAttack", amount: action.damage, playerHp, enemyHp });
      if (playerHp === 0) {
        return { combat: withHp(combat, 0, enemyHp, "lost"), git, events };
      }
    } else {
      const injected = injectFiles(git, action.files);
      git = injected.git;
      events.push({ type: "inject", files: injected.added, git, playerHp, enemyHp });
    }
  }

  const { weaponSupply } = encounter;
  const supply = weaponSupply[(combat.turn - 1) % weaponSupply.length];
  git = injectFiles(git, [{ name: supply, status: "weapon" }]).git;

  const next = withHp(combat, playerHp, enemyHp, "ongoing");
  const { turnPattern } = next.enemy;
  return {
    git,
    events,
    combat: {
      ...next,
      turn: combat.turn + 1,
      enemy: { ...next.enemy, intent: turnPattern[combat.turn % turnPattern.length] },
    },
  };
}

function withHp(
  combat: CombatState,
  playerHp: number,
  enemyHp: number,
  status: CombatState["status"],
): CombatState {
  return {
    ...combat,
    status,
    player: { ...combat.player, hp: playerHp },
    enemy: { ...combat.enemy, hp: enemyHp },
  };
}

export function applyReward(player: PlayerState, reward: Reward): PlayerState {
  if (reward.type === "maxHp") {
    const maxHp = player.maxHp + reward.amount;
    return { ...player, maxHp, hp: maxHp };
  }
  if (reward.type === "relic") return { ...player, relics: [...player.relics, reward.relic] };
  return player;
}
