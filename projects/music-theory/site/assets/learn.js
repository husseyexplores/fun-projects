/* Lessons and tunes (data only, no DOM). Loads in the browser (window.MTLearn) and in Node
 * (module.exports) so checks/learn-check.mjs can verify every note, range, finger and answer.
 *
 * Note strings ("tunes") are space-separated tokens:
 *   E4        one beat          E4*2   two beats      D4/2   half a beat     E4*1.5  dotted
 *   C4+E4+G4  notes together    r*2    a rest         |      line break (end of a phrase)
 * Notes are spelled (F#4, Bb3): names come from these spellings, never from MIDI numbers.
 *
 * Lesson steps: { text (HTML), mark?, demo?, task?, quiz? }
 *   mark:  { notes: 'C4 E4', labels?: '1 3' | false }  keys marked when the step opens
 *   staff: { notes, clef?, key?, time?, labels? } (or a list): written music shown on a staff
 *          (whole notes in a row without `time`; real lengths and bars with it)
 *   demo:  [{ label, tune, bpm? }]                        buttons that play (and light) notes
 *   task:  { kind: 'seq', notes, fingers?, prompt }       play these exact keys in order (next one marked)
 *          { kind: 'seq', read: true, notes, clef?, prompt }  the same, but read from a staff: no key is marked
 *          { kind: 'find', notes: 'F# Bb', prompt }       find these notes, any octave, nothing marked
 *          { kind: 'rhythm', notes, bpm, count?, anyKey?, prompt }  play in time after a count-in of
 *            `count` clicks (default 4); judged like the songs' In time mode; any key counts unless
 *            anyKey: false. Rests ("r") are counted, not played.
 *   quiz:  { q, options: [...], answer: index, why }
 * Tunes: { id, title, by, level, key: 'C major', time, unit, pickup, bpm, hand?: 'C4' (thumb, C position),
 *   extra?: note names (any octave) used outside the key, about (HTML), notes, chords }
 *   unit = quarter notes per beat of the data (0.5 when it counts eighths), pickup = beats before the
 *   first bar line (both for drawing the sheet music). chords = 'C*4 G7*2 C*2', in the same beats as
 *   the notes (N = no chord), played softly under the melody. Melodies and chords had a second
 *   review, and all 23 were checked against published scores (a few keep a common variant).
 */
