import { describe, expect, it } from "vitest";
import { CHAPTERS, isChapterOpen } from "@/data/chapters";
import { CHAPTER_1 } from "@/data/chapter1";
import { CAMP_RULES, CHAPTER_2 } from "@/data/chapter2";
import {
  type CombatState,
  type EncounterConfig,
  type PlayerState,
  applyForge,
  applyReward,
  branchCost,
  commitEffect,
  createCombat,
  createPlayer,
  forgeOutcome,
  isEncounter,
  missingAfterWin,
  resolveCommand,
  resolveEndTurn,
  resolvePush,
  startBranches,
  workingDirCap,
} from "./combatEngine";
import { type CommandRules, completeInput, executeCommand } from "./commandParser";
import {
  type FileSpec,
  type GitState,
  createGitState,
  dirtyFiles,
  isUseful,
  unmergedCommits,
  unpushedCommits,
} from "./gitSimulator";
import { getHint } from "./hints";
import { playerFor } from "@/store/gameStore";

const RULES: CommandRules = { chapter: 2, branchCost: 1 };

function nodeOf(id: string) {
  const node = [...CHAPTER_1, ...CHAPTER_2].find((n) => n.id === id);
  if (!node) throw new Error(`no node ${id}`);
  return node;
}
function fightOf(id: string) {
  const node = nodeOf(id);
  if (!isEncounter(node)) throw new Error(`${id} is not a fight`);
  return node;
}

const file = (name: string, status: FileSpec["status"]): FileSpec => ({ name, status });
const BASIC = [file("a.ts", "weapon"), file("b.ts", "weapon"), file("s.ts", "shield")];

function run(git: GitState, ...commands: string[]) {
  let pushed: ReturnType<typeof unpushedCommits> = [];
  for (const command of commands) {
    const r = executeCommand(git, command, undefined, undefined, RULES);
    if (!r.ok) throw new Error(`${command}: ${r.lines[0].text}`);
    git = r.git;
    pushed = r.pushed ?? pushed;
  }
  return { git, pushed };
}
const attempt = (git: GitState, command: string, rules = RULES) =>
  executeCommand(git, command, undefined, undefined, rules);
const error = (git: GitState, command: string) => {
  const r = attempt(git, command);
  expect(r.ok, command).toBe(false);
  return r.lines.map((l) => l.text).join(" ");
};
const cost = (git: GitState, command: string, rules = RULES) => {
  const r = attempt(git, command, rules);
  return r.ok ? r.cost : null;
};

/** `a.ts` committed on `hotfix`, then back on main. */
const onBranch = () =>
  run(createGitState(BASIC), "git switch -c hotfix", "git add a.ts", 'git commit -m "fix"', "git switch main").git;

describe("branch commands", () => {
  it("are locked before Chapter 2", () => {
    const git = createGitState(BASIC);
    for (const command of ["git switch -c x", "git checkout -b x", "git merge x"]) {
      const r = executeCommand(git, command);
      expect(r.ok).toBe(false);
      expect(r.lines[0].text).toContain("chưa mở khóa ở Chương 1");
    }
    expect(executeCommand(git, "resolve ours").lines[0].text).toContain("không phải lệnh Git");
  });

  it("creates for 1 Energy, switches for free, and merges for 1", () => {
    const git = createGitState(BASIC);
    expect(cost(git, "git switch -c hotfix")).toBe(1);
    expect(cost(git, "git checkout -b hotfix")).toBe(1);
    expect(cost(git, "git switch -c hotfix", { chapter: 2, branchCost: 0 })).toBe(0);
    const branched = onBranch();
    expect(cost(branched, "git switch hotfix")).toBe(0);
    expect(cost(branched, "git checkout hotfix")).toBe(0);
    expect(cost(branched, "git merge hotfix")).toBe(1);
  });

  it("keeps commits on their branch until they are merged", () => {
    const git = onBranch();
    expect(unpushedCommits(git)).toEqual([]);
    expect(unmergedCommits(git, "hotfix")).toMatchObject([{ message: "fix", branch: "hotfix" }]);
    expect(error(git, "git push")).toContain("git merge hotfix");

    const { git: merged } = run(git, "git merge hotfix");
    expect(unpushedCommits(merged)).toMatchObject([
      { message: "fix", burst: true },
      { message: "merge hotfix", mergeParentId: merged.branches.hotfix, files: [] },
    ]);
    expect(unmergedCommits(merged, "hotfix")).toEqual([]);
    const { git: after, pushed } = run(merged, "git push");
    expect(pushed).toHaveLength(2);
    expect(after.remoteHead).toBe(after.branches.main);
  });

  it("only pushes main, from a side branch only when it is named", () => {
    const { git } = run(createGitState(BASIC), "git add a.ts", 'git commit -m "x"', "git switch -c hotfix");
    expect(error(git, "git push")).toContain('"hotfix"');
    expect(run(git, "git push origin main").pushed).toHaveLength(1);
  });

  it("explains what it cannot do", () => {
    const git = onBranch();
    expect(error(git, "git switch nope")).toContain("Không có nhánh");
    expect(error(git, "git switch main")).toContain("đang ở nhánh");
    expect(error(git, "git switch -c hotfix")).toContain("đã tồn tại");
    expect(error(git, "git switch -c HEAD")).toContain("không dùng làm tên nhánh");
    expect(error(git, "git switch")).toContain("một tên nhánh");
    expect(error(git, "git switch a.ts")).toContain("là file");
    expect(error(git, "git merge")).toContain("một tên nhánh");
    expect(error(git, "git merge main")).toContain("chính nó");
    expect(error(run(git, "git switch hotfix").git, "git merge hotfix")).toContain('đang ở "hotfix"');
    expect(error(run(git, "git merge hotfix").git, "git merge hotfix")).toContain("Already up to date");
    const { git: two } = run(git, "git switch -c feature");
    expect(error(two, "git switch -c third")).toContain("tối đa 2 nhánh phụ");
  });

  it("completes branch verbs, names and resolve sides", () => {
    const git = onBranch();
    expect(completeInput(git, "git mer", RULES).input).toBe("git merge ");
    expect(completeInput(git, "git merge ho", RULES).input).toBe("git merge hotfix ");
    const { git: merging } = run({ ...git, conflict: "app.ts" }, "git merge hotfix");
    expect(completeInput(merging, "resolve th", RULES).input).toBe("resolve theirs ");
    expect(completeInput(git, "git mer").input).toBe("git mer");
  });
});

