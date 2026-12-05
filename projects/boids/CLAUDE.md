# boids: Boids

Craig Reynolds' boids (1987): birds that flock from three local rules (separation, alignment,
cohesion). Full-width canvas with sliders for each rule's strength, personal space, view distance and
angle, speed and number of birds; presets (Classic, Tight flock, Loose swarm, Chaos, Fish school);
a "How it works" stepper that switches rules on one at a time; "Show one bird's view" (its view
area, neighbours and one arrow per rule); tap to scatter or attract, rocks you can place; pause/step;
wrap-around or soft walls. Served at `/boids/`. Repo-wide rules are in the root CLAUDE.md.
First built 2026-11-14.

## Code map (`site/assets/`)

- `flock.js` (`window.Flock`, also loads in Node): the simulation, no drawing. `Flock` class with
  positions/velocities in `Float64Array`s (`px`, `py`, `vx`, `vy`), `params` (see `DEFAULTS`),
  `obstacles` (`{x, y, r}`), `pointer` (`{x, y, mode}`), `focus` (bird index whose forces are
  recorded in `focusInfo` each step). Also `PRESETS`, `createRng` (seedable, mulberry32).
  - Units: px, one step = 1/60 s. `step(s)` advances `s` steps of time (the page passes frame time ×
    60, clamped to 0.25..3). Forces are worked out for every bird first, then all move.
  - Neighbour search: a uniform grid with cells ≥ the search radius (`max(radius, spacing)`), rebuilt
    every step by counting sort; `_gather` scans the 3×3 cells around a bird (all cells when the grid
    is under 3 wide/high; wrapped in "wrap" mode, where distances are wrapped too). `neighbors(i)` uses
    the grid, `neighborsBrute(i)` checks every bird (for the check).
  - Rules (formulas in the file header): alignment is Reynolds steering; separation and cohesion
    scale with distance (closer = stronger push, further = stronger pull), which keeps flocks evenly
    spaced. Tuning constants at the top: `TURN` (max force as a fraction of speed), `SEP_GAIN`,
    `SEP_MAX`, `COH_GAIN`, `MIN_SPEED`. Changing them changes every preset: look at all presets and
    the stepper's single-rule steps afterwards.
- `pages/index.js`: canvas (sizing, colors from CSS tokens, drawing), the loop, taps, toolbar,
  sliders, presets, the stepper, saved settings.
  - Birds are drawn from a sprite strip (64 headings, device pixels, rebuilt when `--bird` or the pixel
    ratio changes); neighbours and the focus bird are drawn as paths on top.
  - One `requestAnimationFrame` loop, running only while playing, the tab is visible and the canvas is
    on screen (IntersectionObserver). Paused: draws only on changes (`requestDraw`).
  - Taps: with "Show one bird's view" on, a tap within 26 px of a bird follows that bird; otherwise the
    tool (Scatter / Attract while held, plus a 350 ms linger; Add rock: tap adds, tap a rock removes).
    The canvas has `touch-action: pan-y`, so vertical swipes still scroll the page on phones.
  - Stepper (`STEPS`): each step sets which rules are on and the bird view; steps 2-5 also scatter the
    birds (`fresh`) and pick the bird nearest the middle, so the rule's effect is easy to see.
  - Default bird count is set from the canvas area (150 on a phone, up to 600) until the user changes it.
  - `?debug` shows frame time, sim and draw ms on the canvas, and sets `window.boidsStats`.
- `style.css`: page tokens plus canvas tokens (`--sky`, `--bird`, `--focus`, `--nb`, `--view`,
  `--rock`, `--rock-edge`, `--sep`, `--ali`, `--coh`, `--pointer`), light and dark.
- `pwa.js`, `sw.js`: install/offline, copied from the other projects (cache prefix `boids-`).

Storage: `localStorage["boids-settings"]` (rule strengths and switches, sliders, edges, bird view,
tool). Rocks and the stepper position are not saved. Caches `boids-<version>`.

## Checks for this project

- `bun projects/boids/checks/flock-check.mjs` (Node works too; `VERBOSE=1` prints the numbers):
  grid neighbour search = brute force over 72 setups (wrap/walls, world sizes down to 1-2 cells,
  radii, view angles, birds on the edges); alignment only → headings converge (order > 0.95, from
  < 0.25), and no rules → they don't; separation only → packed birds spread (min and mean
  nearest-neighbour distance grow); speed stays in [speed·MIN_SPEED, speed] and birds stay in the
  world for every preset, both edge modes, rocks, pointer and uneven time steps; same seed → same flock.
- In headless Brave (with `?debug`): both themes, 375 px wide (no horizontal scroll), from disk and
  served, offline, each preset and stepper step looks right, rocks/scatter/walls, pause and step.
  Frame times measured 2026-11-14 on this machine (i7-6820HQ, headless so no GPU: canvas raster is
  software and costs more than on a phone), 375×812 at 2× pixels: 16.7 ms frames up to ~600 birds
  (1.8 ms sim + 1.5 ms draw at 600); with the CPU slowed 2×, 16.7 ms at 300 birds, ~28 ms at 500;
  slowed 4×, ~18 ms at the phone default of 150. JS time grows with flock density (birds per view
  area), not just count.
