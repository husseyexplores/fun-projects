<div align="center">

# Music theory

**Music theory you can hear and play.**

Nineteen short lessons go from finding middle C to reading the staff, keeping time and building chords.<br>Every idea plays on a piano or guitar you can tap, or play from your computer keyboard.

<img src="media/music-theory.gif" width="800" alt="Walking clockwise round the circle of fifths from C to E major: each key adds a sharp and the piano lights up its scale">

<sub><a href="https://projects.husseyexplores.com/music-theory/">Open it in the browser</a> · install it as an app · works offline</sub>

</div>

- **Explore** intervals, scales and modes, triads and seventh chords, and the circle of fifths, all spelled correctly in every key.
- **Play along** with well-known tunes: it can wait for each note, scroll at your pace, or count you in and score your timing.
- **Drills** by sight and by ear at three levels. The ones you miss come back sooner.
- Works with a MIDI keyboard if you have one.

## Code

- `site/`: the app. Open `site/index.html` straight from disk, or use the hosted copy.
- `site/assets/theory.js`: notes, intervals, scales, chords and spaced repetition, no DOM. `learn.js`: lessons and tunes.
- `checks/`: tests for the theory and the lessons (`node projects/music-theory/checks/theory-check.mjs`).

Part of [fun-projects](../../README.md).
