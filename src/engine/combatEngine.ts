import {
  type Commit,
  type FileSpec,
  type GameFile,
  type GitState,
  injectFiles,
  injectStaged,
  isCleanCommit,
  isMerge,
  MAIN,
  roomLeft,
  spreadPoison,
  wipeWorkingDir,
} from "./gitSimulator";
import { pushFromRemote, spawnTeammateFix } from "./remote";
import type { Verb } from "./commandParser";
import { activeCurses, clearBoosts, corruptWorkingDir, curseCommit, curseRemote } from "./timeTravel";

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
/** The most changes the Working Directory holds, trash and poison included. Nothing gets past it. */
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
/** Branches besides main that a repo can hold, so the graph stays readable. */
export const MAX_SIDE_BRANCHES = 2;
/** Extra damage on commits a merge brought into main. */
export const MERGE_BURST = 0.4;
/** Taken at once for committing straight onto a locked main. Ignores block. */
export const LOCK_RECOIL = 15;
/** Block gained by a `git pull` that brings new commits in. */
export const PULL_BLOCK = 8;
/** Combo multiplier of the first push after `git rebase main`. */
export const REBASE_COMBO_MULTIPLIER = 2;
/** Per cursed commit on origin/main when the turn ends. Ignores block. */
export const CURSE_DAMAGE = 8;
/** What `git revert` gives back. */
export const REVERT_HEAL = 12;

/** Data only: the names and descriptions players read are in `src/i18n`, keyed by `id`. */
export interface Relic {
  id: string;
  sprite: string;
  /** Extra damage for each clean commit that contains an attack file. */
  cleanCommitBonus?: number;
  /** Extra Energy on the first turn of a combat. */
  firstTurnEnergy?: number;
  /** Block gained at the start of every player turn. */
  turnBlock?: number;
  /** Extra room in the Working Directory. */
  workingDirBonus?: number;
  /** `git switch -c` costs no Energy. */
  freeBranch?: boolean;
  /** A branch that already exists when a combat starts. */
  startBranch?: string;
  /** `git stash` costs no Energy. */
  freeStash?: boolean;
  /** Once per combat, a killing blow leaves this share of max HP instead. */
  reviveShare?: number;
  /** `git reset --soft` gives its Energy back, once per turn. */
  resetRefund?: boolean;
  /** Extra Energy every turn. */
  turnEnergy?: number;
  /** Damage dealt by each `git pull` that brings new commits in. */
  pullDamage?: number;
  /** HP healed by each `git push`. */
  pushHeal?: number;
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
  /** Committing straight onto main hurts for this many player turns. */
  | { type: "lock_main"; turns: number }
  /** Changes a file on main, so the next merge stops on a conflict. */
  | { type: "conflict"; file: string }
  /** `pierce` goes through block. */
  | { type: "attack"; damage: number; pierce?: boolean }
  /** Poisons every useful file in the Working Directory. */
  | { type: "corrupt_working_dir" }
  /** Poisons the latest unpushed commit, or waits for the next one. */
  | { type: "curse_commit" }
  /** Forces a cursed commit onto origin/main. */
  | { type: "curse_remote" }
  /** The enemy pushes to origin/main, which then is ahead of the local main. */
  | { type: "remote_commit"; message: string }
  /** `git push` is refused during the next player turn. */
  | { type: "lock_push" }
  /** Every useful file not yet staged is lost. */
  | { type: "wipe_working_dir" }
  /** A teammate publishes a commit on `teammate/fix`, ready to cherry-pick. */
  | { type: "teammate_fix"; message: string; files: FileSpec[] };

export interface EnemyIntent {
  /** Which move this is: its label and description are in `src/i18n` under this id. */
  id: string;
  actions: EnemyAction[];
}

export interface EnemyConfig {
  name: string;
  sprite: string;
  maxHp: number;
  /** Block the enemy begins the fight with. It stays until broken. */
  startBlock?: number;
  /** The block stops every hit whole, until a Merge Burst shatters it. */
  burstOnly?: boolean;
  /** Loops forever. */
  turnPattern: EnemyIntent[];
  /** Second phase: replaces the pattern once HP falls to this share of the maximum. */
  /** `id` names the phase's banner in `src/i18n`, when it has its own. */
  enrage?: { below: number; id?: string; turnPattern: EnemyIntent[] };
}

export interface EnemyState extends EnemyConfig {
  hp: number;
  intent: EnemyIntent;
}

export type Reward =
  | { type: "maxHp"; amount: number }
  | { type: "relic"; relic: Relic }
  | { type: "forge" }
  | { type: "victory" };

interface NodeBase {
  id: string;
  /** Position on the map, such as "2A". */
  step: string;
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
  /** Set when the numbers differ from the Chapter 1 forge. */
  rest?: RestRules;
}

export interface RestRules {
  /** Attack gained by `rebase`. */
  atk: number;
  /** Max HP gained when healing while already full. 0 = healing is not offered then. */
  fullHpMaxHp: number;
  /** Share of max HP that healing restores, `REST_HEAL_SHARE` when not set. */
  healShare?: number;
}

export const FORGE_RULES: RestRules = { atk: REBASE_ATK, fullHpMaxHp: REST_MAX_HP };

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
  /** Player turns, this one included, during which main stays locked. */
  lockedTurns: number;
  /** The enemy is in its second phase. */
  enraged: boolean;
  /** Turn on which the current pattern started. */
  patternStart: number;
  status: "ongoing" | "won" | "lost";
  /** The revive relic has been used up in this fight. */
  revived?: boolean;
  /** The reset refund has been used this turn. */
  refundUsed?: boolean;
}

