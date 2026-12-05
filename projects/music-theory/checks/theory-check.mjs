// Node check for site/assets/theory.js. Run: bun projects/music-theory/checks/theory-check.mjs
// (or node). Exits non-zero on failure. VERBOSE=1 lists every check.
//
// Proves spelling and construction: every major and minor key spells its scale with each letter
// once and matches its key signature; modes, chords and intervals are right from every root, in
// both directions; the question generator only makes questions whose answer is right; spaced
// repetition brings a missed item back more often.
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

const here = dirname(fileURLToPath(import.meta.url));
const ctx = { module: { exports: {} }, Math, console };
vm.runInNewContext(readFileSync(join(here, '../site/assets/theory.js'), 'utf8'), ctx);
const T = ctx.module.exports;

let failures = 0, checks = 0;
function ok(cond, msg) {
  checks++;
  if (!cond) { failures++; console.log('FAIL ' + msg); } else if (process.env.VERBOSE) console.log('ok   ' + msg);
}
const names = (ns) => ns.map((n) => T.name(n)).join(' ');
const mod = (n, m) => ((n % m) + m) % m;

// ---- notes ----
ok(T.midi(T.parse('C4')) === 60 && T.midi(T.parse('A4')) === 69, 'C4 = 60, A4 = 69');
ok(T.midi(T.parse('B#3')) === 60 && T.midi(T.parse('Cb4')) === 59, 'B#3 = 60, Cb4 = 59');
ok(T.name(T.parse('F##')) === 'F##' && T.label(T.parse('Bb')) === 'B♭', 'names round-trip');
for (let m = 36; m < 96; m++) ok(T.midi(T.fromMidi(m)) === m, 'fromMidi ' + m);

// ---- keys: 15 major and 15 minor key signatures ----
const MAJOR = { C: 0, G: 1, D: 2, A: 3, E: 4, B: 5, 'F#': 6, 'C#': 7, F: -1, Bb: -2, Eb: -3, Ab: -4, Db: -5, Gb: -6, Cb: -7 };
const MINOR = { A: 0, E: 1, B: 2, 'F#': 3, 'C#': 4, 'G#': 5, 'D#': 6, 'A#': 7, D: -1, G: -2, C: -3, F: -4, Bb: -5, Eb: -6, Ab: -7 };
for (const [kind, table] of [['major', MAJOR], ['minor', MINOR]]) {
  for (const [tonic, count] of Object.entries(table)) {
    const s = T.scale(T.parse(tonic), kind);
    const letters = new Set(s.map((n) => n.letter));
    ok(letters.size === 7, `${tonic} ${kind}: each letter once (${names(s)})`);
    ok(s.every((n) => Math.abs(n.acc) <= 1), `${tonic} ${kind}: no double accidentals`);
    ok(!(s.some((n) => n.acc > 0) && s.some((n) => n.acc < 0)), `${tonic} ${kind}: sharps or flats, not both`);
    const sig = T.keySignature(T.parse(tonic), kind);
    ok(sig.sharps - sig.flats === count, `${tonic} ${kind}: ${count} in the key signature (got ${sig.sharps - sig.flats})`);
    // letters in ascending order from the tonic, pitches ascending by the right step pattern
    const want = kind === 'major' ? [0, 2, 4, 5, 7, 9, 11] : [0, 2, 3, 5, 7, 8, 10];
    ok(s.every((n, i) => T.midi(n) - T.midi(s[0]) === want[i]), `${tonic} ${kind}: step pattern`);
    // order of sharps/flats in the signature
    const order = count > 0 ? 'FCGDAEB' : 'BEADGCF';
    ok(sig.notes.map((n) => 'CDEFGAB'[n.letter]).join('') === order.slice(0, Math.abs(count)), `${tonic} ${kind}: signature order ${names(sig.notes)}`);
  }
}
// spot checks people get wrong
const spot = {
  'F# major': 'F# G# A# B C# D# E#', 'Gb major': 'Gb Ab Bb Cb Db Eb F', 'C# major': 'C# D# E# F# G# A# B#',
  'Cb major': 'Cb Db Eb Fb Gb Ab Bb', 'D# minor': 'D# E# F# G# A# B C#', 'Eb minor': 'Eb F Gb Ab Bb Cb Db',
  'G# harmonic-minor': 'G# A# B C# D# E F##', 'D harmonic-minor': 'D E F G A Bb C#', 'A melodic-minor': 'A B C D E F# G#',
  'F lydian': 'F G A B C D E', 'E phrygian': 'E F G A B C D', 'B locrian': 'B C D E F G A', 'D dorian': 'D E F G A B C',
  'G mixolydian': 'G A B C D E F', 'Bb dorian': 'Bb C Db Eb F G Ab', 'C# locrian': 'C# D E F# G A B',
  'A minor-pent': 'A C D E G', 'Eb major-pent': 'Eb F G Bb C', 'E blues': 'E G A A# B D',
};
for (const [k, want] of Object.entries(spot)) {
  const [tonic, id] = k.split(' ');
  ok(names(T.scale(T.parse(tonic), id)) === want, `${k} = ${want} (got ${names(T.scale(T.parse(tonic), id))})`);
}
// modes are rotations of the parent major scale (same notes)
for (const tonic of Object.keys(MAJOR)) {
  const parent = T.scale(T.parse(tonic), 'major');
  T.MODES.forEach((id, i) => {
    const m = T.scale(parent[i], id);
    ok(m.every((n, j) => T.same(n, parent[(i + j) % 7])), `${T.name(parent[i])} ${id} uses the notes of ${tonic} major`);
  });
}
for (const id of Object.keys(T.SCALES)) ok(typeof T.steps(id) === 'string' && !T.steps(id).includes('undefined'), 'step pattern for ' + id);
ok(T.steps('major') === 'W W H W W W H', 'major steps W W H W W W H');
ok(T.steps('harmonic-minor') === 'W H W W H W+H H', 'harmonic minor steps');

