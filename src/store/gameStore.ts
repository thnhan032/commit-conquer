import { type StateCreator, create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import { CHAPTER_1 } from "@/data/chapter1";
import { strings } from "@/data/strings";
import {
  type CombatEvent,
  type CombatState,
  type EncounterConfig,
  type PlayerState,
  applyReward,
  createCombat,
  createPlayer,
  resolveEnemyTurn,
  resolvePush,
} from "@/engine/combatEngine";
import { type OutputLine, executeCommand } from "@/engine/commandParser";
import {
  type Commit,
  type GameFile,
  type GitState,
  createGitState,
  isDirty,
  isRestorable,
} from "@/engine/gitSimulator";

export type Pose = "idle" | "attack" | "hit";
/** Cards = mouse only, terminal = keyboard only. Both run the same commands. */
export type ControlMode = "cards" | "terminal";
/** Commands whose card needs a file picked before it can run. */
export type TargetVerb = "add" | "restore";
export type FloatTone = "damage" | "poison" | "muted" | "file";

export interface Fx {
  key: number;
  hero: Pose;
  enemy: Pose;
  float?: { target: "hero" | "enemy"; text: string; tone: FloatTone };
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
const WINDUP_MS = 340;
const IMPACT_MS = 700;
const LOG_LIMIT = 200;

let nextId = 1;
const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));
const isClean = (c: Commit) => !c.isPoisoned && c.files.every((f) => f.status === "weapon");
const appendLog = (log: LogLine[], lines: OutputLine[]) =>
  [...log, ...lines.map((l) => ({ ...l, id: nextId++ }))].slice(-LOG_LIMIT);

