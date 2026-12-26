import type {
  ChapterNode,
  EnemyAction,
  EnemyIntent,
  Relic,
  RestRules,
} from "@/engine/combatEngine";
import type { FileSpec } from "@/engine/gitSimulator";

const weapon = (name: string): FileSpec => ({ name, status: "weapon" });
const shield = (name: string): FileSpec => ({ name, status: "shield" });
const buff = (name: string): FileSpec => ({ name, status: "buff" });
const heal = (name: string): FileSpec => ({ name, status: "heal" });
const trash = (name: string): FileSpec => ({ name, status: "trash" });

const attack = (damage: number): EnemyAction => ({ type: "attack", damage });
const pierce = (damage: number): EnemyAction => ({ type: "attack", damage, pierce: true });
const injectStaged = (...files: FileSpec[]): EnemyAction => ({ type: "inject_staged", files });
const lockMain = (turns: number): EnemyAction => ({ type: "lock_main", turns });
const conflict = (file: string): EnemyAction => ({ type: "conflict", file });

/** An intent that is just one hit. */
const hit = (label: string, damage: number, description: string): EnemyIntent => ({
  label: `${label} ${damage}`,
  description: `${description}, gây ${damage} sát thương`,
  actions: [attack(damage)],
});

export const NOISE_CANCELLING_HEADPHONES: Relic = {
  id: "headphones",
  name: "Tai Nghe Chống Ồn",
  description: "git switch -c tốn 0 Energy",
  sprite: "relic-headphones",
  freeBranch: true,
};

export const SECOND_MONITOR: Relic = {
  id: "monitor",
  name: "Màn Hình Phụ",
  description: "Working Directory chứa thêm 1 file (6 → 7)",
  sprite: "relic-monitor",
  workingDirBonus: 1,
};

export const BACKUP_BRANCH: Relic = {
  id: "backup-branch",
  name: "Nhánh Dự Phòng",
  description: "Vào trận đã có sẵn nhánh hotfix sạch",
  sprite: "relic-branch",
  startBranch: "hotfix",
};

/** A bigger attack bonus than the Chapter 1 forge, and no Max HP for a hero who is already full. */
export const CAMP_RULES: RestRules = { atk: 8, fullHpMaxHp: 0 };

