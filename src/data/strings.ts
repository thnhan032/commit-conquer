/**
 * Every UI, terminal and hint string. To translate the game, swap the values
 * here and the encounter text in `chapter1.ts`.
 */
export const strings = {
  meta: {
    title: "Commit & Conquer",
    description: "Game RPG theo lượt dạy Git cho vibe coder",
  },

  fileTag: {
    clean: "[sạch]",
    weapon: "[vũ khí]",
    trash: "[rác]",
    poisoned: "[NHIỄM ĐỘC]",
  },

  parser: {
    unclosedQuote: "Lỗi: bạn mở dấu nháy nhưng chưa đóng lại.",
    unclosedQuoteHint: 'Thử: git commit -m "nội dung commit"',
    notGit: (cmd: string) => `"${cmd}" không phải lệnh Git, terminal này chỉ hiểu Git.`,
    notGitHint: "Mọi lệnh đều bắt đầu bằng: git",
    missingVerb: "Bạn muốn git làm gì? Lệnh còn thiếu hành động.",
    missingVerbHint: "Chương 1 có: status, add, commit, push, restore",
    unknownVerb: (verb: string) => `"git ${verb}" chưa mở khóa ở Chương 1 (hoặc bị gõ sai).`,
    unsupportedFlag: (cmd: string, flag: string) =>
      `"${cmd}" ở Chương 1 chưa hỗ trợ tùy chọn "${flag}".`,

    statusArgs: "git status không cần thêm gì phía sau. Chỉ gõ: git status",
    onBranch: (ahead: number) =>
      ahead
        ? `Đang ở nhánh main, có ${ahead} commit chưa push lên origin/main.`
        : "Đang ở nhánh main, đồng bộ với origin/main.",
    stagedHeader: "Đã stage, sẵn sàng commit:",
    unstagedHeader: "Thay đổi chưa stage:",
    treeClean: "Working Directory sạch, không có gì để commit.",
    statusWarning: (n: number) =>
      `Có ${n} file nguy hiểm. Dọn bằng git restore <file> trước khi add.`,

    statusSummary: (unstaged: number, staged: number) =>
      `Không có file nguy hiểm. ${unstaged} file chờ add, ${staged} file chờ commit.`,

    addNothing: "git add cần biết bạn muốn stage file nào.",
    addNothingHint: "Thử: git add <tên-file>, hoặc git add . để stage tất cả",
    addDotEmpty: "Không có thay đổi nào trong Working Directory để stage.",
    addDotEmptyHint: "Nếu đã stage rồi, bước tiếp theo là git commit.",
    alreadyStaged: (f: string) => `"${f}" đã nằm trong Staging Area rồi.`,
    alreadyStagedHint: 'Đóng gói nó bằng: git commit -m "..."',
    noChange: (f: string) => `"${f}" không có thay đổi nào so với commit gần nhất.`,
    noSuchFile: (f: string) => `Không tìm thấy "${f}" trong Working Directory.`,
    noSuchFileHint: "Gõ git status để xem đúng tên file, hoặc nhấn Tab để tự điền.",
    didYouMean: (f: string) => `Có phải ý bạn là "${f}"?`,
    staged: (f: string) => `Đã đưa vào Staging Area: ${f}`,
    stagedPoison: "Cẩn thận: bạn vừa stage file nhiễm độc! Commit chứa nó sẽ phản đòn.",
    stagedTrash: "Bạn vừa stage cả file rác. Mỗi file rác làm giảm 50% sát thương commit.",

    commitNoMessage: "Commit cần một lời nhắn mô tả thay đổi.",
    commitEmptyMessage: "Lời nhắn commit đang trống. Hãy viết ngắn gọn bạn đã làm gì.",
    commitHint: 'Cú pháp: git commit -m "thêm kiếm"',
    commitUnquoted: "Lời nhắn có dấu cách nên phải đặt trong dấu nháy kép.",
    commitUnquotedHint: (m: string) => `Thử: git commit -m "${m}"`,
    commitNothingStaged: "Staging Area đang trống nên không có gì để commit.",
    commitNothingStagedHint: "Commit chỉ lấy file đã stage. Chạy git add <file> trước.",
    commitTreeCleanHint: "Bạn đã commit hết rồi. Dùng git push để tấn công!",
    committed: (id: string, m: string, n: number) => `[main ${id}] ${m} (${n} file)`,
    committedPoison: "Commit này NHIỄM ĐỘC: push lên sẽ gây 0 sát thương và phản đòn 15 HP.",
    committedTrash: "Commit này lẫn file rác nên sát thương bị giảm.",

    pushHint: "Chỉ cần gõ: git push",
    pushTarget: (x: string) => `Không có đích push "${x}". Repo này chỉ có origin main.`,
    pushNothing: "Không có commit mới nào để push, nên chưa thể tấn công.",
    pushNothingStagedHint: 'File đã stage rồi, còn thiếu bước: git commit -m "..."',
    pushNothingHint: "Quy trình tấn công: git add → git commit → git push",
    pushed: (n: number) => `main → origin/main: đã push ${n} commit. Tấn công!`,

    restoreNothing: "git restore cần biết bạn muốn khôi phục file nào.",
    restoreNothingHint: "Thử: git restore <tên-file>, hoặc git restore . để dọn tất cả",
    restoreDotEmpty: "Không có file rác hay nhiễm độc nào trong Working Directory.",
    restoreStaged: (f: string) =>
      `"${f}" đã nằm trong Staging Area, còn git restore chỉ dọn Working Directory.`,
    restoreStagedHint: "Ở Chương 1, hãy commit nó và chịu phạt, hoặc bấm Rewind để chơi lại.",
    restoreWeapon: (f: string) =>
      `"${f}" là vũ khí tốt! Restore sẽ xóa mất thay đổi bạn vừa viết nên game đã chặn lại.`,
    restoreWeaponHint: "Ngoài đời Git không hỏi lại đâu, hãy luôn kiểm tra trước khi restore.",
    restored: (f: string) => `Đã thanh tẩy: ${f}`,
    recovered: (f: string) => `Khôi phục được vũ khí: ${f}`,
    restoreDotNote:
      "Game đã giữ lại vũ khí cho bạn. Ngoài đời, git restore . hoàn tác MỌI thay đổi chưa stage.",
  },

  hints: {
    sampleMessage: "thêm đòn tấn công",
    add: "Chọn vũ khí để đưa vào Staging Area. Mỗi commit sạch là một đòn đánh, nên stage từng file một sẽ ra nhiều đòn hơn.",
    commit: "Staging Area đã có file. Đóng gói chúng thành một commit kèm lời nhắn.",
    commitDirty:
      "Staging Area đang lẫn file xấu và Chương 1 chưa có lệnh gỡ ra. Commit rồi chịu phạt, hoặc bấm Rewind.",
    push: "Commit mới chỉ nằm trên máy bạn. Đẩy chúng lên origin/main để tung đòn.",
    restoreTrash: "Có file rác trong Working Directory. Dọn đi để không lỡ tay commit nó.",
    restorePoison: "Có file nhiễm độc. Đưa nó về trạng thái sạch trước khi làm việc tiếp.",
    restoreWeapon: "Một vũ khí của bạn bị nhiễm độc. Khôi phục nó để dùng lại được.",
    status: "Hãy xem tình trạng repo để biết mình đang có gì.",
  },

  common: {
    hp: "HP",
    atk: "ATK",
    close: "Đóng",
    cheatsheet: "Git Cheatsheet",
    noRelics: "Chưa có relic",
    reward: "Phần thưởng",
  },

  menu: {
    tagline: "Hạ quái vật bằng Git: add, commit, push!",
    chooseMode: "Chọn chế độ chơi",
    modeNames: { cards: "Thẻ bài", terminal: "Terminal" },
    modeBadgeTitle: "Chế độ của lượt chơi này. Đổi chế độ ở Menu.",
    modes: {
      cards: "Chỉ dùng chuột. Bấm thẻ để chạy lệnh Git, hợp với người mới.",
      terminal: "Tự gõ lệnh như thật. Commit sạch gây thêm 20% sát thương.",
    },
    modeNote: "Mỗi chế độ có độ khó và tiến trình riêng.",
    continue: "Tiếp tục",
    newGame: "Chơi mới",
    progress: (done: number, total: number) => `Đã qua ${done}/${total} màn`,
    noSave: "Chưa chơi",
    confirmTitle: "Chơi lại từ đầu?",
    confirmBody: (mode: string, done: number, total: number) =>
      `Tiến trình ở chế độ ${mode} (đã qua ${done}/${total} màn) và các phần thưởng sẽ bị xóa. Chế độ còn lại không bị ảnh hưởng.`,
    confirm: "Xóa và chơi mới",
    cancel: "Hủy",
  },

  map: {
    menu: "Menu",
    chapter: "Chương 1: Vùng Đất Commit",
    kinds: { mob: "Quái nhỏ", side: "Nhiệm vụ phụ", boss: "Boss" },
    locked: "Chưa mở khóa",
    unlocked: "Sẵn sàng",
    completed: "Đã hoàn thành",
    lockedHint: (title: string) => `Hoàn thành "${title}" để mở khóa.`,
    practice: "Lệnh luyện tập",
    enter: "VÀO TRẬN",
    replay: "ĐÁNH LẠI",
    start: "BẮT ĐẦU",
  },

  combat: {
    back: "Bản đồ",
    turn: (n: number) => `Lượt ${n}`,
    hint: "Hint",
    rewind: "Rewind",
    rewindTitle: "Chơi lại màn này từ đầu",
    cliBadge: (percent: number) => `+${percent}% CLI`,
    cliBadgeTitle: "Thưởng cho commit sạch được push khi tự gõ lệnh",
    hintConcept: "Gợi ý 1/2: Ý tưởng",
    hintCommand: "Gợi ý 2/2: Lệnh cụ thể",
    hintMore: "Xem lệnh cụ thể",
    hintFill: "Điền vào terminal",
    hintRun: "Chạy lệnh này",
    hero: "Vibe Coder",
    nextIntent: "Lượt tới",
    recoil: "POISON RECOIL!",
    miss: "0 SÁT THƯƠNG",
    injected: (n: number) => `+${n} FILE`,
    workingDir: "Working Directory",
    staging: "Staging Area",
    workingEmpty: "Không có thay đổi",
    stagingEmpty: "Trống. Dùng git add",
    tracked: (n: number) => `${n} file sạch`,
    graph: "Commit Graph",
    unpushed: (n: number) => (n ? `${n} commit chưa push` : "Đã đồng bộ"),
    legendClean: "sạch",
    legendTrash: "lẫn rác",
    legendPoison: "nhiễm độc",
  },

  terminal: {
    prompt: "vibe-coder@main $",
    label: "Terminal Git",
    placeholder: "gõ lệnh git, Tab để tự điền, ↑↓ xem lịch sử",
    waiting: "đang xử lý lượt đấu...",
    welcome: (enemy: string) => `${enemy} xuất hiện! Dùng git status để xem tình hình.`,
    hit: (id: string, n: number) => `Commit ${id} gây ${n} sát thương.`,
    noDamage: (id: string) => `Commit ${id} không có vũ khí nào nên gây 0 sát thương.`,
    recoil: (id: string, n: number) => `Commit ${id} nhiễm độc! Bạn bị phản đòn ${n} HP.`,
    enemyAttack: (enemy: string, n: number) => `${enemy} tấn công, bạn mất ${n} HP.`,
    enemyInject: (enemy: string, files: string) => `${enemy} thả vào Working Directory: ${files}`,
    newTurn: (n: number) => `Lượt ${n}. Bạn vừa viết thêm code mới.`,
    won: (enemy: string) => `${enemy} đã bị hạ gục!`,
    lost: "Bạn đã gục ngã...",
  },

  cards: {
    status: "Xem tình trạng",
    add: "Chọn vũ khí",
    commit: "Đúc đòn đánh",
    push: "Tung đòn, hết lượt",
    restore: "Dọn rác, độc",
    pickTarget: "Chọn 1 file (Esc: hủy)",
    /** Message the `git commit` card uses. */
    commitMessage: "attack",
    ticker: "Lệnh vừa chạy",
  },

  result: {
    winTitle: "CHIẾN THẮNG!",
    loseTitle: "THẤT BẠI",
    loseBody:
      "Commit nhiễm độc gây phản đòn. Hãy chạy git status rồi git restore trước khi add nhé.",
    chapterTitle: "HOÀN THÀNH CHƯƠNG 1",
    chapterBody: "Bạn đã nắm vững vòng lặp add → commit → push và biết dọn repo bằng restore.",
    toMap: "Về bản đồ",
    retry: "Thử lại",
    replay: "Chơi lại Chương 1",
    stats: {
      turns: "Số lượt",
      commands: "Lệnh đã chạy",
      cleanCommits: "Commit sạch",
      poisonedCommits: "Commit nhiễm độc",
      restored: "File đã thanh tẩy",
      damage: "Sát thương gây ra",
    },
  },

  cheatsheet: {
    title: "Git Cheatsheet",
    flow: "Working Directory → git add → Staging Area → git commit → main → git push → origin/main",
    rows: [
      ["git status", "Xem file nào đã đổi, file nào đã stage."],
      ["git add <file>", "Stage một file. Nên dùng khi repo lẫn file rác."],
      ["git add .", "Stage tất cả, kể cả file rác và file nhiễm độc!"],
      ['git commit -m "..."', "Đóng gói Staging Area thành một commit."],
      ["git push", "Đẩy commit lên origin/main. Trong game: tấn công và hết lượt."],
      ["git restore <file>", "Bỏ thay đổi chưa stage của một file."],
      ["git restore .", "Bỏ mọi thay đổi chưa stage. Trong game: chỉ dọn rác và độc."],
    ],
    rulesTitle: "Luật chiến đấu",
    rules: [
      "Mỗi commit sạch gây sát thương bằng ATK.",
      "Tự gõ lệnh ở chế độ Terminal: commit sạch gây thêm 20% sát thương.",
      "Mỗi file rác trong commit giảm 50% sát thương.",
      "Commit nhiễm độc gây 0 sát thương và phản đòn 15 HP.",
    ],
    realGit:
      "Khác với Git thật: file mới chưa từng được commit (untracked) như temp.log không bị git restore xóa. Ngoài đời bạn tự xóa nó, dùng git clean, hoặc thêm vào .gitignore.",
  },
};
