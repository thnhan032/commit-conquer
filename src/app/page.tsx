"use client";

import { MotionConfig } from "framer-motion";
import { useEffect } from "react";
import { I18nextProvider } from "react-i18next";
import { CombatArena } from "@/components/combat/CombatArena";
import { ChapterMap } from "@/components/map/ChapterMap";
import { MainMenu } from "@/components/menu/MainMenu";
import i18n from "@/i18n";
import { useGameStore } from "@/store/gameStore";

export default function Home() {
  const battleId = useGameStore((s) => s.battle?.id);
  const screen = useGameStore((s) => s.screen);
  const locale = useGameStore((s) => s.locale);

  // Screen readers and hyphenation go by the page's language.
  useEffect(() => {
    document.documentElement.lang = locale;
  }, [locale]);

  // Load the save after hydration: the server-rendered page cannot know about it.
  useEffect(() => {
    void useGameStore.persist.rehydrate();
  }, []);

  return (
    <I18nextProvider i18n={i18n}>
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
    </I18nextProvider>
  );
}
