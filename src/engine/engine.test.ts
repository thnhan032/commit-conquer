import { describe, expect, it } from "vitest";
import { CHAPTER_1 } from "@/data/chapter1";
import {
  type CombatState,
  type EncounterConfig,
  type PlayerState,
  applyForge,
  applyReward,
  commitEffect,
  createCombat,
  createPlayer,
  forgeOutcome,
  isEncounter,
  missingAfterWin,
  resolveEndTurn,
  resolvePush,
  WORKING_DIR_CAP,
} from "./combatEngine";
import { completeInput, executeCommand, tokenize } from "./commandParser";
import {
  type FileSpec,
  type GitState,
  createGitState,
  dirtyFiles,
  isUseful,
  unpushedCommits,
  roomLeft,
} from "./gitSimulator";
import { getHint } from "./hints";
import { isUnlocked } from "@/store/gameStore";

const nodeOf = (id: string) => CHAPTER_1.find((n) => n.id === id)!;
const encounter = (id: string): EncounterConfig => {
  const node = nodeOf(id);
  if (!isEncounter(node)) throw new Error(`${id} is not a fight`);
  return node;
};
const [stage1, stage2, mimic, golem, stage3] = [
  "mini-slime",
  "toxic-bug",
  "staging-mimic",
  "bloated-golem",
  "syntax-slime",
].map(encounter);

function run(git: GitState, ...commands: string[]) {
  let pushed: ReturnType<typeof unpushedCommits> = [];
  for (const command of commands) {
    const r = executeCommand(git, command);
    if (!r.ok) throw new Error(`${command}: ${r.lines[0].text}`);
    git = r.git;
    pushed = r.pushed ?? pushed;
  }
  return { git, pushed };
}
const error = (git: GitState, command: string) => {
  const r = executeCommand(git, command);
  expect(r.ok, command).toBe(false);
  return r.lines.map((l) => l.text).join(" ");
};
const names = (files: { name: string }[]) => files.map((f) => f.name);

describe("git commands", () => {
  it("moves one file through add, commit and push", () => {
    let { git } = run(createGitState(stage1.setup), "git add sword.ts");
    expect(names(git.stagingArea)).toEqual(["sword.ts"]);
    expect(names(dirtyFiles(git))).toEqual(["slash.ts", "shield.ts"]);
    ({ git } = run(git, 'git commit -m "thêm kiếm"'));
    expect(git.stagingArea).toEqual([]);
    expect(unpushedCommits(git)).toMatchObject([
      { message: "thêm kiếm", isPoisoned: false, parentId: git.remoteHead },
    ]);
    const { git: after, pushed } = run(git, "git push origin main");
    expect(pushed).toHaveLength(1);
    expect(after.remoteHead).toBe(after.branches.main);
  });

  it("poisons a commit when any staged file is poisoned", () => {
    const { git } = run(createGitState(stage3.setup), "git add .", 'git commit -m "x"');
    expect(git.commits.at(-1)).toMatchObject({ isPoisoned: true });
  });

  it("restores: trash vanishes, infected weapons come back, weapons are kept", () => {
    const { git } = run(createGitState(stage3.setup), "git restore .");
    expect(dirtyFiles(git)).toMatchObject([
      { name: "excalibur.ts", status: "weapon" },
      { name: "fireball.ts", status: "weapon" },
      { name: "shield.ts", status: "shield" },
    ]);
  });

  it("explains failures without changing state", () => {
    const git = createGitState(stage1.setup);
    expect(error(git, "ls")).toContain("không phải lệnh Git");
    expect(error(git, "git")).toContain("thiếu hành động");
    expect(error(git, "git rebase")).toContain("chưa mở khóa");
    expect(error(git, "git add")).toContain("file nào");
    expect(error(git, "git add sword")).toContain('"sword.ts"');
    expect(error(git, "git add nope.ts")).toContain("Không tìm thấy");
    expect(error(git, "git commit")).toContain("lời nhắn");
    expect(error(git, 'git commit -m ""')).toContain("trống");
    expect(error(git, "git commit -m them kiem")).toContain('"them kiem"');
    expect(error(git, 'git commit -m "x')).toContain("chưa đóng");
    expect(error(git, 'git commit -m "x"')).toContain("Staging Area đang trống");
    expect(error(git, "git push")).toContain("Không có commit mới");
    expect(error(git, "git push --force")).toContain("--force");
    expect(error(git, "git restore sword.ts")).toContain("file tốt");
    expect(error(git, "git restore .")).toContain("Không có file rác");
    const { git: staged } = run(git, "git add sword.ts");
    expect(error(staged, "git add sword.ts")).toContain("đã nằm trong");
    expect(error(staged, "git restore sword.ts")).toContain("Staging Area");
  });

  it("tokenizes quotes and autocompletes", () => {
    expect(tokenize("git commit -m “a b”")).toEqual(["git", "commit", "-m", "a b"]);
    const git = createGitState(stage3.setup);
    expect(completeInput(git, "gi").input).toBe("git ");
    expect(completeInput(git, "git st").input).toBe("git status ");
    expect(completeInput(git, "git add ex").input).toBe("git add excalibur.ts ");
    expect(completeInput(git, "git restore ").candidates).toEqual(["fireball.ts", "temp.log"]);
    expect(completeInput(git, "git commit ").input).toBe('git commit -m "');
  });
});