/** One visible beat of a turn. Carries the totals after it lands. */
export type CombatEvent = {
  playerHp: number;
  enemyHp: number;
  block: number;
  enemyBlock: number;
} & (
  | { type: "combo"; multiplier: number }
  /** `absorbed` is the part of the damage the enemy's block took. */
  | { type: "strike"; commit: Commit; effect: CommitEffect; absorbed: number }
  | { type: "armorBreak" }
  | { type: "armor"; amount: number }
  | { type: "lockRecoil"; commit: Commit; amount: number }
  | { type: "guard"; amount: number }
  | { type: "lock"; turns: number }
  | { type: "conflict"; file: string; git: GitState }
  | { type: "enrage"; id?: string }
  | { type: "sync"; damage: number; absorbed: number; gained: number }
  | { type: "heal"; amount: number }
  | { type: "remote"; message: string; git: GitState }
  | { type: "lockPush"; git: GitState }
  | { type: "wipe"; files: GameFile[]; git: GitState }
  | { type: "teammate"; commit: Commit; git: GitState }
  | { type: "recoil"; commit: Commit; amount: number }
  | { type: "poison"; files: GameFile[]; amount: number; infected?: GameFile; git: GitState }
  | { type: "enemyAttack"; amount: number; blocked: number; pierce: boolean }
  /** `bounced` names the files the enemy could not fit in. */
  | { type: "inject"; files: GameFile[]; staged: GameFile[]; bounced: string[]; git: GitState }
  | { type: "curse"; amount: number; stacks: number }
  | { type: "corrupt"; files: GameFile[]; git: GitState }
  /** `commit` is missing when the curse has to wait for the next one. */
  | { type: "hex"; commit?: Commit; git: GitState }
  | { type: "forced"; commit: Commit; git: GitState }
  | { type: "revive"; amount: number }
);

export function createPlayer(): PlayerState {
  return { hp: BASE_HP, maxHp: BASE_HP, atk: BASE_ATK, relics: [] };
}

type RelicStat =
  | "cleanCommitBonus"
  | "firstTurnEnergy"
  | "turnBlock"
  | "workingDirBonus"
  | "turnEnergy"
  | "pullDamage"
  | "pushHeal";

const relicTotal = (player: PlayerState, key: RelicStat) =>
  player.relics.reduce((sum, r) => sum + (r[key] ?? 0), 0);

export const cleanCommitBonus = (player: PlayerState) => relicTotal(player, "cleanCommitBonus");
export const maxEnergy = (player: PlayerState) => MAX_ENERGY + relicTotal(player, "turnEnergy");
export const workingDirCap = (player: PlayerState) =>
  WORKING_DIR_CAP + relicTotal(player, "workingDirBonus");
/** Energy price of `git switch -c`. */
export const branchCost = (player: PlayerState) => (player.relics.some((r) => r.freeBranch) ? 0 : 1);
export const startBranches = (player: PlayerState) =>
  player.relics.flatMap((r) => (r.startBranch ? [r.startBranch] : []));

export const hasFreeStash = (player: PlayerState) => player.relics.some((r) => r.freeStash);

