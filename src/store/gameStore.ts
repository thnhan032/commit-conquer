import { type StateCreator, create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import { CHAPTER_1 } from "@/data/chapter1";
import { strings } from "@/data/strings";
import {
  type CombatEvent,
  type ChapterNode,
  type CombatState,
  type EncounterConfig,
  type ForgeChoice,
  type PlayerState,
  applyForge,
  applyReward,
  createCombat,
  createPlayer,
  forgeOutcome,
  isEncounter,
  missingAfterWin,
  COMBO_MULTIPLIER,
  STAGING_CAP,
  resolveEndTurn,
  resolvePush,
} from "@/engine/combatEngine";
import { type OutputLine, executeCommand } from "@/engine/commandParser";
import {
  type GameFile,
  type GitState,
  createGitState,
  isCleanCommit,
  isDirty,
  isRestorable,
} from "@/engine/gitSimulator";

export type Pose = "idle" | "attack" | "hit";
/** Cards = mouse only, terminal = keyboard only. Both run the same commands. */
export type ControlMode = "cards" | "terminal";
/** Commands whose card needs a file picked before it can run. */
export type TargetVerb = "add" | "restore" | "unstage";
export type FloatTone = "damage" | "poison" | "muted" | "file" | "block" | "heal";

export interface Float {
  target: "hero" | "enemy";
  text: string;
  tone: FloatTone;
  /** Small tag above the number, e.g. CRIT!. It also makes the number bigger. */
  badge?: string;
  /** Second, smaller line, e.g. how much block was used up. */
  note?: string;
}

/** A tint on the hero: powered-up attack, poison damage, or relief after a cleanse. */
export type Aura = "power" | "poison" | "relief";

export interface Fx {
  /** Unique per beat, so the same effect twice in a row plays twice. */
  key: number;
  hero: Pose;
  enemy: Pose;
  /** At most one per target. */
  floats?: Float[];
  /** Big text across the stage, e.g. a push combo. */
  banner?: string;
  /** A slash arc across the enemy. */
  slash?: boolean;
  /** The energy barrier goes up, or takes a hit. */
  barrier?: "raise" | "block";
  aura?: Aura;
  /** Working Directory cards that react to this beat. */
  files?: { kind: "infected" | "cleansed"; ids: string[] };
}

export interface BattleStats {
  turns: number;
  commands: number;
  cleanCommits: number;
  poisonedCommits: number;
  restored: number;
  damage: number;
}

export interface LogLine extends OutputLine {
  id: number;
}

export interface Battle {
  /** Changes on every (re)start, so stale animations can detect they are over. */
  id: number;
  encounter: EncounterConfig;
  git: GitState;
  combat: CombatState;
  /** The hero as they walked in, which `rewind` goes back to. */
  hero: PlayerState;
  phase: "player" | "resolving" | "won" | "lost";
  stats: BattleStats;
  fx: Fx;
  log: LogLine[];
  hintLevel: 0 | 1 | 2;
  /** Bumped by `git status` to make risky file cards flash. */
  statusTick: number;
}

/** Progress of one mode. HP and relics follow from the cleared stages. */
export interface Save {
  started: boolean;
  completed: string[];
  statsByStage: Record<string, BattleStats>;
  /** HP below max that carries into the next stage. */
  missingHp: number;
  /** What was taken at the forge, once it has been used. */
  forge: ForgeChoice | null;
}

interface GameStore {
  /** What shows when no battle is running. */
  screen: "menu" | "map";
  /** The modes differ in difficulty, so each one keeps its own progress. */
  saves: Record<ControlMode, Save>;
  battle: Battle | null;
  controlMode: ControlMode;
  /** The card waiting for a file to be clicked, if any. */
  targeting: TargetVerb | null;
  input: string;
  /** Bumped to pull focus back to the terminal. */
  focusTick: number;
  history: string[];

  /** Restart the current mode from stage 1. The other mode is untouched. */
  newGame: () => void;
  openMap: () => void;
  openMenu: () => void;
  startBattle: (encounter: EncounterConfig) => void;
  /** Take one option at a rest node, which completes it. */
  chooseForge: (nodeId: string, option: "stash" | "rebase") => void;
  rewind: () => void;
  exitToMap: () => void;
  runCommand: (input: string) => Promise<void>;
  print: (lines: OutputLine[]) => void;
  setInput: (input: string) => void;
  prefill: (input: string) => void;
  setControlMode: (mode: ControlMode) => void;
  /** Pick up a targeted card, or put it down if it is already active. */
  toggleTargeting: (verb: TargetVerb) => void;
  cancelTargeting: () => void;
  setHintLevel: (level: Battle["hintLevel"]) => void;
}

const EMPTY_STATS: BattleStats = {
  turns: 0,
  commands: 0,
  cleanCommits: 0,
  poisonedCommits: 0,
  restored: 0,
  damage: 0,
};
const IDLE: Omit<Fx, "key"> = { hero: "idle", enemy: "idle" };
/** As long as the attack pose lasts. */
const WINDUP_MS = 350;
const IMPACT_MS = 700;
/** Lets the player see their push land before the enemy moves. */
const HANDOFF_MS = 500;
const LOG_LIMIT = 200;

let nextId = 1;
const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));
const infection = (files: GameFile[]): Fx["files"] => ({
  kind: "infected",
  ids: files.filter((f) => f.status === "poisoned").map((f) => f.id),
});
const appendLog = (log: LogLine[], lines: OutputLine[]) =>
  [...log, ...lines.map((l) => ({ ...l, id: nextId++ }))].slice(-LOG_LIMIT);

