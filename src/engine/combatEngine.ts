import {
  type Commit,
  type FileSpec,
  type GameFile,
  type GitState,
  dirtyFiles,
  injectFiles,
  injectStaged,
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
/** `git stash` at the forge: share of max HP healed, or the max HP gained when already full. */
export const REST_HEAL_SHARE = 0.5;
export const REST_MAX_HP = 20;
/** `git rebase` at the forge: attack gained for the rest of the chapter. */
export const REBASE_ATK = 5;
/** HP carries between stages, but a win never leaves less than this share, so no run gets stuck. */
export const HP_FLOOR_SHARE = 0.6;

export interface Relic {
  id: string;
  name: string;
  description: string;
  sprite: string;
  /** Extra damage for each clean commit that contains an attack file. */
  cleanCommitBonus?: number;
  /** Extra Energy on the first turn of a combat. */
  firstTurnEnergy?: number;
  /** Block gained at the start of every player turn. */
  turnBlock?: number;
}

export interface PlayerState {
  hp: number;
  maxHp: number;
  atk: number;
  relics: Relic[];
}

export type EnemyAction =
  | { type: "inject"; files: FileSpec[] }
  /** Slips files into the Staging Area, or the Working Directory once that is full. */
  | { type: "inject_staged"; files: FileSpec[] }
  /** The enemy adds to its own block. */
  | { type: "block"; amount: number }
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
  /** Block the enemy begins the fight with. It stays until broken. */
  startBlock?: number;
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
  | { type: "forge"; label: string }
  | { type: "victory"; label: string };

interface NodeBase {
  id: string;
  /** Position on the map, such as "2A". */
  step: string;
  title: string;
  subtitle: string;
  briefing: string;
  /** Completing any one of these opens the node. Empty = open from the start. */
  requires: string[];
  commands: string[];
}

export interface EncounterConfig extends NodeBase {
  kind: "mob" | "side" | "elite" | "boss";
  enemy: EnemyConfig;
  setup: FileSpec[];
  /** Files the hero writes at the start of each later turn. Loops forever. */
  supply: FileSpec[][];
  reward: Reward;
}

/** A stop without a fight, where the player picks one upgrade. */
export interface RestConfig extends NodeBase {
  kind: "rest";
  reward: Extract<Reward, { type: "forge" }>;
}

export type ChapterNode = EncounterConfig | RestConfig;

export const isEncounter = (node: ChapterNode): node is EncounterConfig => node.kind !== "rest";

export interface CombatState {
  player: PlayerState;
  enemy: EnemyState;
  turn: number;
  energy: number;
  /** Absorbs enemy attacks; gone when the next player turn starts. */
  block: number;
  /** Absorbs damage from pushes; stays until broken. */
  enemyBlock: number;
  status: "ongoing" | "won" | "lost";
}

/** One visible beat of a turn. Carries the totals after it lands. */
export type CombatEvent = {
  playerHp: number;
  enemyHp: number;
  block: number;
  enemyBlock: number;
} & (
  | { type: "combo" }
  /** `absorbed` is the part of the damage the enemy's block took. */
  | { type: "strike"; commit: Commit; effect: CommitEffect; absorbed: number }
  | { type: "armor"; amount: number }
  | { type: "recoil"; commit: Commit; amount: number }
  | { type: "poison"; files: GameFile[]; amount: number; infected?: GameFile; git: GitState }
  | { type: "enemyAttack"; amount: number; blocked: number }
  | { type: "inject"; files: GameFile[]; staged: GameFile[]; git: GitState }
);

export function createPlayer(): PlayerState {
  return { hp: BASE_HP, maxHp: BASE_HP, atk: BASE_ATK, relics: [] };
}

const relicTotal = (player: PlayerState, key: "cleanCommitBonus" | "firstTurnEnergy" | "turnBlock") =>
  player.relics.reduce((sum, r) => sum + (r[key] ?? 0), 0);

export const cleanCommitBonus = (player: PlayerState) => relicTotal(player, "cleanCommitBonus");

export function createCombat(encounter: EncounterConfig, player: PlayerState): CombatState {
  const { enemy } = encounter;
  return {
    player,
    enemy: { ...enemy, hp: enemy.maxHp, intent: enemy.turnPattern[0] },
    turn: 1,
    energy: MAX_ENERGY + relicTotal(player, "firstTurnEnergy"),
    block: relicTotal(player, "turnBlock"),
    enemyBlock: enemy.startBlock ?? 0,
    status: "ongoing",
  };
}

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
  let enemyBlock = combat.enemyBlock;
  let status: CombatState["status"] = combat.status;
  const events: CombatEvent[] = [];
  const combo = isCombo(commits);
  if (combo) events.push({ type: "combo", playerHp, enemyHp, block, enemyBlock });

  for (const commit of commits) {
    if (commit.isPoisoned) {
      playerHp = Math.max(0, playerHp - POISON_RECOIL);
      events.push({ type: "recoil", commit, amount: POISON_RECOIL, playerHp, enemyHp, block, enemyBlock });
    } else {
      const effect = commitEffect(commit, player, { ...options, combo });
      effect.heal = Math.min(effect.heal, player.maxHp - playerHp);
      const absorbed = Math.min(enemyBlock, effect.damage);
      enemyBlock -= absorbed;
      enemyHp = Math.max(0, enemyHp - (effect.damage - absorbed));
      playerHp += effect.heal;
      block += effect.block;
      events.push({ type: "strike", commit, effect, absorbed, playerHp, enemyHp, block, enemyBlock });
    }
    if (enemyHp === 0) status = "won";
    else if (playerHp === 0) status = "lost";
    if (status !== "ongoing") break;
  }
  const next = withTotals(combat, { playerHp, enemyHp, block, enemyBlock, status });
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
  let enemyBlock = combat.enemyBlock;
  const enemyHp = combat.enemy.hp;
  const events: CombatEvent[] = [];
  const lost = () => ({
    combat: withTotals(combat, { playerHp, enemyHp, block, enemyBlock, status: "lost" }),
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
      enemyBlock,
    });
    if (playerHp === 0) return lost();
  }

  for (const action of combat.enemy.intent.actions) {
    if (action.type === "attack") {
      const blocked = Math.min(block, action.damage);
      const amount = action.damage - blocked;
      block -= blocked;
      playerHp = Math.max(0, playerHp - amount);
      events.push({ type: "enemyAttack", amount, blocked, playerHp, enemyHp, block, enemyBlock });
      if (playerHp === 0) return lost();
    } else if (action.type === "block") {
      enemyBlock += action.amount;
      events.push({ type: "armor", amount: action.amount, playerHp, enemyHp, block, enemyBlock });
    } else {
      const injected =
        action.type === "inject_staged"
          ? injectStaged(git, action.files, STAGING_CAP)
          : { ...injectFiles(git, action.files), staged: [] };
      git = injected.git;
      const { added: files, staged } = injected;
      events.push({ type: "inject", files, staged, git, playerHp, enemyHp, block, enemyBlock });
    }
  }

  const { supply } = encounter;
  const draw = supply[(combat.turn - 1) % supply.length];
  const drawn = draw.slice(0, Math.max(0, WORKING_DIR_CAP - dirtyFiles(git).length));
  git = injectFiles(git, drawn).git;

  const next = withTotals(combat, {
    playerHp,
    enemyHp,
    block: relicTotal(combat.player, "turnBlock"),
    enemyBlock,
    status: "ongoing",
  });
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
  enemyBlock: number;
  status: CombatState["status"];
}