describe("energy", () => {
  const cost = (git: GitState, command: string) => {
    const r = executeCommand(git, command);
    return r.ok ? r.cost : null;
  };

  it("charges per file for add and restore, 1 for commit and push, 0 for status and end", () => {
    const git = createGitState(stage3.setup);
    expect(cost(git, "git status")).toBe(0);
    expect(cost(git, "git add excalibur.ts")).toBe(1);
    expect(cost(git, "git add .")).toBe(3);
    expect(cost(git, "git restore .")).toBe(2);
    // Flat price, however many files it cleans.
    const logs = ["a", "b", "c", "d"].map((n): FileSpec => ({ name: `${n}.log`, status: "trash" }));
    expect(cost(createGitState(logs), "git restore .")).toBe(2);
    expect(cost(createGitState(logs), "git restore a.log")).toBe(1);
    expect(cost(git, "end")).toBe(0);
    expect(cost(git, "next")).toBe(0);
    const { git: staged } = run(git, "git add excalibur.ts");
    expect(cost(staged, 'git commit -m "x"')).toBe(1);
    expect(cost(run(staged, 'git commit -m "x"').git, "git push")).toBe(1);
  });

  it("refuses what the player cannot afford", () => {
    const git = createGitState(stage1.setup);
    const broke = executeCommand(git, "git add sword.ts", 0);
    expect(broke).toMatchObject({ ok: false });
    expect(broke.lines[0].text).toContain("Hết Energy! Hãy bấm [Qua lượt]");
    expect(executeCommand(git, "git add .", 2).lines[0].text).toContain("cần 3 Energy");
    expect(executeCommand(git, "git status", 0).ok).toBe(true);
    expect(executeCommand(git, "end", 0).ok).toBe(true);
  });
});

