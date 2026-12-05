/* Circle of fifths: SVG circle (built once), selected key's signature, scale and chords. */
(() => {
  'use strict';
  const T = Theory, { $, h } = MTUI;
  const NS = 'http://www.w3.org/2000/svg';
  const sv = (tag, attrs = {}, text) => {
    const e = document.createElementNS(NS, tag);
    for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
    if (text != null) e.textContent = text;
    return e;
  };
  const C = 200, R_OUT = 196, R_MID = 128, R_IN = 74;
  const pt = (r, a) => [C + r * Math.cos(a), C + r * Math.sin(a)];
  function sector(r1, r2, a1, a2) {
    const [x1, y1] = pt(r2, a1), [x2, y2] = pt(r2, a2), [x3, y3] = pt(r1, a2), [x4, y4] = pt(r1, a1);
    return `M${x1} ${y1}A${r2} ${r2} 0 0 1 ${x2} ${y2}L${x3} ${y3}A${r1} ${r1} 0 0 0 ${x4} ${y4}Z`;
  }
  const sigText = (sig) => (sig.sharps ? sig.sharps + '♯' : sig.flats ? sig.flats + '♭' : '0');

  document.addEventListener('DOMContentLoaded', () => {
    const slots = T.circle();
    const kb = new MTUI.Keyboard($('#kb'), { from: 60, to: 83 });
    let sel = 0, spelling = 0, mode = 'major', notes = [];

    const svg = sv('svg', { viewBox: '0 0 400 400', role: 'group', 'aria-label': 'Circle of fifths: tap a key' });
    const groups = slots.map((s, i) => {
      const a = ((i * 30 - 90 - 15) * Math.PI) / 180, b = ((i * 30 - 90 + 15) * Math.PI) / 180, mid = (i * 30 - 90) * Math.PI / 180;
      const g = sv('g', { class: 'slot', tabindex: 0, role: 'button', 'aria-label': `${s.majors.map(T.label).join(' or ')} major, ${s.minors.map(T.label).join(' or ')} minor` });
      g.append(sv('path', { class: 'outer', d: sector(R_MID, R_OUT, a, b) }), sv('path', { class: 'inner', d: sector(R_IN, R_MID, a, b) }));
      const two = s.majors.length > 1;
      const [mx, my] = pt(176, mid), [gx, gy] = pt(146, mid), [nx, ny] = pt(101, mid);
      g.append(sv('text', { x: mx, y: my, ...(two ? { style: 'font-size:12.5px' } : {}) }, s.majors.map(T.label).join('/')));
      g.append(sv('text', { class: 'sig', x: gx, y: gy }, s.sigs.map(sigText).join('/')));
      g.append(sv('text', { class: 'min', x: nx, y: ny, ...(two ? { style: 'font-size:10.5px' } : {}) }, s.minors.map((m) => T.label(m).toLowerCase()).join('/')));
      const pick = () => {
        if (sel === i && s.majors.length > 1) spelling = (spelling + 1) % s.majors.length; else { sel = i; spelling = 0; }
        update(true);
      };
      g.addEventListener('click', pick);
      g.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pick(); }
        if (e.key === 'ArrowRight' || e.key === 'ArrowDown') { e.preventDefault(); groups[(i + 1) % 12].focus(); }
        if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') { e.preventDefault(); groups[(i + 11) % 12].focus(); }
      });
      svg.append(g);
      return g;
    });
    svg.append(sv('circle', { class: 'hub', cx: C, cy: C, r: R_IN - 4 }));
    const hub1 = sv('text', { x: C, y: C - 9 }), hub2 = sv('text', { class: 'hub-text', x: C, y: C + 13 });
    svg.append(hub1, hub2);
    $('#circle').append(svg);

    function update(sound) {
      const s = slots[sel];
      const major = s.majors[spelling], minor = s.minors[spelling], sig = s.sigs[spelling];
      const tonic = mode === 'major' ? major : minor;
      const sc = T.scale(tonic, mode);
      notes = sc.concat(T.transpose(tonic, 'P8'));
      groups.forEach((g, i) => {
        g.classList.toggle('sel', i === sel);
        g.classList.toggle('near', i === (sel + 1) % 12 || i === (sel + 11) % 12);
        g.setAttribute('aria-pressed', String(i === sel));
      });
      const keyName = `${T.label(tonic)} ${mode}`;
      hub1.textContent = mode === 'major' ? T.label(major) : T.label(minor).toLowerCase();
      hub2.textContent = mode;
      $('#name').textContent = keyName;
      $('#notes').textContent = sc.map(T.label).join('  ');
      const n = sig.sharps || sig.flats;
      $('#info').textContent = (n ? `${n} ${sig.sharps ? 'sharp' : 'flat'}${n > 1 ? 's' : ''}: ${sig.notes.map(T.label).join(' ')}` : 'No sharps or flats') +
        ` · relative ${mode === 'major' ? 'minor' : 'major'}: ${mode === 'major' ? T.label(minor) + ' minor' : T.label(major) + ' major'}` +
        (s.majors.length > 1 ? ` · also written as ${T.label(mode === 'major' ? s.majors[1 - spelling] : s.minors[1 - spelling])} (tap again)` : '');
      kb.markNotes(notes);
      $('#chords').replaceChildren(...T.diatonicChords(tonic, mode).map((c) => {
        const b = h('button', { type: 'button', title: c.notes.map(T.label).join(' ') }, h('b', { text: c.roman }), ' ' + c.symbol);
        b.addEventListener('click', () => { MTAudio.play(c.notes.map(T.midi), { mode: 'harmonic' }); kb.markNotes(c.notes); });
        return h('li', {}, b);
      }));
      const iv = T.transpose(tonic, 'P4'), v = T.transpose(tonic, 'P5');
      const kn = (x) => (mode === 'major' ? T.label(x) + ' major' : T.label(x) + ' minor');
      $('#neighbours').textContent = `Next door: ${kn(iv)} (counter-clockwise) and ${kn(v)} (clockwise), the keys a 4th and a 5th up. Each differs from ${keyName} by one note.`;
      if (sound) MTAudio.play(notes.map(T.midi), { mode: 'scale' });
    }
    for (const b of $('#mode').querySelectorAll('button')) {
      b.addEventListener('click', () => {
        mode = b.dataset.v;
        for (const x of $('#mode').querySelectorAll('button')) x.setAttribute('aria-pressed', String(x === b));
        update(true);
      });
    }
    $('#play').addEventListener('click', () => { kb.markNotes(notes); MTAudio.play(notes.map(T.midi), { mode: 'scale' }); });
    update(false);
  });
})();