function newBattle(encounter: EncounterConfig, player: PlayerState): Battle {
  return {
    id: nextId++,
    encounter,
    hero: player,
    git: createGitState(encounter.setup),
    combat: createCombat(encounter, player),
    phase: "player",
    stats: { ...EMPTY_STATS, turns: 1 },
    fx: { ...IDLE, key: nextId++ },
    log: appendLog([], [{ text: strings.terminal.welcome(encounter.enemy.name), tone: "info" }]),
    hintLevel: 0,
    statusTick: 0,
  };
}

interface EventView {
  windup: Omit<Fx, "key">;
  impact: Omit<Fx, "key">;
  line: OutputLine;
}

/** How one combat event looks: who winds up, what floats, what gets logged. */
function present(event: CombatEvent, enemy: string, combo: boolean): EventView {
  const t = strings.terminal;
  const c = strings.combat;
  switch (event.type) {
    case "combo": {
      const banner = c.comboBanner(COMBO_MULTIPLIER);
      return {
        windup: { ...IDLE, banner },
        impact: { ...IDLE, banner },
        line: { text: t.combo, tone: "hint" },
      };
    }
    case "strike": {
      const { damage, block, heal } = event.effect;
      const { absorbed } = event;
      const dealt = damage - absorbed;
      const floats: Float[] = [];
      const crit = damage > 0 && event.commit.files.some((f) => f.status === "buff");
      if (dealt) {
        const badge = [crit && c.crit, combo && c.comboBanner(COMBO_MULTIPLIER)]
          .filter(Boolean)
          .join(" ");
        const note = absorbed ? c.loseBlock(absorbed) : undefined;
        floats.push({ target: "enemy", text: `-${dealt} HP`, tone: "damage", badge: badge || undefined, note });
      } else if (absorbed) {
        floats.push({ target: "enemy", text: c.blockedAll, tone: "block", note: c.loseBlock(absorbed) });
      }
      const gains = [block && c.gainBlock(block), heal && c.gainHp(heal)].filter(Boolean);
      if (gains.length) {
        floats.push({ target: "hero", text: gains.join(" "), tone: block ? "block" : "heal" });
      }
      if (!floats.length) floats.push({ target: "hero", text: c.miss, tone: "muted" });
      return {
        windup: {
          hero: damage ? "attack" : "idle",
          enemy: "idle",
          aura: crit || combo ? "power" : undefined,
        },
        impact: {
          hero: "idle",
          enemy: dealt ? "hit" : "idle",
          slash: damage > 0,
          barrier: block ? "raise" : undefined,
          floats,
        },
        line: {
          text: [t.strike(event.commit.id, damage, block, heal), absorbed && t.armorHit(absorbed)]
            .filter(Boolean)
            .join(" "),
          tone: "combat",
        },
      };
    }
    case "recoil":
      return {
        windup: { hero: "attack", enemy: "idle" },
        impact: {
          hero: "hit",
          enemy: "idle",
          aura: "poison",
          floats: [{ target: "hero", text: `${c.recoil} -${event.amount} HP`, tone: "poison" }],
        },
        line: { text: t.recoil(event.commit.id, event.amount), tone: "poison" },
      };
    case "poison":
      return {
        windup: IDLE,
        impact: {
          hero: "hit",
          enemy: "idle",
          aura: "poison",
          files: event.infected && infection([event.infected]),
          floats: [{ target: "hero", text: c.pierced(event.amount), tone: "poison" }],
        },
        line: {
          text: t.poison(
            event.files.map((f) => f.name).join(", "),
            event.amount,
            event.infected?.name,
          ),
          tone: "poison",
        },
      };
    case "enemyAttack": {
      const note = event.blocked ? c.loseBlock(event.blocked) : undefined;
      return {
        windup: { hero: "idle", enemy: "attack" },
        impact: {
          hero: event.amount ? "hit" : "idle",
          enemy: "idle",
          barrier: event.blocked ? "block" : undefined,
          floats: [
            event.amount
              ? { target: "hero", text: `-${event.amount} HP`, tone: "damage", note }
              : { target: "hero", text: c.blockedAll, tone: "block", note },
          ],
        },
        line: { text: t.enemyAttack(enemy, event.amount, event.blocked), tone: "combat" },
      };
    }
    case "inject": {
      const { files, staged } = event;
      const list = (all: GameFile[]) => all.map((f) => f.name).join(", ");
      return {
        windup: { hero: "idle", enemy: "attack" },
        impact: {
          ...IDLE,
          // Anything slipped into Staging shakes, trash included, so it gets noticed.
          files: { kind: "infected", ids: [...infection(files)!.ids, ...staged.map((f) => f.id)] },
          floats: [
            {
              target: "enemy",
              text: staged.length ? c.stagedIn(staged.length) : c.injected(files.length),
              tone: "file",
            },
          ],
        },
        line: {
          text: staged.length ? t.enemyStage(enemy, list(staged)) : t.enemyInject(enemy, list(files)),
          tone: "hint",
        },
      };
    }
    case "armor":
      return {
        windup: IDLE,
        impact: {
          ...IDLE,
          floats: [{ target: "enemy", text: c.gainBlock(event.amount), tone: "block" }],
        },
        line: { text: t.enemyArmor(enemy, event.amount), tone: "hint" },
      };
  }
}

