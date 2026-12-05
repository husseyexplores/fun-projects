/* Lessons: the list (no hash) and one lesson at a time (lessons.html#<id>), step by step.
 * Steps come from MTLearn.LESSONS (see the comment at the top of learn.js). A step with a task or
 * a quiz has to be done (or skipped) before Next. Finishing the last step marks the lesson done
 * in MTStore.learn().lessons.
 */
(() => {
  'use strict';
  const T = Theory, L = MTLearn, { $, h } = MTUI;

  document.addEventListener('DOMContentLoaded', () => {
    const list = $('#list-view'), view = $('#lesson-view');
    let les = null, step = 0, done = [], kb = null, kbRange = '';
    let task = null; // { kind, targets, i, fingers }
    let staffView = null; // MTStaff drawing for this step (step.staff, or a task with read: true)
    let rrun = null; // rhythm task: the TimedRun playing now (scored, or a "Listen first" demo)
    let stopTune = () => {};
    const parse = (s) => L.parseTune(s);

    // ----- list -----
    function renderList() {
      const learned = MTStore.learn().lessons;
      $('#lessons').replaceChildren(...L.LESSONS.map((l, i) => h('li', {},
        h('a', { href: '#' + l.id, class: learned[l.id] ? 'done' : '' },
          h('span', { class: 'num', text: learned[l.id] ? '✓' : String(i + 1) }),
          h('span', { class: 'what' }, h('b', { text: l.title }), h('span', { text: l.blurb }))))));
      const n = L.LESSONS.filter((l) => learned[l.id]).length;
      const next = L.LESSONS.find((l) => !learned[l.id]);
      $('#done-sum').textContent = n ? `${n} of ${L.LESSONS.length} done` : '';
      const c = $('#continue');
      c.hidden = !next;
      if (next) {
        c.href = '#' + next.id;
        c.textContent = n ? `Continue: ${next.title}` : 'Start lesson 1';
      }
    }

    // ----- one lesson -----
    function open(id) {
      stopTune();
      les = L.LESSONS.find((l) => l.id === id);
      if (!les) { list.hidden = false; view.hidden = true; renderList(); document.title = 'Lessons · Music theory'; return; }
      list.hidden = true; view.hidden = false;
      const n = L.LESSONS.indexOf(les);
      $('#l-num').textContent = `Lesson ${n + 1} of ${L.LESSONS.length}`;
      $('#l-title').textContent = les.title;
      document.title = `${les.title} · Music theory`;
      step = 0;
      done = les.steps.map((s) => !s.task && !s.quiz);
      if (les.range !== kbRange) {
        const [from, to] = les.range.split('-').map(Number);
        kb = new MTUI.Keyboard($('#kb'), { from, to, onKey });
        kbRange = les.range;
      }
      $('#l-card').hidden = false;
      $('#l-end').hidden = true;
      show();
      scrollTo(0, 0);
    }

    function stopRhythm() { if (rrun) { rrun.stop(); rrun = null; } }
    function show() {
      stopTune();
      stopRhythm();
      task = null;
      const s = les.steps[step];
      $('#l-rhythm').hidden = !(s.task && s.task.kind === 'rhythm');
      $('#l-dots').replaceChildren(...les.steps.map((_, i) => h('span', { class: (i === step ? 'on ' : '') + (done[i] ? 'done' : '') })));
      $('#l-text').innerHTML = s.text;
      kb.clear();
      if (s.mark) markList(s.mark);
      drawStaff(s);
      $('#l-demos').replaceChildren(...(s.demo || []).map((d) => {
        const b = h('button', { type: 'button', text: d.label });
        b.addEventListener('click', () => {
          const ev = parse(d.tune);
          const seen = new Map();
          for (const e of ev) for (const n of e.notes) seen.set(T.midi(n), n);
          // all the demo's notes faintly; the one(s) sounding now in dark purple, like Listen on Songs
          const all = [...seen.values()].map((n) => ({ m: T.midi(n), text: T.label(n), cls: 'tone' }));
          kb.mark(all);
          stopTune = MTUI.playTune(ev, {
            bpm: d.bpm || 100, kb,
            onStep: (i) => {
              const now = new Set(ev[i].notes.map(T.midi));
              if (now.size) kb.mark(all.map((x) => (now.has(x.m) ? { ...x, cls: 'root' } : x)), { reveal: false });
            },
            onEnd: () => kb.mark(all, { reveal: false }),
          });
        });
        return b;
      }));
      const fb = $('#l-feedback');
      fb.hidden = !s.task && !s.quiz;
      fb.className = 'feedback';
      fb.textContent = '';
      $('#l-prompt').hidden = !s.task;
      $('#l-quiz').hidden = !s.quiz;
      if (s.task) startTask(s.task);
      if (s.quiz) showQuiz(s.quiz);
      navState();
    }

    // step.staff: { notes, clef?, key?, time?, labels? } (or a list of them, drawn side by side);
    // a task with read: true shows its notes on a staff instead of marking the keys
    function drawStaff(s) {
      const box = $('#l-staff');
      staffView = null;
      const list = s.staff ? [].concat(s.staff) : s.task && s.task.read ? [{ notes: s.task.notes, clef: s.task.clef, key: s.task.key }] : [];
      box.hidden = !list.length;
      if (!list.length) { box.replaceChildren(); return; }
      const wrap = h('div', { class: list.length > 1 ? 'staves' : '' });
      box.replaceChildren(wrap);
      list.forEach((st) => {
        const el = h('div');
        wrap.append(el);
        const v = MTStaff.draw(el, parse(st.notes), { plain: !st.time, clef: st.clef, key: st.key, time: st.time, labels: !!st.labels });
        if (!staffView) staffView = v;
      });
    }

    function markList(mark) {
      const ev = parse(mark.notes);
      const labels = typeof mark.labels === 'string' ? mark.labels.split(' ') : null;
      kb.mark(ev.map((e, i) => ({ m: T.midi(e.notes[0]), text: mark.labels === false ? '' : labels ? labels[i] : T.label(e.notes[0]), cls: 'tone' })));
    }

    function navState() {
      const ok = done[step];
      $('#l-next').disabled = !ok;
      $('#l-skip').hidden = ok;
      $('#l-back').disabled = step === 0;
      $('#l-next').firstChild.textContent = step === les.steps.length - 1 ? 'Finish ' : 'Next ';
    }

    function complete(msg) {
      done[step] = true;
      const fb = $('#l-feedback');
      fb.className = 'feedback ok';
      fb.replaceChildren(h('span', { class: 'verdict', text: 'Nice! ' }), msg || '');
      $('#l-dots').children[step].classList.add('done');
      navState();
      $('#l-next').focus({ preventScroll: true });
    }

    // ----- tasks: play keys -----
    function startTask(t) {
      if (t.kind === 'rhythm') { startRhythm(t); return; }
      const ev = parse(t.notes);
      task = { kind: t.kind, read: !!t.read, targets: ev.map((e) => e.notes[0]), i: 0, fingers: t.fingers ? t.fingers.split(' ') : null, wrong: 0 };
      $('#l-prompt').textContent = t.prompt;
      nextTarget();
      if (done[step]) {
        const fb = $('#l-feedback');
        fb.className = 'feedback';
        fb.textContent = 'Play it again if you like, or go on.';
      }
    }
    function nextTarget() {
      const t = task, n = t.targets[t.i];
      if (t.kind === 'seq' && t.read) {
        // reading: the note is shown on the staff only
        kb.clear();
        if (staffView) staffView.setNow(t.i);
        if (!done[step]) feedback(`Play the highlighted note on the staff${t.fingers ? ` with finger ${t.fingers[t.i]}` : ''}.`, `${t.i + 1} of ${t.targets.length}`);
      } else if (t.kind === 'seq') {
        kb.mark([{ m: T.midi(n), text: t.fingers ? t.fingers[t.i] : T.label(n), cls: 'root' }]);
        if (!done[step]) feedback(`Play the marked key${t.fingers ? ` with finger ${t.fingers[t.i]}` : ''} (${T.label(n)}).`, `${t.i + 1} of ${t.targets.length}`);
      } else if (!done[step]) {
        feedback(h('span', {}, 'Find ', h('b', { text: T.label(n) })), t.targets.length > 1 ? `${t.i + 1} of ${t.targets.length}` : '');
      }
    }
    function feedback(main, extra) {
      if (done[step]) return;
      const fb = $('#l-feedback');
      fb.className = 'feedback';
      fb.replaceChildren(main, extra ? h('span', { class: 'muted', text: '  ·  ' + extra }) : '');
    }
    function onKey(m) {
      if (rrun) { rrun.press(m); return; }
      if (!task) return;
      const t = task, target = t.targets[t.i];
      const right = t.kind === 'seq' ? m === T.midi(target) : ((m % 12) + 12) % 12 === T.pc(target);
      if (!right) {
        t.wrong++;
        const name = T.label(T.fromMidi(m));
        if (t.kind === 'find') {
          kb.mark([{ m, text: name, cls: 'bad' }]);
          if (!done[step]) feedback(h('span', {}, `That's ${name}. Find `, h('b', { text: T.label(target) }), '.'), '');
        } else if (t.read) {
          // reading from the staff: say what was played, but don't give the answer away
          kb.mark([{ m, text: name, cls: 'bad' }], { reveal: false });
          if (!done[step]) feedback(`That was ${name}. Look at the staff again.`, `${t.i + 1} of ${t.targets.length}`);
        } else {
          kb.mark([{ m: T.midi(target), text: t.fingers ? t.fingers[t.i] : T.label(target), cls: 'root' }, { m, text: name, cls: 'bad' }], { reveal: false });
          setTimeout(() => { if (task === t && t.targets[t.i] === target) nextTarget(); }, 500);
        }
        return;
      }
      if (t.kind === 'find') kb.mark([{ m, text: T.label(target), cls: 'ok' }], { reveal: false });
      if (t.read) { kb.mark([{ m, text: T.label(target), cls: 'ok' }], { reveal: false }); if (staffView) staffView.mark(t.i, 'ok'); }
      t.i++;
      if (t.i < t.targets.length) { nextTarget(); return; }
      if (t.kind === 'seq') kb.mark(t.targets.map((n, i) => ({ m: T.midi(n), text: t.fingers ? t.fingers[i] : T.label(n), cls: 'ok' })), { reveal: false });
      if (t.read && staffView) staffView.setNow(-1);
      const already = done[step];
      t.i = 0;
      if (t.read && already) setTimeout(() => { if (task === t && staffView) staffView.clear(); }, 650);
      if (!already) complete(t.wrong ? `Done, with ${t.wrong} wrong key${t.wrong > 1 ? 's' : ''} on the way.` : 'All right first time.');
      else setTimeout(() => { if (task === t) nextTarget(); }, 700);
    }

    // ----- tasks: play in time (rhythm) -----
    // Counted in, then judged like the songs' In time mode. Passing = nothing missed and a score of
    // 70% or more. Any key counts unless the task says anyKey: false (then the marked keys).
    function rfb(main, cls = '') {
      const fb = $('#l-feedback');
      fb.className = 'feedback' + (cls ? ' ' + cls : '');
      fb.replaceChildren(...[].concat(main));
    }
    function startRhythm(t) {
      const ev = parse(t.notes);
      const anyKey = t.anyKey !== false;
      const strip = new MTUI.NoteStrip($('#l-strip'), ev);
      $('#l-prompt').textContent = t.prompt;
      const first = ev.find((e) => e.notes.length).notes[0];
      kb.mark([{ m: T.midi(first), text: T.label(first), cls: 'root' }]);
      const count = t.count || 4;
      rfb(done[step] ? 'Play it again if you like, or go on.'
        : `Press Start. You'll hear ${count} clicks to count you in (the first is higher), then play${anyKey ? ': any key works' : ''}.`);
      const countIn = (st) => { if (st.countIn) rfb(['Count in… ', h('b', { text: String(count - st.countIn + 1) })]); };
      $('#l-r-start').onclick = () => {
        stopTune(); stopRhythm(); strip.reset();
        rrun = new MTUI.TimedRun({
          events: ev, bpm: t.bpm, count, kb, strip, anyKey, metronome: true,
          onStatus: (st) => {
            if (st.countIn) { countIn(st); return; }
            rfb([st.text || 'Play as each box lights up.', h('span', { class: 'muted', text: `  ·  ${st.counts.ok} on time · ${st.counts.near} early/late · ${st.counts.miss} missed` })]);
          },
          onDone: (r) => {
            rrun = null;
            const line = `Score ${r.score}%: ${r.ok} on time, ${r.near} a bit early or late, ${r.miss} missed out of ${r.n}.`;
            if (r.miss === 0 && r.score >= 70) {
              if (done[step]) rfb([h('span', { class: 'verdict', text: 'Nice! ' }), line], 'ok');
              else complete(line);
            } else {
              rfb([h('span', { class: 'verdict', text: 'Not quite. ' }), line, ' ',
                h('span', { class: 'muted', text: r.miss ? 'Play every note; keep counting through the long ones. Press Start to try again.' : 'Listen first, then press Start to try again.' })], 'bad');
            }
          },
        });
        if (!rrun.start()) { rrun = null; rfb('Sound is not available in this browser.'); }
      };
      $('#l-r-listen').onclick = () => {
        stopTune(); stopRhythm(); strip.reset();
        rrun = new MTUI.TimedRun({
          events: ev, bpm: t.bpm, count, kb, strip, judge: false, guide: true, metronome: true,
          onStatus: (st) => { if (st.countIn) countIn(st); else if (!st.text) rfb('Listen to where each note falls against the clicks.'); },
          onDone: () => { rrun = null; strip.reset(); rfb('Your turn: press Start.'); },
        });
        if (!rrun.start()) { rrun = null; rfb('Sound is not available in this browser.'); }
      };
    }

    // ----- quiz -----
    function showQuiz(q) {
      $('#l-q').textContent = q.q;
      const btns = q.options.map((o, i) => {
        const b = h('button', { type: 'button', 'data-i': i }, `${i + 1}. ${o}`);
        b.addEventListener('click', () => {
          if (i === q.answer) {
            for (const x of btns) x.disabled = true;
            b.classList.add('ok');
            complete(q.why);
          } else {
            b.classList.add('bad');
            b.disabled = true;
            const fb = $('#l-feedback');
            fb.className = 'feedback bad';
            fb.replaceChildren(h('span', { class: 'verdict', text: 'Not quite. ' }), 'Try another answer.');
          }
        });
        return b;
      });
      $('#l-answers').replaceChildren(...btns);
      if (done[step]) {
        for (const x of btns) x.disabled = true;
        btns[q.answer].classList.add('ok');
        complete(q.why);
      }
    }

    // ----- navigation -----
    function next() {
      if (step < les.steps.length - 1) { step++; show(); return; }
      finish();
    }
    function finish() {
      stopTune();
      stopRhythm();
      const learned = MTStore.learn();
      learned.lessons[les.id] = true;
      MTStore.saveLearn();
      $('#l-card').hidden = true;
      $('#l-end').hidden = false;
      $('#l-dots').replaceChildren();
      const n = L.LESSONS.indexOf(les), nx = L.LESSONS[n + 1];
      const song = L.TUNES.find((t) => t.id === les.song);
      $('#l-end-text').textContent = nx ? `Next up: ${nx.title}. ${nx.blurb}` : 'That was the last lesson. Keep going with the songs and the Practice drills.';
      const a = $('#l-end-next');
      a.hidden = !nx;
      if (nx) { a.href = '#' + nx.id; a.textContent = `Lesson ${n + 2}: ${nx.title}`; }
      const sa = $('#l-end-song');
      sa.hidden = !song;
      if (song) { sa.href = 'songs.html#' + song.id; sa.textContent = `Play ${song.title}`; }
      (nx ? a : sa).focus({ preventScroll: true });
    }
    $('#l-next').addEventListener('click', next);
    $('#l-skip').addEventListener('click', () => { done[step] = true; next(); });
    $('#l-back').addEventListener('click', () => { if (step > 0) { step--; show(); } });

    document.addEventListener('keydown', (e) => {
      if (e.defaultPrevented) return; // the key played a note on the piano (two-row layout uses digits)
      if (view.hidden || e.ctrlKey || e.metaKey || e.altKey || /^(INPUT|SELECT|TEXTAREA)$/.test(e.target.tagName)) return;
      if (e.key === 'Enter' && !$('#l-card').hidden && done[step]) {
        if (e.target.closest && e.target.closest('button, a') && e.target.id !== 'l-next') return; // let a focused button act
        e.preventDefault();
        next();
      } else if (/^[1-9]$/.test(e.key) && !$('#l-quiz').hidden) {
        const b = $('#l-answers').querySelectorAll('button')[Number(e.key) - 1];
        if (b && !b.disabled) { e.preventDefault(); b.click(); }
      }
    });

    const route = () => open(decodeURIComponent(location.hash.slice(1)));
    addEventListener('hashchange', route);
    MTStore.on((what) => { if (what === 'learn' && !list.hidden) renderList(); });
    route();
  });
})();
