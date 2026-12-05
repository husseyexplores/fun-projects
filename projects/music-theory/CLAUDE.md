# music-theory: Music theory trainer

Beginner lessons (19, step by step: keyboard, reading the staff, rhythm, scales, keys, intervals,
melody, chords, phrases), play-along songs (public-domain tunes), and intervals, scales
and modes, triads and seventh chords, and the circle of fifths on an interactive piano (and optional
guitar fretboard), with sound made by the Web Audio API, plus scored drills (by sight and by ear,
three levels) with spaced repetition. Served at `/music-theory/`.
Repo-wide rules are in the root CLAUDE.md. First built 2026-11-13.

## Pages (`site/`)

`index.html` (free-play keyboard, links), `lessons.html` (list, or one lesson at `#<id>`, one step
at a time; tasks: play keys, find notes, quizzes, and rhythm tasks played in time after a count-in), `songs.html` (tune picker, Listen, Play along in three modes: "Wait for me" waits for each key,
"Practice" scrolls a lane of note names past a playhead at the song's speed and stops at each note
until its keys are played (optionally with the left hand: each chord's root in C3..B3), with a
computer-key hint after a short wait,
"In time" counts in and judges each note on time / early or late / missed, with optional metronome
and quiet guide melody; note boxes are as wide as the notes are long and show note names, computer
keys or both (`songStripShow`, `NoteStrip.setShow`; names only on touch screens); `#<id>` picks a tune), `intervals.html`, `scales.html`, `chords.html`,
`circle.html` (explorers + short explanations), `practice.html` (drills), `progress.html`
(per-drill stats, item boxes, reset). Shared partials in `partials/`: `head` (styles, icons, theme,
all shared scripts) and `header` (nav, volume popover, theme switch).

## Code map (`site/assets/`)

- `theory.js` (`Theory`, also loads in Node): all the music logic, no DOM.
  Notes are `{ letter 0-6 (C..B), acc (+sharps/-flats), oct }`, C4 = MIDI 60. Spelling always
  comes from letters: `transpose(note, 'M3', ±1)` moves the letter by the interval number and
  fixes the pitch with accidentals, so keys/chords/scales are spelled correctly (F♯ major has E♯).
  `between(a, b)` names an interval from two spelled notes. `SCALES`/`CHORDS` are interval
  formulas; `scale`, `chord(root, id, inversion)`, `identifyChord`, `keySignature`, `circle`,
  `diatonicChords`. Drills: `DRILLS`, `POOLS`/`pool(drill, level)`, `makeQuestion` (skips spellings
  with double sharps/flats below hard; keeps notes within C3–B5; with inversions on, chord pools
  drop sus2/sus4, which are inversions of each other). Spaced repetition: `pickItem`,
  `record` (see the comment above `GAPS`).
- `learn.js` (`MTLearn`, also loads in Node): data only. `LESSONS` (steps with text, marked keys,
  demo buttons, play-the-keys tasks, quizzes) and `TUNES`, written as note strings
  (`E4 D4*2 C4/2 C4+E4 r |`, format in the file's top comment) read by `parseTune`; `rangeFor`
  (keyboard size for a tune), `fingerFor` (finger numbers in a five-finger position). `LEVELS` is
  the order the songs page groups tunes in (First tunes, Easy, Medium, Hard).
  Only add tunes that are traditional or long out of copyright.
- `staff.js` (`MTStaff`): draws sheet music as SVG (no music fonts): clefs, key signature, time
  signature, accidentals by the bar rules, ledger lines, note lengths (split and tied across bar
  lines), rests, bar lines, chord names. `draw(el, events, { clef, key, time, unit, pickup, plain,
  labels, chords })` returns `{ setNow, mark, clear }`. Positions come from `Theory.staffStep`
  (letters), never MIDI. Used by lessons (staff steps, read-from-staff tasks), the Read the staff
  drill, and the songs' Sheet music view (which follows the note boxes via `NoteStrip.mirror`).
- `store.js` (`MTStore`): `localStorage["music-theory-settings"]` (volume, guitar, level per drill,
  interval directions, inversions, last drill) and `localStorage["music-theory-progress"]`
  (`{ v: 1, drills: { id: { answered, correct, streak, best, count, items } } }`), and
  `localStorage["music-theory-learn"]` (`{ v: 1, lessons: { id: true }, tunes: { id: { plays, best } } }`,
  via `learn()` / `saveLearn()` / `resetLearn()`). `resetAll()` (Progress page, "Reset everything")
  removes all three keys; `site-theme` is shared by the site and kept. All access in
  try/catch. `on(fn)` fires on changes, including from other tabs.
- `audio.js` (`MTAudio`): synth. Per note: triangle + 3 sine partials → low-pass that closes as
  the note decays → gain envelope → master gain (volume) → tanh soft clipper. Don't add a
  DynamicsCompressor: Chrome's auto make-up gain makes every note swell in over ~300 ms. The
  `AudioContext` is created on the first `play()`/`hold()`, only ever called from a click/key handler;
  it also sets `navigator.audioSession.type = 'playback'` so iPhones play with the silent switch on.
  `play(midis, { mode })` for taps and examples, `sequence([{ ms, t, dur, vel }], { lead })` for timed
  tunes; it returns the performance.now() time when the start is heard (lead + output latency), so
  anything timed against the sound (key lighting, In-time judging) must use that, not its own clock
  (use `MTUI.playTune(events, { bpm, kb, onStep })`, which also lights the keys), `hold(m)` / `release(v)` for computer-keyboard notes (a
  `pedal` setting: full = notes ring out after letting go, half (default) = a gentle fade, off =
  stop on letting go; cycled by the pedal buttons (Settings menu, line under every keyboard) or the `
  key; `clickLength(pedal)` sets how long a click sounds).
- `ui.js` (`MTUI`): `Keyboard` (DOM keys, black keys positioned by %, scrolls inside its own box on
  narrow screens; touch plays on tap/click so swiping doesn't play notes; the newest keyboard on the
  page also plays from the computer keyboard by `e.code`, in a layout chosen in the header's
  Settings menu (`partials/header.html`; setting `keyLayout`, same on every page): "home" = A S D F G H J K L ; ' white keys from C, W E T Y U O P
  black, Z / X octave; "rows" = Z X C … and Q W E … white keys two octaves apart with S D G H J and
  2 3 5 6 7 9 0 black. Also global (Settings menu): `keyOctave` (−3..+3; [ / ] keys),
  `transpose` (−12..+12 semitones; Shift+[ / ]; applies to computer keys and MIDI, not taps),
  `keyRange` (focus = the page's range, max = C2..B6; keyboards rebuild keeping their marks) and
  two independent key labels: `keyHints` (computer-key letters on/off, hidden on touch screens)
  and `keyLabels` (note names: notes = C4, solfege = Do Re Mi, off); both can show at once.
  `markText` (default key): what a highlighted key's circle shows when the page gave a note name: note (as given),
  key (the computer key that plays it; falls back to the name) or none. Other circle labels
  (finger numbers) always show; `kb.mark` keeps the page's text in `data-lab` so `relabel()` can
  re-show circles when settings change. `kb.keyFor(m)` gives the computer key that sounds m.
  When a key plays a note it calls preventDefault, so page shortcuts (number keys for answers)
  check `e.defaultPrevented` first),
  `Fretboard` (standard
  tuning, frets 0-12, marks every position of a pitch class with the spelled name), the header
  volume control (with the piano-key toggle and the MIDI button), `h()` element helper, select
  helpers. MIDI keyboards (Web MIDI, Chrome/Edge): velocity, sustain pedal, reconnects on later
  visits (`midi` setting); notes go to the newest on-screen keyboard like clicks. `NoteStrip` (note boxes as wide as their
  length, used by songs and rhythm tasks) and `TimedRun` (count-in, metronome, judging presses on
  time / early / late / missed against the heard start; songs "In time" and lesson rhythm tasks).
- `pages/<page>.js`: one per page. `pwa.js`, `sw.js`: install/offline, copied from night-sky /
  rubiks-cube. Caches `music-theory-<version>`.

## Rules for this project

- Never name notes from MIDI numbers when a key or chord is known: build them with `transpose`.
  `fromMidi` (plain C C♯ D E♭ … names) is only for free play and wrong-key feedback.
- Double sharps/flats are shown as ♯♯ / ♭♭ (the 𝄪 𝄫 symbols are missing from many phone fonts).
- New drill types go in `Theory.DRILLS` + `POOLS` and must pass the generator check below.
  Drills answered on the piano (Find the note, Read the staff, Play back the melody) have no
  answer buttons; see `byKey` in `pages/practice.js`.
- Song chords (`TUNES[].chords`) must fit the melody (checked: 70% of melody time on chord
  tones, at least a third under every chord); melodies were reviewed against published scores
  where noted in `learn.js`.

## Checks for this project

- `bun projects/music-theory/checks/learn-check.mjs`: every lesson and tune note string parses and
  fits its keyboard, finger lists match, quiz answers exist, scale tasks equal Theory's scales,
  chord/interval facts quoted in lessons match Theory, every tune stays in its key (plus listed
  extras), ends on a note of the tonic chord, has a level from `LEVELS`, and C-position tunes need only fingers 1-5.
- `bun projects/music-theory/checks/theory-check.mjs` (Node works too; `VERBOSE=1` lists every
  check). Covers: all 15 major and 15 minor keys (one letter each, signature count and order),
  spelling spot checks, modes = rotations of their parent major, step patterns, the circle of
  fifths, every interval from 21 roots in 3 octaves both directions (semitones, letters, `between`),
  every chord from 17 roots (semitones, stacked letters, identify, inversions), diatonic chords,
  every drill/level/item question with and without inversions (answer matches the notes, no doubles
  below hard, in range, no other chord reading when inversions are on), and
  spaced repetition (a always-missed item comes up > 2.5× as often).
- In headless Brave: every page in light and dark, 375 px (no page-level horizontal scroll; the
  keyboard/fretboard scroll in their own boxes), from disk and served, offline; a click creates the
  AudioContext without errors; each drill scores right/wrong answers; progress survives a reload;
  a lesson can be finished with clicks and computer keys (tasks, wrong keys, quizzes, Skip/Back);
  a song can be played along to the end and its score is saved.