// ---- circle of fifths ----
const circ = T.circle();
ok(circ.length === 12, '12 slots');
ok(circ.map((s) => names(s.majors)).join(',') === 'C,G,D,A,E,B Cb,F# Gb,C# Db,Ab,Eb,Bb,F', 'circle majors: ' + circ.map((s) => names(s.majors)).join(','));
ok(circ.map((s) => names(s.minors)).join(',') === 'A,E,B,F#,C#,G# Ab,D# Eb,A# Bb,F,C,G,D', 'circle minors: ' + circ.map((s) => names(s.minors)).join(','));
circ.forEach((s, i) => s.majors.forEach((m, j) => {
  ok(mod(T.pc(m) - 7 * i, 12) === 0, `slot ${i} ${T.name(m)} is ${i} fifths from C`);
  ok(s.sigs[j].sharps - s.sigs[j].flats === MAJOR[T.name(m)], `slot ${i} ${T.name(m)} signature`);
}));

// ---- intervals: every interval from every root, both directions ----
const ROOTS = ['C', 'C#', 'Db', 'D', 'D#', 'Eb', 'E', 'E#', 'Fb', 'F', 'F#', 'Gb', 'G', 'G#', 'Ab', 'A', 'A#', 'Bb', 'B', 'B#', 'Cb'];
for (const id of Object.keys(T.INTERVALS)) {
  if (id === 'TT') continue;
  const I = T.INTERVALS[id];
  for (const r of ROOTS) {
    for (const oct of [3, 4, 5]) {
      const root = T.parse(r + oct);
      const up = T.transpose(root, id, 1), down = T.transpose(root, id, -1);
      ok(T.midi(up) - T.midi(root) === I.semis, `${r}${oct} up ${id}: ${I.semis} semitones`);
      ok(T.midi(root) - T.midi(down) === I.semis, `${r}${oct} down ${id}: ${I.semis} semitones`);
      ok(mod(up.letter - root.letter, 7) === I.steps % 7 && mod(root.letter - down.letter, 7) === I.steps % 7, `${r}${oct} ${id}: letter distance`);
      {
        ok(T.between(root, up).id === id, `between(${r}${oct}, ${T.name(up, { octave: true })}) = ${id} (got ${T.between(root, up).id})`);
        ok(T.between(up, root).id === id, `between is symmetric for ${r}${oct} ${id}`);
        ok(T.between(down, root).id === id, `between(${T.name(down, { octave: true })}, ${r}${oct}) = ${id} (got ${T.between(down, root).id})`);
      }
    }
  }
}
const ivSpot = [['C', 'E', 'M3'], ['E', 'C5', 'm6'], ['C', 'F#', 'A4'], ['C', 'Gb', 'd5'], ['B', 'F5', 'd5'], ['F', 'B', 'A4'],
  ['C#', 'Bb', 'd7'], ['Eb', 'F#', 'A2'], ['D', 'C5', 'm7'], ['G#', 'A', 'm2'], ['Ab', 'G#5', 'A7'], ['Ab', 'G#', 'd2'], ['C', 'C5', 'P8'], ['C', 'D5', 'M2']];