/** HP a killing blow leaves, or 0 when nothing can save the hero. */
const reviveHp = ({ maxHp, relics }: PlayerState, used = false) => {
  const share = used ? 0 : Math.max(0, ...relics.map((r) => r.reviveShare ?? 0));
  return Math.round(maxHp * share);
};

/** Settle a command that just ran: its Energy, the reset refund, and the revert heal. */
export function payFor(
  combat: CombatState,
  verb: Verb,
  cost: number,
): { combat: CombatState; refunded: number; healed: number } {
  const { player } = combat;
  const refunded =
    verb === "reset" && !combat.refundUsed && player.relics.some((r) => r.resetRefund) ? cost : 0;
  const healed = verb === "revert" ? Math.min(REVERT_HEAL, player.maxHp - player.hp) : 0;
  return {
    refunded,
    healed,
    combat: {
      ...combat,
      energy: combat.energy - cost + refunded,
      refundUsed: combat.refundUsed || refunded > 0,
      player: { ...player, hp: player.hp + healed },
    },
  };
}

export function createCombat(encounter: EncounterConfig, player: PlayerState): CombatState {
  const { enemy } = encounter;
  return {
    player,
    enemy: { ...enemy, hp: enemy.maxHp, intent: enemy.turnPattern[0] },
    turn: 1,
    energy: maxEnergy(player) + relicTotal(player, "firstTurnEnergy"),
    block: relicTotal(player, "turnBlock"),
    enemyBlock: enemy.startBlock ?? 0,
    lockedTurns: 0,
    enraged: false,
    patternStart: 1,
    status: "ongoing",
  };
}

export interface AttackOptions {
  /** The push was typed in Terminal mode. */
  cli?: boolean;
  /** `git rebase main` ran since the last push. */
  rebased?: boolean;
}

export interface CommitEffect {
  damage: number;
  block: number;
  heal: number;
}

/** A merge commit holds no files of its own, and a cherry-picked one already struck. */
const strikes = (c: Commit) => !isMerge(c) && !c.applied;

export const isCombo = (commits: Commit[]) =>
  commits.filter((c) => strikes(c) && isCleanCommit(c)).length >= COMBO_COMMITS;

export const comboMultiplier = ({ rebased }: AttackOptions) =>
  rebased ? REBASE_COMBO_MULTIPLIER : COMBO_MULTIPLIER;

/** What one commit does when it is pushed. */
export function commitEffect(
  commit: Commit,
  player: PlayerState,
  { cli = false, rebased = false, combo = false }: AttackOptions & { combo?: boolean } = {},
): CommitEffect {
  if (commit.isPoisoned) return { damage: 0, block: 0, heal: 0 };
  const count = (status: GameFile["status"]) =>
    commit.files.filter((f) => f.status === status).length;
  const attacks = count("weapon");
  const clean = isCleanCommit(commit);
  const trashFactor = 0.5 ** count("trash");
  const comboFactor = combo ? comboMultiplier({ rebased }) : 1;
  const burstFactor = commit.burst ? 1 + MERGE_BURST : 1;

  // Buffs go to the strongest attacks, which only differ after a `git stash pop`.
  const hits = commit.files
    .filter((f) => f.status === "weapon")
    .map((f) => player.atk + (f.boost ?? 0))
    .sort((a, b) => b - a);
  const sum = (values: number[]) => values.reduce((total, value) => total + value, 0);
  let damage = sum(hits) + sum(hits.slice(0, count("buff"))) * (BUFF_MULTIPLIER - 1);
  if (clean && attacks) damage += cleanCommitBonus(player);
  if (clean && cli) damage *= 1 + CLI_BONUS;
  return {
    damage: Math.round(damage * trashFactor * comboFactor * burstFactor),
    block: Math.round(count("shield") * SHIELD_BLOCK * trashFactor * comboFactor),
    heal: Math.round(count("heal") * HEAL_AMOUNT * trashFactor),
  };
}

/** The totals while commits and relics land one by one. */
interface Running extends Totals {
  events: CombatEvent[];
  revived?: boolean;
}

const startRun = (combat: CombatState): Running => ({
  playerHp: combat.player.hp,
  enemyHp: combat.enemy.hp,
  block: combat.block,
  enemyBlock: combat.enemyBlock,
  status: combat.status,
  events: [],
  revived: combat.revived,
});

const snapshot = ({ playerHp, enemyHp, block, enemyBlock }: Running) => ({
  playerHp,
  enemyHp,
  block,
  enemyBlock,
});

