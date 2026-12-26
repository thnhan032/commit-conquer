"use client";

import { MotionConfig } from "framer-motion";
import { useEffect } from "react";
import { CombatArena } from "@/components/combat/CombatArena";
import { ChapterMap } from "@/components/map/ChapterMap";
import { MainMenu } from "@/components/menu/MainMenu";
import { useGameStore } from "@/store/gameStore";

export default function Home() {
  const battleId = useGameStore((s) => s.battle?.id);
  const screen = useGameStore((s) => s.screen);

  // Load the save after hydration: the server-rendered page cannot know about it.
  useEffect(() => {
    void useGameStore.persist.rehydrate();
  }, []);

  return (
    <MotionConfig reducedMotion="user">
      <main className="h-screen w-screen overflow-hidden">
        {battleId !== undefined ? (
          <CombatArena key={battleId} />
        ) : screen === "map" ? (
          <ChapterMap />
        ) : (
          <MainMenu />
        )}
      </main>
    </MotionConfig>
  );
}
