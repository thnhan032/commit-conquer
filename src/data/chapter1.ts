import type { EncounterConfig, Relic } from "@/engine/combatEngine";
import type { FileSpec } from "@/engine/gitSimulator";

const weapon = (name: string): FileSpec => ({ name, status: "weapon" });
const trash = (name: string): FileSpec => ({ name, status: "trash" });
const poison = (name: string): FileSpec => ({ name, status: "poisoned" });
/** One of the hero's own files, corrupted. `git restore` gives the weapon back. */
const infected = (name: string): FileSpec => ({
  name,
  status: "poisoned",
  restoresTo: "weapon",
});

export const MECHANICAL_KEYBOARD: Relic = {
  id: "keyboard",
  name: "Bàn phím cơ",
  description: "+10 ATK cho mỗi commit sạch",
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
      "Một con slime nhỏ chặn đường. Hãy biến code của bạn thành đòn đánh: stage file, commit, rồi push. Mỗi commit là một đòn riêng!",
    requires: [],
    commands: ["git add", "git commit", "git push"],
    enemy: {
      name: "Mini Slime",
      sprite: "mob-slime",
      maxHp: 50,
      turnPattern: [
        {
          label: "Tấn công 8",
          description: "Húc vào bạn, gây 8 sát thương",
          actions: [{ type: "attack", damage: 8 }],
        },
        {
          label: "Tấn công 12",
          description: "Nhảy đè lên bạn, gây 12 sát thương",
          actions: [{ type: "attack", damage: 12 }],
        },
      ],
    },
    setup: [weapon("sword.ts"), weapon("slash.ts")],
    weaponSupply: ["dagger.ts", "arrow.ts", "spear.ts"],
    reward: { type: "maxHp", amount: 10, label: "+10 Max HP" },
  },
  {
    id: "toxic-bug",
    stage: 2,
    kind: "side",
    title: "Toxic Bug",
    subtitle: "Dọn dẹp repo",
    briefing:
      "Con rắn độc này xả rác và cài bug vào Working Directory của bạn. Đừng vội git add . mà hãy chọn đúng file, và dùng git restore để thanh tẩy.",
    requires: ["mini-slime"],
    commands: ["git status", "git add <file>", "git restore"],
    enemy: {
      name: "Toxic Bug",
      sprite: "mob-snake",
      maxHp: 75,
      turnPattern: [
        {
          label: "Xả rác",
          description: "Thả temp.log vào Working Directory",
          actions: [{ type: "inject", files: [trash("temp.log")] }],
        },
        {
          label: "Cài bug",
          description: "Thả bug.ts nhiễm độc vào Working Directory",
          actions: [{ type: "inject", files: [poison("bug.ts")] }],
        },
      ],
    },
    setup: [weapon("shield.ts"), trash("debug.log")],
    weaponSupply: ["hammer.ts", "bow.ts", "axe.ts"],
    reward: { type: "relic", relic: MECHANICAL_KEYBOARD, label: "Relic: Bàn phím cơ" },
  },
  {
    id: "syntax-slime",
    stage: 3,
    kind: "boss",
    title: "Syntax Slime",
    subtitle: "Thử thách cuối",
    briefing:
      "Trùm cuối thả cả rác lẫn độc mỗi lượt, và lây nhiễm cả vũ khí của bạn. Dùng git status để soi, git restore để cứu file, rồi add thật chọn lọc.",
    requires: ["toxic-bug"],
    commands: ["git status", "git restore", "git add <file>", "git commit", "git push"],
    enemy: {
      name: "Syntax Slime",
      sprite: "boss-slime",
      maxHp: 120,
      turnPattern: [
        {
          label: "Rác + Độc",
          description: "Thả cache.tmp và cài syntax-error.ts nhiễm độc",
          actions: [
            { type: "inject", files: [trash("cache.tmp"), poison("syntax-error.ts")] },
          ],
        },
        {
          label: "Lây nhiễm + 18",
          description: "Gây 18 sát thương, xả rác và làm vũ khí combo.ts nhiễm độc",
          actions: [
            { type: "attack", damage: 18 },
            { type: "inject", files: [trash("temp.log"), infected("combo.ts")] },
          ],
        },
        {
          label: "Bão lỗi + 25",
          description: "Gây 25 sát thương, thả rác và bug.ts nhiễm độc",
          actions: [
            { type: "attack", damage: 25 },
            { type: "inject", files: [trash("npm-debug.log"), poison("bug.ts")] },
          ],
        },
      ],
    },
    setup: [weapon("excalibur.ts"), infected("fireball.ts"), trash("temp.log")],
    weaponSupply: ["thunder.ts", "meteor.ts", "blizzard.ts"],
    reward: { type: "victory", label: "Hoàn thành Chương 1" },
  },
];
