# falling-sand: Falling sand

A pixel sandbox: paint sand, water, stone, wood, fire, oil, lava, seeds, plants, steam and smoke
(plus an eraser) with touch or mouse; each cell follows simple local rules. Brush size, pause/step,
clear, flip (upside down), speed (½×-3×), closed box or wrap-around edges. Starter scenes (Hourglass,
Volcano, Garden, Bonfire), three save slots with thumbnails, PNG export, and a "How it works" card on
cellular automata. Served at `/falling-sand/`. Repo-wide rules are in the root CLAUDE.md.
First built 2026-11-14.

## Code map (`site/assets/`)

- `sand.js` (`window.Sand`, also loads in Node): the simulation, no screen drawing. `Sand` class:
  - Grid in typed arrays: `type` (material id, `MAT`), `data` (one byte: fire/smoke/steam life,
    sprout height for plants, falling speed for grains and liquids; fire's bit 7 `EMBER` = burning
    fuel that stays put, otherwise a free flame that rises), `shade` (random colour variation, moves
    with the grain), `clock` (step stamp so a moved cell isn't updated twice in one step).
  - `step()`: rows bottom-up, x direction alternates every step. Dirty chunks: 16×16 chunks; only
    chunks marked in `next` last step are visited (`awake`). Any change calls `wake(x, y)`, which
    marks that chunk plus the neighbouring one when the cell is on a chunk border. Cells with a
    pending random action (fire, smoke, steam, lava, plants next to water, grains sinking through
    liquid) wake themselves every step. A rule that can change a cell must wake it, or a settled
    chunk will freeze half-way: the check tests this.
  - Rules and tuning constants are at the top of the file (densities `DENS`, which materials can be
    pushed aside `FLUID`, burn chances `BURN` and lives `BURN_LIFE`, `FLAME_LIFE`, `SMOKE_LIFE`,
    `STEAM_LIFE`, `MAX_FALL`). The header comment lists every rule in plain words.
  - Random numbers: xorshift32 in `rng` (seedable, saved back after each step). Same seed + same
    actions = same world. `paint`, `rect`, scenes also draw from it.
  - `paint(x, y, r, m, density)` / `paintLine`: solids (stone, wood, plant) replace anything but
    stone; other materials fill only empty cells or gas; fire lights burnable cells; `EMPTY` erases.
  - `render(u32, lut, frame)` fills an ImageData's pixels; `palette({ empty, smoke, steam })` builds
    the colour table (`lut[(material << 4) | shade]`, little-endian RGBA). Material colours are fixed
    (`BASE`); the background, smoke and steam come from the page's CSS tokens.
  - `serialize()` / `load(text)` / `Sand.parse`: `fs1,<w>,<h>,<base64 runs of [type, data, count]>`.
    Only the data that matters is saved (fire/smoke/steam life, sprout height). Loading into a
    different grid size scales the scene (nearest cell); so does `resize`.
  - `SCENES`: functions that draw a scene to fit any grid size (portrait phone or wide desktop).
- `pages/index.js`: canvas sizing, the loop, painting, palette/toolbar, keys, scenes, save slots,
  PNG export, kept settings.
  - Sizing: cells are a whole number of device pixels (at least 3 CSS px), grid capped at
    `MAX_CELLS` (64 000) by making cells bigger. The canvas is the grid size and scaled with
    `image-rendering: pixelated`; one `putImageData` per frame.
  - One `requestAnimationFrame` loop, running only while playing (or a finger is down), the tab is
    visible and the box is on screen (IntersectionObserver). Steps per frame follow real time ×
    speed (so 120 Hz screens run at the same speed), at most `MAX_STEPS`, and never more than
    `SIM_BUDGET` ms of simulation per frame: an overloaded device slows the sand down instead of
    stuttering.
  - Painting: pointer events with coalesced moves, line-interpolated; holding still keeps pouring
    every frame. Right mouse button erases. `touch-action: none` on the canvas only.
  - `?debug` shows grid, frame time, sim and draw ms, awake chunks; sets `window.sandStats` and
    `window.sandSim`.
- `style.css`: page tokens plus canvas tokens `--box`, `--box-edge`, `--smoke`, `--steam`.
- `pwa.js`, `sw.js`: install/offline, copied from the other projects (cache prefix `falling-sand-`).

Storage (all `falling-sand-…`): `falling-sand-settings` (material, brush, speed, edges),
`falling-sand-last` (the box, saved when the page is hidden or closed and restored on the next
visit; first visit starts with the volcano), `falling-sand-slot-1..3` (`{ scene, at }`).
Caches `falling-sand-<version>`.

## Checks for this project

- `bun projects/falling-sand/checks/sand-check.mjs` (Node works too; `VERBOSE=1` prints numbers):
  sand/water/stone counts never change (box and wrap, 1500 steps); sand sinks below water; oil
  floats; lava + water make stone (one per lava cell) and steam, a stone crust stops it, steam
  rains back; fire spreads, burns out and uses up the fuel, smoke fades, water puts fire out; plants
  grow into water (plant + water total kept), seeds sprout; same seed = same world, save → load,
  load into a smaller grid, bad saves refused; a settled pile wakes no chunks, a new grain wakes
  only nearby ones, and sleeping chunks really are settled (a step visiting every chunk changes
  nothing in them); every scene runs at phone, desktop and tiny sizes; the hourglass runs through.
- In headless Brave (with `?debug`): both themes, 375 px wide (no horizontal scroll), from disk and
  served, offline, painting by touch doesn't scroll the page, pause/step, save/load, PNG, theme
  switch recolours the canvas. Frame times measured 2026-11-14 on this machine (i7-6820HQ, headless):
  phone 375×812 at 2× (grid 113×151): 16.7 ms frames for every scene; the whole box moving (wrap,
  sand + water + lava) costs ~2 ms sim at full speed and ~7-8 ms with the CPU slowed 4×, still
  16.7 ms frames. Desktop 1400×900 (grid 337×139): 16.7 ms frames up to CPU slowed 2× with the box
  full; slowed 4× ~22 ms (the step budget kicks in). Settled scenes cost well under 1 ms.
