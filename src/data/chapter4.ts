import type { ChapterNode, EnemyAction, Relic } from "@/engine/combatEngine";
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
const remote = (message: string): EnemyAction => ({ type: "remote_commit", message });
const lockPush: EnemyAction = { type: "lock_push" };
const wipe: EnemyAction = { type: "wipe_working_dir" };
/** The golden commit on `teammate/fix`: two attack files and a buff. */
const teammateFix: EnemyAction = {
  type: "teammate_fix",
  message: "crit_patch",
  files: [weapon("crit_patch.ts"), weapon("rootcause.ts"), buff("review.ts")],
};

export const CICD_PIPELINE: Relic = {
  id: "cicd",
  name: "CI/CD Pipeline",
  description: "git pull còn gây 15 sát thương lên kẻ địch",
  sprite: "relic-cicd",
  pullDamage: 15,
};

export const REVIEW_LGTM: Relic = {
  id: "lgtm",
  name: "Review 2 LGTM",
  description: "Mỗi lần git push hồi 8 HP",
  sprite: "relic-lgtm",
  pushHeal: 8,
};

export const PROD_ADMIN: Relic = {
  id: "admin",
  name: "Quyền Admin Prod",
  description: "+1 Energy mỗi lượt (3 → 4)",
  sprite: "relic-admin",
  turnEnergy: 1,
};

