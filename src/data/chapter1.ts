import {
  type ChapterNode,
  type EnemyAction,
  REBASE_ATK,
  REST_MAX_HP,
  type Relic,
} from "@/engine/combatEngine";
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
const injectStaged = (...files: FileSpec[]): EnemyAction => ({ type: "inject_staged", files });
const armor = (amount: number): EnemyAction => ({ type: "block", amount });

export const MECHANICAL_KEYBOARD: Relic = {
  id: "keyboard",
  name: "Bàn phím cơ",
  description: "+5 sát thương cho mỗi commit sạch có file tấn công",
  sprite: "relic-keyboard",
  cleanCommitBonus: 5,
};

export const COFFEE: Relic = {
  id: "coffee",
  name: "Ly Cà Phê",
  description: "+1 Energy ở lượt đầu của mỗi trận",
  sprite: "relic-coffee",
  firstTurnEnergy: 1,
};

export const FIREWALL_SHIELD: Relic = {
  id: "firewall",
  name: "Khiên Firewall",
  description: "+5 Giáp đầu mỗi lượt của bạn",
  sprite: "relic-shield",
  turnBlock: 5,
};

/** In map order: the last node is the chapter boss. */
export const CHAPTER_1: ChapterNode[] = [
  {
    id: "mini-slime",
    step: "1",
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
    step: "2A",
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
    id: "staging-mimic",
    step: "2B",
    kind: "side",
    title: "Staging Mimic",
    subtitle: "Kiểm tra trước khi commit",
    briefing:
      "Con rương giả dạng này nhét thẳng rác và file độc vào Staging Area của bạn. Dùng git restore --staged <file> để gỡ ra trước khi commit.",
    requires: ["mini-slime"],
    commands: ["git status", "git restore --staged <file>", "git restore"],
    enemy: {
      name: "Staging Mimic",
      sprite: "mob-mimic",
      maxHp: 90,
      turnPattern: [
        {
          label: "Nhét rác",
          description: "Lén đưa junk.tmp vào Staging Area",
          actions: [injectStaged(trash("junk.tmp"))],
        },
        { label: "Ngoạm 10", description: "Đớp bạn, gây 10 sát thương", actions: [attack(10)] },
        {
          label: "Giả dạng",
          description: "Lén đưa mimic.ts nhiễm độc vào Staging Area",
          actions: [injectStaged(poison("mimic.ts"))],
        },
        { label: "Ngoạm 10", description: "Đớp bạn, gây 10 sát thương", actions: [attack(10)] },
      ],
    },
    setup: [weapon("saber.ts"), weapon("dart.ts"), shield("shield.ts")],
    supply: [
      [weapon("claw.ts"), shield("firewall.ts")],
      [weapon("spark.ts"), buff("boost.ts")],
      [weapon("mace.ts"), shield("guard.ts"), heal("hotfix.ts")],
    ],
    reward: { type: "relic", relic: COFFEE, label: "Relic: Ly Cà Phê" },
  },
  {
    id: "repo-forge",
    step: "3",
    kind: "rest",
    title: "Lò Rèn Repo",
    subtitle: "Chọn một nâng cấp",
    briefing:
      "Lò rèn yên tĩnh giữa rừng commit. Bạn chỉ chọn được một: nghỉ lấy lại sức, hoặc rèn bàn phím cho đòn đánh mạnh hơn.",
    requires: ["toxic-bug", "staging-mimic"],
    commands: ["git stash", "git rebase"],
    reward: { type: "forge", label: `+${REBASE_ATK} ATK hoặc hồi máu / +${REST_MAX_HP} Max HP` },
  },
  {
    id: "bloated-golem",
    step: "4",
    kind: "elite",
    title: "Bloated Golem",
    subtitle: "Phá lớp giáp phình to",
    briefing:
      "Golem khoác giáp và liên tục bồi thêm. Đòn lẻ bị giáp nuốt mất: hãy tích 2 commit sạch kèm boost.ts rồi push một lần cho Push Combo.",
    requires: ["repo-forge"],
    commands: ["git add <file>", "git commit", "git push"],
    enemy: {
      name: "Bloated Golem",
      sprite: "elite-golem",
      maxHp: 140,
      startBlock: 15,
      turnPattern: [
        {
          label: "GIÁNG BÚA 16",
          description: "Nện xuống đất, gây 16 sát thương. Hãy dựng giáp!",
          actions: [attack(16)],
        },
        { label: "Bồi giáp +12", description: "Golem phình to, thêm 12 giáp", actions: [armor(12)] },
        {
          label: "GIÁNG BÚA 16",
          description: "Nện xuống đất, gây 16 sát thương. Hãy dựng giáp!",
          actions: [attack(16)],
        },
      ],
    },
    setup: [weapon("pickaxe.ts"), weapon("drill.ts"), buff("boost.ts"), shield("shield.ts")],
    supply: [
      [weapon("chisel.ts"), shield("firewall.ts")],
      [weapon("crowbar.ts"), buff("crit.ts"), shield("armor.ts")],
      [weapon("maul.ts"), heal("hotfix.ts"), shield("guard.ts")],
    ],
    reward: { type: "relic", relic: FIREWALL_SHIELD, label: "Relic: Khiên Firewall" },
  },
  {
    id: "syntax-slime",
    step: "5",
    kind: "boss",
    title: "Syntax Slime",
    subtitle: "Thử thách cuối",
    briefing:
      "Trùm cuối đánh mạnh, lây độc trong Working Directory và nhét file bẩn vào Staging Area. Dựng giáp đúng lúc, dọn bằng git restore, gỡ bằng git restore --staged, và để dành commit cho một cú Push Combo.",
    requires: ["bloated-golem"],
    commands: ["git restore", "git restore --staged <file>", "git add <file>", "git commit", "git push"],
    enemy: {
      name: "Syntax Slime",
      sprite: "boss-slime",
      maxHp: 170,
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
          label: "Trộm commit + 8",
          description: "Gây 8 sát thương và nhét trojan.ts nhiễm độc vào Staging Area",
          actions: [attack(8), injectStaged(poison("trojan.ts"))],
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