(() => {
  'use strict';

  const T = typeof window !== 'undefined' && window.Theory ? window.Theory : require('./theory.js');

  // ---------- note strings ----------
  function parseTune(str) {
    const events = [];
    let line = 0, beat = 0;
    for (const tok of String(str).trim().split(/\s+/)) {
      if (tok === '|') { line++; continue; }
      const m = /^([^*/]+)(?:([*/])([\d.]+))?$/.exec(tok);
      if (!m) throw new Error('Bad token: ' + tok);
      const beats = m[2] === '*' ? Number(m[3]) : m[2] === '/' ? 1 / Number(m[3]) : 1;
      if (!(beats > 0)) throw new Error('Bad length: ' + tok);
      const notes = m[1] === 'r' ? [] : m[1].split('+').map(T.parse);
      events.push({ notes, beats, at: beat, line });
      beat += beats;
    }
    return events;
  }
  // keyboard range (C..B, whole octaves) that holds these events, at least `min` octaves
  function rangeFor(events, min = 2) {
    const ms = events.flatMap((e) => e.notes.map(T.midi));
    let from = Math.floor(Math.min(...ms) / 12) * 12, to = Math.floor(Math.max(...ms) / 12) * 12 + 11;
    while ((to + 1 - from) / 12 < min) { if (to < 83) to += 12; else from -= 12; }
    return [from, to];
  }
  // ---------- chords under the songs ----------
  // 'C*4 G7*2 N*1' → [{ symbol, notes (spelled, root position, root first) or null for N, beats, at }]
  const CHORD_SUFFIX = { '': 'maj', m: 'min', 7: '7', maj7: 'maj7', m7: 'm7', dim: 'dim' };
  function parseChord(sym) {
    const m = /^([A-G][#b]?)(m7|maj7|m|7|dim)?$/.exec(sym);
    if (!m) throw new Error('Bad chord: ' + sym);
    return T.chord(T.parse(m[1] + '3'), CHORD_SUFFIX[m[2] || '']);
  }
  function parseChords(str) {
    const out = [];
    let at = 0;
    for (const tok of String(str || '').trim().split(/\s+/).filter(Boolean)) {
      const m = /^([^*]+)\*([\d.]+)$/.exec(tok);
      if (!m || !(Number(m[2]) > 0)) throw new Error('Bad chord token: ' + tok);
      const beats = Number(m[2]);
      out.push({ symbol: m[1], notes: m[1] === 'N' ? null : parseChord(m[1]), beats, at });
      at += beats;
    }
    return out;
  }
  // Soft accompaniment: the root low (E2..Eb3), the chord close together just above (C3..B3).
  function voicing(notes) {
    const root = T.midi(notes[0]);
    const bass = 40 + (((root - 40) % 12) + 12) % 12;
    const upper = notes.map((n) => 48 + ((T.midi(n) - 48) % 12 + 12) % 12).sort((a, b) => a - b);
    return [bass, ...upper];
  }

  // finger numbers (right hand) for a five-finger position with the thumb on `hand`
  function fingerFor(hand, n) {
    const h = T.parse(hand);
    const f = (n.oct * 7 + n.letter) - (h.oct * 7 + h.letter) + 1;
    return f >= 1 && f <= 5 ? f : null;
  }

  // ---------- lessons ----------
  const LESSONS = [
    // In learning order: each lesson only needs the ones before it (checks/learn-check.mjs tests
    // the order). Saved progress is keyed by id, so reordering never loses it.
    {
      id: 'keyboard', title: 'The keyboard', blurb: 'White keys, black keys, octaves and finding C.', range: '60-83', song: 'mary',
      steps: [
        { text: '<p>A piano has white keys and black keys. The black keys come in groups of <b>two</b> and <b>three</b>, and that pattern repeats all the way along. It is how you find your way around.</p>',
          mark: { notes: 'C#4 D#4 F#4 G#4 A#4 C#5 D#5 F#5 G#5 A#5', labels: false } },
        { text: '<p>Low notes are on the left, high notes on the right. Every 12 keys (7 white and 5 black) the pattern starts again: that span is one <b>octave</b>.</p>',
          demo: [{ label: '▶ Low to high', tune: 'C4 E4 G4 C5 E5 G5 B5*2', bpm: 160 }] },
        { text: '<p>The white key just left of each group of <b>two</b> black keys is <b>C</b>. The one near the middle of a real piano is called <b>middle C</b> (C4).</p>',
          task: { kind: 'find', notes: 'C', prompt: 'Find a C. Any octave counts.' } },
        { text: '<p>Every C sounds like the same note, just higher or lower. Play each C from low to high.</p>',
          task: { kind: 'seq', notes: 'C4 C5', prompt: 'Play the marked C, then the next one up.' } },
        { text: '<p>Quick check.</p>',
          quiz: { q: 'Which white key is just left of a group of two black keys?', options: ['C', 'F', 'A', 'E'], answer: 0, why: 'F is the one left of the group of three.' } },
        { text: '<p>One more.</p>',
          quiz: { q: 'How many white keys are in one octave?', options: ['5', '7', '8', '12'], answer: 1, why: '7 white plus 5 black keys make the 12 different notes.' } },
      ],
    },
    {
      id: 'names', title: 'Note names', blurb: 'The seven letters, and two landmarks to find them fast.', range: '60-83', song: 'mary',
      steps: [
        { text: '<p>White keys use just seven letters: <b>A B C D E F G</b>, then the letters start again. Counting up from C: C D E F G A B, then C again.</p>',
          mark: { notes: 'C4 D4 E4 F4 G4 A4 B4 C5' },
          demo: [{ label: '▶ C to C', tune: 'C4 D4 E4 F4 G4 A4 B4 C5*2', bpm: 150 }] },
        { text: '<p>Two landmarks: <b>C</b> is left of the two black keys, <b>F</b> is left of the three black keys. Count from whichever is closer.</p>',
          task: { kind: 'find', notes: 'F', prompt: 'Find an F.' } },
        { text: '<p>Now without any help. Nothing is marked: use the black-key groups.</p>',
          task: { kind: 'find', notes: 'D G E A B', prompt: 'Find each note in turn (any octave).' } },
        { text: '<p>Quick check.</p>',
          quiz: { q: 'Which letter comes after G?', options: ['H', 'A', 'C'], answer: 1, why: 'The music alphabet stops at G and starts again at A.' } },
      ],
    },
    {
      id: 'hands', title: 'Hand position', blurb: 'Finger numbers and C position: your first five notes.', range: '60-83', song: 'mary',
      steps: [
        { text: '<p>Fingers are numbered the same way on both hands: <b>1</b> is the thumb, 2 the index finger, 3 the middle, 4 the ring finger, 5 the little finger.</p>' },
        { text: '<p><b>C position</b>: put your right thumb on middle C and one finger on each white key up to G. Keep your fingers curved, as if holding a ball, and play with the fingertips.</p>',
          mark: { notes: 'C4 D4 E4 F4 G4', labels: '1 2 3 4 5' } },
        { text: '<p>On a computer keyboard the middle row plays: <kbd>A</kbd> is C, <kbd>S</kbd> D, <kbd>D</kbd> E, <kbd>F</kbd> F, <kbd>G</kbd> G. Your fingers already rest on them.</p>',
          task: { kind: 'seq', notes: 'C4 D4 E4 F4 G4 F4 E4 D4 C4', fingers: '1 2 3 4 5 4 3 2 1', prompt: 'Play up and back down. The next key shows which finger to use.' } },
        { text: '<p>Now a tune in C position. It only uses fingers 1, 2, 3 and 5.</p>',
          task: { kind: 'seq', notes: 'E4 D4 C4 D4 E4 E4 E4', fingers: '3 2 1 2 3 3 3', prompt: 'Play the start of Mary Had a Little Lamb.' } },
        { text: '<p>Quick check.</p>',
          quiz: { q: 'Which finger is number 1?', options: ['Little finger', 'Thumb', 'Index finger'], answer: 1, why: 'Count from the thumb: 1 thumb, 2 index, 3 middle, 4 ring, 5 little.' } },
      ],
    },
    {
      id: 'steps', title: 'Half and whole steps', blurb: 'The smallest distance between notes, and the two places it hides.', range: '60-83', song: 'ode',
      steps: [
        { text: '<p>A <b>half step</b> (or semitone) is the smallest step on a piano: from one key to the very next key, black or white, with nothing in between.</p><p>Most white keys have a black key between them, but <b>E–F</b> and <b>B–C</b> don\'t. They are only a half step apart.</p>',
          mark: { notes: 'E4 F4 B4 C5' },
          demo: [{ label: '▶ E–F', tune: 'E4 F4*2', bpm: 110 }, { label: '▶ B–C', tune: 'B4 C5*2', bpm: 110 }] },
        { text: '<p>A <b>whole step</b> is two half steps: skip one key. C to D is a whole step, with a black key in between.</p>',
          mark: { notes: 'C4 D4' },
          demo: [{ label: '▶ C–D', tune: 'C4 D4*2', bpm: 110 }] },
        { text: '<p>Play some steps.</p>',
          task: { kind: 'seq', notes: 'C4 D4 E4 F4', prompt: 'Play C, D, E, F. The last step (E–F) is a half step.' } },
        { text: '<p>Quick check.</p>',
          quiz: { q: 'E up to F is a…', options: ['Half step', 'Whole step'], answer: 0, why: 'There is no black key between E and F.' } },
        { text: '<p>One more.</p>',
          quiz: { q: 'F up to G is a…', options: ['Half step', 'Whole step'], answer: 1, why: 'There is a black key in between, so it is two half steps.' } },
      ],
    },
    {
      id: 'sharps', title: 'Sharps and flats', blurb: 'Naming the black keys, and why one key can have two names.', range: '60-83', song: 'elise',
      steps: [
        { text: '<p>A <b>sharp</b> (♯) raises a note by a half step. A <b>flat</b> (♭) lowers it by a half step. The black key just right of C is <b>C♯</b>.</p>',
          mark: { notes: 'C4 C#4' },
          demo: [{ label: '▶ C, then C♯', tune: 'C4 C#4*2', bpm: 110 }] },
        { text: '<p>That same key is also a half step below D, so it is also <b>D♭</b>. One key, two names. Which name is right depends on the key of the music (the Keys lesson shows why).</p>',
          mark: { notes: 'Db4 D4' } },
        { text: '<p>Black keys are named from their neighbours: the one between F and G is F♯ or G♭.</p>',
          task: { kind: 'find', notes: 'F# Bb C# Eb', prompt: 'Find each note in turn (any octave).' } },
        { text: '<p>Quick check.</p>',
          quiz: { q: 'G♯ is the same key as…', options: ['G♭', 'A♭', 'A'], answer: 1, why: 'A half step above G is the black key between G and A, which is also a half step below A.' } },
        { text: '<p>Sharps and flats can land on white keys too.</p>',
          quiz: { q: 'Which key is E♯?', options: ['F', 'The black key above E', 'E♭'], answer: 0, why: 'A half step above E is F, because there is no black key between them.' } },
      ],
    },
    {
      id: 'treble', title: 'Reading music: the treble clef', blurb: 'The staff, the treble clef, and reading notes from middle C up.', range: '60-83', song: 'mary',
      steps: [
        { text: '<p>Written music puts notes on a <b>staff</b>: five lines and the four spaces between them. Higher on the staff means higher in pitch. Each line and each space is one letter: from a line to the next space up is one step (C to D, D to E…).</p>',
          staff: { notes: 'C4 D4 E4 F4 G4 A4 B4 C5', labels: true },
          demo: [{ label: '▶ Play them', tune: 'C4 D4 E4 F4 G4 A4 B4 C5*2', bpm: 120 }] },
        { text: '<p>The <b>treble clef</b> at the start curls around the second line from the bottom and marks it as <b>G</b>, the G above middle C. That is why it is also called the G clef. Music for the right hand is usually written in it.</p>',
          staff: { notes: 'G4', labels: true }, mark: { notes: 'G4' } },
        { text: '<p>The five lines, bottom to top, are <b>E G B D F</b>: "Every Good Boy Does Fine".</p>',
          staff: { notes: 'E4 G4 B4 D5 F5', labels: true } },
        { text: '<p>The four spaces, bottom to top, spell <b>F A C E</b>.</p>',
          staff: { notes: 'F4 A4 C5 E5', labels: true } },
        { text: '<p><b>Middle C</b> sits just below the staff on its own short line, a <b>ledger line</b>. Ledger lines extend the staff up or down. D sits just under the bottom line.</p>',
          staff: { notes: 'C4 D4', labels: true } },
        { text: '<p>Now read without names. Each note is highlighted in turn; nothing is marked on the keyboard.</p>',
          task: { kind: 'seq', read: true, notes: 'E4 G4 B4 D5 F5', prompt: 'Play the notes on the lines.' } },
        { text: '<p>A tune you know: the start of Mary Had a Little Lamb, from the staff.</p>',
          task: { kind: 'seq', read: true, notes: 'E4 D4 C4 D4 E4 E4 E4', prompt: 'Read and play.' } },
        { text: '<p>Quick check.</p>',
          quiz: { q: 'On the treble staff, the bottom line is…', options: ['C', 'E', 'G'], answer: 1, why: 'Lines from the bottom: E G B D F.' } },
        { text: '<p>One more.</p>',
          quiz: { q: 'The second space from the bottom of the treble staff is…', options: ['A', 'C', 'G'], answer: 0, why: 'Spaces from the bottom spell F A C E.' } },
      ],
    },
    {
      id: 'bass', title: 'The bass clef and the grand staff', blurb: 'Reading low notes, and how piano music joins two staves.', range: '48-83', song: 'frere',
      steps: [
        { text: '<p>Low notes are written with the <b>bass clef</b>. Its two dots sit either side of the fourth line from the bottom and mark it as <b>F</b>, the F below middle C, so it is also called the F clef. The left hand usually reads this staff.</p>',
          staff: { notes: 'F3', clef: 'bass', labels: true }, mark: { notes: 'F3' } },
        { text: '<p>Bass clef lines, bottom to top: <b>G B D F A</b> ("Good Boys Do Fine Always"). Spaces: <b>A C E G</b> ("All Cows Eat Grass").</p>',
          staff: [{ notes: 'G2 B2 D3 F3 A3', clef: 'bass', labels: true }, { notes: 'A2 C3 E3 G3', clef: 'bass', labels: true }] },
        { text: '<p>Middle C is one ledger line <b>above</b> the bass staff, and one ledger line <b>below</b> the treble staff: the same key, written in either place. Piano music joins both staves with a brace: the <b>grand staff</b>.</p>',
          staff: [{ notes: 'C4', clef: 'treble', labels: true }, { notes: 'C4', clef: 'bass', labels: true }], mark: { notes: 'C4' } },
        { text: '<p>Read these from the bass staff.</p>',
          task: { kind: 'seq', read: true, clef: 'bass', notes: 'C3 E3 G3 C4', prompt: 'Play the notes on the bass staff.' } },
        { text: '<p>A <b>sharp</b> or <b>flat</b> is written just before the note, on the same line or space. It lasts until the next bar line.</p>',
          staff: { notes: 'F4 F#4 B4 Bb4', labels: true },
          task: { kind: 'seq', read: true, notes: 'F4 F#4 G4 Bb4 A4', prompt: 'Read and play, sharps and flats included.' } },
        { text: '<p>Quick check.</p>',
          quiz: { q: 'In the bass clef, the bottom line is…', options: ['E', 'G', 'F'], answer: 1, why: 'Bass clef lines from the bottom: G B D F A.' } },
        { text: '<p>Practise reading every day with <a href="practice.html">Read the staff</a> in Practice.</p>',
          quiz: { q: 'Middle C in the bass clef is…', options: ['One ledger line above the staff', 'On the bottom line', 'In the top space'], answer: 0, why: 'It sits between the two staves of the grand staff.' } },
      ],
    },
    {
      id: 'rhythm', title: 'Beats and rhythm', blurb: 'The beat, bars, and how long each kind of note lasts.', range: '60-83', song: 'ode',
      steps: [
        { text: '<p>Music moves to a steady <b>beat</b>, the pulse you tap your foot to. Beats are grouped into <b>bars</b> of 2, 3 or 4; the first beat of each bar is the strongest.</p>',
          demo: [{ label: '▶ 4 beats in a bar', tune: 'C5 C4 C4 C4 C5 C4 C4 C4 C5*4', bpm: 100 }, { label: '▶ 3 beats (a waltz)', tune: 'C5 C4 C4 C5 C4 C4 C5 C4 C4 C5*3', bpm: 120 }] },
        { text: '<p>Note lengths are counted in beats: a <b>whole note</b> lasts 4, a <b>half note</b> 2, a <b>quarter note</b> 1, and an <b>eighth note</b> half a beat. On the staff: a hollow head with no stem, a hollow head with a stem, a filled head with a stem, and a filled head with a flag.</p>',
          staff: { notes: 'C5*4 | E5*2 E5*2 | G4 G4 G4 G4 | C5/2 C5/2 C5/2 C5/2 C5/2 C5/2 C5/2 C5/2', time: '4/4' },
          demo: [{ label: '▶ Whole, halves, quarters, eighths', tune: 'C4*4 E4*2 E4*2 G4 G4 G4 G4 C5/2 C5/2 C5/2 C5/2 C5/2 C5/2 C5/2 C5/2 C5*4', bpm: 90 }] },
        { text: '<p>A <b>dot</b> adds half the length again: a dotted quarter note is 1½ beats, a dotted half note 3. A <b>rest</b> is a beat of silence. Listen to the dotted rhythm near the end of this line of Ode to Joy.</p>',
          staff: { notes: 'E4 E4 F4 G4 G4 F4 E4 D4 C4 C4 D4 E4 E4*1.5 D4/2 D4*2', time: '4/4' },
          demo: [{ label: '▶ Ode to Joy', tune: 'E4 E4 F4 G4 G4 F4 E4 D4 C4 C4 D4 E4 E4*1.5 D4/2 D4*2', bpm: 110 }] },
        { text: '<p>Quick check.</p>',
          quiz: { q: 'How many beats does a half note last?', options: ['1', '2', '4'], answer: 1, why: 'Half of a whole note (4 beats).' } },
        { text: '<p>One more.</p>',
          quiz: { q: 'How many eighth notes fit in one beat?', options: ['1', '2', '8'], answer: 1, why: 'An eighth note is half a beat.' } },
      ],
    },
    {
      id: 'beat', title: 'Keeping the beat', blurb: 'Play on the beat, count rests, and start together.', range: '60-83', song: 'buns',
      steps: [
        { text: '<p>Before playing, musicians count one bar out loud ("1, 2, 3, 4") so everyone starts together. That is the <b>count-in</b>: here you will hear four clicks, the first one higher, then you play.</p><p>Each box below is one note, one beat long. Press any key as each box lights up.</p>',
          task: { kind: 'rhythm', notes: 'C4 C4 C4 C4 | C4 C4 C4 C4', bpm: 80, prompt: 'Play on every beat: 8 notes.' } },
        { text: '<p>A <b>rest</b> is a beat of silence. You still count it, you just don\'t play. The dots are rests: play on beats 1 and 3, rest on 2 and 4.</p>',
          task: { kind: 'rhythm', notes: 'C4 r C4 r | C4 r C4 r', bpm: 80, prompt: 'Play on 1 and 3, rest on 2 and 4.' } },
        { text: '<p>Now the rest comes first: count "1" silently and come in on beat 2.</p>',
          task: { kind: 'rhythm', notes: 'r C4 C4 C4 | r C4 C4 C4', bpm: 80, prompt: 'Rest on 1, play on 2, 3 and 4.' } },
        { text: '<p>Quick check.</p>',
          quiz: { q: 'What do you do on a rest?', options: ['Count it, but don\'t play', 'Skip it and go straight on', 'Hold the last note'], answer: 0, why: 'A rest takes up time just like a note; the beat keeps going.' } },
        { text: '<p>Now with real notes: Hot Cross Buns. The third note of each bar lasts 2 beats, so its box is twice as wide. Use the marked keys this time.</p>',
          task: { kind: 'rhythm', notes: 'E4 D4 C4*2 | E4 D4 C4*2', bpm: 90, anyKey: false, prompt: 'Play E, D, C on the beat; hold each C for 2 beats.' } },
      ],
    },
    {
      id: 'lengths', title: 'Long and short notes', blurb: 'Half, whole and eighth notes, and counting "1 and 2 and".', range: '60-83', song: 'ode',
      steps: [
        { text: '<p>A <b>half note</b> lasts 2 beats and a <b>whole note</b> 4. Keep counting while you hold: "1-2" for a half note, "1-2-3-4" for a whole note. The next note comes only after the count.</p>',
          demo: [{ label: '▶ Quarter, half, whole', tune: 'C4 C4 C4 C4 C4*2 C4*2 C4*4', bpm: 90 }],
          task: { kind: 'rhythm', notes: 'C4*2 C4*2 | C4*4 | C4 C4 C4*2 | C4*4', bpm: 90, prompt: 'Press on each new note and hold the long ones while you count.' } },
        { text: '<p><b>Eighth notes</b> split a beat in two. Count "1 and 2 and 3 and 4 and": the numbers are the beats, each "and" is halfway between. Two eighths fill one beat.</p>',
          demo: [{ label: '▶ Quarters, then eighths', tune: 'C4 C4 C4 C4 C4/2 C4/2 C4/2 C4/2 C4/2 C4/2 C4*2', bpm: 80 }],
          task: { kind: 'rhythm', notes: 'C4 C4 C4/2 C4/2 C4 | C4/2 C4/2 C4/2 C4/2 C4*2', bpm: 70, prompt: 'The narrow boxes are eighth notes: two to a beat.' } },
        { text: '<p>Quick check.</p>',
          quiz: { q: 'How many beats is a whole note?', options: ['2', '3', '4'], answer: 2, why: 'It fills a whole bar of 4/4.' } },
        { text: '<p>Counting "1 and 2 and":</p>',
          quiz: { q: 'Two eighth notes start on beat 1. Where does the second one go?', options: ['On 1', 'On the "and" after 1', 'On 2'], answer: 1, why: 'The first eighth is on the beat, the second is halfway to the next beat.' } },
        { text: '<p>Put it together: the opening of Ode to Joy, with quarter notes and a half note at the end of each line.</p>',
          task: { kind: 'rhythm', notes: 'E4 E4 F4 G4 | G4 F4 E4 D4 | C4 C4 D4 E4 | E4 D4 D4*2', bpm: 100, anyKey: false, prompt: 'Play the marked keys in time.' } },
      ],
    },
    {
      id: 'meter', title: 'Dots, bars and pickups', blurb: 'Dotted rhythms, 3/4 and 6/8 time, and tunes that start before beat 1.', range: '60-83', song: 'amazing',
      steps: [
        { text: '<p>A <b>dotted quarter note</b> lasts 1½ beats. Followed by an eighth note (½ beat) it fills 2 beats with a long-short swing: press on "1", then on the "and" of 2.</p>',
          demo: [{ label: '▶ Long-short', tune: 'C4*1.5 C4/2 C4*1.5 C4/2 C4*1.5 C4/2 C4*2', bpm: 80 }],
          task: { kind: 'rhythm', notes: 'C4*1.5 C4/2 C4*1.5 C4/2 | C4*1.5 C4/2 C4*2', bpm: 80, prompt: 'Long-short, long-short, long-short, long.' } },
        { text: '<p>The <b>time signature</b> says how beats are grouped into bars. <b>4/4</b> has 4 beats a bar. <b>3/4</b> has 3: strong-weak-weak, like a waltz. <b>6/8</b> has six quick beats in two groups of three: ONE two three FOUR five six.</p>',
          demo: [{ label: '▶ 4/4', tune: 'C5 C4 C4 C4 C5 C4 C4 C4', bpm: 110 }, { label: '▶ 3/4', tune: 'C5 C4 C4 C5 C4 C4 C5 C4 C4', bpm: 120 }, { label: '▶ 6/8', tune: 'C5 C4 C4 G4 C4 C4 C5 C4 C4 G4 C4 C4', bpm: 200 }] },
        { text: '<p>Now in 3/4: the count-in is 3 clicks. A dotted half note fills the whole bar (3 beats). The <b>time signature</b> 3/4 is written at the start: 3 beats in a bar, each a quarter note.</p>',
          staff: { notes: 'C5*2 C5 C5*2 C5 C5 C5 C5 C5*3', time: '3/4' },
          task: { kind: 'rhythm', notes: 'C4*2 C4 | C4*2 C4 | C4 C4 C4 | C4*3', bpm: 100, count: 3, prompt: 'Play in 3/4: long-short, long-short, three short, one long.' } },
        { text: '<p>Some tunes start before beat 1 with a <b>pickup</b> (or upbeat). Amazing Grace starts on beat 3, so the strong first beat lands on "-MA-". After the count-in, count "1, 2" silently and come in on 3.</p>',
          task: { kind: 'rhythm', notes: 'r*2 D4 | G4*2 B4/2 G4/2 | B4*2 A4 | G4*2 E4 | D4*3', bpm: 90, count: 3, anyKey: false, prompt: 'Amazing Grace: wait 2 beats, then play the marked keys.' } },
        { text: '<p>Quick check.</p>',
          quiz: { q: 'How many beats are in a bar of 3/4?', options: ['2', '3', '4'], answer: 1, why: 'The top number is how many beats; the 4 means each beat is a quarter note.' } },
        { text: '<p>Notes that land between the beats instead of on them are <b>syncopated</b>: you will hear it in The Entertainer on the Songs page.</p>',
          quiz: { q: 'A dotted half note lasts…', options: ['2 beats', '3 beats', '1½ beats'], answer: 1, why: 'A half note (2) plus half again (1) is 3.' } },
      ],
    },
    {
      id: 'major', title: 'The major scale', blurb: 'The step pattern behind most songs, and the thumb-under move.', range: '60-83', song: 'twinkle',
      steps: [
        { text: '<p>A <b>scale</b> is a set of notes in order. The <b>major scale</b> has 7 notes and follows the step pattern <b>W W H W W W H</b> (whole, whole, half, whole, whole, whole, half).</p>',
          mark: { notes: 'C4 D4 E4 F4 G4 A4 B4 C5' },
          demo: [{ label: '▶ C major', tune: 'C4 D4 E4 F4 G4 A4 B4 C5*2', bpm: 150 }] },
        { text: '<p>Starting on C, the pattern lands on white keys only: its two half steps are E–F and B–C. That is why C major is the first key people learn.</p>',
          task: { kind: 'seq', notes: 'C4 D4 E4 F4 G4 A4 B4 C5', fingers: '1 2 3 1 2 3 4 5', prompt: 'Play C major. After E (finger 3), pass your thumb under to play F.' } },
        { text: '<p>The first note, the <b>tonic</b>, is home. A tune that stops anywhere else sounds unfinished. Listen to both:</p>',
          demo: [{ label: '▶ Stops on B', tune: 'C4 D4 E4 F4 G4 A4 B4*3', bpm: 150 }, { label: '▶ Ends on C', tune: 'C4 D4 E4 F4 G4 A4 B4 C5*3', bpm: 150 }] },
        { text: '<p>Quick check.</p>',
          quiz: { q: 'Which is the major scale\'s step pattern?', options: ['W W H W W W H', 'W H W W H W W', 'W W W H W W H'], answer: 0, why: 'W H W W H W W is the natural minor scale (see The minor scale).' } },
      ],
    },
    {
      id: 'keys', title: 'Keys and key signatures', blurb: 'Why G major has an F♯ and F major has a B♭.', range: '60-83', song: 'minuet',
      steps: [
        { text: '<p>Start the major pattern on G and you need one black key, <b>F♯</b>, to keep the half step between the 7th and 8th notes. Music built on this scale is <b>in G major</b>, and its <b>key signature</b> is one sharp.</p>',
          mark: { notes: 'G4 A4 B4 C5 D5 E5 F#5 G5' },
          demo: [{ label: '▶ G major', tune: 'G4 A4 B4 C5 D5 E5 F#5 G5*2', bpm: 150 }] },
        { text: '<p>Play it with the same fingering as C major.</p>',
          task: { kind: 'seq', notes: 'G4 A4 B4 C5 D5 E5 F#5 G5', fingers: '1 2 3 1 2 3 4 5', prompt: 'Play G major. Finger 4 plays the F♯.' } },
        { text: '<p>On the staff, the sharp is written once at the start, on the F line: the <b>key signature</b>. Every F in the piece is then F♯, without a sharp next to each one.</p>',
          staff: { notes: 'G4 A4 B4 C5 D5 E5 F#5 G5', key: 'G major', labels: true } },
        { text: '<p>F major needs a flat instead: <b>B♭</b>. Every scale uses each letter once, so it is B♭, not A♯: F major already has an A.</p>',
          mark: { notes: 'F4 G4 A4 Bb4 C5 D5 E5 F5' },
          task: { kind: 'seq', notes: 'F4 G4 A4 Bb4 C5 D5 E5 F5', fingers: '1 2 3 4 1 2 3 4', prompt: 'Play F major. Here the thumb passes under after B♭ (finger 4).' } },
        { text: '<p>Each key has its own set of sharps or flats. The <a href="circle.html">circle of fifths</a> shows them all.</p>',
          quiz: { q: 'Which note is sharp in G major?', options: ['C♯', 'F♯', 'G♯'], answer: 1, why: 'G A B C D E F♯ G: the F is raised to keep the last step a half step.' } },
        { text: '<p>One more.</p>',
          quiz: { q: 'Why does F major have B♭ and not A♯?', options: ['A♯ is not a real note', 'Each letter is used once, and A is already there', 'Flats sound lower than sharps'], answer: 1, why: 'B♭ and A♯ are the same key; the name follows the one-letter-each rule.' } },
      ],
    },
    {
      id: 'intervals', title: 'Intervals', blurb: 'Measuring the distance between two notes, and hearing it.', range: '60-83', song: 'twinkle',
      steps: [
        { text: '<p>An <b>interval</b> is the distance between two notes. Count the letters, including both ends: C up to E is C-D-E, three letters, so it is a <b>3rd</b>.</p>',
          mark: { notes: 'C4 E4' },
          demo: [{ label: '▶ C to E', tune: 'C4 E4*2', bpm: 100 }] },
        { text: '<p>Four to know by ear. Tap each one, then try singing it.</p>',
          demo: [{ label: '▶ 2nd', tune: 'C4 D4*2', bpm: 100 }, { label: '▶ 3rd', tune: 'C4 E4*2', bpm: 100 }, { label: '▶ 5th', tune: 'C4 G4*2', bpm: 100 }, { label: '▶ Octave', tune: 'C4 C5*2', bpm: 100 }] },
        { text: '<p>Twinkle Twinkle starts with a jump of a <b>5th</b> (C up to G). Play it.</p>',
          task: { kind: 'seq', notes: 'C4 C4 G4 G4 A4 A4 G4', prompt: 'Play the first line of Twinkle Twinkle.' } },
        { text: '<p>3rds come in two sizes. A <b>major 3rd</b> is 4 half steps (C–E); a <b>minor 3rd</b> is 3 (C–E♭). That one half step is what makes a chord sound bright or dark.</p>',
          demo: [{ label: '▶ Major 3rd', tune: 'C4+E4*2', bpm: 80 }, { label: '▶ Minor 3rd', tune: 'C4+Eb4*2', bpm: 80 }],
          quiz: { q: 'C up to G is a…', options: ['4th', '5th', '6th'], answer: 1, why: 'C D E F G: five letters.' } },
        { text: '<p>More on the <a href="intervals.html">Intervals</a> page, and you can drill them by ear in <a href="practice.html">Practice</a>.</p>',
          quiz: { q: 'D up to F is a…', options: ['2nd', '3rd', '4th'], answer: 1, why: 'D E F: three letters.' } },
      ],
    },
    {
      id: 'melody', title: 'Melody: steps, leaps and shape', blurb: 'How a tune moves: steps and leaps, its shape, and ideas that repeat.', range: '60-83', song: 'ode',
      steps: [
        { text: '<p>A <b>melody</b> is a line of single notes: the part you sing or hum. Most melodies move by <b>step</b>, to the next note of the scale, with an occasional <b>leap</b> that skips notes. Steps sound smooth; leaps stand out.</p>',
          demo: [{ label: '▶ All steps (Ode to Joy)', tune: 'E4 E4 F4 G4 G4 F4 E4 D4 C4 C4 D4 E4 E4*1.5 D4/2 D4*2', bpm: 120 }, { label: '▶ A leap (Twinkle)', tune: 'C4 C4 G4 G4 A4 A4 G4*2', bpm: 110 }] },
        { text: '<p>After a big leap, a melody usually steps back the other way, which balances it. Twinkle leaps up from C to G, then walks back down by step to C.</p>',
          task: { kind: 'seq', notes: 'C4 C4 G4 G4 A4 A4 G4 F4 F4 E4 E4 D4 D4 C4', prompt: 'Play the leap up, then the steps back down.' } },
        { text: '<p>The <b>contour</b> is a melody\'s shape. Going up builds energy; coming down relaxes. Many melodies climb to a high point and come back home, like an arch.</p>',
          demo: [{ label: '▶ Rising', tune: 'C4 D4 E4 G4 A4 C5*2', bpm: 120 }, { label: '▶ An arch', tune: 'C4 E4 G4 C5 A4 G4 E4 C4*2', bpm: 120 }],
          quiz: { q: 'Ode to Joy moves mostly by…', options: ['Steps', 'Leaps'], answer: 0, why: 'Nearly every note is the next note of the scale, up or down.' } },
        { text: '<p>A <b>motif</b> is a short idea that comes back, which makes a tune easy to remember. Frère Jacques plays every idea twice. A <b>sequence</b> repeats a motif starting on a different note.</p>',
          demo: [{ label: '▶ Motifs, twice (Frère Jacques)', tune: 'C4 D4 E4 C4 C4 D4 E4 C4 E4 F4 G4*2 E4 F4 G4*2', bpm: 120 }, { label: '▶ A sequence', tune: 'C4 D4 E4*2 D4 E4 F4*2 E4 F4 G4*2', bpm: 120 }],
          quiz: { q: 'A motif repeated starting on a higher note is…', options: ['A sequence', 'A cadence', 'An octave'], answer: 0, why: 'Same shape, new starting note.' } },
        { text: '<p>Play a sequence: the same three-note idea, starting one step higher each time.</p>',
          task: { kind: 'seq', notes: 'C4 D4 E4 D4 E4 F4 E4 F4 G4', fingers: '1 2 3 2 3 4 3 4 5', prompt: 'C D E, then D E F, then E F G.' } },
      ],
    },
    {
      id: 'chords', title: 'Chords', blurb: 'Triads: major and minor chords from stacked 3rds.', range: '60-83', song: 'saints',
      steps: [
        { text: '<p>A <b>chord</b> is three or more notes played together. The basic chord, a <b>triad</b>, is a root note plus the 3rd and 5th above it: on white keys, skip a key each time. C–E–G is <b>C major</b>.</p>',
          mark: { notes: 'C4 E4 G4' },
          demo: [{ label: '▶ Together', tune: 'C4+E4+G4*3', bpm: 80 }, { label: '▶ One at a time', tune: 'C4 E4 G4 C4+E4+G4*2', bpm: 120 }] },
        { text: '<p>Use fingers 1, 3 and 5. (On a computer you can hold <kbd>A</kbd> <kbd>D</kbd> <kbd>G</kbd> together.)</p>',
          task: { kind: 'seq', notes: 'C4 E4 G4', fingers: '1 3 5', prompt: 'Play C, E, G.' } },
        { text: '<p><b>Major</b> chords have a major 3rd at the bottom (4 half steps) and sound bright. <b>Minor</b> chords have a minor 3rd (3 half steps) and sound darker. Same root and 5th, one note different:</p>',
          demo: [{ label: '▶ C major', tune: 'C4+E4+G4*2', bpm: 80 }, { label: '▶ C minor', tune: 'C4+Eb4+G4*2', bpm: 80 }, { label: '▶ A minor', tune: 'A4+C5+E5*2', bpm: 80 }] },
        { text: '<p>A minor (A–C–E) is all white keys.</p>',
          task: { kind: 'seq', notes: 'A4 C5 E5', fingers: '1 3 5', prompt: 'Play A minor: A, C, E.' } },
        { text: '<p>Quick check.</p>',
          quiz: { q: 'Which notes make a G major chord?', options: ['G B D', 'G C E', 'G A B'], answer: 0, why: 'Root G, skip A to B (the 3rd), skip C to D (the 5th).' } },
        { text: '<p>Explore every chord on the <a href="chords.html">Chords</a> page.</p>',
          quiz: { q: 'D–F–A is…', options: ['Major', 'Minor'], answer: 1, why: 'D to F is 3 half steps: a minor 3rd.' } },
      ],
    },
    {
      id: 'minor', title: 'The minor scale', blurb: 'The darker scale, and its link to the major one.', range: '60-83', song: 'elise',
      steps: [
        { text: '<p>The <b>natural minor scale</b> follows W H W W H W W. A minor uses only white keys: A B C D E F G A.</p>',
          mark: { notes: 'A4 B4 C5 D5 E5 F5 G5 A5' },
          demo: [{ label: '▶ A minor', tune: 'A4 B4 C5 D5 E5 F5 G5 A5*2', bpm: 150 }] },
        { text: '<p>A minor and C major share every note: A minor is the <b>relative minor</b> of C major. What changes is which note feels like home.</p>',
          demo: [{ label: '▶ Home on C', tune: 'E4 D4 C4 D4 E4 G4 E4 C4*3', bpm: 130 }, { label: '▶ Home on A', tune: 'C5 B4 A4 B4 C5 E5 C5 A4*3', bpm: 130 }] },
        { text: '<p>Same fingering as C major.</p>',
          task: { kind: 'seq', notes: 'A4 B4 C5 D5 E5 F5 G5 A5', fingers: '1 2 3 1 2 3 4 5', prompt: 'Play A natural minor.' } },
        { text: '<p>Minor tunes often raise the 7th note (G♯ in A minor) so it pulls harder back to the tonic: that is the <b>harmonic minor</b>. Für Elise also borrows a D♯ to lean on the E:</p>',
          demo: [{ label: '▶ Für Elise', tune: 'E5 D#5 E5 D#5 E5 B4 D5 C5 A4*2 r C4 E4 A4 B4*2 r E4 G#4 B4 C5*2', bpm: 150 }],
          quiz: { q: 'The relative minor of C major is…', options: ['C minor', 'A minor', 'E minor'], answer: 1, why: 'A minor uses the same notes as C major, starting on A (the 6th note).' } },
      ],
    },
    {
      id: 'progressions', title: 'Chords in a key', blurb: 'I, IV and V: the three chords behind countless songs.', range: '60-83', song: 'jingle',
      steps: [
        { text: '<p>Build a triad on each note of a scale, using only notes from that scale, and you get the key\'s chords. They are numbered with Roman numerals. In C major, <b>I</b> is C, <b>IV</b> is F and <b>V</b> is G.</p>',
          demo: [{ label: '▶ All seven', tune: 'C4+E4+G4*2 D4+F4+A4*2 E4+G4+B4*2 F4+A4+C5*2 G4+B4+D5*2 A4+C5+E5*2 B4+D5+F5*2 C5+E5+G5*3', bpm: 130 }] },
        { text: '<p>I, IV and V are the major ones, and they do most of the work: many songs use only these three. V pulls strongly back to I.</p>',
          demo: [{ label: '▶ I – IV – V – I', tune: 'C4+E4+G4*2 F4+A4+C5*2 G4+B4+D5*2 C4+E4+G4*4', bpm: 90 }] },
        { text: '<p>Play the three chords one note at a time.</p>',
          task: { kind: 'seq', notes: 'C4 E4 G4 F4 A4 C5 G4 B4 D5', fingers: '1 3 5 1 3 5 1 3 5', prompt: 'Play C–E–G, F–A–C, G–B–D.' } },
        { text: '<p>ii, iii and vi are minor (small letters), and vii° is diminished. vi is the relative minor: A minor in C major.</p>',
          quiz: { q: 'In C major, which chord is V?', options: ['F major', 'G major', 'A minor'], answer: 1, why: 'Count up the scale: C(I) D(ii) E(iii) F(IV) G(V).' } },
        { text: '<p>See the chords in every key on the <a href="scales.html">Scales</a> and <a href="circle.html">Circle of fifths</a> pages.</p>',
          quiz: { q: 'In G major, which chord is IV?', options: ['C major', 'D major', 'E minor'], answer: 0, why: 'G(I) A(ii) B(iii) C(IV) D(V).' } },
      ],
    },
    {
      id: 'phrases', title: 'Phrases and endings', blurb: 'Question and answer phrases, and the notes that sound like home.', range: '60-83', song: 'mary',
      steps: [
        { text: '<p>Melodies come in <b>phrases</b>, like sentences: a few bars, then a breath. Often two phrases pair up as a <b>question and answer</b>: the first stops up in the air, the second comes home. Mary Had a Little Lamb does exactly this.</p>',
          demo: [{ label: '▶ Question', tune: 'E4 D4 C4 D4 E4 E4 E4*2 D4 D4 D4*2 E4 G4 G4*2', bpm: 120 }, { label: '▶ Answer', tune: 'E4 D4 C4 D4 E4 E4 E4 E4 D4 D4 E4 D4 C4*4', bpm: 120 }] },
        { text: '<p>A phrase that ends on the tonic sounds <b>closed</b>, finished. One that ends on another note, often the 2nd or the 5th, sounds <b>open</b> and wants to go on. These phrase endings are called <b>cadences</b>. Listen to two endings of Ode to Joy:</p>',
          demo: [{ label: '▶ Ending A', tune: 'C4 C4 D4 E4 D4*1.5 C4/2 C4*2', bpm: 110 }, { label: '▶ Ending B', tune: 'C4 C4 D4 E4 E4*1.5 D4/2 D4*2', bpm: 110 }],
          quiz: { q: 'Which ending sounds finished?', options: ['Ending A', 'Ending B'], answer: 0, why: 'A lands on C, the tonic. B stops on D, the 2nd: a question waiting for an answer.' } },
        { text: '<p>In C major the notes of the C chord, <b>C, E and G</b>, sound stable. The others are restless and lean toward a neighbour. The strongest pull is the <b>leading note</b> B, which wants to rise to C.</p>',
          mark: { notes: 'C4 E4 G4 C5' },
          demo: [{ label: '▶ B wants C…', tune: 'C4 D4 E4 F4 G4 A4 B4*3', bpm: 150 }, { label: '▶ …and gets it', tune: 'G4 A4 B4 C5*3', bpm: 150 }],
          quiz: { q: 'Which notes sound most at rest in C major?', options: ['C, E and G', 'B, D and F', 'D, F and A'], answer: 0, why: 'They are the notes of the tonic chord, C major.' } },
        { text: '<p>Now play the answer phrase of Mary Had a Little Lamb and feel it land on home.</p>',
          task: { kind: 'seq', notes: 'E4 D4 C4 D4 E4 E4 E4 E4 D4 D4 E4 D4 C4', fingers: '3 2 1 2 3 3 3 3 2 2 3 2 1', prompt: 'Play the answer, ending on C.' } },
        { text: '<p>Listen for questions and answers in the songs: Mary, Twinkle and Ode to Joy all use them.</p>',
          quiz: { q: 'In C major, a phrase that ends on G usually sounds…', options: ['Open, like a question', 'Closed and finished'], answer: 0, why: 'G is the 5th: it wants to come back to C.' } },
      ],
    },
  ];

  // ---------- tunes (all traditional or long out of copyright) ----------
  // LEVELS order is the order the songs page groups them in.
  const LEVELS = ['First tunes', 'Easy', 'Medium', 'Hard'];
  const TUNES = [
    { id: 'buns', title: 'Hot Cross Buns', by: 'Traditional', level: 'First tunes', key: 'C major', time: '4/4', unit: 1, pickup: 0, bpm: 100, hand: 'C4',
      about: 'Just three notes, E, D and C, stepping down to the tonic. The quick middle part is eighth notes: two to a beat.',
      notes: 'E4 D4 C4*2 | E4 D4 C4*2 | C4/2 C4/2 C4/2 C4/2 D4/2 D4/2 D4/2 D4/2 | E4 D4 C4*2',
      chords: 'C*1 G7*1 C*2 C*1 G7*1 C*2 C*2 G7*2 C*1 G7*1 C*2' },
    { id: 'mary', title: 'Mary Had a Little Lamb', by: 'Traditional', level: 'First tunes', key: 'C major', time: '4/4', unit: 1, pickup: 0, bpm: 100, hand: 'C4',
      about: 'Only four notes: C, D, E and G, all in C position. It ends on C, the tonic, so it sounds finished.',
      notes: 'E4 D4 C4 D4 E4 E4 E4*2 | D4 D4 D4*2 E4 G4 G4*2 | E4 D4 C4 D4 E4 E4 E4 E4 | D4 D4 E4 D4 C4*4',
      chords: 'C*4 C*4 G7*4 C*4 C*4 C*4 G7*4 C*4' },
    { id: 'twinkle', title: 'Twinkle Twinkle Little Star', by: 'Traditional (French)', level: 'First tunes', key: 'C major', time: '4/4', unit: 1, pickup: 0, bpm: 100,
      about: 'Opens with a jump of a 5th (C up to G), then steps down the C major scale back to C.',
      notes: 'C4 C4 G4 G4 A4 A4 G4*2 | F4 F4 E4 E4 D4 D4 C4*2 | G4 G4 F4 F4 E4 E4 D4*2 | G4 G4 F4 F4 E4 E4 D4*2 | C4 C4 G4 G4 A4 A4 G4*2 | F4 F4 E4 E4 D4 D4 C4*2',
      chords: 'C*4 F*2 C*2 F*2 C*2 G7*2 C*2 C*2 F*2 C*2 G7*2 C*2 F*2 C*2 G7*2 C*4 F*2 C*2 F*2 C*2 G7*2 C*2' },
    { id: 'ode', title: 'Ode to Joy', by: 'Beethoven, Symphony No. 9, 1824', level: 'First tunes', key: 'C major', time: '4/4', unit: 1, pickup: 0, bpm: 110, hand: 'C4',
      about: 'Almost every note is a step to a neighbouring key, all inside C position. Watch the dotted rhythm at the end of each line.',
      notes: 'E4 E4 F4 G4 G4 F4 E4 D4 | C4 C4 D4 E4 E4*1.5 D4/2 D4*2 | E4 E4 F4 G4 G4 F4 E4 D4 | C4 C4 D4 E4 D4*1.5 C4/2 C4*2',
      chords: 'C*4 G7*4 C*4 C*2 G7*2 C*4 G7*4 C*4 G7*2 C*2' },
    { id: 'frere', title: 'Frère Jacques', by: 'Traditional (French)', level: 'First tunes', key: 'C major', time: '4/4', unit: 1, pickup: 0, bpm: 110,
      about: 'A round: each phrase is played twice. The last phrase drops from C to the G below and back, the V–I pull you hear at the end of many songs.',
      notes: 'C4 D4 E4 C4 C4 D4 E4 C4 | E4 F4 G4*2 E4 F4 G4*2 | G4/2 A4/2 G4/2 F4/2 E4 C4 G4/2 A4/2 G4/2 F4/2 E4 C4 | C4 G3 C4*2 C4 G3 C4*2',
      chords: 'C*24 C*1 G*1 C*2 C*1 G*1 C*2' },
    { id: 'jingle', title: 'Jingle Bells (chorus)', by: 'James Lord Pierpont, 1857', level: 'Easy', key: 'C major', time: '4/4', unit: 1, pickup: 0, bpm: 140, hand: 'C4',
      about: 'All in C position. The harmony underneath is just I, IV and V (C, F and G chords).',
      notes: 'E4 E4 E4*2 E4 E4 E4*2 | E4 G4 C4*1.5 D4/2 E4*4 | F4 F4 F4*1.5 F4/2 F4 E4 E4 E4/2 E4/2 | E4 D4 D4 E4 D4*2 G4*2 | E4 E4 E4*2 E4 E4 E4*2 | E4 G4 C4*1.5 D4/2 E4*4 | F4 F4 F4*1.5 F4/2 F4 E4 E4 E4/2 E4/2 | G4 G4 F4 D4 C4*4',
      chords: 'C*16 F*4 C*4 D7*4 G7*4 C*16 F*4 C*4 G7*4 C*4' },
    { id: 'row', title: 'Row, Row, Row Your Boat', by: 'Traditional', level: 'Easy', key: 'C major', time: '6/8', unit: 0.5, pickup: 0, bpm: 160,
      about: 'In 6/8: two groups of three in each bar. The "merrily" line walks down the C major chord: C, G, E, C.',
      notes: 'C4*3 C4*3 | C4*2 D4 E4*3 | E4*2 D4 E4*2 F4 G4*6 | C5 C5 C5 G4 G4 G4 E4 E4 E4 C4 C4 C4 | G4*2 F4 E4*2 D4 C4*6',
      chords: 'C*36 G7*6 C*6' },
    { id: 'saints', title: 'When the Saints Go Marching In', by: 'Traditional (spiritual)', level: 'Easy', key: 'C major', time: '4/4', unit: 1, pickup: 3, bpm: 150, hand: 'C4',
      about: 'Each phrase starts by climbing the notes of the C major chord (C, E, then up to G). All in C position.',
      notes: 'C4 E4 F4 G4*4 | r C4 E4 F4 G4*4 | r C4 E4 F4 G4*2 E4*2 C4*2 E4*2 D4*4 | r E4 E4 D4 C4*3 C4 E4*2 G4*2 G4 F4*3 | r*2 E4 F4 G4*2 E4*2 C4*2 D4*2 C4*4',
      chords: 'N*3 C*24 G7*8 C*4 C7*4 F*8 C*4 C*2 G7*2 C*4' },
    { id: 'amazing', title: 'Amazing Grace', by: 'John Newton, 1779 (tune: New Britain)', level: 'Medium', key: 'G major', time: '3/4', unit: 1, pickup: 1, bpm: 90,
      about: 'In G major, three beats to a bar. It is built almost entirely from the major pentatonic scale (G A B D E), which is why it sounds so open.',
      notes: 'D4 | G4*2 B4/2 G4/2 B4*2 A4 G4*2 E4 D4*2 D4 | G4*2 B4/2 G4/2 B4*2 A4 D5*3 | D5*2 B4 D5*1.5 B4/2 D5/2 B4/2 G4*2 D4 E4*1.5 G4/2 G4/2 E4/2 D4*2 D4 | G4*2 B4/2 G4/2 B4*2 A4 G4*3',
      chords: 'N*1 G*6 C*3 G*3 G*6 D*6 G*6 C*3 G*3 G*3 G*2 D7*1 G*3' },
    { id: 'minuet', title: 'Minuet in G', by: 'Christian Petzold, 1725 (long credited to Bach)', level: 'Medium', key: 'G major', time: '3/4', unit: 1, pickup: 0, bpm: 100,
      about: 'A dance in 3/4 in G major: look for the F♯s. Much of it runs up and down the G major scale in eighth notes.',
      notes: 'D5 G4/2 A4/2 B4/2 C5/2 D5 G4 G4 | E5 C5/2 D5/2 E5/2 F#5/2 G5 G4 G4 | C5 D5/2 C5/2 B4/2 A4/2 B4 C5/2 B4/2 A4/2 G4/2 | F#4 G4/2 A4/2 B4/2 G4/2 A4*3 | D5 G4/2 A4/2 B4/2 C5/2 D5 G4 G4 | E5 C5/2 D5/2 E5/2 F#5/2 G5 G4 G4 | C5 D5/2 C5/2 B4/2 A4/2 B4 C5/2 B4/2 A4/2 G4/2 | A4 B4/2 A4/2 G4/2 F#4/2 G4*3',
      chords: 'G*6 C*3 G*3 Am*3 G*3 D*6 G*6 C*3 G*3 Am*3 G*3 D7*3 G*3' },
    { id: 'elise', title: 'Für Elise (opening)', by: 'Beethoven, 1810', level: 'Hard', key: 'A minor', time: '3/8', unit: 0.25, pickup: 2, bpm: 150, extra: ['D#', 'G#'],
      about: 'In A minor. The famous rocking E–D♯ leans on the 5th of the key; G♯ is the raised 7th of the harmonic minor, pulling up to A. Right hand only.',
      notes: 'E5 D#5 E5 D#5 E5 B4 D5 C5 A4*2 r | C4 E4 A4 B4*2 r | E4 G#4 B4 C5*2 r | E4 E5 D#5 E5 D#5 E5 B4 D5 C5 A4*2 r | C4 E4 A4 B4*2 r | E4 C5 B4 A4*6',
      chords: 'N*8 Am*6 E*6 Am*3 N*9 Am*6 E*6 Am*6' },
    { id: 'london', title: 'London Bridge', by: 'Traditional', level: 'First tunes', key: 'C major', time: '4/4', unit: 1, pickup: 0, bpm: 110,
      about: 'Mostly steps up and down around G, the 5th of C major, before falling home to C at the end.',
      notes: 'G4*1.5 A4/2 G4 F4 E4 F4 G4*2 | D4 E4 F4*2 E4 F4 G4*2 | G4*1.5 A4/2 G4 F4 E4 F4 G4*2 | D4*2 G4*2 E4 C4*3',
      chords: 'C*8 G7*4 C*4 C*8 G7*4 C*4' },
    { id: 'yankee', title: 'Yankee Doodle', by: 'Traditional, 1700s', level: 'Easy', key: 'C major', time: '4/4', unit: 1, pickup: 0, bpm: 130,
      about: 'Quick steps around C, with drops to the G and B below middle C. The last line climbs G A B C: the leading note B pulling up to the tonic.',
      notes: 'C4 C4 D4 E4 C4 E4 D4 G3 | C4 C4 D4 E4 C4*2 B3*2 | C4 C4 D4 E4 F4 E4 D4 C4 | B3 G3 A3 B3 C4*2 C4*2',
      chords: 'C*4 C*2 G7*2 C*4 C*2 G7*2 C*4 F*4 G7*4 C*4' },
    { id: 'macdonald', title: 'Old MacDonald Had a Farm', by: 'Traditional', level: 'Easy', key: 'G major', time: '4/4', unit: 1, pickup: 0, bpm: 120,
      about: 'In G major. "E-I-E-I-O" walks down the scale B A G, landing on the tonic.',
      notes: 'G4 G4 G4 D4 E4 E4 D4*2 | B4 B4 A4 A4 G4*3 D4 | G4 G4 G4 D4 E4 E4 D4*2 | B4 B4 A4 A4 G4*4',
      chords: 'G*4 C*2 G*2 G*2 D7*2 G*4 G*4 C*2 G*2 G*2 D7*2 G*4' },
    { id: 'goinghome', title: 'Largo ("Goin\' Home")', by: 'Dvořák, New World Symphony, 1893', level: 'Easy', key: 'C major', time: '4/4', unit: 1, pickup: 0, bpm: 70,
      about: 'Uses only the major pentatonic notes C D E G. Slow, with a dotted rhythm at the start of each bar.',
      notes: 'E4*1.5 G4/2 G4*2 E4*1.5 D4/2 C4*2 | D4*1.5 E4/2 G4*1.5 E4/2 D4*4 | E4*1.5 G4/2 G4*2 E4*1.5 D4/2 C4*2 | D4 E4 D4*1.5 C4/2 C4*4',
      chords: 'C*8 G*8 C*8 G7*4 C*4' },
    { id: 'susanna', title: 'Oh! Susanna', by: 'Stephen Foster, 1848', level: 'Medium', key: 'C major', time: '4/4', unit: 1, pickup: 1, bpm: 120,
      about: 'Starts with a pickup (C D) before the first full bar. The chorus jumps up to F and A, the IV chord, for contrast.',
      notes: 'C4/2 D4/2 E4 G4 G4*1.5 A4/2 G4 E4 C4*1.5 D4/2 | E4 E4 D4 C4 D4*3 C4/2 D4/2 | E4 G4 G4*1.5 A4/2 G4 E4 C4*1.5 D4/2 | E4 E4 D4 D4 C4*3 r | F4*2 F4*2 A4 A4*2 A4 | G4 G4 E4 C4 D4*3 C4/2 D4/2 | E4 G4 G4*1.5 A4/2 G4 E4 C4*1.5 D4/2 | E4 E4 D4 D4 C4*4',
      chords: 'N*1 C*12 G7*4 C*8 C*2 G7*2 C*4 F*8 C*4 G7*4 C*8 C*2 G7*2 C*4' },
    { id: 'auld', title: 'Auld Lang Syne', by: 'Traditional Scottish, words Robert Burns, 1788', level: 'Medium', key: 'F major', time: '4/4', unit: 1, pickup: 1, bpm: 90,
      about: 'In F major, built on the pentatonic scale F G A C D. Every line has the same dotted rhythm: long-short, then two even notes.',
      notes: 'C4 | F4*1.5 E4/2 F4 A4 G4*1.5 F4/2 G4 A4 | F4*1.5 F4/2 A4 C5 D5*3 D5 | C5*1.5 A4/2 A4 F4 G4*1.5 F4/2 G4 A4 | F4*1.5 D4/2 D4 C4 F4*4',
      chords: 'N*1 F*4 C7*4 F*4 Bb*4 F*4 C7*4 Bb*3 C7*1 F*4' },
    { id: 'lullaby', title: 'Lullaby (Wiegenlied)', by: 'Brahms, 1868', level: 'Medium', key: 'C major', time: '3/4', unit: 1, pickup: 1, bpm: 100,
      about: 'A gentle 3/4. The second half reaches up to the leading note B and settles on C.',
      notes: 'E4/2 E4/2 G4*1.5 E4/2 E4 G4*2 | E4/2 G4/2 C5 B4*1.5 A4/2 A4 G4 | D4/2 E4/2 F4 D4 D4/2 E4/2 F4*2 | D4/2 F4/2 B4/2 A4/2 G4 B4 C5*3',
      chords: 'N*1 C*9 C*2 G7*1 G7*9 C*3' },
    { id: 'silentnight', title: 'Silent Night', by: 'Franz Gruber, 1818', level: 'Medium', key: 'C major', time: '6/8', unit: 0.5, pickup: 0, bpm: 150,
      about: 'Counted in 6/8, one beat per eighth note. The last line climbs to F and comes down the C major chord (C G E) to the tonic.',
      notes: 'G4*1.5 A4/2 G4 E4*3 | G4*1.5 A4/2 G4 E4*3 | D5*2 D5 B4*3 C5*2 C5 G4*3 | A4*2 A4 C5*1.5 B4/2 A4 G4*1.5 A4/2 G4 E4*3 | A4*2 A4 C5*1.5 B4/2 A4 G4*1.5 A4/2 G4 E4*3 | D5*2 D5 F5*1.5 D5/2 B4 C5*3 E5*3 | C5*1.5 G4/2 E4 G4*1.5 F4/2 D4 C4*6',
      chords: 'C*12 G7*6 C*6 F*6 C*6 F*6 C*6 G7*6 C*6 C*3 G7*3 C*6' },
    { id: 'greensleeves', title: 'Greensleeves', by: 'Traditional English, 1500s', level: 'Medium', key: 'A minor', time: '3/4', unit: 1, pickup: 1, bpm: 120, extra: ['F#', 'G#'],
      about: 'In A minor, with the raised 6th and 7th (F♯, G♯) of the melodic minor on the way up to A. Long-short rhythms throughout.',
      notes: 'A4 | C5*2 D5 E5*1.5 F#5/2 E5 | D5*2 B4 G4*1.5 A4/2 B4 | C5*2 A4 A4*1.5 G#4/2 A4 | B4*2 G#4 E4*2 A4 | C5*2 D5 E5*1.5 F#5/2 E5 | D5*2 B4 G4*1.5 A4/2 B4 | C5*1.5 B4/2 A4 G#4*1.5 F#4/2 G#4 | A4*3 A4*2 r | G5*3 G5*1.5 F#5/2 E5 | D5*2 B4 G4*1.5 A4/2 B4 | C5*2 A4 A4*1.5 G#4/2 A4 | B4*2 G#4 E4*3 | G5*3 G5*1.5 F#5/2 E5 | D5*2 B4 G4*1.5 A4/2 B4 | C5*1.5 B4/2 A4 G#4*1.5 F#4/2 G#4 | A4*3 A4*3',
      chords: 'N*1 Am*6 G*6 Am*6 E*6 Am*6 G*6 Am*3 E*3 Am*6 C*6 G*6 Am*6 E*6 C*6 G*6 Am*3 E*3 Am*6' },
    { id: 'prelude', title: 'Prelude in C (opening)', by: 'J. S. Bach, 1722', level: 'Hard', key: 'C major', time: '4/4', unit: 0.5, pickup: 0, bpm: 66,
      about: 'Every bar is one chord broken into a pattern, played twice: C major, D minor 7 over C, G7 over B, C major. Both hands\' notes in one line, so the low notes come first.',
      notes: 'C4/2 E4/2 G4/2 C5/2 E5/2 G4/2 C5/2 E5/2 C4/2 E4/2 G4/2 C5/2 E5/2 G4/2 C5/2 E5/2 | C4/2 D4/2 A4/2 D5/2 F5/2 A4/2 D5/2 F5/2 C4/2 D4/2 A4/2 D5/2 F5/2 A4/2 D5/2 F5/2 | B3/2 D4/2 G4/2 D5/2 F5/2 G4/2 D5/2 F5/2 B3/2 D4/2 G4/2 D5/2 F5/2 G4/2 D5/2 F5/2 | C4/2 E4/2 G4/2 C5/2 E5/2 G4/2 C5/2 E5/2 C4/2 E4/2 G4/2 C5/2 E5/2 G4/2 C5/2 E5/2',
      chords: 'C*8 Dm7*8 G7*8 C*8' },
    { id: 'entertainer', title: 'The Entertainer (main theme)', by: 'Scott Joplin, 1902', level: 'Hard', key: 'C major', time: '2/4', unit: 0.5, pickup: 1, bpm: 150, extra: ['D#', 'F#'],
      about: 'Ragtime: the melody lands just before the beat (syncopation). D♯ is a chromatic passing note leading into E. Played an octave lower than written.',
      notes: 'D4/2 D#4/2 E4/2 C5 E4/2 C5 E4/2 C5*3 | C5/2 D5/2 D#5/2 E5/2 C5/2 D5/2 E5 B4/2 D5 C5*3 | D4/2 D#4/2 E4/2 C5 E4/2 C5 E4/2 C5*3.5 | A4/2 G4/2 F#4/2 A4/2 C5/2 E5 D5/2 C5/2 A4/2 D5*3 | D4/2 D#4/2 E4/2 C5 E4/2 C5 E4/2 C5*3 | C5/2 D5/2 D#5/2 E5/2 C5/2 D5/2 E5 B4/2 D5 C5*4',
      chords: 'N*1 C*8 C*2 G7*2 C*4 C*8 D7*4 G*4 C*8 C*2 G7*2 C*4' },
    { id: 'turkish', title: 'Turkish March (opening)', by: 'Mozart, Piano Sonata K. 331, 1783', level: 'Hard', key: 'A minor', time: '2/4', unit: 0.5, pickup: 2, bpm: 110, extra: ['D#', 'G#'],
      about: 'Fast turns around each note: below, on, below again, then a leap up. G♯ and D♯ are half steps leading into A and E. Played an octave lower than written.',
      notes: 'B3/2 A3/2 G#3/2 A3/2 C4 r | D4/2 C4/2 B3/2 C4/2 E4 r | F4/2 E4/2 D#4/2 E4/2 B4/2 A4/2 G#4/2 A4/2 B4/2 A4/2 G#4/2 A4/2 C5*4',
      chords: 'N*2 Am*16' },
  ];

  const api = { LESSONS, LEVELS, TUNES, parseTune, parseChords, voicing, rangeFor, fingerFor };
  if (typeof window !== 'undefined') window.MTLearn = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})();
