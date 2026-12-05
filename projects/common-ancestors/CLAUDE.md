# common-ancestors: Eve & Adam

One simulation, two lines, switched with the Eve / Adam control at the top of the sidebar:

- **Eve** (default): mitochondrial DNA. Founding women each carry a lineage, only daughters pass
  it on, and lineages die out until every living woman shares one maternal ancestor ("Eve").
- **Adam**: the Y chromosome. Same thing for fathers and sons ("Adam"). Adds the "Variation among
  men" setting: men's numbers of children vary more than women's, so male lines die out faster.

Display name **Eve & Adam** (manifest `name`/`short_name`, page title, homepage card). Served at
`/common-ancestors/`. Repo-wide rules are in the root CLAUDE.md.

History: ported from a separate Bun + TypeScript project (`~/dev-projects/mito-eve`, Eve only), went
live as `/mito-eve/` on 2026-11-11, then (2026-11-13) renamed to this folder and given the Adam mode.
Nobody had installed the old app, so `/mito-eve/` was removed outright (no redirect); it now shows the
homepage, like any unknown path.

## Mode (line)

- `?line=adam` in the URL picks Adam; anything else (or nothing) is Eve. Each mode can be linked.
- `assets/line.js` (`LineMode`, loaded in `<head>`) reads the URL and sets `<html data-line="eve|adam">`
  before the page draws, sets the page title, and holds the per-mode words (`MODES`).
- Text written in the HTML for both modes: `<span class="only-eve">…</span><span class="only-adam">…</span>`
  (CSS hides the other one). Words built in JS (stats, banner, canvas labels) come from `MODES`.
- Colors that differ per mode are tokens with `-eve`/`-adam` suffixes (`--accent-*`,
  `--btn-primary-*`, `--other-*`, `--other-text-*`), defined in each theme block; `--accent` etc.
  pick one based on `data-line`. "Other" = dead-end children (sons for Eve, daughters for Adam).
- The switch is two plain links (`?line=eve`, `?line=adam`), so it works without JS and from disk.
  With JS it switches in place (pushState, keeps the settings, starts a new simulation); Back works.
  If the browser refuses to change the URL, the link just loads normally.

## About box (ⓘ)

- The ⓘ button sits inside the `<h1>`, after the title. A word joiner (U+2060) keeps it on the
  title's last line. The sidebar header is tight at 300px, so check that it still fits after changing
  the title, the "All projects" link or the header gap.
- `#info` is a `popover` opened with `popovertarget`, so it works without JS and from disk. Esc, a
  click outside, or ✕ closes it. Its text is written per mode with `.only-eve` / `.only-adam`: plain
  words, what Eve/Adam wasn't, a bit of science (with dates), and what the simulation shows (drift,
  2N generations, the "Expected to converge" stat, how to read the tree).
- Phone layout: parts of the sidebar set only `margin-block`, so the phone rule
  `aside > * { margin-left/right: 16px }` still applies to them.

## Code map (`site/assets/`)

- `sim.js` (`AncestorSim`, also loads in Node): `Simulation` with `cfg.line`; "carriers" are the
  people who pass the line on (women or men). One row per generation (last 400 kept), carrying
  capacity, convergence, `mrca` (Eve or Adam), `expectedGens()` (coalescent estimate shown as
  "Expected to converge"), `childCounts()` (`spread` = lognormal variation, used for Adam),
  `lineageLabel`, `lineageColor`.
- `render.js` (`AncestorRender`): canvas drawing for the tree, lineage chart and share bar. Colors
  come from CSS tokens (`--mrca`, `--node-text`, `--dead-edge`, `--other`, …) via `readColors()`.
- `line.js`: see above. `pages/index.js`: switch, controls, playback loop (redraws only when
  something changed), stats.
- `pwa.js`: manifest, service worker, "Install app" button, update toast. `sw.js`: offline cache
  (it ignores the query string, so `?line=adam` works offline).
- Storage: no localStorage of its own; caches `common-ancestors-<version>`.

## Checks for this project

Node check of `sim.js` after changing the model, in both lines (it converges, the common ancestor is
found and every living carrier descends from it, capacity holds; `expectedGens()` should be near the
average convergence time). The repo's package.json says `"type": "module"`, so load the file with
`node:vm` and a `module` object rather than `require`. Then the page in headless Brave: both lines
(link `?line=adam` and the switch), Play/Step/New simulation, both themes, phone width.
