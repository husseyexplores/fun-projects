/* Songs: pick a tune (songs.html#<id>), listen to it, or play along. Tunes are MTLearn.TUNES.
 *
 * Three play-along modes (saved as the songMode setting):
 *   wait  the next key is marked and waits for the right key; wrong keys are counted.
 *   practice  a lane of note names scrolls past a playhead at the song's speed and stops at each
 *         note ("Waiting for note…") until its keys are played; with "Left hand too", each chord's
 *         root (C3..B3) must be played with the melody note. A hint names the computer keys.
 *   time  MTUI.TimedRun: a count-in, then the tune keeps a steady beat (optional metronome and
 *         quiet guide melody); each note is judged on time / a bit early or late / missed.
 * Note boxes (MTUI.NoteStrip) are as wide as the notes are long; the sounding one fills over its length.
 * Results go in MTStore.learn().tunes[id]: { plays, best (fewest wrong, wait), practiceBest (fewest
 * wrong, practice), timedBest (%, time) }.
 */
(() => {
  'use strict';
  const T = Theory, L = MTLearn, { $, h, beatsText } = MTUI;

  document.addEventListener('DOMContentLoaded', () => {
    let tune = null, events = [], strip = null, kb = null, kbRange = '';
    let along = null; // wait mode: { pos, wrong }
    let run = null; // time mode: a TimedRun
    let stopTune = () => {}, listening = false;
    let chords = [], backing = [], sheet = null; // this tune's chords, their soft voicings, the staff view
    let mode = ['wait', 'practice', 'time'].includes(MTStore.get('songMode')) ? MTStore.get('songMode') : 'wait';
    let prac = null; // practice mode state, see startPractice
    const leftBox = $('#t-left');
    leftBox.checked = !!MTStore.get('songLeft');
    leftBox.addEventListener('change', () => { MTStore.set('songLeft', leftBox.checked); stopAll(); ensureKb(); buildLane(); });
    const speed = $('#t-speed'), metro = $('#t-metro'), guide = $('#t-guide');
    speed.value = String(MTStore.get('songSpeed') || 1);
    speed.addEventListener('change', () => { MTStore.set('songSpeed', Number(speed.value)); if (run) stopAll('Speed changed. Press Play along to start again.'); });
    metro.checked = MTStore.get('songMetronome') !== false;
    guide.checked = !!MTStore.get('songGuide');
    metro.addEventListener('change', () => MTStore.set('songMetronome', metro.checked));
    const chordsBox = $('#t-chords'), sheetBox = $('#t-sheet');
    chordsBox.checked = MTStore.get('songChords') !== false;
    sheetBox.checked = !!MTStore.get('songSheet');
    chordsBox.addEventListener('change', () => { MTStore.set('songChords', chordsBox.checked); stopAll(); drawNotes(); });
    sheetBox.addEventListener('change', () => { MTStore.set('songSheet', sheetBox.checked); stopAll(); drawNotes(); });
    let lastW = 0;
    addEventListener('resize', () => {
      const w = $('#t-sheet-view').clientWidth;
      if (sheetBox.checked && w !== lastW && !run && !listening && !along) drawNotes();
    });
    guide.addEventListener('change', () => MTStore.set('songGuide', guide.checked));

    const modeBtns = [...$('#t-mode').querySelectorAll('button')];
    function showMode() {
      for (const b of modeBtns) b.setAttribute('aria-pressed', String(b.dataset.v === mode));
      $('#t-time-opts').hidden = mode !== 'time';
      $('#t-practice-opts').hidden = mode !== 'practice';
      $('#t-lane').hidden = mode !== 'practice';
    }
    for (const b of modeBtns) {
      b.addEventListener('click', () => {
        if (mode === b.dataset.v) return;
        mode = b.dataset.v;
        MTStore.set('songMode', mode);
        showMode();
        stopAll(mode === 'time' ? 'In time: after a count-in, play each note as it comes. Press Play along to start.'
          : mode === 'practice' ? 'Practice: the song scrolls along and stops at each note until you play it. Press Play along to start.'
          : 'Wait for me: the next key waits for you. Press Play along to start.');
        if (tune) { ensureKb(); buildLane(); }
      });
    }
    showMode();

    // ----- what the note boxes show: notes / keys / both (songStripShow; notes only on touch screens) -----
    const touch = () => matchMedia('(hover: none) and (pointer: coarse)').matches;
    const stripShow = () => (touch() ? 'notes' : ['keys', 'both'].includes(MTStore.get('songStripShow')) ? MTStore.get('songStripShow') : 'notes');
    function showStripChoice() {
      const v = stripShow();
      for (const b of $('#t-strip-show').querySelectorAll('button')) b.setAttribute('aria-pressed', String(b.dataset.v === v));
      $('#t-strip-what').textContent = v === 'notes' ? 'The notes to play: note names, not computer keys.'
        : v === 'keys' ? 'The computer keys to press, in order (lower case; – means out of reach: use [ / ] to shift the octave).'
        : 'The notes to play, with the computer key for each underneath.';
    }
    for (const b of $('#t-strip-show').querySelectorAll('button')) b.addEventListener('click', () => MTStore.set('songStripShow', b.dataset.v));
    // layout, octave shift or transpose changed: the keys move, so refresh the boxes
    MTStore.on((what) => { if (what === 'settings' && strip && kb) { strip.setShow(stripShow(), (m) => kb.keyFor(m)); showStripChoice(); } });
    showStripChoice();

    // ----- tune picker -----
    function renderList() {
      const played = MTStore.learn().tunes;
      // one group per level, easiest first
      $('#tunes').replaceChildren(...L.LEVELS.map((level) => h('section', { class: 'tune-group', 'aria-label': level },
        h('h2', { text: level }),
        h('div', { class: 'tune-grid' }, L.TUNES.filter((t) => t.level === level).map((t) => {
          const b = h('button', { type: 'button', 'data-id': t.id, 'aria-pressed': String(!!tune && tune.id === t.id) },
            h('b', { text: t.title }), h('span', { text: `${t.key}, ${t.time}` + (played[t.id] ? ' · ✓ played' : '') }));
          b.addEventListener('click', () => {
            history.replaceState(null, '', '#' + t.id);
            load(t.id);
            $('#tune').scrollIntoView({ behavior: 'smooth', block: 'start' });
          });
          return b;
        })))));
    }

    function showMeta() {
      const rec = MTStore.learn().tunes[tune.id];
      const best = [];
      if (rec && rec.best != null) best.push(`best: ${rec.best} wrong note${rec.best === 1 ? '' : 's'}`);
      if (rec && rec.practiceBest != null) best.push(`best practice: ${rec.practiceBest} wrong`);
      if (rec && rec.timedBest != null) best.push(`best in time: ${rec.timedBest}%`);
      $('#t-meta').textContent = [tune.by, `${tune.key}, ${tune.time} time, ${tune.bpm} beats a minute`,
        tune.hand ? 'C position (thumb on middle C)' : '', ...best].filter(Boolean).join(' · ');
    }

    function load(id) {
      stopAll();
      tune = L.TUNES.find((t) => t.id === id) || L.TUNES[0];
      events = L.parseTune(tune.notes);
      for (const b of $('#tunes').querySelectorAll('button')) b.setAttribute('aria-pressed', String(b.dataset.id === tune.id));
      $('#t-title').textContent = tune.title;
      showMeta();
      $('#t-about').textContent = tune.about;
      chords = L.parseChords(tune.chords);
      backing = chords.filter((c) => c.notes).map((c) => ({ ms: L.voicing(c.notes), at: c.at, beats: c.beats }));
      ensureKb();
      kb.clear();
      drawNotes();
      buildLane();
      $('#t-along').textContent = 'Play along';
      feedback('Press Listen to hear it, or Play along to play it yourself.');
    }

    // keyboard big enough for the tune (and the bass notes C3..B3 when the left hand plays too)
    function ensureKb() {
      let [from, to] = L.rangeFor(events);
      if (mode === 'practice' && leftBox.checked) from = Math.min(from, 48);
      if (`${from}-${to}` !== kbRange) {
        kb = new MTUI.Keyboard($('#kb'), { from, to, onKey });
        kbRange = `${from}-${to}`;
        if (strip) strip.setShow(stripShow(), (m) => kb.keyFor(m)); // the computer keys may have moved
      }
    }

    // ----- practice: the scrolling lane -----
    // targets: one group per moment something must be played: { at, keys: [{ m, n, hand }], done: Set }
    const pxPerBeat = () => Math.max(34, 90 * (tune.unit || 1));
    function practiceGroups() {
      const byAt = new Map();
      const add = (at, m, n, hand) => {
        const k = at.toFixed(4);
        if (!byAt.has(k)) byAt.set(k, { at, keys: [] });
        const g = byAt.get(k);
        if (!g.keys.some((x) => x.m === m)) g.keys.push({ m, n, hand });
      };
      events.forEach((e) => { if (e.notes.length) add(e.at, T.midi(e.notes[0]), e.notes[0], 'right'); });
      if (leftBox.checked) {
        for (const c of chords) {
          if (!c.notes) continue;
          const root = c.notes[0], m = 48 + T.pc(root);
          add(c.at, m, { ...root, oct: 3 + Math.floor((m - 48) / 12) }, 'left');
        }
      }
      return [...byAt.values()].sort((a, b) => a.at - b.at);
    }
    function buildLane() {
      if (mode !== 'practice' || !tune) return;
      const px = pxPerBeat(), track = $('#t-track');
      const items = [];
      const label = (n, cls, beats) => {
        const el = h('span', { class: 'ln ' + cls }, T.label(n), h('small', { text: String(n.oct) }));
        el.append(h('span', { class: 'len', style: `width:${Math.max(6, beats * px - 10)}px` }));
        return el;
      };
      events.forEach((e, i) => {
        if (!e.notes.length) return;
        const el = label(e.notes[0], 'mel', e.beats);
        el.style.left = e.at * px + 'px';
        el.dataset.i = i;
        items.push(el);
      });
      if (leftBox.checked) {
        for (const c of chords) {
          if (!c.notes) continue;
          const m = 48 + T.pc(c.notes[0]);
          const el = label({ ...c.notes[0], oct: 3 + Math.floor((m - 48) / 12) }, 'bass', c.beats);
          el.style.left = c.at * px + 'px';
          el.dataset.at = c.at;
          items.push(el);
        }
      }
      track.replaceChildren(...items);
      placeLane(0);
      $('#t-prog').style.width = '0';
      $('#t-waiting').hidden = true;
      $('#t-hint').hidden = true;
    }
    function placeLane(t) {
      const lane = $('#t-lane');
      $('#t-track').style.transform = `translateX(${lane.clientWidth * 0.3 - t * pxPerBeat()}px)`;
    }
    const laneItems = (g) => [...$('#t-track').children].filter((el) => Math.abs(Number(el.dataset.i != null ? events[el.dataset.i].at : el.dataset.at) - g.at) < 1e-4);

    function startPractice() {
      ensureKb();
      buildLane();
      const groups = practiceGroups();
      const total = events.reduce((a, e) => a + e.beats, 0);
      prac = { groups, g: 0, t: -1, waiting: false, wrong: 0, last: performance.now(), started: performance.now(), total, chordI: 0, raf: 0, waitedAt: 0 };
      $('#t-along').textContent = 'Restart';
      feedback(`Play the highlighted key${leftBox.checked ? 's (both hands)' : ''} when the line reaches each note. The song waits for you.`);
      MTAudio.play([], { stop: false }); // start the audio on this click (browsers need a click first)
      showGroup();
      prac.raf = requestAnimationFrame(practiceFrame);
    }
    function showGroup() {
      const p = prac, g = p.groups[p.g];
      for (const el of $('#t-track').querySelectorAll('.next')) el.classList.remove('next');
      if (!g) return;
      for (const el of laneItems(g)) el.classList.add('next');
      const left = g.keys.filter((k) => !g.done || !g.done.has(k.m));
      kb.mark(left.map((k) => ({ m: k.m, text: T.label(k.n), cls: 'root' })), { reveal: false });
      kb.reveal(left.map((k) => k.m));
      const ev = events.findIndex((e) => e.notes.length && Math.abs(e.at - g.at) < 1e-4);
      if (ev >= 0) strip.setNow(ev);
    }
    function practiceFrame(now) {
      const p = prac;
      if (!p) return;
      const dt = Math.min(0.1, (now - p.last) / 1000);
      p.last = now;
      const g = p.groups[p.g];
      if (!p.waiting) {
        p.t += dt / spb();
        if (g && p.t >= g.at) {
          if (g.done && g.done.size === g.keys.length) advance();
          else { p.t = g.at; p.waiting = true; p.waitedAt = now; $('#t-waiting').hidden = false; }
        }
        // the chords underneath, when the left hand isn't playing them
        while (chordsBox.checked && !leftBox.checked && p.chordI < chords.length && chords[p.chordI].at <= p.t) {
          const c = chords[p.chordI++];
          if (c.notes) MTAudio.play(L.voicing(c.notes), { mode: 'harmonic', stop: false, vel: 0.25, dur: Math.min(3, c.beats * spb()) });
        }
      } else if (now - p.waitedAt > 1200) showHint();
      placeLane(p.t);
      $('#t-prog').style.width = `${Math.min(100, Math.max(0, (100 * p.t) / p.total))}%`;
      if (p.g >= p.groups.length && p.t >= p.total) { finishPractice(); return; }
      if (p.g >= p.groups.length) p.t = Math.min(p.t, p.total);
      p.raf = requestAnimationFrame(practiceFrame);
    }
    // which computer keys play the waiting notes (or their names on touch screens / out of reach)
    function showHint() {
      const p = prac, g = p.groups[p.g], box = $('#t-hint');
      if (!g || !box.hidden) return;
      const left = g.keys.filter((k) => !g.done || !g.done.has(k.m));
      const touch = matchMedia('(hover: none) and (pointer: coarse)').matches;
      box.replaceChildren(h('span', { class: 'note', text: 'Need a hint? Press ' }),
        ...left.flatMap((k, i) => {
          const key = touch ? '' : kb.keyFor(k.m);
          return [i ? ' and ' : '', key ? h('kbd', { text: key.toLowerCase() }) : '', ` ${T.label(k.n)}${k.n.oct}${k.hand === 'left' ? ' (left hand)' : ''}`];
        }));
      box.hidden = false;
    }
    function advance() {
      const p = prac, g = p.groups[p.g];
      for (const el of laneItems(g)) { el.classList.remove('next'); el.classList.add('done'); }
      const ev = events.findIndex((e) => e.notes.length && Math.abs(e.at - g.at) < 1e-4);
      if (ev >= 0) strip.markResult(ev, 'done');
      p.g++;
      p.waiting = false;
      p.last = performance.now();
      $('#t-waiting').hidden = true;
      $('#t-hint').hidden = true;
      if (p.g < p.groups.length) showGroup();
      else { kb.clear(); strip.setNow(-1); }
    }
    function onKeyPractice(m) {
      const p = prac, g = p.groups[p.g];
      if (!g) return;
      // a key of the next group counts once the lane is within a beat of it (or waiting on it)
      const hit = g.keys.find((k) => k.m === m);
      if (hit && (p.waiting || g.at - p.t <= 1)) {
        (g.done ||= new Set()).add(m);
        kb.mark([{ m, text: T.label(hit.n), cls: 'ok' }], { keep: true, reveal: false });
        if (g.done.size === g.keys.length && (p.waiting || p.t >= g.at - 1e-6)) advance();
        else if (g.done.size === g.keys.length) for (const el of laneItems(g)) el.classList.add('done');
        return;
      }
      p.wrong++;
      kb.mark([{ m, text: T.label(T.fromMidi(m)), cls: 'bad' }], { keep: true, reveal: false });
      setTimeout(() => { if (prac === p && p.groups[p.g] === g) showGroup(); }, 400);
      feedback([`Play the highlighted key${g.keys.length > 1 ? 's' : ''}.`, h('span', { class: 'muted', text: `  ·  ${p.wrong} wrong` })]);
    }
    function finishPractice() {
      const p = prac;
      cancelAnimationFrame(p.raf);
      prac = null;
      $('#t-waiting').hidden = true;
      $('#t-hint').hidden = true;
      kb.clear();
      strip.setNow(-1);
      $('#t-along').textContent = 'Play again';
      const secs = Math.round((performance.now() - p.started) / 1000);
      const rec = record((r) => {
        r.better = r.practiceBest != null && p.wrong < r.practiceBest;
        r.practiceBest = Math.min(r.practiceBest ?? Infinity, p.wrong);
      });
      feedback([h('span', { class: 'verdict', text: p.wrong ? 'Well played! ' : 'Perfect! ' }),
        `${p.wrong} wrong key${p.wrong === 1 ? '' : 's'}${rec.better ? ', your best yet' : ''}, in ${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, '0')}. `,
        h('span', { class: 'muted', text: leftBox.checked ? 'Next: try it In time.' : 'Next: try it with the left hand too.' })], 'ok');
    }

    // the note boxes, and the sheet music when it's switched on (it follows the boxes)
    function drawNotes() {
      const on = chordsBox.checked;
      strip = new MTUI.NoteStrip($('#t-strip'), events, { finger: tune.hand ? (n) => L.fingerFor(tune.hand, n) : null, chords: on ? chords : null, show: stripShow(), keyFor: (m) => kb.keyFor(m) });
      const box = $('#t-sheet-view');
      box.hidden = !sheetBox.checked;
      sheet = null;
      if (sheetBox.checked) {
        sheet = MTStaff.draw(box, events, { key: tune.key, time: tune.time, unit: tune.unit, pickup: tune.pickup, chords: on ? chords : null });
        lastW = box.clientWidth;
      } else box.replaceChildren();
      strip.mirror = sheet;
    }
    const playBacking = () => (chordsBox.checked ? backing : []);
    // wait mode: a chord sounds when the note it starts on is played
    function chordAt(i) {
      if (!chordsBox.checked) return null;
      const e = events[i];
      return chords.find((c) => c.notes && Math.abs(c.at - e.at) < 1e-6) || null;
    }

    function feedback(text, cls = '') {
      const fb = $('#t-feedback');
      fb.className = 'feedback' + (cls ? ' ' + cls : '');
      fb.replaceChildren(...[].concat(text));
    }
    const spb = () => 60 / (tune.bpm * Number(speed.value)); // seconds per beat

    function stopAll(message) {
      if (listening) { listening = false; stopTune(); $('#t-listen').textContent = '▶ Listen'; }
      if (run) { run.stop(); run = null; }
      if (prac) { cancelAnimationFrame(prac.raf); prac = null; MTAudio.stop(); $('#t-waiting').hidden = true; $('#t-hint').hidden = true; }
      along = null;
      if (kb) kb.clear();
      if (strip) strip.setNow(-1);
      if (tune) $('#t-along').textContent = 'Play along';
      if (message) feedback(message);
    }

    // ----- listen -----
    $('#t-listen').addEventListener('click', () => {
      if (listening) { stopAll('Stopped.'); return; }
      stopAll();
      strip.reset();
      listening = true;
      $('#t-listen').textContent = '■ Stop';
      feedback('Listening… watch how long each note lasts.');
      const s = spb();
      stopTune = MTUI.playTune(events, {
        bpm: 60 / s, kb, backing: playBacking(),
        onStep: (i) => {
          strip.setNow(i, events[i].beats * s);
          const n = events[i].notes[0];
          if (n) kb.mark([{ m: T.midi(n), text: T.label(n), cls: 'root' }]); // the sounding key, with its real name
        },
        onEnd: () => { listening = false; strip.setNow(-1); kb.clear(); $('#t-listen').textContent = '▶ Listen'; feedback('Now try Play along.'); },
      });
    });

    // ----- play along: wait for me -----
    const skipRests = (i) => { while (i < events.length && !events[i].notes.length) i++; return i; };
    function startAlong() {
      stopAll();
      strip.reset();
      if (mode === 'time') { startTimed(); return; }
      if (mode === 'practice') { startPractice(); return; }
      along = { pos: skipRests(0), wrong: 0 };
      $('#t-along').textContent = 'Restart';
      showNext();
    }
    function showNext() {
      const a = along, e = events[a.pos], n = e.notes[0];
      const ahead = skipRests(a.pos + 1);
      const marks = [];
      if (ahead < events.length && T.midi(events[ahead].notes[0]) !== T.midi(n)) marks.push({ m: T.midi(events[ahead].notes[0]), text: '', cls: 'tone' });
      marks.push({ m: T.midi(n), text: T.label(n), cls: 'root' });
      kb.mark(marks, { reveal: false });
      kb.reveal([T.midi(n)]);
      strip.setNow(a.pos);
      const left = events.slice(a.pos).filter((x) => x.notes.length).length;
      feedback([`Play ${T.label(n)}${tune.hand ? ` (finger ${L.fingerFor(tune.hand, n)})` : ''}, ${beatsText(e.beats)}`,
        h('span', { class: 'muted', text: `  ·  ${left} note${left === 1 ? '' : 's'} to go · ${a.wrong} wrong` })]);
    }
    function onKeyWait(m) {
      const a = along;
      const n = events[a.pos].notes[0];
      if (m !== T.midi(n)) {
        a.wrong++;
        kb.mark([{ m, text: T.label(T.fromMidi(m)), cls: 'bad' }], { keep: true, reveal: false });
        setTimeout(() => { if (along === a && events[a.pos].notes[0] === n) showNext(); }, 450);
        return;
      }
      strip.markResult(a.pos, 'done');
      const ch = chordAt(a.pos);
      if (ch) MTAudio.play(L.voicing(ch.notes), { mode: 'harmonic', stop: false, vel: 0.3, dur: Math.min(3, ch.beats * spb()) });
      a.pos = skipRests(a.pos + 1);
      if (a.pos < events.length) { showNext(); return; }
      along = null;
      strip.setNow(-1);
      kb.clear();
      $('#t-along').textContent = 'Play again';
      const rec = record((r) => {
        const first = r.best == null;
        r.better = !first && a.wrong < r.best;
        r.best = first ? a.wrong : Math.min(r.best, a.wrong);
      });
      feedback([h('span', { class: 'verdict', text: a.wrong ? 'Well played! ' : 'Perfect! ' }),
        `${a.wrong} wrong note${a.wrong === 1 ? '' : 's'}${rec.better ? ', your best yet' : ''}. Played ${rec.plays} time${rec.plays === 1 ? '' : 's'}. `,
        h('span', { class: 'muted', text: 'Next: try it In time.' })], 'ok');
    }
    // save a finished play; fn updates the record (its "better" flag is not saved)
    function record(fn) {
      const store = MTStore.learn();
      const r = store.tunes[tune.id] || { plays: 0, best: null };
      r.plays++;
      fn(r);
      const better = r.better;
      delete r.better;
      store.tunes[tune.id] = r;
      MTStore.saveLearn();
      renderList();
      showMeta();
      return { ...r, better };
    }

    // ----- play along: in time -----
    function startTimed() {
      run = new MTUI.TimedRun({
        events, bpm: 60 / spb(), count: Number(tune.time.split('/')[0]) || 4, kb, strip,
        metronome: metro.checked, guide: guide.checked, backing: playBacking(),
        onStatus: (st) => {
          if (st.countIn) { feedback(['Get ready… ', h('b', { text: String(st.countIn) })]); return; }
          const c = st.counts;
          feedback([st.text || 'Play each note as it lights up.', h('span', { class: 'muted', text: `  ·  ${c.ok} on time · ${c.near} early/late · ${c.miss} missed` })]);
        },
        onDone: (r) => {
          run = null;
          $('#t-along').textContent = 'Play again';
          const rec = record((x) => {
            x.better = x.timedBest != null && r.score > x.timedBest;
            x.timedBest = Math.max(x.timedBest ?? 0, r.score);
          });
          // the boxes keep their colours: green on time, amber early/late, red missed
          feedback([h('span', { class: 'verdict', text: r.score >= 90 ? 'Great timing! ' : r.score >= 60 ? 'Nice! ' : 'Keep at it. ' }),
            `Score ${r.score}%${rec.better ? ', your best yet' : ''}: ${r.ok} on time, ${r.near} a bit early or late, ${r.miss} missed out of ${r.n}` +
            (r.wrong ? `, ${r.wrong} wrong key${r.wrong === 1 ? '' : 's'}.` : '.'),
            r.score < 60 ? h('span', { class: 'muted', text: ' Try a slower speed, or turn on "Play the tune quietly with me".' }) : ''], r.score >= 60 ? 'ok' : '');
        },
      });
      if (!run.start()) { run = null; feedback('Sound is not available in this browser.'); return; }
      $('#t-along').textContent = 'Restart';
    }

    function onKey(m) {
      if (listening) return;
      if (along) onKeyWait(m);
      else if (prac) onKeyPractice(m);
      else if (run) run.press(m);
    }
    $('#t-along').addEventListener('click', startAlong);

    addEventListener('hashchange', () => load(location.hash.slice(1)));
    MTStore.on((what) => { if (what === 'learn') renderList(); });
    renderList();
    load(location.hash.slice(1));
  });
})();
