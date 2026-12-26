/** Built-in pixel art, shown until real PNGs exist in public/sprites. */
import { CHAPTER_3_ART } from "./pixelArtChapter3";
import { CHAPTER_4_ART } from "./pixelArtChapter4";

export interface PixelArt {
  palette: Record<string, string>;
  rows: string[];
}

const HERO: PixelArt = {
  palette: {
    k: "#0f172a", h: "#7c5a45", H: "#5f4334", s: "#d9a77f",
    c: "#38bdf8", b: "#475f8a", B: "#374b6e", w: "#8a7355", W: "#6d5a42", g: "#6ee7b7",
  },
  rows: [
    "......kkkkk.....",
    "....kkhhhhhkk...",
    "...khhhhhhhhhk..",
    "..khHhhhhhhhhhk.",
    "..ccHhhhhhhhssc.",
    "..ccHHhhhhhhssc.",
    "..kkHHHhhhhsssk.",
    "...kkHHHHhsskk..",
    "..kbbkkkkkkbbk..",
    ".kbbbbbbbbbbbbk.",
    ".kbBkwwwwwwkbbbk",
    ".kbBkwgwwwwkbkbk",
    ".kBBkwwgwwWkbkss",
    ".kskkwgwwWWkbkkk",
    "..kkBkkkkkkBk...",
    "...kBBBBBBBBk...",
  ],
};

const SLIME: PixelArt = {
  palette: { k: "#0f172a", g: "#5fa777", l: "#a7d9ae", d: "#3d7a59", w: "#f1f5f9", m: "#1f3d2e" },
  rows: [
    "................",
    "................",
    "......kkkkk.....",
    "....kkgggggkk...",
    "...kgllggggggk..",
    "..kgllggggggggk.",
    "..kglgggggggggk.",
    ".kgggggggggggggk",
    ".kgwkgggwkggggdk",
    ".kgkkgggkkggggdk",
    ".kggggggggggggdk",
    ".kgggmmmgggggddk",
    ".kgggggggggggddk",
    ".kdggggggggddddk",
    "..kkddddddddkkk.",
    "....kkkkkkkk....",
  ],
};

const BOSS: PixelArt = {
  palette: {
    k: "#0f172a", g: "#8b6bb1", l: "#c4a7e0", d: "#5d4482",
    w: "#fef3c7", r: "#e0565b", y: "#d9a441", m: "#2a1b3d",
  },
  rows: [
    "...y...yy...y...",
    "...yy.yyyy.yy...",
    "...yyyyryyyyy...",
    "...kyyyyyyyyk...",
    "..kgllgggggggk..",
    ".kgllgggggggggk.",
    ".kgkkgggkkggggk.",
    "kggwrkggwrkggggk",
    "kggwrkggwrkgggdk",
    "kgggggggggggggdk",
    "kggmmmmmmmggggdk",
    "kggmwmwmwmgggddk",
    "kgggmmmmmgggdddk",
    "kdgggggggggddddk",
    ".kkddddddddddkk.",
    "...kkkkkkkkkk...",
  ],
};

const KEYBOARD: PixelArt = {
  palette: { k: "#0f172a", b: "#64748b", w: "#e2e8f0", c: "#38bdf8", r: "#e0565b" },
  rows: [
    "................",
    "................",
    "................",
    "kkkkkkkkkkkkkkkk",
    "kbbbbbbbbbbbbbbk",
    "kbrbwbwbwbwbwbbk",
    "kbbbbbbbbbbbbbbk",
    "kbwbwbwbwbwbccbk",
    "kbbbbbbbbbbbbbbk",
    "kbwbwwwwwwwbwbbk",
    "kbbbbbbbbbbbbbbk",
    "kkkkkkkkkkkkkkkk",
    "................",
    "................",
    "................",
    "................",
  ],
};