describe("staging area cap", () => {
  const full = () => run(createGitState(stage3.setup), "git add .").git;

  it("lets `git add .` fill only the free slots, and charges for those", () => {
    const git = createGitState(stage3.setup);
    const first = executeCommand(git, "git add .");
    if (!first.ok) throw new Error("add failed");
    expect(names(first.git.stagingArea)).toEqual(["excalibur.ts", "fireball.ts", "shield.ts"]);
    expect(names(dirtyFiles(first.git))).toEqual(["temp.log"]);
    expect(first.lines.map((l) => l.text).join(" ")).toContain("3/4 file");
    const { git: two } = run(git, "git add shield.ts", "git add excalibur.ts");
    const rest = executeCommand(two, "git add .");
    expect(rest).toMatchObject({ ok: true, cost: 1 });
  });

  it("blocks adding to a full staging area, even with no energy left", () => {
    for (const command of ["git add temp.log", "git add ."]) {
      const r = executeCommand(full(), command, 0);
      expect(r.ok).toBe(false);
      expect(r.lines[0].text).toContain("Staging Area đã đầy (3/3)!");
      expect(r.lines[0].text).toContain("Atomic Commit");
    }
  });

  it("refuses a list that does not fit, and frees up after a commit", () => {
    const git = createGitState(stage3.setup);
    expect(error(git, "git add excalibur.ts fireball.ts shield.ts temp.log")).toContain("chỉ còn 3 chỗ");
    const { git: after } = run(full(), 'git commit -m "x"', "git add temp.log");
    expect(names(after.stagingArea)).toEqual(["temp.log"]);
  });
});

