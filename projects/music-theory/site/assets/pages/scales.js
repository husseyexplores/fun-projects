/* Scales: explorer (tonic, scale), diatonic chords, and the modes table. */
(() => {
  'use strict';
  const T = Theory, { $, h } = MTUI;
  const ORDER = ['major', 'minor', 'harmonic-minor', 'melodic-minor', 'dorian', 'phrygian', 'lydian', 'mixolydian', 'locrian', 'major-pent', 'minor-pent', 'blues'];
  const LIKE = {
    major: 'Plain major', dorian: 'Minor with a bright ♮6', phrygian: 'Minor with a dark ♭2', lydian: 'Major with a dreamy ♯4',
    mixolydian: 'Major with a bluesy ♭7', minor: 'Plain natural minor', locrian: 'Diminished: ♭2 and ♭5',
  };
  const scaleName = (id) => T.SCALES[id].name + (T.SCALES[id].alt ? ` (${T.SCALES[id].alt})` : '');

  document.addEventListener('DOMContentLoaded', () => {
    const rootSel = $('#root'), scaleSel = $('#scale');
    MTUI.fillSelect(rootSel, MTUI.rootOptions(), 'C');
    MTUI.fillSelect(scaleSel, ORDER.map((id) => [id, scaleName(id)]), 'major');
    // deep link: scales.html#D-dorian
    const m = /^#([A-G][#b]?)-([\w-]+)$/.exec(location.hash);
    if (m && T.ROOTS.includes(m[1]) && T.SCALES[m[2]]) { rootSel.value = m[1]; scaleSel.value = m[2]; }

    const kb = new MTUI.Keyboard($('#kb'), { from: 48, to: 83 });
    let fb = null, notes = [];
    MTUI.guitarToggle($('#guitar'), $('#fb-wrap'), () => { fb ||= new MTUI.Fretboard($('#fb')); fb.markNotes(notes); });

    function update() {
      const tonic = T.parse(rootSel.value + '4'), id = scaleSel.value, S = T.SCALES[id];
      const s = T.scale(tonic, id);
      notes = s.concat(T.transpose(tonic, 'P8'));
      $('#name').textContent = `${T.label(tonic)} ${scaleName(id).replace(/^(\w)/, (c) => c.toLowerCase())}`;
      $('#notes').textContent = s.map(T.label).join('  ');
      const info = [`Steps: ${T.steps(id)}`, `Degrees: ${S.ivls.map((i) => T.DEGREE_NAMES[i]).join(' ')}`];
      if (id === 'major' || id === 'minor') {
        const sig = T.keySignature(tonic, id);
        const n = sig.sharps || sig.flats;
        info.push(n ? `Key signature: ${n} ${sig.sharps ? 'sharp' : 'flat'}${n > 1 ? 's' : ''} (${sig.notes.map(T.label).join(' ')})` : 'Key signature: no sharps or flats');
        const rel = id === 'major' ? T.relativeMinor(tonic) : T.relativeMajor(tonic);
        info.push(`Relative ${id === 'major' ? 'minor' : 'major'}: ${T.label(rel)}`);
      }
      if (S.mode && S.mode > 1 && id !== 'minor') {
        // parent major: the major scale whose degree number "mode" is this tonic
        const c = T.parse('C4');
        const p = T.transpose(tonic, T.between(c, T.scale(c, 'major')[S.mode - 1]).id, -1);
        info.push(`Same notes as ${T.label(p)} major, starting on its ${['', '1st', '2nd', '3rd', '4th', '5th', '6th', '7th'][S.mode]} note`);
      }
      $('#info').textContent = info.join(' · ');
      if (T.hasDouble(s)) {
        const alt = MTUI.simpler(rootSel.value, (r) => T.scale(r, id));
        $('#info').append(h('br'), h('span', { class: 'warn', text: `Needs double sharps or flats${alt ? `: usually written as ${T.label(T.parse(alt))} ${scaleName(id).toLowerCase()}` : ''}.` }));
      }
      kb.markNotes(notes);
      if (fb && !$('#fb-wrap').hidden) fb.markNotes(notes);

      const wrap = $('#chords-wrap');
      wrap.hidden = s.length !== 7;
      if (s.length === 7) {
        $('#chords').replaceChildren(...T.diatonicChords(tonic, id).map((c) => {
          const b = h('button', { type: 'button', title: c.notes.map(T.label).join(' ') }, h('b', { text: c.roman }), ' ' + c.symbol);
          b.addEventListener('click', () => { MTAudio.play(c.notes.map(T.midi), { mode: 'harmonic' }); kb.markNotes(c.notes); });
          return h('li', {}, b);
        }));
      }
    }
    const play = (down) => {
      kb.markNotes(notes);
      const ms = notes.map(T.midi);
      MTAudio.play(down ? ms.reverse() : ms, { mode: 'scale' });
    };
    rootSel.addEventListener('change', () => { update(); play(false); });
    scaleSel.addEventListener('change', () => { update(); play(false); });
    $('#play-up').addEventListener('click', () => play(false));
    $('#play-down').addEventListener('click', () => play(true));

    // modes table (from C) — tap to load
    $('#modes').replaceChildren(...T.MODES.map((id, i) => {
      const S = T.SCALES[id];
      const tr = h('tr', { class: 'pick', tabindex: 0, title: 'Show' },
        h('td', {}, h('b', { text: id === 'major' ? 'Ionian' : id === 'minor' ? 'Aeolian' : S.name })),
        h('td', { text: `${i + 1}${['st', 'nd', 'rd'][i] || 'th'} note of major` }),
        h('td', { text: LIKE[id] }), h('td', { text: T.steps(id) }));
      const go = () => { scaleSel.value = id; update(); play(false); $('#scale').scrollIntoView({ block: 'center', behavior: 'smooth' }); };
      tr.addEventListener('click', go);
      tr.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); go(); } });
      return tr;
    }));
    update();
  });
})();
