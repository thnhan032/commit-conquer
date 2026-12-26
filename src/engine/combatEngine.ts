import {
  type Commit,
  type FileSpec,
  type GameFile,
  type GitState,
  dirtyFiles,
  injectFiles,
  isCleanCommit,
  spreadPoison,
} from "./gitSimulator";

/** Damage of one attack file. */
export const BASE_ATK = 15;
export const BASE_HP = 100;
export const MAX_ENERGY = 3;
export const SHIELD_BLOCK = 12;
export const HEAL_AMOUNT = 10;
/** Each buff file boosts one attack file of its commit; no attack is boosted twice. */
export const BUFF_MULTIPLIER = 2;
export const POISON_RECOIL = 15;
/** Per poisoned file still in the Working Directory when the turn ends. Ignores block. */
export const POISON_DAMAGE = 10;
/** Clean commits needed in one push for a combo, and what it multiplies. */
export const COMBO_COMMITS = 2;
export const COMBO_MULTIPLIER = 1.5;
/** New files are only drawn up to this many changes in total, trash and poison included. */
export const WORKING_DIR_CAP = 6;
/** Files one commit can hold. Small commits are the point: one idea each. */
export const STAGING_CAP = 3;
/** Flat price of `git restore .`, however many files it cleans. */
export const RESTORE_ALL_COST = 2;
/** Extra damage on clean commits pushed by typing instead of clicking. */
export const CLI_BONUS = 0.2;

export interface Relic {
  id: string;
  name: string;
  description: string;
  sprite: string;
  /** Extra damage for each clean commit that contains an attack file. */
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
  /** Files the hero writes at the start of each later turn. Loops forever. */
  supply: FileSpec[][];
  reward: Reward;
}

export interface CombatState {
  player: PlayerState;
  enemy: EnemyState;
  turn: number;
  energy: number;
  /** Absorbs enemy attacks; gone when the next player turn starts. */
  block: number;
  status: "ongoing" | "won" | "lost";
}

/** One visible beat of a turn. Carries the totals after it lands. */
export type CombatEvent = { playerHp: number; enemyHp: number; block: number } & (
  | { type: "combo" }
  | { type: "strike"; commit: Commit; effect: CommitEffect }
  | { type: "recoil"; commit: Commit; amount: number }
  | { type: "poison"; files: GameFile[]; amount: number; infected?: GameFile; git: GitState }
  | { type: "enemyAttack"; amount: number; blocked: number }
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
    energy: MAX_ENERGY,
    block: 0,
    status: "ongoing",
  };
}

export const cleanCommitBonus = (player: PlayerState) =>
  player.relics.reduce((sum, r) => sum + r.cleanCommitBonus, 0);

export interface AttackOptions {
  /** The push was typed in Terminal mode. */
  cli?: boolean;
}

export interface CommitEffect {
  damage: number;
  block: number;
  heal: number;
}

export const isCombo = (commits: Commit[]) =>
  commits.filter(isCleanCommit).length >= COMBO_COMMITS;

/** What one commit does when it is pushed. */
export function commitEffect(
  commit: Commit,
  player: PlayerState,
  { cli = false, combo = false }: AttackOptions & { combo?: boolean } = {},
): CommitEffect {
  if (commit.isPoisoned) return { damage: 0, block: 0, heal: 0 };
  const count = (status: GameFile["status"]) =>
    commit.files.filter((f) => f.status === status).length;
  const attacks = count("weapon");
  const clean = isCleanCommit(commit);
  const trashFactor = 0.5 ** count("trash");
  const comboFactor = combo ? COMBO_MULTIPLIER : 1;

  // Every attack file deals the same base damage, so which one is boosted does not matter.
  const boosted = Math.min(count("buff"), attacks);
  let damage = (attacks + boosted * (BUFF_MULTIPLIER - 1)) * player.atk;
  if (clean && attacks) damage += cleanCommitBonus(player);
  if (clean && cli) damage *= 1 + CLI_BONUS;
  return {
    damage: Math.round(damage * trashFactor * comboFactor),
    block: Math.round(count("shield") * SHIELD_BLOCK * trashFactor * comboFactor),
    heal: Math.round(count("heal") * HEAL_AMOUNT * trashFactor),
  };
}

/**
 * Resolve commits in order; stops as soon as either side drops to 0 HP.
 * A push is a finisher: whatever Energy is left is lost, so the turn is over.
 */
