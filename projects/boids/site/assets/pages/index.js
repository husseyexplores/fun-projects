/* Boids page: the canvas (drawing, taps, rocks), the toolbar, rule and bird sliders, presets,
 * the "How it works" stepper and saved settings. The simulation itself is in assets/flock.js.
 *
 * Runs one requestAnimationFrame loop only while the flock is playing, the tab is visible and the
 * canvas is on screen. While paused it draws only when something changes.
 * Add ?debug to the URL to see frame times.
 */
(() => {
  'use strict';

  const { Flock, PRESETS } = window.Flock;
  const $ = (id) => document.getElementById(id);
  const SAVE_KEY = 'boids-settings';
  const PARAM_KEYS = ['separation', 'alignment', 'cohesion', 'spacing', 'radius', 'angle', 'speed', 'count'];
  const RULES = ['separation', 'alignment', 'cohesion'];
  const ROCK_R = 22, MAX_ROCKS = 40, POINTER_LINGER = 350;

  const canvas = $('sky'), wrap = $('wrap'), ctx = canvas.getContext('2d', { alpha: false });
  const debugEl = $('debug');
  const debug = /[?&]debug\b/.test(location.search);

  // ---- settings ----------------------------------------------------------------------------

  function load() {
    try { return JSON.parse(localStorage.getItem(SAVE_KEY)) || null; } catch { return null; }
  }
  const saved = load();
  const ui = { showView: false, tool: 'scatter' };
  let saveTimer = 0;
  function save() {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => {
      const p = flock.params, out = { edges: p.edges, on: { ...p.on }, ...ui };
      for (const k of PARAM_KEYS) out[k] = p[k];
      try { localStorage.setItem(SAVE_KEY, JSON.stringify(out)); } catch { /* storage blocked */ }
    }, 300);
  }

  // A sensible number of birds for the screen: more on big screens.
  const rect0 = wrap.getBoundingClientRect();
  const autoCount = Math.round(Math.min(600, Math.max(150, (rect0.width * rect0.height) / 1400)) / 10) * 10;

  const params = { count: autoCount };
  if (saved) {
    for (const k of PARAM_KEYS) if (typeof saved[k] === 'number' && isFinite(saved[k])) params[k] = saved[k];
    if (saved.edges === 'wrap' || saved.edges === 'walls') params.edges = saved.edges;
    if (saved.on && typeof saved.on === 'object') params.on = Object.fromEntries(RULES.map((r) => [r, saved.on[r] !== false]));
    ui.showView = saved.showView === true;
    if (['scatter', 'attract', 'obstacle'].includes(saved.tool)) ui.tool = saved.tool;
  }
  const flock = new Flock({ width: Math.max(1, rect0.width), height: Math.max(1, rect0.height), seed: (Math.random() * 2 ** 32) >>> 0, params });

  // ---- canvas size and colors --------------------------------------------------------------

  let W = 1, H = 1, dpr = 1;
  function fit() {
    const r = wrap.getBoundingClientRect();
    W = Math.max(1, r.width); H = Math.max(1, r.height);
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    const cw = Math.round(W * dpr), ch = Math.round(H * dpr);
    if (canvas.width !== cw || canvas.height !== ch) { canvas.width = cw; canvas.height = ch; }
    flock.resize(W, H);
    requestDraw();
  }

  let C = {};
  function readColors() {
    const cs = getComputedStyle(document.documentElement);
    const v = (n) => cs.getPropertyValue(n).trim();
    C = { sky: v('--sky'), bird: v('--bird'), focus: v('--focus'), nb: v('--nb'), view: v('--view'), rock: v('--rock'),
      rockEdge: v('--rock-edge'), sep: v('--sep'), ali: v('--ali'), coh: v('--coh'), pointer: v('--pointer'), muted: v('--muted') };
    requestDraw();
  }
  new MutationObserver(readColors).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', readColors);

  // ---- drawing -----------------------------------------------------------------------------

  const NOSE = 6.5, TAIL = 4, HALF = 3.2;

  // A bird: an arrowhead pointing along the unit heading (hx, hy).
  function shape(g, x, y, hx, hy, scale) {
    const n = NOSE * scale, t = TAIL * scale, w = HALF * scale;
    g.moveTo(x + hx * n, y + hy * n);
    g.lineTo(x - hx * t - hy * w, y - hy * t + hx * w);
    g.lineTo(x - hx * t * 0.45, y - hy * t * 0.45);
    g.lineTo(x - hx * t + hy * w, y - hy * t - hx * w);
    g.closePath();
  }
  function birdPath(i, scale) {
    const vx = flock.vx[i], vy = flock.vy[i], s = Math.hypot(vx, vy) || 1;
    shape(ctx, flock.px[i], flock.py[i], vx / s, vy / s, scale);
  }

  // The flock is drawn from pre-drawn sprites (one per heading, in device pixels): much cheaper than
  // filling a path per bird. Rebuilt when the color or pixel ratio changes.
  const ANGLES = 64, BOX = 15; // headings; sprite size in CSS px
  let sprite = null;
  function makeSprite() {
    const size = Math.ceil(BOX * dpr), c = document.createElement('canvas');
    c.width = size * ANGLES; c.height = size;
    const g = c.getContext('2d');
    g.fillStyle = C.bird;
    for (let k = 0; k < ANGLES; k++) {
      const a = (k / ANGLES) * Math.PI * 2;
      g.setTransform(dpr, 0, 0, dpr, k * size + size / 2, size / 2);
      g.beginPath(); shape(g, 0, 0, Math.cos(a), Math.sin(a), 1); g.fill();
    }
    sprite = { c, size, dpr, color: C.bird };
  }
  function drawFlock() {
    if (!sprite || sprite.dpr !== dpr || sprite.color !== C.bird) makeSprite();
    const { c, size } = sprite, px = flock.px, py = flock.py, vx = flock.vx, vy = flock.vy;
    const half = size / 2, k2 = ANGLES / (Math.PI * 2);
    ctx.setTransform(1, 0, 0, 1, 0, 0); // device pixels, so sprites land on whole pixels
    for (let i = 0, n = flock.n; i < n; i++) {
      const k = Math.round(Math.atan2(vy[i], vx[i]) * k2 + ANGLES) % ANGLES;
      ctx.drawImage(c, k * size, 0, size, size, Math.round(px[i] * dpr - half), Math.round(py[i] * dpr - half), size, size);
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function arrow(x, y, fx, fy, unit, color) {
    const len = Math.hypot(fx, fy) / unit * 28;
    if (len < 1.5) return;
    const ux = fx / Math.hypot(fx, fy), uy = fy / Math.hypot(fx, fy);
    const ex = x + ux * len, ey = y + uy * len, hd = Math.min(7, len * 0.5);
    ctx.strokeStyle = color; ctx.fillStyle = color; ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(ex - ux * hd * 0.6, ey - uy * hd * 0.6); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(ex, ey);
    ctx.lineTo(ex - ux * hd - uy * hd * 0.55, ey - uy * hd + ux * hd * 0.55);
    ctx.lineTo(ex - ux * hd + uy * hd * 0.55, ey - uy * hd - ux * hd * 0.55);
    ctx.closePath(); ctx.fill();
  }

  function draw() {
    const P = flock.params, n = flock.n;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = C.sky; ctx.fillRect(0, 0, W, H);

    // rocks
    if (flock.obstacles.length) {
      ctx.fillStyle = C.rock; ctx.strokeStyle = C.rockEdge; ctx.lineWidth = 1.5;
      ctx.beginPath();
      for (const o of flock.obstacles) { ctx.moveTo(o.x + o.r, o.y); ctx.arc(o.x, o.y, o.r, 0, Math.PI * 2); }
      ctx.fill(); ctx.stroke();
    }

    const f = ui.showView && flock.focus >= 0 && flock.focus < n ? flock.focus : -1;
    let nbs = null;
    if (f >= 0) {
      // what the focus bird sees: a wedge (or circle) of the view distance
      const x = flock.px[f], y = flock.py[f], head = Math.atan2(flock.vy[f], flock.vx[f]);
      const half = Math.min(P.angle, 360) / 2 * Math.PI / 180;
      ctx.fillStyle = C.view; ctx.strokeStyle = C.nb; ctx.lineWidth = 1;
      ctx.beginPath();
      if (P.angle >= 360) ctx.arc(x, y, P.radius, 0, Math.PI * 2);
      else { ctx.moveTo(x, y); ctx.arc(x, y, P.radius, head - half, head + half); ctx.closePath(); }
      ctx.fill(); ctx.globalAlpha = 0.5; ctx.stroke(); ctx.globalAlpha = 1;
      // separation distance
      ctx.setLineDash([4, 4]); ctx.strokeStyle = C.sep; ctx.globalAlpha = 0.7;
      ctx.beginPath(); ctx.arc(x, y, P.spacing, 0, Math.PI * 2); ctx.stroke();
      ctx.setLineDash([]); ctx.globalAlpha = 1;
      const info = flock.focusInfo && flock.focusInfo.index === f ? flock.focusInfo : null;
      nbs = info ? info.neighbors : flock.neighbors(f);
      // lines to neighbours (short way round when wrapping)
      ctx.strokeStyle = C.nb; ctx.globalAlpha = 0.45; ctx.lineWidth = 1;
      ctx.beginPath();
      for (const j of nbs) { flock._offset(x, y, flock.px[j], flock.py[j]); ctx.moveTo(x, y); ctx.lineTo(x + flock._ox, y + flock._oy); }
      ctx.stroke(); ctx.globalAlpha = 1;
    }

    drawFlock();

    if (f >= 0) {
      ctx.fillStyle = C.nb;
      ctx.beginPath();
      for (const j of nbs) birdPath(j, 1.25);
      ctx.fill();
      ctx.fillStyle = C.focus;
      ctx.beginPath(); birdPath(f, 1.8); ctx.fill();
      const info = flock.focusInfo && flock.focusInfo.index === f ? flock.focusInfo : null;
      if (info) {
        const x = flock.px[f], y = flock.py[f], u = info.maxForce;
        arrow(x, y, info.separation[0], info.separation[1], u, C.sep);
        arrow(x, y, info.alignment[0], info.alignment[1], u, C.ali);
        arrow(x, y, info.cohesion[0], info.cohesion[1], u, C.coh);
      }
    }

    // pointer
    const p = flock.pointer;
    if (p) {
      ctx.strokeStyle = C.pointer; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(p.x, p.y, p.mode === 'attract' ? 14 : 30, 0, Math.PI * 2); ctx.stroke();
      if (p.mode === 'attract') { ctx.fillStyle = C.pointer; ctx.beginPath(); ctx.arc(p.x, p.y, 4, 0, Math.PI * 2); ctx.fill(); }
    }
  }

  // ---- loop --------------------------------------------------------------------------------

  let paused = false, onScreen = true, rafId = 0, drawId = 0, last = 0;
  let pointerUpAt = 0;
  const stats = { frames: 0, work: 0, sim: 0, gap: 0, maxGap: 0, since: performance.now() };
  const shouldRun = () => !paused && onScreen && !document.hidden;

  function frame(t) {
    rafId = 0;
    const dt = last ? (t - last) / 1000 : 1 / 60;
    if (last) { stats.gap += t - last; stats.maxGap = Math.max(stats.maxGap, t - last); }
    last = t;
    const t0 = performance.now();
    if (flock.pointer && pointerUpAt && t0 - pointerUpAt > POINTER_LINGER) { flock.pointer = null; pointerUpAt = 0; }
    flock.step(Math.min(3, Math.max(0.25, dt * 60)));
    stats.sim += performance.now() - t0;
    draw();
    stats.work += performance.now() - t0; stats.frames++;
    if (debug && t0 - stats.since > 500) showStats(t0);
    if (shouldRun()) rafId = requestAnimationFrame(frame);
  }
  function showStats(now) {
    const fr = Math.max(1, stats.frames);
    debugEl.hidden = false;
    debugEl.textContent = `${flock.n} birds · frame ${(stats.gap / fr).toFixed(1)} ms (max ${stats.maxGap.toFixed(0)}) · sim ${(stats.sim / fr).toFixed(2)} + draw ${((stats.work - stats.sim) / fr).toFixed(2)} ms`;
    window.boidsStats = { birds: flock.n, frame: stats.gap / fr, maxFrame: stats.maxGap, work: stats.work / fr, sim: stats.sim / fr };
    Object.assign(stats, { frames: 0, work: 0, sim: 0, gap: 0, maxGap: 0, since: now });
  }
  function kick() {
    if (rafId || !shouldRun()) return;
    last = 0;
    rafId = requestAnimationFrame(frame);
  }
  function stop() { if (rafId) cancelAnimationFrame(rafId); rafId = 0; }
  function requestDraw() {
    if (rafId || drawId) return;
    drawId = requestAnimationFrame(() => { drawId = 0; draw(); });
  }

  document.addEventListener('visibilitychange', () => { if (document.hidden) stop(); else kick(); });
  if ('IntersectionObserver' in window) {
    new IntersectionObserver((entries) => {
      onScreen = entries[entries.length - 1].isIntersecting;
      if (onScreen) kick(); else stop();
    }).observe(canvas);
  }
  if ('ResizeObserver' in window) new ResizeObserver(fit).observe(wrap); else addEventListener('resize', fit);

  // ---- toolbar -----------------------------------------------------------------------------

  const playBtn = $('play');
  function setPaused(p) {
    paused = p;
    playBtn.textContent = p ? 'Play' : 'Pause';
    playBtn.setAttribute('aria-pressed', String(p));
    playBtn.title = p ? 'Play (space)' : 'Pause (space)';
    $('paused-note').hidden = !p;
    $('step').disabled = !p;
    if (p) stop(); else kick();
  }
  function stepOnce() {
    if (!paused) setPaused(true);
    flock.step(1);
    requestDraw();
  }
  playBtn.addEventListener('click', () => setPaused(!paused));
  $('step').addEventListener('click', stepOnce);
  $('restart').addEventListener('click', () => { flock.randomize(); requestDraw(); });

  const toolBtns = [...document.querySelectorAll('[data-tool]')];
  function setTool(t) {
    ui.tool = t;
    for (const b of toolBtns) b.setAttribute('aria-checked', String(b.dataset.tool === t));
    canvas.setAttribute('aria-label', t === 'obstacle' ? 'Birds flocking. Tap to add a rock, tap a rock to remove it.'
      : `Birds flocking. Tap or click to ${t === 'attract' ? 'attract' : 'scatter'} them.`);
  }
  for (const b of toolBtns) b.addEventListener('click', () => { setTool(b.dataset.tool); save(); });

  const edgeBtns = [...document.querySelectorAll('[data-edges]')];
  function showEdges() { for (const b of edgeBtns) b.setAttribute('aria-checked', String(b.dataset.edges === flock.params.edges)); }
  for (const b of edgeBtns) b.addEventListener('click', () => { flock.set({ edges: b.dataset.edges }); showEdges(); save(); requestDraw(); });

  const clearBtn = $('clear-rocks');
  clearBtn.addEventListener('click', () => { flock.obstacles.length = 0; clearBtn.hidden = true; requestDraw(); });

  document.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const tag = e.target.tagName;
    if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA' || (tag === 'BUTTON' && e.key === ' ')) return;
    if (e.key === ' ') { e.preventDefault(); setPaused(!paused); } else if (e.key === 'ArrowRight' && paused) { e.preventDefault(); stepOnce(); }
  });

  // ---- canvas taps -------------------------------------------------------------------------

  function at(e) { const r = canvas.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; }
  let activePointer = null;
  canvas.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    const { x, y } = at(e);
    if (ui.showView) {
      const i = flock.nearest(x, y, 26);
      if (i >= 0) { flock.focus = i; flock.focusInfo = null; requestDraw(); return; }
    }
    if (ui.tool === 'obstacle') {
      const hit = flock.obstacles.findIndex((o) => Math.hypot(o.x - x, o.y - y) < o.r + 4);
      if (hit >= 0) flock.obstacles.splice(hit, 1);
      else if (flock.obstacles.length < MAX_ROCKS) flock.obstacles.push({ x, y, r: ROCK_R });
      clearBtn.hidden = flock.obstacles.length === 0;
      requestDraw();
      return;
    }
    activePointer = e.pointerId;
    flock.pointer = { x, y, mode: ui.tool };
    pointerUpAt = 0;
    try { canvas.setPointerCapture(e.pointerId); } catch { /* ignore */ }
    if (paused) requestDraw();
  });
  canvas.addEventListener('pointermove', (e) => {
    if (e.pointerId !== activePointer || !flock.pointer) return;
    const { x, y } = at(e);
    flock.pointer.x = x; flock.pointer.y = y;
    if (paused) requestDraw();
  });
  const release = (e) => {
    if (e.pointerId !== activePointer) return;
    activePointer = null;
    pointerUpAt = performance.now();
    if (paused) { flock.pointer = null; requestDraw(); }
  };
  canvas.addEventListener('pointerup', release);
  canvas.addEventListener('pointercancel', release);

  // ---- sliders, rule switches, presets -----------------------------------------------------

  const fmt = {
    separation: (v) => v.toFixed(2), alignment: (v) => v.toFixed(2), cohesion: (v) => v.toFixed(2),
    spacing: (v) => `${v} px`, radius: (v) => `${v} px`, angle: (v) => `${v}°`, speed: (v) => v.toFixed(1), count: (v) => String(v),
  };
  const sliders = [...document.querySelectorAll('[data-p]')];
  const ruleBoxes = [...document.querySelectorAll('[data-on]')];
  const viewBox = $('showView');

  function showValues() {
    const p = flock.params;
    for (const s of sliders) {
      const k = s.dataset.p;
      s.value = p[k];
      document.querySelector(`[data-out="${k}"]`).textContent = fmt[k](p[k]);
    }
    for (const b of ruleBoxes) b.checked = !!p.on[b.dataset.on];
    viewBox.checked = ui.showView;
    $('legend').hidden = !ui.showView;
    showEdges();
    showPreset();
  }
  for (const s of sliders) {
    s.addEventListener('input', () => {
      const k = s.dataset.p, v = Number(s.value);
      flock.set({ [k]: v });
      document.querySelector(`[data-out="${k}"]`).textContent = fmt[k](v);
      showPreset(); save(); requestDraw();
    });
  }
  for (const b of ruleBoxes) b.addEventListener('change', () => { flock.set({ on: { [b.dataset.on]: b.checked } }); save(); requestDraw(); });

  function setView(on) {
    ui.showView = on;
    viewBox.checked = on;
    $('legend').hidden = !on;
    if (on && (flock.focus < 0 || flock.focus >= flock.n)) flock.focus = Math.max(-1, flock.nearest(W / 2, H / 2));
    if (!on) { flock.focus = -1; flock.focusInfo = null; }
    requestDraw();
  }
  viewBox.addEventListener('change', () => { setView(viewBox.checked); save(); });

  const presetBox = $('presets');
  for (const [key, p] of Object.entries(PRESETS)) {
    const b = document.createElement('button');
    b.type = 'button'; b.textContent = p.label; b.dataset.preset = key;
    b.addEventListener('click', () => {
      const { label, ...values } = p;
      flock.set({ ...values, on: { separation: true, alignment: true, cohesion: true } });
      showValues(); save(); requestDraw();
    });
    presetBox.appendChild(b);
  }
  function showPreset() {
    const P = flock.params;
    for (const b of presetBox.children) {
      const p = PRESETS[b.dataset.preset];
      const match = Object.keys(p).every((k) => k === 'label' || Math.abs(P[k] - p[k]) < 1e-6) && RULES.every((r) => P.on[r]);
      b.setAttribute('aria-pressed', String(match));
    }
  }

  // ---- "How it works" stepper -------------------------------------------------------------

  const lessons = [...document.querySelectorAll('.lesson')];
  const only = (r) => Object.fromEntries(RULES.map((x) => [x, x === r]));
  const all = { separation: true, alignment: true, cohesion: true };
  // what each step switches on; `fresh` scatters the birds so the rule's effect is easy to see
  const STEPS = [
    null,
    { on: all, view: true },
    { on: only('separation'), view: true, fresh: true },
    { on: only('alignment'), view: true, fresh: true },
    { on: only('cohesion'), view: true, fresh: true },
    { on: all, view: true, fresh: true },
    { on: all, view: false },
  ];
  let lesson = 0;
  const dots = $('dots');
  dots.innerHTML = lessons.map(() => '<i></i>').join('');
  function showLesson(i, apply) {
    lesson = i;
    lessons.forEach((el, k) => { el.hidden = k !== i; });
    [...dots.children].forEach((d, k) => d.classList.toggle('on', k === i));
    $('prev').disabled = i === 0;
    $('next').textContent = i === 0 ? 'Start' : i === lessons.length - 1 ? 'Start over' : 'Next';
    const s = STEPS[i];
    if (apply && s) {
      flock.set({ on: s.on });
      if (s.fresh) flock.randomize();
      if (s.fresh && s.view) flock.focus = flock.nearest(W / 2, H / 2);
      setView(s.view);
      showValues(); save();
      if (paused) setPaused(false);
    }
  }
  $('prev').addEventListener('click', () => showLesson(Math.max(0, lesson - 1), true));
  $('next').addEventListener('click', () => showLesson(lesson === lessons.length - 1 ? 0 : lesson + 1, true));

  // ---- start -------------------------------------------------------------------------------

  readColors();
  setTool(ui.tool);
  setView(ui.showView);
  showValues();
  showLesson(0, false);
  setPaused(false);
  fit();
  kick();
})();