function newBattle(encounter: EncounterConfig, player: PlayerState): Battle {
  return {
    id: nextId++,
    encounter,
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
function present(event: CombatEvent, enemy: string): EventView {
  const t = strings.terminal;
  switch (event.type) {
    case "hit":
      return {
        windup: { hero: "attack", enemy: "idle" },
        impact: {
          hero: "idle",
          enemy: event.amount ? "hit" : "idle",
          float: event.amount
            ? { target: "enemy", text: `-${event.amount} HP`, tone: "damage" }
            : { target: "enemy", text: strings.combat.miss, tone: "muted" },
        },
        line: {
          text: event.amount ? t.hit(event.commit.id, event.amount) : t.noDamage(event.commit.id),
          tone: "combat",
        },
      };
    case "recoil":
      return {
        windup: { hero: "attack", enemy: "idle" },
        impact: {
          hero: "hit",
          enemy: "idle",
          float: {
            target: "hero",
            text: `${strings.combat.recoil} -${event.amount} HP`,
            tone: "poison",
          },
        },
        line: { text: t.recoil(event.commit.id, event.amount), tone: "poison" },
      };
    case "enemyAttack":
      return {
        windup: { hero: "idle", enemy: "attack" },
        impact: {
          hero: "hit",
          enemy: "idle",
          float: { target: "hero", text: `-${event.amount} HP`, tone: "damage" },
        },
        line: { text: t.enemyAttack(enemy, event.amount), tone: "combat" },
      };
    case "inject":
      return {
        windup: { hero: "idle", enemy: "attack" },
        impact: {
          hero: "idle",
          enemy: "idle",
          float: { target: "enemy", text: strings.combat.injected(event.files.length), tone: "file" },
        },
        line: {
          text: t.enemyInject(enemy, event.files.map((f) => f.name).join(", ")),
          tone: "hint",
        },
      };
  }
}

const EMPTY_SAVE: Save = { started: false, completed: [], statsByStage: {} };

export const currentSave = (s: Pick<GameStore, "saves" | "controlMode">) => s.saves[s.controlMode];

/** The hero with every reward earned in this save. */
export const playerFor = (save: Save): PlayerState =>
  CHAPTER_1.filter((e) => save.completed.includes(e.id)).reduce(
    (player, e) => applyReward(player, e.reward),
    createPlayer(),
  );

/** The part of the store kept in localStorage. */
type SaveData = Pick<GameStore, "saves" | "controlMode">;

function readSave(raw: unknown): Save {
  if (!raw || typeof raw !== "object") return EMPTY_SAVE;
  const { started, completed, statsByStage } = raw as Partial<Save>;
  return {
    started: started === true,
    completed: CHAPTER_1.map((e) => e.id).filter(
      (id) => Array.isArray(completed) && completed.includes(id),
    ),
    statsByStage: statsByStage && typeof statsByStage === "object" ? statsByStage : {},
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
    for (const event of events) {
      if (!alive()) return false;
      const view = present(event, get().battle!.encounter.enemy.name);
      patchBattle(() => ({ fx: { ...view.windup, key: nextId++ } }));
      await wait(WINDUP_MS);
      if (!alive()) return false;
      patchBattle((b) => ({
        fx: { ...view.impact, key: nextId++ },
        git: event.type === "inject" ? event.git : b.git,
        combat: {
          ...b.combat,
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
    set({
      saves: {
        ...saves,
        [controlMode]: {
          ...save,
          completed: [...new Set([...save.completed, encounter.id])],
          statsByStage: { ...save.statsByStage, [encounter.id]: battle.stats },
        },
      },
    });
  }

  async function resolveTurn(attack: ReturnType<typeof resolvePush>) {
    const battle = get().battle!;
    if (!(await playEvents(battle.id, attack.events))) return;
    if (attack.combat.status !== "ongoing") return finishBattle(attack.combat);

    const reply = resolveEnemyTurn(attack.combat, get().battle!.git, battle.encounter);
    if (!(await playEvents(battle.id, reply.events))) return;
    if (reply.combat.status !== "ongoing") return finishBattle(reply.combat);

    patchBattle((b) => ({
      git: reply.git,
      combat: reply.combat,
      phase: "player",
      fx: { ...IDLE, key: nextId++ },
      stats: { ...b.stats, turns: reply.combat.turn },
      log: appendLog(b.log, [
        { text: strings.terminal.newTurn(reply.combat.turn), tone: "info" },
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
    // Restart from the stats the stage began with, not from a reward just earned.
    rewind: () =>
      set((s) =>
        s.battle
          ? {
              battle: newBattle(s.battle.encounter, s.battle.combat.player),
              targeting: null,
              input: "",
              focusTick: s.focusTick + 1,
            }
          : {},
      ),
    exitToMap: () => set({ battle: null, targeting: null, input: "" }),
    runCommand: async (raw) => {
      const input = raw.trim();
      const { battle } = get();
      if (!input || battle?.phase !== "player") return;
      const result = executeCommand(battle.git, input);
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

      const pushed = result.pushed ?? [];
      const attack = resolvePush(battle.combat, pushed, {
        cli: get().controlMode === "terminal",
      });
      patchBattle((b) => ({
        git: result.git,
        hintLevel: 0,
        statusTick: b.statusTick + (result.verb === "status" ? 1 : 0),
        phase: result.verb === "push" ? "resolving" : "player",
        stats: {
          ...b.stats,
          restored: b.stats.restored + (result.restored ?? 0),
          cleanCommits: b.stats.cleanCommits + pushed.filter(isClean).length,
          poisonedCommits: b.stats.poisonedCommits + pushed.filter((c) => c.isPoisoned).length,
          damage: b.stats.damage + battle.combat.enemy.hp - attack.combat.enemy.hp,
        },
      }));
      if (result.verb === "push") await resolveTurn(attack);
    },
    print: (lines) => patchBattle((b) => ({ log: appendLog(b.log, lines) })),
    setInput: (input) => set({ input }),
    prefill: (input) => set((s) => ({ input, focusTick: s.focusTick + 1 })),
    setControlMode: (controlMode) => set({ controlMode }),
    toggleTargeting: (verb) => {
      const { battle, targeting, runCommand } = get();
      if (battle?.phase !== "player") return;
      if (targeting === verb) return set({ targeting: null });
      // Nothing to click: run the command anyway so the player is told why.
      if (!battle.git.workingDir.some((f) => isValidTarget(verb, f))) {
        void runCommand(`git ${verb} .`);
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

export const isValidTarget = (verb: TargetVerb, file: GameFile) =>
  verb === "add" ? isDirty(file) : isRestorable(file);

export const isUnlocked = (encounter: EncounterConfig, completed: string[]) =>
  encounter.requires.every((id) => completed.includes(id));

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