/** A chest that is not a chest. */
const MIMIC: PixelArt = {
  palette: { k: "#0f172a", w: "#8b5a2b", d: "#5f3b1c", y: "#d9a441", t: "#f1f5f9", r: "#e0565b", e: "#a3e635" },
  rows: [
    "................",
    "....kkkkkkkk....",
    "..kkwwwwwwwwkk..",
    ".kwwewwwwwwewwk.",
    ".kwwwwwwwwwwwwk.",
    ".kyyyyyyyyyyyyk.",
    ".ktktktktktktkk.",
    ".kkkkkkkkkkkkkk.",
    ".kkkrrrrrrkkkkk.",
    ".kktktktktktktk.",
    ".kyyyyykkyyyyyk.",
    ".kddddkyykddddk.",
    ".kdddddkkdddddk.",
    ".kddddddddddddk.",
    ".kkkkkkkkkkkkkk.",
    "................",
  ],
};

const GOLEM: PixelArt = {
  palette: { k: "#0f172a", g: "#8b93a1", l: "#c3c9d4", d: "#5b6270", y: "#fbbf24" },
  rows: [
    "......kkkk......",
    ".....kllggk.....",
    ".....kygygk.....",
    "..kkkkggggkkkk..",
    ".kllgkkkkkkggdk.",
    "klggggllgggggddk",
    "klggglllggggdddk",
    "kggkgggggggdkddk",
    "kggkgggddggdkddk",
    "kddkggddddddkddk",
    "kkkkgdddddddkkkk",
    "...kgggkkgddk...",
    "...kggdk.kgddk..",
    "..klggdk.klgddk.",
    "..kddddk.kddddk.",
    "..kkkkkk.kkkkkk.",
  ],
};

/** A sapling with a forked crown. */
const BRANCHLING: PixelArt = {
  palette: { k: "#0f172a", g: "#4ade80", d: "#15803d", b: "#8b5a2b", w: "#f1f5f9", c: "#22d3ee" },
  rows: [
    "..kk........kk..",
    ".kggk......kcck.",
    ".kgdk......kcdk.",
    "..kbk......kbk..",
    "...kbk....kbk...",
    "....kbk..kbk....",
    ".....kbkkbk.....",
    "....kbbbbbbk....",
    "...kbbbbbbbbk...",
    "...kbwkbbwkbk...",
    "...kbkkbbkkbk...",
    "...kbbbbbbbbk...",
    "...kbbkkkkbbk...",
    "....kbbbbbbk....",
    "...kbk.kk.kbk...",
    "..kkk..kk..kkk..",
  ],
};

/** Two heads on one armored body. */
const TWIN_HYDRA: PixelArt = {
  palette: { k: "#0f172a", g: "#2dd4bf", d: "#0f766e", l: "#99f6e4", r: "#e0565b", y: "#fbbf24" },
  rows: [
    ".kkkk......kkkk.",
    "kglggk....kgglgk",
    "kgygggk..kgggygk",
    "kggggrk..krggggk",
    ".kkkggk..kggkkk.",
    "...kggk..kggk...",
    "...kggk..kggk...",
    "....kggkkggk....",
    "....kggggggk....",
    "...kggllllggk...",
    "..kggldllldggk..",
    "..kggllllllggk..",
    "..kdggdllddggk..",
    "..kdddggggdddk..",
    "...kddk..kddk...",
    "..kkkk....kkkk..",
  ],
};

/** Half one color, half the other: a diff with horns. */
const CONFLICT_IMP: PixelArt = {
  palette: { k: "#0f172a", p: "#c084fc", c: "#22d3ee", d: "#7e22ce", w: "#f1f5f9", y: "#fbbf24" },
  rows: [
    "..k..........k..",
    "..kk........kk..",
    "..kyk......kyk..",
    "..kppkkkkkkcck..",
    "...kpppppccck...",
    "..kppppppcccck..",
    "..kpwkppccwkck..",
    "..kpkkppcckkck..",
    "..kppppppcccck..",
    "...kpkwkwkwkk...",
    "....kpppccck....",
    ".kk.kppyycck.kk.",
    "kppkkpyyyyckkcck",
    "kpk.kppyycck.kck",
    "....kdk..kdk....",
    "...kkk....kkk...",
  ],
};

