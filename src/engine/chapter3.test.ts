import { describe, expect, it } from "vitest";
import { CHAPTER_2 } from "@/data/chapter2";
import { BACKUP_COPY, CHAPTER_3, CTRL_Z, HOURGLASS } from "@/data/chapter3";
import { chapterOf, isChapterOpen } from "@/data/chapters";
import { isFinalStage, isUnlocked, playerFor } from "@/store/gameStore";
import {
  type CombatState,
  type EncounterConfig,
  type PlayerState,
  type Relic,
  applyForge,
  applyReward,
  branchCost,
  commitEffect,
  createCombat,
  createPlayer,
  forgeOutcome,
  hasFreeStash,
  isCombo,
  isEncounter,
  missingAfterWin,
  payFor,
  resolveEndTurn,
  resolvePush,
} from "./combatEngine";
import { type CommandRules, completeInput, executeCommand } from "./commandParser";
import { type FileSpec, type GitState, createGitState, unpushedCommits } from "./gitSimulator";
import { getHint } from "./hints";
import { activeCurses, corruptWorkingDir, curseCommit, curseRemote, stashedFiles } from "./timeTravel";

const CTX: CommandRules = { chapter: 3, branchCost: 1 };

const spec = (name: string, status: FileSpec["status"]): FileSpec => ({ name, status });
const repo = () =>
  createGitState([spec("a.ts", "weapon"), spec("b.ts", "shield"), spec("junk.log", "trash")]);
const names = (files: { name: string }[]) => files.map((f) => f.name);

function run(git: GitState, ...commands: string[]) {
  let pushed: ReturnType<typeof unpushedCommits> = [];
  for (const command of commands) {
    const r = executeCommand(git, command, undefined, undefined, CTX);
    if (!r.ok) throw new Error(`${command}: ${r.lines[0].text}`);
    git = r.git;
    pushed = r.pushed ?? pushed;
  }
  return { git, pushed };
}
const error = (git: GitState, command: string, rules = CTX) => {
  const r = executeCommand(git, command, undefined, undefined, rules);
  expect(r.ok, command).toBe(false);
  return r.lines.map((l) => l.text).join(" ");
};

const node = (id: string) => CHAPTER_3.find((n) => n.id === id)!;
const encounter = (id: string) => node(id) as EncounterConfig;
const withRelics = (...relics: Relic[]): PlayerState => ({ ...createPlayer(), relics });

