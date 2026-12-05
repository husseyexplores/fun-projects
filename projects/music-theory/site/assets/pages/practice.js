/* Practice: seven drills, three levels, scored, with spaced repetition (Theory.pickItem/record).
 * A question only starts after a click or key press (Start / Next / an answer), so the ear drills
 * can play their sound straight away.
 */
(() => {
  'use strict';
  const T = Theory, { $, h } = MTUI;
  const DRILL_IDS = Object.keys(T.DRILLS);
  // drills answered on the piano itself instead of with buttons
  const byKey = (D) => D.kind === 'note' || D.kind === 'staff' || D.kind === 'melody';

  document.addEventListener('DOMContentLoaded', () => {
    let drill = DRILL_IDS.includes(MTStore.get('drill')) ? MTStore.get('drill') : DRILL_IDS[0];
    let q = null, answered = false, started = false, lastItem = null;
    const session = { asked: 0, right: 0 };
    let kb = null, kbRange = '';

    // ----- drill tabs, level, options -----
    const tabs = DRILL_IDS.map((id) => {
      const b = h('button', { type: 'button', 'data-v': id, title: T.DRILLS[id].title }, T.DRILLS[id].title);
      b.addEventListener('click', () => { drill = id; MTStore.set('drill', id); setup(); if (started) ask(); });
      return b;
    });
    $('#drills').replaceChildren(...tabs);

    const levelBtns = [...$('#levels').querySelectorAll('button')];
    for (const b of levelBtns) {
      b.addEventListener('click', () => { MTStore.setLevel(drill, b.dataset.v); setup(); if (started) ask(); });
    }
    const dirBoxes = [...$('#opt-dirs').querySelectorAll('input')];
    const dirs = () => dirBoxes.filter((x) => x.checked).map((x) => x.value);
    for (const box of dirBoxes) {
      box.addEventListener('change', () => {
        if (!dirs().length) box.checked = true; // keep at least one
        MTStore.set('directions', dirs());
      });
    }
    const inv = $('#inversions');
    inv.addEventListener('change', () => { MTStore.set('inversions', inv.checked); if (started) ask(); });

    function setup() {
      const D = T.DRILLS[drill];
      for (const b of tabs) b.setAttribute('aria-pressed', String(b.dataset.v === drill));
      const level = MTStore.level(drill);
      for (const b of levelBtns) b.setAttribute('aria-pressed', String(b.dataset.v === level));
      $('#opt-dirs').hidden = D.kind !== 'interval';
      $('#opt-inv').hidden = D.kind !== 'chord';
      const saved = MTStore.get('directions') || ['up'];
      for (const box of dirBoxes) box.checked = saved.includes(box.value);
      if (!dirs().length) dirBoxes[0].checked = true;
      inv.checked = !!MTStore.get('inversions');
      $('#options').hidden = D.kind === 'note' || D.kind === 'scale' || D.kind === 'staff' || D.kind === 'melody';
      $('#staff').hidden = D.kind !== 'staff';
      // keyboard: 2 octaves for finding notes, 3 for everything else
      const range = D.kind === 'note' ? '60-83' : '48-83';
      if (range !== kbRange) {
        const [from, to] = range.split('-').map(Number);
        kb = new MTUI.Keyboard($('#kb'), { from, to, onKey });
        kbRange = range;
      } else kb.clear();
      showStats();
      if (!started) {
        $('#prompt').textContent = D.title;
        $('#answers').replaceChildren();
        $('#feedback').className = 'feedback';
        $('#feedback').innerHTML = '<span class="muted">' + (D.kind === 'note' ? 'Tap the named key on the keyboard (any octave).'
          : D.kind === 'staff' ? 'Read the note on the staff, then play that exact key (the octave matters).'
          : D.kind === 'melody' ? 'Listen to a short tune, then play it back on the keyboard.'
          : D.ear ? 'Listen, then tap the answer (or press its number key).' : 'Read the notes on the keyboard, then tap the answer (or press its number key).') + '</span>';
        if (D.kind === 'staff') $('#staff').replaceChildren();
      }
    }

    function showStats() {
      const st = MTStore.drill(drill);
      $('#s-session').textContent = `${session.right} / ${session.asked}`;
      $('#s-streak').textContent = st.streak;
      $('#s-best').textContent = st.best;
    }

    // ----- questions -----
    function ask() {
      started = true;
      answered = false;
      const D = T.DRILLS[drill], level = MTStore.level(drill);
      const ids = T.pool(drill, level, { inversions: inv.checked });
      const st = MTStore.drill(drill);
      const item = T.pickItem(st, ids, Math.random, lastItem);
      lastItem = item;
      q = T.makeQuestion(drill, { level, item, directions: dirs(), inversions: inv.checked });

      $('#start').hidden = true;
      $('#next').hidden = true;
      $('#replay').hidden = D.kind === 'note' || D.kind === 'staff';
      $('#replay').textContent = D.ear ? '▶ Play again' : '▶ Play';
      $('#prompt').textContent = D.kind === 'note' || D.kind === 'staff' || D.kind === 'melody' ? q.prompt
        : D.ear ? `Which ${D.kind} is this?` + (D.kind === 'interval' ? ` (${q.direction === 'harmonic' ? 'together' : q.direction === 'down' ? 'going down' : 'going up'})` : '')
        : `Which ${D.kind} is this?`;
      $('#feedback').className = 'feedback';
      $('#feedback').innerHTML = '<span class="muted">' + (D.kind === 'melody' ? 'Listen, then play it back. Press R to hear it again.' : D.kind === 'staff' ? 'Play the exact key: the octave matters.' : D.ear ? 'Listen…' : D.kind === 'note' ? 'Any octave counts.' : D.kind === 'chord' ? 'Find the root, then the quality.' : 'The ringed note is where it starts.') + '</span>';

      kb.clear();
      // chords: don't give the root away (with inversions it's part of the question)
      if (!D.ear && !byKey(D)) kb.markNotes(q.notes, { root: D.kind === 'chord' ? -1 : rootIndex() });
      if (D.kind === 'staff') MTStaff.draw($('#staff'), [{ notes: q.notes, beats: 1, at: 0 }], { plain: true, clef: q.clef });
      if (D.kind === 'melody') {
        q.pos = 0; q.wrong = 0;
        kb.mark([{ m: T.midi(q.notes[0]), text: T.label(q.notes[0]), cls: 'root' }]);
      }

      const answers = byKey(D) ? [] : ids.map((id, i) => {
        const b = h('button', { type: 'button', 'data-id': id, title: T.itemLabel(drill, id) }, (i < 9 ? `${i + 1}. ` : '') + T.itemShort(drill, id));
        b.addEventListener('click', () => answer(id));
        return b;
      });
      $('#answers').replaceChildren(...answers);
      showStats();
      if (D.ear) play();
    }

    // which marked note is the root: after an inversion it's no longer the lowest
    function rootIndex() {
      if (T.DRILLS[drill].kind !== 'chord' || !q.inversion) return 0;
      return q.notes.length - q.inversion;
    }

    function play() {
      if (!q) return;
      const ms = q.notes.map(T.midi);
      MTAudio.play(ms, { mode: q.play, roll: q.play === 'harmonic' && ms.length > 2 ? 0.012 : 0 });
    }

    function finish(correct, chosenText) {
      answered = true;
      const st = MTStore.drill(drill);
      T.record(st, q.item, correct);
      MTStore.save();
      session.asked++;
      if (correct) session.right++;
      showStats();
      const D = T.DRILLS[drill];
      const fb = $('#feedback');
      fb.className = 'feedback ' + (correct ? 'ok' : 'bad');
      const right = T.itemLabel(drill, q.answer);
      fb.replaceChildren(
        h('span', { class: 'verdict', text: correct ? 'Right! ' : 'Not quite. ' }),
        correct ? '' : D.kind === 'melody' ? `${chosenText} ` : `${chosenText ? 'You picked ' + chosenText + '; ' : ''}it was ${D.kind === 'note' || D.kind === 'staff' ? '' : 'a '}${right}. `,
        h('br'),
        h('span', { class: 'muted', text: q.detail || '' }),
        st.streak >= 5 && correct ? h('span', { class: 'muted', text: ` · ${st.streak} in a row` }) : '',
      );
      $('#next').hidden = false;
      $('#next').focus({ preventScroll: true });
    }

    function answer(id) {
      if (answered || !q) return;
      const correct = id === q.answer;
      for (const b of $('#answers').querySelectorAll('button')) {
        b.disabled = true;
        if (b.dataset.id === q.answer) b.classList.add('ok');
        else if (b.dataset.id === id) b.classList.add('bad');
      }
      const D = T.DRILLS[drill];
      if (D.ear || D.kind === 'chord') kb.markNotes(q.notes, { root: rootIndex(), reveal: D.ear }); // reveal what was played / the root
      finish(correct, correct ? '' : T.itemLabel(drill, id));
    }

    // note-find, read the staff, melody: answered on the keyboard
    function onKey(m) {
      if (!q || answered) return;
      const kind = T.DRILLS[drill].kind;
      if (kind === 'staff') {
        const want = T.midi(q.notes[0]), ok = m === want;
        const marks = [{ m: want, text: T.label(q.notes[0]), cls: 'ok' }];
        if (!ok) marks.push({ m, text: T.label(T.fromMidi(m)), cls: 'bad' });
        kb.mark(marks);
        finish(ok, ok ? '' : T.label(T.fromMidi(m)) + T.fromMidi(m).oct);
        return;
      }
      if (kind === 'melody') {
        const want = q.notes[q.pos];
        if (m !== T.midi(want)) {
          q.wrong++;
          kb.mark([{ m, text: T.label(T.fromMidi(m)), cls: 'bad' }], { keep: true, reveal: false });
          return;
        }
        kb.mark([{ m, text: T.label(want), cls: 'ok' }], { keep: true, reveal: false });
        q.pos++;
        if (q.pos < q.notes.length) return;
        kb.mark(q.notes.map((n) => ({ m: T.midi(n), text: T.label(n), cls: 'ok' })));
        finish(q.wrong === 0, q.wrong ? `You got there with ${q.wrong} wrong key${q.wrong === 1 ? '' : 's'}.` : '');
        return;
      }
      if (kind !== 'note') return;
      const correct = T.isNote(q, m);
      const target = q.notes[0];
      const marks = [];
      for (let k = kb.from; k <= kb.to; k++) {
        if (T.isNote(q, k)) marks.push({ m: k, text: T.label(target), cls: 'ok' });
      }
      if (!correct) marks.push({ m, text: T.label(T.fromMidi(m)), cls: 'bad' });
      kb.mark(marks, { reveal: false });
      finish(correct, correct ? '' : T.label(T.fromMidi(m)));
    }

    $('#start').addEventListener('click', ask);
    $('#next').addEventListener('click', ask);
    $('#replay').addEventListener('click', play);
    document.addEventListener('keydown', (e) => {
      if (e.defaultPrevented) return; // the key played a note on the piano (two-row layout uses digits)
      if (e.ctrlKey || e.metaKey || e.altKey || /^(INPUT|SELECT|TEXTAREA)$/.test(e.target.tagName)) return;
      if (e.key === 'Enter' && answered) {
        if (e.target.closest && e.target.closest('button') && e.target.id !== 'next') return; // let a focused button act
        e.preventDefault();
        ask();
      } else if (/^[1-9]$/.test(e.key) && q && !answered) {
        const b = $('#answers').querySelectorAll('button')[Number(e.key) - 1];
        if (b) { e.preventDefault(); b.click(); }
      } else if ((e.key === 'r' || e.key === 'R') && q) {
        play();
      }
    });
    MTStore.on((what) => { if (what === 'progress') showStats(); });
    setup();
  });
})();
