# knots: Knots

Learn to tie knots: every knot is an animated step-by-step SVG picture (play/pause/step/scrub,
speed, left-handed mirror, back view, labels, dashed "path ahead"), with what it is for, when not to
use it, strength/security, how to check it, common mistakes, untying, related knots and the ABOK
number where known. Plus a "Which knot?" chooser, practice (timed tying, spot the mistake) and a
printable cheat sheet. No progress tracking (the user removed it on purpose): nothing about the
user's learning is saved, only player settings. Served at `/knots/`. Repo-wide rules are in the
root CLAUDE.md. First built 2026-11-14.

## Pages (`site/`)

`index.html` (search + filter chips by use/type/level, knot cards), `knot.html#<id>`
(one knot, player + facts), `choose.html` (question tree in `pages/choose.js`; answers whose knots
are not in the app are hidden), `practice.html`, `cheatsheet.html` (print styles in `style.css`).
Partials in `partials/`: `head` (styles, icons, theme, all shared scripts), `header` (nav, theme
switch), `footer` (training note).

## Code map (`site/assets/`)

- `rope.js` (`Rope`, also loads in Node): geometry, crossings and drawing. Format of a figure is in
  its top comment. A rope is control points (`[x, y]`, `[x, y, z]`, named crossings `'a+'`/`'a-'`/
  `'a@2'`, step markers `'|'`/`'|3'`) through a centripetal Catmull-Rom curve. Kinds: `line`
  (traced from the start; the tip moves along the final path, which is how the steps animate),
  `bight` (doubled rope drawn from a centre line; `spread` opens the end into a loop), `retrace`
  (tie, go round `loop`, follow back alongside: follow-through), `follow` (a second rope running
  alongside another one's path: water knot). Objects: `post`, `bar`, `horn`, `ring` (take part in
  crossings at height 0), `cleat`, `hook`, `ground` (decoration only).
  Over/under comes only from height `z`: the higher strand at a crossing is on top. Drawing: rope
  runs below 0 first, then objects, then the rest; at each rope-rope crossing the upper strand is
  redrawn over a short window (`overWindow`) with a shadow, sorted by height. Analysis: `crossings`,
  `gauss` (crossing code), `jones` (Kauffman bracket → Jones polynomial, determinant, chirality of
  the closed knot), `variant` (flip named crossings, for "spot the mistake").
- `knots-data.js` (`KnotsData`): figures, one per knot, with `code` (expected crossing code of the
  final picture), optional `closure` + `expect` (knot type when the ends are joined round the
  outside) and `wrong` (mistake variants: `flip` names, `label`, `why`, optional `expect`).
  Helpers at the top: `sc`/`scx` (scale), `coil` (wrapped turns), shared paths `F8` and `OH`.
- `knots-info.js` (`KnotsInfo`): all text per knot (`types`, `uses`, `level`, `abok`, `safety`,
  fields, `mistakes`, `related`, `steps` = one line per animation step, plus up to two finishing lines).
- `store.js` (`KnotsStore`): `knots-settings` (speed, mirror, labels, ghost) only.
  `sessionStorage["knots-filters"]` keeps the list filters.
- `ui.js` (`KnotsUI`): merged knot list, `h()`, lazy thumbnails (IntersectionObserver), `Player`
  (requestAnimationFrame only while playing; step durations follow how far the rope moves).
- `pages/<page>.js`: one per page. `pwa.js`, `sw.js`: copied from the other projects (cache `knots-`).

## Content rules

- Write all text yourself; never copy text or pictures from knot sites or books. Keep safety
  claims conservative (no strength percentages); climbing/rescue knots get `safety: true` (a
  "no substitute for training" note). ABOK numbers only when sure, otherwise `null`.
- Correctness beats quantity: before shipping a knot, look at every step in a browser (both themes),
  compare the final picture with the real knot, then write down its crossing `code`. Where knot
  theory can confirm the structure, add a `closure` with `expect` (overhand = trefoil, figure-eight
  = 4₁, reef closes to the square knot (amphichiral) and its granny variant to a chiral det-9 knot,
  clove hitch and slipped overhand fall apart (unknot), two half hitches = two same-handed hitches,
  constrictor slid off its post = overhand, and its "ends not crossed" variant = clove hitch).
- Mistake variants must be real, common mistakes, and their `why` must be true for the flipped picture.
- Step markers should not sit exactly on a crossing (the resting picture would be ambiguous).
- Knots considered but not drawn yet (no reliable picture): alpine butterfly (the twist direction
  decides between the real knot and the "false butterfly", which knot theory here cannot tell apart;
  draw it only from a trusted step-by-step reference), Munter hitch, improved clinch, double uni,
  surgeon's loop, double sheet bend, highwayman's hitch, square lashing, coiling a line. The chooser
  already names some; they appear once added.
- Picture notes: the Palomar's hook shank is a thin `bar` so the loop can pass behind it (the `hook`
  object is decoration only). The prusik is traced along the cord (leg, upper wraps, bridge across
  the back, lower wraps wound the other way, leg), so its step text says so and ends with how to tie it.
  The trucker's hitch loop is a slipped loop made from the standing part (pulling the end locks it).

## Checks for this project

- `bun projects/knots/checks/knot-check.mjs [id]` (Node works too; `VERBOSE=1` prints codes and
  invariants): text fields, related knots, step text count; every frame (each step and half-way):
  continuous rope, ends inside the picture, clear over/under and angle at every crossing, no rope
  parts overlapping outside crossings (parts hidden behind posts/rings and front/back turns of a
  coil are exempt), redraw windows not covering a crossing where that strand goes under; steps
  only move forward; final crossing code = `code`; closures match `expect`; mistake variants differ.
- In headless Brave: every page in light and dark, 375 px wide (no horizontal scroll), from disk
  and served at `/knots/`, offline after the first visit, no console errors, settings survive a
  reload, animation frame times (see the root CLAUDE.md).