const EMPTY_SAVE: Save = {
  started: false,
  completed: [],
  statsByStage: {},
  missingHp: 0,
  forge: null,
};

export const currentSave = (s: Pick<GameStore, "saves" | "controlMode">) => s.saves[s.controlMode];

/** The hero with every reward earned in this save, at the HP they carry. */
export function playerFor(save: Save): PlayerState {
  const rewarded = CHAPTER_1.filter((e) => save.completed.includes(e.id)).reduce(
    (player, e) => applyReward(player, e.reward),
    createPlayer(),
  );
  const player = save.forge ? applyForge(rewarded, save.forge) : rewarded;
  return { ...player, hp: Math.max(1, player.maxHp - save.missingHp) };
}

/** The part of the store kept in localStorage. */
type SaveData = Pick<GameStore, "saves" | "controlMode">;

function readSave(raw: unknown): Save {
  if (!raw || typeof raw !== "object") return EMPTY_SAVE;
  const { started, completed, statsByStage, missingHp, forge } = raw as Partial<Save>;
  return {
    started: started === true,
    completed: CHAPTER_1.map((e) => e.id).filter(
      (id) => Array.isArray(completed) && completed.includes(id),
    ),
    statsByStage: statsByStage && typeof statsByStage === "object" ? statsByStage : {},
    missingHp: typeof missingHp === "number" && missingHp > 0 ? Math.floor(missingHp) : 0,
    forge: forge === "stash" || forge === "vitality" || forge === "rebase" ? forge : null,
  };
}

