<div align="center">

# Night sky

**What's up tonight, worked out on your phone.**

The planets, the Moon and about 900 bright stars for any place and time, calculated on the device<br>with no network. Drag the time slider through the evening and watch the sky darken and turn.

<img src="media/night-sky.gif" width="800" alt="The sky over Karachi from sunset into the night: the blue fades, stars and constellation lines appear and the sky turns">

<sub><a href="https://projects.husseyexplores.com/night-sky/">Open it in the browser</a> · install it as an app · works offline</sub>

</div>

- **Sky chart** with constellation lines, star names and the planets' path. Face north, east, south or west.
- **Moon**: phase, how much is lit, rise and set, the next full and new moon.
- **Tonight** sums up the night in plain words: when it gets dark, which planets are up and when.
- Pick a city, use your location, or type coordinates.

## Code

- `site/`: the app. Open `site/index.html` straight from disk, or use the hosted copy.
- `site/assets/astro.js`: Sun, Moon and planet positions, rise and set, Moon phases. `sky.js`: the chart.
- `tools/make-stars.mjs` generates `site/assets/stars.js`. `checks/astro-check.mjs` tests the math.

Part of [fun-projects](../../README.md).
