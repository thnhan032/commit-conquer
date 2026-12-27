import { chapterTitle } from "@/i18n/content";
import { Check, Lock } from "lucide-react";
import { Modal } from "@/components/ui/Modal";
import { CHAPTERS, type Chapter, isChapterDone, isChapterOpen, previousPlayable } from "@/data/chapters";
import { useTranslation } from "react-i18next";
import { currentSave, useGameStore } from "@/store/gameStore";

/** The chapter selector behind the map header's button. */
export function ChapterModal({ onClose }: { onClose: () => void }) {
  const { t } = useTranslation();
  const save = useGameStore(currentSave);
  const selectChapter = useGameStore((s) => s.selectChapter);

  const statusOf = (chapter: Chapter) => {
    if (!isChapterOpen(chapter, save.completed)) {
      return t("map.chapterLocked", { n: previousPlayable(chapter)!.id });
    }
    if (!chapter.nodes.length) return t("map.chapterSoon");
    if (chapter.id === save.chapter) return t("map.chapterCurrent");
    return isChapterDone(chapter, save.completed) ? t("map.chapterDone") : t("map.chapterOpen");
  };

  return (
    <Modal title={t("map.selectChapter")} titleClass="text-emerald-300" onClose={onClose}>
      <p className="mt-2 text-sm leading-6 text-slate-300">{t("map.chapterReset")}</p>
      <ul className="mt-4 space-y-2">
        {CHAPTERS.map((chapter) => {
          const playable = chapter.nodes.length > 0 && isChapterOpen(chapter, save.completed);
          const done = chapter.nodes.filter((n) => save.completed.includes(n.id)).length;
          return (
            <li key={chapter.id}>
              <button
                type="button"
                disabled={!playable}
                aria-current={chapter.id === save.chapter || undefined}
                onClick={() => {
                  selectChapter(chapter.id);
                  onClose();
                }}
                className={`flex w-full items-center gap-4 border-2 bg-slate-800 p-3 text-left transition-colors enabled:hover:bg-slate-700 disabled:opacity-50 ${
                  chapter.id === save.chapter ? "border-sky-400" : "border-slate-700"
                }`}
              >
                <span className="min-w-0 flex-1">
                  <span className="block font-pixel text-2xl leading-6 text-slate-100">
                    {t("map.chapter", { n: chapter.id, title: chapterTitle(chapter.id) })}
                  </span>
                  <span className="mt-1 block text-xs text-slate-400">{statusOf(chapter)}</span>
                </span>
                {playable && (
                  <span className="text-xs tabular-nums text-amber-300">
                    {t("map.chapterProgress", { done, total: chapter.nodes.length })}
                  </span>
                )}
                {!playable && <Lock className="size-4 text-slate-400" aria-hidden />}
                {isChapterDone(chapter, save.completed) && (
                  <Check className="size-4 text-emerald-400" aria-hidden />
                )}
              </button>
            </li>
          );
        })}
      </ul>
    </Modal>
  );
}