/** Never trust localStorage: anything unreadable falls back to an empty save. */
function restoreSave(raw: unknown): Partial<GameStore> {
  if (!raw || typeof raw !== "object") return {};
  const { saves, controlMode, ...old } = raw as Partial<SaveData> & { hasSave?: boolean };
  return {
    controlMode: controlMode === "terminal" ? "terminal" : "cards",
    saves: {
      // Saves used to be shared by both modes; keep that progress under cards.
      cards: readSave(saves ? saves.cards : { ...old, started: old.hasSave }),
      terminal: readSave(saves?.terminal),
    },
  };
}

const createGame: StateCreator<GameStore> = (set, get) => {
  const patchBattle = (patch: (battle: Battle) => Partial<Battle>) =>
    set(({ battle }) => (battle ? { battle: { ...battle, ...patch(battle) } } : {}));

  /** Returns false when the battle was left or restarted midway. */
  async function playEvents(battleId: number, events: CombatEvent[]): Promise<boolean> {
    const alive = () => get().battle?.id === battleId;
    const combo = events.some((e) => e.type === "combo");
    for (const event of events) {
      if (!alive()) return false;
      const view = present(event, get().battle!.encounter.enemy.name, combo);
      patchBattle(() => ({ fx: { ...view.windup, key: nextId++ } }));
      await wait(WINDUP_MS);
      if (!alive()) return false;
      patchBattle((b) => ({
        fx: { ...view.impact, key: nextId++ },
        git: "git" in event ? event.git : b.git,
        combat: {
          ...b.combat,
          block: event.block,
          player: { ...b.combat.player, hp: event.playerHp },
          enemy: { ...b.combat.enemy, hp: event.enemyHp },
        },
        log: appendLog(b.log, [view.line]),
      }));
      await wait(IMPACT_MS);
    }
    return alive();
  }

  function finishBattle(combat: CombatState) {
    const { battle, saves, controlMode } = get();
    if (!battle) return;
    const { encounter } = battle;
    const won = combat.status === "won";
    patchBattle((b) => ({
      combat,
      phase: won ? "won" : "lost",
      fx: { ...IDLE, key: nextId++ },
      log: appendLog(b.log, [
        won
          ? { text: strings.terminal.won(encounter.enemy.name), tone: "success" }
          : { text: strings.terminal.lost, tone: "error" },
      ]),
    }));
    if (!won) return;
    const save = saves[controlMode];
    // Replaying a cleared stage is practice: it leaves the run's HP alone.
    const replay = save.completed.includes(encounter.id);
    set({
      saves: {
        ...saves,
        [controlMode]: {
          ...save,
          missingHp: replay ? save.missingHp : missingAfterWin(combat.player, combat.player.hp),
          completed: [...new Set([...save.completed, encounter.id])],
          statsByStage: { ...save.statsByStage, [encounter.id]: battle.stats },
        },
      },
    });
  }

  async function playPush({ combat, events }: ReturnType<typeof resolvePush>) {
    const battleId = get().battle!.id;
    if (!(await playEvents(battleId, events))) return;
    if (combat.status !== "ongoing") return finishBattle(combat);
    // The push used up the turn: empty the Energy orbs, pause, then hand over.
    patchBattle(() => ({ combat }));
    get().print([{ text: strings.terminal.autoEnd, tone: "info" }]);
    await wait(HANDOFF_MS);
    if (get().battle?.id === battleId) await playEndTurn();
  }

  async function playEndTurn() {
    const battle = get().battle!;
    const reply = resolveEndTurn(battle.combat, battle.git, battle.encounter);
    if (!(await playEvents(battle.id, reply.events))) return;
    if (reply.combat.status !== "ongoing") return finishBattle(reply.combat);

    patchBattle((b) => ({
      git: reply.git,
      combat: reply.combat,
      phase: "player",
      fx: { ...IDLE, key: nextId++ },
      stats: { ...b.stats, turns: reply.combat.turn },
      log: appendLog(b.log, [
        {
          text: strings.terminal.newTurn(reply.combat.turn, reply.missed, reply.combat.block),
          tone: reply.missed ? "hint" : "info",
        },
      ]),
    }));
  }

  return {
    screen: "menu",
    saves: { cards: EMPTY_SAVE, terminal: EMPTY_SAVE },
    battle: null,
    controlMode: "cards",
    targeting: null,
    input: "",
    focusTick: 0,
    history: [],

    newGame: () =>
      set((s) => ({
        screen: "map",
        battle: null,
        history: [],
        saves: { ...s.saves, [s.controlMode]: { ...EMPTY_SAVE, started: true } },
      })),
    openMap: () => set({ screen: "map" }),
    openMenu: () => set({ screen: "menu" }),
    startBattle: (encounter) =>
      set((s) => ({
        battle: newBattle(encounter, playerFor(currentSave(s))),
        targeting: null,
        input: "",
        focusTick: s.focusTick + 1,
      })),
    chooseForge: (nodeId, option) =>
      set((s) => {
        const save = currentSave(s);
        const node = CHAPTER_1.find((n) => n.id === nodeId);
        if (!node || isEncounter(node)) return {};
        if (save.completed.includes(nodeId) || !isUnlocked(node, save.completed)) return {};
        const { choice, missing } = forgeOutcome(option, playerFor(save));
        return {
          saves: {
            ...s.saves,
            [s.controlMode]: {
              ...save,
              forge: choice,
              missingHp: missing,
              completed: [...save.completed, nodeId],
            },
          },
        };
      }),
    // Restart from the stats the stage began with, not from a reward just earned.
    rewind: () =>
      set((s) =>
        s.battle
          ? {
              battle: newBattle(s.battle.encounter, s.battle.hero),
              targeting: null,
              input: "",
              focusTick: s.focusTick + 1,
            }
          : {},
      ),
    exitToMap: () => set({ battle: null, targeting: null, input: "" }),
    runCommand: async (raw) => {
      const input = raw.trim();
      const { battle, controlMode } = get();
      if (!input || battle?.phase !== "player") return;
      const result = executeCommand(
        battle.git,
        input,
        battle.combat.energy,
        battle.combat.player.atk,
      );
      set((s) => ({
        input: "",
        targeting: null,
        history: s.history.at(-1) === input ? s.history : [...s.history, input],
      }));
      patchBattle((b) => ({
        log: appendLog(b.log, [{ text: input, tone: "input" }, ...result.lines]),
        stats: { ...b.stats, commands: b.stats.commands + 1 },
      }));
      if (!result.ok) return;

      const { verb, git, cost, pushed = [], restored = 0 } = result;
      const combat = { ...battle.combat, energy: battle.combat.energy - cost };
      const attack = resolvePush(combat, pushed, { cli: controlMode === "terminal" });
      // `restoreFiles` replaces exactly the files it cleans.
      const cleansed = battle.git.workingDir
        .filter((f) => verb === "restore" && !git.workingDir.includes(f))
        .map((f) => f.id);
      const relief: Fx | undefined = cleansed.length
        ? {
            ...IDLE,
            key: nextId++,
            aura: cleansed.length > 1 ? "relief" : undefined,
            files: { kind: "cleansed", ids: cleansed },
          }
        : undefined;
      patchBattle((b) => ({
        git,
        combat,
        fx: relief ?? b.fx,
        hintLevel: 0,
        statusTick: b.statusTick + (verb === "status" ? 1 : 0),
        phase: verb === "push" || verb === "end" ? "resolving" : "player",
        stats: {
          ...b.stats,
          restored: b.stats.restored + restored,
          cleanCommits: b.stats.cleanCommits + pushed.filter(isCleanCommit).length,
          poisonedCommits: b.stats.poisonedCommits + pushed.filter((c) => c.isPoisoned).length,
          damage: b.stats.damage + combat.enemy.hp - attack.combat.enemy.hp,
        },
      }));
      if (verb === "push") await playPush(attack);
      else if (verb === "end") await playEndTurn();
    },
    print: (lines) => patchBattle((b) => ({ log: appendLog(b.log, lines) })),
    setInput: (input) => set({ input }),
    prefill: (input) => set((s) => ({ input, focusTick: s.focusTick + 1 })),
    setControlMode: (controlMode) => set({ controlMode }),
    toggleTargeting: (verb) => {
      const { battle, targeting, runCommand } = get();
      if (battle?.phase !== "player") return;
      if (targeting === verb) return set({ targeting: null });
      const { git, combat } = battle;
      const stagingFull = verb === "add" && git.stagingArea.length >= STAGING_CAP;
      const hasTarget =
        verb === "unstage"
          ? git.stagingArea.length > 0
          : git.workingDir.some((f) => isValidTarget(verb, f));
      // The pick could not succeed: run the command anyway so the player is told why.
      if (combat.energy < 1 || stagingFull || !hasTarget) {
        void runCommand(`git ${targetCommand(verb)} .`);
        return;
      }
      set({ targeting: verb });
    },
    cancelTargeting: () => set({ targeting: null }),
    setHintLevel: (hintLevel) => patchBattle(() => ({ hintLevel })),
  };
};