describe("git stash", () => {
  it("vaults useful files, staged or not, and leaves the bad ones", () => {
    const { git } = run(repo(), "git add a.ts", "git stash");
    expect(names(stashedFiles(git))).toEqual(["b.ts", "a.ts"]);
    expect(names(git.stagingArea)).toEqual([]);
    expect(names(git.workingDir)).toEqual(["junk.log"]);
    // Nothing the enemy does to the Working Directory can reach the vault.
    expect(corruptWorkingDir(git).files).toEqual([]);
  });

  it("pops only what fits and keeps the rest in the vault", () => {
    const stashed = run(repo(), "git stash").git;
    const logs = (n: number) => createGitState(Array.from({ length: n }, (_, i) => spec(`${i}.log`, "trash")));
    const { git } = run({ ...stashed, workingDir: logs(5).workingDir }, "git stash pop");
    expect(git.workingDir).toHaveLength(6);
    expect(names(stashedFiles(git))).toEqual(["b.ts"]);
    expect(error({ ...stashed, workingDir: logs(6).workingDir }, "git stash pop")).toContain("đầy");
  });

  it("pops them back with +5 ATK on weapons committed that same turn", () => {
    const wisp = encounter("time-wisp");
    // An enemy that only attacks, so the files stay as they are.
    const enemy = { ...wisp, enemy: { ...wisp.enemy, turnPattern: [wisp.enemy.turnPattern[1]] } };
    const endTurn = (git: GitState) => resolveEndTurn(createCombat(enemy, createPlayer()), git, enemy).git;
    const popped = run(repo(), "git stash", "git stash pop").git;

    const committed = run(popped, "git add a.ts b.ts", 'git commit -m "x"').git;
    const commit = endTurn(committed).commits.at(-1)!;
    expect(commitEffect(commit, createPlayer())).toMatchObject({ damage: 20, block: 12 });

    const late = run(endTurn(popped), "git add a.ts", 'git commit -m "x"').git;
    expect(commitEffect(late.commits.at(-1)!, createPlayer())).toMatchObject({ damage: 15 });
  });

  it("never lets a new file take a stashed name", () => {
    const { git } = run(repo(), "git stash");
    const enemy = { ...encounter("glitch-phantom"), supply: [[spec("a.ts", "weapon")]] };
    const next = resolveEndTurn(createCombat(enemy, createPlayer()), git, enemy);
    expect(names(next.git.workingDir)).toContain("a-2.ts");
    const popped = run(next.git, "git stash pop").git;
    expect(new Set(names(popped.workingDir)).size).toBe(popped.workingDir.length);
  });

  it("is free with the hourglass, and locked before Chapter 3", () => {
    const free = executeCommand(repo(), "git stash", 0, 15, { ...CTX, freeStash: true });
    expect(free).toMatchObject({ ok: true, cost: 0 });
    expect(executeCommand(repo(), "git stash", 0, 15, CTX).ok).toBe(false);
    for (const command of ["git stash", "git reset --soft HEAD~1", "git revert HEAD"]) {
      expect(error(repo(), command, { chapter: 2, branchCost: 1 })).toContain("chưa mở khóa");
    }
    expect(error(repo(), "git stash pop")).toContain("trống");
  });
});

describe("git reset --soft", () => {
  it("returns a cursed commit's files to Staging, curse gone", () => {
    const committed = run(repo(), "git add a.ts", 'git commit -m "x"').git;
    const cursed = curseCommit(committed).git;
    expect(cursed.commits.at(-1)).toMatchObject({ isPoisoned: true, curse: "local" });
    expect(isCombo([cursed.commits.at(-1)!, cursed.commits.at(-1)!])).toBe(false);
    const { git } = run(cursed, "git reset --soft HEAD~1");
    expect(names(git.stagingArea)).toEqual(["a.ts"]);
    expect(unpushedCommits(git)).toEqual([]);
    expect(git.workingDir.some((f) => f.name === "a.ts")).toBe(false);
    expect(run(git, 'git commit -m "y"').git.commits.at(-1)).toMatchObject({ isPoisoned: false });
  });

  it("waits for the next commit when there is none to curse", () => {
    const { git } = curseCommit(repo());
    expect(git.hexed).toBe(true);
    const after = run(git, "git add a.ts", 'git commit -m "x"').git;
    expect(after.commits.at(-1)).toMatchObject({ isPoisoned: true, curse: "local" });
    expect(after.hexed).toBe(false);
  });

  it("refuses every other form, pushed commits, and a full Staging Area", () => {
    const git = run(repo(), "git add a.ts", 'git commit -m "x"').git;
    expect(error(git, "git reset")).toContain("--soft");
    expect(error(git, "git reset --hard HEAD~1")).toContain("--hard");
    expect(error(git, "git reset --soft HEAD~2")).toContain("--soft");
    expect(error(run(git, "git push").git, "git reset --soft HEAD~1")).toContain("chưa push");
    const full = run(git, "git stash", "git stash pop").git;
    const crowded = {
      ...full,
      stagingArea: [1, 2, 3].map((n) => ({ id: `s${n}`, name: `s${n}.ts`, status: "weapon" as const })),
    };
    expect(error(crowded, "git reset --soft HEAD~1")).toContain("không đủ chỗ");
  });

  it("refunds its Energy once a turn with Ctrl+Z", () => {
    const combat = createCombat(encounter("glitch-phantom"), withRelics(CTRL_Z));
    const first = payFor(combat, "reset", 1);
    expect(first).toMatchObject({ refunded: 1, combat: { energy: 3 } });
    expect(payFor(first.combat, "reset", 1)).toMatchObject({ refunded: 0, combat: { energy: 2 } });
    const enemy = encounter("glitch-phantom");
    expect(resolveEndTurn(first.combat, repo(), enemy).combat.refundUsed).toBe(false);
  });
});