/** In map order: the last node is the chapter boss. */
export const CHAPTER_2: ChapterNode[] = [
  {
    id: "branchling",
    step: "1",
    kind: "mob",
    title: "Branchling",
    subtitle: "Commit an toàn trên nhánh phụ",
    briefing:
      "Branchling khóa nhánh main từ lượt 2: commit thẳng vào main sẽ bị phản đòn 15 HP. Tạo nhánh bằng git switch -c hotfix, commit ở đó, git switch main, git merge hotfix rồi push để được Merge Burst.",
    requires: [],
    commands: ["git switch -c hotfix", "git switch main", "git merge hotfix"],
    enemy: {
      name: "Branchling",
      sprite: "mob-branchling",
      maxHp: 120,
      turnPattern: [
        {
          label: "Khóa main + 6",
          description: "Khóa nhánh main trong lượt tới và quất bạn, gây 6 sát thương",
          actions: [attack(6), lockMain(1)],
        },
        hit("Quất cành", 12, "Quất cành vào bạn"),
        hit("ĐÁNH MẠNH", 16, "Đổ cả tán cây xuống. Hãy dựng giáp"),
      ],
    },
    setup: [weapon("router.ts"), weapon("cache.ts"), shield("guard.ts")],
    supply: [
      [weapon("worker.ts"), shield("firewall.ts")],
      [weapon("queue.ts"), buff("boost.ts")],
      [weapon("cron.ts"), shield("retry.ts"), heal("hotfix.ts")],
    ],
    reward: { type: "maxHp", amount: 15, label: "+15 Max HP" },
  },
  {
    id: "twin-hydra",
    step: "2A",
    kind: "side",
    title: "Twin Hydra",
    subtitle: "Giáp chỉ vỡ bởi Merge Burst",
    briefing:
      "Lớp vảy kép nuốt trọn mọi đòn thường. Chỉ commit được đưa vào main bằng git merge (Merge Burst) mới đập vỡ được nó: tạo nhánh, commit file tấn công, merge rồi push.",
    requires: ["branchling"],
    commands: ["git switch -c feature", "git merge feature", "git push"],
    enemy: {
      name: "Twin Hydra",
      sprite: "side-twin-hydra",
      maxHp: 150,
      startBlock: 60,
      burstOnly: true,
      turnPattern: [
        hit("Cắn", 10, "Một đầu lao tới cắn"),
        hit("Cắn đôi", 14, "Cả hai đầu cùng cắn"),
        hit("Cắn", 10, "Một đầu lao tới cắn"),
        hit("ĐÁNH MẠNH", 18, "Hai đầu nện xuống. Hãy dựng giáp"),
      ],
    },
    setup: [weapon("parser.ts"), weapon("lexer.ts"), shield("guard.ts")],
    supply: [
      [weapon("token.ts"), buff("boost.ts")],
      [weapon("ast.ts"), shield("firewall.ts")],
      [weapon("linter.ts"), shield("armor.ts"), heal("hotfix.ts")],
    ],
    reward: {
      type: "relic",
      relic: NOISE_CANCELLING_HEADPHONES,
      label: "Relic: Tai Nghe Chống Ồn",
    },
  },
  {
    id: "conflict-imp",
    step: "2B",
    kind: "side",
    title: "Conflict Imp",
    subtitle: "Xử lý merge conflict",
    briefing:
      "Tiểu quỷ sửa lén app.ts trên main, nên lần merge tới sẽ bị conflict. Chọn resolve ours (giữ nhánh mới, có Merge Burst) hoặc resolve theirs (giữ main, được thêm giáp).",
    requires: ["branchling"],
    commands: ["git merge <branch>", "resolve ours", "resolve theirs"],
    enemy: {
      name: "Conflict Imp",
      sprite: "side-conflict-imp",
      maxHp: 145,
      turnPattern: [
        {
          label: "Sửa lén app.ts + 8",
          description: "Gây 8 sát thương và sửa app.ts trên main: lần merge tới sẽ conflict",
          actions: [attack(8), conflict("app.ts")],
        },
        {
          label: "Khóa main + 8",
          description: "Gây 8 sát thương và khóa nhánh main trong lượt tới",
          actions: [attack(8), lockMain(1)],
        },
        hit("ĐÁNH MẠNH", 20, "Ném cả đống diff vào bạn. Hãy dựng giáp"),
        hit("Cào", 12, "Cào bạn"),
      ],
    },
    setup: [weapon("api.ts"), weapon("auth.ts"), shield("guard.ts")],
    supply: [
      [weapon("session.ts"), shield("firewall.ts")],
      [weapon("token.ts"), buff("boost.ts")],
      [weapon("proxy.ts"), shield("armor.ts"), heal("hotfix.ts")],
    ],
    reward: { type: "relic", relic: SECOND_MONITOR, label: "Relic: Màn Hình Phụ" },
  },
  {
    id: "branch-camp",
    step: "3",
    kind: "rest",
    title: "Trạm Nghỉ Rừng Nhánh",
    subtitle: "Chọn một nâng cấp",
    briefing:
      "Một khoảng rừng yên tĩnh giữa các nhánh cây. Bạn chỉ chọn được một: hồi 50% Max HP, hoặc rèn bàn phím để tăng ATK đến hết chương.",
    requires: ["twin-hydra", "conflict-imp"],
    commands: ["git stash", "git rebase"],
    reward: { type: "forge", label: `+${CAMP_RULES.atk} ATK hoặc hồi 50% HP` },
    rest: CAMP_RULES,
  },
  {
    id: "deadlock-knight",
    step: "4",
    kind: "elite",
    title: "Deadlock Knight",
    subtitle: "Khóa, nhét rác, nện mạnh",
    briefing:
      "Hiệp sĩ thay phiên khóa main, nhét rác vào Staging Area và nện 20 sát thương. Gỡ rác bằng git restore --staged, làm việc trên nhánh phụ khi main bị khóa.",
    requires: ["branch-camp"],
    commands: ["git switch -c hotfix", "git restore --staged <file>", "git merge hotfix"],
    enemy: {
      name: "Deadlock Knight",
      sprite: "boss-knight",
      maxHp: 190,
      turnPattern: [
        {
          label: "Khóa main",
          description: "Khóa nhánh main trong lượt tới",
          actions: [lockMain(1)],
        },
        {
          label: "Nhét rác",
          description: "Nhét deadlock.log vào Staging Area",
          actions: [injectStaged(trash("deadlock.log"))],
        },
        hit("ĐÁNH MẠNH", 20, "Bổ khiên xuống. Hãy dựng giáp"),
      ],
    },
    setup: [weapon("mutex.ts"), weapon("thread.ts"), shield("guard.ts"), buff("boost.ts")],
    supply: [
      [weapon("pool.ts"), shield("firewall.ts")],
      [weapon("lock.ts"), weapon("sync.ts"), buff("crit.ts")],
      [weapon("async.ts"), shield("armor.ts"), heal("hotfix.ts")],
    ],
    reward: { type: "relic", relic: BACKUP_BRANCH, label: "Relic: Nhánh Dự Phòng" },
  },
  {
    id: "merge-hydra",
    step: "5",
    kind: "boss",
    title: "The Merge Hydra",
    subtitle: "Trùm Chương 2",
    briefing:
      "Trùm khóa main, gây merge conflict và phun độc xuyên giáp. Dưới một nửa HP nó sang giai đoạn hai, khóa lâu hơn và đánh mạnh hơn.",
    requires: ["deadlock-knight"],
    commands: ["git switch -c <branch>", "git merge <branch>", "resolve ours", "resolve theirs"],
    enemy: {
      name: "The Merge Hydra",
      sprite: "boss-merge-hydra",
      maxHp: 230,
      turnPattern: [
        {
          label: "Khóa main + 6",
          description: "Gây 6 sát thương và khóa nhánh main trong lượt tới",
          actions: [attack(6), lockMain(1)],
        },
        {
          label: "Conflict + 8",
          description: "Gây 8 sát thương và sửa app.ts trên main: lần merge tới sẽ conflict",
          actions: [attack(8), conflict("app.ts")],
        },
        {
          label: "Phun độc 6",
          description: "Phun độc xuyên giáp, gây 6 sát thương",
          actions: [pierce(6)],
        },
        hit("ĐÁNH MẠNH", 18, "Ba cái đầu cùng bổ xuống. Hãy dựng giáp"),
      ],
      enrage: {
        below: 0.5,
        turnPattern: [
          {
            label: "Khóa main 2 lượt",
            description: "Khóa nhánh main 2 lượt và phun độc xuyên giáp 4",
            actions: [pierce(4), lockMain(2)],
          },
          {
            label: "Conflict + 12",
            description: "Gây 12 sát thương và sửa config.ts trên main",
            actions: [attack(12), conflict("config.ts")],
          },
          {
            label: "Phun độc 8",
            description: "Phun độc xuyên giáp, gây 8 sát thương",
            actions: [pierce(8)],
          },
          hit("BÃO MERGE", 22, "Cả sáu cái đầu cùng bổ xuống. Một lớp giáp là không đủ"),
        ],
      },
    },
    setup: [weapon("release.ts"), weapon("deploy.ts"), shield("guard.ts"), buff("boost.ts")],
    supply: [
      [weapon("pipeline.ts"), shield("firewall.ts")],
      [weapon("rollout.ts"), weapon("canary.ts"), heal("hotfix.ts")],
      [shield("barrier.ts"), weapon("docker.ts"), buff("crit.ts")],
      [weapon("merge.ts"), shield("armor.ts"), heal("patch.ts")],
    ],
    reward: { type: "victory", label: "Mở khóa Chương 3" },
  },
];