describe("merge conflicts", () => {
  const stopped = () => run({ ...onBranch(), conflict: "app.ts" }, "git merge hotfix").git;

  it("stops the merge until a side is picked", () => {
    const git = stopped();
    expect(git.merging).toBe("hotfix");
    expect(unpushedCommits(git)).toEqual([]);
    for (const command of ["git push", "git switch hotfix", 'git commit -m "x"', "git merge hotfix"]) {
      expect(error(git, command)).toContain("merge dở dang");
    }
    expect(attempt(git, "git status").ok).toBe(true);
    expect(attempt(git, "end").ok).toBe(true);
    expect(error(git, "resolve both")).toContain("một bên");
  });

  it("keeps the burst with ours, and drops it for block with theirs", () => {
    const git = stopped();
    expect(cost(git, "resolve ours")).toBe(0);
    for (const side of ["ours", "theirs"] as const) {
      const r = attempt(git, `resolve ${side}`);
      if (!r.ok) throw new Error("resolve failed");
      expect(r.git).toMatchObject({ merging: null, conflict: null });
      expect(unpushedCommits(r.git)[0].burst).toBe(side === "ours");
      const combat = createCombat(fightOf("conflict-imp"), createPlayer());
      expect(resolveCommand(combat, r).combat.block).toBe(side === "ours" ? 0 : 12);
    }
  });
});

