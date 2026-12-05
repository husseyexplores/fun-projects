/* Shared page helpers (window.KnotsUI): the knot list, labels, lazy thumbnails and the step-by-step player. */
(() => {
  'use strict';

  const { Rope, KnotsData, KnotsInfo, KnotsStore } = window;
  const TYPES = { stopper: 'Stopper', loop: 'Loop', hitch: 'Hitch', bend: 'Bend', binding: 'Binding' };
  const USES = { everyday: 'Everyday', camping: 'Camping', boating: 'Boating', climbing: 'Climbing', fishing: 'Fishing' };
  const LEVELS = { 1: 'Easy', 2: 'Medium', 3: 'Hard' };

  // Knots in data order, with their text merged in.
  const ALL = KnotsData.KNOTS.filter((k) => KnotsInfo.INFO[k.id]).map((k) => ({ ...KnotsInfo.INFO[k.id], id: k.id, fig: k.fig, data: k }));
  const BY = Object.fromEntries(ALL.map((k) => [k.id, k]));

  function h(tag, attrs, ...kids) {
    const el = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs || {})) {
      if (v == null || v === false) continue;
      if (k === 'class') el.className = v;
      else if (k === 'text') el.textContent = v;
      else if (k === 'html') el.innerHTML = v;
      else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
      else el.setAttribute(k, v === true ? '' : v);
    }
    for (const c of kids.flat()) if (c != null && c !== false) el.append(c.nodeType ? c : document.createTextNode(c));
    return el;
  }

  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  const link = (id) => 'knot.html#' + id;

  // Final picture of a knot as SVG markup.
  function picture(k, opts) {
    return Rope.render(k.fig, null, { alt: k.name, cls: 'pic', ...(opts || {}) });
  }

  // Thumbnails are drawn when they come near the screen (and only once).
  let io = null;
  function lazyPicture(el, k, opts) {
    el.dataset.knot = k.id;
    el._opts = opts;
    if (!('IntersectionObserver' in window)) { el.innerHTML = picture(k, opts); return; }
    io = io || new IntersectionObserver((entries) => {
      for (const e of entries) {
        if (!e.isIntersecting) continue;
        io.unobserve(e.target);
        e.target.innerHTML = picture(BY[e.target.dataset.knot], e.target._opts);
      }
    }, { rootMargin: '300px 0px' });
    io.observe(el);
  }

  function tags(k) {
    return h('ul', { class: 'tags' },
      ...k.types.map((t) => h('li', { class: 'tag type' }, TYPES[t])),
      ...k.uses.map((u) => h('li', { class: 'tag' }, USES[u])),
      h('li', { class: 'tag level l' + k.level }, LEVELS[k.level]));
  }

  // ---------- step-by-step player ----------
  const ICON = {
    play: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 4.5v15l13-7.5z" fill="currentColor"/></svg>',
    pause: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 4h4v16H6zM14 4h4v16h-4z" fill="currentColor"/></svg>',
    prev: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 5h2v14H6zM20 5v14L9 12z" fill="currentColor"/></svg>',
    next: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M16 5h2v14h-2zM4 5v14l11-7z" fill="currentColor"/></svg>',
    again: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5V2L7 6l5 4V7a5 5 0 1 1-5 5H5a7 7 0 1 0 7-7z" fill="currentColor"/></svg>',
  };

  class Player {
    constructor(root, k, opts = {}) {
      this.k = k;
      this.root = root;
      this.B = Rope.prepare(k.fig, k.id);
      this.n = Math.max(this.B.steps, k.steps.length);
      this.t = 0;
      this.playing = false;
      this.hold = 0;
      this.compact = !!opts.compact;
      this.durs = [];
      for (let i = 0; i < this.n - 1; i++) {
        const a = Rope.progressFor(this.B, Math.min(i, this.B.steps - 1)), b = Rope.progressFor(this.B, Math.min(i + 1, this.B.steps - 1));
        const moved = a.reduce((s, v, j) => s + Math.abs(b[j] - v), 0);
        this.durs.push(moved < 1 ? 0.9 : Math.min(3.6, Math.max(1.1, 0.7 + moved / 210)));
      }
      this.build();
      this.draw();
      this.offStore = KnotsStore.on((what) => { if (what === 'settings') { this.syncOptions(); this.draw(); } });
    }

    build() {
      const k = this.k;
      const [, , vw, vh] = k.fig.view;
      this.fig = h('div', { class: 'fig', style: `aspect-ratio:${vw}/${vh}`, tabindex: '0', role: 'group', 'aria-label': `${k.name}, animated steps` });
      this.line = h('p', { class: 'step-line', 'aria-live': 'polite' });
      this.bPlay = h('button', { type: 'button', class: 'icon primary', 'aria-label': 'Play', html: ICON.play, onclick: () => this.toggle() });
      this.bPrev = h('button', { type: 'button', class: 'icon', 'aria-label': 'Previous step', title: 'Previous step', html: ICON.prev, onclick: () => this.go(Math.ceil(this.t) - 1) });
      this.bNext = h('button', { type: 'button', class: 'icon', 'aria-label': 'Next step', title: 'Next step', html: ICON.next, onclick: () => this.go(Math.floor(this.t) + 1, true) });
      this.bAgain = h('button', { type: 'button', class: 'icon', 'aria-label': 'Start again', title: 'Start again', html: ICON.again, onclick: () => { this.go(0); this.play(); } });
      this.scrub = h('input', { type: 'range', min: 0, max: this.n - 1, step: 0.01, value: 0, 'aria-label': 'Scrub through the steps', class: 'scrub' });
      this.scrub.addEventListener('input', () => { this.pause(); this.t = Number(this.scrub.value); this.draw(); });
      this.speed = h('select', { 'aria-label': 'Speed' },
        ...[[0.5, '½×'], [0.75, '¾×'], [1, '1×'], [1.5, '1½×'], [2, '2×']].map(([v, l]) => h('option', { value: v }, l)));
      this.speed.addEventListener('change', () => KnotsStore.set('speed', Number(this.speed.value)));
      const opt = (key, label, title) => {
        const input = h('input', { type: 'checkbox', 'data-opt': key });
        input.addEventListener('change', () => KnotsStore.set(key, input.checked));
        return h('label', { class: 'check', title }, input, label);
      };
      this.back = false;
      const backInput = h('input', { type: 'checkbox' });
      backInput.addEventListener('change', () => { this.back = backInput.checked; this.draw(); });
      const options = h('div', { class: 'opts' },
        opt('mirror', 'Left-handed', 'Mirror the picture'),
        h('label', { class: 'check', title: 'Show the knot from behind' }, backInput, 'Back view'),
        opt('labels', 'Labels', 'Name the standing part and the working end'),
        opt('ghost', 'Path ahead', 'Dashed line showing where the end goes next'));
      const controls = h('div', { class: 'controls' }, this.bAgain, this.bPrev, this.bPlay, this.bNext, this.scrub, this.speed);
      this.list = h('ol', { class: 'steps' }, ...k.steps.map((s, i) => h('li', {}, h('button', { type: 'button', onclick: () => this.go(i) }, s))));
      this.root.replaceChildren(this.fig, this.line, controls, options, this.compact ? '' : this.list);
      this.fig.addEventListener('keydown', (e) => {
        if (e.key === ' ' || e.key === 'k') { e.preventDefault(); this.toggle(); }
        if (e.key === 'ArrowRight') { e.preventDefault(); this.go(Math.floor(this.t) + 1, true); }
        if (e.key === 'ArrowLeft') { e.preventDefault(); this.go(Math.ceil(this.t) - 1); }
      });
      this.fig.addEventListener('click', () => this.toggle());
      this.syncOptions();
    }

    syncOptions() {
      for (const input of this.root.querySelectorAll('[data-opt]')) input.checked = !!KnotsStore.get(input.dataset.opt);
      this.speed.value = String(KnotsStore.get('speed'));
      if (!this.speed.value) this.speed.value = '1';
    }

    view() { return { mirror: KnotsStore.get('mirror') && !this.back, back: this.back }; }

    draw() {
      const k = this.k, t = this.t;
      const tf = Math.min(t, this.B.steps - 1);
      const cur = Math.min(this.n - 1, this.playing ? Math.floor(t + 0.001) + (t % 1 > 0.001 ? 1 : 0) : Math.round(t));
      const ghost = KnotsStore.get('ghost') && t < this.B.steps - 1;
      this.fig.innerHTML = Rope.render(k.fig, tf, {
        view: this.view(), labels: KnotsStore.get('labels'), ghost, ghostTo: Math.min(this.B.steps - 1, Math.floor(t + 1e-6) + 1), alt: `${k.name}, step ${cur + 1}`,
      });
      this.scrub.value = String(t);
      if (cur !== this.cur) {
        this.cur = cur;
        this.line.innerHTML = `<b>Step ${cur + 1} of ${this.n}.</b> ${esc(k.steps[cur] || '')}`;
        [...this.list.children].forEach((li, i) => li.classList.toggle('on', i === cur));
      }
      this.bPrev.disabled = t <= 0;
      this.bNext.disabled = t >= this.n - 1;
    }

    go(i, animate) {
      if (animate && this.playing && this.stopAt != null) { this.stopAt = Math.min(this.n - 1, this.stopAt + 1); return; }
      i = Math.max(0, Math.min(this.n - 1, i));
      if (animate && i === Math.floor(this.t) + 1 && i - this.t <= 1) {
        // animate one step forward, then stop
        this.stopAt = i;
        this.play(true);
        return;
      }
      this.pause();
      this.t = i;
      this.draw();
    }

    toggle() { if (this.playing) this.pause(); else { if (this.t >= this.n - 1) this.t = 0; this.stopAt = null; this.play(); } }

    play(keepStop) {
      if (!keepStop) this.stopAt = null;
      if (this.playing) return;
      this.playing = true;
      this.bPlay.innerHTML = ICON.pause;
      this.bPlay.setAttribute('aria-label', 'Pause');
      let last = performance.now();
      const frame = (now) => {
        if (!this.playing) return;
        const dt = Math.min(0.1, (now - last) / 1000);
        last = now;
        if (this.hold > 0) this.hold -= dt;
        else {
          const k = Math.floor(this.t), dur = this.durs[k] || 1;
          let nt = this.t + dt * KnotsStore.get('speed') / dur;
          const end = this.stopAt != null ? this.stopAt : this.n - 1;
          if (Math.floor(nt) > k || nt >= end) {
            nt = Math.min(Math.floor(this.t) + 1, end);
            this.hold = 0.9 / KnotsStore.get('speed');
          }
          this.t = nt;
          this.draw();
          if (this.t >= end) { this.pause(); return; }
        }
        this.raf = requestAnimationFrame(frame);
      };
      this.raf = requestAnimationFrame(frame);
    }

    pause() {
      this.playing = false;
      this.hold = 0;
      cancelAnimationFrame(this.raf);
      this.bPlay.innerHTML = ICON.play;
      this.bPlay.setAttribute('aria-label', 'Play');
      this.cur = -1;
      this.draw();
    }

    destroy() { this.pause(); this.offStore(); }
  }

  const fmtTime = (ms) => {
    const s = ms / 1000;
    return s < 60 ? s.toFixed(1) + ' s' : Math.floor(s / 60) + ':' + String(Math.round(s % 60)).padStart(2, '0');
  };

  const wrongFigure = (k, w) => Rope.variant(k.fig, w.flip, k.id + '-' + w.id);

  window.KnotsUI = { ALL, BY, TYPES, USES, LEVELS, h, esc, link, picture, lazyPicture, tags, Player, fmtTime, wrongFigure };
})();