describe("combat rules", () => {
  const file = (name: string, status: FileSpec["status"]): FileSpec => ({ name, status });
  const [atk, atk2] = [file("a.ts", "weapon"), file("b.ts", "weapon")];
  const [def, buff, heal] = [file("s.ts", "shield"), file("x.ts", "buff"), file("h.ts", "heal")];
  const [junk, junk2, bug] = [file("a.log", "trash"), file("b.log", "trash"), file("bug.ts", "poisoned")];
  const commitOf = (...setup: FileSpec[]) =>
    run(createGitState(setup), "git add .", 'git commit -m "x"').git.commits.at(-1)!;
  const player = createPlayer();
  const armed = applyReward(player, stage2.reward);
  const effect = (files: FileSpec[], who = player, options = {}) =>
    commitEffect(commitOf(...files), who, options);

  it("gives every file type its effect", () => {
    expect(effect([atk, atk2])).toEqual({ damage: 30, block: 0, heal: 0 });
    expect(effect([atk, def, heal])).toEqual({ damage: 15, block: 12, heal: 10 });
    expect(effect([buff])).toEqual({ damage: 0, block: 0, heal: 0 });
  });

  it("boosts one weapon per buff and never the same weapon twice", () => {
    const buff2 = file("y.ts", "buff");
    expect(effect([atk, buff]).damage).toBe(30);
    expect(effect([atk, atk2, buff]).damage).toBe(45);
    expect(effect([atk, buff, buff2]).damage).toBe(30);
    expect(effect([atk, atk2, buff], armed).damage).toBe(50);
    // Beyond what staging allows, but the formula should hold: one buff per weapon.
    const four = { ...commitOf(atk, atk2, buff) };
    four.files = [...four.files, { id: "extra", ...buff2 }];
    expect(commitEffect(four, player).damage).toBe(60);
  });

  it("does nothing for a buff on its own", () => {
    expect(effect([buff])).toEqual({ damage: 0, block: 0, heal: 0 });
  });

  it("halves everything per trash file and voids poisoned commits", () => {
    expect(effect([atk, atk2, junk]).damage).toBe(15);
    expect(effect([def, heal, junk])).toEqual({ damage: 0, block: 6, heal: 5 });
    expect(effect([atk, junk, junk2]).damage).toBe(4);
    expect(effect([atk, def, bug])).toEqual({ damage: 0, block: 0, heal: 0 });
  });

  it("adds the relic and the CLI bonus to clean attacks only", () => {
    expect(effect([atk], armed).damage).toBe(20);
    expect(effect([def], armed).damage).toBe(0);
    expect(effect([atk], armed, { cli: true }).damage).toBe(24);
    expect(effect([atk, junk], armed, { cli: true }).damage).toBe(8);
  });

  it("turns 2+ clean commits into a combo", () => {
    const start = createCombat(stage3, player);
    const combo = resolvePush(start, [commitOf(atk, atk2), commitOf(def)]);
    expect(combo.events[0].type).toBe("combo");
    expect(combo.combat).toMatchObject({ block: 18, enemy: { hp: 170 - 45 } });
    const dirty = resolvePush(start, [commitOf(atk), commitOf(atk2, junk)]);
    expect(dirty.events.some((e) => e.type === "combo")).toBe(false);
  });

  it("recoils on poisoned commits and never heals above max HP", () => {
    const start = createCombat(stage2, player);
    const { combat } = resolvePush(start, [commitOf(atk, bug)]);
    expect(combat).toMatchObject({ player: { hp: 85 }, enemy: { hp: 95 } });
    expect(resolvePush(combat, [commitOf(heal)]).combat.player.hp).toBe(95);
    expect(resolvePush(start, [commitOf(heal)]).combat.player.hp).toBe(100);
  });

  it("absorbs enemy damage with block, then clears it for the new turn", () => {
    const git = createGitState(stage1.setup);
    const guarded = { ...createCombat(stage1, player), block: 5, energy: 0 };
    const { combat, events } = resolveEndTurn(guarded, git, stage1);
    expect(events[0]).toMatchObject({ type: "enemyAttack", amount: 3, blocked: 5 });
    expect(combat).toMatchObject({ player: { hp: 97 }, block: 0, energy: 3, turn: 2 });
    expect(combat.enemy.intent.actions).toEqual([{ type: "attack", damage: 18 }]);
  });

  it("lets poison pierce block and infect one useful file", () => {
    const git = createGitState([atk, def, bug, file("bug2.ts", "poisoned")]);
    const guarded = { ...createCombat(stage2, player), block: 50 };
    const { combat, events, git: after } = resolveEndTurn(guarded, git, stage2);
    expect(combat.player.hp).toBe(80);
    const bite = events[0];
    if (bite.type !== "poison" || !bite.infected) throw new Error("expected an infection");
    const { name, restoresTo } = bite.infected;
    expect(["a.ts", "s.ts"]).toContain(name);
    expect(after.workingDir.find((f) => f.name === name)?.status).toBe("poisoned");
    // Restoring gives the original file back.
    const { git: healed } = run(after, `git restore ${name}`);
    expect(healed.workingDir.find((f) => f.name === name)?.status).toBe(restoresTo);
    // Same state, same infection: a rewound fight plays out identically.
    expect(resolveEndTurn(guarded, git, stage2).git).toEqual(after);
  });

  it("still bites when there is nothing left to infect", () => {
    const { events } = resolveEndTurn(createCombat(stage1, player), createGitState([bug]), stage1);
    expect(events[0]).toMatchObject({ type: "poison", amount: 10, infected: undefined });
  });

  it("counts trash and poison toward the cap of 6 when drawing", () => {
    const logs = (n: number) => Array.from({ length: n }, (_, i) => file(`${i}.log`, "trash"));
    const draw = (n: number) => {
      const r = resolveEndTurn(createCombat(stage1, player), createGitState(logs(n)), stage1);
      return { total: dirtyFiles(r.git).length, missed: r.missed };
    };
    expect(draw(3)).toEqual({ total: 5, missed: 0 });
    expect(draw(5)).toEqual({ total: 6, missed: 1 });
    expect(draw(6)).toEqual({ total: 6, missed: 2 });
    expect(draw(7)).toEqual({ total: 7, missed: 2 });
  });

  it("ends the turn with a push, forfeiting the Energy left over", () => {
    const start = createCombat(stage1, player);
    expect(resolvePush(start, [commitOf(atk)]).combat).toMatchObject({ energy: 0, status: "ongoing" });
    // Nothing pushed, nothing forfeited.
    expect(resolvePush(start, []).combat.energy).toBe(3);
  });

  it("keeps unpushed commits across turns", () => {
    const { git } = run(createGitState(stage1.setup), "git add sword.ts", 'git commit -m "a"');
    expect(unpushedCommits(resolveEndTurn(createCombat(stage1, player), git, stage1).git)).toHaveLength(1);
  });
});

