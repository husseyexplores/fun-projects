// Node check for site/assets/learn.js (lessons and tunes). Run: bun projects/music-theory/checks/learn-check.mjs
// (or node). Exits non-zero on failure. VERBOSE=1 lists every check.
//
// Every note string parses; lesson keys fit the lesson's keyboard; finger lists match their notes;
// quiz answers exist; scale tasks match Theory's scales; every tune stays in its key (plus listed
// extras), fits its keyboard, has whole bars, and C-position tunes only use fingers 1-5.
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

const here = dirname(fileURLToPath(import.meta.url));
const load = (file, extra = {}) => {
  const ctx = { module: { exports: {} }, Math, console, ...extra };
  vm.runInNewContext(readFileSync(join(here, '../site/assets', file), 'utf8'), ctx);
  return ctx.module.exports;
};
const T = load('theory.js');
const L = load('learn.js', { require: (p) => { if (p === './theory.js') return T; throw new Error(p); } });

let failures = 0, checks = 0;
function ok(cond, msg) {
  checks++;
  if (!cond) { failures++; console.log('FAIL ' + msg); } else if (process.env.VERBOSE) console.log('ok   ' + msg);
}
// (errors from the vm context aren't `instanceof Error` here, so test for "not an array")
const tryParse = (s) => { try { return L.parseTune(s); } catch (e) { return { error: e.message }; } };
const bad = (x) => !Array.isArray(x);
const names = (ns) => ns.map((n) => T.name(n) + n.oct).join(' ');

// ---- the parser ----
{
  const ev = L.parseTune('C4 D4*2 E4/2 r | F#4+A4*1.5');
  ok(ev.length === 5 && ev[1].beats === 2 && ev[2].beats === 0.5 && ev[3].notes.length === 0, 'parse lengths and rests');
  ok(ev[4].line === 1 && ev[4].at === 4.5 && names(ev[4].notes) === 'F#4 A4', 'parse chords, lines, start beats');
  ok(bad(tryParse('H4')) && bad(tryParse('C4*0')) && bad(tryParse('C4*')), 'bad tokens throw');
  ok(L.fingerFor('C4', T.parse('G4')) === 5 && L.fingerFor('C4', T.parse('A4')) === null && L.fingerFor('C4', T.parse('C#4')) === 1, 'fingers from C position');
}

