import { type StateCreator, create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import { ALL_NODES, chapterById, chapterOf, isChapterDone, isChapterOpen } from "@/data/chapters";
import i18n, { DEFAULT_LOCALE, type Locale, isLocale, t } from "@/i18n";
import { enrageLabel } from "@/i18n/content";
import {
  type CombatEvent,
  type ChapterNode,
  type CombatState,
  type EncounterConfig,
  type ForgeChoice,
  type PlayerState,
  applyForge,
  applyReward,
  branchCost,
  createCombat,
  createPlayer,
  forgeOutcome,
  hasFreeStash,
  isEncounter,
  payFor,
  missingAfterWin,
  STAGING_CAP,
  comboMultiplier,
  resolveCommand,
  resolveEndTurn,
  startBranches,
  workingDirCap,
} from "@/engine/combatEngine";
import { type CommandRules, type OutputLine, executeCommand } from "@/engine/commandParser";
import {
  type GameFile,
  type GitState,
  createGitState,
  isCleanCommit,
  isDirty,
  isMerge,
  isRestorable,
  TEAMMATE_BRANCH,
} from "@/engine/gitSimulator";
import { POP_BONUS, stashedFiles } from "@/engine/timeTravel";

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
  /** Every commit sent to origin/main, clean or not. */
  commitsPushed: number;
}

export interface LogLine extends OutputLine {
  id: number;
  /** Branch the prompt showed when this command was typed. */
  branch?: string;
}

