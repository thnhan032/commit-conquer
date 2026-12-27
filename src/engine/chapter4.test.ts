import { describe, expect, it } from "vitest";
import { CHAPTER_4, CICD_PIPELINE, PROD_ADMIN, REVIEW_LGTM } from "@/data/chapter4";
import { CHAPTERS, chapterById, isChapterOpen, isGameFinale, previousPlayable } from "@/data/chapters";
import { gameSummary, playerFor, readSave } from "@/store/gameStore";
import {
  type CombatState,
  type EncounterConfig,
  type PlayerState,
  applyForge,
  applyReward,
  createCombat,
  createPlayer,
  forgeOutcome,
  isEncounter,
  missingAfterWin,
  resolveCommand,
  resolveEndTurn,
  resolvePick,
  resolvePull,
  resolvePush,
  WORKING_DIR_CAP,
} from "./combatEngine";
import { type CommandResult, completeInput, executeCommand } from "./commandParser";
import {
  type FileSpec,
  type GitState,
  createGitState,
  dirtyFiles,
  isUseful,
  sideBranches,
  unpushedCommits,
  roomLeft,
} from "./gitSimulator";
import { getHint } from "./hints";
import { incomingCommits, isDiverged, pickableCommit, pushFromRemote, spawnTeammateFix } from "./remote";

const node = (id: string) => CHAPTER_4.find((n) => n.id === id)!;
const encounter = (id: string) => node(id) as EncounterConfig;
const rest = node("staging-deploy");
const daemon = encounter("outdated-daemon");
const dragon = encounter("friday-dragon");

const UNLOCKED = chapterById(4).unlocked;
const RULES = { chapter: 4, branchCost: 1 };
const file = (name: string, status: FileSpec["status"]): FileSpec => ({ name, status });
const [atk, atk2] = [file("a.ts", "weapon"), file("b.ts", "weapon")];
const repo = (...setup: FileSpec[]): GitState => ({ ...createGitState(setup), unlocked: UNLOCKED });
const golden = [file("crit_patch.ts", "weapon"), file("fix.ts", "weapon"), file("review.ts", "buff")];

function ok(git: GitState, command: string): Extract<CommandResult, { ok: true }> {
  const r = executeCommand(git, command);
  if (!r.ok) throw new Error(`${command}: ${r.lines[0].text}`);
  return r;
}
const run = (git: GitState, ...commands: string[]) => commands.reduce((g, c) => ok(g, c).git, git);
const error = (git: GitState, command: string) => {
  const r = executeCommand(git, command);
  expect(r.ok, command).toBe(false);
  return r.lines.map((l) => l.text).join(" ");
};
/** Two clean commits waiting to be pushed. */
const twoCommits = () =>
  run(repo(atk, atk2), "git add a.ts", 'git commit -m "one"', "git add b.ts", 'git commit -m "two"');

describe("remote divergence", () => {
  it("rejects a push until the remote commits are pulled", () => {
    const git = pushFromRemote(twoCommits(), "cron").git;
    expect(isDiverged(git)).toBe(true);
    // The hero's own commits are still the unpushed ones.
    expect(unpushedCommits(git).map((c) => c.message)).toEqual(["one", "two"]);
    expect(error(git, "git push")).toContain("! [rejected] main -> main (non-fast-forward)");

    const pulled = ok(git, "git pull");
    expect(pulled.cost).toBe(1);
    expect(isDiverged(pulled.git)).toBe(false);
    expect(unpushedCommits(pulled.git).map((c) => c.message)).toEqual(["one", "two"]);
    const { pushed, rebased } = ok(pulled.git, "git push");
    expect(pushed).toHaveLength(2);
    expect(rebased).toBeFalsy();
  });

  it("does not charge or reward a pull with nothing to bring in", () => {
    expect(error(repo(), "git pull")).toContain("Already up to date");
  });

  it("syncs a main with no local commits", () => {
    const git = pushFromRemote(pushFromRemote(repo(), "a").git, "b").git;
    expect(incomingCommits(git)).toHaveLength(2);
    const after = run(git, "git pull origin main");
    expect(after.branches.main).toBe(after.remoteHead);
    expect(unpushedCommits(after)).toEqual([]);
  });

  it("gives 8 Block on pull, and 15 damage with CI/CD Pipeline", () => {
    const start = createCombat(daemon, createPlayer());
    expect(resolvePull(start).combat).toMatchObject({ block: 8, enemy: { hp: 180 } });
    const armed = createCombat(daemon, { ...createPlayer(), relics: [CICD_PIPELINE] });
    expect(resolvePull(armed).combat).toMatchObject({ block: 8, enemy: { hp: 165 } });
  });

  it("locks push for one turn only", () => {
    const locked = { ...twoCommits(), pushLocked: true };
    expect(error(locked, "git push")).toContain("Protected branch");
    const next = resolveEndTurn(createCombat(daemon, createPlayer()), locked, daemon).git;
    expect(next.pushLocked).toBe(false);
  });
});

