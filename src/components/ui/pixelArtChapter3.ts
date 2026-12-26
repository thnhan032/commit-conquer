import type { PixelArt } from "./pixelArt";

/** A spark of loose time. */
const WISP: PixelArt = {
  palette: { k: "#0f172a", c: "#22d3ee", l: "#a5f3fc", w: "#f8fafc", d: "#0e7490" },
  rows: [
    "................",
    ".......kk.......",
    "......kllk......",
    ".....kllllk.....",
    "....kclwwlck....",
    "...kccwwwwcck...",
    "...kcwkwwkwck...",
    "..kccwkwwkwcck..",
    "..kcccwwwwccck..",
    "..kccccccccccck.",
    "...kcccccccccdk.",
    "....kdccccccdk..",
    ".....kkdccdkk...",
    ".......kddk.....",
    "........kk......",
    "................",
  ],
};

/** A ghost torn between two frames. */
const PHANTOM: PixelArt = {
  palette: { k: "#0f172a", p: "#a78bfa", l: "#ddd6fe", d: "#6d28d9", r: "#f43f5e", c: "#22d3ee" },
  rows: [
    "................",
    ".....kkkkkk.....",
    "....kllppppk....",
    "...klpppppppk...",
    "..klpppppppppk..",
    "..kpkrrppkrrpk..",
    "..kpkrrppkrrpk..",
    "cckpppppppppppk.",
    "..kpppkkkkpppk..",
    "..kpppppppppdk..",
    "..kppppppppddkrr",
    "cckppppppppddk..",
    "..kdpppppppddk..",
    "..kdkdppdkdddk..",
    "..kk.kkkk.kkkk..",
    "................",
  ],
};

/** A golem rebuilt from an older, worse version of itself. */
const REGRESSION: PixelArt = {
  palette: { k: "#0f172a", s: "#7c6f64", l: "#bdae93", d: "#504945", r: "#ef4444", m: "#c026d3" },
  rows: [
    "......kkkk......",
    ".....klllsk.....",
    ".....krsrsk.....",
    "..kkkkssssdkk...",
    ".klskkkkkkkssk..",
    "klsssllmsssssdk.",
    "klsslllmmsssddk.",
    "kskksssmssskddk.",
    "kskksssssssskdk.",
    "kddkssmmssskddk.",
    "kkkkdssssssdkkk.",
    "...ksskkkssdk...",
    "...kssk..ksdk...",
    "..klsdk..klsdk..",
    "..kddddk.kddddk.",
    "..kkkkkk.kkkkkk.",
  ],
};

/** Guards the loop: a hooded keeper holding an hourglass. */
const WARDEN: PixelArt = {
  palette: { k: "#0f172a", b: "#1e3a8a", l: "#3b82f6", y: "#fbbf24", w: "#f1f5f9", e: "#67e8f9" },
  rows: [
    ".....kkkkkk.....",
    "....kbbbbbbk....",
    "...kblllllbbk...",
    "...kbkkkkkkbk...",
    "...kbkekkekbk...",
    "...kbkkkkkkbk...",
    "....kbyyyybk....",
    "..kkbbbyybbbkk..",
    ".klbbbbbbbbbbbk.",
    "klbkbbyyyybbkbbk",
    "klbkbbkwwkbbkbbk",
    "kyykbbbkkbbbkyyk",
    ".kk.kbkwwkbk.kk.",
    "....kbyyyybk....",
    "...klbbbbbbbk...",
    "...kkkkkkkkkk...",
  ],
};

/** A bug with a clock face for a shell. */
const CHRONOS: PixelArt = {
  palette: { k: "#0f172a", g: "#d97706", y: "#fcd34d", w: "#fef9c3", r: "#dc2626", d: "#78350f" },
  rows: [
    "..k..........k..",
    "...k........k...",
    "....kk....kk....",
    "....krkkkkrk....",
    "...kkggggggkk...",
    "k.kggyyyyyyggk.k",
    ".kggywwkwwwyggk.",
    "..kgywwkwwwygk..",
    "kkkgywwkkkwygkkk",
    "..kgywwwwwwygk..",
    ".kggywwwwwwyggk.",
    "k.kggyyyyyyggk.k",
    "..kdggggggggdk..",
    ".k.kddggggddk.k.",
    "k....kkkkkk....k",
    "................",
  ],
};

const HOURGLASS: PixelArt = {
  palette: { k: "#0f172a", w: "#8b5a2b", g: "#bae6fd", s: "#fbbf24" },
  rows: [
    "................",
    "..kkkkkkkkkkkk..",
    "..kwwwwwwwwwwk..",
    "...kkkkkkkkkk...",
    "...kggggggggk...",
    "...kgssssssgk...",
    "....kgssssgk....",
    ".....kgssgk.....",
    "......kssk......",
    ".....kgssgk.....",
    "....kggssggk....",
    "...kggssssggk...",
    "...kssssssssk...",
    "..kkkkkkkkkkkk..",
    "..kwwwwwwwwwwk..",
    "..kkkkkkkkkkkk..",
  ],
};

const BACKUP: PixelArt = {
  palette: { k: "#0f172a", b: "#2563eb", l: "#93c5fd", w: "#f1f5f9", g: "#94a3b8" },
  rows: [
    "................",
    ".kkkkkkkkkkkkk..",
    ".kbbwwwwwwgbbbk.",
    ".kbbwwwwkkgbblk.",
    ".kbbwwwwkkgbbbk.",
    ".kbbwwwwkkgbbbk.",
    ".kbbwwwwwwgbbbk.",
    ".kbbbbbbbbbbbbk.",
    ".kbbbbbbbbbbbbk.",
    ".kbwwwwwwwwwwbk.",
    ".kbwggggggggwbk.",
    ".kbwwwwwwwwwwbk.",
    ".kbwggggggggwbk.",
    ".kbwwwwwwwwwwbk.",
    ".kkkkkkkkkkkkkk.",
    "................",
  ],
};

const CTRL_Z: PixelArt = {
  palette: { k: "#0f172a", w: "#e2e8f0", g: "#94a3b8", y: "#f59e0b" },
  rows: [
    "................",
    "..kkkkkkkkkkkk..",
    ".kwwwwwwwwwwwwk.",
    ".kwwwwwwwwwwwwk.",
    ".kwwyyyyyyyywwk.",
    ".kwwyyyyyyyywwk.",
    ".kwwwwwwwyywwwk.",
    ".kwwwwwwyywwwwk.",
    ".kwwwwwyywwwwwk.",
    ".kwwwwyywwwwwwk.",
    ".kwwyyyyyyyywwk.",
    ".kwwyyyyyyyywwk.",
    ".kwwwwwwwwwwwwk.",
    ".kggggggggggggk.",
    "..kkkkkkkkkkkk..",
    "................",
  ],
};

export const CHAPTER_3_ART: Record<string, PixelArt> = {
  "mob-wisp": WISP,
  "side-phantom": PHANTOM,
  "side-regression": REGRESSION,
  "elite-warden": WARDEN,
  "boss-chronos": CHRONOS,
  "relic-hourglass": HOURGLASS,
  "relic-backup": BACKUP,
  "relic-ctrlz": CTRL_Z,
};
