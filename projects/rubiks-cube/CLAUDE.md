# rubiks-cube: Rubik's cube

J Perm's beginner method and CFOP as an interactive study guide. Served at `/rubiks-cube/`.
Repo-wide rules are in the root CLAUDE.md.

## Content rules

- Source: J Perm's "Beginner + CFOP Method" playlist. `subs/` has the auto-generated captions and
  video descriptions (descriptions have the exact algorithms). `subs/` is never deployed and must
  not be quoted at length on the pages.
- Auto-captions garble moves: never take an algorithm from a caption without verifying it.
- The full PLL set comes from J Perm's standard set (jperm.net), because that video had no captions.
- Every algorithm, example and step-by-step player must be checked in the cube model before it
  ships: it must solve the case it claims, keep the parts it claims to keep (cross, other F2L slots),
  and OLL/PLL sets must stay complete and distinct (57 OLL, 21 PLL).
- The user relearns through J Perm's muscle memory: keep his names, groupings, holds, tricks and
  the algorithms he teaches.
- "Beyond CFOP" pages (how-it-works, roux, patterns, paint) are not from J Perm and say so. Their
  claims (what a pattern looks like, which pieces a commutator moves, what each example step leaves
  solved) were checked in the model; keep it that way when editing them. Roux step players that end
  with the centers turned (M moves) use `data-keep` so the player doesn't rotate the cube. Pattern
  cards (and their Paint links) do the same: slice patterns move the centers, and turning the cube
  back would show a different-looking pattern than the one you get on a real cube.

## Code map (`site/assets/`)

- `cube-core.js` (`CubeCore`, also loads in Node; `require` it and read `globalThis.CubeCore`, since the
  repo's package.json makes `.js` files ES modules for Node): 26 cubies with position + integer rotation
  matrix; x = R, y = U, z = F (right-handed). Moves are table-driven (`BASE`); `parse` supports
  `R' R2 Rw r M E S x y z`, brackets and `( … )N`. `caseFor(alg)` = the state the alg solves
  (applies the alg's net rotation first, so algs with `x`/`y` work), normalized to the scheme.
  Schemes: `cfop` (yellow up, blue front, red right: the default hold, blue on the 3D cube's front-left side and red on its front-right) and `whiteTop` (white up, green front, red right = cfop after `x2`, also the WCA scrambling hold; the cross trainer and notation sandbox flip with `x2`). Also `scramble()`, and
  `checkFacelets(str)`: is a colored-in cube (54 chars, faces U R F D L B, `X` = blank) a real
  position, and if not, why (twist, flip, swap, impossible piece).
- `cube-ui.js` (`CubeUI`): `Player` (3D CSS cube + controls), `Cube3D`, `diagram` (top-view SVG,
  front at the bottom of the picture), `bestAuf`, modal player, learning/learned progress.
  Players are created from `data-cube` attributes (see the comment above `initPlayers`). Masks include
  piece types, Roux stages (`fb`, `blocks`, `cmll`, `eo`, `ulur`) and `pieces:UFR,DF,…`. `Cube3D`
  takes `colorFn`/`onTap` (paint page) and `recolor()`. Every cube of 140px or more (not minis) has
  two corner buttons: a lock (turn mode: dragging a sticker turns its layer, `moveFromDrag`; dragging
  outside the cube still rotates the view) and a reset-view button shown once the view is rotated.
  Hand turns go through `Player.handTurn` → `queueMoves` and `opts.onTurn(move)`, so pages that keep
  their own cube or move history (paint, notation sandbox) must pass `onTurn`. In a player with an
  algorithm, a hand turn marks it off-script; the next control puts the cube back on the algorithm.
- `algs.js` (`ALGS`): OLL/PLL data. `cases.js` (`Cases`): OLL/PLL cards.
  `cross-solver.js` (`CrossSolver`): optimal cross by BFS (max 8 moves).
- `pages/*.js`: per-page code. `pwa.js`: install/offline wiring. `sw.js`: offline cache.
- Storage: `localStorage["cfop-guide-progress"]` and `["cfop-guide-paint"]` (last painted cube), caches
  `cfop-guide-<version>`. paint.html also reads a coloring from the URL (`#c=` + 54 facelets).
  Any new saved data must start with `cfop-guide-`: the home page's "Saved data" section
  (`pages/home.js`, `CubeUI.clearAllSaved`) lists and deletes everything with that prefix, plus the
  service worker. Each page that saves something also has its own delete button (OLL/PLL "Clear marks
  on this page" via `Cases.resetButton`, Paint "Forget the saved cube"); keep that for new pages. Paint
  also has a real "Delete everything the guide saved" button (`clearAllSaved`, patterns kept), not a link.
  Paint starts with no color picked and centers only, and saves nothing until the user changes something.
  Tapping a sticker that already has the picked color blanks it (a net drag that starts on one blanks
  that color instead of painting). If the saved cube is deleted elsewhere (home page, another tab), an
  open Paint page resets to centers only (`storage` / `pageshow` events) so it can't save it again.
  Exception: Paint's named patterns (`CubeUI.PATTERNS_KEY` = `cfop-guide-patterns`, a list of
  `{id, name, c: 54 facelets, t}`) are never deleted by "Delete all saved data"; they have their own
  delete buttons (Paint's "My patterns" popup and the home page).
- `CubeCore.setupFor(alg)`: moves that turn a solved cube, held yellow up / blue front, into the case the
  alg solves without leaving the cube turned (plain reverse, or a whole-cube turn + reverse, or a rewrite
  with face turns only; null if none). Only Paint's "Set up its case" uses it now; players and cards
  show the plain reverse through ⇄ instead (the user chose that over a separate "Set up from solved" line).
- Reverse: every player with moves has "⇄ Reverse" after its chips (`Player.toggleReverse`: starts where
  the moves end, plays each step inverted in reverse order, labels "Undo …").
  Algorithm text on OLL/PLL cards, pattern cards and the trainer answer has a small ⇄
  (`CubeUI.reverseToggle`, `CubeUI.invertText`); use the same for new algorithm text.

## Performance rules for the 3D cube

- Each face is a 3D layer. Keep: faces positioned directly in the cube (no per-cubie wrapper),
  inner faces (`.cp-inner`) hidden unless a layer is turning, cubes > 200px off screen hidden,
  small demo cubes play only once on screen, animations skipped for hidden cubes.
- notation.html (31 cubes) and beginner.html (22) are the heaviest pages; re-check their scroll
  smoothness after changing the cube.

## Checks for this project

The verification scripts from the original build lived in a temporary folder and are not in the
repo. When changing algorithms or cube code, write a quick Node check with `CubeCore`/`ALGS`
(every case solves, F2L/cross preserved, 57 + 21 distinct cases), and check the pages in headless
Brave: players play and step, sandbox, both trainers, 3D pop-up, learned toggles, no console errors.
