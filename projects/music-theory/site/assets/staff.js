/* Sheet music: draws notes on a staff as SVG (no fonts needed). Exposes window.MTStaff.
 *
 *   MTStaff.draw(el, events, opts) → { setNow(i), mark(i, cls), clear() }
 *     events: MTLearn.parseTune events ({ notes, beats, at }).
 *     opts.clef: 'treble' | 'bass' (default: picked from the notes)
 *     opts.key:  'G major' etc. → key signature, and accidentals only where the key doesn't cover them
 *     opts.time: '3/4' (drawn, and bars every bar's worth of beats); opts.unit: quarter notes per
 *                data beat (0.5 when the data counts eighths); opts.pickup: beats before the first bar
 *     opts.plain: true → whole-note heads evenly spaced, no bars/time (for single notes and lessons)
 *     opts.labels: true → note names under the notes
 *     opts.chords: MTLearn.parseChords list → chord names above the staff where each chord starts
 *   Notes crossing a bar line are split and tied; odd lengths are split into standard ones.
 *   Lines wrap to the element's width (redraw on resize is the caller's job).
 *
 * Staff positions come from letters, never from MIDI numbers: step = oct·7 + letter, so E4 is
 * the treble clef's bottom line and G2 the bass clef's bottom line.
 */
(() => {
  'use strict';
  const T = window.Theory;
  const NS = 'http://www.w3.org/2000/svg';
  const GAP = 9; // space between staff lines, px
  const REF = T.CLEF_BOTTOM; // step index of each clef's bottom line (E4, G2)
  const SHARP_POS = { treble: ['F5', 'C5', 'G5', 'D5', 'A4', 'E5', 'B4'], bass: ['F3', 'C3', 'G3', 'D3', 'A2', 'E3', 'B2'] };
  const FLAT_POS = { treble: ['B4', 'E5', 'A4', 'D5', 'G4', 'C5', 'F4'], bass: ['B2', 'E3', 'A2', 'D3', 'G2', 'C3', 'F2'] };
  const STD = [6, 4, 3, 2, 1.5, 1, 0.75, 0.5, 0.25]; // drawable lengths in quarter notes

  const step = T.staffStep;
  function svg(tag, attrs = {}) {
    const e = document.createElementNS(NS, tag);
    for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
    return e;
  }
  const accSym = (a) => (a === 0 ? '♮' : a > 0 ? '♯'.repeat(a) : '♭'.repeat(-a));

  // split a length (quarters) into drawable ones, longest first
  function split(q) {
    const out = [];
    let left = q;
    while (left > 0.001) {
      const s = STD.find((x) => x <= left + 0.001) || left;
      out.push(s);
      left -= s;
    }
    return out;
  }

  // Clefs drawn in a 30 × 80 box where the staff lines are y = 20, 30, 40, 50, 60.
  function clef(kind) {
    const g = svg('g', { class: 'clef' });
    if (kind === 'bass') {
      g.append(svg('path', { d: 'M5 31 C5 22 22 19 25 30 C28 43 15 56 3 62', fill: 'none', stroke: 'currentColor', 'stroke-width': 2.6, 'stroke-linecap': 'round' }));
      g.append(svg('circle', { cx: 7, cy: 31, r: 3.6, fill: 'currentColor' }));
      g.append(svg('circle', { cx: 30, cy: 25, r: 1.9, fill: 'currentColor' }));
      g.append(svg('circle', { cx: 30, cy: 35, r: 1.9, fill: 'currentColor' }));
    } else {
      // spine from the tail up to the top loop, down across, round the G line in a spiral
      g.append(svg('path', {
        d: 'M12 70 C16 73 19 69 18 64 L15 18 C14 10 18 3 21 6 C24 10 19 19 12 26 C5 33 4 43 9 49 C14 55 23 54 24 46 C25 39 17 36 13 41 C10 45 13 50 16 50',
        fill: 'none', stroke: 'currentColor', 'stroke-width': 2.3, 'stroke-linecap': 'round', 'stroke-linejoin': 'round',
      }));
      g.append(svg('circle', { cx: 11, cy: 69, r: 2.8, fill: 'currentColor' }));
    }
    return g;
  }

  function draw(el, events, opts = {}) {
    const notesAll = events.flatMap((e) => e.notes);
    const clefKind = opts.clef || (notesAll.length && notesAll.filter((n) => T.midi(n) < 57).length > notesAll.length / 2 ? 'bass' : 'treble');
    const ref = REF[clefKind];
    // key signature
    const keyAcc = {};
    let sig = { sharps: 0, flats: 0 };
    if (opts.key) {
      const [tonic, kind] = opts.key.split(' ');
      sig = T.keySignature(T.parse(tonic), kind === 'minor' ? 'minor' : 'major');
      for (const n of sig.notes) keyAcc[n.letter] = n.acc;
    }
    const unit = opts.unit || 1;
    const [tn, td] = (opts.time || '4/4').split('/').map(Number);
    const barBeats = (tn * (4 / td)) / unit; // data beats per bar
    const plain = !!opts.plain;

    // ---- pieces: events split at bar lines and into drawable lengths ----
    const pieces = []; // { i, notes, q, tie (tied from previous), bar }
    if (plain) {
      events.forEach((e, i) => pieces.push({ i, notes: e.notes, q: 4, tie: false, bar: 0, at: e.at }));
    } else {
      const pickup = opts.pickup || 0;
      const barOf = (at) => (at < pickup - 1e-6 ? 0 : Math.floor((at - pickup) / barBeats + 1e-6) + (pickup > 0 ? 1 : 0));
      const barStart = (b) => (pickup > 0 ? (b === 0 ? 0 : pickup + (b - 1) * barBeats) : b * barBeats);
      events.forEach((e, i) => {
        let at = e.at, left = e.beats, first = true;
        while (left > 1e-6) {
          const b = barOf(at);
          const room = barStart(b + 1) - at;
          const len = Math.min(left, room > 1e-6 ? room : left);
          let pat = at;
          for (const q of split(len * unit)) {
            pieces.push({ i, notes: e.notes, q, tie: !first && e.notes.length > 0, bar: b, at: pat });
            pat += q / unit;
            first = false;
          }
          at += len; left -= len;
        }
      });
    }

    // ---- widths ----
    const headW = GAP * 1.3;
    const clefW = 34, keyW = (sig.sharps + sig.flats) * 9 + (sig.sharps + sig.flats ? 6 : 0), timeW = plain ? 0 : 26;
    const pieceW = (p) => (plain ? 46 : Math.max(headW + 12, 16 + 22 * Math.sqrt(p.q)) + (p.acc != null ? 11 : 0));
    // accidentals: shown when the note differs from what the key / earlier note in the bar says
    let barState = {}, lastBar = -1;
    for (const p of pieces) {
      if (p.bar !== lastBar) { barState = {}; lastBar = p.bar; }
      const n = p.notes[0];
      if (!n || p.tie) continue;
      const k = n.letter + ':' + n.oct;
      const cur = k in barState ? barState[k] : (keyAcc[n.letter] || 0);
      if (n.acc !== cur) p.acc = n.acc;
      barState[k] = n.acc;
    }
    const bars = [];
    for (const p of pieces) (bars[p.bar] ||= []).push(p);
    const barList = bars.filter(Boolean);
    const W = Math.max(240, el.clientWidth || 600);

    // ---- systems: as many whole bars as fit on a line ----
    const systems = [];
    let cur = null;
    barList.forEach((bar, bi) => {
      const bw = bar.reduce((a, p) => a + pieceW(p), 0) + 12;
      const head = clefW + keyW + (bi === 0 ? timeW : 0) + 8;
      if (!cur || cur.w + bw > W - 4) { cur = { bars: [], w: head, first: bi === 0 }; systems.push(cur); }
      cur.bars.push(bar);
      cur.w += bw;
    });

    // ---- draw ----
    const top = GAP * 5, H = GAP * 14, bottom = top + 4 * GAP;
    const yOf = (n) => bottom - (step(n) - ref) * (GAP / 2);
    const groups = new Map(); // event index → [svg groups]
    const box = document.createElement('div');
    box.className = 'staff' + (plain ? ' plain' : '');
    let lastHead = null; // for ties: { x, y } of the previous piece's head
    systems.forEach((sys, si) => {
      const sv = svg('svg', { viewBox: `0 0 ${W} ${H}`, width: W, height: H, role: 'img' });
      sv.style.maxWidth = '100%';
      const lineEnd = plain ? sys.w + 10 : W - 2;
      for (let l = 0; l < 5; l++) sv.append(svg('line', { x1: 0, x2: lineEnd, y1: top + l * GAP, y2: top + l * GAP, class: 'sl' }));
      const c = clef(clefKind);
      c.setAttribute('transform', `translate(2 ${top - 2 * GAP}) scale(${GAP / 10})`);
      sv.append(c);
      let x = clefW;
      // key signature
      const pos = sig.sharps ? SHARP_POS[clefKind].slice(0, sig.sharps) : FLAT_POS[clefKind].slice(0, sig.flats);
      for (const name of pos) {
        const t = svg('text', { x, y: yOf(T.parse(name)) + (sig.sharps ? 4 : 3), class: 'acc' });
        t.textContent = sig.sharps ? '♯' : '♭';
        sv.append(t);
        x += 9;
      }
      if (keyW) x += 6;
      if (sys.first && !plain) {
        for (const [i, d] of [[0, tn], [1, td]]) {
          const t = svg('text', { x: x + 6, y: top + GAP * (i ? 3.6 : 1.6), class: 'tsig' });
          t.textContent = String(d);
          sv.append(t);
        }
        x += timeW;
      }
      x += 8;
      sys.bars.forEach((bar, bi) => {
        for (const p of bar) {
          const g = svg('g', { class: 'n', 'data-i': p.i });
          const w = pieceW(p);
          const hx = x + (p.acc != null ? 11 : 0) + headW / 2 + 2;
          const n = p.notes[0];
          if (n) {
            const y = yOf(n);
            // ledger lines
            const d = step(n) - ref;
            for (let k = -2; k >= d; k -= 2) g.append(svg('line', { x1: hx - headW * 0.85, x2: hx + headW * 0.85, y1: bottom - k * GAP / 2, y2: bottom - k * GAP / 2, class: 'sl' }));
            for (let k = 10; k <= d; k += 2) g.append(svg('line', { x1: hx - headW * 0.85, x2: hx + headW * 0.85, y1: bottom - k * GAP / 2, y2: bottom - k * GAP / 2, class: 'sl' }));
            if (p.acc != null) {
              const t = svg('text', { x: x, y: y + 4, class: 'acc' });
              t.textContent = accSym(p.acc);
              g.append(t);
            }
            const q = p.q, base = q >= 6 ? 4 : q >= 3 && q < 4 ? 2 : q === 1.5 ? 1 : q === 0.75 ? 0.5 : q;
            const dotted = [6, 3, 1.5, 0.75].includes(q);
            const hollow = base >= 2;
            g.append(svg('ellipse', { cx: hx, cy: y, rx: headW / 2, ry: GAP * 0.42, transform: `rotate(-20 ${hx} ${y})`, class: hollow ? 'hh' : 'hf' }));
            if (dotted) g.append(svg('circle', { cx: hx + headW / 2 + 4, cy: (d % 2 === 0 ? y - GAP / 2 : y), r: 1.6, class: 'dot' }));
            if (base < 4 && !plain) {
              const up = d < 4;
              const sx = up ? hx + headW / 2 - 0.6 : hx - headW / 2 + 0.6;
              const sy2 = up ? y - GAP * 3.4 : y + GAP * 3.4;
              g.append(svg('line', { x1: sx, x2: sx, y1: y, y2: sy2, class: 'stem' }));
              const flags = base <= 0.25 ? 2 : base <= 0.5 ? 1 : 0;
              for (let f = 0; f < flags; f++) {
                const fy = sy2 + (up ? f * 7 : -f * 7);
                g.append(svg('path', { d: up ? `M${sx} ${fy} c 2 6 9 8 7 16` : `M${sx} ${fy} c 2 -6 9 -8 7 -16`, class: 'flag' }));
              }
            }
            if (p.tie && lastHead && lastHead.sys === si) {
              const ty = y + (d < 4 ? GAP * 0.7 : -GAP * 0.7), dir = d < 4 ? 1 : -1;
              g.append(svg('path', { d: `M${lastHead.x + 4} ${ty} Q ${(lastHead.x + hx) / 2} ${ty + dir * 7} ${hx - 4} ${ty}`, class: 'tie' }));
            }
            if (opts.labels) {
              const t = svg('text', { x: hx, y: H - 6, class: 'nl' });
              t.textContent = T.label(n);
              g.append(t);
            }
            lastHead = { x: hx, sys: si };
          } else {
            // rests
            const r = p.q, mid = top + 2 * GAP;
            if (r >= 4) g.append(svg('rect', { x: hx - 5, y: top + GAP, width: 10, height: GAP / 2, class: 'rest' }));
            else if (r >= 2) g.append(svg('rect', { x: hx - 5, y: mid - GAP / 2, width: 10, height: GAP / 2, class: 'rest' }));
            else if (r >= 1) g.append(svg('path', { d: `M${hx - 2} ${mid - 13} l5 6 l-5 5 l5 6 c-6 -2 -7 3 -2 6`, class: 'rest-q' }));
            else {
              g.append(svg('circle', { cx: hx - 2, cy: mid - 3, r: 2, class: 'rest' }));
              g.append(svg('path', { d: `M${hx - 2} ${mid - 1} q4 1 6 -3 l-5 13`, class: 'rest-q' }));
            }
            if (r === 1.5 || r === 3 || r === 0.75) g.append(svg('circle', { cx: hx + 8, cy: mid - GAP / 2, r: 1.6, class: 'dot' }));
            lastHead = null;
          }
          // chord name(s) starting during this piece
          for (const ch of opts.chords || []) {
            if (!ch.notes || ch.at < p.at - 1e-6 || ch.at >= p.at + p.q / unit - 1e-6) continue;
            const t = svg('text', { x: x + 2, y: top - GAP * 2.6, class: 'cn' });
            t.textContent = ch.symbol;
            sv.append(t);
          }
          sv.append(g);
          (groups.get(p.i) || groups.set(p.i, []).get(p.i)).push(g);
          x += w;
        }
        if (!plain) {
          x += 4;
          const last = si === systems.length - 1 && bi === sys.bars.length - 1;
          sv.append(svg('line', { x1: x, x2: x, y1: top, y2: bottom, class: last ? 'bl end' : 'bl' }));
          if (last) sv.append(svg('line', { x1: x - 4, x2: x - 4, y1: top, y2: bottom, class: 'bl' }));
          x += 8;
        }
      });
      if (!plain) {
        // stretch the staff lines to the last bar line
        for (const l of sv.querySelectorAll(':scope > line.sl')) l.setAttribute('x2', x - 8);
      }
      box.append(sv);
    });
    el.replaceChildren(box);

    const each = (i, fn) => (groups.get(i) || []).forEach(fn);
    let now = -1;
    return {
      setNow(i) {
        if (now >= 0) each(now, (g) => g.classList.remove('now'));
        now = i;
        if (i >= 0) {
          each(i, (g) => g.classList.add('now'));
          const g = (groups.get(i) || [])[0];
          if (g) {
            const r = g.getBoundingClientRect();
            if (r.bottom > innerHeight || r.top < 60) g.closest('svg').scrollIntoView({ block: 'nearest' });
          }
        }
      },
      mark(i, cls) { each(i, (g) => g.classList.add(cls)); },
      clear() { for (const list of groups.values()) for (const g of list) g.classList.remove('now', 'ok', 'near', 'miss', 'done'); now = -1; },
    };
  }

  window.MTStaff = { draw };
})();
