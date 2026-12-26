/** The chapters in play order. A chapter opens once the boss of the one before it falls. */
import type { ChapterNode } from "@/engine/combatEngine";
import { CHAPTER_1 } from "./chapter1";
import { CHAPTER_2 } from "./chapter2";
import { CHAPTER_3 } from "./chapter3";

export interface Chapter {
  id: number;
  title: string;
  /** In map order: the last node is the boss. Empty = announced, not playable yet. */
  nodes: ChapterNode[];
  /** Shown when the boss falls. */
  doneBody: string;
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
];

export const ALL_NODES = CHAPTERS.flatMap((c) => c.nodes);

export const chapterById = (id: number) => CHAPTERS.find((c) => c.id === id) ?? CHAPTERS[0];

export const chapterOf = (nodeId: string) =>
  CHAPTERS.find((c) => c.nodes.some((n) => n.id === nodeId)) ?? CHAPTERS[0];

export const isChapterDone = (chapter: Chapter, completed: string[]) =>
  chapter.nodes.length > 0 && completed.includes(chapter.nodes[chapter.nodes.length - 1].id);

export function isChapterOpen(chapter: Chapter, completed: string[]) {
  const previous = CHAPTERS.find((c) => c.id === chapter.id - 1);
  return !previous || isChapterDone(previous, completed);
}