describe("git restore --staged", () => {
  const staged = () => run(createGitState(stage3.setup), "git add .").git;
  const cost = (git: GitState, command: string) => {
    const r = executeCommand(git, command);
    return r.ok ? r.cost : null;
  };

  it("moves a file back to the Working Directory without changing it", () => {
    const before = staged();
    const { git } = run(before, "git restore --staged fireball.ts");
    expect(names(git.stagingArea)).toEqual(["excalibur.ts", "shield.ts"]);
    expect(git.workingDir.find((f) => f.name === "fireball.ts")).toEqual(
      before.stagingArea.find((f) => f.name === "fireball.ts"),
    );
    // Now it can be cleansed like any other poisoned file.
    const { git: healed } = run(git, "git restore fireball.ts");
    expect(healed.workingDir.find((f) => f.name === "fireball.ts")?.status).toBe("weapon");
  });

  it("costs 1 per file, or a flat 2 for everything", () => {
    const git = staged();
    expect(cost(git, "git restore --staged shield.ts")).toBe(1);
    expect(cost(git, "git restore -S shield.ts")).toBe(1);
    expect(cost(git, "git restore shield.ts --staged")).toBe(1);
    expect(cost(git, "git restore --staged .")).toBe(2);
    expect(run(git, "git restore --staged .").git.stagingArea).toEqual([]);
    expect(executeCommand(git, "git restore --staged .", 1).ok).toBe(false);
  });

  it("explains what it cannot unstage", () => {
    const git = staged();
    expect(error(git, "git restore --staged temp.log")).toContain("không nằm trong Staging Area");
    expect(error(git, "git restore --staged")).toContain("muốn gỡ file nào");
    expect(error(createGitState(stage1.setup), "git restore --staged .")).toContain("đang trống");
    // The plain restore now points at the way out.
    expect(error(git, "git restore fireball.ts")).toContain("git restore --staged");
  });

  it("completes staged file names", () => {
    const git = staged();
    expect(completeInput(git, "git restore --s").input).toBe("git restore --staged ");
    expect(completeInput(git, "git restore --staged fi").input).toBe("git restore --staged fireball.ts ");
  });
});

describe("a full Working Directory", () => {
  const file = (name: string, status: "trash" | "weapon") => ({ name, status });
  const logs = (n: number) => Array.from({ length: n }, (_, i) => file(`${i}.log`, "trash"));
  const inject = (git: GitState, enemy: EncounterConfig) => {
    const r = resolveEndTurn(createCombat(enemy, createPlayer()), git, enemy);
    return { git: r.git, event: r.events.find((e) => e.type === "inject") };
  };

  it("takes only as many of the enemy's files as there is room for", () => {
    const one = inject(createGitState(logs(5)), stage2);
    expect(dirtyFiles(one.git)).toHaveLength(6);
    expect(one.event).toMatchObject({ files: [{ name: "bug.ts" }], bounced: ["temp.log"] });
    const none = inject(createGitState(logs(6)), stage2);
    expect(dirtyFiles(none.git)).toHaveLength(6);
    expect(none.event).toMatchObject({ files: [], bounced: ["bug.ts", "temp.log"] });
  });

  it("bounces what would spill over from a full Staging Area", () => {
    const files = [...logs(3), file("a.ts", "weapon"), file("b.ts", "weapon"), file("c.ts", "weapon")];
    const staged = run(createGitState(files), "git add a.ts b.ts c.ts").git;
    const full = { ...staged, workingDir: createGitState(logs(6)).workingDir };
    const { git, event } = inject(full, mimic);
    expect(git.stagingArea).toHaveLength(3);
    expect(dirtyFiles(git)).toHaveLength(6);
    expect(event).toMatchObject({ files: [], staged: [], bounced: ["junk.tmp"] });
  });

  it("refuses to unstage until something makes room", () => {
    const staged = run(createGitState([file("a.ts", "weapon")]), "git add a.ts").git;
    const full = { ...staged, workingDir: createGitState(logs(6)).workingDir };
    expect(error(full, "git restore --staged a.ts")).toContain("đầy");
    const { git } = run(full, "git restore 0.log", "git restore --staged a.ts");
    expect(dirtyFiles(git)).toHaveLength(6);
    // A relic that enlarges the directory is respected.
    const rules = { chapter: 2, branchCost: 1, workingDirCap: 7 };
    expect(executeCommand(full, "git restore --staged a.ts", undefined, undefined, rules).ok).toBe(true);
  });
});

