/* Intervals: explorer (root, interval, direction) and the table of intervals. */
(() => {
  'use strict';
  const T = Theory, { $, h } = MTUI;
  const LIST = ['P1', 'm2', 'M2', 'm3', 'M3', 'P4', 'A4', 'd5', 'P5', 'm6', 'M6', 'm7', 'M7', 'P8'];

  document.addEventListener('DOMContentLoaded', () => {
    const rootSel = $('#root'), ivlSel = $('#ivl');
    MTUI.fillSelect(rootSel, MTUI.rootOptions(), 'C');
    MTUI.fillSelect(ivlSel, LIST.map((id) => [id, `${T.INTERVALS[id].name} (${id})`]), 'M3');
    const kb = new MTUI.Keyboard($('#kb'), { from: 48, to: 83 });
    let dir = 'up', notes = [];

    function update() {
      const root = T.parse(rootSel.value + '4');
      const id = ivlSel.value, I = T.INTERVALS[id];
      const other = T.transpose(root, id, dir === 'down' ? -1 : 1);
      notes = [root, other];
      $('#name').textContent = I.name;
      $('#notes').textContent = `${T.label(root)} ${dir === 'down' ? 'down' : 'up'} to ${T.label(other)}`;
      const inv = ({ P: 'P', M: 'm', m: 'M', A: 'd', d: 'A' })[id[0]] + (9 - Number(id.slice(1)));
      $('#info').textContent = `${I.semis} semitone${I.semis === 1 ? '' : 's'}, ${I.steps + 1 === 1 ? 'same letter' : (I.steps + 1) + ' letter names'}` +
        (id !== 'P1' && id !== 'P8' ? ` · inverts to a ${T.INTERVALS[inv].name.toLowerCase()}` : '') +
        (T.hasDouble(notes) ? ' · uses a double sharp/flat in this spelling' : '');
      kb.markNotes(notes);
    }
    const play = (mode) => MTAudio.play(notes.map(T.midi), { mode });

    rootSel.addEventListener('change', () => { update(); play('melodic'); });
    ivlSel.addEventListener('change', () => { update(); play('melodic'); });
    for (const b of $('#dir').querySelectorAll('button')) {
      b.addEventListener('click', () => {
        dir = b.dataset.v;
        for (const x of $('#dir').querySelectorAll('button')) x.setAttribute('aria-pressed', String(x === b));
        update(); play('melodic');
      });
    }
    $('#play-mel').addEventListener('click', () => play('melodic'));
    $('#play-harm').addEventListener('click', () => play('harmonic'));

    const c = T.parse('C4');
    $('#table').replaceChildren(...LIST.map((id) => {
      const I = T.INTERVALS[id];
      const tr = h('tr', { class: 'pick', tabindex: 0, title: 'Play' },
        h('td', { text: I.name }), h('td', { text: id }), h('td', { class: 'num', text: String(I.semis) }),
        h('td', { text: `C → ${T.label(T.transpose(c, id))}` }));
      const go = () => { ivlSel.value = id; update(); play('melodic'); };
      tr.addEventListener('click', go);
      tr.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); go(); } });
      return tr;
    }));
    update();
  });
})();