/** One commit takes effect. */
function strike(
  run: Running,
  combat: CombatState,
  commit: Commit,
  options: AttackOptions & { combo?: boolean },
) {
  const { player } = combat;
  const { burstOnly } = combat.enemy;
  const effect = commitEffect(commit, player, options);
  effect.heal = Math.min(effect.heal, player.maxHp - run.playerHp);
  if (burstOnly && run.enemyBlock && commit.burst && effect.damage) {
    run.enemyBlock = 0;
    run.events.push({ type: "armorBreak", ...snapshot(run) });
  }
  // Burst-only armor stops the whole hit and loses nothing.
  const absorbed =
    burstOnly && run.enemyBlock ? effect.damage : Math.min(run.enemyBlock, effect.damage);
  if (!burstOnly) run.enemyBlock -= absorbed;
  run.enemyHp = Math.max(0, run.enemyHp - (effect.damage - absorbed));
  run.playerHp += effect.heal;
  run.block += effect.block;
  run.events.push({ type: "strike", commit, effect, absorbed, ...snapshot(run) });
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
  const run = startRun(combat);
  const combo = isCombo(commits);
  if (combo) {
    run.events.push({ type: "combo", multiplier: comboMultiplier(options), ...snapshot(run) });
  }

  for (const commit of commits.filter(strikes)) {
    if (commit.isPoisoned) {
      run.playerHp = Math.max(0, run.playerHp - POISON_RECOIL);
      run.events.push({ type: "recoil", commit, amount: POISON_RECOIL, ...snapshot(run) });
      const back = run.playerHp ? 0 : reviveHp(combat.player, run.revived);
      if (back) {
        run.playerHp = back;
        run.revived = true;
        run.events.push({ type: "revive", amount: back, ...snapshot(run) });
      }
    } else {
      strike(run, combat, commit, { ...options, combo });
    }
    if (run.enemyHp === 0) run.status = "won";
    else if (run.playerHp === 0) run.status = "lost";
    if (run.status !== "ongoing") break;
  }

  if (commits.length && run.status === "ongoing") {
    const { player } = combat;
    const amount = Math.min(relicTotal(player, "pushHeal"), player.maxHp - run.playerHp);
    if (amount > 0) {
      run.playerHp += amount;
      run.events.push({ type: "heal", amount, ...snapshot(run) });
    }
  }
  const next = withTotals(combat, run);
  return {
    combat: commits.length ? { ...next, energy: 0, revived: run.revived } : next,
    events: run.events,
  };
}

/** A cherry-picked commit lands at once, without ending the turn. */
export function resolvePick(
  combat: CombatState,
  commit: Commit,
  { cli }: AttackOptions = {},
): { combat: CombatState; events: CombatEvent[] } {
  const run = startRun(combat);
  strike(run, combat, commit, { cli });
  if (run.enemyHp === 0) run.status = "won";
  return { combat: withTotals(combat, run), events: run.events };
}

/** `git pull` brought commits in: the synced main defends, and CI/CD may strike. */
export function resolvePull(combat: CombatState): { combat: CombatState; events: CombatEvent[] } {
  const run = startRun(combat);
  const damage = relicTotal(combat.player, "pullDamage");
  const absorbed = Math.min(run.enemyBlock, damage);
  run.enemyBlock -= absorbed;
  run.enemyHp = Math.max(0, run.enemyHp - (damage - absorbed));
  run.block += PULL_BLOCK;
  run.events.push({ type: "sync", damage, absorbed, gained: PULL_BLOCK, ...snapshot(run) });
  if (run.enemyHp === 0) run.status = "won";
  return { combat: withTotals(combat, run), events: run.events };
}

/** Committing straight onto a locked main bites back at once. */
export function resolveCommit(
  combat: CombatState,
  commit: Commit,
): { combat: CombatState; events: CombatEvent[] } {
  if (!combat.lockedTurns || commit.branch !== MAIN) return { combat, events: [] };
  const playerHp = Math.max(0, combat.player.hp - LOCK_RECOIL);
  const { block, enemyBlock } = combat;
  const enemyHp = combat.enemy.hp;
  return {
    combat: withTotals(combat, {
      playerHp,
      enemyHp,
      block,
      enemyBlock,
      status: playerHp ? combat.status : "lost",
    }),
    events: [
      { type: "lockRecoil", commit, amount: LOCK_RECOIL, playerHp, enemyHp, block, enemyBlock },
    ],
  };
}

