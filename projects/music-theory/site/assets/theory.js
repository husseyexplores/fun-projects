/* Music theory: note spelling, intervals, scales, chords, keys, drills and spaced repetition.
 * No DOM. Loads in the browser (window.Theory) and in Node (module.exports).
 *
 * A note is { letter, acc, oct }: letter 0..6 = C D E F G A B, acc = sharps (+) or flats (-),
 * oct = written octave (C4 = middle C = MIDI 60). Spelling always comes from letters: an interval
 * moves the letter by its number and fixes the pitch with accidentals, so F# major gets E#, not F.
 */
(() => {
  'use strict';

  const LETTERS = 'CDEFGAB';
  const NATURAL = [0, 2, 4, 5, 7, 9, 11];
  const mod = (n, m) => ((n % m) + m) % m;

  // ---------- notes ----------

  function note(letter, acc = 0, oct = 4) { return { letter, acc, oct }; }

  // "F#", "Bb4", "C##", "Ebb", "E#3", also ♯ ♭ x
  function parse(s) {
    const m = /^([A-Ga-g])((?:#|♯|x|b|♭)*)(-?\d+)?$/.exec(String(s).trim());
    if (!m) throw new Error('Not a note: ' + s);
    let acc = 0;
    for (const ch of m[2]) acc += ch === 'x' ? 2 : ch === '#' || ch === '♯' ? 1 : -1;
    return note(LETTERS.indexOf(m[1].toUpperCase()), acc, m[3] == null ? 4 : Number(m[3]));
  }

  const midi = (n) => 12 * (n.oct + 1) + NATURAL[n.letter] + n.acc;
  const pc = (n) => mod(NATURAL[n.letter] + n.acc, 12);

  function accText(acc, unicode) {
    if (acc > 0) return (unicode ? '♯' : '#').repeat(acc);
    if (acc < 0) return (unicode ? '♭' : 'b').repeat(-acc);
    return '';
  }
  // name(n) → "F#", name(n, { unicode: true }) → "F♯", { octave: true } → "F#4"
  function name(n, opts = {}) {
    return LETTERS[n.letter] + accText(n.acc, opts.unicode) + (opts.octave ? n.oct : '');
  }
  const label = (n) => name(n, { unicode: true });
  const same = (a, b) => a.letter === b.letter && a.acc === b.acc;

  // Default names for a bare pitch (free play, no key): C C♯ D E♭ E F F♯ G A♭ A B♭ B
  const PLAIN = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'];
  function fromMidi(m, names = PLAIN) {
    const n = parse(names[mod(m, 12)]);
    n.oct = Math.floor(m / 12) - 1;
    n.oct += Math.round((m - midi(n)) / 12); // B#, Cb cross octave lines
    return n;
  }

  // ---------- intervals ----------

  // steps = letter steps (number - 1), semis = semitones
  const INTERVALS = {};
  const IV_NAMES = { P: 'Perfect', M: 'Major', m: 'Minor', A: 'Augmented', d: 'Diminished' };
  const ORD = ['', 'unison', '2nd', '3rd', '4th', '5th', '6th', '7th', 'octave'];
  [
    ['P1', 0, 0], ['A1', 0, 1], ['d2', 1, 0], ['m2', 1, 1], ['M2', 1, 2], ['A2', 1, 3],
    ['d3', 2, 2], ['m3', 2, 3], ['M3', 2, 4], ['A3', 2, 5], ['d4', 3, 4], ['P4', 3, 5], ['A4', 3, 6],
    ['d5', 4, 6], ['P5', 4, 7], ['A5', 4, 8], ['d6', 5, 7], ['m6', 5, 8], ['M6', 5, 9], ['A6', 5, 10],
    ['d7', 6, 9], ['m7', 6, 10], ['M7', 6, 11], ['A7', 6, 12], ['d8', 7, 11], ['P8', 7, 12],
  ].forEach(([id, steps, semis]) => {
    const q = id[0], num = Number(id.slice(1));
    const full = num === 1 ? (q === 'P' ? 'Unison' : IV_NAMES[q] + ' unison')
      : num === 8 ? (q === 'P' ? 'Octave' : IV_NAMES[q] + ' octave')
      : IV_NAMES[q] + ' ' + ORD[num];
    INTERVALS[id] = { id, steps, semis, name: full };
  });
  // "TT" (tritone) sounds the same as A4 and d5; ear drills use it.
  INTERVALS.TT = { id: 'TT', steps: 3, semis: 6, name: 'Tritone' };

  const ivl = (x) => (typeof x === 'string' ? INTERVALS[x] : x);

  // Move a note up (dir 1) or down (dir -1) by an interval, spelled correctly.
  function transpose(n, interval, dir = 1) {
    const { steps, semis } = ivl(interval);
    const li = n.letter + dir * steps;
    const letter = mod(li, 7);
    const oct = n.oct + Math.floor(li / 7);
    const acc = midi(n) + dir * semis - (12 * (oct + 1) + NATURAL[letter]);
    return { letter, acc, oct };
  }

  // Interval from a to b (order doesn't matter: measured from the lower written note).
  // Returns { id, number, quality, semis, octaves } ; id like "M3", compound reduced to "M3" with octaves 1.
  function between(a, b) {
    let sa = a.letter + 7 * a.oct, sb = b.letter + 7 * b.oct;
    if (sb < sa || (sb === sa && midi(b) < midi(a))) { [a, b] = [b, a]; [sa, sb] = [sb, sa]; }
    let steps = sb - sa, semis = midi(b) - midi(a), octaves = 0;
    while (steps > 7) { steps -= 7; semis -= 12; octaves++; }
    const number = steps + 1;
    const perfect = [1, 4, 5, 8].includes(number);
    const base = [0, 0, 2, 4, 5, 7, 9, 11, 12][number];
    const d = semis - base;
    let quality;
    if (perfect) quality = d === 0 ? 'P' : d === 1 ? 'A' : d === -1 ? 'd' : d > 1 ? 'A'.repeat(d) : 'd'.repeat(-d);
    else quality = d === 0 ? 'M' : d === -1 ? 'm' : d === 1 ? 'A' : d === -2 ? 'd' : d > 1 ? 'A'.repeat(d) : 'd'.repeat(-d - 1);
    return { id: quality + number, number, quality, semis: semis + 12 * octaves, octaves };
  }

  // ---------- scales ----------

  const SCALES = {
    major: { name: 'Major', alt: 'Ionian', ivls: ['P1', 'M2', 'M3', 'P4', 'P5', 'M6', 'M7'] },
    minor: { name: 'Natural minor', alt: 'Aeolian', ivls: ['P1', 'M2', 'm3', 'P4', 'P5', 'm6', 'm7'] },
    'harmonic-minor': { name: 'Harmonic minor', ivls: ['P1', 'M2', 'm3', 'P4', 'P5', 'm6', 'M7'] },
    'melodic-minor': { name: 'Melodic minor', alt: 'ascending', ivls: ['P1', 'M2', 'm3', 'P4', 'P5', 'M6', 'M7'] },
    dorian: { name: 'Dorian', mode: 2, ivls: ['P1', 'M2', 'm3', 'P4', 'P5', 'M6', 'm7'] },
    phrygian: { name: 'Phrygian', mode: 3, ivls: ['P1', 'm2', 'm3', 'P4', 'P5', 'm6', 'm7'] },
    lydian: { name: 'Lydian', mode: 4, ivls: ['P1', 'M2', 'M3', 'A4', 'P5', 'M6', 'M7'] },
    mixolydian: { name: 'Mixolydian', mode: 5, ivls: ['P1', 'M2', 'M3', 'P4', 'P5', 'M6', 'm7'] },
    locrian: { name: 'Locrian', mode: 7, ivls: ['P1', 'm2', 'm3', 'P4', 'd5', 'm6', 'm7'] },
    'major-pent': { name: 'Major pentatonic', ivls: ['P1', 'M2', 'M3', 'P5', 'M6'] },
    'minor-pent': { name: 'Minor pentatonic', ivls: ['P1', 'm3', 'P4', 'P5', 'm7'] },
    blues: { name: 'Blues', ivls: ['P1', 'm3', 'P4', 'A4', 'P5', 'm7'] },
  };
  SCALES.major.mode = 1; SCALES.minor.mode = 6;
  // the seven modes of the major scale, in order
  const MODES = ['major', 'dorian', 'phrygian', 'lydian', 'mixolydian', 'minor', 'locrian'];

  // Notes of a scale from a tonic, ascending (no repeated top tonic).
  const scale = (tonic, id) => SCALES[id].ivls.map((i) => transpose(tonic, i));

  // Whole/half step pattern, e.g. "W W H W W W H" (includes the step back to the tonic)
  function steps(id) {
    const s = SCALES[id].ivls.map((i) => INTERVALS[i].semis).concat(12);
    return s.slice(1).map((x, i) => ({ 1: 'H', 2: 'W', 3: 'W+H', 4: '2W' })[x - s[i]]).join(' ');
  }

  // ---------- chords ----------

  const CHORDS = {
    maj: { name: 'Major', sym: '', ivls: ['P1', 'M3', 'P5'] },
    min: { name: 'Minor', sym: 'm', ivls: ['P1', 'm3', 'P5'] },
    dim: { name: 'Diminished', sym: '°', ivls: ['P1', 'm3', 'd5'] },
    aug: { name: 'Augmented', sym: '+', ivls: ['P1', 'M3', 'A5'] },
    sus2: { name: 'Suspended 2nd', sym: 'sus2', ivls: ['P1', 'M2', 'P5'] },
    sus4: { name: 'Suspended 4th', sym: 'sus4', ivls: ['P1', 'P4', 'P5'] },
    maj7: { name: 'Major 7th', sym: 'maj7', ivls: ['P1', 'M3', 'P5', 'M7'] },
    7: { name: 'Dominant 7th', sym: '7', ivls: ['P1', 'M3', 'P5', 'm7'] },
    m7: { name: 'Minor 7th', sym: 'm7', ivls: ['P1', 'm3', 'P5', 'm7'] },
    m7b5: { name: 'Half-diminished 7th', sym: 'm7♭5', ivls: ['P1', 'm3', 'd5', 'm7'] },
    dim7: { name: 'Diminished 7th', sym: '°7', ivls: ['P1', 'm3', 'd5', 'd7'] },
    mMaj7: { name: 'Minor-major 7th', sym: 'm(maj7)', ivls: ['P1', 'm3', 'P5', 'M7'] },
  };
  const TRIADS = ['maj', 'min', 'dim', 'aug', 'sus2', 'sus4'];
  const SEVENTHS = ['maj7', '7', 'm7', 'm7b5', 'dim7', 'mMaj7'];
  const DEGREE_NAMES = { P1: '1', m2: '♭2', M2: '2', m3: '♭3', M3: '3', P4: '4', A4: '♯4', d5: '♭5', P5: '5', A5: '♯5', m6: '♭6', M6: '6', d7: '♭♭7', m7: '♭7', M7: '7' };

  // Chord tones from the root up; inversion k puts the k-th chord tone in the bass
  // (the tones below it go up an octave).
  function chord(root, id, inversion = 0) {
    const tones = CHORDS[id].ivls.map((i) => transpose(root, i));
    for (let k = 0; k < inversion; k++) tones.push(transpose(tones.shift(), 'P8'));
    return tones;
  }
  const chordSymbol = (root, id) => label(root) + CHORDS[id].sym;

  // Name a chord from its notes in root position (root first). Returns the id or null.
  function identifyChord(notes) {
    const ids = notes.slice(1).map((n) => between(notes[0], n).id);
    for (const [id, c] of Object.entries(CHORDS)) {
      if (c.ivls.length === notes.length && c.ivls.slice(1).every((x, i) => x === ids[i])) return id;
    }
    return null;
  }

  // ---------- keys ----------

  const SHARP_ORDER = 'FCGDAEB', FLAT_ORDER = 'BEADGCF';
  // Key signature of a major or minor key: { sharps, flats, notes (in signature order) }
  function keySignature(tonic, kind = 'major') {
    const s = scale(tonic, kind === 'minor' ? 'minor' : 'major');
    const sharps = s.filter((n) => n.acc > 0).reduce((t, n) => t + n.acc, 0);
    const flats = s.filter((n) => n.acc < 0).reduce((t, n) => t - n.acc, 0);
    const order = sharps ? SHARP_ORDER : FLAT_ORDER;
    const notes = s.filter((n) => n.acc !== 0).sort((a, b) => order.indexOf(LETTERS[a.letter]) - order.indexOf(LETTERS[b.letter]));
    return { sharps, flats, notes };
  }
  const relativeMinor = (major) => transpose(major, 'm3', -1);
  const relativeMajor = (minor) => transpose(minor, 'm3', 1);

  // Circle of fifths: 12 slots clockwise from C. Each slot lists its major keys (with ≤ 7
  // sharps or flats; slots 5-7 have two spellings) and their relative minors.
  function circle() {
    const slots = [];
    for (let i = 0; i < 12; i++) {
      const majors = [];
      let up = parse('C'), down = parse('C');
      for (let k = 0; k < i; k++) up = transpose(up, 'P5');
      for (let k = 0; k < 12 - i; k++) down = transpose(down, 'P5', -1);
      if (i <= 7) majors.push(up);
      if (i >= 5 && i > 0) majors.push(down);
      for (const m of majors) m.oct = 4;
      slots.push({
        index: i,
        majors,
        minors: majors.map((m) => { const r = relativeMinor(m); r.oct = 4; return r; }),
        sigs: majors.map((m) => keySignature(m)),
      });
    }
    return slots;
  }

  // Triads (or seventh chords) built on each degree of a 7-note scale.
  const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII'];
  function diatonicChords(tonic, scaleId = 'major', sevenths = false) {
    const s = scale(tonic, scaleId);
    const at = (i) => (i < 7 ? s[i] : transpose(s[i - 7], 'P8'));
    return s.map((root, d) => {
      const notes = (sevenths ? [0, 2, 4, 6] : [0, 2, 4]).map((k) => at(d + k));
      const id = identifyChord(notes);
      const c = CHORDS[id] || { sym: '?' };
      const upper = id === 'maj' || id === 'aug' || id === 'maj7' || id === '7';
      let roman = upper ? ROMAN[d] : ROMAN[d].toLowerCase();
      if (sevenths) roman += id === 'm7b5' ? 'ø7' : id === 'dim7' ? '°7' : id === 'maj7' ? 'maj7' : id === 'mMaj7' ? '(maj7)' : '7';
      else roman += id === 'dim' ? '°' : id === 'aug' ? '+' : '';
      return { degree: d + 1, roman, id, root, notes, symbol: label(root) + c.sym };
    });
  }

  // ---------- drills ----------

  // Roots used for questions (spellings people actually see). Spellings that come out with
  // double sharps/flats are skipped below the hard level.
  const ROOTS = ['C', 'C#', 'Db', 'D', 'D#', 'Eb', 'E', 'F', 'F#', 'Gb', 'G', 'G#', 'Ab', 'A', 'A#', 'Bb', 'B'];
  const LEVELS = ['easy', 'medium', 'hard'];

  const ivName = (id) => (id === 'TT' ? 'Tritone (A4 / d5)' : INTERVALS[id].name);
  const POOLS = {
    interval: {
      easy: ['M2', 'M3', 'P4', 'P5', 'P8'],
      medium: ['m2', 'M2', 'm3', 'M3', 'P4', 'P5', 'm6', 'M6', 'm7', 'M7', 'P8'],
      hardSee: ['m2', 'M2', 'A2', 'm3', 'M3', 'P4', 'A4', 'd5', 'P5', 'A5', 'm6', 'M6', 'd7', 'm7', 'M7', 'P8'],
      hardEar: ['m2', 'M2', 'm3', 'M3', 'P4', 'TT', 'P5', 'm6', 'M6', 'm7', 'M7', 'P8'],
    },
    chord: {
      easy: ['maj', 'min'],
      medium: ['maj', 'min', 'dim', 'aug', 'sus2', 'sus4'],
      hard: ['maj', 'min', 'dim', 'aug', 'maj7', '7', 'm7', 'm7b5', 'dim7'],
    },
    scale: {
      easy: ['major', 'minor'],
      medium: ['major', 'minor', 'harmonic-minor', 'melodic-minor', 'major-pent', 'minor-pent'],
      hard: ['major', 'dorian', 'phrygian', 'lydian', 'mixolydian', 'minor', 'locrian', 'harmonic-minor', 'melodic-minor'],
    },
    // staff: 'clef:note' items; easy = treble clef from middle C up, medium adds ledger lines and
    // the bass clef, hard adds sharps and flats (all within the C3..B5 keyboard)
    staff: {
      easy: ['C4', 'D4', 'E4', 'F4', 'G4', 'A4', 'B4', 'C5', 'D5', 'E5', 'F5', 'G5', 'A5'].map((n) => 'treble:' + n),
      medium: ['A3', 'B3', 'C4', 'D4', 'E4', 'F4', 'G4', 'A4', 'B4', 'C5', 'D5', 'E5', 'F5', 'G5', 'A5', 'B5'].map((n) => 'treble:' + n)
        .concat(['C3', 'D3', 'E3', 'F3', 'G3', 'A3', 'B3', 'C4', 'D4', 'E4'].map((n) => 'bass:' + n)),
      hard: ['C4', 'E4', 'F#4', 'G4', 'Bb4', 'C#5', 'D5', 'Eb5', 'F5', 'G#5', 'Ab4', 'B4', 'Db5', 'A5'].map((n) => 'treble:' + n)
        .concat(['C3', 'Eb3', 'F#3', 'G3', 'Bb3', 'C#4', 'D3', 'Ab3', 'B3', 'E4'].map((n) => 'bass:' + n)),
    },
    // melody: scale degrees (8 = the octave), played in a major key; easy = 3 notes by step from
    // C, medium = 4 notes with leaps in C, F or G, hard = 5 notes over the whole scale in any key
    melody: {
      easy: ['1 2 3', '3 2 1', '1 2 1', '3 4 5', '5 4 3', '1 3 2', '2 3 1', '5 3 1', '1 3 5', '3 2 3'],
      medium: ['1 3 5 3', '5 3 1 2', '1 5 3 1', '3 4 5 1', '1 2 3 5', '5 6 5 3', '8 7 8 5', '3 1 2 7', '1 4 3 2', '5 4 3 1'],
      hard: ['1 7 1 2 3', '5 6 7 8 5', '3 5 4 2 1', '8 5 6 4 3', '1 3 6 5 4', '2 4 7 6 5', '6 4 2 7 1', '5 8 7 6 5'],
    },
    note: {
      easy: ['C', 'D', 'E', 'F', 'G', 'A', 'B'],
      medium: ['C', 'C#', 'Db', 'D', 'D#', 'Eb', 'E', 'F', 'F#', 'Gb', 'G', 'G#', 'Ab', 'A', 'A#', 'Bb', 'B'],
      hard: ['C', 'C#', 'Db', 'D', 'D#', 'Eb', 'E', 'E#', 'Fb', 'F', 'F#', 'Gb', 'G', 'G#', 'Ab', 'A', 'A#', 'Bb', 'B', 'B#', 'Cb'],
    },
  };

  const DRILLS = {
    'interval-name': { kind: 'interval', ear: false, title: 'Name the interval', short: 'Intervals' },
    'chord-name': { kind: 'chord', ear: false, title: 'Name the chord', short: 'Chords' },
    'scale-name': { kind: 'scale', ear: false, title: 'Name the scale', short: 'Scales' },
    'interval-ear': { kind: 'interval', ear: true, title: 'Hear the interval', short: 'Interval ear' },
    'chord-ear': { kind: 'chord', ear: true, title: 'Hear the chord', short: 'Chord ear' },
    'scale-ear': { kind: 'scale', ear: true, title: 'Hear the scale', short: 'Scale ear' },
    'note-find': { kind: 'note', ear: false, title: 'Find the note', short: 'Find the note' },
    'staff-read': { kind: 'staff', ear: false, title: 'Read the staff', short: 'Read the staff' },
    'melody-ear': { kind: 'melody', ear: true, title: 'Play back the melody', short: 'Melody ear' },
  };

  // opts.inversions: chord drills drop sus2/sus4, because once the bass needn't be the root
  // they can't be told apart (C D G is Csus2 or Gsus4).
  function pool(drillId, level, opts = {}) {
    const d = DRILLS[drillId], p = POOLS[d.kind];
    if (d.kind === 'interval' && level === 'hard') return d.ear ? p.hardEar : p.hardSee;
    const list = p[level] || p.easy;
    return d.kind === 'chord' && opts.inversions ? list.filter((id) => !/^sus/.test(id)) : list;
  }

  function itemLabel(drillId, id) {
    const k = DRILLS[drillId].kind;
    if (k === 'staff') { const [c, n] = id.split(':'); const x = parse(n); return `${label(x)}${x.oct} (${c} clef)`; }
    if (k === 'melody') return 'Degrees ' + id.replace(/8/g, "1'");
    if (k === 'interval') return ivName(id);
    if (k === 'chord') return CHORDS[id].name;
    if (k === 'scale') return SCALES[id].name + (SCALES[id].alt && SCALES[id].mode ? ' (' + SCALES[id].alt + ')' : '');
    return label(parse(id));
  }
  // Short text for answer buttons
  function itemShort(drillId, id) {
    const k = DRILLS[drillId].kind;
    if (k === 'staff' || k === 'melody') return itemLabel(drillId, id);
    if (k === 'interval') return id === 'TT' ? 'Tritone' : id;
    if (k === 'chord') return CHORDS[id].name;
    if (k === 'scale') return SCALES[id].name;
    return label(parse(id));
  }

  const hasDouble = (notes) => notes.some((n) => Math.abs(n.acc) > 1);
  const pick = (arr, rng) => arr[Math.floor(rng() * arr.length) % arr.length];

  // Keep notes on a 3-octave keyboard (C3..B5) by moving the whole group by octaves.
  const LOW = 48, HIGH = 83;
  function fit(notes) {
    let lo = Math.min(...notes.map(midi)), hi = Math.max(...notes.map(midi));
    let shift = 0;
    while (hi + shift > HIGH) shift -= 12;
    while (lo + shift < LOW) shift += 12;
    return shift ? notes.map((n) => ({ ...n, oct: n.oct + shift / 12 })) : notes;
  }

  // Build one question. opts: { level, item (pool id), directions: ['up','down','harmonic'],
  // inversions (bool), rng }. Returns { drill, item, answer, notes (in play order), play,
  // root, prompt, detail }. play = 'melodic' | 'harmonic' | 'scale'.
  function makeQuestion(drillId, opts = {}) {
    const d = DRILLS[drillId];
    const rng = opts.rng || Math.random;
    const level = opts.level || 'easy';
    const item = opts.item || pick(pool(drillId, level, opts), rng);
    const allowDouble = level === 'hard';
    const q = { drill: drillId, item, answer: item, level };

    if (d.kind === 'staff') {
      const [clef, name] = item.split(':');
      const n = parse(name);
      q.notes = [n];
      q.clef = clef;
      q.play = 'melodic';
      q.prompt = 'Play this note';
      q.detail = `${label(n)}${n.oct}: ${staffPlace(n, clef)} of the ${clef} clef.`;
      return q;
    }
    if (d.kind === 'melody') {
      const keys = level === 'easy' ? ['C'] : level === 'medium' ? ['C', 'F', 'G'] : ['C', 'G', 'D', 'A', 'F', 'Bb', 'Eb'];
      const tonic = parse(pick(keys, rng) + '4');
      const sc = scale(tonic, 'major');
      const degs = item.split(' ').map(Number);
      // 8 = the tonic an octave up; 7 next to 1 or 2 is the leading note just below the tonic
      const near12 = (i) => [degs[i - 1], degs[i + 1]].some((x) => x === 1 || x === 2);
      const notes = fit(degs.map((g, i) => (g === 8 ? transpose(tonic, 'P8') : g === 7 && near12(i) ? transpose(sc[6], 'P8', -1) : sc[g - 1])));
      q.notes = notes;
      q.root = tonic;
      q.key = label(tonic) + ' major';
      q.play = 'melodic';
      q.prompt = `Play back the melody. It starts on ${label(notes[0])}.`;
      q.detail = `In ${label(tonic)} major: ${notes.map(label).join(' ')} (scale degrees ${item.replace(/8/g, "1'")}).`;
      return q;
    }
    if (d.kind === 'note') {
      const n = parse(item);
      q.notes = [n];
      q.play = 'melodic';
      q.prompt = 'Tap ' + label(n);
      return q;
    }

    for (let tries = 0; tries < 60; tries++) {
      const root = parse(pick(ROOTS, rng) + '4');
      let notes, detail;
      if (d.kind === 'interval') {
        const dirs = (opts.directions && opts.directions.length) ? opts.directions : ['up'];
        const dir = pick(dirs, rng);
        const other = transpose(root, item === 'TT' ? 'A4' : item, dir === 'down' ? -1 : 1);
        notes = [root, other];
        q.play = dir === 'harmonic' ? 'harmonic' : 'melodic';
        q.direction = dir;
        detail = label(root) + ' → ' + label(other);
      } else if (d.kind === 'chord') {
        const n = CHORDS[item].ivls.length;
        const inv = opts.inversions ? Math.floor(rng() * n) % n : 0; // pool() leaves out sus chords then
        notes = chord(root, item, inv);
        q.inversion = inv;
        q.play = 'harmonic';
        detail = chordSymbol(root, item) + (inv ? ' (' + ['', '1st', '2nd', '3rd'][inv] + ' inversion)' : '') + ': ' + notes.map(label).join(' ');
      } else {
        notes = scale(root, item).concat(transpose(root, 'P8'));
        q.play = 'scale';
        detail = label(root) + ' ' + SCALES[item].name.toLowerCase() + ': ' + notes.slice(0, -1).map(label).join(' ');
      }
      if (!allowDouble && hasDouble(notes)) continue;
      q.root = root;
      q.notes = fit(notes);
      q.detail = detail;
      q.prompt = d.ear ? 'Listen, then pick the ' + d.kind : 'What ' + d.kind + ' is this?';
      return q;
    }
    throw new Error('No spelling found for ' + drillId + ' ' + item);
  }

  // Note-find answer check: any key with the same pitch class counts.
  const isNote = (q, m) => mod(m, 12) === pc(q.notes[0]);

  // ---------- staff ----------
  // A note's line/space is its letter step: oct·7 + letter. Each clef's bottom line: E4 (treble), G2 (bass).
  const staffStep = (n) => n.oct * 7 + n.letter;
  const CLEF_BOTTOM = { treble: 30, bass: 18 };
  // where a note sits, in words: "the bottom line", "the 2nd space from the bottom", "on the 1st ledger line below the staff"…
  function staffPlace(n, clef) {
    const d = staffStep(n) - CLEF_BOTTOM[clef];
    const ord = (k) => ['', '1st', '2nd', '3rd', '4th', '5th'][k] || k + 'th';
    if (d >= 0 && d <= 8) {
      if (d % 2 === 0) return d === 0 ? 'on the bottom line' : d === 8 ? 'on the top line' : `on the ${ord(d / 2 + 1)} line from the bottom`;
      return `in the ${ord((d + 1) / 2)} space from the bottom`;
    }
    if (d === -1) return 'just below the staff';
    if (d === 9) return 'just above the staff';
    if (d < 0) return d % 2 === 0 ? `on the ${ord(-d / 2)} ledger line below the staff` : `just below the ${ord((-d - 1) / 2)} ledger line below the staff`;
    return d % 2 === 0 ? `on the ${ord((d - 8) / 2)} ledger line above the staff` : `just above the ${ord((d - 9) / 2)} ledger line above the staff`;
  }

  // ---------- progress + spaced repetition ----------
  //
  // Per drill: { answered, correct, streak, best, count, items: { id: { box, due, seen, right } } }.
  // count = questions answered in this drill. An item is "due" when due <= count.
  // Right answer: box + 1 (max 4) and it comes back after GAPS[box] more questions.
  // Wrong answer: box 0 and it comes back after 2 questions. Due items are picked with more
  // weight for low boxes and for items missed often, so weak items come up most.

  const GAPS = [2, 4, 8, 16, 32];
  const newDrill = () => ({ answered: 0, correct: 0, streak: 0, best: 0, count: 0, items: {} });
  const itemState = (st, id) => st.items[id] || { box: 0, due: 0, seen: 0, right: 0 };

  function weight(it) {
    const missRate = it.seen ? (it.seen - it.right) / it.seen : 0;
    return 1 + (4 - it.box) + 3 * missRate;
  }

  function pickItem(st, ids, rng = Math.random, last = null) {
    if (ids.length === 1) return ids[0];
    const now = st.count;
    let cands = ids.filter((id) => itemState(st, id).due <= now && id !== last);
    if (!cands.length) {
      // nothing due: take the ones coming up soonest
      const rest = ids.filter((id) => id !== last);
      const soonest = Math.min(...rest.map((id) => itemState(st, id).due));
      cands = rest.filter((id) => itemState(st, id).due <= soonest + 1);
    }
    const ws = cands.map((id) => weight(itemState(st, id)));
    let r = rng() * ws.reduce((a, b) => a + b, 0);
    for (let i = 0; i < cands.length; i++) { r -= ws[i]; if (r < 0) return cands[i]; }
    return cands[cands.length - 1];
  }

  function record(st, id, correct) {
    st.count++;
    st.answered++;
    const it = itemState(st, id);
    it.seen++;
    if (correct) {
      st.correct++;
      st.streak++;
      st.best = Math.max(st.best, st.streak);
      it.right++;
      it.box = Math.min(4, it.box + 1);
      it.due = st.count + GAPS[it.box];
    } else {
      st.streak = 0;
      it.box = 0;
      it.due = st.count + 2;
    }
    st.items[id] = it;
    return st;
  }

  const api = {
    LETTERS, NATURAL, INTERVALS, SCALES, MODES, CHORDS, TRIADS, SEVENTHS, DEGREE_NAMES, ROOTS, LEVELS,
    DRILLS, POOLS, GAPS,
    note, parse, midi, pc, name, label, same, fromMidi, transpose, between, ivName,
    scale, steps, chord, chordSymbol, identifyChord, keySignature, relativeMinor, relativeMajor,
    circle, diatonicChords, pool, itemLabel, itemShort, makeQuestion, isNote, hasDouble, fit,
    staffStep, CLEF_BOTTOM, staffPlace,
    newDrill, itemState, pickItem, record,
  };
  if (typeof window !== 'undefined') window.Theory = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})();
