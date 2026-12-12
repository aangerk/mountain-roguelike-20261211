# When the Mountain Calls — an ASCII Roguelike

[![make.fun · u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890](https://make.fun/badge/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890.svg)](https://make.fun/bounty/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890?utm_source=github&utm_medium=readme&utm_campaign=u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890)
[![rank](https://make.fun/badge/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890/aangerk/mountain-roguelike-20261211/rank.svg)](https://make.fun/bounty/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890)
[![reward](https://make.fun/badge/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890/aangerk/mountain-roguelike-20261211/reward.svg)](https://make.fun/bounty/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890?utm_source=github&utm_medium=readme&utm_campaign=u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890)

An original desktop-browser ASCII roguelike: one `@` adventurer crosses a seeded
mountain pass of nine connected regions, one keyboard turn at a time. Each seed sets
exactly one quest — recover the Sunken Bell, break the shrine's curse, or drive out
the Great Wolf. A standing stone tells the truth about where the goal waits (other
stones guess wrong). The gear you find gates the danger: a rope crosses the chasm, a
lantern lights the Caves, a warm cloak beats the Frozen Tarn's cold, a sword is the
only honest answer to a stone golem. When the quest is done, the pass changes behind
you — rockfall seals old doors, a storm closes in, avalanche hounds hunt the way
home, and a fresh crack opens a shortcut. Death ends the run, and the run reports
its outcome.

See the bounty: https://make.fun/bounty/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890

## Play

Open `game/index.html` in a desktop browser (or `node serve.ts` and open
http://localhost:8080). No network request, no build step.

- **Move:** arrows, HJKL, WASD (YUBN move diagonally). Every keypress is one turn.
- **Fight:** bump a foe to strike it. Shove a foe into the chasm or a wall and it
  hurts more. Wolves will not close on a burning torch.
- **Keys:** `.` wait · `T` raise/lower torch · `H` eat herbs · `F` hurl an oil flask ·
  `P` pause · `R` a new mountain (on the end screens).
- **Seed:** `?seed=N` fixes the mountain: the same seed always builds the same pass,
  the same quest and the same true clue — and the same autopilot playthrough.

## The tactical choice in an ordinary encounter

An ordinary fight is never just "bump until it dies":

- **Wolves** fear a lit torch — raise it and they back away, but the turn you spend
  raising it is a turn they do not take damage.
- **Golems** take almost nothing without a sword (1 damage a swing) — fight one
  bare-handed and you lose; fetch the blade, or lure it away, it only moves every
  other turn.
- **Chasms and walls** are weapons: a shove that slams a foe into rock deals bonus
  damage, and one that tips it into the chasm ends the fight at once.
- **Doorways** are the only honest duelling ground — one foe at a time — while open
  ground lets a pack surround you.
- **Oil** is for two foes at once; **herbs** are for the walk home, not the first
  scratch; **waiting** lets a foe come to you instead of you walking into its pack.

## Layout

- `main.ts` — the hand-in program: copies `game/` and `screenshots/` to `/output`
  and writes `dossier.json` with the kit's library.
- `game/index.html` — the page; `game/src/` holds the game, one job per file:
  - `config.js` — tuning, colours, quests, regions, gear, enemies.
  - `random.js` — the seeded RNG (mulberry32).
  - `gen.js` — the seeded pass: nine regions, doors, terrain, quest, true clue,
    gear, enemies, and the plan for how the pass changes on the way back.
  - `world.js` — the rules: turns, combat, knockback, torch, cold, traps, the
    changed pass, death and victory.
  - `render.js` — drawing only: the ASCII map, HUD, side panel, log, title and
    end screens.
  - `input.js` — keyboard and pointer input, one turn per keypress.
  - `shots.js` — the screenshot scenes: the real rules played forward by an
    autopilot, so each shot is what a short game really looks like.
  - `main.js` — boot and the one loop; `?shot=start|play|return|end&seed=N`
    stages a scene instead of running the loop.
- `screenshots/` — four real renders of the game's own code: the title (cover), an
  ordinary encounter, the changed pass on the way back, and a run's end.
- `vendor/makefun-game.ts` — the kit's dossier library, unchanged.
- `serve.ts` — a tiny static server for local play.

## Art

All art is original ASCII drawn in code — no external asset packs, no images, no
fonts loaded over the network. The game says so on its own title and end screens.

## Determinism

The same seed always builds the same mountain: generation and every rule run off
the seeded stream, with no other source of randomness. Verified locally: two runs
of the same seed produce identical maps and identical playthroughs (see STATUS.md).
