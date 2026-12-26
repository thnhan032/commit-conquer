/** Built-in pixel art, shown until real PNGs exist in public/sprites. */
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

export const PIXEL_ART: Record<string, PixelArt> = {
  "hero-idle": HERO,
  "mob-slime": SLIME,
  "boss-slime": BOSS,
  "relic-keyboard": KEYBOARD,
};
