<div align="center">

# Knots

**Learn a knot by watching it tie itself.**

Each knot is a drawing that ties itself one step at a time. Pause it, scrub back, mirror it for left hands,<br>turn it over to see the back. Next to it: what the knot is for, when not to trust it, and how to check it.

<img src="media/knots.gif" width="800" alt="The bowline tying itself step by step, next to notes on what it is for, when not to use it and how to check it">

<sub><a href="https://projects.husseyexplores.com/knots/">Open it in the browser</a> · install it as an app · works offline</sub>

</div>

- **26 knots**: stoppers, loops, hitches, bends and binding knots, from the overhand to the trucker's hitch.
- **Which knot?** asks two or three questions and gives you a knot for the job.
- **Practice**: tie against the clock, or spot the knot that was tied wrong.
- A **cheat sheet** with every knot on one printable page.

Knots hold people and loads. Practise with someone who knows them before you trust one with your weight.

## Code

- `site/`: the app. Open `site/index.html` straight from disk, or use the hosted copy.
- `site/assets/rope.js`: rope geometry, crossings and drawing. `knots-data.js` holds the pictures, `knots-info.js` the words.
- `checks/knot-check.mjs`: checks every picture ties the knot it claims (`node projects/knots/checks/knot-check.mjs`).

Part of [fun-projects](../../README.md).
