import type { EncounterConfig, EnemyAction, Relic } from "@/engine/combatEngine";
import type { FileSpec, UsefulStatus } from "@/engine/gitSimulator";

const weapon = (name: string): FileSpec => ({ name, status: "weapon" });
const shield = (name: string): FileSpec => ({ name, status: "shield" });
const buff = (name: string): FileSpec => ({ name, status: "buff" });
const heal = (name: string): FileSpec => ({ name, status: "heal" });
const trash = (name: string): FileSpec => ({ name, status: "trash" });
const poison = (name: string): FileSpec => ({ name, status: "poisoned" });
/** One of the hero's own files, corrupted. `git restore` gives it back. */
const infected = (file: FileSpec): FileSpec => ({
  name: file.name,
  status: "poisoned",
  restoresTo: file.status as UsefulStatus,
});

const attack = (damage: number): EnemyAction => ({ type: "attack", damage });
const inject = (...files: FileSpec[]): EnemyAction => ({ type: "inject", files });

export const MECHANICAL_KEYBOARD: Relic = {
  id: "keyboard",
  name: "Bàn phím cơ",
  description: "+10 sát thương cho mỗi commit sạch có file tấn công",
  sprite: "relic-keyboard",
  cleanCommitBonus: 10,
};

export const CHAPTER_1: EncounterConfig[] = [
  {
    id: "mini-slime",
    stage: 1,
    kind: "mob",
    title: "Mini Slime",
    subtitle: "Đòn đánh đầu tiên",
    briefing:
      "Mỗi lượt bạn có 3 Energy. Nhìn Lượt tới của slime: nó đánh mạnh thì dựng giáp, nó đánh nhẹ thì tấn công. Commit chưa push được giữ lại cho lượt sau.",
    requires: [],
    commands: ["git add", "git commit", "git push"],
    enemy: {
      name: "Mini Slime",
      sprite: "mob-slime",
      maxHp: 50,
      turnPattern: [
        { label: "Đánh nhẹ 8", description: "Húc vào bạn, gây 8 sát thương", actions: [attack(8)] },
        {
          label: "ĐÁNH MẠNH 18",
          description: "Nhảy đè lên bạn, gây 18 sát thương. Hãy dựng giáp!",
          actions: [attack(18)],
        },
      ],
    },
    setup: [weapon("sword.ts"), weapon("slash.ts"), shield("shield.ts")],
    supply: [
      [weapon("dagger.ts"), shield("firewall.ts")],
      [weapon("arrow.ts"), buff("boost.ts")],
      [weapon("spear.ts"), shield("guard.ts"), heal("hotfix.ts")],
    ],
    reward: { type: "maxHp", amount: 10, label: "+10 Max HP" },
  },
  {
    id: "toxic-bug",
    stage: 2,
    kind: "side",
    title: "Toxic Bug",
    subtitle: "Dọn dẹp repo",
    briefing:
      "Con rắn độc này cài bug vào Working Directory. Độc bỏ mặc sẽ xuyên giáp và lây sang file khác mỗi lượt, còn rác chiếm chỗ của file mới. Dùng git restore để dọn kịp thời.",
    requires: ["mini-slime"],
    commands: ["git status", "git add <file>", "git restore"],
    enemy: {
      name: "Toxic Bug",
      sprite: "mob-snake",
      maxHp: 95,
      turnPattern: [
        {
          label: "Xả độc",
          description: "Thả bug.ts nhiễm độc và temp.log vào Working Directory",
          actions: [inject(poison("bug.ts"), trash("temp.log"))],
        },
        { label: "Đánh nhẹ 8", description: "Cắn bạn, gây 8 sát thương", actions: [attack(8)] },
        {
          label: "ĐÁNH MẠNH 18",
          description: "Siết chặt, gây 18 sát thương. Hãy dựng giáp!",
          actions: [attack(18)],
        },
      ],
    },
    setup: [weapon("hammer.ts"), buff("crit.ts"), shield("shield.ts"), trash("debug.log")],
    supply: [
      [weapon("bow.ts"), weapon("axe.ts"), shield("firewall.ts")],
      [weapon("lance.ts"), shield("armor.ts"), heal("hotfix.ts")],
      [weapon("whip.ts"), buff("boost.ts")],
    ],
    reward: { type: "relic", relic: MECHANICAL_KEYBOARD, label: "Relic: Bàn phím cơ" },
  },
  {
    id: "syntax-slime",
    stage: 3,
    kind: "boss",
    title: "Syntax Slime",
    subtitle: "Thử thách cuối",
    briefing:
      "Trùm cuối vừa đánh mạnh vừa lây nhiễm file tốt của bạn. Dựng giáp đúng lúc, cứu file bằng git restore, và để dành commit cho một cú Push Combo.",
    requires: ["toxic-bug"],
    commands: ["git status", "git restore", "git add <file>", "git commit", "git push"],
    enemy: {
      name: "Syntax Slime",
      sprite: "boss-slime",
      maxHp: 160,
      turnPattern: [
        {
          label: "Lây nhiễm + 8",
          description: "Gây 8 sát thương và làm crit.ts của bạn nhiễm độc",
          actions: [attack(8), inject(infected(buff("crit.ts")))],
        },
        {
          label: "ĐÁNH MẠNH 18",
          description: "Đổ sập lên bạn, gây 18 sát thương. Hãy dựng giáp!",
          actions: [attack(18)],
        },
        {
          label: "Rác + Độc",
          description: "Thả syntax-error.ts nhiễm độc và cache.tmp",
          actions: [inject(poison("syntax-error.ts"), trash("cache.tmp"))],
        },
        {
          label: "BÃO LỖI 26",
          description: "Gây 26 sát thương. Một lớp giáp là không đủ!",
          actions: [attack(26)],
        },
      ],
    },
    setup: [weapon("excalibur.ts"), infected(weapon("fireball.ts")), shield("shield.ts"), trash("temp.log")],
    supply: [
      [weapon("thunder.ts"), shield("firewall.ts")],
      [weapon("meteor.ts"), weapon("blizzard.ts"), heal("hotfix.ts")],
      [shield("barrier.ts"), shield("armor.ts"), buff("boost.ts")],
      [weapon("quake.ts"), weapon("laser.ts"), heal("patch.ts")],
    ],
    reward: { type: "victory", label: "Hoàn thành Chương 1" },
  },
];