describe("git rebase main", () => {
  it("raises the next push combo from x1.5 to x2.0, once", () => {
    const git = pushFromRemote(twoCommits(), "cron").git;
    const rebased = run(git, "git rebase main");
    expect(isDiverged(rebased)).toBe(false);
    const push = ok(rebased, "git push");
    expect(push.rebased).toBe(true);
    expect(push.git.rebased).toBe(false);

    const start = createCombat(daemon, createPlayer());
    const damage = (options: { rebased?: boolean }) =>
      180 - resolvePush(start, push.pushed!, options).combat.enemy.hp;
    expect(damage({})).toBe(46);
    expect(damage({ rebased: true })).toBe(60);
  });

  it("needs a moved main and a commit to replay", () => {
    expect(error(twoCommits(), "git rebase main")).toContain("up to date");
    expect(error(pushFromRemote(repo(), "x").git, "git rebase main")).toContain("không có commit");
    expect(error(twoCommits(), "git rebase")).toContain("một nhánh đích");
  });
});

describe("git cherry-pick", () => {
  const withFix = () => spawnTeammateFix(repo(), "crit_patch", golden);

  it("copies the teammate commit onto main and strikes at once", () => {
    const git = withFix();
    const source = pickableCommit(git)!;
    const pick = ok(git, `git cherry-pick ${source.id}`);
    expect(pick).toMatchObject({ verb: "cherry-pick", cost: 1 });
    expect(pick.picked!.id).not.toBe(source.id);
    expect(pick.git.branches.main).toBe(pick.picked!.id);
    expect(pickableCommit(pick.git)).toBeUndefined();

    const start = createCombat(daemon, createPlayer());
    const { combat } = resolvePick(start, pick.picked!);
    // Two weapons and one buff: 45 damage, and the turn goes on.
    expect(combat).toMatchObject({ enemy: { hp: 135 }, energy: 3 });
    // Publishing the copy does nothing more, and it does not count toward a combo.
    const later = ok(pick.git, "git push");
    expect(later.pushed).toHaveLength(1);
    expect(resolvePush(combat, later.pushed!).combat.enemy.hp).toBe(135);
  });

  it("explains why there is nothing to pick", () => {
    expect(error(repo(), "git cherry-pick teammate/fix")).toContain("Chưa có nhánh");
    expect(error(withFix(), "git cherry-pick deadbee")).toContain("Không tìm thấy");
    expect(error(run(withFix(), "git cherry-pick teammate/fix"), "git cherry-pick teammate/fix")).toContain(
      "đã được cherry-pick",
    );
  });

  it("completes the id with Tab", () => {
    const git = withFix();
    expect(completeInput(git, "git cherry").input).toBe("git cherry-pick ");
    expect(completeInput(git, "git cherry-pick ").input).toBe(`git cherry-pick ${pickableCommit(git)!.id} `);
  });

  it("is not a side branch of yours to merge or switch to", () => {
    const git = withFix();
    expect(sideBranches(git)).toEqual([]);
    for (const command of ["git switch -c hotfix", "git merge teammate/fix"]) {
      const r = executeCommand(git, command, undefined, undefined, RULES);
      expect(r.ok, command).toBe(false);
      expect(r.lines[0].text).toContain("chưa mở khóa ở Chương 4");
    }
  });

  it("keeps to its own commands, without Chapter 3's", () => {
    const git = twoCommits();
    for (const command of ["git stash", "git reset --soft HEAD~1", "git revert HEAD"]) {
      const r = executeCommand(git, command, undefined, undefined, RULES);
      expect(r.ok, command).toBe(false);
      expect(r.lines[0].text).toContain("chưa mở khóa ở Chương 4");
      expect(r.lines[1].text).toContain("pull, cherry-pick, rebase");
    }
    expect(completeInput(git, "git re", RULES).candidates).toEqual(["restore", "rebase"]);
  });

  it("stays locked outside Chapter 4", () => {
    const git = createGitState([atk]);
    for (const command of ["git pull", "git rebase main", "git cherry-pick abcd"]) {
      expect(error(git, command)).toContain("chưa mở khóa");
    }
  });
});