describe("branching combat", () => {
  const player = createPlayer();
  const committed = (...commands: string[]) =>
    run(createGitState(BASIC), ...commands).git.commits.at(-1)!;

  it("adds 40% damage to merged commits", () => {
    const commit = committed("git add a.ts b.ts", 'git commit -m "x"');
    expect(commitEffect(commit, player).damage).toBe(30);
    expect(commitEffect({ ...commit, burst: true }, player).damage).toBe(42);
  });

  it("bites a commit made straight onto a locked main, and only that", () => {
    const start = { ...createCombat(fightOf("branchling"), player), lockedTurns: 1, block: 50 };
    const direct = committed("git add a.ts", 'git commit -m "x"');
    expect(resolveCommand(start, { commit: direct }).combat.player.hp).toBe(85);
    const safe = committed("git switch -c hotfix", "git add a.ts", 'git commit -m "x"');
    expect(resolveCommand(start, { commit: safe }).events).toEqual([]);
    expect(resolveCommand({ ...start, lockedTurns: 0 }, { commit: direct }).events).toEqual([]);
  });

  it("locks main for the player turns the enemy announced", () => {
    const branchling = fightOf("branchling");
    let combat = createCombat(branchling, player);
    let git = createGitState(branchling.setup);
    const locked: number[] = [];
    for (let turn = 1; turn <= 6; turn++) {
      if (combat.lockedTurns) locked.push(turn);
      ({ combat, git } = resolveEndTurn({ ...combat, block: 99 }, git, branchling));
    }
    expect(locked).toEqual([2, 5]);
  });

  it("holds Twin Hydra's armor against everything but a Merge Burst", () => {
    const hydra = fightOf("twin-hydra");
    const start = createCombat(hydra, player);
    const plain = committed("git add a.ts b.ts", 'git commit -m "x"');
    const bounced = resolvePush(start, [plain]).combat;
    expect(bounced).toMatchObject({ enemyBlock: 60, enemy: { hp: 150 } });

    const broken = resolvePush(start, [{ ...plain, burst: true }]);
    expect(broken.events.map((e) => e.type)).toEqual(["armorBreak", "strike"]);
    expect(broken.combat).toMatchObject({ enemyBlock: 0, enemy: { hp: 150 - 42 } });
    expect(resolvePush(broken.combat, [plain]).combat.enemy.hp).toBe(150 - 42 - 30);
  });

  it("lets piercing poison through block", () => {
    const boss = fightOf("merge-hydra");
    const combat = createCombat(boss, player);
    const poisonTurn = { ...combat, block: 99, enemy: { ...combat.enemy, intent: boss.enemy.turnPattern[2] } };
    const { events } = resolveEndTurn(poisonTurn, createGitState(boss.setup), boss);
    expect(events[0]).toMatchObject({ type: "enemyAttack", amount: 6, blocked: 0, pierce: true });
  });

  it("moves the boss into its second phase once it falls to half HP", () => {
    const boss = fightOf("merge-hydra");
    const start = createCombat(boss, player);
    const wounded = { ...start, enemy: { ...start.enemy, hp: 115 } };
    const { combat, events } = resolveEndTurn(wounded, createGitState(boss.setup), boss);
    expect(events.at(-1)?.type).toBe("enrage");
    expect(combat.enemy.intent).toBe(boss.enemy.enrage!.turnPattern[0]);
    const next = resolveEndTurn(combat, createGitState(boss.setup), boss);
    expect(next.combat.enemy.intent).toBe(boss.enemy.enrage!.turnPattern[1]);
  });

  it("applies the Chapter 2 relics", () => {
    const relics = ["twin-hydra", "conflict-imp", "deadlock-knight"].reduce(
      (p, id) => applyReward(p, fightOf(id).reward),
      player,
    );
    expect(branchCost(relics)).toBe(0);
    expect(workingDirCap(relics)).toBe(7);
    expect(startBranches(relics)).toEqual(["hotfix"]);
    const git = createGitState(BASIC, startBranches(relics));
    expect(git).toMatchObject({ HEAD: "main", branches: { hotfix: git.branches.main } });
  });

  it("offers half HP or +8 ATK at the camp, and nothing to heal when full", () => {
    const hurt = { ...player, hp: 30 };
    expect(forgeOutcome("stash", hurt, CAMP_RULES)).toEqual({ choice: "stash", missing: 20 });
    expect(forgeOutcome("stash", player, CAMP_RULES)).toEqual({ choice: "stash", missing: 0 });
    expect(applyForge(player, "rebase", CAMP_RULES).atk).toBe(23);
  });
});

describe("chapter 2 map", () => {
  it("starts each chapter with a fresh hero and only that chapter's rewards", () => {
    const save = {
      started: true,
      completed: ["mini-slime", "toxic-bug", "repo-forge", "bloated-golem", "branchling"],
      statsByStage: {},
      chapter: 2,
      runs: { 1: { missingHp: 30, forge: "rebase" as const }, 2: { missingHp: 5, forge: null } },
    };
    expect(playerFor(save, 2)).toEqual({ hp: 110, maxHp: 115, atk: 15, relics: [] });
    const first = playerFor(save, 1);
    expect(first).toMatchObject({ hp: 80, maxHp: 110, atk: 20 });
    expect(first.relics).toHaveLength(2);
  });

  it("opens once Chapter 1's boss falls, and opens Chapter 3 in turn", () => {
    const [, two, three] = CHAPTERS;
    expect(isChapterOpen(two, [])).toBe(false);
    expect(isChapterOpen(two, ["syntax-slime"])).toBe(true);
    expect(isChapterOpen(three, ["syntax-slime"])).toBe(false);
    expect(isChapterOpen(three, ["merge-hydra"])).toBe(true);
  });

  it("has six nodes that split after 1 and join at the camp", () => {
    expect(CHAPTER_2.map((n) => n.step)).toEqual(["1", "2A", "2B", "3", "4", "5"]);
    expect(nodeOf("branch-camp").requires).toEqual(["twin-hydra", "conflict-imp"]);
    expect(CHAPTER_2.map((n) => (isEncounter(n) ? n.enemy.maxHp : null))).toEqual([84, 150, 145, null, 190, 230]);
  });
});

