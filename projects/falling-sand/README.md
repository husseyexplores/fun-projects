<div align="center">

# Falling sand

**A box of sand, water, fire and lava, one pixel at a time.**

Pick a material and paint. Sand piles up, water finds its level, oil floats on it, wood burns,<br>and lava turns water to steam while it cools into stone. Each grain only looks at the cells around it.

<img src="media/falling-sand.gif" width="800" alt="Drawing two stone ledges, pouring sand onto one and water onto the other, then pouring lava that hisses into steam where it meets the water">

<sub><a href="https://projects.husseyexplores.com/falling-sand/">Open it in the browser</a> · install it as an app · works offline</sub>

</div>

- **Eleven materials** and an eraser: sand, water, stone, wood, fire, oil, lava, seeds, plants, steam and smoke. Seeds sprout near water.
- Brush size, pause and single step, half to triple speed, flip the box upside down, closed box or wrap-around edges.
- Starter scenes (hourglass, volcano, garden, bonfire), three save slots with thumbnails, export as PNG.
- A short card on how it works: cellular automata, and why a few local rules are enough.

## Code

- `site/`: the app. Open `site/index.html` straight from disk, or use the hosted copy.
- `site/assets/sand.js`: the simulation. Every rule is listed in plain words at the top of the file.
- `checks/sand-check.mjs`: tests for the rules (`node projects/falling-sand/checks/sand-check.mjs`).

Part of [fun-projects](../../README.md).
