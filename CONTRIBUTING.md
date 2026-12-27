# Contributing

Set the project up as described in the [README](README.md#play-it-on-your-computer). Before opening
a pull request, run:

```bash
npm test            # engine rules, chapter balance and translations
npm run typecheck
npm run build
```

The [How it is built](README.md#for-developers) section of the README says where everything lives.

## Add a chapter

1. Create `src/data/chapter5.ts` with a list of stages. The last one is the boss.
2. Register it in `src/data/chapters.ts`.
3. Give each new stage a position in `POSITIONS` in `src/components/map/ChapterMap.tsx`.
4. Add its text to both `en.json` and `vi.json` in `src/i18n/locales`: the chapter, its stages, and
   any new enemy moves or relics. The certificate text names the final boss and the commands
   learned, so update it too.
5. Decide which commands it uses. `src/engine/commandParser.ts` limits branching to Chapters 2 and 3
   and `stash`, `reset` and `revert` to Chapter 3, so a new chapter gets neither until you change
   those rules.
6. Add tests next to `src/engine/chapter4.test.ts`.

## Add a language

1. Copy `src/i18n/locales/en.json` to a new file and translate it.
2. Register it in `src/i18n/index.ts`: the import, `LOCALES`, `LOCALE_NAMES` and `resources`.
3. In `src/i18n/i18n.test.ts`, extend the test that compares keys and placeholders. It currently
   checks only English against Vietnamese.
4. If the language needs characters outside the `latin` and `vietnamese` font subsets, add the
   subset in `src/app/layout.tsx`.

## Add a sprite

Drop a PNG into `public/sprites/`. Several enemies and relics still use built-in pixel art, so this
is an easy first contribution. See [docs/SPRITES.md](docs/SPRITES.md) for the names and drawing
rules.
