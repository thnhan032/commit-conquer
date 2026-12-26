import { Gift } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Modal } from "@/components/ui/Modal";
import { strings } from "@/data/strings";
import { type Battle, type BattleStats, currentSave, isFinalStage, totalStats, useGameStore } from "@/store/gameStore";

const t = strings.result;

export function ResultModal({ battle }: { battle: Battle }) {
  const { exitToMap, rewind, newGame } = useGameStore();
  const { statsByStage } = useGameStore(currentSave);
  const { encounter, phase, stats } = battle;

  if (phase === "lost") {
    return (
      <Modal title={t.loseTitle} titleClass="text-red-400">
        <p className="mt-3 text-sm leading-6 text-slate-300">{t.loseBody}</p>
        <div className="mt-6 flex justify-end gap-3">
          <Button onClick={exitToMap}>{t.toMap}</Button>
          <Button variant="primary" onClick={rewind}>
            {t.retry}
          </Button>
        </div>
      </Modal>
    );
  }

  const chapterDone = isFinalStage(encounter);
  return (
    <Modal title={chapterDone ? t.chapterTitle : t.winTitle} titleClass="text-emerald-300">
      {chapterDone && <p className="mt-2 text-sm leading-6 text-slate-300">{t.chapterBody}</p>}
      <p className="mt-4 flex items-center gap-2 border border-amber-400/50 bg-slate-950 px-3 py-2 text-amber-300">
        <Gift className="size-5" aria-hidden />
        {encounter.reward.type === "relic"
          ? `${encounter.reward.label} (${encounter.reward.relic.description})`
          : encounter.reward.label}
      </p>
      <Stats stats={chapterDone ? totalStats(statsByStage) : stats} />
      <div className="mt-6 flex justify-end gap-3">
        {chapterDone && <Button onClick={newGame}>{t.replay}</Button>}
        <Button variant="primary" onClick={exitToMap}>
          {t.toMap}
        </Button>
      </div>
    </Modal>
  );
}

function Stats({ stats }: { stats: BattleStats }) {
  return (
    <dl className="mt-4 grid grid-cols-2 gap-x-10 gap-y-2 text-sm">
      {(Object.keys(t.stats) as (keyof BattleStats)[]).map((key) => (
        <div key={key} className="flex justify-between border-b border-slate-800 pb-1.5">
          <dt className="text-slate-400">{t.stats[key]}</dt>
          <dd className="tabular-nums text-slate-100">{stats[key]}</dd>
        </div>
      ))}
    </dl>
  );
}
