# Commit & Conquer

A turn-based RPG that teaches Git, 100% client-side, in Vietnamese and English. Chapter 1 covers
add, commit, push and restore; Chapter 2 covers branching and merging; Chapter 3 covers stash,
reset --soft and revert; Chapter 4 (Production Fortress) covers pull, cherry-pick and rebase, and
ends with the Git Master Certificate.

It is made for high school students who are learning to program and want to understand Git, and for
people from other fields who are learning to program so they can build their own product. Words they may not know are underlined on the map and listed
in the Cheatsheet.

```
npm install
npm run dev     # http://localhost:3000
npm test        # engine rules and chapter balance
npm run build
```

- `src/engine`: Git simulator, command parser, combat rules, hints. Pure functions, no React.
- `src/data/chapter1.ts` to `chapter4.ts`: encounters, enemy patterns, rewards.
- `src/data/chapters.ts`: the chapter list and its unlock rules. A new chapter is registered here.
- `src/i18n/locales/vi.json`, `en.json`: every text players read, translated with
  [i18next](https://www.i18next.com). The data and engine files hold only ids and numbers.
  `npm test` fails when the two languages drift apart or an id has no text. To add a language,
  add its JSON file and register it in `src/i18n/index.ts`.
- `src/store/gameStore.ts`: connects the engine to the UI, paces the combat animations and saves
  progress to `localStorage`, separately for each control mode. A battle in progress is not saved.

## Sprites

Drop square PNGs with a transparent background into `public/sprites/`. Missing files
fall back to built-in pixel art. Names in use: `hero-idle`, `hero-attack`, `hero-hit`,
`mob-slime`, `mob-snake`, `mob-mimic`, `mob-branchling`, `side-twin-hydra`, `side-conflict-imp`,
`boss-slime`, `boss-knight`, `boss-merge-hydra`, `mob-wisp`, `side-phantom`, `side-regression`,
`elite-warden`, `boss-chronos`, `mob-daemon`, `mob-monolith`, `mob-wyrm`, `boss-dragon`, and the
`relic-*` names in the chapter files.
The hero faces right, enemies face left. Trim empty space around enemies; the game stands them on the ground. The three hero poses share one frame, so
keep the body the same size in each.
