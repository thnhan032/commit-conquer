import { t } from ".";

/*
 * Words a newcomer may not know. Each language file lists a term, its meaning, and in `words` the
 * spellings to explain where they appear in a sentence, separated by `|`.
 */
export const glossary = () => Object.entries(t("glossary", { returnObjects: true }));

export interface Segment {
  text: string;
  /** Set when this piece of the sentence is a term to explain. */
  term?: { name: string; meaning: string };
}

const escape = (word: string) => word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** Cuts a sentence around the first mention of each term. Git subcommands are left alone. */
export function splitTerms(sentence: string): Segment[] {
  const found = new Map(
    glossary().flatMap(([id, { term, words, meaning }]) =>
      words.split("|").map((word) => [word, { id, name: term, meaning }] as const),
    ),
  );
  // Longest first, so "origin/main" wins over "main".
  const words = [...found.keys()].sort((a, b) => b.length - a.length).map(escape);
  // A whole word only: not part of a file name, a path or a longer word, and not right after "git ".
  const pattern = new RegExp(
    `(?<![\\p{L}\\p{N}_/.-]|git )(?:${words.join("|")})(?![\\p{L}\\p{N}_/-]|\\.\\p{L})`,
    "gu",
  );

  const segments: Segment[] = [];
  const explained = new Set<string>();
  let end = 0;
  for (const match of sentence.matchAll(pattern)) {
    const { id, name, meaning } = found.get(match[0])!;
    if (explained.has(id)) continue;
    explained.add(id);
    if (match.index > end) segments.push({ text: sentence.slice(end, match.index) });
    segments.push({ text: match[0], term: { name, meaning } });
    end = match.index + match[0].length;
  }
  if (end < sentence.length) segments.push({ text: sentence.slice(end) });
  return segments;
}
