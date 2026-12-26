import { type ChapterNode, type EnemyAction, type Relic, type RestRules, REST_MAX_HP } from "@/engine/combatEngine";
import type { FileSpec } from "@/engine/gitSimulator";

const weapon = (name: string): FileSpec => ({ name, status: "weapon" });
const shield = (name: string): FileSpec => ({ name, status: "shield" });
const buff = (name: string): FileSpec => ({ name, status: "buff" });
const heal = (name: string): FileSpec => ({ name, status: "heal" });

const attack = (damage: number): EnemyAction => ({ type: "attack", damage });
const corrupt: EnemyAction = { type: "corrupt_working_dir" };
const curseCommit: EnemyAction = { type: "curse_commit" };
const curseRemote: EnemyAction = { type: "curse_remote" };

const strike = (damage: number) => ({
  label: `ĐÁNH MẠNH ${damage}`,
  description: `Gây ${damage} sát thương. Hãy dựng giáp!`,
  actions: [attack(damage)],
});
const jab = (damage: number) => ({
  label: `Đánh nhẹ ${damage}`,
  description: `Gây ${damage} sát thương`,
  actions: [attack(damage)],
});
const wipe = {
  label: "Nhiễu thời gian",
  description: "Sẽ làm nhiễm độc MỌI file tốt trong Working Directory. git stash để cất chúng đi!",
  actions: [corrupt],
};
const hex = {
  label: "Nguyền commit",
  description: "Sẽ nguyền commit chưa push mới nhất (chưa có thì nguyền commit kế tiếp).",
  actions: [curseCommit],
};
const forcePush = {
  label: "Ép push lời nguyền",
  description: "Sẽ nhét một commit bị nguyền vào origin/main: 8 sát thương mỗi lượt đến khi bạn revert.",
  actions: [curseRemote],
};

export const HOURGLASS: Relic = {
  id: "hourglass",
  name: "Đồng Hồ Cát",
  description: "git stash tốn 0 Energy",
  sprite: "relic-hourglass",
  freeStash: true,
};

export const BACKUP_COPY: Relic = {
  id: "backup",
  name: "Bản Sao Lưu",
  description: "Mỗi trận một lần, tự hồi sinh với 30% HP",
  sprite: "relic-backup",
  reviveShare: 0.3,
};

export const CTRL_Z: Relic = {
  id: "ctrlz",
  name: "Phím Ctrl+Z",
  description: "git reset --soft HEAD~1 hoàn lại 1 Energy, một lần mỗi lượt",
  sprite: "relic-ctrlz",
  resetRefund: true,
};

/** A much bigger attack bonus than the earlier forges. Full HP still turns rest into Max HP. */
export const TIME_FORGE_RULES: RestRules = { atk: 10, fullHpMaxHp: REST_MAX_HP };