/** Keeping main's version of a conflict gives up the burst, and guards the hero instead. */
export function resolveConflict(
  combat: CombatState,
  side: "ours" | "theirs",
): { combat: CombatState; events: CombatEvent[] } {
  if (side === "ours") return { combat, events: [] };
  const block = combat.block + SHIELD_BLOCK;
  const { enemyBlock } = combat;
  return {
    combat: { ...combat, block },
    events: [
      {
        type: "guard",
        amount: SHIELD_BLOCK,
        playerHp: combat.player.hp,
        enemyHp: combat.enemy.hp,
        block,
        enemyBlock,
      },
    ],
  };
}

/** The parts of a successful command that the fight reacts to. */
export interface CommandOutcome {
  verb?: string;
  commit?: Commit;
  side?: "ours" | "theirs";
  pushed?: Commit[];
  picked?: Commit;
  rebased?: boolean;
}

/** What a command that just succeeded does to the fight, apart from ending the turn. */
export function resolveCommand(
  combat: CombatState,
  { verb, commit, side, pushed, picked, rebased }: CommandOutcome,
  options: AttackOptions = {},
): { combat: CombatState; events: CombatEvent[] } {
  if (commit) return resolveCommit(combat, commit);
  if (side) return resolveConflict(combat, side);
  if (picked) return resolvePick(combat, picked, options);
  if (verb === "pull") return resolvePull(combat);
  return resolvePush(combat, pushed ?? [], { ...options, rebased });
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
  // The turn that just ended used up one turn of any lock.
  let lockedTurns = Math.max(0, combat.lockedTurns - 1);
  const enemyHp = combat.enemy.hp;
  let revived = combat.revived;
  const events: CombatEvent[] = [];
  // A push lock only lasts for the player turn that just ended.
  if (git.pushLocked) git = { ...git, pushLocked: false };
  const lost = () => ({
    combat: { ...withTotals(combat, { playerHp, enemyHp, block, enemyBlock, status: "lost" }), revived },
    git,
    events,
    missed: 0,
  });
  /** Called after every hit: true when the hero is down for good. */
  const fallen = () => {
    if (playerHp > 0) return false;
    const back = reviveHp(combat.player, revived);
    if (!back) return true;
    playerHp = back;
    revived = true;
    events.push({ type: "revive", amount: back, playerHp, enemyHp, block, enemyBlock });
    return false;
  };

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
    if (fallen()) return lost();
  }

  // Curses forced on this turn start biting on the next one.
  const stacks = activeCurses(git).length;
  if (stacks) {
    const amount = stacks * CURSE_DAMAGE;
    playerHp = Math.max(0, playerHp - amount);
    events.push({ type: "curse", amount, stacks, playerHp, enemyHp, block, enemyBlock });
    if (fallen()) return lost();
  }

  for (const action of combat.enemy.intent.actions) {
    if (action.type === "attack") {
      const pierce = action.pierce === true;
      const blocked = pierce ? 0 : Math.min(block, action.damage);
      const amount = action.damage - blocked;
      block -= blocked;
      playerHp = Math.max(0, playerHp - amount);
      events.push({ type: "enemyAttack", amount, blocked, pierce, playerHp, enemyHp, block, enemyBlock });
      if (fallen()) return lost();
    } else if (action.type === "lock_main") {
      lockedTurns = action.turns;
      events.push({ type: "lock", turns: action.turns, playerHp, enemyHp, block, enemyBlock });
    } else if (action.type === "conflict") {
      git = { ...git, conflict: action.file };
      events.push({ type: "conflict", file: action.file, git, playerHp, enemyHp, block, enemyBlock });
    } else if (action.type === "block") {
      enemyBlock += action.amount;
      events.push({ type: "armor", amount: action.amount, playerHp, enemyHp, block, enemyBlock });
    } else if (action.type === "remote_commit") {
      git = pushFromRemote(git, action.message).git;
      events.push({ type: "remote", message: action.message, git, playerHp, enemyHp, block, enemyBlock });
    } else if (action.type === "lock_push") {
      git = { ...git, pushLocked: true };
      events.push({ type: "lockPush", git, playerHp, enemyHp, block, enemyBlock });
    } else if (action.type === "wipe_working_dir") {
      const wiped = wipeWorkingDir(git);
      git = wiped.git;
      events.push({ type: "wipe", files: wiped.removed, git, playerHp, enemyHp, block, enemyBlock });
    } else if (action.type === "teammate_fix") {
      git = spawnTeammateFix(git, action.message, action.files);
      const commit = git.commits[git.commits.length - 1];
      events.push({ type: "teammate", commit, git, playerHp, enemyHp, block, enemyBlock });
    } else if (action.type === "corrupt_working_dir") {
      const corrupted = corruptWorkingDir(git);
      git = corrupted.git;
      events.push({ type: "corrupt", files: corrupted.files, git, playerHp, enemyHp, block, enemyBlock });
    } else if (action.type === "curse_commit") {
      const cursed = curseCommit(git);
      git = cursed.git;
      events.push({ type: "hex", commit: cursed.commit, git, playerHp, enemyHp, block, enemyBlock });
    } else if (action.type === "curse_remote") {
      const forced = curseRemote(git, "curse");
      git = forced.git;
      events.push({ type: "forced", commit: forced.commit, git, playerHp, enemyHp, block, enemyBlock });
    } else {
      // What fits neither in Staging nor in the Working Directory bounces off.
      const staging = action.type === "inject_staged" ? STAGING_CAP - git.stagingArea.length : 0;
      const room = Math.max(0, staging) + roomLeft(git, workingDirCap(combat.player));
      const fits = action.files.slice(0, room);
      const bounced = action.files.slice(room).map((f) => f.name);
      const injected =
        action.type === "inject_staged"
          ? injectStaged(git, fits, STAGING_CAP)
          : { ...injectFiles(git, fits), staged: [] };
      git = injected.git;
      const { added: files, staged } = injected;
      events.push({ type: "inject", files, staged, bounced, git, playerHp, enemyHp, block, enemyBlock });
    }
  }

  const { supply } = encounter;
  const draw = supply[(combat.turn - 1) % supply.length];
  const drawn = draw.slice(0, roomLeft(git, workingDirCap(combat.player)));
  git = clearBoosts(injectFiles(git, drawn).git);

  const next = withTotals(combat, {
    playerHp,
    enemyHp,
    block: relicTotal(combat.player, "turnBlock"),
    enemyBlock,
    status: "ongoing",
  });
  const turn = combat.turn + 1;
  const { enrage, maxHp } = next.enemy;
  const enraging = !combat.enraged && enrage !== undefined && enemyHp <= maxHp * enrage.below;
  if (enraging) {
    events.push({ type: "enrage", id: enrage.id, playerHp, enemyHp, block: next.block, enemyBlock });
  }
  const enraged = combat.enraged || enraging;
  const patternStart = enraging ? turn : combat.patternStart;
  const turnPattern = enraged && enrage ? enrage.turnPattern : next.enemy.turnPattern;
  return {
    git,
    events,
    missed: draw.length - drawn.length,
    combat: {
      ...next,
      turn,
      lockedTurns,
      enraged,
      patternStart,
      energy: maxEnergy(combat.player),
      revived,
      refundUsed: false,
      enemy: { ...next.enemy, intent: turnPattern[(turn - patternStart) % turnPattern.length] },
    },
  };
}