export function resolvePush(
  combat: CombatState,
  commits: Commit[],
  options: AttackOptions = {},
): { combat: CombatState; events: CombatEvent[] } {
  const { player } = combat;
  let playerHp = player.hp;
  let enemyHp = combat.enemy.hp;
  let block = combat.block;
  let status: CombatState["status"] = combat.status;
  const events: CombatEvent[] = [];
  const combo = isCombo(commits);
  if (combo) events.push({ type: "combo", playerHp, enemyHp, block });

  for (const commit of commits) {
    if (commit.isPoisoned) {
      playerHp = Math.max(0, playerHp - POISON_RECOIL);
      events.push({ type: "recoil", commit, amount: POISON_RECOIL, playerHp, enemyHp, block });
    } else {
      const effect = commitEffect(commit, player, { ...options, combo });
      effect.heal = Math.min(effect.heal, player.maxHp - playerHp);
      enemyHp = Math.max(0, enemyHp - effect.damage);
      playerHp += effect.heal;
      block += effect.block;
      events.push({ type: "strike", commit, effect, playerHp, enemyHp, block });
    }
    if (enemyHp === 0) status = "won";
    else if (playerHp === 0) status = "lost";
    if (status !== "ongoing") break;
  }
  const next = withTotals(combat, { playerHp, enemyHp, block, status });
  return { combat: commits.length ? { ...next, energy: 0 } : next, events };
}

/** Poison bites and spreads, the enemy acts on its telegraphed intent, then a new player turn starts. */
export function resolveEndTurn(
  combat: CombatState,
  git: GitState,
  encounter: EncounterConfig,
): {
  combat: CombatState;
  git: GitState;
  events: CombatEvent[];
  /** New files that did not fit in the Working Directory. */
  missed: number;
} {
  let playerHp = combat.player.hp;
  let block = combat.block;
  const enemyHp = combat.enemy.hp;
  const events: CombatEvent[] = [];
  const lost = () => ({
    combat: withTotals(combat, { playerHp, enemyHp, block, status: "lost" }),
    git,
    events,
    missed: 0,
  });

  const poisoned = git.workingDir.filter((f) => f.status === "poisoned");
  if (poisoned.length) {
    const spread = spreadPoison(git);
    git = spread.git;
    const amount = poisoned.length * POISON_DAMAGE;
    playerHp = Math.max(0, playerHp - amount);
    events.push({
      type: "poison",
      files: poisoned,
      amount,
      infected: spread.infected,
      git,
      playerHp,
      enemyHp,
      block,
    });
    if (playerHp === 0) return lost();
  }

  for (const action of combat.enemy.intent.actions) {
    if (action.type === "attack") {
      const blocked = Math.min(block, action.damage);
      const amount = action.damage - blocked;
      block -= blocked;
      playerHp = Math.max(0, playerHp - amount);
      events.push({ type: "enemyAttack", amount, blocked, playerHp, enemyHp, block });
      if (playerHp === 0) return lost();
    } else {
      const injected = injectFiles(git, action.files);
      git = injected.git;
      events.push({ type: "inject", files: injected.added, git, playerHp, enemyHp, block });
    }
  }

  const { supply } = encounter;
  const draw = supply[(combat.turn - 1) % supply.length];
  const drawn = draw.slice(0, Math.max(0, WORKING_DIR_CAP - dirtyFiles(git).length));
  git = injectFiles(git, drawn).git;

  const next = withTotals(combat, { playerHp, enemyHp, block: 0, status: "ongoing" });
  const { turnPattern } = next.enemy;
  return {
    git,
    events,
    missed: draw.length - drawn.length,
    combat: {
      ...next,
      turn: combat.turn + 1,
      energy: MAX_ENERGY,
      enemy: { ...next.enemy, intent: turnPattern[combat.turn % turnPattern.length] },
    },
  };
}

/** Damage the enemy has announced for this turn. */
export const incomingDamage = ({ enemy }: CombatState) =>
  enemy.intent.actions.reduce((sum, a) => sum + (a.type === "attack" ? a.damage : 0), 0);

interface Totals {
  playerHp: number;
  enemyHp: number;
  block: number;
  status: CombatState["status"];
}

function withTotals(combat: CombatState, { playerHp, enemyHp, block, status }: Totals): CombatState {
  return {
    ...combat,
    block,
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
