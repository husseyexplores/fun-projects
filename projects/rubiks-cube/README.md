<div align="center">

# Rubik's cube

**Learn to solve the cube the way J Perm teaches it.**

A study guide built from J Perm's Beginner + CFOP playlist: his algorithms, his names for the cases,<br>his finger tricks. Every case comes with a 3D cube you can step through one move at a time.

<img src="media/rubiks-cube.gif" width="800" alt="The 3D cube playing an OLL (Sune) and then a T perm, highlighting each move as it turns">

<sub><a href="https://projects.husseyexplores.com/rubiks-cube/">Open it in the browser</a> · install it as an app · works offline</sub>

</div>

- **Beginner method, then CFOP**: cross, F2L, all 57 OLL and 21 PLL cases. Mark each one as learning or learned.
- **Every algorithm checked** in a cube model: it solves the case it claims and keeps what it says it keeps.
- A recognition trainer, a cross trainer, and a notation page where every letter has a cube to turn.
- **Beyond CFOP**: how the cube works (why some positions can't happen, setup moves, commutators), the Roux method, patterns, and a cube you can paint to set up any position. Paint tells you if your coloring is a real cube and which last-layer case it is.

## Code

- `site/`: the guide. Open `site/index.html` directly from disk, or use the hosted copy.
- `subs/`: the captions and video descriptions the guide was written from (source material only).
- `partials/`: the shared `<head>` tags and top bar, written into every page by
  `bun run sync` (run from the repo root). Edit the partial, not the copies in the pages.
- `site/assets/cube-core.js`: the cube model (moves, case detection, scrambles). `cube-ui.js`: the 3D players.

Deploying is done from the repo root with `bun run deploy` (see the README there).

## Source material

Playlist: https://www.youtube.com/watch?v=GhmYBgLoQQg&list=PLI24ciRbl8BUHEeOBaLXY4GpaVXSULYp4&index=10

The guide was written from the playlist's auto-generated captions and video descriptions, kept in
`subs/` for reference (never deployed). Auto-captions garble moves, so the algorithms on the pages
come from the descriptions (the full PLL set from jperm.net) and were checked in the cube model. Command used to download them:
```
yt-dlp --write-auto-subs --sub-langs en --sub-format srt --write-description --skip-download -o "subs/%(playlist_title)s/%(playlist_index)03d - %(title)s.%(ext)s" [Playlist URL]
```

Part of [fun-projects](../../README.md).