for (const [a, b, id] of ivSpot) ok(T.between(T.parse(a), T.parse(b)).id === id, `${a}–${b} = ${id} (got ${T.between(T.parse(a), T.parse(b)).id})`);
ok(T.between(T.parse('C'), T.parse('D5')).octaves === 1, 'C–D5 is a compound 2nd (9th)');

// ---- chords: every chord in all 12 keys (17 spellings) ----
const CHORD_PCS = { maj: [0, 4, 7], min: [0, 3, 7], dim: [0, 3, 6], aug: [0, 4, 8], sus2: [0, 2, 7], sus4: [0, 5, 7],
  maj7: [0, 4, 7, 11], 7: [0, 4, 7, 10], m7: [0, 3, 7, 10], m7b5: [0, 3, 6, 10], dim7: [0, 3, 6, 9], mMaj7: [0, 3, 7, 11] };
const LETTER_STEPS = { sus2: [0, 1, 4], sus4: [0, 3, 4] };
for (const r of T.ROOTS) {
  for (const id of Object.keys(T.CHORDS)) {
    const root = T.parse(r);
    const c = T.chord(root, id);
    ok(c.every((n, i) => T.midi(n) - T.midi(root) === CHORD_PCS[id][i]), `${r}${T.CHORDS[id].sym}: semitones ${names(c)}`);
    const want = LETTER_STEPS[id] || [0, 2, 4, 6];
    ok(c.every((n, i) => mod(n.letter - root.letter, 7) === want[i] % 7), `${r}${T.CHORDS[id].sym}: letters stack (${names(c)})`);
    ok(T.identifyChord(c) === id, `${r}${T.CHORDS[id].sym}: identified back`);
    for (let inv = 1; inv < c.length; inv++) {
      const v = T.chord(root, id, inv);
      ok(T.same(v[0], c[inv]) && v.every((n, i) => i === 0 || T.midi(n) > T.midi(v[i - 1])), `${r}${id} inversion ${inv}: bass and order`);
    }
  }
}
const chSpot = { 'F# maj': 'F# A# C#', 'Eb min': 'Eb Gb Bb', 'B dim': 'B D F', 'G# dim': 'G# B D', 'Ab aug': 'Ab C E',
  'C# dim7': 'C# E G Bb', 'Db 7': 'Db F Ab Cb', 'E maj7': 'E G# B D#', 'F# m7b5': 'F# A C E', 'Bb mMaj7': 'Bb Db F A', 'G# aug': 'G# B# D##' };