describe("chapter 1 mechanics", () => {
  const hero = createPlayer();
  const withRelics = [mimic, golem].reduce((p, e) => applyReward(p, e.reward), hero);

  it("slips files into the Staging Area, or the Working Directory once it is full", () => {
    const git = createGitState(mimic.setup);
    const first = resolveEndTurn(createCombat(mimic, hero), git, mimic);
    expect(names(first.git.stagingArea)).toEqual(["junk.tmp"]);
    expect(first.events.find((e) => e.type === "inject")).toMatchObject({ staged: [{ name: "junk.tmp" }] });
    const { git: full } = run(git, "git add .");
    const spilled = resolveEndTurn(createCombat(mimic, hero), full, mimic);
    expect(spilled.git.stagingArea).toHaveLength(3);
    expect(names(dirtyFiles(spilled.git))).toContain("junk.tmp");
  });

  it("makes pushes break the enemy's block first, which it can rebuild", () => {
    const start = createCombat(golem, hero);
    expect(start.enemyBlock).toBe(15);
    const { git } = run(createGitState(golem.setup), "git add pickaxe.ts drill.ts", 'git commit -m "x"');
    const { combat, events } = resolvePush(start, unpushedCommits(git));
    expect(combat).toMatchObject({ enemyBlock: 0, enemy: { hp: 125 } });
    expect(events[0]).toMatchObject({ type: "strike", absorbed: 15 });
    // The second turn's intent adds armor.
    const later = resolveEndTurn(resolveEndTurn(combat, git, golem).combat, git, golem);
    expect(later.events.find((e) => e.type === "armor")).toMatchObject({ amount: 12, enemyBlock: 12 });
  });

  it("gives 4 Energy on turn 1 and 5 block every turn with the relics", () => {
    const start = createCombat(stage3, withRelics);
    expect(start).toMatchObject({ energy: 4, block: 5 });
    const { combat } = resolveEndTurn(start, createGitState(stage3.setup), stage3);
    expect(combat).toMatchObject({ energy: 3, block: 5 });
  });

  it("offers a heal or more attack at the forge", () => {
    const hurt = { ...hero, hp: 30 };
    expect(forgeOutcome("stash", hurt)).toEqual({ choice: "stash", missing: 20 });
    expect(forgeOutcome("stash", { ...hero, hp: 90 })).toEqual({ choice: "stash", missing: 0 });
    expect(forgeOutcome("stash", hero)).toEqual({ choice: "vitality", missing: 0 });
    expect(forgeOutcome("rebase", hurt)).toEqual({ choice: "rebase", missing: 70 });
    expect(applyForge(hero, "vitality")).toMatchObject({ maxHp: 120, hp: 120 });
    expect(applyForge(hero, "rebase").atk).toBe(20);
  });

  it("carries HP to the next stage, never below 60% after a win", () => {
    expect(missingAfterWin(hero, 90)).toBe(10);
    expect(missingAfterWin(hero, 5)).toBe(40);
    expect(createCombat(stage3, { ...hero, hp: 60 }).player.hp).toBe(60);
  });

  it("branches after stage 1 and merges at the forge", () => {
    const open = (done: string[]) => CHAPTER_1.filter((n) => isUnlocked(n, done)).map((n) => n.step);
    expect(open([])).toEqual(["1"]);
    expect(open(["mini-slime"])).toEqual(["1", "2A", "2B"]);
    expect(open(["mini-slime", "toxic-bug"])).toEqual(["1", "2A", "2B", "3"]);
    expect(open(["mini-slime", "staging-mimic"])).toEqual(["1", "2A", "2B", "3"]);
    expect(open(["mini-slime", "toxic-bug", "repo-forge"])).toContain("4");
    expect(open(["mini-slime", "toxic-bug", "repo-forge"])).not.toContain("5");
  });
});

