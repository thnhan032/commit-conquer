# Commit & Conquer

**A turn-based RPG where you beat monsters with Git commands: stage your weapons, commit them, and push to strike.**

![License: MIT](https://img.shields.io/badge/license-MIT-green)
![Next.js 16](https://img.shields.io/badge/Next.js-16-black)
![Languages: English and Vietnamese](https://img.shields.io/badge/languages-English%20%7C%20Ti%E1%BA%BFng%20Vi%E1%BB%87t-blue)

![One turn of the first fight: the player types git status, git add sword.ts, git commit and git push, the hero slashes the Mini Slime from 50 to 32 HP, and the slime hits back](docs/demo.gif)

## Who it is for

- High school students who are learning to program and want to understand Git.
- People from other fields who are learning to program so they can build their own product.

No Git experience is needed. Words you may not know are underlined on the map and explained in the
in-game Git Cheatsheet, and a Hint button helps when you are stuck in a fight.

The Git in the game is a simulation that runs in your browser. It never touches your own files or
repositories, so you can make every mistake safely.

## What you will learn

| Chapter                       | Git commands                                                                                 | Boss                 |
| ----------------------------- | -------------------------------------------------------------------------------------------- | -------------------- |
| 1. Commit Lands               | `git status`, `git add`, `git commit`, `git push`, `git restore`, `git restore --staged`     | Syntax Slime         |
| 2. Forest of Parallel Branches | `git switch -c`, `git switch`, `git merge`, and resolving merge conflicts                   | The Merge Hydra      |
| 3. The Reversed Timeline      | `git stash`, `git stash pop`, `git reset --soft`, `git revert`                               | Chronos Bug          |
| 4. Production Fortress        | `git pull`, `git cherry-pick`, `git rebase`                                                  | Friday Deploy Dragon |

Beating a chapter's boss opens the next chapter, and finishing Chapter 4 earns you the Git Master
Certificate.

You can play in two ways, each with its own difficulty and saved progress:

- **Cards:** click a card to run a Git command. Good for beginners.
- **Terminal:** type the commands yourself, with Tab completion and command history. Clean commits
  deal 20% more damage.

## Screenshots

**The chapter map.** Each chapter branches into side quests, then leads to a mini-boss and a boss.

![Chapter 1 map with the Mini Slime defeated and the two side quests, Toxic Bug and Staging Mimic, ready to play](docs/map.png)

**A battle in Cards mode.** Your files move from the Working Directory to the Staging Area, and each
commit appears on the graph.

![Fight against the Toxic Bug showing poisoned and junk files in the Working Directory, a staged shield, one unpushed commit and the row of Git command cards](docs/battle.png)

## Run it locally

You need [Node.js](https://nodejs.org) 22.12 or newer.

```bash
git clone https://github.com/thnhan032/commit-conquer.git
cd commit-conquer
npm install
npm run dev
```

Open <http://localhost:3000>. The game starts in Vietnamese; choose **English** in the top right
corner of the main menu.

Progress is saved in your browser's `localStorage`. A battle in progress is not saved.

Other scripts:

```bash
npm test            # engine rules, chapter balance and translations
npm run typecheck
npm run build       # production build
npm start           # serve the production build
```

## How it is built

The whole game runs on the client: there is no backend and no database. It is built with
[Next.js](https://nextjs.org) 16, React 19, TypeScript, Tailwind CSS 4,
[Zustand](https://zustand.docs.pmnd.rs), [Framer Motion](https://motion.dev),
[i18next](https://www.i18next.com) and [Vitest](https://vitest.dev).

| Folder            | What is in it                                                                          |
| ----------------- | -------------------------------------------------------------------------------------- |
| `src/app`         | The Next.js page, layout and global styles                                             |
| `src/engine`      | Git simulator, command parser, combat rules and hints. Pure functions, no React        |
| `src/data`        | Chapters: enemies, their attack patterns and the rewards                               |
| `src/store`       | Connects the engine to the UI, paces the animations and saves progress                 |
| `src/components`  | Main menu, chapter map, battle screen and shared UI                                    |
| `src/i18n`        | Every translated text, in `locales/en.json` and `locales/vi.json`, plus the glossary   |
| `public/sprites`  | Character, enemy and relic images                                                      |

## Contributing

Run `npm test` and `npm run typecheck` before opening a pull request.

### Add a chapter

1. Create `src/data/chapter5.ts` with a list of stages. The last one is the boss.
2. Register it in `src/data/chapters.ts`.
3. Give each new stage a position in `POSITIONS` in `src/components/map/ChapterMap.tsx`.
4. Add its text to both `en.json` and `vi.json`: the chapter, its stages, and any new enemy moves or
   relics. The certificate text names the final boss and the commands learned, so update it too.
5. Decide which commands it uses. `src/engine/commandParser.ts` limits branching to Chapters 2 and 3
   and `stash`, `reset` and `revert` to Chapter 3, so a new chapter gets neither until you change
   those rules.
6. Add tests next to `src/engine/chapter4.test.ts`.

### Add a language

1. Copy `src/i18n/locales/en.json` to a new file and translate it.
2. Register it in `src/i18n/index.ts`: the import, `LOCALES`, `LOCALE_NAMES` and `resources`.
3. In `src/i18n/i18n.test.ts`, extend the test that compares keys and placeholders. It currently
   checks only English against Vietnamese.
4. If the language needs characters outside the `latin` and `vietnamese` font subsets, add the
   subset in `src/app/layout.tsx`.

### Add a sprite

Drop a PNG into `public/sprites/`. Several enemies and relics still use placeholder pixel art, so
this is an easy first contribution. See [docs/SPRITES.md](docs/SPRITES.md) for the names and rules.

## License

[MIT](LICENSE)