/** In map order: the last node is the chapter boss. */
export const CHAPTER_4: ChapterNode[] = [
  {
    id: "outdated-daemon",
    step: "1",
    kind: "mob",
    title: "Outdated Daemon",
    subtitle: "Kéo trước, đẩy sau",
    briefing:
      "Cứ hai lượt, con daemon lại đẩy commit lên origin/main. Khi Remote Diverged, git push bị từ chối: hãy git pull để đồng bộ (+8 Giáp) rồi mới push.",
    requires: [],
    commands: ["git pull", "git push"],
    enemy: {
      name: "Outdated Daemon",
      sprite: "mob-daemon",
      maxHp: 180,
      turnPattern: [
        {
          label: "Push lén + 8",
          description: "Đẩy commit lên origin/main và gây 8 sát thương",
          actions: [remote("cron: bump"), attack(8)],
        },
        { label: "Đánh 14", description: "Gây 14 sát thương", actions: [attack(14)] },
      ],
    },
    setup: [weapon("api.ts"), weapon("auth.ts"), shield("shield.ts")],
    supply: [
      [weapon("router.ts"), shield("firewall.ts")],
      [weapon("cache.ts"), buff("boost.ts")],
      [weapon("queue.ts"), shield("guard.ts"), heal("hotfix.ts")],
    ],
    reward: { type: "maxHp", amount: 20, label: "+20 Max HP" },
  },
  {
    id: "legacy-monolith",
    step: "2A",
    kind: "side",
    title: "Legacy Monolith",
    subtitle: "Mượn bản vá của đồng đội",
    briefing:
      "Khối code cổ này quá dày để đập tay không. Đồng đội sẽ đẩy commit vàng crit_patch lên nhánh teammate/fix: git cherry-pick nó về main để gây sát thương ngay lập tức.",
    requires: ["outdated-daemon"],
    commands: ["git cherry-pick <id>", "git pull"],
    enemy: {
      name: "Legacy Monolith",
      sprite: "mob-monolith",
      maxHp: 210,
      turnPattern: [
        {
          label: "Teammate gửi fix + 8",
          description: "Nhánh teammate/fix có commit vàng. Bạn bị 8 sát thương",
          actions: [teammateFix, attack(8)],
        },
        { label: "ĐÈ NGHIẾN 20", description: "Gây 20 sát thương. Hãy dựng giáp!", actions: [attack(20)] },
        {
          label: "Merge ẩu + 8",
          description: "Đẩy commit lên origin/main và gây 8 sát thương",
          actions: [remote("legacy: quick fix"), attack(8)],
        },
        {
          label: "Nợ kỹ thuật",
          description: "Thả dead-code.ts vào Working Directory, gây 10 sát thương",
          actions: [inject(trash("dead-code.ts")), attack(10)],
        },
      ],
    },
    setup: [weapon("adapter.ts"), weapon("facade.ts"), shield("shield.ts")],
    supply: [
      [weapon("proxy.ts"), shield("firewall.ts")],
      [weapon("bridge.ts"), buff("boost.ts")],
      [weapon("mapper.ts"), shield("guard.ts"), heal("hotfix.ts")],
    ],
    reward: { type: "relic", relic: CICD_PIPELINE, label: "Relic: CI/CD Pipeline" },
  },
  {
    id: "spaghetti-wyrm",
    step: "2B",
    kind: "side",
    title: "Spaghetti Wyrm",
    subtitle: "Rebase để Combo x2",
    briefing:
      "Wyrm mọc lại giáp liên tục. Khi origin/main đã đi trước, dùng git rebase main thay vì pull: không được Giáp, nhưng Push Combo kế tiếp tăng từ x1.5 lên x2.0.",
    requires: ["outdated-daemon"],
    commands: ["git rebase main", "git push"],
    enemy: {
      name: "Spaghetti Wyrm",
      sprite: "mob-wyrm",
      maxHp: 215,
      startBlock: 12,
      turnPattern: [
        {
          label: "Rối nhánh + giáp",
          description: "Đẩy commit lên origin/main và mọc lại 8 giáp",
          actions: [remote("spaghetti: tangle"), armor(8)],
        },
        { label: "Quấn 16", description: "Gây 16 sát thương. Hãy dựng giáp!", actions: [attack(16)] },
        {
          label: "Mọc vảy +8",
          description: "Thêm 8 giáp và gây 8 sát thương",
          actions: [armor(8), attack(8)],
        },
      ],
    },
    setup: [weapon("loop.ts"), weapon("goto.ts"), shield("shield.ts")],
    supply: [
      [weapon("callback.ts"), shield("firewall.ts")],
      [weapon("promise.ts"), buff("boost.ts")],
      [weapon("async.ts"), shield("guard.ts"), heal("hotfix.ts")],
    ],
    reward: { type: "relic", relic: REVIEW_LGTM, label: "Relic: Review 2 LGTM" },
  },
  {
    id: "staging-deploy",
    step: "3",
    kind: "rest",
    title: "Trạm Deploy Staging",
    subtitle: "Chọn một trước khi lên Prod",
    briefing:
      "Môi trường staging đang xanh. Trước khi lên Production, chỉ được chọn một: nghỉ lấy lại sức, hoặc rèn lại bộ vũ khí.",
    requires: ["legacy-monolith", "spaghetti-wyrm"],
    commands: ["git pull", "git rebase main"],
    reward: { type: "forge", label: "Hồi 60% HP hoặc +12 ATK" },
    rest: { atk: 12, fullHpMaxHp: 20, healShare: 0.6 },
  },
  {
    id: "force-push-titan",
    step: "4",
    kind: "elite",
    title: "Force-Push Titan",
    subtitle: "Giữ vững main",
    briefing:
      "Titan liên tục đẩy commit lên origin/main, khóa push và nện 28 sát thương. Khi bị khóa push, hãy tích commit để lượt sau tung Combo.",
    requires: ["staging-deploy"],
    commands: ["git pull", "git rebase main", "git commit"],
    enemy: {
      name: "Force-Push Titan",
      sprite: "boss-knight",
      maxHp: 270,
      turnPattern: [
        {
          label: "git push --force",
          description: "Ghi đè origin/main và gây 10 sát thương",
          actions: [remote("titan: force push"), attack(10)],
        },
        { label: "NỆN PROD 28", description: "Gây 28 sát thương. Hãy dựng giáp!", actions: [attack(28)] },
        {
          label: "Khóa push",
          description: "Lượt tới bạn không push được. Đẩy thêm commit lên origin/main",
          actions: [lockPush, remote("titan: lock branch")],
        },
        { label: "NỆN PROD 28", description: "Gây 28 sát thương. Hãy dựng giáp!", actions: [attack(28)] },
      ],
    },
    setup: [weapon("deploy.ts"), weapon("rollback.ts"), shield("shield.ts"), buff("crit.ts")],
    supply: [
      [weapon("canary.ts"), shield("firewall.ts"), shield("armor.ts")],
      [weapon("monitor.ts"), buff("boost.ts"), shield("guard.ts")],
      [weapon("alert.ts"), weapon("probe.ts"), heal("hotfix.ts")],
    ],
    reward: { type: "relic", relic: PROD_ADMIN, label: "Relic: Quyền Admin Prod" },
  },
  {
    id: "friday-dragon",
    step: "5",
    kind: "boss",
    title: "Friday Deploy Dragon",
    subtitle: "Trận cuối: deploy chiều thứ Sáu",
    briefing:
      "Mọi thứ bạn đã học, cùng một lúc: độc lây lan, rác lén vào Staging Area và khóa push. Dưới nửa máu, rồng còn xóa sạch file chưa stage và làm origin/main đi trước.",
    requires: ["force-push-titan"],
    commands: ["git restore --staged <file>", "git pull", "git cherry-pick <id>", "git rebase main"],
    enemy: {
      name: "Friday Deploy Dragon",
      sprite: "boss-dragon",
      maxHp: 350,
      turnPattern: [
        {
          label: "Hơi độc + 8",
          description: "Gây 8 sát thương và làm crit.ts của bạn nhiễm độc",
          actions: [attack(8), inject(infected(buff("crit.ts")))],
        },
        {
          label: "Giả dạng + 6",
          description: "Nhét mimic.ts nhiễm độc vào Staging Area, gây 6 sát thương",
          actions: [injectStaged(poison("mimic.ts")), attack(6)],
        },
        { label: "LỬA DEPLOY 20", description: "Gây 20 sát thương. Hãy dựng giáp!", actions: [attack(20)] },
        {
          label: "Khóa push + 8",
          description: "Lượt tới bạn không push được. Teammate gửi fix lên teammate/fix",
          actions: [lockPush, teammateFix, attack(8)],
        },
      ],
      enrage: {
        below: 0.5,
        label: "17:00 THỨ SÁU!",
        turnPattern: [
          {
            label: "XÓA SẠCH + push",
            description: "Xóa file tốt chưa stage và đẩy commit lên origin/main. Hãy add ngay!",
            actions: [wipe, remote("friday: hotfix on prod")],
          },
          {
            label: "BÃO LỬA 24",
            description: "Gây 24 sát thương. Một lớp giáp là không đủ!",
            actions: [attack(24)],
          },
          {
            label: "Sự cố dây chuyền",
            description: "Khóa push, nhét trojan.ts vào Staging Area, teammate gửi fix",
            actions: [lockPush, injectStaged(poison("trojan.ts")), teammateFix, attack(8)],
          },
          {
            label: "Rác + Độc + 10",
            description: "Thả error.log và memory-leak.ts, đẩy commit lên origin/main",
            actions: [
              inject(poison("memory-leak.ts"), trash("error.log")),
              remote("friday: revert the revert"),
              attack(10),
            ],
          },
        ],
      },
    },
    setup: [weapon("release.ts"), weapon("migration.ts"), shield("shield.ts"), buff("crit.ts")],
    supply: [
      [weapon("patch.ts"), shield("firewall.ts"), shield("armor.ts")],
      [weapon("feature.ts"), weapon("test.ts"), heal("hotfix.ts")],
      [weapon("docs.ts"), buff("boost.ts"), shield("barrier.ts")],
      [weapon("config.ts"), shield("guard.ts"), heal("rollback.ts")],
    ],
    reward: { type: "victory", label: "Phá đảo Commit & Conquer" },
  },
];
