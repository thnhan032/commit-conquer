# Sprites

Drop PNGs with a transparent background into `public/sprites/`. The file name is the sprite
name plus `.png`. A missing file falls back to built-in pixel art, so the game stays playable while
art is being drawn.

## Drawing rules

- The hero faces right, enemies face left.
- Trim the empty space around enemies; the game stands them on the ground. The current ones are
  about 410 px on their longest side.
- The three hero poses share one square frame, so keep the body the same size in each.

## Names in use

"Pixel art" in the last column means there is no PNG yet.

| Where     | Sprite name        | Used by              | Image     |
| --------- | ------------------ | -------------------- | --------- |
| Hero      | `hero-idle`        | Coder, standing      | PNG       |
| Hero      | `hero-attack`      | Coder, attacking     | PNG       |
| Hero      | `hero-hit`         | Coder, taking a hit  | PNG       |
| Chapter 1 | `mob-slime`        | Mini Slime           | PNG       |
| Chapter 1 | `mob-snake`        | Toxic Bug            | PNG       |
| Chapter 1 | `mob-mimic`        | Staging Mimic        | PNG       |
| Chapter 1 | `elite-golem`      | Bloated Golem        | PNG       |
| Chapter 1 | `boss-slime`       | Syntax Slime         | PNG       |
| Chapter 2 | `mob-branchling`   | Branchling           | PNG       |
| Chapter 2 | `side-twin-hydra`  | Twin Hydra           | PNG       |
| Chapter 2 | `side-conflict-imp` | Conflict Imp        | PNG       |
| Chapter 2 | `boss-knight`      | Deadlock Knight, and Force-Push Titan in Chapter 4 | PNG |
| Chapter 2 | `boss-merge-hydra` | The Merge Hydra      | PNG       |
| Chapter 3 | `mob-wisp`         | Time Wisp            | PNG       |
| Chapter 3 | `side-phantom`     | Glitch Phantom       | PNG       |
| Chapter 3 | `side-regression`  | Regression Golem     | PNG       |
| Chapter 3 | `elite-warden`     | Paradox Warden       | PNG       |
| Chapter 3 | `boss-chronos`     | Chronos Bug          | PNG       |
| Chapter 4 | `mob-daemon`       | Outdated Daemon      | Pixel art |
| Chapter 4 | `mob-monolith`     | Legacy Monolith      | Pixel art |
| Chapter 4 | `mob-wyrm`         | Spaghetti Wyrm       | Pixel art |
| Chapter 4 | `boss-dragon`      | Friday Deploy Dragon | PNG       |
| Relic     | `relic-keyboard`   | Chapter 1            | PNG       |
| Relic     | `relic-coffee`     | Chapter 1            | PNG       |
| Relic     | `relic-shield`     | Chapter 1            | PNG       |
| Relic     | `relic-headphones` | Chapter 2            | Pixel art |
| Relic     | `relic-monitor`    | Chapter 2            | Pixel art |
| Relic     | `relic-branch`     | Chapter 2            | Pixel art |
| Relic     | `relic-hourglass`  | Chapter 3            | Pixel art |
| Relic     | `relic-backup`     | Chapter 3            | Pixel art |
| Relic     | `relic-ctrlz`      | Chapter 3            | Pixel art |
| Relic     | `relic-cicd`       | Chapter 4            | Pixel art |
| Relic     | `relic-lgtm`       | Chapter 4            | Pixel art |
| Relic     | `relic-admin`      | Chapter 4            | Pixel art |

A new sprite name is set in the chapter file under `src/data/`. Without a PNG or pixel art for that
name, the game shows a labelled placeholder frame.
