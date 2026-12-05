/* Chords: explorer (root, quality, inversion) and the table of chord types. */
(() => {
  'use strict';
  const T = Theory, { $, h } = MTUI;
  const ORDER = T.TRIADS.concat(T.SEVENTHS);
  const INV = ['Root position', '1st inversion (3rd in the bass)', '2nd inversion (5th in the bass)', '3rd inversion (7th in the bass)'];

  document.addEventListener('DOMContentLoaded', () => {
    const rootSel = $('#root'), chordSel = $('#chord'), invSel = $('#inv');
    MTUI.fillSelect(rootSel, MTUI.rootOptions(), 'C');
    MTUI.fillSelect(chordSel, ORDER.map((id) => [id, T.CHORDS[id].name]), 'maj');
    const kb = new MTUI.Keyboard($('#kb'), { from: 48, to: 83 });
    let fb = null, notes = [], rootIndex = 0;
    MTUI.guitarToggle($('#guitar'), $('#fb-wrap'), () => { fb ||= new MTUI.Fretboard($('#fb')); fb.markNotes(notes, { root: rootIndex }); });

    function fillInversions() {
      const n = T.CHORDS[chordSel.value].ivls.length;
      const keep = Math.min(Number(invSel.value) || 0, n - 1);
      const sus = /^sus/.test(chordSel.value);
      MTUI.fillSelect(invSel, INV.slice(0, n).map((t, i) => [String(i), sus && i === 1 ? t.replace('3rd', chordSel.value === 'sus2' ? '2nd' : '4th') : t]), String(keep));
    }
    function update() {
      const root = T.parse(rootSel.value + (T.CHORDS[chordSel.value].ivls.length > 3 ? '3' : '4'));
      const id = chordSel.value, C = T.CHORDS[id], inv = Number(invSel.value);
      notes = T.fit(T.chord(root, id, inv));
      rootIndex = (C.ivls.length - inv) % C.ivls.length;
      const sym = T.chordSymbol(root, id);
      $('#name').textContent = `${T.label(root)} ${C.name.replace(/^(\w)(?=[a-z])/, (x) => x.toLowerCase())}` + (inv ? `, ${INV[inv].split(' (')[0]}` : '');
      $('#notes').textContent = notes.map(T.label).join('  ');
      $('#info').textContent = `Symbol: ${sym} · Formula: ${C.ivls.map((i) => T.DEGREE_NAMES[i]).join(' ')}` +
        (inv ? ` · slash chord: ${sym}/${T.label(notes[0])}` : '');
      if (T.hasDouble(notes)) {
        const alt = MTUI.simpler(rootSel.value, (r) => T.chord(r, id));
        $('#info').append(h('br'), h('span', { class: 'warn', text: `Needs double sharps or flats${alt ? `: usually written as ${T.chordSymbol(T.parse(alt), id)}` : ''}.` }));
      }
      kb.markNotes(notes, { root: rootIndex });
      if (fb && !$('#fb-wrap').hidden) fb.markNotes(notes, { root: rootIndex });
    }
    const play = (mode) => MTAudio.play(notes.map(T.midi), { mode, roll: mode === 'harmonic' ? 0.015 : 0 });

    rootSel.addEventListener('change', () => { update(); play('harmonic'); });
    chordSel.addEventListener('change', () => { fillInversions(); update(); play('harmonic'); });
    invSel.addEventListener('change', () => { update(); play('harmonic'); });
    $('#play-block').addEventListener('click', () => play('harmonic'));
    $('#play-arp').addEventListener('click', () => play('melodic'));

    const c = T.parse('C4');
    $('#table').replaceChildren(...ORDER.map((id) => {
      const C = T.CHORDS[id];
      const tr = h('tr', { class: 'pick', tabindex: 0, title: 'Play' },
        h('td', { text: C.name }), h('td', { text: 'C' + C.sym }),
        h('td', { text: C.ivls.map((i) => T.DEGREE_NAMES[i]).join(' ') }),
        h('td', { text: T.chord(c, id).map(T.label).join(' ') }));
      const go = () => { chordSel.value = id; fillInversions(); update(); play('harmonic'); };
      tr.addEventListener('click', go);
      tr.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); go(); } });
      return tr;
    }));
    fillInversions();
    update();
  });
})();