for (const [k, want] of Object.entries(chSpot)) {
  const [r, id] = k.split(' ');
  ok(names(T.chord(T.parse(r), id)) === want, `${k} = ${want} (got ${names(T.chord(T.parse(r), id))})`);
}
// diatonic chords
const dia = T.diatonicChords(T.parse('C'));
ok(dia.map((c) => c.roman).join(' ') === 'I ii iii IV V vi vii°', 'C major triads: ' + dia.map((c) => c.roman).join(' '));
ok(dia.map((c) => c.symbol).join(' ') === 'C Dm Em F G Am B°', 'C major chord names');
const dia7 = T.diatonicChords(T.parse('Eb'), 'major', true);
ok(dia7.map((c) => c.roman).join(' ') === 'Imaj7 ii7 iii7 IVmaj7 V7 vi7 viiø7', 'Eb major sevenths: ' + dia7.map((c) => c.roman).join(' '));
const hm = T.diatonicChords(T.parse('A'), 'harmonic-minor');
ok(hm.map((c) => c.roman).join(' ') === 'i ii° III+ iv V VI vii°', 'A harmonic minor triads: ' + hm.map((c) => c.roman).join(' '));
for (const tonic of Object.keys(MAJOR)) {
  const d = T.diatonicChords(T.parse(tonic));
  ok(d.map((c) => c.id).join() === 'maj,min,min,maj,maj,min,dim', `${tonic} major diatonic qualities`);
}

// ---- question generator ----
let seed = 12345;
const rng = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
for (const drill of Object.keys(T.DRILLS)) {
  for (const level of T.LEVELS) {
   for (const inversions of [false, true]) {
    const ids = T.pool(drill, level, { inversions });
    ok(ids.length >= 2 && new Set(ids).size === ids.length, `${drill} ${level}: pool of distinct items`);
    for (const item of ids) {
      for (let k = 0; k < 25; k++) {
        const q = T.makeQuestion(drill, { level, item, rng, directions: ['up', 'down', 'harmonic'], inversions });
        const kind = T.DRILLS[drill].kind;
        let right = q.answer === item;
        if (kind === 'interval') {
          const got = T.between(q.notes[0], q.notes[1]).id;
          right = right && (item === 'TT' ? got === 'A4' && Math.abs(T.midi(q.notes[1]) - T.midi(q.notes[0])) === 6 : got === item);
          if (q.direction === 'down') right = right && T.midi(q.notes[1]) < T.midi(q.notes[0]);
          if (q.direction === 'up') right = right && T.midi(q.notes[1]) > T.midi(q.notes[0]);
        } else if (kind === 'chord') {
          const inv = q.inversion || 0, n = q.notes.length;
          // undo the inversion: the top inv notes were the bottom ones, an octave lower
          const rootPos = q.notes.slice(n - inv).map((x) => ({ ...x, oct: x.oct - 1 })).concat(q.notes.slice(0, n - inv));
          right = right && T.identifyChord(rootPos) === item && T.same(rootPos[0], q.root);
          // with inversions on, unambiguous: taking any other note as the root doesn't spell a
          // different chord type
          for (let r = 0; inversions && r < n; r++) {
            const root = q.notes[r];
            const rest = q.notes.filter((_, i) => i !== r).map((x) => { const y = { ...x }; while (T.midi(y) < T.midi(root)) y.oct++; while (T.midi(y) > T.midi(root) + 12) y.oct--; return y; })
              .sort((a, b) => T.midi(a) - T.midi(b));
            const other = T.identifyChord([root, ...rest]);
            if (other && other !== item) right = false;
          }
        } else if (kind === 'scale') {
          const s = T.scale(q.notes[0], item).concat(T.transpose(q.notes[0], 'P8'));
          right = right && q.notes.every((n, i) => T.same(n, s[i]) && T.midi(n) === T.midi(s[i]));
        } else if (kind === 'staff') {
          const [clef, name] = item.split(':');
          right = right && q.clef === clef && T.same(q.notes[0], T.parse(name)) && T.midi(q.notes[0]) === T.midi(T.parse(name)) && /line|space|staff/.test(q.detail);
        } else if (kind === 'melody') {
          // each note is its scale degree in q.root's major scale, and no jump is more than an octave
          const sc = T.scale(q.root, 'major');
          const degs = item.split(' ').map(Number);
          right = right && q.notes.length === degs.length && degs.every((g, i) => T.pc(q.notes[i]) === T.pc(sc[(g - 1) % 7]) && q.notes[i].letter === sc[(g - 1) % 7].letter);
          right = right && q.notes.every((n, i) => !i || Math.abs(T.midi(n) - T.midi(q.notes[i - 1])) <= 12);
          if (level === 'easy') right = right && T.same(q.root, T.parse('C4'));
        } else {
          right = right && T.isNote(q, T.midi(q.notes[0]) + 12) && !T.isNote(q, T.midi(q.notes[0]) + 1);
        }
        if (level !== 'hard') right = right && !T.hasDouble(q.notes);
        right = right && q.notes.every((n) => T.midi(n) >= 48 && T.midi(n) <= 83);
        ok(right, `${drill} ${level} ${item}${inversions ? ' (inversions)' : ''} question #${k}: ${q.detail || q.prompt}`);
        if (!right) break;
      }
    }
   }
  }
}

