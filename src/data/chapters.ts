/** The chapters in play order. A chapter opens once the boss of the playable one before it falls. */
import { type ChapterNode, isEncounter } from "@/engine/combatEngine";
import type { GitState } from "@/engine/gitSimulator";
import { CHAPTER_1 } from "./chapter1";
import { CHAPTER_2 } from "./chapter2";
import { CHAPTER_3 } from "./chapter3";
import { CHAPTER_4 } from "./chapter4";

export interface Chapter {
  id: number;
  title: string;
  /** In map order: the last node is the boss. Empty = announced, not playable yet. */
  nodes: ChapterNode[];
  /** Shown when the boss falls. */
  doneBody: string;
  /** Remote commands this chapter adds on top of the basic ones. */
  unlocked?: GitState["unlocked"];
}

export const CHAPTERS: Chapter[] = [
  {
    id: 1,
    title: "Vùng Đất Commit",
    nodes: CHAPTER_1,
    doneBody:
      "Bạn đã nắm vững vòng lặp add → commit → push, biết dọn repo bằng restore và gỡ file khỏi Staging bằng restore --staged.",
  },
  {
    id: 2,
    title: "Rừng Nhánh Song Song",
    nodes: CHAPTER_2,
    doneBody:
      "Bạn đã biết tạo nhánh bằng switch -c, gộp nhánh bằng merge và xử lý conflict. Chương 3 đã được mở khóa.",
  },
  {
    id: 3,
    title: "Dòng Thời Gian Đảo Ngược",
    nodes: CHAPTER_3,
    doneBody:
      "Bạn đã làm chủ dòng thời gian: cất việc dang dở bằng stash, gỡ commit local bằng reset --soft và đảo ngược commit đã push bằng revert.",
  },
  {
    id: 4,
    title: "Pháo Đài Production",
    nodes: CHAPTER_4,
    doneBody: "Bạn đã biết đồng bộ bằng pull, mượn commit bằng cherry-pick và xếp lại lịch sử bằng rebase.",
    unlocked: ["pull", "cherry-pick", "rebase"],
  },
];

export const ALL_NODES = CHAPTERS.flatMap((c) => c.nodes);

export const chapterById = (id: number) => CHAPTERS.find((c) => c.id === id) ?? CHAPTERS[0];

export const chapterOf = (nodeId: string) =>
  CHAPTERS.find((c) => c.nodes.some((n) => n.id === nodeId)) ?? CHAPTERS[0];

export const isChapterDone = (chapter: Chapter, completed: string[]) =>
  chapter.nodes.length > 0 && completed.includes(chapter.nodes[chapter.nodes.length - 1].id);

/** The chapter whose boss opens this one. A chapter still being built is skipped. */
export const previousPlayable = (chapter: Chapter) =>
  CHAPTERS.filter((c) => c.id < chapter.id && c.nodes.length).at(-1);

export const nextPlayable = (chapter: Chapter) =>
  CHAPTERS.find((c) => c.id > chapter.id && c.nodes.length);

export function isChapterOpen(chapter: Chapter, completed: string[]) {
  const previous = previousPlayable(chapter);
  return !previous || isChapterDone(previous, completed);
}

/** The last enemy of a chapter. */
export const bossOf = (chapter: Chapter) => chapter.nodes.filter(isEncounter).at(-1)!.enemy;

/** Beating this stage finishes the whole game. */
export const isGameFinale = (nodeId: string) => ALL_NODES.at(-1)!.id === nodeId;