type Bot = (git: GitState, combat: CombatState) => string;

function play(encounter: EncounterConfig, player: PlayerState, bot: Bot, cli: boolean) {
  let combat = createCombat(encounter, player);
  let git = createGitState(encounter.setup, startBranches(player));
  const rules = { chapter: 2, branchCost: branchCost(player), workingDirCap: workingDirCap(player) };
  for (let step = 0; step < 500 && combat.status === "ongoing"; step++) {
    const command = bot(git, combat);
    const r = executeCommand(git, command, combat.energy, player.atk, rules);
    if (!r.ok) throw new Error(`${encounter.id} turn ${combat.turn}, ${command}: ${r.lines[0].text}`);
    git = r.git;
    combat = { ...combat, energy: combat.energy - r.cost };
    ({ combat } = resolveCommand(combat, r, { cli }));
    if (r.verb === "end" && combat.status === "ongoing") {
      ({ combat, git } = resolveEndTurn(combat, git, encounter));
    }
  }
  return combat;
}

function playChapter(sides: string[], option: "stash" | "rebase", bot: Bot, cli: boolean) {
  let hero = createPlayer();
  let missing = 0;
  const results: { id: string; status: string; turn: number; hp: number }[] = [];
  for (const id of ["branchling", ...sides, "branch-camp", "deadlock-knight", "merge-hydra"]) {
    const node = nodeOf(id);
    const player = { ...hero, hp: hero.maxHp - missing };
    if (!isEncounter(node)) {
      const forged = forgeOutcome(option, player, node.rest);
      hero = applyForge(hero, forged.choice, node.rest);
      missing = forged.missing;
      continue;
    }
    const end = play(node, player, bot, cli);
    results.push({ id, status: end.status, turn: end.turn, hp: end.player.hp });
    if (end.status !== "won") break;
    missing = missingAfterWin(end.player, end.player.hp);
    hero = applyReward(hero, node.reward);
  }
  return results;
}

const ROUTES = [["twin-hydra"], ["conflict-imp"], ["twin-hydra", "conflict-imp"]].flatMap((sides) =>
  (["stash", "rebase"] as const).flatMap((option) =>
    [false, true].map((cli) => ({ name: sides.join("+"), sides, option, cli })),
  ),
);

describe("chapter 2 balance", () => {
  const hints = (cli: boolean): Bot => (g, c) => getHint(g, c, { cli }).command;

  it.each(ROUTES)(
    "following the hints wins: $name, $option (cli: $cli)",
    ({ sides, option, cli }) => {
      const results = playChapter(sides, option, hints(cli), cli);
      expect(results.map((r) => r.status), JSON.stringify(results)).toEqual(results.map(() => "won"));
      expect(results).toHaveLength(sides.length + 3);
      for (const r of results) expect(r.turn, r.id).toBeLessThanOrEqual(14);
    },
  );

  // The 60% floor a win guarantees must be enough to clear whatever comes next.
  it.each(["branchling", "twin-hydra", "conflict-imp", "deadlock-knight", "merge-hydra"])(
    "%s can be beaten at the HP floor with no Chapter 2 relic",
    (id) => {
      // The Max HP from Branchling is the least a later node is entered with.
      const hero = id === "branchling" ? createPlayer() : applyReward(createPlayer(), nodeOf("branchling").reward);
      const player = { ...hero, hp: Math.ceil(hero.maxHp * 0.6) };
      for (const cli of [false, true]) expect(play(fightOf(id), player, hints(cli), cli).status).toBe("won");
    },
  );

  it.each([false, true])("Twin Hydra cannot be beaten without merging (cli: %s)", (cli) => {
    const straight: Bot = (git, combat) => {
      // Play the hints as if the armor were ordinary, so nothing ever branches.
      return hints(cli)(git, { ...combat, enemy: { ...combat.enemy, burstOnly: false } });
    };
    expect(play(fightOf("twin-hydra"), createPlayer(), straight, cli).status).toBe("lost");
  });

  it.each([false, true])("committing whatever comes first loses to the boss (cli: %s)", (cli) => {
    const careless: Bot = (git, { energy }) => {
      const first = dirtyFiles(git).find(isUseful) ?? dirtyFiles(git)[0];
      if (energy === 3) return first && git.stagingArea.length < 3 ? `git add ${first.name}` : "end";
      if (energy === 2) return git.stagingArea.length ? 'git commit -m "yolo"' : "end";
      return energy && unpushedCommits(git).length ? "git push" : "end";
    };
    expect(play(fightOf("merge-hydra"), createPlayer(), careless, cli).status).toBe("lost");
  });
});