// ---- lessons ----
const tuneIds = new Set(L.TUNES.map((t) => t.id));
const ids = new Set();
for (const les of L.LESSONS) {
  const tag = `lesson ${les.id}`;
  ok(!ids.has(les.id) && /^[a-z-]+$/.test(les.id), `${tag}: unique id`);
  ids.add(les.id);
  ok(les.title && les.blurb && les.steps.length >= 3, `${tag}: title, blurb, steps`);
  ok(!les.song || tuneIds.has(les.song), `${tag}: song ${les.song} exists`);
  const [from, to] = les.range.split('-').map(Number);
  ok(from % 12 === 0 && to % 12 === 11 && to > from, `${tag}: range C..B`);
  const inRange = (ns) => ns.every((n) => T.midi(n) >= from && T.midi(n) <= to);
  les.steps.forEach((st, i) => {
    const s = `${tag} step ${i + 1}`;
    ok(typeof st.text === 'string' && st.text.startsWith('<p>'), `${s}: text`);
    for (const sf of st.staff ? [].concat(st.staff) : []) {
      const ev = tryParse(sf.notes);
      ok(!bad(ev) && ev.every((e) => e.notes.every((n) => T.midi(n) >= 36 && T.midi(n) <= 96)), `${s}: staff notes parse`);
      ok(!sf.clef || sf.clef === 'treble' || sf.clef === 'bass', `${s}: staff clef`);
      if (sf.key) { const [k, kind] = sf.key.split(' '); ok(!bad(ev) && ev.flatMap((e) => e.notes).every((n) => T.scale(T.parse(k), kind).some((x) => T.same({ ...x, oct: 0 }, { ...n, oct: 0 }))), `${s}: staff notes in ${sf.key}`); }
    }
    if (st.mark) {
      const ev = tryParse(st.mark.notes);
      ok(!(bad(ev)) && inRange(ev.flatMap((e) => e.notes)), `${s}: mark notes parse and fit`);
      if (typeof st.mark.labels === 'string') ok(st.mark.labels.split(' ').length === ev.length, `${s}: one label per marked note`);
    }
    for (const d of st.demo || []) {
      const ev = tryParse(d.tune);
      ok(d.label && !(bad(ev)) && inRange(ev.flatMap((e) => e.notes)), `${s}: demo "${d.label}" parses and fits`);
    }
    if (st.task) {
      const t = st.task;
      ok(t.prompt && ['seq', 'find', 'rhythm'].includes(t.kind), `${s}: task kind and prompt`);
      const ev = tryParse(t.notes);
      if (t.kind === 'rhythm') {
        ok(!bad(ev) && ev.every((e) => e.notes.length <= 1) && ev.some((e) => e.notes.length), `${s}: rhythm notes are single notes or rests`);
        ok(!bad(ev) && inRange(ev.flatMap((e) => e.notes)), `${s}: rhythm keys on the keyboard`);
        ok(t.bpm >= 40 && t.bpm <= 200 && (t.count == null || [2, 3, 4, 6].includes(t.count)), `${s}: rhythm tempo and count-in`);
        ok(!bad(ev) && ev.every((e) => Number.isInteger(e.beats * 2)), `${s}: rhythm lengths in half beats`);
      } else ok(!bad(ev) && ev.every((e) => e.notes.length === 1), `${s}: task notes are single notes`);
      if (t.kind === 'seq') ok(inRange(ev.map((e) => e.notes[0])), `${s}: task keys on the keyboard`);
      if (t.kind === 'find') ok(t.notes.split(' ').every((x) => /^[A-G][#b]?$/.test(x)), `${s}: find notes have no octave`);
      if (t.fingers) {
        const f = t.fingers.split(' ').map(Number);
        ok(f.length === ev.length && f.every((x) => x >= 1 && x <= 5), `${s}: one finger (1-5) per note`);
      }
    }
    if (st.quiz) {
      const q = st.quiz;
      ok(q.q && q.why && q.options.length >= 2 && new Set(q.options).size === q.options.length, `${s}: quiz options`);
      ok(Number.isInteger(q.answer) && q.answer >= 0 && q.answer < q.options.length, `${s}: quiz answer index`);
    }
  });
}
ok(L.LESSONS.length >= 10, 'at least 10 lessons');
ok(L.LESSONS.every((l) => !/lesson \d/i.test(JSON.stringify(l))), 'lessons refer to each other by name, not number');

// scale tasks really are the scales they claim (spelled by Theory)
const scaleTask = (lesson, i) => L.LESSONS.find((l) => l.id === lesson).steps[i].task.notes;
const want = (tonic, id) => names(T.scale(T.parse(tonic), id).concat(T.transpose(T.parse(tonic), 'P8')));
ok(scaleTask('major', 1) === want('C4', 'major'), 'C major task');
ok(scaleTask('keys', 1) === want('G4', 'major'), 'G major task');
ok(scaleTask('keys', 3) === want('F4', 'major'), 'F major task');
ok(scaleTask('minor', 2) === want('A4', 'minor'), 'A minor task');
ok(T.steps('major') === 'W W H W W W H', 'major step pattern as taught');
// chord facts used in lesson text and quizzes
const ch = (r, id) => T.chord(T.parse(r + '4'), id).map(T.name).join(' ');
ok(ch('C', 'maj') === 'C E G' && ch('A', 'min') === 'A C E' && ch('G', 'maj') === 'G B D' && ch('D', 'min') === 'D F A', 'chords named in lessons');
const dia = T.diatonicChords(T.parse('C4'), 'major').map((c) => c.roman + ':' + c.symbol).join(' ');
ok(/^I:C ii:Dm iii:Em IV:F V:G vi:Am vii°:B(dim|°)/.test(dia), 'C major chords I ii iii IV V vi vii° (' + dia + ')');
ok(T.diatonicChords(T.parse('G4'), 'major')[3].symbol === 'C', 'IV of G is C');
ok(T.label(T.relativeMinor(T.parse('C4'))) === 'A', 'relative minor of C is A');
ok(T.between(T.parse('C4'), T.parse('G4')).id === 'P5' && T.between(T.parse('D4'), T.parse('F4')).id === 'm3', 'interval quiz answers');

// learning order: every lesson comes after the lessons it builds on
{
  const NEEDS = {
    names: ['keyboard'], hands: ['names'], steps: ['names'], sharps: ['steps'],
    treble: ['names', 'steps'], bass: ['treble', 'sharps'],
    rhythm: ['keyboard'], beat: ['rhythm'], lengths: ['beat'], meter: ['lengths'],
    major: ['steps', 'hands'], keys: ['major', 'sharps'], intervals: ['major'],
    melody: ['intervals', 'major'], chords: ['intervals'], minor: ['major', 'keys'],
    progressions: ['chords', 'minor', 'keys'], phrases: ['progressions', 'melody', 'chords'],
  };
  const pos = Object.fromEntries(L.LESSONS.map((l, i) => [l.id, i]));
  for (const [id, needs] of Object.entries(NEEDS)) {
    ok(id in pos && needs.every((n) => n in pos && pos[n] < pos[id]), `order: ${id} comes after ${needs.join(', ')}`);
  }
  ok(L.LESSONS.every((l) => l.id === 'keyboard' || l.id in NEEDS), 'every lesson has its prerequisites listed');
}

// melody lessons: the music matches what the text says about it
{
  const les = (id) => L.LESSONS.find((l) => l.id === id);
  const lastNote = (tune) => { const ev = L.parseTune(tune).filter((e) => e.notes.length); return ev[ev.length - 1].notes[0]; };
  const lesStaff = (id, i) => [].concat(L.LESSONS.find((l) => l.id === id).steps[i].staff)[0].notes;
  ok(lesStaff('treble', 2) === 'E4 G4 B4 D5 F5' && lesStaff('treble', 3) === 'F4 A4 C5 E5', 'treble lines and spaces as taught');
  ok(L.LESSONS.find((l) => l.id === 'bass').steps[1].staff.map((x) => x.notes).join(' / ') === 'G2 B2 D3 F3 A3 / A2 C3 E3 G3', 'bass lines and spaces as taught');
  ok(['E4 G4 B4 D5 F5'].every((x) => x.split(' ').every((n, i) => T.staffPlace(T.parse(n), 'treble') === ['on the bottom line', 'on the 2nd line from the bottom', 'on the 3rd line from the bottom', 'on the 4th line from the bottom', 'on the top line'][i])), 'treble line names match staff positions');
  const deg = (n) => T.scale(T.parse('C4'), 'major').findIndex((x) => T.pc(x) === T.pc(n)) + 1; // scale degree in C major
  const ph = les('phrases');
  ok(deg(lastNote(ph.steps[0].demo[0].tune)) === 5 && deg(lastNote(ph.steps[0].demo[1].tune)) === 1, 'question ends on the 5th, answer on the tonic');
  ok(deg(lastNote(ph.steps[1].demo[0].tune)) === 1 && deg(lastNote(ph.steps[1].demo[1].tune)) === 2, 'ending A on the tonic, ending B on the 2nd');
  ok(deg(lastNote(ph.steps[3].task.notes)) === 1, 'answer phrase task ends on the tonic');
  const seq = L.parseTune(les('melody').steps[4].task.notes).map((e) => e.notes[0]);
  const step = (a, b) => (b.oct * 7 + b.letter) - (a.oct * 7 + a.letter);
  ok(seq.length === 9 && [0, 1, 2].every((k) => step(seq[0], seq[3 * k]) === k && step(seq[3 * k], seq[3 * k + 1]) === 1 && step(seq[3 * k + 1], seq[3 * k + 2]) === 1), 'sequence: one 3-note motif moved up a step each time');
  const ode = L.parseTune(les('melody').steps[0].demo[0].tune).map((e) => e.notes[0]);
  ok(ode.slice(1).every((n, i) => Math.abs(step(ode[i], n)) <= 1), 'Ode to Joy demo moves only by step (or repeats)');
}

// ---- tunes ----
const tids = new Set();
for (const t of L.TUNES) {
  const tag = `tune ${t.id}`;
  ok(!tids.has(t.id) && /^[a-z-]+$/.test(t.id), `${tag}: unique id`);
  tids.add(t.id);
  ok(t.title && t.by && t.level && t.about && t.bpm > 30, `${tag}: details`);
  const ev = tryParse(t.notes);
  if (bad(ev)) { ok(false, `${tag}: parses (${ev.error})`); continue; }
  ok(ev.every((e) => e.notes.length <= 1), `${tag}: single notes (play-along)`);
  ok(ev[0].notes.length === 1, `${tag}: starts with a note`);
  const [tonic, kind] = t.key.split(' ');
  const pcs = new Set(T.scale(T.parse(tonic), kind).map((n) => T.name(n)));
  for (const x of t.extra || []) pcs.add(x);
  const notes = ev.flatMap((e) => e.notes);
  const outside = notes.filter((n) => !pcs.has(T.name(n)));
  ok(!outside.length, `${tag}: every note in ${t.key}${t.extra ? ' + ' + t.extra.join(' ') : ''} (outside: ${names(outside)})`);
  const [from, to] = L.rangeFor(ev);
  ok(from >= 48 && to <= 83 && (to + 1 - from) / 12 >= 2, `${tag}: keyboard ${from}-${to}`);
  const beats = ev.reduce((a, e) => a + e.beats, 0);
  ok(Number.isInteger(beats * 2), `${tag}: lengths in half beats (${beats})`);
  ok(/^[2-6]\/[48]$/.test(t.time), `${tag}: time signature`);
  const last = ev[ev.length - 1].notes[0] || ev[ev.length - 2].notes[0];
  const triad = T.chord(T.parse(tonic), kind === 'minor' ? 'min' : 'maj').map(T.pc);
  ok(triad.includes(T.pc(last)), `${tag}: ends on a note of the tonic chord ${tonic} ${kind}`);
  ok(L.LEVELS.includes(t.level), `${tag}: level ${t.level} is one of LEVELS`);
  if (t.hand) ok(notes.every((n) => L.fingerFor(t.hand, n)), `${tag}: stays in the five-finger position on ${t.hand}`);
  // bars: pickup, then whole bars (unit = quarter notes per data beat)
  const [tn, td] = t.time.split('/').map(Number);
  const barBeats = (tn * (4 / td)) / t.unit;
  ok(t.unit > 0 && t.pickup >= 0 && t.pickup < barBeats, `${tag}: unit ${t.unit}, pickup ${t.pickup}`);
  ok(Math.abs(((beats - t.pickup) / barBeats) - Math.round((beats - t.pickup) / barBeats)) < 1e-6, `${tag}: whole bars after the pickup (${beats} beats, bars of ${barBeats})`);
  // chords: parse, same length as the tune, and they fit the melody
  let ch;
  try { ch = L.parseChords(t.chords); } catch (e) { ok(false, `${tag}: chords parse (${e.message})`); continue; }
  ok(Math.abs(ch.reduce((a, c) => a + c.beats, 0) - beats) < 1e-6, `${tag}: chords last as long as the tune`);
  // the melody mostly sits on chord tones: by time, at least 70% of the melody overall (fast
  // ornaments like the Turkish March turns are mostly passing notes), and at
  // least 1/3 under every single chord (passing notes are normal, a wrong chord is not)
  let on = 0, all = 0, worst = 1, worstSym = '';
  for (const c of ch) {
    if (!c.notes) continue;
    let cOn = 0, cAll = 0;
    for (const e of ev) {
      if (!e.notes.length) continue;
      const len = Math.min(e.at + e.beats, c.at + c.beats) - Math.max(e.at, c.at);
      if (len <= 1e-6) continue;
      cAll += len;
      if (c.notes.some((n) => T.pc(n) === T.pc(e.notes[0]))) cOn += len;
    }
    on += cOn; all += cAll;
    if (cAll && cOn / cAll < worst) { worst = cOn / cAll; worstSym = `${c.symbol} at beat ${c.at}`; }
  }
  ok(all === 0 || (on / all >= 0.7 && worst >= 1 / 3), `${tag}: melody fits the chords (${Math.round((100 * on) / all)}% on chord tones; weakest ${worstSym} ${Math.round(worst * 100)}%)`);
  ok(ch.every((c) => !c.notes || L.voicing(c.notes).every((m) => m >= 40 && m <= 59)), `${tag}: accompaniment stays below the melody`);
  ok(/Traditional|\d{4}/.test(t.by), `${tag}: traditional or dated (out of copyright)`);
}

console.log(`${checks - failures}/${checks} checks passed`);
if (failures) process.exit(1);