describe("time travel on branches", () => {
  const onBranch = () => run(repo(), "git switch -c fix", "git add a.ts", 'git commit -m "side"').git;

  it("curses a side branch commit, which only that branch can reset", () => {
    const cursed = curseCommit(run(onBranch(), "git switch main").git).git;
    expect(cursed.commits.at(-1)).toMatchObject({ branch: "fix", curse: "local" });
    expect(error(cursed, "git reset --soft HEAD~1")).toContain("git switch fix");
    const combat = createCombat(encounter("glitch-phantom"), createPlayer());
    expect(getHint(cursed, combat).command).toBe("git switch fix");
    const { git } = run(cursed, "git switch fix", "git reset --soft HEAD~1");
    expect(names(git.stagingArea)).toEqual(["a.ts"]);
    expect(git.branches.fix).toBe(git.branches.main);
    // The branch is back where it started, so there is nothing of its own left.
    expect(error(git, "git reset --soft HEAD~1")).toContain("Không có commit nào");
  });

  it("undoes a merge without copying the branch's files", () => {
    const { git } = run(onBranch(), "git switch main", "git merge fix", "git reset --soft HEAD~1");
    expect(git.stagingArea).toEqual([]);
    expect(unpushedCommits(git)).toEqual([]);
    expect(git.commits.find((c) => c.message === "side")).toMatchObject({ burst: false });
    expect(run(git, "git merge fix", "git push").pushed).toHaveLength(2);
  });

  it("keeps a commit that another branch has built on", () => {
    const git = run(
      repo(),
      "git add a.ts",
      'git commit -m "base"',
      "git switch -c fix",
      "git add b.ts",
      'git commit -m "top"',
      "git switch main",
    ).git;
    expect(error(git, "git reset --soft HEAD~1")).toContain("fix");
  });

  it("slips a remote curse under a merge, leaving the merge to push", () => {
    const merged = run(onBranch(), "git switch main", "git merge fix").git;
    const { git, commit } = curseRemote(merged, "curse");
    expect(git.remoteHead).toBe(commit.id);
    const after = run(git, `git revert ${commit.id}`, "git push");
    expect(after.pushed.map((c) => c.message)).toEqual(["side", "merge fix"]);
  });
});

describe("git revert", () => {
  const enemy = encounter("regression-golem");

  it("bites every turn after the one it was forced on, until reverted", () => {
    const forced = resolveEndTurn(createCombat(enemy, createPlayer()), createGitState([]), enemy);
    expect(forced.combat.player.hp).toBe(100);
    expect(activeCurses(forced.git)).toHaveLength(1);
    expect(forced.git.remoteHead).toBe(forced.git.branches.main);
    const bitten = resolveEndTurn(forced.combat, forced.git, enemy);
    expect(bitten.events.find((e) => e.type === "curse")).toMatchObject({ amount: 8 });

    const { git } = run(forced.git, "git revert HEAD");
    expect(activeCurses(git)).toEqual([]);
    expect(git.commits.at(-1)).toMatchObject({ revert: true });
    expect(git.remoteHead).toBe(git.branches.main);
    expect(payFor(bitten.combat, "revert", 1).healed).toBe(12);
  });

  it("goes under local commits, so HEAD is then yours and the curse needs its id", () => {
    const local = run(repo(), "git add a.ts", 'git commit -m "mine"').git;
    const { git, commit } = curseRemote(local, "curse");
    expect(unpushedCommits(git).map((c) => c.message)).toEqual(["mine"]);
    expect(names(git.commits.map((c) => ({ name: c.message })))).toEqual(["init", "curse", "mine"]);
    expect(error(git, "git revert HEAD")).toContain(commit.id);
    const after = run(git, `git revert ${commit.id}`).git;
    expect(unpushedCommits(after).map((c) => c.message)).toEqual(["mine"]);
    expect(run(after, "git push").pushed).toHaveLength(1);
  });

  it("lifts every stack at once, and refuses when nothing is cursed", () => {
    const git = curseRemote(curseRemote(repo(), "one").git, "two").git;
    expect(activeCurses(git)).toHaveLength(2);
    expect(activeCurses(run(git, "git revert HEAD").git)).toEqual([]);
    expect(error(repo(), "git revert HEAD")).toContain("Không có commit bị nguyền");
  });
});

