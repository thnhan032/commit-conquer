/**
 * Every UI, terminal and hint string. To translate the game, swap the values
 * here and the encounter text in `chapter1.ts`.
 */
export const strings = {
  meta: {
    title: "Commit & Conquer",
    description: "Game RPG theo lượt dạy Git cho vibe coder",
  },

  /** Short stat printed on each file card and in `git status`. */
  fileStat: {
    clean: "sạch",
    weapon: (n: number) => `${n} DMG`,
    shield: (n: number) => `${n} Giáp`,
    buff: (n: number) => `x${n} ATK`,
    heal: (n: number) => `+${n} HP`,
    trash: "-50%",
    poisoned: (n: number) => `Độc ${n}`,
  },

  fileTag: {
    clean: "sạch",
    weapon: "tấn công",
    shield: "phòng thủ",
    buff: "cường hóa",
    heal: "hồi máu",
    trash: "rác",
    poisoned: "nhiễm độc",
  },

  parser: {
    unclosedQuote: "Lỗi: bạn mở dấu nháy nhưng chưa đóng lại.",
    unclosedQuoteHint: 'Thử: git commit -m "nội dung commit"',
    notGit: (cmd: string) => `"${cmd}" không phải lệnh Git.`,
    notGitHint: "Lệnh bắt đầu bằng git, hoặc gõ end để qua lượt.",
    missingVerb: "Bạn muốn git làm gì? Lệnh còn thiếu hành động.",
    missingVerbHint: "Chương 1 có: status, add, commit, push, restore, restore --staged",
    unknownVerb: (verb: string) => `"git ${verb}" chưa mở khóa ở Chương 1 (hoặc bị gõ sai).`,
    unsupportedFlag: (cmd: string, flag: string) =>
      `"${cmd}" ở Chương 1 chưa hỗ trợ tùy chọn "${flag}".`,

    noEnergy: "Hết Energy! Hãy bấm [Qua lượt] (hoặc gõ end).",
    notEnoughEnergy: (cost: number, energy: number) =>
      `Lệnh này cần ${cost} Energy nhưng bạn chỉ còn ${energy}.`,
    energyHint: "add và restore tốn 1 Energy cho mỗi file. Riêng restore . và restore --staged . luôn tốn 2.",
    endArgs: "Để qua lượt, chỉ cần gõ: end",
    ended: "Bạn kết thúc lượt.",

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
    stagingFull: (cap: number) =>
      `Staging Area đã đầy (${cap}/${cap})! Hãy git commit gọn gàng theo chuẩn Atomic Commit trước khi add thêm.`,
    stagingRoom: (room: number, cap: number) =>
      `Staging Area chỉ còn ${room} chỗ (tối đa ${cap} file mỗi commit). Hãy add ít file hơn.`,
    stagedPartly: (n: number, total: number, cap: number) =>
      `Chỉ stage được ${n}/${total} file vì Staging Area chứa tối đa ${cap}.`,
    staged: (f: string) => `Đã đưa vào Staging Area: ${f}`,
    stagedPoison: "Cẩn thận: bạn vừa stage file nhiễm độc! Commit chứa nó sẽ phản đòn.",
    stagedTrash: "Bạn vừa stage cả file rác. Mỗi file rác làm giảm 50% hiệu lực commit.",

    commitNoMessage: "Commit cần một lời nhắn mô tả thay đổi.",
    commitEmptyMessage: "Lời nhắn commit đang trống. Hãy viết ngắn gọn bạn đã làm gì.",
    commitHint: 'Cú pháp: git commit -m "thêm kiếm"',
    commitUnquoted: "Lời nhắn có dấu cách nên phải đặt trong dấu nháy kép.",
    commitUnquotedHint: (m: string) => `Thử: git commit -m "${m}"`,
    commitNothingStaged: "Staging Area đang trống nên không có gì để commit.",
    commitNothingStagedHint: "Commit chỉ lấy file đã stage. Chạy git add <file> trước.",
    commitTreeCleanHint: "Bạn đã commit hết rồi. Dùng git push để tung chiêu!",
    committed: (id: string, m: string, n: number) => `[main ${id}] ${m} (${n} file)`,
    committedPoison: "Commit này NHIỄM ĐỘC: push lên sẽ vô hiệu và phản đòn 15 HP.",
    committedTrash: "Commit này lẫn file rác nên hiệu lực bị giảm.",

    pushHint: "Chỉ cần gõ: git push",
    pushTarget: (x: string) => `Không có đích push "${x}". Repo này chỉ có origin main.`,
    pushNothing: "Không có commit mới nào để push, nên chưa thể tung chiêu.",
    pushNothingStagedHint: 'File đã stage rồi, còn thiếu bước: git commit -m "..."',
    pushNothingHint: "Quy trình: git add → git commit → git push",
    pushed: (n: number) => `main → origin/main: đã push ${n} commit!`,

    restoreNothing: "git restore cần biết bạn muốn khôi phục file nào.",
    restoreNothingHint: "Thử: git restore <tên-file>, hoặc git restore . để dọn tất cả",
    restoreDotEmpty: "Không có file rác hay nhiễm độc nào trong Working Directory.",
    restoreStaged: (f: string) =>
      `"${f}" đã nằm trong Staging Area, còn git restore chỉ dọn Working Directory.`,
    restoreStagedHint: "Gỡ nó ra trước bằng git restore --staged <file>.",
    unstageNothing: "git restore --staged cần biết bạn muốn gỡ file nào.",
    unstageHint: "Thử: git restore --staged <tên-file>",
    unstageEmpty: "Staging Area đang trống, không có gì để gỡ.",
    notStaged: (f: string) => `"${f}" không nằm trong Staging Area.`,
    unstaged: (f: string) => `Đã gỡ khỏi Staging Area: ${f}`,
    restoreGood: (f: string) =>
      `"${f}" là file tốt! Restore sẽ xóa mất thay đổi bạn vừa viết nên game đã chặn lại.`,
    restoreGoodHint: "Ngoài đời Git không hỏi lại đâu, hãy luôn kiểm tra trước khi restore.",
    restored: (f: string) => `Đã thanh tẩy: ${f}`,
    recovered: (f: string) => `Khôi phục được file tốt: ${f}`,
    restoreDotNote:
      "Game đã giữ lại file tốt cho bạn. Ngoài đời, git restore . hoàn tác MỌI thay đổi chưa stage.",
  },

  hints: {
    sampleMessage: "thêm đòn tấn công",
    end: "Bạn đã hết Energy. Commit chưa push vẫn được giữ lại, lượt sau push chung để lấy Combo.",
    endIdle: "Không còn việc gì đáng tốn Energy ở lượt này. Hãy qua lượt.",
    lethal: "Các commit đang chờ đủ sức hạ gục kẻ địch. Push ngay!",
    pushBlock: "Kẻ địch sắp đánh. Giáp chỉ có tác dụng sau khi push, nên hãy push trước khi qua lượt.",
    pushCombo: "Bạn có từ 2 commit sạch đang chờ. Push cùng lúc để kích hoạt PUSH COMBO x1.5! Push xong là hết lượt.",
    push: "Không còn gì để thêm. Push để commit có hiệu lực và kết thúc lượt.",
    commit: "Đóng gói Staging Area thành một commit (1 Energy).",
    unstagePoison:
      "Staging Area có file nhiễm độc. Gỡ nó ra trước, nếu không cả commit sẽ vô hiệu và phản đòn.",
    unstageTrash: "Staging Area lẫn file rác, làm giảm 50% hiệu lực commit. Gỡ nó ra trước.",
    pairBuff: "File cường hóa nhân đôi sát thương của 1 vũ khí mạnh nhất trong CÙNG commit. Stage chung chúng.",
    addShield: "Kẻ địch sắp tấn công. Dùng đủ 3 Energy để add, commit rồi push một file Giáp. Push xong là hết lượt.",
    addHeal: "Máu đang thấp. Dùng file hồi máu.",
    addAttack: "Thêm một file tấn công. Commit của lượt này có thể để dành, push chung sau để lấy Combo.",
    addAny: "Chuẩn bị thêm một commit cho lần push tới.",
    restorePoison:
      "File nhiễm độc gây 10 sát thương xuyên giáp khi qua lượt và lây sang file khác. Thanh tẩy nó trước (1 Energy).",
    restoreAll: "Có từ 2 file xấu trở lên. git restore . dọn sạch tất cả chỉ với 2 Energy.",
    restoreTrash: "Rác chiếm chỗ trong Working Directory (tối đa 6 file) nên bạn không nhận đủ file mới. Dọn bớt đi.",
    restoreInfected: "Một file tốt của bạn bị nhiễm độc. Khôi phục để dùng lại được, và để độc không lây tiếp.",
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
    kinds: { mob: "Quái nhỏ", side: "Nhiệm vụ phụ", rest: "Trạm nghỉ", elite: "Tiểu Boss", boss: "Boss" },
    locked: "Chưa mở khóa",
    unlocked: "Sẵn sàng",
    completed: "Đã hoàn thành",
    lockedHint: (titles: string[]) => `Hoàn thành "${titles.join('" hoặc "')}" để mở khóa.`,
    practice: "Lệnh luyện tập",
    enter: "VÀO TRẬN",
    replay: "ĐÁNH LẠI",
    start: "BẮT ĐẦU",
    enterRest: "VÀO TRẠM",
    restUsed: "ĐÃ DÙNG",
  },

  forge: {
    intro: "Chọn một. Lựa chọn giữ nguyên đến hết Chương 1.",
    stashTitle: "Nghỉ ngơi",
    stashCommand: "git stash",
    stashLore: "Cất việc dang dở sang một bên và thở một chút.",
    heal: (from: number, to: number, max: number) => `Hồi máu: ${from} → ${to} / ${max} HP`,
    vitality: (from: number, to: number) => `Máu đang đầy: Max HP ${from} → ${to}`,
    rebaseTitle: "Rèn bàn phím",
    rebaseCommand: "git rebase",
    rebaseLore: "Viết lại nền móng cho mọi đòn đánh sau này.",
    attack: (from: number, to: number) => `ATK ${from} → ${to} cho mỗi file tấn công`,
    later: "Để sau",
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
    enemyBlock: "Giáp của địch: chặn sát thương cho đến khi bị phá hết",
    stagedIn: (n: number) => `+${n} STAGED`,
    nextIntent: "Lượt tới",
    recoil: "POISON RECOIL!",
    miss: "VÔ HIỆU",
    comboBanner: (n: number) => `COMBO x${n}!`,
    gainBlock: (n: number) => `+${n} 🛡️`,
    loseBlock: (n: number) => `-${n} 🛡️`,
    crit: "CRIT!",
    gainHp: (n: number) => `+${n} HP`,
    blockedAll: "BLOCKED!",
    pierced: (n: number) => `-${n} ĐỘC XUYÊN GIÁP!`,
    restoreAll: (cost: number) => `Dọn tất cả (${cost}⚡)`,
    capacityTitle: "Rác và độc cũng chiếm chỗ. Đầy thì không nhận thêm file mới.",
    stagingCapacityTitle: "Atomic Commit: mỗi commit tối đa 3 file. Commit để có chỗ trống.",
    buffInfo: (n: number) =>
      `⚡ x${n} sát thương cho 1 vũ khí mạnh nhất trong commit. Mỗi file cường hóa chỉ áp dụng cho 1 vũ khí.`,
    poisonWarning: (n: number) =>
      `Nguy hiểm! Để lại khi qua lượt: ${n} sát thương xuyên giáp và lây sang 1 file sạch.`,
    trashWarning: "Rác chiếm chỗ trong Working Directory và giảm 50% hiệu lực commit.",
    restoresTo: (kind: string) => `git restore sẽ trả lại file ${kind}.`,
    energy: "Energy",
    block: "Giáp: chặn sát thương, mất khi sang lượt mới",
    endTurn: "Qua lượt",
    endTurnTitle: "Kết thúc lượt. Commit chưa push vẫn được giữ lại.",
    injected: (n: number) => `+${n} FILE`,
    workingDir: "Working Directory",
    staging: "Staging Area",
    workingEmpty: "Không có thay đổi",
    stagingEmpty: "Trống. Dùng git add",
    graph: "Commit Graph",
    unpushed: (n: number) => (n ? `${n} commit chưa push` : "Đã đồng bộ"),
    legendClean: "sạch",
    legendTrash: "lẫn rác",
    legendPoison: "nhiễm độc",
  },

  terminal: {
    prompt: "vibe-coder@main $",
    label: "Terminal Git",
    placeholder: "gõ lệnh git, hoặc end để qua lượt. Tab tự điền, ↑↓ lịch sử",
    waiting: "đang xử lý lượt đấu...",
    welcome: (enemy: string) => `${enemy} xuất hiện! Dùng git status để xem tình hình.`,
    combo: "PUSH COMBO! Sát thương và giáp x1.5.",
    strike: (id: string, damage: number, block: number, heal: number) =>
      `Commit ${id}: ${
        [damage && `${damage} sát thương`, block && `+${block} giáp`, heal && `+${heal} HP`]
          .filter(Boolean)
          .join(", ") || "không có hiệu lực"
      }.`,
    recoil: (id: string, n: number) => `Commit ${id} nhiễm độc! Bạn bị phản đòn ${n} HP.`,
    poison: (files: string, n: number, infected?: string) =>
      `Độc từ ${files} xuyên giáp, bạn mất ${n} HP.${infected ? ` ${infected} bị lây nhiễm!` : ""}`,
    enemyAttack: (enemy: string, lost: number, blocked: number) =>
      blocked
        ? `${enemy} tấn công: giáp chặn ${blocked}, bạn mất ${lost} HP.`
        : `${enemy} tấn công, bạn mất ${lost} HP.`,
    autoEnd: "git push kết thúc lượt. Energy còn lại bị bỏ.",
    enemyInject: (enemy: string, files: string) => `${enemy} thả vào Working Directory: ${files}`,
    enemyStage: (enemy: string, files: string) =>
      `${enemy} lén nhét vào Staging Area: ${files}. Kiểm tra trước khi commit!`,
    enemyArmor: (enemy: string, n: number) => `${enemy} bồi thêm ${n} giáp.`,
    armorHit: (n: number) => `Giáp địch chặn ${n}.`,
    newTurn: (n: number, missed: number, block: number) =>
      missed
        ? `Lượt ${n}: Working Directory đầy, lỡ mất ${missed} file mới! Hãy dọn rác hoặc dùng bớt file.`
        : `Lượt ${n}: 3 Energy mới, giáp về ${block}, có thêm file mới.`,
    won: (enemy: string) => `${enemy} đã bị hạ gục!`,
    lost: "Bạn đã gục ngã...",
  },

  cards: {
    status: "Xem tình trạng",
    add: "Chọn file",
    commit: "Đúc đòn đánh",
    push: "Tung chiêu & Hết lượt",
    pushTitle: "Đẩy mọi commit đang chờ rồi kết thúc lượt ngay. Energy còn lại sẽ mất.",
    restore: "Dọn rác, độc",
    unstage: "Gỡ khỏi Staging",
    pickTarget: "Chọn file · Esc",
    cost: (n: number) => `Tốn ${n} Energy`,
    /** Message the `git commit` card uses. */
    commitMessage: "attack",
    ticker: "Lệnh vừa chạy",
  },

  result: {
    winTitle: "CHIẾN THẮNG!",
    loseTitle: "THẤT BẠI",
    loseBody:
      "Hãy nhìn Lượt tới của kẻ địch: dựng giáp trước đòn mạnh, và dọn file nhiễm độc trước khi nó lây lan.",
    chapterTitle: "HOÀN THÀNH CHƯƠNG 1",
    chapterBody: "Bạn đã nắm vững vòng lặp add → commit → push, biết dọn repo bằng restore và gỡ file khỏi Staging bằng restore --staged.",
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
      ["git add .", "Stage tất cả, kể cả file rác và file nhiễm độc! Trong game: tối đa 3 file."],
      ['git commit -m "..."', "Đóng gói Staging Area thành một commit."],
      ["git push", "Đẩy commit lên origin/main. Trong game: mọi commit đang chờ có hiệu lực, rồi hết lượt."],
      ["git restore <file>", "Bỏ thay đổi chưa stage của một file."],
      ["git restore .", "Bỏ mọi thay đổi chưa stage. Trong game: chỉ dọn rác và độc."],
      ["git restore --staged <file>", "Gỡ một file khỏi Staging Area về Working Directory. Nội dung file giữ nguyên."],
      ["git restore --staged .", "Gỡ mọi file khỏi Staging Area. Trong game: tốn 2 Energy."],
    ],
    rulesTitle: "Luật chiến đấu",
    rules: [
      "Mỗi lượt có 3 Energy. status miễn phí; commit và push tốn 1; add, restore và restore --staged tốn 1 cho mỗi file.",
      "File tấn công gây 15 sát thương (cộng thêm nếu đã rèn bàn phím), giáp chặn 12, hồi máu 10.",
      "Một số kẻ địch nhét thẳng file bẩn vào Staging Area. Gỡ ra bằng git restore --staged trước khi commit.",
      "Giáp của kẻ địch chặn sát thương cho đến khi bị phá hết.",
      "HP được giữ giữa các màn. Sau khi thắng, bạn còn ít nhất 60% Max HP. Chơi lại màn đã qua không làm đổi HP.",
      "Mỗi file cường hóa x2 sát thương cho 1 vũ khí mạnh nhất trong cùng commit, không cộng dồn lên một vũ khí.",
      "Atomic Commit: Staging Area chứa tối đa 3 file, nên hãy commit nhỏ và gọn.",
      "Giáp chỉ có sau khi push và mất khi sang lượt mới (trừ phần do relic cấp).",
      "git push là đòn kết liễu lượt: Energy còn lại bị bỏ. Hãy add và commit trước, push sau cùng.",
      "Push từ 2 commit sạch trở lên cùng lúc: COMBO x1.5 sát thương và giáp.",
      "Khi qua lượt, mỗi file nhiễm độc còn trong Working Directory gây 10 sát thương xuyên giáp, và độc lây sang 1 file sạch.",
      "Working Directory chứa tối đa 6 file. Rác và độc chiếm chỗ nên bạn nhận được ít file mới hơn.",
      "git restore . dọn mọi file xấu với giá cố định 2 Energy.",
      "Tự gõ lệnh ở chế độ Terminal: commit sạch gây thêm 20% sát thương.",
      "Mỗi file rác trong commit giảm 50% hiệu lực.",
      "Commit nhiễm độc bị vô hiệu và phản đòn 15 HP.",
    ],
    realGit:
      "Khác với Git thật: file mới chưa từng được commit (untracked) như temp.log không bị git restore xóa. Ngoài đời bạn tự xóa nó, dùng git clean, hoặc thêm vào .gitignore.",
  },
};
