# Commit & Conquer

A turn-based RPG that teaches Git. Chapter 1: three encounters, 100% client-side.

```
npm install
npm run dev     # http://localhost:3000
npm test        # engine rules and chapter balance
npm run build
```

- `src/engine`: Git simulator, command parser, combat rules, hints. Pure functions, no React.
- `src/data/chapter1.ts`: encounters, enemy patterns, rewards.
- `src/data/strings.ts`: all UI and terminal text. Translate this file and `chapter1.ts`.
- `src/store/gameStore.ts`: connects the engine to the UI, paces the combat animations and saves
  progress to `localStorage`, separately for each control mode. A battle in progress is not saved.

## Sprites

Drop square PNGs with a transparent background into `public/sprites/`. Missing files
fall back to built-in pixel art. Names in use: `hero-idle`, `hero-attack`, `hero-hit`,
`mob-slime`, `mob-snake`, `boss-slime`, `relic-keyboard`. The hero faces right, enemies face
left. Trim empty space around enemies; the game stands them on the ground. The three hero poses share one frame, so
keep the body the same size in each.

Not used yet: `boss-knight`, `relic-coffee`, `relic-shield`.
