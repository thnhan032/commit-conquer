import { describe, expect, it } from "vitest";
import { CHAPTER_1 } from "@/data/chapter1";
import {
  type CombatState,
  type EncounterConfig,
  type PlayerState,
  applyReward,
  commitEffect,
  createCombat,
  createPlayer,
  resolveEndTurn,
  resolvePush,
} from "./combatEngine";
import { completeInput, executeCommand, tokenize } from "./commandParser";
import {
  type FileSpec,
  type GitState,
  createGitState,
  dirtyFiles,
  isUseful,
  unpushedCommits,
} from "./gitSimulator";
import { getHint } from "./hints";

const [stage1, stage2, stage3] = CHAPTER_1;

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
    expect(effect([atk, atk2, buff], armed).damage).toBe(55);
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
    expect(effect([atk], armed).damage).toBe(25);
    expect(effect([def], armed).damage).toBe(0);
    expect(effect([atk], armed, { cli: true }).damage).toBe(30);
    expect(effect([atk, junk], armed, { cli: true }).damage).toBe(8);
  });

  it("turns 2+ clean commits into a combo", () => {
    const start = createCombat(stage3, player);
    const combo = resolvePush(start, [commitOf(atk, atk2), commitOf(def)]);
    expect(combo.events[0].type).toBe("combo");
    expect(combo.combat).toMatchObject({ block: 18, enemy: { hp: 160 - 45 } });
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
    expect(combat.enemy.intent.label).toContain("18");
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

describe("chapter balance", () => {
  it.each([false, true])("following the hints clears every stage (cli: %s)", (cli) => {
    let player = createPlayer();
    for (const stage of CHAPTER_1) {
      const end = play(stage, player, (g, c) => getHint(g, c, { cli }).command, cli);
      expect(end.status, stage.id).toBe("won");
      expect(end.turn).toBeLessThanOrEqual(6);
      player = applyReward(player, stage.reward);
    }
    expect(player.maxHp).toBe(110);
  });

  it.each([false, true])("playing well but never cleaning loses to the boss (cli: %s)", (cli) => {
    const player = applyReward(applyReward(createPlayer(), stage1.reward), stage2.reward);
    const blind: Bot = (git, combat) =>
      getHint({ ...git, workingDir: git.workingDir.filter(isUseful) }, combat, { cli }).command;
    expect(play(stage3, player, blind, cli).status).toBe("lost");
  });

  it.each([false, true])("committing whatever comes first loses to the boss (cli: %s)", (cli) => {
    const player = applyReward(applyReward(createPlayer(), stage1.reward), stage2.reward);
    const careless: Bot = (git, { energy }) => {
      const first = dirtyFiles(git)[0];
      if (energy === 3) return first ? `git add ${first.name}` : "end";
      return energy === 2 ? 'git commit -m "yolo"' : "git push";
    };
    expect(play(stage3, player, careless, cli).status).toBe("lost");
  });
});