describe("chapter 4 relics and enemies", () => {
  it("heals 8 HP on every push with Review 2 LGTM", () => {
    const hurt = { ...createPlayer(), hp: 50, relics: [REVIEW_LGTM] };
    const { combat, events } = resolvePush(createCombat(daemon, hurt), ok(twoCommits(), "git push").pushed!);
    expect(combat.player.hp).toBe(58);
    expect(events.at(-1)).toMatchObject({ type: "heal", amount: 8 });
  });

  it("gives 4 Energy every turn with Quyền Admin Prod", () => {
    const start = createCombat(daemon, { ...createPlayer(), relics: [PROD_ADMIN] });
    expect(start.energy).toBe(4);
    expect(resolveEndTurn(start, repo(), daemon).combat.energy).toBe(4);
  });

  it("has the daemon push to origin/main every other turn", () => {
    let combat = createCombat(daemon, createPlayer());
    let git = repo();
    const moved: boolean[] = [];
    for (let turn = 0; turn < 4; turn++) {
      const before = git.remoteHead;
      ({ combat, git } = resolveEndTurn(combat, git, daemon));
      moved.push(git.remoteHead !== before);
    }
    expect(moved).toEqual([true, false, true, false]);
  });

  it("wipes only the useful files that are not staged", () => {
    const git = run(repo(atk, atk2, file("junk.log", "trash")), "git add a.ts");
    const base = createCombat(dragon, createPlayer());
    const wiping = dragon.enemy.enrage!.turnPattern[0];
    const combat = { ...base, enemy: { ...base.enemy, intent: wiping } };
    const { events, git: after } = resolveEndTurn(combat, git, dragon);
    expect(events.find((e) => e.type === "wipe")).toMatchObject({ files: [{ name: "b.ts" }] });
    expect(after.stagingArea.map((f) => f.name)).toEqual(["a.ts"]);
    expect(dirtyFiles(after).map((f) => f.name)).toContain("junk.log");
  });

  it("enters the second phase at half HP, after the announced move", () => {
    const base = createCombat(dragon, createPlayer());
    const low = { ...base, enemy: { ...base.enemy, hp: 180 } };
    const { combat } = resolvePush(low, ok(twoCommits(), "git push").pushed!);
    expect(combat.enemy.intent).toBe(base.enemy.intent);

    const phase2 = dragon.enemy.enrage!.turnPattern;
    const turned = resolveEndTurn(combat, repo(), dragon);
    expect(turned.events.at(-1)).toMatchObject({ type: "enrage", id: "fridayFive" });
    let next = turned.combat;
    for (const expected of [phase2[0], phase2[1], phase2[2], phase2[3], phase2[0]]) {
      expect(next.enemy.intent).toBe(expected);
      next = resolveEndTurn({ ...next, player: createPlayer() }, repo(), dragon).combat;
    }
  });

  it("restores 60% HP or adds 12 ATK at Staging Deploy", () => {
    if (rest.kind !== "rest") throw new Error("expected a rest node");
    const hurt = { ...createPlayer(), hp: 20 };
    expect(forgeOutcome("stash", hurt, rest.rest)).toEqual({ choice: "stash", missing: 20 });
    expect(applyForge(hurt, "rebase", rest.rest).atk).toBe(27);
  });
});

describe("chapters and saves", () => {
  const last = CHAPTERS.at(-1)!;

  it("opens Chapter 4 after the last playable chapter before it", () => {
    // Chapter 3 is only announced, so it cannot be what opens Chapter 4.
    const previous = previousPlayable(last)!;
    expect(previous.nodes.length).toBeGreaterThan(0);
    expect(isChapterOpen(last, [])).toBe(false);
    expect(isChapterOpen(last, [chapterById(1).nodes.at(-1)!.id])).toBe(false);
    expect(isChapterOpen(last, [previous.nodes.at(-1)!.id])).toBe(true);
    expect(isGameFinale("friday-dragon")).toBe(true);
  });

  it("builds a separate hero per chapter", () => {
    const save = readSave({
      started: true,
      completed: ["mini-slime", "outdated-daemon", "staging-deploy"],
      runs: { 4: { missingHp: 30, forge: "rebase" } },
    });
    expect(playerFor(save, 1)).toMatchObject({ maxHp: 110, atk: 15 });
    expect(playerFor(save, 4)).toMatchObject({ maxHp: 120, hp: 90, atk: 27 });
  });

  it("counts commits pushed from zero in a save written before the stat existed", () => {
    const save = readSave({
      started: true,
      completed: ["mini-slime", "repo-forge"],
      missingHp: 12,
      forge: "rebase",
      statsByStage: { "mini-slime": { turns: 3 } },
    });
    expect(save.runs[1]).toEqual({ missingHp: 12, forge: "rebase" });
    expect(save.statsByStage["mini-slime"]).toMatchObject({ turns: 3, commitsPushed: 0 });
  });

  it("sums the certificate over both modes and names the busier one", () => {
    const stats = (commands: number) => ({
      statsByStage: { x: { turns: 1, commands, cleanCommits: 0, poisonedCommits: 0, restored: 2, damage: 0, commitsPushed: 3 } },
    });
    const saves = { cards: { ...readSave({}), ...stats(5) }, terminal: { ...readSave({}), ...stats(9) } };
    expect(gameSummary(saves, "cards")).toEqual({ commitsPushed: 6, bugsCleansed: 4, favorite: "terminal" });
  });
});