function withTotals(
  combat: CombatState,
  { playerHp, enemyHp, block, enemyBlock, status }: Totals,
): CombatState {
  return {
    ...combat,
    block,
    enemyBlock,
    status,
    player: { ...combat.player, hp: playerHp },
    enemy: { ...combat.enemy, hp: enemyHp },
  };
}

const raiseMaxHp = (player: PlayerState, amount: number): PlayerState => ({
  ...player,
  maxHp: player.maxHp + amount,
  hp: player.hp + amount,
});

export function applyReward(player: PlayerState, reward: Reward): PlayerState {
  if (reward.type === "maxHp") return raiseMaxHp(player, reward.amount);
  if (reward.type === "relic") return { ...player, relics: [...player.relics, reward.relic] };
  return player;
}

/** What was taken at the forge. `vitality` is `git stash` used on full HP. */
export type ForgeChoice = "stash" | "vitality" | "rebase";

/** The lasting stats of a forge choice. The heal of `stash` is applied to missing HP instead. */
export function applyForge(player: PlayerState, choice: ForgeChoice): PlayerState {
  if (choice === "vitality") return raiseMaxHp(player, REST_MAX_HP);
  if (choice === "rebase") return { ...player, atk: player.atk + REBASE_ATK };
  return player;
}

/** What picking an option does to a player who is missing `maxHp - hp`. */
export function forgeOutcome(
  option: "stash" | "rebase",
  { hp, maxHp }: PlayerState,
): { choice: ForgeChoice; missing: number } {
  const missing = maxHp - hp;
  if (option === "rebase") return { choice: "rebase", missing };
  if (!missing) return { choice: "vitality", missing };
  return { choice: "stash", missing: Math.max(0, missing - Math.round(maxHp * REST_HEAL_SHARE)) };
}

/** HP missing after a won fight, which the next stage starts without. */
export const missingAfterWin = ({ maxHp }: PlayerState, hpLeft: number) =>
  Math.min(maxHp - hpLeft, Math.floor(maxHp * (1 - HP_FLOOR_SHARE)));
