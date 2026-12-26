import { describe, expect, it } from "vitest";
import { CHAPTER_1 } from "@/data/chapter1";
import {
  type CombatState,
  type EncounterConfig,
  type PlayerState,
  applyReward,
  commitDamage,
  createCombat,
  createPlayer,
  resolveEnemyTurn,
  resolvePush,
} from "./combatEngine";
import { completeInput, executeCommand, tokenize } from "./commandParser";
import { type GitState, createGitState, dirtyFiles, unpushedCommits } from "./gitSimulator";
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
    expect(names(dirtyFiles(git))).toEqual(["slash.ts"]);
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
    expect(error(git, "git restore sword.ts")).toContain("vũ khí tốt");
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

describe("combat rules", () => {
  const commitOf = (setup: EncounterConfig["setup"]) =>
    run(createGitState(setup), "git add .", 'git commit -m "x"').git.commits.at(-1)!;
  const w = { name: "a.ts", status: "weapon" } as const;
  const tr = (name: string) => ({ name, status: "trash" }) as const;
  const armed = applyReward(createPlayer(), stage2.reward);

  it("computes damage per commit", () => {
    const player = createPlayer();
    expect(commitDamage(commitOf([w]), player)).toBe(25);
    expect(commitDamage(commitOf([w]), armed)).toBe(35);
    expect(commitDamage(commitOf([w, tr("a.log")]), armed)).toBe(12);
    expect(commitDamage(commitOf([w, tr("a.log"), tr("b.log")]), player)).toBe(6);
    expect(commitDamage(commitOf([tr("a.log")]), player)).toBe(0);
  });

  it("adds 20% to clean commits typed in the terminal, and only to those", () => {
    const cli = { cli: true };
    const poisoned = commitOf([w, { name: "bug.ts", status: "poisoned" }]);
    expect(commitDamage(commitOf([w]), createPlayer(), cli)).toBe(30);
    expect(commitDamage(commitOf([w]), armed, cli)).toBe(42);
    expect(commitDamage(commitOf([w, tr("a.log")]), armed, cli)).toBe(12);
    expect(commitDamage(poisoned, armed, cli)).toBe(0);
    const start = createCombat(stage1, createPlayer());
    expect(resolvePush(start, [commitOf([w])], cli).combat.enemy.hp).toBe(20);
  });

  it("recoils 15 HP on a poisoned commit", () => {
    const commit = commitOf([w, { name: "bug.ts", status: "poisoned" }]);
    const { combat } = resolvePush(createCombat(stage2, createPlayer()), [commit]);
    expect(combat.player.hp).toBe(85);
    expect(combat.enemy.hp).toBe(75);
  });

  it("wins stage 1 on turn 1 with two atomic commits, but not with one", () => {
    const start = createCombat(stage1, createPlayer());
    const two = run(
      createGitState(stage1.setup),
      "git add sword.ts", 'git commit -m "a"', "git add slash.ts", 'git commit -m "b"', "git push",
    );
    expect(resolvePush(start, two.pushed).combat.status).toBe("won");
    const one = run(createGitState(stage1.setup), "git add .", 'git commit -m "a"', "git push");
    const after = resolvePush(start, one.pushed).combat;
    expect(after).toMatchObject({ status: "ongoing", enemy: { hp: 25 } });
    const next = resolveEnemyTurn(after, one.git, stage1);
    expect(next.combat).toMatchObject({ turn: 2, player: { hp: 92 } });
    expect(next.combat.enemy.intent.label).toBe("Tấn công 12");
    expect(names(dirtyFiles(next.git))).toEqual(["dagger.ts"]);
  });
});

/** Play a stage to the end with a strategy that returns this turn's commands. */
function play(
  encounter: EncounterConfig,
  player: PlayerState,
  strategy: (git: GitState) => string[],
): CombatState {
  let combat = createCombat(encounter, player);
  let git = createGitState(encounter.setup);
  while (combat.status === "ongoing" && combat.turn < 50) {
    const r = run(git, ...strategy(git));
    git = r.git;
    combat = resolvePush(combat, r.pushed).combat;
    if (combat.status !== "ongoing") break;
    ({ combat, git } = resolveEnemyTurn(combat, git, encounter));
  }
  return combat;
}

describe("chapter balance", () => {
  const sloppy = () => ["git add .", 'git commit -m "yolo"', "git push"];
  const hinted = (git: GitState) => {
    const commands: string[] = [];
    while (commands.at(-1) !== "git push") {
      const { command } = getHint(git);
      commands.push(command);
      ({ git } = run(git, command));
    }
    return commands;
  };

  it("following the hints clears every stage", () => {
    let player = createPlayer();
    const turns = CHAPTER_1.map((stage) => {
      const end = play(stage, player, hinted);
      expect(end.status, stage.id).toBe("won");
      player = applyReward(player, stage.reward);
      return end.turn;
    });
    expect(player.maxHp).toBe(110);
    expect(turns).toEqual([1, 3, 3]);
  });

  it("blind `git add .` loses to the boss", () => {
    const player = applyReward(applyReward(createPlayer(), stage1.reward), stage2.reward);
    expect(play(stage3, player, sloppy).status).toBe("lost");
  });
});