/** Damage the enemy has announced for this turn that block can still stop. */
export const incomingDamage = ({ enemy }: CombatState) =>
  enemy.intent.actions.reduce(
    (sum, a) => sum + (a.type === "attack" && !a.pierce ? a.damage : 0),
    0,
  );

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
export function applyForge(
  player: PlayerState,
  choice: ForgeChoice,
  rules: RestRules = FORGE_RULES,
): PlayerState {
  if (choice === "vitality") return raiseMaxHp(player, rules.fullHpMaxHp);
  if (choice === "rebase") return { ...player, atk: player.atk + rules.atk };
  return player;
}

/** What picking an option does to a player who is missing `maxHp - hp`. */
export function forgeOutcome(
  option: "stash" | "rebase",
  { hp, maxHp }: PlayerState,
  rules: RestRules = FORGE_RULES,
): { choice: ForgeChoice; missing: number } {
  const missing = maxHp - hp;
  if (option === "rebase") return { choice: "rebase", missing };
  if (!missing && rules.fullHpMaxHp) return { choice: "vitality", missing };
  const heal = Math.round(maxHp * (rules.healShare ?? REST_HEAL_SHARE));
  return { choice: "stash", missing: Math.max(0, missing - heal) };
}

/** HP missing after a won fight, which the next stage starts without. */
export const missingAfterWin = ({ maxHp }: PlayerState, hpLeft: number) =>
  Math.min(maxHp - hpLeft, Math.floor(maxHp * (1 - HP_FLOOR_SHARE)));
