<p align="center">
  <img src="docs/banner.png" alt="Commit &amp; Conquer: the hooded cat hero faces the Merge Hydra, Friday Deploy Dragon, Syntax Slime and Chronos Bug" width="100%">
</p>

<p align="center">
  <b>A turn-based RPG where you beat monsters with Git commands: stage your weapons, commit them, and push to strike.</b>
</p>

<p align="center">
  <img src="docs/demo.gif" alt="The Syntax Slime boss fight: git push lands a 54 damage critical hit, then the player types git add, git commit and git push for another 30 damage">
</p>

<p align="center">
  <img src="https://img.shields.io/badge/license-MIT-green" alt="License: MIT">
  <img src="https://img.shields.io/badge/languages-English%20%7C%20Ti%E1%BA%BFng%20Vi%E1%BB%87t-blue" alt="Languages: English and Vietnamese">
</p>

## Who it is for

High school students, and people from other fields, who are learning to code: no Git experience
needed. The Git in the game is a simulation in your browser, so it never touches your real files or
repositories.

## Meet the bosses

Four chapters, each teaching new commands and ending in a boss that tests them. Beat one to open the
next; beat the last to earn the Git Master Certificate.

<table>
  <tr>
    <td align="center" valign="top" width="25%">
      <img src="docs/bosses/slime.png" alt="Syntax Slime" width="160"><br>
      <b>Syntax Slime</b><br>
      <sub>Chapter 1 · Commit Lands</sub>
    </td>
    <td align="center" valign="top" width="25%">
      <img src="docs/bosses/hydra.png" alt="The Merge Hydra" width="160"><br>
      <b>The Merge Hydra</b><br>
      <sub>Chapter 2 · Forest of Parallel Branches</sub>
    </td>
    <td align="center" valign="top" width="25%">
      <img src="docs/bosses/chronos.png" alt="Chronos Bug" width="160"><br>
      <b>Chronos Bug</b><br>
      <sub>Chapter 3 · The Reversed Timeline</sub>
    </td>
    <td align="center" valign="top" width="25%">
      <img src="docs/bosses/dragon.png" alt="Friday Deploy Dragon" width="160"><br>
      <b>Friday Deploy Dragon</b><br>
      <sub>Chapter 4 · Production Fortress</sub>
    </td>
  </tr>
  <tr>
    <td align="center" valign="top">
      <code>git status</code><br>
      <code>git add</code><br>
      <code>git commit</code><br>
      <code>git push</code><br>
      <code>git restore</code><br>
      and <code>--staged</code>
    </td>
    <td align="center" valign="top">
      <code>git switch -c</code><br>
      <code>git switch</code><br>
      <code>git merge</code><br>
      merge conflicts
    </td>
    <td align="center" valign="top">
      <code>git stash</code><br>
      <code>git stash pop</code><br>
      <code>git reset --soft</code><br>
      <code>git revert</code>
    </td>
    <td align="center" valign="top">
      <code>git pull</code><br>
      <code>git cherry-pick</code><br>
      <code>git rebase</code>
    </td>
  </tr>
  <tr>
    <td align="center" valign="top">
      Slips a poisoned <code>trojan.ts</code> into your Staging Area. Read before you commit.
    </td>
    <td align="center" valign="top">
      Locks <code>main</code>, then edits <code>app.ts</code> so your next merge blows up. Branch
      first, argue later.
    </td>
    <td align="center" valign="top">
      Rots every good file left in your Working Directory. Tidy heroes stash. The rest get compost.
    </td>
    <td align="center" valign="top">
      At half health it yells <b>FRIDAY 5 PM!</b>, wipes your unstaged work and locks your push.
    </td>
  </tr>
</table>

## Your commands are your moves

You get 3 Energy a turn. `git status` and switching branches are free; most other commands cost
Energy.

| You run                      | In the fight                                                  |
| ---------------------------- | ------------------------------------------------------------- |
| `git status`                 | Scout your files and see what each one does                   |
| `git add`                    | Load a file into the Staging Area                             |
| `git commit`                 | Pack up to 3 staged files into one move                       |
| `git push`                   | Every waiting commit strikes, and your turn ends              |
| `git restore`                | Throw out trash and cleanse poisoned files                    |
| `git switch -c`, `git merge` | Work safely on a branch, then merge it for 40% more damage    |
| `git stash`, `git stash pop` | Hide good files from the enemy; weapons come back with +5 ATK |
| `git reset --soft`           | Take back a commit you have not pushed, cursed ones included  |
| `git revert`                 | Lift a curse already on `origin/main` and heal 12 HP          |
| `git pull`                   | Catch up with `origin/main` and gain 8 block                  |
| `git cherry-pick`            | Copy a teammate's fix onto `main`; it hits at once            |
| `git rebase`                 | Replay your commits; your next combo is x2 instead of x1.5    |

Pick how you play. **Cards** mode is mouse only and good for beginners. **Terminal** mode has you
type the commands, with Tab completion and history, and clean commits deal 20% more damage. Each
mode keeps its own progress. Words you may not know are underlined on the map and explained in the
in-game Git Cheatsheet, and the Hint button helps when you are stuck.

## Screenshots

**The chapter map.** Each chapter branches into side quests, then leads to a mini-boss and a boss.

![Chapter 1 map with the Mini Slime defeated and the two side quests, Toxic Bug and Staging Mimic, ready to play](docs/map.png)

**A battle in Cards mode.** Your files move from the Working Directory to the Staging Area, and each
commit appears on the graph.

![Fight against the Toxic Bug showing poisoned and junk files in the Working Directory, a staged shield, one unpushed commit and the row of Git command cards](docs/battle.png)

## Play it on your computer

You need [Node.js](https://nodejs.org) 22.12 or newer.

```bash
git clone https://github.com/thnhan032/commit-conquer.git
cd commit-conquer
npm install
npm run dev
```

Open <http://localhost:3000>. The game starts in Vietnamese; choose **English** in the top right
corner of the main menu. Progress is saved in your browser's `localStorage`, but a battle in
progress is not.

## For developers

<details>
<summary><b>How it is built</b></summary>

<br>

The whole game runs on the client: there is no backend and no database. It is built with
[Next.js](https://nextjs.org) 16, React 19, TypeScript, Tailwind CSS 4,
[Zustand](https://zustand.docs.pmnd.rs), [Framer Motion](https://motion.dev),
[i18next](https://www.i18next.com) and [Vitest](https://vitest.dev).

| Folder           | What is in it                                                                        |
| ---------------- | ------------------------------------------------------------------------------------ |
| `src/app`        | The Next.js page, layout and global styles                                           |
| `src/engine`     | Git simulator, command parser, combat rules and hints. Pure functions, no React      |
| `src/data`       | Chapters: enemies, their attack patterns and the rewards                             |
| `src/store`      | Connects the engine to the UI, paces the animations and saves progress               |
| `src/components` | Main menu, chapter map, battle screen and shared UI                                  |
| `src/i18n`       | Every translated text, in `locales/en.json` and `locales/vi.json`, plus the glossary |
| `public/sprites` | Character, enemy and relic images                                                    |

</details>

### Contributing

New chapters, languages and sprites are welcome, and several enemies still wait for real art. See
[CONTRIBUTING.md](CONTRIBUTING.md) for the steps.

## License

[MIT](LICENSE)