export const useGameStore = create<GameStore>()(
  persist(createGame, {
    name: "commit-and-conquer",
    storage: createJSONStorage(() => localStorage),
    partialize: ({ saves, controlMode }): SaveData => ({ saves, controlMode }),
    merge: (saved, current) => ({ ...current, ...restoreSave(saved) }),
    // `page.tsx` loads the save once the page has hydrated.
    skipHydration: true,
  }),
);

/** What follows `git` for a card that needs a file. */
export const targetCommand = (verb: TargetVerb) =>
  verb === "unstage" ? "restore --staged" : verb;

/** Whether `file`, from the zone the verb works on, can be picked. */
export const isValidTarget = (verb: TargetVerb, file: GameFile) =>
  verb === "add" ? isDirty(file) : verb === "restore" ? isRestorable(file) : true;

export const isUnlocked = (node: ChapterNode, completed: string[]) =>
  !node.requires.length || node.requires.some((id) => completed.includes(id));

export const isFinalStage = (encounter: EncounterConfig) =>
  encounter.id === CHAPTER_1[CHAPTER_1.length - 1].id;

export function totalStats(statsByStage: Record<string, BattleStats>): BattleStats {
  return Object.values(statsByStage).reduce(
    (sum, s) => ({
      turns: sum.turns + s.turns,
      commands: sum.commands + s.commands,
      cleanCommits: sum.cleanCommits + s.cleanCommits,
      poisonedCommits: sum.poisonedCommits + s.poisonedCommits,
      restored: sum.restored + s.restored,
      damage: sum.damage + s.damage,
    }),
    EMPTY_STATS,
  );
}