type Bot = (git: GitState, combat: CombatState) => string;

/** Plays one fight the way the store does. */
function play(stage: EncounterConfig, player: PlayerState, bot: Bot, cli: boolean) {
  let combat = createCombat(stage, player);
  let git: GitState = { ...createGitState(stage.setup), unlocked: UNLOCKED };
  for (let step = 0; step < 400 && combat.status === "ongoing"; step++) {
    const command = combat.energy ? bot(git, combat) : "end";
    const r = executeCommand(git, command, combat.energy, undefined, RULES);
    if (!r.ok) throw new Error(`${stage.id} turn ${combat.turn}, ${command}: ${r.lines[0].text}`);
    git = r.git;
    combat = { ...combat, energy: combat.energy - r.cost };
    if (r.verb !== "end") ({ combat } = resolveCommand(combat, r, { cli }));
    if (combat.status === "ongoing" && (r.verb === "push" || r.verb === "end")) {
      ({ combat, git } = resolveEndTurn(combat, git, stage));
    }
  }
  return combat;
}

const ROUTES = ["legacy-monolith", "spaghetti-wyrm"].flatMap((branch) =>
  (["stash", "rebase"] as const).flatMap((option) =>
    [false, true].map((cli) => ({ branch, option, cli })),
  ),
);

/** The whole chapter in order, carrying HP and rewards like a real run. Stops at a loss. */
function playRoute(branch: string, option: "stash" | "rebase", bot: Bot, cli: boolean) {
  let player = createPlayer();
  let missing = 0;
  const results: { id: string; status: string; turn: number; hp: number }[] = [];
  for (const id of ["outdated-daemon", branch, "staging-deploy", "force-push-titan", "friday-dragon"]) {
    const current = node(id);
    const hero = { ...player, hp: player.maxHp - missing };
    if (!isEncounter(current)) {
      const outcome = forgeOutcome(option, hero, current.rest);
      player = applyForge(player, outcome.choice, current.rest);
      missing = outcome.missing;
      continue;
    }
    const end = play(current, hero, bot, cli);
    results.push({ id, status: end.status, turn: end.turn, hp: end.player.hp });
    if (end.status !== "won") break;
    missing = missingAfterWin(hero, end.player.hp);
    player = applyReward(player, current.reward);
  }
  return results;
}

describe("chapter 4 balance", () => {
  const hints =
    (cli: boolean): Bot =>
    (g, c) =>
      getHint(g, c, { cli }).command;

  it.each(ROUTES)("following the hints wins: $branch, $option (cli: $cli)", ({ branch, option, cli }) => {
    const results = playRoute(branch, option, hints(cli), cli);
    expect(results.map((r) => r.status), JSON.stringify(results)).toEqual(["won", "won", "won", "won"]);
    for (const r of results) expect(r.turn, r.id).toBeLessThanOrEqual(16);
  });

  it.each(ROUTES)("never cleaning never wins: $branch, $option (cli: $cli)", ({ branch, option, cli }) => {
    const blind: Bot = (git, combat) => {
      const command = hints(cli)({ ...git, workingDir: git.workingDir.filter(isUseful) }, combat);
      const refused = command.startsWith("git restore --staged") && !roomLeft(git, WORKING_DIR_CAP);
      return refused ? 'git commit -m "x"' : command;
    };
    expect(playRoute(branch, option, blind, cli).at(-1)!.status).toBe("lost");
  });
});
