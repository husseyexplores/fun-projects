/* Practice: timed tying and spot the mistake. Nothing is saved. */
(() => {
  'use strict';

  const { ALL, BY, h, link, picture, fmtTime, wrongFigure } = window.KnotsUI;
  const { Rope } = window;

  // ---------- timed tying ----------
  const timedBody = document.getElementById('timed-body');
  const params = new URLSearchParams(location.search);
  let timer = null;
  function renderTimed() {
    const pickId = params.get('knot') && BY[params.get('knot')] ? params.get('knot') : ALL[0].id;
    const sel = h('select', { 'aria-label': 'Knot to tie' }, ...ALL.map((k) => h('option', { value: k.id, selected: k.id === pickId }, k.name)));
    const memory = h('input', { type: 'checkbox' });
    const pic = h('div', { class: 'timed-pic' });
    const clock = h('div', { class: 'clock', 'aria-live': 'off' }, '0.0 s');
    const start = h('button', { type: 'button', class: 'primary' }, 'Start');
    const done = h('button', { type: 'button', class: 'primary', hidden: true }, 'Done');
    const cancel = h('button', { type: 'button', hidden: true }, 'Cancel');
    const status = h('p', { class: 'timed-result', 'aria-live': 'polite' });
    const showPic = () => { const k = BY[sel.value]; pic.innerHTML = memory.checked && !timer ? '' : picture(k); pic.hidden = memory.checked; };
    sel.addEventListener('change', () => { showPic(); status.textContent = ''; clock.textContent = '0.0 s'; });
    memory.addEventListener('change', showPic);
    let t0 = 0, raf = 0;
    const tick = () => { clock.textContent = fmtTime(performance.now() - t0); raf = requestAnimationFrame(tick); };
    const stop = () => { cancelAnimationFrame(raf); timer = null; start.hidden = false; done.hidden = true; cancel.hidden = true; sel.disabled = false; };
    start.addEventListener('click', () => {
      t0 = performance.now(); timer = true; status.textContent = '';
      start.hidden = true; done.hidden = false; cancel.hidden = false; sel.disabled = true;
      tick(); done.focus();
    });
    done.addEventListener('click', () => {
      const ms = performance.now() - t0;
      stop();
      clock.textContent = fmtTime(ms);
      status.textContent = `${fmtTime(ms)}. Check it against the picture before you count it.`;
      memory.checked = false; showPic();
    });
    cancel.addEventListener('click', () => { stop(); clock.textContent = '0.0 s'; });
    timedBody.replaceChildren(
      h('div', { class: 'row' }, h('label', { class: 'field' }, 'Knot', sel), h('label', { class: 'check' }, memory, 'From memory (hide the picture)')),
      h('div', { class: 'timed' }, pic, h('div', { class: 'timed-side' }, clock, h('div', { class: 'row' }, start, done, cancel), status)));
    showPic();
  }

  // ---------- spot the mistake ----------
  const quizBody = document.getElementById('quiz-body');
  const POOL = ALL.flatMap((k) => (k.data.wrong || []).map((w) => ({ k, w })));
  let order = [], qi = 0;
  const score = { right: 0, total: 0 }; // this visit only
  const shuffle = (a) => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  function renderQuiz() {
    if (!POOL.length) { quizBody.replaceChildren(h('p', { class: 'note' }, 'No questions yet.')); return; }
    if (qi >= order.length) { order = shuffle(POOL.map((_, i) => i)); qi = 0; }
    const { k, w } = POOL[order[qi]];
    const wrongFig = wrongFigure(k, w);
    const sides = shuffle([{ ok: true, svg: picture(k) }, { ok: false, svg: Rope.render(wrongFig, null, { alt: 'Picture B', cls: 'pic' }) }]);
    const scoreLine = h('p', { class: 'note' });
    const showScore = () => { scoreLine.textContent = score.total ? `Score: ${score.right} of ${score.total}.` : ''; };
    showScore();
    const feedback = h('div', { class: 'quiz-feedback', 'aria-live': 'polite' });
    const next = h('button', { type: 'button', class: 'primary', hidden: true, onclick: () => { qi++; renderQuiz(); } }, 'Next question');
    let answered = false;
    const choices = sides.map((s, i) => {
      const b = h('button', { type: 'button', class: 'quiz-choice', 'aria-label': `Picture ${'AB'[i]}` });
      b.innerHTML = s.svg + `<span class="quiz-letter">${'AB'[i]}</span>`;
      b.addEventListener('click', () => {
        if (answered) return;
        answered = true;
        score.total++; if (s.ok) score.right++;
        showScore();
        choices.forEach((c, j) => c.classList.add(sides[j].ok ? 'right' : 'wrong'));
        feedback.replaceChildren(
          h('p', { class: s.ok ? 'ok' : 'bad' }, s.ok ? 'Right! ' : 'Not quite. ', `Picture ${'AB'[sides.findIndex((x) => !x.ok)]} is wrong: ${w.label.toLowerCase()}.`),
          h('p', {}, w.why), h('p', { class: 'note' }, h('a', { href: link(k.id) }, `How to tie the ${k.name.toLowerCase()}`)));
        next.hidden = false; next.focus();
      });
      return b;
    });
    quizBody.replaceChildren(
      h('p', {}, `Which picture shows a correctly tied `, h('b', {}, k.name.toLowerCase()), '?'),
      h('div', { class: 'quiz-pair' }, ...choices), feedback, next,
      scoreLine);
  }

  renderTimed();
  renderQuiz();
})();
