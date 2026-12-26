import { MotionConfig } from "framer-motion";
import { useEffect } from "react";
import { preloadSprites } from "@/components/ui/Sprite";
import { workingDirCap } from "@/engine/combatEngine";
import { canTimeTravel } from "@/engine/commandParser";
import { commandRules, useGameStore } from "@/store/gameStore";
import { BattleStage } from "./BattleStage";
import { CommandCenter } from "./CommandCenter";
import { CommitGraph } from "./CommitGraph";
import { ConflictCard } from "./ConflictCard";
import { FileZones } from "./FileZones";
import { ResultModal } from "./ResultModal";
import { TopBar } from "./TopBar";

export function CombatArena() {
  const battle = useGameStore((s) => s.battle);
  useEffect(() => preloadSprites(["hero-attack", "hero-hit"]), []);
  if (!battle) return null;
  const finished = battle.phase === "won" || battle.phase === "lost";
  return (
    // Players who ask for reduced motion keep the colors and numbers, without the movement.
    <MotionConfig reducedMotion="user">
      <div className="grid h-full grid-cols-1 grid-rows-[48px_30fr_37fr_minmax(200px,28fr)]">
        <TopBar battle={battle} />
        <BattleStage battle={battle} />
        <div className="relative grid min-h-0 grid-cols-[40fr_60fr] border-y border-slate-800 bg-zinc-900">
          <FileZones
            git={battle.git}
            statusTick={battle.statusTick}
            atk={battle.combat.player.atk}
            capacity={workingDirCap(battle.combat.player)}
            timeTravel={canTimeTravel(commandRules(battle))}
          />
          <CommitGraph battle={battle} />
          <ConflictCard battle={battle} />
        </div>
        <CommandCenter battle={battle} />
        {finished && <ResultModal battle={battle} />}
      </div>
    </MotionConfig>
  );
}
