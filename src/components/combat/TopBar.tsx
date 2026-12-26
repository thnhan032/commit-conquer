import { ArrowLeft, Lightbulb, RotateCcw, X } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { ModeBadge } from "@/components/ui/ModeBadge";
import { RelicBadge } from "@/components/ui/RelicBadge";
import { strings } from "@/data/strings";
import { getHint } from "@/engine/hints";
import { type Battle, useGameStore } from "@/store/gameStore";

const t = strings.combat;

export function TopBar({ battle }: { battle: Battle }) {
  const { exitToMap, rewind, setHintLevel } = useGameStore();
  const { encounter, combat, hintLevel, phase } = battle;
  return (
    <header className="relative z-30 flex items-center gap-4 border-b border-slate-800 bg-zinc-900 px-4">
      <Button onClick={exitToMap}>
        <ArrowLeft className="size-4" aria-hidden />
        {t.back}
      </Button>
      <h1 className="font-pixel text-2xl text-slate-100">
        {encounter.step}. {encounter.title}
      </h1>
      <span className="text-sm tabular-nums text-amber-300">{t.turn(combat.turn)}</span>

      <div className="ml-auto flex items-center gap-2">
        {combat.player.relics.map((r) => (
          <RelicBadge key={r.id} relic={r} />
        ))}
        <Button
         
          disabled={phase !== "player"}
          aria-expanded={hintLevel > 0}
          onClick={() => setHintLevel(hintLevel === 0 ? 1 : hintLevel === 1 ? 2 : 0)}
        >
          <Lightbulb className="size-4 text-amber-300" aria-hidden />
          {t.hint}
        </Button>
        <Button onClick={rewind} title={t.rewindTitle}>
          <RotateCcw className="size-4" aria-hidden />
          {t.rewind}
        </Button>
        <ModeBadge />
      </div>
      {hintLevel > 0 && phase === "player" && <HintPopover battle={battle} />}
    </header>
  );
}

function HintPopover({ battle }: { battle: Battle }) {
  const { setHintLevel, prefill, runCommand, controlMode } = useGameStore();
  const typing = controlMode === "terminal";
  const hint = getHint(battle.git, battle.combat, { cli: typing });
  const showCommand = battle.hintLevel === 2;
  return (
    <div
      role="status"
      className="absolute left-1/2 top-full mt-2 w-[420px] -translate-x-1/2 border border-amber-400/60 bg-slate-900 p-3 text-sm shadow-lg shadow-slate-950"
    >
      <div className="flex items-start justify-between gap-2">
        <p className="text-xs font-bold text-amber-300">
          {showCommand ? t.hintCommand : t.hintConcept}
        </p>
        <button type="button" aria-label={strings.common.close} onClick={() => setHintLevel(0)}>
          <X className="size-4 text-slate-400 hover:text-slate-100" />
        </button>
      </div>
      <p className="mt-1 leading-5 text-slate-200">{hint.concept}</p>
      <div className="mt-2 flex items-center justify-between gap-3">
        {showCommand ? (
          <>
            <code className="min-w-0 flex-1 truncate bg-slate-950 px-2 py-1 text-emerald-300">
              {hint.command}
            </code>
            <Button className="text-xs!" onClick={() => (typing ? prefill(hint.command) : void runCommand(hint.command))}>
              {typing ? t.hintFill : t.hintRun}
            </Button>
          </>
        ) : (
          <Button className="text-xs!" onClick={() => setHintLevel(2)}>
            {t.hintMore}
          </Button>
        )}
      </div>
    </div>
  );
}