// ---- staff positions (words used in the Read the staff drill) ----
{
  const P = (n, c) => T.staffPlace(T.parse(n), c);
  ok(P('E4', 'treble') === 'on the bottom line' && P('F5', 'treble') === 'on the top line' && P('G4', 'treble') === 'on the 2nd line from the bottom', 'treble lines E G … F');
  ok(P('F4', 'treble') === 'in the 1st space from the bottom' && P('E5', 'treble') === 'in the 4th space from the bottom', 'treble spaces F A C E');
  ok(P('C4', 'treble') === 'on the 1st ledger line below the staff' && P('D4', 'treble') === 'just below the staff' && P('A5', 'treble') === 'on the 1st ledger line above the staff', 'treble ledger lines');
  ok(P('G2', 'bass') === 'on the bottom line' && P('F3', 'bass') === 'on the 4th line from the bottom' && P('A3', 'bass') === 'on the top line' && P('C4', 'bass') === 'on the 1st ledger line above the staff', 'bass lines G B D F A, middle C above');
  ok(P('F#4', 'treble') === P('F4', 'treble') && P('Bb3', 'bass') === P('B3', 'bass'), 'accidentals keep the line or space');
}

// ---- spaced repetition: an item the user keeps missing comes up much more often ----
{
  const st = T.newDrill();
  const ids = T.pool('interval-ear', 'medium');
  const counts = Object.fromEntries(ids.map((id) => [id, 0]));
  let last = null;
  for (let i = 0; i < 600; i++) {
    const id = T.pickItem(st, ids, rng, last);
    counts[id]++;
    T.record(st, id, id !== 'm6'); // always misses m6
    last = id;
  }
  const others = ids.filter((id) => id !== 'm6').map((id) => counts[id]);
  const avg = others.reduce((a, b) => a + b, 0) / others.length;
  ok(counts.m6 > 2.5 * avg, `missed item comes up more (m6 ${counts.m6}× vs others avg ${avg.toFixed(1)}×)`);
  ok(Math.min(...others) > 0, 'every item still comes up');
  ok(st.answered === 600 && st.correct === 600 - counts.m6 && st.streak >= 0 && st.best >= st.streak, 'stats add up');
  // no immediate repeats when there is a choice
  const st2 = T.newDrill();
  let prev = null, repeats = 0;
  for (let i = 0; i < 200; i++) { const id = T.pickItem(st2, ['maj', 'min'], rng, prev); if (id === prev) repeats++; T.record(st2, id, true); prev = id; }
  ok(repeats === 0, 'no back-to-back repeats');
}
{
  const st = T.newDrill();
  T.record(st, 'a', true); T.record(st, 'a', true); T.record(st, 'b', false); T.record(st, 'a', true);
  ok(st.streak === 1 && st.best === 2 && st.correct === 3 && st.answered === 4, 'streak and best streak');
  ok(st.items.b.box === 0 && st.items.b.due === 3 + 2 && st.items.a.box === 3, 'boxes and due dates');
}

console.log(`${checks - failures}/${checks} checks passed`);
if (failures) process.exit(1);