type Bot = (git: GitState, combat: CombatState) => string;

function play(encounter: EncounterConfig, player: PlayerState, bot: Bot, cli: boolean) {
  let combat = createCombat(encounter, player);
  let git = createGitState(encounter.setup);
  for (let step = 0; step < 300 && combat.status === "ongoing"; step++) {
    const command = combat.energy ? bot(git, combat) : "end";
    const r = executeCommand(git, command, combat.energy);
    if (!r.ok) throw new Error(`${command}: ${r.lines[0].text}`);
    git = r.git;
    combat = { ...combat, energy: combat.energy - r.cost };
    if (r.pushed) ({ combat } = resolvePush(combat, r.pushed, { cli }));
    if (r.verb === "end") ({ combat, git } = resolveEndTurn(combat, git, encounter));
  }
  return combat;
}

/** Walk the map the way the store does: rewards, the forge, and HP carried between fights. */
function playRoute(branch: string, option: "stash" | "rebase", bot: Bot, cli: boolean) {
  let hero = createPlayer();
  let missing = 0;
  const results: { id: string; status: string; turn: number }[] = [];
  for (const id of ["mini-slime", branch, "repo-forge", "bloated-golem", "syntax-slime"]) {
    const node = nodeOf(id);
    const player = { ...hero, hp: hero.maxHp - missing };
    if (!isEncounter(node)) {
      const forged = forgeOutcome(option, player);
      hero = applyForge(hero, forged.choice);
      missing = forged.missing;
      continue;
    }
    const end = play(node, player, bot, cli);
    results.push({ id, status: end.status, turn: end.turn });
    if (end.status !== "won") break;
    missing = missingAfterWin(end.player, end.player.hp);
    hero = applyReward(hero, node.reward);
  }
  return results;
}

const ROUTES = ["toxic-bug", "staging-mimic"].flatMap((branch) =>
  (["stash", "rebase"] as const).flatMap((option) =>
    [false, true].map((cli) => ({ branch, option, cli })),
  ),
);

describe("chapter balance", () => {
  const hints = (cli: boolean): Bot => (g, c) => getHint(g, c, { cli }).command;

  it.each(ROUTES)("following the hints wins: $branch, $option (cli: $cli)", ({ branch, option, cli }) => {
    const results = playRoute(branch, option, hints(cli), cli);
    expect(results.map((r) => r.status)).toEqual(["won", "won", "won", "won"]);
    for (const r of results) expect(r.turn, r.id).toBeLessThanOrEqual(10);
  });

  it.each(ROUTES)("never cleaning never wins: $branch, $option (cli: $cli)", ({ branch, option, cli }) => {
    const blind: Bot = (git, combat) => {
      const command = hints(cli)({ ...git, workingDir: git.workingDir.filter(isUseful) }, combat);
      const refused = command.startsWith("git restore --staged") && !roomLeft(git, WORKING_DIR_CAP);
      return refused ? 'git commit -m "x"' : command;
    };
    const last = playRoute(branch, option, blind, cli).at(-1)!;
    expect(last.status).toBe("lost");
  });

  it.each([false, true])("committing whatever comes first loses to the boss (cli: %s)", (cli) => {
    const player = applyReward(applyReward(createPlayer(), stage1.reward), stage2.reward);
    const careless: Bot = (git, { energy }) => {
      const first = dirtyFiles(git)[0];
      if (energy === 3) return first && git.stagingArea.length < 3 ? `git add ${first.name}` : "end";
      if (energy === 2) return git.stagingArea.length ? 'git commit -m "yolo"' : "end";
      return unpushedCommits(git).length ? "git push" : "end";
    };
    expect(play(stage3, player, careless, cli).status).toBe("lost");
  });
});