/** Three heads whose necks merge into one trunk. */
const MERGE_HYDRA: PixelArt = {
  palette: { k: "#0f172a", g: "#8b6bb1", c: "#22d3ee", p: "#c084fc", d: "#5d4482", y: "#fbbf24", r: "#e0565b" },
  rows: [
    "......kkkk......",
    ".....kggggk.....",
    ".kkk.kygygk.kkk.",
    "kccckkggggkkpppk",
    "kycckkrrrrkkppyk",
    "kccck.kggk.kpppk",
    ".krck.kggk.kprk.",
    "..kcck.kgkkppk..",
    "...kccckggpppk..",
    "....kccgggppk...",
    "...kggggggggdk..",
    "..kggyggggyggdk.",
    "..kgggggggggddk.",
    "..kdggddddggddk.",
    "...kddk..kddkk..",
    "..kkkk....kkkk..",
  ],
};

const HEADPHONES: PixelArt = {
  palette: { k: "#0f172a", b: "#64748b", c: "#38bdf8", w: "#e2e8f0" },
  rows: [
    "................",
    ".....kkkkkk.....",
    "...kkbbbbbbkk...",
    "..kbbkkkkkkbbk..",
    "..kbk......kbk..",
    ".kbk........kbk.",
    ".kbk........kbk.",
    "kkkk........kkkk",
    "kcwk........kwck",
    "kcck........kcck",
    "kcck........kcck",
    "kcck........kcck",
    "kkkk........kkkk",
    "................",
    "................",
    "................",
  ],
};

const MONITOR: PixelArt = {
  palette: { k: "#0f172a", b: "#64748b", s: "#1e293b", g: "#6ee7b7", c: "#22d3ee" },
  rows: [
    "................",
    "kkkkkkkkkkkkkkkk",
    "kbbbbbbbbbbbbbbk",
    "kbssssssssssssbk",
    "kbsgggssssssssbk",
    "kbssssssssssssbk",
    "kbsscccccsssssbk",
    "kbssssssssssssbk",
    "kbsgggggsssssbbk",
    "kbssssssssssssbk",
    "kbbbbbbbbbbbbbbk",
    "kkkkkkkkkkkkkkkk",
    "......kbbk......",
    ".....kbbbbk.....",
    "...kkkkkkkkkk...",
    "................",
  ],
};

const BACKUP_BRANCH: PixelArt = {
  palette: { k: "#0f172a", c: "#22d3ee", g: "#6ee7b7", w: "#f1f5f9" },
  rows: [
    "................",
    "....kkk.........",
    "...kgwgk........",
    "...kgggk...kkk..",
    "....kgk...kcwck.",
    "....kgk...kccck.",
    "....kgk....kck..",
    "....kgk...kck...",
    "....kgkkkkck....",
    "....kgccccck....",
    "....kgkkkkk.....",
    "....kgk.........",
    "...kgggk........",
    "...kgwgk........",
    "....kkk.........",
    "................",
  ],
};

export const PIXEL_ART: Record<string, PixelArt> = {
  ...CHAPTER_3_ART,
  ...CHAPTER_4_ART,
  "mob-branchling": BRANCHLING,
  "side-twin-hydra": TWIN_HYDRA,
  "side-conflict-imp": CONFLICT_IMP,
  "boss-merge-hydra": MERGE_HYDRA,
  "relic-headphones": HEADPHONES,
  "relic-monitor": MONITOR,
  "relic-branch": BACKUP_BRANCH,
  "mob-mimic": MIMIC,
  "elite-golem": GOLEM,
  "hero-idle": HERO,
  "mob-slime": SLIME,
  "boss-slime": BOSS,
  "relic-keyboard": KEYBOARD,
};
