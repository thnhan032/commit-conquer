import { readFileSync, readdirSync } from "node:fs";
import { afterEach, describe, expect, it } from "vitest";
import { CHAPTERS } from "@/data/chapters";
import { fileStat } from "@/data/fileStats";
import { type ChapterNode, isEncounter } from "@/engine/combatEngine";
import { executeCommand } from "@/engine/commandParser";
import { createGitState } from "@/engine/gitSimulator";
import {
  chapterDoneBody,
  chapterTitle,
  enrageLabel,
  intentDescription,
  intentLabel,
  nodeBriefing,
  nodeSubtitle,
  nodeTitle,
  relicDescription,
  relicName,
  rewardLabel,
} from "./content";
import { glossary, splitTerms } from "./glossary";
import i18n, { DEFAULT_LOCALE, LOCALES, resources } from ".";

afterEach(async () => {
  await i18n.changeLanguage(DEFAULT_LOCALE);
});

/** Every string by its dotted path, with a plural's `_one`/`_other` folded into one key. */
function flatten(value: unknown, path = "", out = new Map<string, Set<string>>()) {
  if (typeof value === "string") {
    const key = path.replace(/_(one|other)$/, "");
    const found = out.get(key) ?? new Set<string>();
    for (const [, name] of value.matchAll(/\{\{(\w+)\}\}/g)) found.add(name);
    out.set(key, found);
  } else {
    for (const [name, child] of Object.entries(value as object)) {
      flatten(child, path ? `${path}.${name}` : name, out);
    }
  }
  return out;
}

/** A missing key comes back as the key itself, and a missing value leaves its braces. */
const expectText = (text: string) => {
  expect(text).not.toMatch(/^(chapters|nodes|intents|relics|reward|enrages)\./);
  expect(text).not.toContain("{{");
};

function textsOf(node: ChapterNode) {
  const texts = [nodeTitle(node), nodeSubtitle(node), nodeBriefing(node), rewardLabel(node)];
  if (node.reward.type === "relic") {
    texts.push(relicName(node.reward.relic), relicDescription(node.reward.relic));
  }
  if (isEncounter(node)) {
    const { turnPattern, enrage } = node.enemy;
    if (enrage?.id) texts.push(enrageLabel(enrage.id));
    for (const intent of [...turnPattern, ...(enrage?.turnPattern ?? [])]) {
      texts.push(intentLabel(intent), intentDescription(intent));
    }
  }
  return texts;
}

describe("translations", () => {
  it("has the same keys and placeholders in every language", () => {
    const vi = flatten(resources.vi.translation);
    const en = flatten(resources.en.translation);
    expect([...en.keys()].sort()).toEqual([...vi.keys()].sort());
    for (const [key, names] of vi) expect([...en.get(key)!].sort(), key).toEqual([...names].sort());
  });

  it.each(LOCALES)("has text for every chapter, stage, enemy move and relic in %s", async (locale) => {
    await i18n.changeLanguage(locale);
    for (const chapter of CHAPTERS) {
      expectText(chapterTitle(chapter.id));
      expectText(chapterDoneBody(chapter.id));
      chapter.nodes.flatMap(textsOf).forEach(expectText);
    }
  });

  it("switches the terminal to English, with plurals", async () => {
    await i18n.changeLanguage("en");
    const git = createGitState([{ name: "a.ts", status: "weapon" }]);
    const added = executeCommand(git, "git add a.ts");
    if (!added.ok) throw new Error(added.lines[0].text);
    const committed = executeCommand(added.git, 'git commit -m "x"');
    expect(committed.lines[0].text).toContain("x (1 file)");
    expect(executeCommand(git, "ls").lines[0].text).toBe('"ls" is not a Git command.');
    expect(fileStat("shield")).toBe("12 Block");
  });

  it.each(LOCALES)("explains every glossary spelling in %s", async (locale) => {
    await i18n.changeLanguage(locale);
    for (const [, { term, words }] of glossary()) {
      for (const word of words.split("|")) {
        expect(splitTerms(`(${word})`)[1].term?.name, word).toBe(term);
      }
    }
  });

  it("underlines a term once, and leaves commands, paths and file names alone", async () => {
    await i18n.changeLanguage("en");
    const marked = (sentence: string) => splitTerms(sentence).flatMap((s) => (s.term ? [s.text] : []));
    expect(marked("Push to origin/main, then fix main. Keep main.")).toEqual(["origin/main", "main"]);
    expect(marked("git commit bug.ts on teammate/fix, in a Force-Push fight")).toEqual(["Force-Push"]);
    expect(marked("One bug.")).toEqual(["bug"]);
    const sentence = "A repo with a bug in Production.";
    expect(splitTerms(sentence).map((s) => s.text).join("")).toBe(sentence);
  });

  it("asks only for keys that exist", () => {
    const has = (key: string) => i18n.getResource(DEFAULT_LOCALE, "translation", key) !== undefined;
    const source = new URL("..", import.meta.url);
    const files = readdirSync(source, { recursive: true, encoding: "utf-8" }).filter(
      (name) => /\.tsx?$/.test(name) && !/\.(test|d)\.ts/.test(name),
    );
    for (const name of files) {
      const code = readFileSync(new URL(name.replaceAll("\\", "/"), source), "utf-8");
      for (const [, key] of code.matchAll(/\bt\(\s*"([\w.-]+)"/g)) {
        expect(has(key) || has(`${key}_other`), `${name}: ${key}`).toBe(true);
      }
    }
  });
});
