/* Shared widgets: piano keyboard, guitar fretboard, header volume control, small helpers.
 * Exposes window.MTUI. Needs Theory, MTStore and MTAudio (loaded before it).
 */
(() => {
  'use strict';

  const T = window.Theory;
  const WHITE = [0, 2, 4, 5, 7, 9, 11];
  const isBlack = (m) => !WHITE.includes(((m % 12) + 12) % 12);
  const $ = (sel, root = document) => root.querySelector(sel);

  function h(tag, attrs = {}, ...kids) {
    const e = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) {
      if (v == null || v === false) continue;
      if (k === 'class') e.className = v;
      else if (k === 'text') e.textContent = v;
      else if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
      else e.setAttribute(k, v === true ? '' : v);
    }
    for (const k of kids.flat()) if (k != null) e.append(k);
    return e;
  }

  // Touch: play on click (a tap), so swiping to scroll the keyboard doesn't play notes.
  // Mouse/pen: play on pointerdown for a snappy feel. Keyboard (Enter/Space): click.
  function onPress(target, fn) {
    let downAt = 0;
    target.addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'touch' || e.button !== 0) return;
      downAt = Date.now();
      fn(e);
    });
    target.addEventListener('click', (e) => {
      if (Date.now() - downAt < 600) return; // already handled by pointerdown
      fn(e);
    });
  }

  // ---------- piano keyboard ----------
  // new Keyboard(container, { from: 48, to: 83, onKey(midi) }) . from/to should be C .. B.
  // mark([{ m, text, cls }]) labels keys; cls: 'root' | 'tone' | 'ok' | 'bad'.
  class Keyboard {
    constructor(el, opts = {}) {
      this.el = el;
      this.want = [opts.from ?? 48, opts.to ?? 83]; // the keys this page needs
      this.onKey = opts.onKey || null;
      this.sound = opts.sound !== false;
      this.keys = new Map();
      this.render();
    }
    render() {
      // visible keys (setting keyRange): focus = what the page needs, max = C2..B6 (5 octaves)
      const max = MTStore.get('keyRange') === 'max';
      this.from = max ? Math.min(36, this.want[0]) : this.want[0];
      this.to = max ? Math.max(95, this.want[1]) : this.want[1];
      this.keys = new Map();
      const whites = [];
      for (let m = this.from; m <= this.to; m++) if (!isBlack(m)) whites.push(m);
      const W = whites.length;
      const inner = h('div', { class: 'kb-keys', style: `--whites:${W}` });
      whites.forEach((m) => inner.append(this.key(m, 'w')));
      for (let m = this.from; m <= this.to; m++) {
        if (!isBlack(m)) continue;
        const i = whites.indexOf(m - 1) + 1; // the white key to its right
        const k = this.key(m, 'b');
        k.style.left = `calc(${(i / W) * 100}% - var(--bw) / 2)`;
        inner.append(k);
      }
      onPress(inner, (e) => {
        const k = e.target.closest('.k');
        if (!k) return;
        const m = Number(k.dataset.m);
        this.flash(m);
        if (this.sound) MTAudio.play([m], { mode: 'melodic', dur: MTAudio.clickLength(MTStore.get('pedal')), stop: false });
        if (this.onKey) this.onKey(m);
      });
      this.el.classList.add('kb');
      this.el.replaceChildren(inner);
      this.inner = inner;
      // computer-keyboard playing: this keyboard takes the keys (the newest one on the page)
      Keyboard.active = this;
      Keyboard.all.add(this);
      this.range = MTStore.get('keyRange') === 'max' ? 'max' : 'focus';
      this.setBase();
      this.showHints();
      if (!(this.el.nextElementSibling && this.el.nextElementSibling.classList.contains('kb-bar'))) this.el.after(kbBar());
      else updateBar(this.el.nextElementSibling);
    }
    // where the computer keys start: the C nearest middle C (one row) or the page's lowest C (two
    // rows), moved by the octave shift setting, kept on this keyboard
    setBase() {
      const lay = layout();
      const wf = this.want[0];
      let b = (lay.id === 'rows' ? wf : Math.max(60, wf)) + 12 * octaveShift();
      b = Math.max(this.from, Math.min(b, this.to - 11));
      this.base = b - (((b % 12) + 12) % 12);
    }
    // On each key, two independent labels: its note name (setting keyLabels: notes = C4,
    // solfege = Do, off) and the computer key that plays it (setting keyHints; hidden on touch).
    showHints() {
      const names = labelMode(), hints = MTStore.get('keyHints') !== false, letters = layout().letters;
      for (const [m, k] of this.keys) {
        const n = T.fromMidi(m);
        k.querySelector('.hk .nn').textContent = names === 'notes' ? T.label(n) + n.oct : names === 'solfege' ? solfege(n) : '';
        k.querySelector('.hk .lt').textContent = hints ? (letters[m - transpose() - this.base] || '') : ''; // m sounds from that key once transposed
      }
      this.el.classList.toggle('names', names !== 'off');
      this.el.classList.toggle('letters', hints);
    }
    // the computer key that plays (sounds) midi note m now ('' if none)
    keyFor(m) { return layout().letters[m - transpose() - this.base] || ''; }
    // rebuild the keys (visible keys changed), keeping marks
    rebuild() {
      const marks = [];
      for (const [m, k] of this.keys) {
        const cls = ['root', 'tone', 'ok', 'bad'].find((c) => k.classList.contains(c));
        if (cls) marks.push({ m, cls, text: k.dataset.lab || '' });
      }
      this.render();
      if (marks.length) this.mark(marks, { reveal: false });
    }
    key(m, kind) {
      const n = T.fromMidi(m);
      const k = h('button', { type: 'button', class: 'k ' + kind, 'data-m': m, 'aria-label': T.label(n) + n.oct },
        h('span', { class: 'lab' }), h('span', { class: 'hk', 'aria-hidden': 'true' }, h('span', { class: 'nn' }), h('span', { class: 'lt' })));
      if (kind === 'w' && m % 12 === 0) k.append(h('span', { class: 'c-mark', text: 'C' + n.oct }));
      this.keys.set(m, k);
      return k;
    }
    clear() {
      for (const k of this.keys.values()) { k.classList.remove('root', 'tone', 'ok', 'bad'); k.firstChild.textContent = ''; delete k.dataset.lab; }
    }
    mark(list, opts = {}) {
      if (!opts.keep) this.clear();
      for (const { m, text, cls } of list) {
        const k = this.keys.get(m);
        if (!k) continue;
        k.classList.remove('root', 'tone', 'ok', 'bad');
        k.classList.add(cls || 'tone');
        k.dataset.lab = text || ''; // what the page asked for; shown as the setting says
        k.firstChild.textContent = this.markText(m, text || '');
      }
      if (opts.reveal !== false) this.reveal(list.map((x) => x.m));
    }
    // The text in a highlighted key's circle (setting markText): the note name the page gave
    // (note), the computer key that plays it (key; falls back to the name when no key reaches it,
    // and on touch screens), or nothing (none). Other labels, like finger numbers, always show.
    markText(m, text) {
      if (!/^[A-G](?:♯|♭)*\d?$/.test(text)) return text;
      const mode = MTStore.get('markText');
      if (mode === 'none') return '';
      if (mode === 'key' && !matchMedia('(hover: none) and (pointer: coarse)').matches) return this.keyFor(m) || text;
      return text;
    }
    // re-show every circle (setting changed, or the computer keys moved)
    relabel() {
      for (const [m, k] of this.keys) if (k.dataset.lab != null) k.firstChild.textContent = this.markText(m, k.dataset.lab);
    }
    // mark spelled notes (Theory notes); the first one (or rootIndex) is the root
    markNotes(notes, opts = {}) {
      const ri = opts.root ?? 0;
      this.mark(notes.map((n, i) => ({ m: T.midi(n), text: opts.labels === false ? '' : T.label(n), cls: i === ri ? 'root' : 'tone' })), opts);
    }
    flash(m, ms = 180) {
      const k = this.keys.get(m);
      if (!k) return;
      k.classList.add('down');
      clearTimeout(k._flash);
      k._flash = setTimeout(() => k.classList.remove('down'), ms);
    }
    // Scroll the keyboard's own box so these keys are in view (only when it is wider than its box).
    // Keys already in view: no movement at all (no re-centring, so play-along doesn't wobble).
    // Keys out of view: scroll just far enough to show them with a margin; centre only a group
    // that is wider than the box.
    reveal(ms) {
      const box = this.el;
      if (!ms.length || box.scrollWidth <= box.clientWidth + 1) return;
      const ks = ms.map((m) => this.keys.get(m)).filter(Boolean);
      if (!ks.length) return;
      const left = Math.min(...ks.map((k) => k.offsetLeft)), right = Math.max(...ks.map((k) => k.offsetLeft + k.offsetWidth));
      const view = box.clientWidth, margin = Math.min(48, view / 6);
      const from = box.scrollLeft, to = from + view;
      if (left >= from + margin && right <= to - margin) return;
      let target;
      if (right - left > view - 2 * margin) target = (left + right) / 2 - view / 2;
      else if (left < from + margin) target = left - margin;
      else target = right - view + margin;
      box.scrollTo({ left: Math.max(0, target), behavior: 'smooth' });
    }
  }

  // Computer keyboard → piano, by physical key position (e.code), so it works on any language
  // layout. Two layouts (setting keyLayout):
  //   home: the middle row = white keys from C, the row above = black keys; Z / X = octave.
  //   rows: like a tracker / many online pianos: Z X C … = white keys from C with S D G H J … black,
  //         and Q W E … = white keys an octave up with 2 3 5 6 7 9 0 black; ← / → = octave.
  const LAYOUTS = {
    home: {
      id: 'home', span: 17, down: 'KeyZ', up: 'KeyX',
      map: { KeyA: 0, KeyW: 1, KeyS: 2, KeyE: 3, KeyD: 4, KeyF: 5, KeyT: 6, KeyG: 7, KeyY: 8, KeyH: 9, KeyU: 10, KeyJ: 11,
        KeyK: 12, KeyO: 13, KeyL: 14, KeyP: 15, Semicolon: 16, Quote: 17 },
      letters: ['A', 'W', 'S', 'E', 'D', 'F', 'T', 'G', 'Y', 'H', 'U', 'J', 'K', 'O', 'L', 'P', ';', "'"],
    },
    rows: {
      id: 'rows', span: 28, down: 'ArrowLeft', up: 'ArrowRight',
      map: { KeyZ: 0, KeyS: 1, KeyX: 2, KeyD: 3, KeyC: 4, KeyV: 5, KeyG: 6, KeyB: 7, KeyH: 8, KeyN: 9, KeyJ: 10, KeyM: 11,
        Comma: 12, KeyL: 13, Period: 14, Semicolon: 15, Slash: 16,
        KeyQ: 12, Digit2: 13, KeyW: 14, Digit3: 15, KeyE: 16, KeyR: 17, Digit5: 18, KeyT: 19, Digit6: 20, KeyY: 21, Digit7: 22, KeyU: 23,
        KeyI: 24, Digit9: 25, KeyO: 26, Digit0: 27, KeyP: 28 },
      // shown on the keys: the upper row wins where both rows reach (C to E of the middle octave)
      letters: ['Z', 'S', 'X', 'D', 'C', 'V', 'G', 'B', 'H', 'N', 'J', 'M', 'Q', '2', 'W', '3', 'E', 'R', '5', 'T', '6', 'Y', '7', 'U',
        'I', '9', 'O', '0', 'P'],
    },
  };
  const layout = () => LAYOUTS[MTStore.get('keyLayout')] || LAYOUTS.home;
  // octave shift (−3..+3) and transpose (−12..+12 semitones), global settings
  const octaveShift = () => Math.max(-3, Math.min(3, Math.round(Number(MTStore.get('keyOctave')) || 0)));
  const transpose = () => Math.max(-12, Math.min(12, Math.round(Number(MTStore.get('transpose')) || 0)));
  const labelMode = () => (['notes', 'solfege', 'off'].includes(MTStore.get('keyLabels')) ? MTStore.get('keyLabels') : 'off');
  const SOLFEGE = ['Do', 'Re', 'Mi', 'Fa', 'Sol', 'La', 'Si'];
  const solfege = (n) => SOLFEGE[n.letter] + (n.acc > 0 ? '♯' : n.acc < 0 ? '♭' : '');
  const signed = (v) => (v > 0 ? '+' + v : String(v));
  function setOctave(d) {
    const v = Math.max(-3, Math.min(3, octaveShift() + d));
    if (v !== octaveShift()) MTStore.set('keyOctave', v);
    toast(`Octave shift ${signed(v)}`);
  }
  function setTranspose(d) {
    const v = Math.max(-12, Math.min(12, transpose() + d));
    if (v !== transpose()) MTStore.set('transpose', v);
    toast(v ? `Transpose ${signed(v)} semitone${Math.abs(v) === 1 ? '' : 's'}` : 'Transpose off');
  }
  Keyboard.all = new Set();

  // The bar under every keyboard: note names on/off, the computer-key layout, and what the keys do.
  // The line under every keyboard: what the computer keys do (layout and note names are chosen in
  // the settings menu in the header, so they're the same on every page), and the pedal button.
  function kbBar() {
    const bar = h('div', { class: 'kb-bar' },
      h('p', { class: 'note kb-help kb-only' }),
      h('button', { type: 'button', 'data-pedal': '' }));
    updateBar(bar);
    pedalButtons(bar);
    return bar;
  }
  // the layout and note-name controls in the settings menu
  function initKeySettings() {
    for (const b of document.querySelectorAll('[data-kb-layout]')) b.addEventListener('click', () => MTStore.set('keyLayout', b.dataset.kbLayout));
    for (const b of document.querySelectorAll('[data-kb-labels]')) b.addEventListener('click', () => MTStore.set('keyLabels', b.dataset.kbLabels));
    for (const b of document.querySelectorAll('[data-kb-hints]')) b.addEventListener('click', () => MTStore.set('keyHints', MTStore.get('keyHints') === false));
    for (const b of document.querySelectorAll('[data-kb-range]')) b.addEventListener('click', () => MTStore.set('keyRange', b.dataset.kbRange));
    for (const b of document.querySelectorAll('[data-mark-text]')) b.addEventListener('click', () => MTStore.set('markText', b.dataset.markText));
    for (const b of document.querySelectorAll('[data-kb-octave]')) b.addEventListener('click', () => setOctave(Number(b.dataset.kbOctave)));
    for (const b of document.querySelectorAll('[data-kb-transpose]')) b.addEventListener('click', () => setTranspose(Number(b.dataset.kbTranspose)));
    showKeySettings();
  }
  function showKeySettings() {
    const press = (sel, attr, v) => { for (const b of document.querySelectorAll(sel)) b.setAttribute('aria-pressed', String(b.dataset[attr] === v)); };
    press('[data-kb-layout]', 'kbLayout', layout().id);
    press('[data-kb-labels]', 'kbLabels', labelMode());
    press('[data-mark-text]', 'markText', ['note', 'none'].includes(MTStore.get('markText')) ? MTStore.get('markText') : 'key');
    for (const b of document.querySelectorAll('[data-kb-hints]')) b.setAttribute('aria-pressed', String(MTStore.get('keyHints') !== false));
    press('[data-kb-range]', 'kbRange', MTStore.get('keyRange') === 'max' ? 'max' : 'focus');
    for (const el of document.querySelectorAll('[data-kb-octave-value]')) el.textContent = signed(octaveShift());
    for (const el of document.querySelectorAll('[data-kb-transpose-value]')) el.textContent = signed(transpose());
    for (const b of document.querySelectorAll('[data-kb-octave]')) b.disabled = Number(b.dataset.kbOctave) < 0 ? octaveShift() <= -3 : octaveShift() >= 3;
    for (const b of document.querySelectorAll('[data-kb-transpose]')) b.disabled = Number(b.dataset.kbTranspose) < 0 ? transpose() <= -12 : transpose() >= 12;
  }
  // ---------- pedal: full → half → off → full (button or the ` key) ----------
  const PEDAL_TEXT = { full: 'Pedal: full', half: 'Pedal: half', off: 'Pedal: off' };
  const PEDAL_TIP = {
    full: 'Full pedal: notes keep ringing after you let go',
    half: 'Half pedal: notes fade gently after you let go',
    off: 'No pedal: notes stop when you let go',
  };
  const pedalMode = () => (MTAudio.PEDAL_MODES.includes(MTStore.get('pedal')) ? MTStore.get('pedal') : 'half');
  function cyclePedal() {
    const modes = MTAudio.PEDAL_MODES, next = modes[(modes.indexOf(pedalMode()) + 1) % modes.length];
    MTStore.set('pedal', next);
    toast(PEDAL_TIP[next]);
  }
  function showPedal(b) {
    const m = pedalMode();
    b.textContent = PEDAL_TEXT[m];
    b.title = PEDAL_TIP[m] + '. Click (or press `) to change.';
    b.dataset.mode = m;
  }
  function pedalButtons(root = document) {
    for (const b of root.querySelectorAll('[data-pedal]')) {
      if (b._wired) continue;
      b._wired = true;
      b.addEventListener('click', cyclePedal);
      showPedal(b);
    }
  }
  MTStore.on((what) => { if (what === 'settings') for (const b of document.querySelectorAll('[data-pedal]')) showPedal(b); });
  document.addEventListener('keydown', (e) => {
    if (e.code !== 'Backquote' || e.ctrlKey || e.metaKey || e.altKey || e.repeat || typing(e)) return;
    e.preventDefault();
    cyclePedal();
  });
  // a short message at the bottom of the screen
  let toastEl = null, toastTimer = 0;
  function toast(text) {
    if (!toastEl) { toastEl = h('div', { class: 'mt-toast', role: 'status' }); document.body.append(toastEl); }
    toastEl.textContent = text;
    toastEl.classList.add('on');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastEl.classList.remove('on'), 1600);
  }

  function updateBar(bar) {
    const lay = layout();
    const k = (t) => h('kbd', { text: t });
    bar.querySelector('.kb-help').replaceChildren(...(lay.id === 'rows'
      ? ['Computer keys: ', k('Z X C V B N M'), ' white keys from C, ', k('S D G H J'), ' black; ', k('Q W E R T Y U I O P'), ' white an octave up, ', k('2 3 5 6 7 9 0'), ' black; ']
      : ['Computer keys: ', k('A S D F G H J K L ;'), ' white keys from C, ', k('W E T Y U O P'), ' black; ']).concat(
      [k('['), ' / ', k(']'), ' octave, ', k('Shift'), ' + ', k('['), ' / ', k(']'), ' transpose. More in ', h('b', { text: 'Settings' }), ' (top right).']));
  }
  // a setting changed (here or in another tab): every keyboard on the page follows
  MTStore.on((what) => {
    if (what !== 'settings') return;
    showKeySettings();
    const range = MTStore.get('keyRange') === 'max' ? 'max' : 'focus';
    for (const kb of Keyboard.all) {
      if (!kb.el.isConnected) { Keyboard.all.delete(kb); continue; }
      if (kb.range !== range) { kb.range = range; kb.rebuild(); }
      kb.setBase();
      kb.showHints();
      kb.relabel();
      const bar = kb.el.nextElementSibling;
      if (bar && bar.classList.contains('kb-bar')) updateBar(bar);
    }
  });

  const held = new Map(); // e.code → { m, voice }
  function typing(e) {
    const t = e.target;
    return t && (t.isContentEditable || /^(INPUT|SELECT|TEXTAREA)$/.test(t.tagName));
  }
  document.addEventListener('keydown', (e) => {
    const kb = Keyboard.active;
    if (!kb || e.ctrlKey || e.metaKey || e.altKey || typing(e) || !kb.el.isConnected) return;
    const lay = layout();
    if (e.code === 'BracketLeft' || e.code === 'BracketRight') {
      e.preventDefault();
      if (!e.repeat) (e.shiftKey ? setTranspose : setOctave)(e.code === 'BracketLeft' ? -1 : 1);
      return;
    }
    if (e.code === lay.down || e.code === lay.up) { e.preventDefault(); if (!e.repeat) setOctave(e.code === lay.down ? -1 : 1); return; }
    if (!(e.code in lay.map)) return;
    e.preventDefault();
    if (e.repeat || held.has(e.code)) return;
    if (kb.base + lay.map[e.code] > kb.to) return; // past the top of this keyboard
    const m = kb.base + lay.map[e.code] + transpose(); // the pitch that sounds
    const key = kb.keys.get(m);
    if (key) key.classList.add('down');
    held.set(e.code, { m, kb, voice: kb.sound ? MTAudio.hold(m) : null });
    if (key) kb.reveal([m]);
    if (kb.onKey) kb.onKey(m);
  });
  function up(code) {
    const x = held.get(code);
    if (!x) return;
    held.delete(code);
    MTAudio.release(x.voice, MTStore.get('pedal')); // pedal setting: full / half / off
    const key = x.kb.keys.get(x.m);
    if (key) key.classList.remove('down');
  }
  document.addEventListener('keyup', (e) => up(e.code));
  addEventListener('blur', () => { for (const code of [...held.keys()]) up(code); });

  // ---------- timed playback (lessons, songs) ----------
  // Play MTLearn.parseTune events at bpm, lighting each key on kb as it sounds.
  // onStep(i) runs as event i starts, onEnd() after the last. Returns stop().
  let stopCurrent = null;
  // backing: [{ ms, at, beats }] played softly underneath (song chords)
  function playTune(events, { bpm = 100, kb = null, onStep, onEnd, backing = [] } = {}) {
    if (stopCurrent) stopCurrent();
    const spb = 60 / bpm;
    const list = events.filter((e) => e.notes.length).map((e) => ({
      ms: e.notes.map(T.midi), t: e.at * spb, dur: Math.max(0.12, e.beats * spb * (e.notes.length > 1 ? 0.95 : 0.85)),
    }));
    for (const b of backing) list.push({ ms: b.ms, t: b.at * spb, dur: b.beats * spb * 0.95, vel: 0.3 });
    const start = MTAudio.sequence(list, { lead: 0.08 });
    if (start === false) return () => {};
    const timers = [];
    const lead = start - performance.now(); // ms until the first note is heard
    events.forEach((e, i) => {
      timers.push(setTimeout(() => {
        if (kb) for (const n of e.notes) kb.flash(T.midi(n), Math.max(120, e.beats * spb * 850));
        if (onStep) onStep(i);
      }, lead + e.at * spb * 1000));
    });
    const last = events[events.length - 1];
    timers.push(setTimeout(() => { stopCurrent = null; if (onEnd) onEnd(); }, lead + (last.at + last.beats) * spb * 1000));
    const stop = () => {
      timers.forEach(clearTimeout);
      if (stopCurrent === stop) stopCurrent = null;
      MTAudio.stop();
    };
    stopCurrent = stop;
    return stop;
  }

  // ---------- note boxes (songs, rhythm lessons) ----------
  // "2 beats", "½ beat", "1½ beats"
  function beatsText(b) {
    const whole = Math.floor(b), frac = b - whole;
    const f = frac === 0.5 ? '½' : frac === 0.25 ? '¼' : frac === 0.75 ? '¾' : frac ? String(frac) : '';
    return `${whole || !f ? whole : ''}${f} beat${b === 1 || b < 1 ? '' : 's'}`;
  }
  // One box per event, one line per phrase, each as wide as its note is long (CSS --b = beats).
  // opts.finger(n) → small number under the name.
  // opts.chords: MTLearn.parseChords list → chord names above the boxes where each chord starts.
  // strip.mirror = an MTStaff drawing that follows along (now / results).
  class NoteStrip {
    constructor(el, events, opts = {}) {
      this.el = el;
      this.mirror = null;
      const lines = [];
      this.chips = events.map((e, i) => {
        const n = e.notes[0], len = beatsText(e.beats);
        const f = n && opts.finger ? opts.finger(n) : null;
        // name (.cn) and computer key (.ck); which show is set by setShow()
        const c = n
          ? h('span', { class: 'chip', title: `${T.label(n)}${n.oct}, ${len}` }, h('span', { class: 'cn', text: T.label(n) }), h('kbd', { class: 'ck' }), f ? h('small', { text: String(f) }) : '')
          : h('span', { class: 'chip rest', title: `Rest, ${len}`, text: '·' });
        if (n) c.dataset.m = T.midi(n);
        c.style.setProperty('--b', e.beats);
        c.dataset.i = i;
        const syms = (opts.chords || []).filter((ch) => ch.notes && ch.at >= e.at - 1e-6 && ch.at < e.at + e.beats - 1e-6).map((ch) => ch.symbol);
        if (syms.length) c.prepend(h('i', { class: 'cs', text: syms.join(' ') }));
        (lines[e.line] ||= h('div', { class: 'line' })).append(c);
        return c;
      });
      el.classList.toggle('with-chords', !!(opts.chords && opts.chords.length));
      el.replaceChildren(...lines.filter(Boolean));
      this.setShow(opts.show || 'notes', opts.keyFor);
    }
    // what each box shows: 'notes' (names), 'keys' (the computer key that plays it) or 'both'.
    // keyFor(midi) → letter; call again when the layout / octave / transpose change.
    setShow(show, keyFor) {
      if (keyFor) this.keyFor = keyFor;
      this.show = show;
      for (const c of this.chips) {
        const k = c.querySelector('.ck');
        if (k) k.textContent = this.keyFor ? (this.keyFor(Number(c.dataset.m)) || '–').toLowerCase() : '';
      }
      this.el.classList.remove('show-notes', 'show-keys', 'show-both');
      this.el.classList.add('show-' + show);
    }
    markResult(i, cls) { this.chips[i].classList.add(cls); if (this.mirror) this.mirror.mark(i, cls); }
    // highlight box i; dur (seconds) = fill it over the note's length
    setNow(i, dur) {
      if (this.mirror) this.mirror.setNow(i);
      this.chips.forEach((c, j) => { const on = j === i; c.classList.toggle('now', on); if (!on) c.classList.remove('fill'); });
      const c = this.chips[i];
      if (!c) return;
      if (dur) {
        c.classList.remove('fill');
        c.style.setProperty('--dur', dur + 's');
        void c.offsetWidth; // restart the animation
        c.classList.add('fill');
      }
      const r = c.getBoundingClientRect();
      if (r.bottom > innerHeight || r.top < 60) c.scrollIntoView({ block: 'nearest' });
    }
    reset() { for (const c of this.chips) c.classList.remove('done', 'ok', 'near', 'miss', 'now', 'fill'); if (this.mirror) this.mirror.clear(); }
  }

  // ---------- playing in time (songs "In time", rhythm lessons) ----------
  // new TimedRun({ events, bpm, count, kb, strip, metronome, guide, backing, anyKey, onStatus, onDone }).start()
  // A count-in bar of clicks (first one higher), then the events at bpm. Event i is due at
  // t0 + at·spb, where t0 comes from MTAudio.sequence (when the sound is heard). A press within
  // `win` of the next unplayed note judges it: within `good` = on time, else early/late. Notes not
  // played by due + win are missed. anyKey: any piano key counts (rhythm only). judge: false = a
  // demo (with guide: true): nothing is judged, onDone still fires.
  // onStatus({ countIn }) during the count-in, onStatus({ text, counts }) after presses and as notes pass;
  // onDone({ score, ok, near, miss, wrong, n }) at the end. score = (ok + ½·near) / n.
  class TimedRun {
    constructor(o) { Object.assign(this, { count: 4, metronome: true, guide: false, anyKey: false, backing: [], onStatus() {}, onDone() {} }, o); }
    start() {
      const s = 60 / this.bpm, ms = s * 1000, events = this.events;
      const lead = this.count * s;
      const list = [];
      for (let b = 0; b < this.count; b++) list.push({ ms: [b ? 91 : 96], t: b * s, dur: 0.05, vel: 0.35 });
      const total = events.reduce((a, e) => a + e.beats, 0);
      if (this.metronome) for (let b = 0; b < Math.ceil(total); b++) list.push({ ms: [91], t: lead + b * s, dur: 0.04, vel: 0.18 });
      if (this.guide) for (const e of events) if (e.notes.length) list.push({ ms: e.notes.map(T.midi), t: lead + e.at * s, dur: Math.max(0.12, e.beats * s * 0.85), vel: 0.22 });
      for (const b of this.backing) list.push({ ms: b.ms, t: lead + b.at * s, dur: b.beats * s * 0.95, vel: 0.26 });
      const start = MTAudio.sequence(list, { lead: 0.25 });
      if (start === false) return false;
      this.s = s;
      this.t0 = start + lead * 1000;
      this.due = events.map((e) => this.t0 + e.at * ms);
      this.notes = events.map((e, i) => (e.notes.length ? i : -1)).filter((i) => i >= 0);
      this.judged = new Map(); // event index → 'ok' | 'early' | 'late' | 'miss'
      this.wrong = 0; this.cur = -1; this.nextMark = -1; this.lastCount = 0;
      this.win = Math.min(380, Math.max(150, ms * 0.5));
      this.good = Math.min(150, Math.max(80, ms * 0.22));
      this.end = this.t0 + total * ms;
      this.timer = setInterval(() => this.tick(), 25);
      this.tick();
      return true;
    }
    stop() { clearInterval(this.timer); this.timer = null; MTAudio.stop(); }
    get running() { return !!this.timer; }
    nextUnjudged(now) { return this.notes.find((i) => !this.judged.has(i) && this.due[i] + this.win >= now); }
    counts() {
      const c = { ok: 0, near: 0, miss: 0 };
      for (const v of this.judged.values()) c[v === 'ok' ? 'ok' : v === 'miss' ? 'miss' : 'near']++;
      return c;
    }
    status(text) { this.onStatus({ text, counts: this.counts() }); }
    tick() {
      if (!this.timer) return;
      const now = performance.now(), { events, strip, kb } = this;
      if (now < this.t0) {
        const left = Math.ceil((this.t0 - now) / (this.s * 1000));
        if (left !== this.lastCount) { this.lastCount = left; this.onStatus({ countIn: left }); }
      }
      for (const i of this.notes) {
        if (this.judge !== false && !this.judged.has(i) && this.due[i] + this.win < now) { this.judged.set(i, 'miss'); if (strip) strip.markResult(i, 'miss'); }
      }
      let cur = -1;
      for (let i = 0; i < events.length; i++) if (this.due[i] <= now) cur = i;
      if (cur !== this.cur) {
        this.cur = cur;
        if (cur >= 0 && strip) strip.setNow(cur, events[cur].beats * this.s);
        if (now >= this.t0) this.status();
      }
      const nx = this.nextUnjudged(now);
      if (nx !== this.nextMark && kb) {
        this.nextMark = nx;
        if (nx == null) kb.clear();
        else {
          const n = events[nx].notes[0];
          const after = this.notes.find((i) => i > nx);
          const marks = [];
          if (after != null && T.midi(events[after].notes[0]) !== T.midi(n)) marks.push({ m: T.midi(events[after].notes[0]), text: '', cls: 'tone' });
          marks.push({ m: T.midi(n), text: T.label(n), cls: 'root' });
          kb.mark(marks, { reveal: false });
          kb.reveal([T.midi(n)]);
        }
      }
      if (now > this.end + this.win) this.finish();
    }
    press(m) {
      if (!this.timer || this.judge === false) return;
      const now = performance.now();
      if (now < this.t0 - this.win) return; // still counting in
      const j = this.nextUnjudged(now);
      if (j == null) return;
      const dt = now - this.due[j];
      if (dt < -this.win) { this.wrong++; this.status('Too early: wait for the beat.'); return; }
      if (!this.anyKey && m !== T.midi(this.events[j].notes[0])) {
        this.wrong++;
        if (this.kb) this.kb.mark([{ m, text: T.label(T.fromMidi(m)), cls: 'bad' }], { keep: true, reveal: false });
        this.nextMark = -1; // redraw the marks on the next tick
        this.status(`That was ${T.label(T.fromMidi(m))}.`);
        return;
      }
      const verdict = Math.abs(dt) <= this.good ? 'ok' : dt < 0 ? 'early' : 'late';
      this.judged.set(j, verdict);
      if (this.strip) this.strip.markResult(j, verdict === 'ok' ? 'ok' : 'near');
      this.nextMark = -1;
      this.status(verdict === 'ok' ? 'On time!' : verdict === 'early' ? 'A bit early.' : 'A bit late.');
    }
    finish() {
      clearInterval(this.timer);
      this.timer = null;
      const c = this.counts(), n = this.notes.length;
      if (this.strip) this.strip.setNow(-1);
      if (this.kb) this.kb.clear();
      this.onDone({ ...c, n, wrong: this.wrong, score: Math.round((100 * (c.ok + 0.5 * c.near)) / n) });
    }
  }

  // ---------- MIDI keyboard (Web MIDI: Chrome, Edge; not Safari/Firefox) ----------
  // The sound menu's button asks the browser for access; after that it reconnects on every page
  // (setting "midi"). Keys play with their velocity, the sustain pedal (CC 64) holds notes, and
  // each note goes to the newest on-screen keyboard (lit, and its onKey called) like a click.
  const midiHeld = new Map(); // midi note → voice
  const sustained = [];
  let pedal = false, midiAccess = null;
  function midiMessage(e) {
    const [st, a0, b] = e.data, cmd = st & 0xf0;
    // held notes are remembered by the key pressed (a0) with the pitch they sounded at, so a
    // transpose change while a key is down still lets it go
    if (cmd === 0x90 && b > 0) {
      const a = a0 + transpose();
      if (midiHeld.has(a0)) MTAudio.release(midiHeld.get(a0).v, 'off');
      midiHeld.set(a0, { v: MTAudio.hold(a, 0.25 + 0.6 * (b / 127)), a });
      const kb = Keyboard.active;
      if (kb && kb.el.isConnected && a >= kb.from && a <= kb.to) {
        const key = kb.keys.get(a);
        if (key) key.classList.add('down');
        kb.reveal([a]);
        if (kb.onKey) kb.onKey(a);
      }
    } else if (cmd === 0x80 || (cmd === 0x90 && b === 0)) {
      const x = midiHeld.get(a0);
      if (!x) return;
      midiHeld.delete(a0);
      if (pedal) sustained.push(x.v); else MTAudio.release(x.v, MTStore.get('pedal'));
      const kb = Keyboard.active, key = kb && kb.keys.get(x.a);
      if (key) key.classList.remove('down');
    } else if (cmd === 0xb0 && a0 === 64) {
      pedal = b >= 64;
      if (!pedal) while (sustained.length) MTAudio.release(sustained.pop(), 'off');
    }
  }
  function midiStatus(text) { const el = $('[data-midi-status]'); if (el) el.textContent = text; }
  function listMidi() {
    const inputs = [...midiAccess.inputs.values()];
    for (const i of inputs) i.onmidimessage = midiMessage;
    midiStatus(inputs.length ? `Connected: ${inputs.map((i) => i.name).join(', ')}. Play away.` : 'No MIDI keyboard found. Plug one in (USB or Bluetooth MIDI); it connects by itself.');
    const btn = $('[data-midi]');
    if (btn) btn.hidden = true;
  }
  async function connectMidi(fromClick) {
    if (!navigator.requestMIDIAccess) {
      if (fromClick) midiStatus('This browser can\'t use MIDI keyboards. Chrome or Edge on a computer or Android can.');
      return;
    }
    try {
      midiAccess = await navigator.requestMIDIAccess();
      midiAccess.onstatechange = listMidi;
      MTStore.set('midi', true);
      listMidi();
    } catch {
      if (fromClick) midiStatus('MIDI access was blocked. Allow it in the browser\'s site settings and try again.');
    }
  }
  function initMidi() {
    const btn = $('[data-midi]');
    if (!btn) return;
    if (!navigator.requestMIDIAccess) midiStatus('Plays from a USB or Bluetooth MIDI keyboard in Chrome or Edge.');
    btn.addEventListener('click', () => connectMidi(true));
    if (MTStore.get('midi') && navigator.requestMIDIAccess) connectMidi(false);
  }

  // ---------- guitar fretboard (standard tuning, high E on top) ----------
  const TUNING = [64, 59, 55, 50, 45, 40]; // E4 B3 G3 D3 A2 E2
  class Fretboard {
    constructor(el, opts = {}) {
      this.el = el;
      this.frets = opts.frets || 12;
      this.cells = [];
      this.render();
    }
    render() {
      const grid = h('div', { class: 'fb-grid', style: `--frets:${this.frets + 1}` });
      TUNING.forEach((open, s) => {
        for (let f = 0; f <= this.frets; f++) {
          const m = open + f;
          const n = T.fromMidi(m);
          const c = h('button', { type: 'button', class: 'fc' + (f === 0 ? ' open' : ''), 'data-m': m, 'aria-label': `String ${s + 1}, fret ${f}: ${T.label(n)}` },
            h('span', { class: 'lab' }));
          this.cells.push(c);
          grid.append(c);
        }
      });
      for (let f = 0; f <= this.frets; f++) {
        grid.append(h('span', { class: 'fnum' + ([3, 5, 7, 9, 12].includes(f) ? ' dot' : ''), text: f ? String(f) : '' }));
      }
      onPress(grid, (e) => {
        const c = e.target.closest('.fc');
        if (!c) return;
        MTAudio.play([Number(c.dataset.m)], { dur: MTAudio.clickLength(MTStore.get('pedal')), stop: false });
        c.classList.add('down');
        setTimeout(() => c.classList.remove('down'), 180);
      });
      this.el.classList.add('fb');
      this.el.replaceChildren(grid);
    }
    // show every position of these spelled notes' pitch classes, labelled with their spelling
    markNotes(notes, opts = {}) {
      const ri = opts.root ?? 0;
      const byPc = new Map();
      notes.forEach((n, i) => { if (!byPc.has(T.pc(n)) || i === ri) byPc.set(T.pc(n), { n, root: i === ri }); });
      for (const c of this.cells) {
        const hit = byPc.get(Number(c.dataset.m) % 12);
        c.classList.toggle('on', !!hit);
        c.classList.toggle('root', !!hit && hit.root);
        c.firstChild.textContent = hit ? T.label(hit.n) : '';
      }
    }
  }

  // ---------- header volume control ----------
  function initVolume() {
    const input = $('[data-volume]'), out = $('[data-volume-value]'), det = $('details.vol');
    if (!input) return;
    // (the pedal button in this menu is wired by pedalButtons() like the ones under the keyboards)
    input.value = MTStore.get('volume');
    if (out) out.textContent = input.value;
    input.addEventListener('input', () => {
      const v = Number(input.value);
      if (out) out.textContent = v;
      MTAudio.setVolume(v);
    });
    input.addEventListener('change', () => {
      MTStore.set('volume', Number(input.value));
      MTAudio.play([72], { dur: 0.4 }); // preview
    });
    MTStore.on((what) => {
      if (what !== 'settings') return;
      input.value = MTStore.get('volume');
      if (out) out.textContent = input.value;
      MTAudio.setVolume(Number(input.value));
    });
    // close the popover when clicking elsewhere or pressing Escape
    document.addEventListener('click', (e) => { if (det.open && !det.contains(e.target)) det.open = false; });
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && det.open) { det.open = false; det.querySelector('summary').focus(); } });
  }

  // ---------- helpers ----------
  // <select> from [[value, text], ...]
  function fillSelect(sel, options, value) {
    sel.replaceChildren(...options.map(([v, t]) => h('option', { value: v, text: t })));
    if (value != null) sel.value = value;
  }
  const rootOptions = (list = T.ROOTS) => list.map((r) => [r, T.label(T.parse(r))]);

  // a spelling of the same pitch with no double sharps/flats in this scale/chord, if any
  function simpler(rootName, build) {
    const pc = T.pc(T.parse(rootName));
    return T.ROOTS.find((r) => r !== rootName && T.pc(T.parse(r)) === pc && !T.hasDouble(build(T.parse(r))));
  }

  // Toggle the guitar fretboard (saved setting). wrap = the fretboard's box, check = checkbox.
  function guitarToggle(check, wrap, onShow) {
    check.checked = !!MTStore.get('guitar');
    const apply = () => { wrap.hidden = !check.checked; if (check.checked && onShow) onShow(); };
    check.addEventListener('change', () => { MTStore.set('guitar', check.checked); apply(); });
    apply();
  }

  document.addEventListener('DOMContentLoaded', () => { initVolume(); initMidi(); initKeySettings(); pedalButtons(); });

  window.MTUI = { h, $, onPress, playTune, beatsText, NoteStrip, TimedRun, Keyboard, Fretboard, fillSelect, rootOptions, simpler, guitarToggle, isBlack };
})();