describe("chapter 3 enemies and relics", () => {
  it("corrupts every useful file, which restore gives back", () => {
    const { git } = corruptWorkingDir(repo());
    expect(git.workingDir.map((f) => f.status)).toEqual(["poisoned", "poisoned", "trash"]);
    const clean = run(git, "git restore .").git;
    expect(clean.workingDir.map((f) => f.status)).toEqual(["weapon", "shield"]);
  });

  it("revives once at 30% HP with the backup copy", () => {
    const enemy = encounter("paradox-warden");
    const hurt = { ...withRelics(BACKUP_COPY), hp: 1 };
    const strike = { ...createCombat(enemy, hurt), turn: 2 };
    strike.enemy.intent = enemy.enemy.turnPattern[1];
    const saved = resolveEndTurn(strike, createGitState([]), enemy);
    expect(saved.combat).toMatchObject({ status: "ongoing", revived: true, player: { hp: 30 } });
    const again = { ...saved.combat, player: { ...saved.combat.player, hp: 1 } };
    again.enemy.intent = enemy.enemy.turnPattern[1];
    expect(resolveEndTurn(again, createGitState([]), enemy).combat.status).toBe("lost");
  });

  it("revives from a recoil too", () => {
    const git = curseCommit(run(repo(), "git add a.ts", 'git commit -m "x"').git).git;
    const combat = createCombat(encounter("glitch-phantom"), { ...withRelics(BACKUP_COPY), hp: 5 });
    const { combat: after } = resolvePush(combat, run(git, "git push").pushed);
    expect(after).toMatchObject({ status: "ongoing", revived: true, player: { hp: 30 } });
  });

  it("completes the new commands", () => {
    const complete = (input: string) => completeInput(repo(), input, CTX).input;
    expect(complete("git sta")).toBe("git sta");
    expect(complete("git stas")).toBe("git stash ");
    expect(complete("git stash p")).toBe("git stash pop ");
    expect(complete("git reset --s")).toBe("git reset --soft ");
    expect(complete("git reset --soft H")).toBe("git reset --soft HEAD~1 ");
    expect(completeInput(repo(), "git stas").input).toBe("git stas");
  });
});

describe("chapter 3 map", () => {
  const boss2 = CHAPTER_2.at(-1)!.id;
  const chapter3Done = CHAPTER_3.map((n) => n.id);

  it("opens after the boss before it, then branches and merges", () => {
    const open = (completed: string[]) =>
      CHAPTER_3.filter((n) => !completed.includes(n.id) && isUnlocked(n, completed)).map((n) => n.step);
    expect(isChapterOpen(chapterOf("time-wisp"), [])).toBe(false);
    expect(isChapterOpen(chapterOf("time-wisp"), [boss2])).toBe(true);
    expect(open([boss2])).toEqual(["1"]);
    expect(open([boss2, "time-wisp"])).toEqual(["2A", "2B"]);
    expect(open([boss2, "time-wisp", "glitch-phantom"])).toEqual(["2B", "3"]);
    expect(isFinalStage(encounter("chronos-bug"))).toBe(true);
    expect(chapterOf("chronos-bug").id).toBe(3);
  });

  it("starts a fresh hero, with +10 ATK from its own forge", () => {
    const save = {
      started: true,
      completed: [boss2, "repo-forge", ...chapter3Done],
      statsByStage: {},
      chapter: 3,
      runs: { 1: { missingHp: 40, forge: "rebase" as const }, 3: { missingHp: 15, forge: "rebase" as const } },
    };
    const player = playerFor(save, 3);
    expect(player).toMatchObject({ atk: 15 + 10, maxHp: 115, hp: 100 });
    expect(player.relics.map((r) => r.id)).toEqual(["hourglass", "backup", "ctrlz"]);
    expect(playerFor(save, 1).atk).toBe(15 + 5);
  });
});