/** In map order: the last node is the chapter boss. */
export const CHAPTER_3: ChapterNode[] = [
  {
    id: "time-wisp",
    step: "1",
    kind: "mob",
    title: "Time Wisp",
    subtitle: "Cất đồ trước cơn nhiễu",
    briefing:
      "Đốm sáng lạc thời gian này sắp làm hỏng mọi file trong Working Directory. Cất file tốt vào Stash Vault bằng git stash, qua lượt, rồi git stash pop để lấy lại. Vũ khí vừa lấy lại mà commit ngay lượt đó được +5 ATK.",
    requires: [],
    commands: ["git stash", "git stash pop"],
    enemy: {
      name: "Time Wisp",
      sprite: "mob-wisp",
      maxHp: 150,
      turnPattern: [wipe, jab(10), strike(18)],
    },
    setup: [weapon("rewind.ts"), weapon("tick.ts"), shield("shield.ts"), buff("boost.ts")],
    supply: [
      [weapon("pulse.ts"), shield("firewall.ts")],
      [weapon("echo.ts"), buff("crit.ts")],
      [weapon("flux.ts"), shield("guard.ts"), heal("hotfix.ts")],
    ],
    reward: { type: "maxHp", amount: 15, label: "+15 Max HP" },
  },
  {
    id: "glitch-phantom",
    step: "2A",
    kind: "side",
    title: "Glitch Phantom",
    subtitle: "Gỡ commit bị nguyền",
    briefing:
      "Bóng ma này nguyền các commit chưa push. Đừng push commit bị nguyền: git reset --soft HEAD~1 gỡ commit ra, file quay về Staging Area nguyên vẹn để bạn commit lại.",
    requires: ["time-wisp"],
    commands: ["git commit", "git reset --soft HEAD~1", "git push"],
    enemy: {
      name: "Glitch Phantom",
      sprite: "side-phantom",
      maxHp: 180,
      turnPattern: [hex, jab(10), strike(16)],
    },
    setup: [weapon("blink.ts"), weapon("static.ts"), shield("shield.ts")],
    supply: [
      [weapon("glint.ts"), shield("firewall.ts")],
      [weapon("shard.ts"), buff("boost.ts"), shield("guard.ts")],
      [weapon("prism.ts"), shield("armor.ts"), heal("hotfix.ts")],
    ],
    reward: { type: "relic", relic: HOURGLASS, label: "Relic: Đồng Hồ Cát" },
  },
  {
    id: "regression-golem",
    step: "2B",
    kind: "side",
    title: "Regression Golem",
    subtitle: "Hoàn tác trên origin/main",
    briefing:
      "Golem ép commit bị nguyền thẳng vào origin/main. Lịch sử đã push thì không reset: git revert HEAD tạo một commit đảo ngược, gỡ lời nguyền và hồi 12 HP.",
    requires: ["time-wisp"],
    commands: ["git revert HEAD", "git push"],
    enemy: {
      name: "Regression Golem",
      sprite: "side-regression",
      maxHp: 185,
      turnPattern: [forcePush, jab(10), strike(18), jab(10)],
    },
    setup: [weapon("anvil.ts"), shield("shield.ts"), shield("guard.ts"), buff("boost.ts")],
    supply: [
      [weapon("chisel.ts"), shield("firewall.ts")],
      [weapon("rivet.ts"), heal("hotfix.ts")],
      [weapon("maul.ts"), buff("crit.ts"), shield("armor.ts")],
    ],
    reward: { type: "relic", relic: BACKUP_COPY, label: "Relic: Bản Sao Lưu" },
  },
  {
    id: "time-forge",
    step: "3",
    kind: "rest",
    title: "Lò Rèn Thời Gian",
    subtitle: "Trạm nghỉ",
    briefing:
      "Ở đây thời gian đứng yên. Bạn chỉ chọn được một: nghỉ lấy lại sức, hoặc rèn lại vũ khí cho mạnh hơn hẳn.",
    requires: ["glitch-phantom", "regression-golem"],
    commands: ["git stash", "git rebase"],
    rest: TIME_FORGE_RULES,
    reward: { type: "forge", label: "+10 ATK hoặc hồi 50% HP" },
  },
  {
    id: "paradox-warden",
    step: "4",
    kind: "elite",
    title: "Paradox Warden",
    subtitle: "Stash và reset cùng lúc",
    briefing:
      "Kẻ canh giữ nghịch lý vừa làm hỏng Working Directory, vừa nguyền commit, vừa giáng đòn 24. Đọc kỹ Lượt tới: cất file bằng stash, gỡ commit bằng reset --soft.",
    requires: ["time-forge"],
    commands: ["git stash", "git stash pop", "git reset --soft HEAD~1"],
    enemy: {
      name: "Paradox Warden",
      sprite: "elite-warden",
      maxHp: 230,
      turnPattern: [wipe, strike(24), hex, jab(8), strike(24)],
    },
    setup: [weapon("paradox.ts"), weapon("loop.ts"), shield("shield.ts"), buff("boost.ts")],
    supply: [
      [weapon("epoch.ts"), buff("boost.ts"), shield("firewall.ts")],
      [weapon("cycle.ts"), buff("crit.ts"), shield("armor.ts")],
      [weapon("era.ts"), heal("hotfix.ts"), shield("guard.ts")],
    ],
    reward: { type: "relic", relic: CTRL_Z, label: "Relic: Phím Ctrl+Z" },
  },
  {
    id: "chronos-bug",
    step: "5",
    kind: "boss",
    title: "Chronos Bug",
    subtitle: "Dòng thời gian đảo ngược",
    briefing:
      "Con bọ ăn thời gian xoay vòng cả ba chiêu: làm hỏng Working Directory (stash), nguyền commit local (reset --soft) và ép lời nguyền lên origin/main (revert).",
    requires: ["paradox-warden"],
    commands: ["git stash", "git reset --soft HEAD~1", "git revert HEAD", "git push"],
    enemy: {
      name: "Chronos Bug",
      sprite: "boss-chronos",
      maxHp: 280,
      turnPattern: [wipe, strike(20), hex, jab(8), forcePush, strike(24)],
    },
    setup: [weapon("chrono.ts"), weapon("delta.ts"), shield("shield.ts"), buff("boost.ts")],
    supply: [
      [weapon("omega.ts"), buff("boost.ts"), shield("firewall.ts")],
      [weapon("sigma.ts"), weapon("gamma.ts"), heal("hotfix.ts")],
      [shield("barrier.ts"), shield("armor.ts"), buff("crit.ts")],
      [weapon("zeta.ts"), weapon("theta.ts"), heal("patch.ts")],
    ],
    reward: { type: "victory", label: "Mở khóa Chương 4" },
  },
];
