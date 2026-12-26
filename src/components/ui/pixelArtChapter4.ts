/** Built-in pixel art for the Chapter 4 enemies and relics. */
import type { PixelArt } from "./pixelArt";

/** An old background process: a floating terminal with a stopped clock. */
const DAEMON: PixelArt = {
  palette: { k: "#0f172a", g: "#64748b", l: "#94a3b8", s: "#052e16", e: "#4ade80", r: "#f87171" },
  rows: [
    "................",
    "...r........r...",
    "...kk......kk...",
    "..kkkkkkkkkkkk..",
    "..klllllllllgk..",
    "..klsssssssslk..",
    "..klsessssesgk..",
    "..klsseesseslk..",
    "..klsssssssslk..",
    "..klssseeesslk..",
    "..klsssssssslk..",
    "..kggggggggggk..",
    "..kkkkkkkkkkkk..",
    ".....kgggk......",
    "...kkkkkkkkk....",
    "................",
  ],
};

/** A slab of code nobody dares to split. */
const MONOLITH: PixelArt = {
  palette: { k: "#0f172a", d: "#3f4657", g: "#5b6478", l: "#7d879c", y: "#fbbf24", m: "#4d7c0f" },
  rows: [
    ".....kkkkkk.....",
    "....kllllggk....",
    "....klggggdk....",
    "....klygygdk....",
    "....klggggdk....",
    "...kllgkkggdk...",
    "...klggggkgdk...",
    "...klgkgggddk...",
    "..kllggkgggddk..",
    "..klmgggkggddk..",
    "..klmmggggmddk..",
    ".kllggggggmmddk.",
    ".klggggkggggddk.",
    ".klmgggkggggddk.",
    ".kmmmddddddmddk.",
    ".kkkkkkkkkkkkkk.",
  ],
};

/** A serpent of tangled noodles. */
const WYRM: PixelArt = {
  palette: { k: "#0f172a", y: "#e8b84b", o: "#b7791f", r: "#dc2626", e: "#f8fafc" },
  rows: [
    "................",
    "...kkkk.........",
    "..kyyyyk........",
    ".kyekyyyk.......",
    ".kyyyyyyk.kkk...",
    "krrkooyykkyyyk..",
    ".kkkkoyykyookyk.",
    "....koyykok.koyk",
    "...koyykyok..koy",
    "..koyykkoyyk.koy",
    ".koyyk..koyykkoy",
    ".koyk....koyyyoy",
    ".koyyk.kkkooooyk",
    "..koyyyyyyyyyyk.",
    "...kooooooooook.",
    "....kkkkkkkkkk..",
  ],
};

/** The Friday Deploy Dragon. */
const DRAGON: PixelArt = {
  palette: { k: "#0f172a", r: "#b91c1c", R: "#7f1d1d", o: "#f97316", y: "#fde047", w: "#f8fafc" },
  rows: [
    "..k..k......kk..",
    "..kw.kw....kRRk.",
    "..kwkkwk..kRRRRk",
    ".krrrrrrkkRRkRRk",
    "krryrrrrrkRk.kRk",
    "krrrrrrrrkk...kk",
    "kkkrkrkrrrk.....",
    "oykrrrrrrrrk....",
    "yo.kkkkrrrrrk...",
    "......krryyrrk..",
    ".....krryyyyrrk.",
    "....krrkyyyrkrk.",
    "....kkk.kyyrkrrk",
    "........krrkkrrk",
    "......kkrrk.kk..",
    "......kkkkk.....",
  ],
};

const CICD: PixelArt = {
  palette: { k: "#0f172a", b: "#38bdf8", g: "#34d399", y: "#fbbf24" },
  rows: [
    "................",
    "................",
    "................",
    "................",
    ".kkkk..kkkk.....",
    ".kbbk..kyyk.....",
    ".kbbkkkkyykkkkk.",
    ".kbbbbbyyyykggk.",
    ".kbbkkkkyykkggk.",
    ".kbbk..kyyk.kgk.",
    ".kkkk..kkkk.kkk.",
    "................",
    "................",
    "................",
    "................",
    "................",
  ],
};

/** Two approving check marks. */
const LGTM: PixelArt = {
  palette: { k: "#0f172a", g: "#34d399", w: "#e2e8f0" },
  rows: [
    "................",
    ".kkkkkkkkkkkkk..",
    ".kwwwwwwwwwwwk..",
    ".kwwwwwwwwwgwk..",
    ".kwwwwwwwwggwk..",
    ".kwgwwwgwggwwk..",
    ".kwggwggggwwwk..",
    ".kwwgggwggwwwk..",
    ".kwwwgwwwwwwwk..",
    ".kwwwwwwwwwwwk..",
    ".kkkkkkkkkkkkk..",
    "......kwk.......",
    "......kk........",
    "................",
    "................",
    "................",
  ],
};

/** The production admin crown. */
const ADMIN: PixelArt = {
  palette: { k: "#0f172a", y: "#fbbf24", o: "#b45309", r: "#ef4444" },
  rows: [
    "................",
    "................",
    "................",
    ".k.....k.....k..",
    "kyk...kyk...kyk.",
    "kyyk..kyk..kyyk.",
    "kyyyk.yyy.kyyyk.",
    "kyyyykyyykyyyyk.",
    "kyyyyyyryyyyyyk.",
    "kyyryyrrryyryyk.",
    "kyyyyyyryyyyyyk.",
    "koooooooooooook.",
    "kkkkkkkkkkkkkkk.",
    "................",
    "................",
    "................",
  ],
};

export const CHAPTER_4_ART: Record<string, PixelArt> = {
  "mob-daemon": DAEMON,
  "mob-monolith": MONOLITH,
  "mob-wyrm": WYRM,
  "boss-dragon": DRAGON,
  "relic-cicd": CICD,
  "relic-lgtm": LGTM,
  "relic-admin": ADMIN,
};