type Bot = (git: GitState, combat: CombatState) => string;

function play(enemy: EncounterConfig, player: PlayerState, bot: Bot, cli: boolean) {
  let combat = createCombat(enemy, player);
  let git = createGitState(enemy.setup);
  for (let step = 0; step < 600 && combat.status === "ongoing"; step++) {
    const command = bot(git, combat);
    const r = executeCommand(git, command, combat.energy, player.atk, {
      ...CTX,
      branchCost: branchCost(player),
      freeStash: hasFreeStash(player),
    });
    if (!r.ok) throw new Error(`${enemy.id} turn ${combat.turn}, ${command}: ${r.lines[0].text}`);
    git = r.git;
    ({ combat } = payFor(combat, r.verb, r.cost));
    if (r.pushed) {
      ({ combat } = resolvePush(combat, r.pushed, { cli }));
      // A push ends the turn.
      if (combat.status === "ongoing") ({ combat, git } = resolveEndTurn(combat, git, enemy));
    } else if (r.verb === "end") ({ combat, git } = resolveEndTurn(combat, git, enemy));
  }
  return combat;
}

function playRoute(branch: string, option: "stash" | "rebase", bot: Bot, cli: boolean) {
  let hero = createPlayer();
  let missing = 0;
  const results: { id: string; status: string; turn: number; hp: number }[] = [];
  for (const id of ["time-wisp", branch, "time-forge", "paradox-warden", "chronos-bug"]) {
    const stage = node(id);
    const player = { ...hero, hp: hero.maxHp - missing };
    if (!isEncounter(stage)) {
      const forged = forgeOutcome(option, player, stage.rest);
      hero = applyForge(hero, forged.choice, stage.rest);
      missing = forged.missing;
      continue;
    }
    const end = play(stage, player, bot, cli);
    results.push({ id, status: end.status, turn: end.turn, hp: end.player.hp });
    if (end.status !== "won") break;
    missing = missingAfterWin(end.player, end.player.hp);
    hero = applyReward(hero, stage.reward);
  }
  return results;
}

const ROUTES = ["glitch-phantom", "regression-golem"].flatMap((branch) =>
  (["stash", "rebase"] as const).flatMap((option) =>
    [false, true].map((cli) => ({ branch, option, cli })),
  ),
);

describe("chapter 3 balance", () => {
  const hints = (cli: boolean): Bot => (g, c) => getHint(g, c, { cli }).command;

  it.each(ROUTES)("following the hints wins: $branch, $option (cli: $cli)", ({ branch, option, cli }) => {
    const results = playRoute(branch, option, hints(cli), cli);
    expect(results.map((r) => r.status)).toEqual(["won", "won", "won", "won"]);
    for (const r of results) expect(r.turn, r.id).toBeLessThanOrEqual(16);
  });

  it("is out of reach without cleaning, resetting or reverting", () => {
    const stubborn: Bot = (git, { energy }) => {
      const first = git.workingDir.find((f) => f.status !== "clean");
      if (energy === 3) return first && git.stagingArea.length < 3 ? `git add ${first.name}` : "end";
      if (energy === 2) return git.stagingArea.length ? 'git commit -m "yolo"' : "end";
      return unpushedCommits(git).length ? "git push" : "end";
    };
    const results = playRoute("glitch-phantom", "stash", stubborn, false);
    expect(results.at(-1)!.status).toBe("lost");
  });
});
