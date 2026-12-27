import { chapterDoneBody, relicDescription, rewardLabel } from "@/i18n/content";
import { Gift } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Modal } from "@/components/ui/Modal";
import { chapterById, isGameFinale, nextPlayable } from "@/data/chapters";
import { useTranslation } from "react-i18next";
import {
  type Battle,
  type BattleStats,
  currentSave,
  isFinalStage,
  totalStats,
  useGameStore,
} from "@/store/gameStore";
import { CertificateModal } from "./CertificateModal";

export function ResultModal({ battle }: { battle: Battle }) {
  const { t } = useTranslation();
  const { exitToMap, rewind, selectChapter } = useGameStore();
  const { statsByStage } = useGameStore(currentSave);
  const { encounter, phase, stats } = battle;

  if (phase === "lost") {
    return (
      <Modal title={t("result.loseTitle")} titleClass="text-red-400">
        <p className="mt-3 text-sm leading-6 text-slate-300">{t("result.loseBody")}</p>
        <div className="mt-6 flex justify-end gap-3">
          <Button onClick={exitToMap}>{t("result.toMap")}</Button>
          <Button variant="primary" onClick={rewind}>
            {t("result.retry")}
          </Button>
        </div>
      </Modal>
    );
  }

  if (isGameFinale(encounter.id)) return <CertificateModal />;

  const chapterDone = isFinalStage(encounter);
  const chapter = chapterById(battle.chapter);
  const next = nextPlayable(chapter);
  const inChapter = Object.fromEntries(
    Object.entries(statsByStage).filter(([id]) => chapter.nodes.some((n) => n.id === id)),
  );
  return (
    <Modal
      title={chapterDone ? t("result.chapterTitle", { n: chapter.id }) : t("result.winTitle")}
      titleClass="text-emerald-300"
    >
      {chapterDone && <p className="mt-2 text-sm leading-6 text-slate-300">{chapterDoneBody(chapter.id)}</p>}
      <p className="mt-4 flex items-center gap-2 border border-amber-400/50 bg-slate-950 px-3 py-2 text-amber-300">
        <Gift className="size-5" aria-hidden />
        {encounter.reward.type === "relic"
          ? `${rewardLabel(encounter)} (${relicDescription(encounter.reward.relic)})`
          : rewardLabel(encounter)}
      </p>
      <Stats stats={chapterDone ? totalStats(inChapter) : stats} />
      <div className="mt-6 flex justify-end gap-3">
        <Button variant={chapterDone && next ? "secondary" : "primary"} onClick={exitToMap}>
          {t("result.toMap")}
        </Button>
        {chapterDone && next && (
          <Button
            variant="primary"
            onClick={() => {
              selectChapter(next.id);
              exitToMap();
            }}
          >
            {t("result.nextChapter", { n: next.id })}
          </Button>
        )}
      </div>
    </Modal>
  );
}

function Stats({ stats }: { stats: BattleStats }) {
  const { t } = useTranslation();
  return (
    <dl className="mt-4 grid grid-cols-2 gap-x-10 gap-y-2 text-sm">
      {(Object.keys(stats) as (keyof BattleStats)[]).map((key) => (
        <div key={key} className="flex justify-between border-b border-slate-800 pb-1.5">
          <dt className="text-slate-400">{t(`result.stats.${key}`)}</dt>
          <dd className="tabular-nums text-slate-100">{stats[key]}</dd>
        </div>
      ))}
    </dl>
  );
}