export interface Battle {
  /** Changes on every (re)start, so stale animations can detect they are over. */
  id: number;
  encounter: EncounterConfig;
  chapter: number;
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

/** What one chapter's run carries from stage to stage. */
export interface ChapterRun {
  /** HP below max that carries into the next stage. */
  missingHp: number;
  /** What was taken at the chapter's rest node, once it has been used. */
  forge: ForgeChoice | null;
}

/** Progress of one mode. HP and relics follow from the cleared stages. */
export interface Save {
  started: boolean;
  completed: string[];
  statsByStage: Record<string, BattleStats>;
  /** The chapter the map shows. */
  chapter: number;
  /** By chapter number. */
  runs: Record<number, ChapterRun>;
}

interface GameStore {
  /** What shows when no battle is running. */
  screen: "menu" | "map";
  /** The modes differ in difficulty, so each one keeps its own progress. */
  saves: Record<ControlMode, Save>;
  battle: Battle | null;
  controlMode: ControlMode;
  /** Language of every text in the game. */
  locale: Locale;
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
  /** Show another chapter on the map. Ignored while it is still locked. */
  selectChapter: (chapter: number) => void;
  /** Take one option at a rest node, which completes it. */
  chooseForge: (nodeId: string, option: "stash" | "rebase") => void;
  rewind: () => void;
  exitToMap: () => void;
  runCommand: (input: string) => Promise<void>;
  print: (lines: OutputLine[]) => void;
  setInput: (input: string) => void;
  prefill: (input: string) => void;
  setControlMode: (mode: ControlMode) => void;
  /** Ignored during a battle, whose log is already written in one language. */
  setLocale: (locale: Locale) => void;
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
  commitsPushed: 0,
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
const appendLog = (log: LogLine[], lines: (OutputLine & { branch?: string })[]) =>
  [...log, ...lines.map((l) => ({ ...l, id: nextId++ }))].slice(-LOG_LIMIT);

function newBattle(encounter: EncounterConfig, player: PlayerState): Battle {
  return {
    id: nextId++,
    encounter,
    chapter: chapterOf(encounter.id).id,
    hero: player,
    git: {
      ...createGitState(encounter.setup, startBranches(player)),
      unlocked: chapterOf(encounter.id).unlocked,
    },
    combat: createCombat(encounter, player),
    phase: "player",
    stats: { ...EMPTY_STATS, turns: 1 },
    fx: { ...IDLE, key: nextId++ },
    log: appendLog([], [{ text: t("terminal.welcome", { enemy: encounter.enemy.name }), tone: "info" }]),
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
function present(
  event: CombatEvent,
  { name: enemy, burstOnly }: EncounterConfig["enemy"],
  /** The multiplier of the combo this event is part of, if any. */
  combo?: number,
): EventView {
  switch (event.type) {
    case "combo": {
      const banner = t("combat.comboBanner", { n: event.multiplier });
      return {
        windup: { ...IDLE, banner },
        impact: { ...IDLE, banner },
        line: { text: t("terminal.combo", { n: event.multiplier.toFixed(1) }), tone: "hint" },
      };
    }
    case "strike": {
      const { damage, block, heal } = event.effect;
      const { absorbed } = event;
      const dealt = damage - absorbed;
      const floats: Float[] = [];
      const crit = damage > 0 && event.commit.files.some((f) => f.status === "buff");
      const burst = damage > 0 && !!event.commit.burst;
      const armorNote = burstOnly ? t("combat.armorHolds") : t("combat.loseBlock", { n: absorbed });
      if (dealt) {
        // A cherry-pick lands outside the combo.
        const comboed = combo && !event.commit.applied;
        const badge = [
          burst && t("combat.mergeBurst"),
          crit && t("combat.crit"),
          comboed && t("combat.comboBanner", { n: combo }),
        ]
          .filter(Boolean)
          .join(" ");
        const note = absorbed ? t("combat.loseBlock", { n: absorbed }) : undefined;
        floats.push({
          target: "enemy",
          text: `-${dealt} HP`,
          tone: "damage",
          badge: badge || undefined,
          note,
        });
      } else if (absorbed) {
        floats.push({ target: "enemy", text: t("combat.blockedAll"), tone: "block", note: armorNote });
      }
      const gains = [
        block && t("combat.gainBlock", { n: block }),
        heal && t("combat.gainHp", { n: heal }),
      ].filter(Boolean);
      if (gains.length) {
        floats.push({ target: "hero", text: gains.join(" "), tone: block ? "block" : "heal" });
      }
      if (!floats.length) floats.push({ target: "hero", text: t("combat.miss"), tone: "muted" });
      const effects = [
        damage && t("terminal.strikeDamage", { n: damage }),
        block && t("terminal.strikeBlock", { n: block }),
        heal && t("terminal.strikeHeal", { n: heal }),
      ].filter(Boolean);
      const strike = t("terminal.strike", {
        id: event.commit.id,
        effects: effects.join(", ") || t("terminal.strikeNothing"),
      });
      return {
        windup: {
          hero: damage ? "attack" : "idle",
          enemy: "idle",
          aura: crit || combo || burst ? "power" : undefined,
        },
        impact: {
          hero: "idle",
          enemy: dealt ? "hit" : "idle",
          slash: damage > 0,
          barrier: block ? "raise" : undefined,
          floats,
        },
        line: {
          text: [strike, absorbed && t("terminal.armorHit", { n: absorbed })].filter(Boolean).join(" "),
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
          floats: [{ target: "hero", text: `${t("combat.recoil")} -${event.amount} HP`, tone: "poison" }],
        },
        line: { text: t("terminal.recoil", { id: event.commit.id, n: event.amount }), tone: "poison" },
      };
    case "poison":
      return {
        windup: IDLE,
        impact: {
          hero: "hit",
          enemy: "idle",
          aura: "poison",
          files: event.infected && infection([event.infected]),
          floats: [{ target: "hero", text: t("combat.pierced", { n: event.amount }), tone: "poison" }],
        },
        line: {
          text: [
            t("terminal.poison", { files: event.files.map((f) => f.name).join(", "), n: event.amount }),
            event.infected && t("terminal.poisonSpread", { file: event.infected.name }),
          ]
            .filter(Boolean)
            .join(" "),
          tone: "poison",
        },
      };
    case "armorBreak":
      return {
        windup: { ...IDLE, banner: t("combat.armorBroken") },
        impact: { hero: "idle", enemy: "hit", slash: true, banner: t("combat.armorBroken") },
        line: { text: t("terminal.armorBroken", { enemy }), tone: "success" },
      };
    case "lockRecoil":
      return {
        windup: IDLE,
        impact: {
          hero: "hit",
          enemy: "idle",
          aura: "poison",
          floats: [
            { target: "hero", text: `-${event.amount} HP`, tone: "poison", badge: t("combat.branchLock") },
          ],
        },
        line: { text: t("terminal.lockRecoil", { n: event.amount }), tone: "poison" },
      };
    case "guard":
      return {
        windup: IDLE,
        impact: {
          ...IDLE,
          barrier: "raise",
          floats: [{ target: "hero", text: t("combat.gainBlock", { n: event.amount }), tone: "block" }],
        },
        line: { text: t("terminal.guard", { n: event.amount }), tone: "success" },
      };
    case "lock":
      return {
        windup: { hero: "idle", enemy: "attack" },
        impact: { ...IDLE, floats: [{ target: "enemy", text: t("combat.lockFloat"), tone: "file" }] },
        line: { text: t("terminal.lock", { enemy, count: event.turns }), tone: "hint" },
      };
    case "conflict":
      return {
        windup: { hero: "idle", enemy: "attack" },
        impact: { ...IDLE, floats: [{ target: "enemy", text: `⚔️ ${event.file}`, tone: "file" }] },
        line: { text: t("terminal.enemyConflict", { enemy, file: event.file }), tone: "hint" },
      };
    case "enrage": {
      const label = event.id && enrageLabel(event.id);
      const banner = label ?? t("combat.phaseTwo");
      return {
        windup: { ...IDLE, banner },
        impact: { ...IDLE, banner },
        line: {
          text: label ? t("terminal.enrageLabel", { enemy, label }) : t("terminal.enrage", { enemy }),
          tone: "error",
        },
      };
    }
    case "sync": {
      const { gained: block, damage } = event;
      const dealt = damage - event.absorbed;
      const floats: Float[] = [{ target: "hero", text: t("combat.gainBlock", { n: block }), tone: "block" }];
      if (dealt) {
        floats.push({ target: "enemy", text: `-${dealt} HP`, tone: "damage", badge: t("combat.cicd") });
      } else if (event.absorbed) {
        const note = t("combat.loseBlock", { n: event.absorbed });
        floats.push({ target: "enemy", text: t("combat.blockedAll"), tone: "block", note });
      }
      return {
        windup: { ...IDLE, hero: damage ? "attack" : "idle" },
        impact: {
          ...IDLE,
          enemy: dealt ? "hit" : "idle",
          slash: damage > 0,
          barrier: "raise",
          floats,
        },
        line: {
          text: damage ? t("terminal.syncStrike", { block, damage }) : t("terminal.sync", { block }),
          tone: "success",
        },
      };
    }
    case "heal":
      return {
        windup: IDLE,
        impact: {
          ...IDLE,
          aura: "relief",
          floats: [{ target: "hero", text: t("combat.gainHp", { n: event.amount }), tone: "heal" }],
        },
        line: { text: t("terminal.lgtm", { n: event.amount }), tone: "success" },
      };
    case "remote":
      return {
        windup: { hero: "idle", enemy: "attack" },
        impact: { ...IDLE, floats: [{ target: "enemy", text: t("combat.diverged"), tone: "file" }] },
        line: { text: t("terminal.remote", { enemy, message: event.message }), tone: "error" },
      };
    case "lockPush":
      return {
        windup: { hero: "idle", enemy: "attack" },
        impact: { ...IDLE, floats: [{ target: "enemy", text: t("combat.pushLockFloat"), tone: "file" }] },
        line: { text: t("terminal.lockPush", { enemy }), tone: "error" },
      };
    case "wipe": {
      const count = event.files.length;
      const files = event.files.map((f) => f.name).join(", ");
      const text = count ? t("combat.wiped", { count }) : t("combat.wipedNone");
      return {
        windup: { hero: "idle", enemy: "attack" },
        impact: { ...IDLE, floats: [{ target: "hero", text, tone: "poison" }] },
        line: {
          text: count ? t("terminal.wipe", { enemy, files }) : t("terminal.wipeMissed", { enemy }),
          tone: "error",
        },
      };
    }
    case "teammate":
      return {
        windup: IDLE,
        impact: { ...IDLE, floats: [{ target: "hero", text: TEAMMATE_BRANCH, tone: "heal" }] },
        line: {
          text: t("terminal.teammate", { id: event.commit.id, message: event.commit.message }),
          tone: "success",
        },
      };
    case "enemyAttack": {
      const note = event.blocked
        ? t("combat.loseBlock", { n: event.blocked })
        : event.pierce
          ? t("combat.pierceNote")
          : undefined;
      return {
        windup: { hero: "idle", enemy: "attack" },
        impact: {
          hero: event.amount ? "hit" : "idle",
          enemy: "idle",
          barrier: event.blocked ? "block" : undefined,
          floats: [
            event.amount
              ? {
                  target: "hero",
                  text: `-${event.amount} HP`,
                  tone: event.pierce ? "poison" : "damage",
                  note,
                }
              : { target: "hero", text: t("combat.blockedAll"), tone: "block", note },
          ],
        },
        line: {
          text: event.pierce
            ? t("terminal.enemyPierce", { enemy, n: event.amount })
            : event.blocked
              ? t("terminal.enemyAttackBlocked", { enemy, lost: event.amount, blocked: event.blocked })
              : t("terminal.enemyAttack", { enemy, lost: event.amount }),
          tone: event.pierce ? "poison" : "combat",
        },
      };
    }
    case "inject": {
      const { files, staged, bounced } = event;
      const list = (all: GameFile[]) => all.map((f) => f.name).join(", ");
      const arrived = staged.length
        ? t("terminal.enemyStage", { enemy, files: list(staged) })
        : files.length && t("terminal.enemyInject", { enemy, files: list(files) });
      const stopped = bounced.length && t("terminal.injectBounced", { enemy, files: bounced.join(", ") });
      return {
        windup: { hero: "idle", enemy: "attack" },
        impact: {
          ...IDLE,
          // Anything slipped into Staging shakes, trash included, so it gets noticed.
          files: { kind: "infected", ids: [...infection(files)!.ids, ...staged.map((f) => f.id)] },
          floats: [
            {
              target: "enemy",
              text: staged.length
                ? t("combat.stagedIn", { n: staged.length })
                : files.length
                  ? t("combat.injected", { n: files.length })
                  : t("combat.noRoom"),
              tone: "file",
            },
          ],
        },
        line: { text: [arrived, stopped].filter(Boolean).join(" "), tone: "hint" },
      };
    }
    case "curse":
      return {
        windup: IDLE,
        impact: {
          hero: "hit",
          enemy: "idle",
          aura: "poison",
          floats: [{ target: "hero", text: t("combat.cursed", { damage: event.amount }), tone: "poison" }],
        },
        line: { text: t("terminal.curse", { damage: event.amount, stacks: event.stacks }), tone: "poison" },
      };
    case "corrupt":
      return {
        windup: { hero: "idle", enemy: "attack" },
        impact: {
          ...IDLE,
          aura: event.files.length ? "poison" : undefined,
          files: infection(event.files),
          floats: [
            {
              target: "enemy",
              text: event.files.length
                ? t("combat.corrupted", { count: event.files.length })
                : t("combat.corruptedNone"),
              tone: "file",
            },
          ],
        },
        line: {
          text: event.files.length
            ? t("terminal.corrupt", { enemy, files: event.files.map((f) => f.name).join(", ") })
            : t("terminal.corruptMissed", { enemy }),
          tone: "poison",
        },
      };
    case "hex":
    case "forced":
      return {
        windup: { hero: "idle", enemy: "attack" },
        impact: {
          ...IDLE,
          aura: "poison",
          floats: [
            {
              target: "hero",
              text: event.type === "hex" ? t("combat.hexed") : t("combat.forced"),
              tone: "poison",
            },
          ],
        },
        line: {
          text:
            event.type === "forced"
              ? t("terminal.forced", { enemy, id: event.commit.id })
              : event.commit
                ? t("terminal.hex", { enemy, id: event.commit.id })
                : t("terminal.hexPending", { enemy }),
          tone: "poison",
        },
      };
    case "revive":
      return {
        windup: IDLE,
        impact: {
          ...IDLE,
          aura: "relief",
          floats: [{ target: "hero", text: t("combat.revived", { n: event.amount }), tone: "heal" }],
        },
        line: { text: t("terminal.revive", { n: event.amount }), tone: "success" },
      };
    case "armor":
      return {
        windup: IDLE,
        impact: {
          ...IDLE,
          floats: [{ target: "enemy", text: t("combat.gainBlock", { n: event.amount }), tone: "block" }],
        },
        line: { text: t("terminal.enemyArmor", { enemy, n: event.amount }), tone: "hint" },
      };
  }
}

const EMPTY_RUN: ChapterRun = { missingHp: 0, forge: null };
const EMPTY_SAVE: Save = { started: false, completed: [], statsByStage: {}, chapter: 1, runs: {} };

export const currentSave = (s: Pick<GameStore, "saves" | "controlMode">) => s.saves[s.controlMode];
export const runOf = (save: Save, chapter: number) => save.runs[chapter] ?? EMPTY_RUN;

/** Each chapter starts over: a fresh hero, its own rewards, and the HP carried in it. */
export function playerFor(save: Save, chapter = save.chapter): PlayerState {
  const { missingHp, forge } = runOf(save, chapter);
  let player = createPlayer();
  for (const node of chapterById(chapter).nodes) {
    if (!save.completed.includes(node.id)) continue;
    if (isEncounter(node)) player = applyReward(player, node.reward);
    else if (forge) player = applyForge(player, forge, node.rest);
  }
  return { ...player, hp: Math.max(1, player.maxHp - missingHp) };
}

/** The part of the store kept in localStorage. */
type SaveData = Pick<GameStore, "saves" | "controlMode" | "locale">;

function readRun(raw: unknown): ChapterRun {
  if (!raw || typeof raw !== "object") return EMPTY_RUN;
  const { missingHp, forge } = raw as Partial<ChapterRun>;
  return {
    missingHp: typeof missingHp === "number" && missingHp > 0 ? Math.floor(missingHp) : 0,
    forge: forge === "stash" || forge === "vitality" || forge === "rebase" ? forge : null,
  };
}

export function readSave(raw: unknown): Save {
  if (!raw || typeof raw !== "object") return EMPTY_SAVE;
  const { started, completed, statsByStage, chapter, runs } = raw as Partial<Save>;
  const done = ALL_NODES.map((n) => n.id).filter(
    (id) => Array.isArray(completed) && completed.includes(id),
  );
  // Saves from before there were chapters kept Chapter 1's run at the top level.
  const stored: Record<string, unknown> = runs && typeof runs === "object" ? runs : { 1: raw };
  const wanted = chapterById(typeof chapter === "number" ? chapter : 1);
  return {
    started: started === true,
    completed: done,
    // Saves written before a stat existed count it from zero.
    statsByStage:
      statsByStage && typeof statsByStage === "object"
        ? Object.fromEntries(
            Object.entries(statsByStage).map(([id, s]) => [id, { ...EMPTY_STATS, ...s }]),
          )
        : {},
    chapter: isChapterOpen(wanted, done) ? wanted.id : 1,
    runs: Object.fromEntries(Object.entries(stored).map(([n, run]) => [n, readRun(run)])),
  };
}

/** Never trust localStorage: anything unreadable falls back to an empty save. */
function restoreSave(raw: unknown): Partial<GameStore> {
  if (!raw || typeof raw !== "object") return {};
  const { saves, controlMode, locale, ...old } = raw as Partial<SaveData> & { hasSave?: boolean };
  return {
    locale: isLocale(locale) ? locale : DEFAULT_LOCALE,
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
    const combo = events.find((e) => e.type === "combo")?.multiplier;
    for (const event of events) {
      if (!alive()) return false;
      const view = present(event, get().battle!.encounter.enemy, combo);
      patchBattle(() => ({ fx: { ...view.windup, key: nextId++ } }));
      await wait(WINDUP_MS);
      if (!alive()) return false;
      patchBattle((b) => ({
        fx: { ...view.impact, key: nextId++ },
        git: "git" in event ? event.git : b.git,
        combat: {
          ...b.combat,
          block: event.block,
          enemyBlock: event.enemyBlock,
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
          ? { text: t("terminal.won", { enemy: encounter.enemy.name }), tone: "success" }
          : { text: t("terminal.lost"), tone: "error" },
      ]),
    }));
    if (!won) return;
    const save = saves[controlMode];
    // Replaying a cleared stage is practice: it leaves the run's HP alone.
    const replay = save.completed.includes(encounter.id);
    const run = runOf(save, battle.chapter);
    const missingHp = replay ? run.missingHp : missingAfterWin(combat.player, combat.player.hp);
    set({
      saves: {
        ...saves,
        [controlMode]: {
          ...save,
          runs: { ...save.runs, [battle.chapter]: { ...run, missingHp } },
          completed: [...new Set([...save.completed, encounter.id])],
          statsByStage: { ...save.statsByStage, [encounter.id]: battle.stats },
        },
      },
    });
  }

  /** A command that acts on the fight at once, such as a pull: play it and go on. */
  async function playEffects({ combat, events }: ReturnType<typeof resolveCommand>) {
    const battleId = get().battle!.id;
    if (!(await playEvents(battleId, events))) return;
    if (combat.status !== "ongoing") return finishBattle(combat);
    patchBattle(() => ({ combat, phase: "player", fx: { ...IDLE, key: nextId++ } }));
  }

  async function playPush({ combat, events }: ReturnType<typeof resolveCommand>) {
    const battleId = get().battle!.id;
    if (!(await playEvents(battleId, events))) return;
    if (combat.status !== "ongoing") return finishBattle(combat);
    // The push used up the turn: empty the Energy orbs, pause, then hand over.
    patchBattle(() => ({ combat }));
    get().print([{ text: t("terminal.autoEnd"), tone: "info" }]);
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
          text: reply.missed
            ? t("terminal.newTurnFull", { turn: reply.combat.turn, count: reply.missed })
            : t("terminal.newTurn", { turn: reply.combat.turn, block: reply.combat.block }),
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
    locale: DEFAULT_LOCALE,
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
        battle: newBattle(encounter, playerFor(currentSave(s), chapterOf(encounter.id).id)),
        targeting: null,
        input: "",
        focusTick: s.focusTick + 1,
      })),
    selectChapter: (number) =>
      set((s) => {
        const save = currentSave(s);
        const chapter = chapterById(number);
        if (!chapter.nodes.length || !isChapterOpen(chapter, save.completed)) return {};
        return { saves: { ...s.saves, [s.controlMode]: { ...save, chapter: chapter.id } } };
      }),
    chooseForge: (nodeId, option) =>
      set((s) => {
        const save = currentSave(s);
        const node = ALL_NODES.find((n) => n.id === nodeId);
        if (!node || isEncounter(node)) return {};
        if (save.completed.includes(nodeId) || !isUnlocked(node, save.completed)) return {};
        const at = chapterOf(nodeId).id;
        const { choice, missing } = forgeOutcome(option, playerFor(save, at), node.rest);
        return {
          saves: {
            ...s.saves,
            [s.controlMode]: {
              ...save,
              runs: { ...save.runs, [at]: { forge: choice, missingHp: missing } },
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
        commandRules(battle),
      );
      set((s) => ({
        input: "",
        targeting: null,
        history: s.history.at(-1) === input ? s.history : [...s.history, input],
      }));
      patchBattle((b) => ({
        log: appendLog(b.log, [{ text: input, tone: "input", branch: battle.git.HEAD }, ...result.lines]),
        stats: { ...b.stats, commands: b.stats.commands + 1 },
      }));
      if (!result.ok) return;

      const { verb, git, cost, pushed = [], restored = 0 } = result;
      const { combat, refunded, healed } = payFor(battle.combat, verb, cost);
      const outcome = resolveCommand(combat, result, { cli: controlMode === "terminal" });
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
      const vault = stashedFiles(git).length - stashedFiles(battle.git).length;
      const say = (text: string, tone: FloatTone, aura?: Aura): Fx => ({
        ...IDLE,
        key: nextId++,
        aura,
        floats: [{ target: "hero", text, tone }],
      });
      const timeFx: Partial<Record<typeof verb, () => Fx>> = {
        stash: () => say(t("combat.stashedFloat", { n: vault }), "file"),
        pop: () => say(t("combat.popBonus", { n: POP_BONUS }), "block", "power"),
        reset: () =>
          say(
            refunded
              ? `${t("combat.resetFloat")} ${t("combat.refunded", { n: refunded })}`
              : t("combat.resetFloat"),
            "file",
          ),
        revert: () => say(t("combat.gainHp", { n: healed }), "heal", "relief"),
      };
      if (refunded) get().print([{ text: t("terminal.refund", { n: refunded }), tone: "success" }]);
      const commits = pushed.filter((c) => !isMerge(c));
      const busy = verb === "push" || verb === "end" || outcome.events.length > 0;
      patchBattle((b) => ({
        git,
        combat,
        fx: relief ?? timeFx[verb]?.() ?? b.fx,
        hintLevel: 0,
        statusTick: b.statusTick + (verb === "status" ? 1 : 0),
        phase: busy ? "resolving" : "player",
        stats: {
          ...b.stats,
          restored: b.stats.restored + restored,
          cleanCommits: b.stats.cleanCommits + commits.filter(isCleanCommit).length,
          poisonedCommits: b.stats.poisonedCommits + commits.filter((c) => c.isPoisoned).length,
          commitsPushed: b.stats.commitsPushed + commits.length,
          damage: b.stats.damage + combat.enemy.hp - outcome.combat.enemy.hp,
        },
      }));
      if (verb === "push") await playPush(outcome);
      else if (verb === "end") await playEndTurn();
      else if (busy) await playEffects(outcome);
      // A rebase only sets up the next push, so say so on the stage.
      else if (verb === "rebase") {
        const banner = t("combat.rebaseBanner", { n: comboMultiplier({ rebased: true }).toFixed(1) });
        patchBattle(() => ({ fx: { ...IDLE, key: nextId++, banner, aura: "power" } }));
        await wait(IMPACT_MS);
        if (get().battle?.id === battle.id && get().battle?.phase === "player") {
          patchBattle(() => ({ fx: { ...IDLE, key: nextId++ } }));
        }
      }
    },
    print: (lines) => patchBattle((b) => ({ log: appendLog(b.log, lines) })),
    setInput: (input) => set({ input }),
    prefill: (input) => set((s) => ({ input, focusTick: s.focusTick + 1 })),
    setControlMode: (controlMode) => set({ controlMode }),
    setLocale: (locale) => set((s) => (s.battle ? {} : { locale })),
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
    partialize: ({ saves, controlMode, locale }): SaveData => ({ saves, controlMode, locale }),
    merge: (saved, current) => ({ ...current, ...restoreSave(saved) }),
    // `page.tsx` loads the save once the page has hydrated.
    skipHydration: true,
  }),
);

// The store holds the choice, so that it is saved; i18next follows it.
useGameStore.subscribe(({ locale }) => {
  if (locale !== i18n.language) void i18n.changeLanguage(locale);
});

/** What follows `git` for a card that needs a file. */
export const targetCommand = (verb: TargetVerb) =>
  verb === "unstage" ? "restore --staged" : verb;

/** Whether `file`, from the zone the verb works on, can be picked. */
export const isValidTarget = (verb: TargetVerb, file: GameFile) =>
  verb === "add" ? isDirty(file) : verb === "restore" ? isRestorable(file) : true;

export const isUnlocked = (node: ChapterNode, completed: string[]) =>
  !node.requires.length || node.requires.some((id) => completed.includes(id));

export const isFinalStage = (encounter: EncounterConfig) =>
  isChapterDone(chapterOf(encounter.id), [encounter.id]);

export const commandRules = (battle: Battle): CommandRules => ({
  chapter: battle.chapter,
  branchCost: branchCost(battle.combat.player),
  freeStash: hasFreeStash(battle.combat.player),
  workingDirCap: workingDirCap(battle.combat.player),
});

/** Totals across every chapter and both modes, for the certificate. */
export function gameSummary(saves: Record<ControlMode, Save>, current: ControlMode) {
  const cards = totalStats(saves.cards.statsByStage);
  const terminal = totalStats(saves.terminal.statsByStage);
  // The favorite is the mode with more commands played; a tie goes to the current one.
  const favorite: ControlMode =
    cards.commands === terminal.commands
      ? current
      : cards.commands > terminal.commands
        ? "cards"
        : "terminal";
  return {
    commitsPushed: cards.commitsPushed + terminal.commitsPushed,
    bugsCleansed: cards.restored + terminal.restored,
    favorite,
  };
}

export function totalStats(statsByStage: Record<string, BattleStats>): BattleStats {
  return Object.values(statsByStage).reduce(
    (sum, s) => ({
      turns: sum.turns + s.turns,
      commands: sum.commands + s.commands,
      cleanCommits: sum.cleanCommits + s.cleanCommits,
      poisonedCommits: sum.poisonedCommits + s.poisonedCommits,
      restored: sum.restored + s.restored,
      damage: sum.damage + s.damage,
      commitsPushed: sum.commitsPushed + s.commitsPushed,
    }),
    EMPTY_STATS,
  );
}
