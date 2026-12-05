/* Falling sand page: canvas sizing and drawing, painting with touch or mouse, the palette and
 * toolbar, scenes, save slots, PNG export and kept settings. The simulation is in assets/sand.js.
 *
 * The canvas has one pixel per cell and is scaled up by a whole number of device pixels (CSS
 * `image-rendering: pixelated`), so each frame is one ImageData written straight to it.
 * One requestAnimationFrame loop runs only while playing (or painting), the tab is visible and the
 * box is on screen. Add ?debug to the URL to see frame times (and get `window.sandSim`).
 */
(() => {
  'use strict';

  const { Sand, MAT, NAMES, SCENES, palette, swatch } = window.Sand;
  const $ = (id) => document.getElementById(id);
  const KEY = 'falling-sand-';            // every storage key starts with this
  const MAX_CELLS = 64000;                // grid size cap (big screens get bigger cells)
  const MIN_CELL = 3;                     // smallest cell, CSS px
  const MAX_STEPS = 4;                    // steps per frame at most (catching up after a slow frame)
  const SIM_BUDGET = 9;                   // ms of simulation per frame; a slow device runs slower instead of stuttering
  // share of brush cells filled per paint (pouring looks grainy, solids are solid)
  const DENSITY = { [MAT.SAND]: 0.45, [MAT.WATER]: 0.55, [MAT.OIL]: 0.55, [MAT.LAVA]: 0.55, [MAT.SEED]: 0.05,
    [MAT.FIRE]: 0.5, [MAT.STEAM]: 0.3, [MAT.SMOKE]: 0.3 };
  const KEYS_ORDER = ['sand', 'water', 'stone', 'wood', 'fire', 'oil', 'lava', 'seed', 'plant', 'steam'];

  const canvas = $('box'), wrap = $('wrap');
  const ctx = canvas.getContext('2d', { alpha: false });
  const debugEl = $('debug'), ring = $('brush-ring');
  const debug = /[?&]debug\b/.test(location.search);

  // ---- settings ----------------------------------------------------------------------------

  const store = {
    get(k) { try { return localStorage.getItem(KEY + k); } catch { return null; } },
    set(k, v) { try { localStorage.setItem(KEY + k, v); return true; } catch { return false; } },
  };
  const ui = { mat: MAT.SAND, brush: 3, speed: 1, edges: 'box' };
  try {
    const s = JSON.parse(store.get('settings')) || {};
    if (NAMES.indexOf(s.mat) >= 0) ui.mat = NAMES.indexOf(s.mat);
    if (s.brush >= 1 && s.brush <= 12) ui.brush = Math.round(s.brush);
    if ([0.5, 1, 2, 3].includes(s.speed)) ui.speed = s.speed;
    if (s.edges === 'wrap') ui.edges = 'wrap';
  } catch { /* nothing saved */ }
  const saveSettings = () => store.set('settings', JSON.stringify({ ...ui, mat: NAMES[ui.mat] }));

  const pointer = { down: false, id: -1, x: 0, y: 0, mat: MAT.SAND, rect: null };
  const sim = new Sand({ width: 10, height: 10, seed: (Math.random() * 2 ** 32) >>> 0, edges: ui.edges });
  if (debug) window.sandSim = sim; // for measuring from the console

  // ---- canvas size and colours ---------------------------------------------------------------

  let img = null, u32 = null, cell = 1, dpr = 1, started = false;
  function fit() {
    const cssW = wrap.clientWidth, cssH = wrap.clientHeight;
    if (cssW < 10 || cssH < 10) return;
    dpr = window.devicePixelRatio || 1;
    const cssCell = Math.max(MIN_CELL, Math.sqrt((cssW * cssH) / MAX_CELLS));
    const dev = Math.max(1, Math.ceil(cssCell * dpr - 0.05)); // device pixels per cell (whole number = crisp)
    const gw = Math.max(8, Math.floor((cssW * dpr) / dev)), gh = Math.max(8, Math.floor((cssH * dpr) / dev));
    cell = dev / dpr;
    canvas.style.width = (gw * cell) + 'px';
    canvas.style.height = (gh * cell) + 'px';
    if (gw !== sim.w || gh !== sim.h || !img) {
      canvas.width = gw; canvas.height = gh;
      sim.resize(gw, gh);
      img = ctx.createImageData(gw, gh);
      u32 = new Uint32Array(img.data.buffer);
    }
    if (!started) { started = true; firstScene(); }
    requestDraw();
  }

  let lut = null;
  function readColors() {
    const cs = getComputedStyle(document.documentElement);
    const v = (n) => cs.getPropertyValue(n).trim();
    lut = palette({ empty: v('--box'), smoke: v('--smoke'), steam: v('--steam') });
    requestDraw();
    renderSlots();
  }
  new MutationObserver(readColors).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', readColors);

  // ---- drawing and the loop -------------------------------------------------------------------

  let frameNo = 0;
  function draw() {
    if (!img || !lut) return;
    sim.render(u32, lut, frameNo);
    ctx.putImageData(img, 0, 0);
  }

  let playing = true, onScreen = true, rafId = 0, drawId = 0, last = 0, acc = 0, stepMs = 1;
  const stats = { frames: 0, gap: 0, maxGap: 0, sim: 0, draw: 0, steps: 0, since: performance.now() };
  const shouldRun = () => (playing || pointer.down) && onScreen && !document.hidden;

  function frame(t) {
    rafId = 0;
    const dt = last ? t - last : 1000 / 60;
    if (last) { stats.gap += dt; stats.maxGap = Math.max(stats.maxGap, dt); }
    last = t;
    frameNo++;
    const t0 = performance.now();
    if (pointer.down) pour();
    let n = 0;
    if (playing) {
      acc = Math.min(MAX_STEPS, acc + Math.min(dt, 100) * 0.06 * ui.speed);
      n = Math.floor(acc); acc -= n;
      // never spend more than the budget: when steps get slow, drop the backlog
      const cap = Math.max(1, Math.min(MAX_STEPS, Math.floor(SIM_BUDGET / stepMs)));
      if (n > cap) { n = cap; acc = 0; }
      const s0 = performance.now();
      sim.step(n);
      if (n) stepMs = stepMs * 0.8 + ((performance.now() - s0) / n) * 0.2;
    }
    const t1 = performance.now();
    draw();
    const t2 = performance.now();
    stats.sim += t1 - t0; stats.draw += t2 - t1; stats.steps += n; stats.frames++;
    if (debug && t2 - stats.since > 500) showStats(t2);
    if (shouldRun()) rafId = requestAnimationFrame(frame);
  }
  function showStats(now) {
    const fr = Math.max(1, stats.frames);
    const s = {
      grid: `${sim.w}×${sim.h}`, cellPx: +(cell * dpr).toFixed(2), frame: stats.gap / Math.max(1, fr - 1), maxFrame: stats.maxGap,
      sim: stats.sim / fr, draw: stats.draw / fr, msPerStep: stepMs, stepsPerFrame: stats.steps / fr, awakeChunks: sim.activeChunks(), chunks: sim.next.length,
    };
    debugEl.hidden = false;
    debugEl.textContent = `${s.grid} · frame ${s.frame.toFixed(1)} ms (max ${s.maxFrame.toFixed(0)}) · sim ${s.sim.toFixed(2)} + draw ${s.draw.toFixed(2)} ms · ${s.awakeChunks}/${s.chunks} chunks awake`;
    window.sandStats = s;
    Object.assign(stats, { frames: 0, gap: 0, maxGap: 0, sim: 0, draw: 0, steps: 0, since: now });
  }
  function kick() {
    if (rafId || !shouldRun()) return;
    if (drawId) { cancelAnimationFrame(drawId); drawId = 0; }
    last = 0;
    rafId = requestAnimationFrame(frame);
  }
  function stop() { if (rafId) cancelAnimationFrame(rafId); rafId = 0; }
  function requestDraw() {
    if (rafId || drawId) return;
    drawId = requestAnimationFrame(() => { drawId = 0; draw(); });
  }

  document.addEventListener('visibilitychange', () => {
    if (document.hidden) { stop(); keepBox(); } else kick();
  });
  addEventListener('pagehide', keepBox);
  if ('IntersectionObserver' in window) {
    new IntersectionObserver((entries) => {
      onScreen = entries[entries.length - 1].isIntersecting;
      if (onScreen) kick(); else stop();
    }).observe(wrap);
  }
  if ('ResizeObserver' in window) new ResizeObserver(fit).observe(wrap); else addEventListener('resize', fit);

  // ---- painting ------------------------------------------------------------------------------

  function gridPos(e, rect) {
    return [
      Math.floor(((e.clientX - rect.left) / rect.width) * sim.w),
      Math.floor(((e.clientY - rect.top) / rect.height) * sim.h),
    ];
  }
  const density = (m) => DENSITY[m] || 1;
  // brush radius in cells, scaled by the cell size so a brush is about as wide on every screen
  const radius = () => Math.max(0, Math.round(((ui.brush - 1) * MIN_CELL) / cell));
  function pour() {
    if (sim.paint(pointer.x, pointer.y, radius(), pointer.mat, density(pointer.mat))) requestDraw();
  }

  canvas.addEventListener('pointerdown', (e) => {
    if (pointer.down || (e.pointerType === 'mouse' && e.button !== 0 && e.button !== 2)) return;
    e.preventDefault();
    canvas.setPointerCapture?.(e.pointerId);
    pointer.down = true; pointer.id = e.pointerId;
    pointer.rect = canvas.getBoundingClientRect();
    pointer.mat = e.button === 2 ? MAT.EMPTY : ui.mat;
    [pointer.x, pointer.y] = gridPos(e, pointer.rect);
    pour();
    kick();
  });
  canvas.addEventListener('pointermove', (e) => {
    moveRing(e);
    if (!pointer.down || e.pointerId !== pointer.id) return;
    const evs = e.getCoalescedEvents ? e.getCoalescedEvents() : [];
    for (const ev of evs.length ? evs : [e]) {
      const [x, y] = gridPos(ev, pointer.rect);
      if (x === pointer.x && y === pointer.y) continue;
      if (sim.paintLine(pointer.x, pointer.y, x, y, radius(), pointer.mat, density(pointer.mat))) requestDraw();
      pointer.x = x; pointer.y = y;
    }
  });
  const end = (e) => {
    if (e.pointerId !== pointer.id) return;
    pointer.down = false; pointer.id = -1;
    if (!playing) stop();
  };
  canvas.addEventListener('pointerup', end);
  canvas.addEventListener('pointercancel', end);
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  canvas.addEventListener('pointerleave', () => { ring.hidden = true; });

  // brush outline under a mouse (touch has no hover)
  function moveRing(e) {
    if (e.pointerType !== 'mouse') { ring.hidden = true; return; }
    const w = wrap.getBoundingClientRect();
    const d = (radius() * 2 + 1) * cell;
    ring.hidden = false;
    ring.style.width = ring.style.height = d + 'px';
    ring.style.transform = `translate(${e.clientX - w.left - d / 2 - 1}px, ${e.clientY - w.top - d / 2 - 1}px)`;
  }

  // ---- palette and toolbar -------------------------------------------------------------------

  const matButtons = [...document.querySelectorAll('[data-mat]')];
  for (const b of matButtons) {
    const m = NAMES.indexOf(b.dataset.mat), c = swatch(m);
    if (c) b.querySelector('i').style.background = c;
    b.addEventListener('click', () => setMat(m));
  }
  for (const i of document.querySelectorAll('[data-sw]')) i.style.background = swatch(NAMES.indexOf(i.dataset.sw));
  function setMat(m) {
    ui.mat = m;
    for (const b of matButtons) b.setAttribute('aria-checked', String(NAMES.indexOf(b.dataset.mat) === m));
    saveSettings();
  }

  const playBtn = $('play'), stepBtn = $('step');
  function setPlaying(p) {
    playing = p;
    playBtn.textContent = p ? 'Pause' : 'Play';
    playBtn.setAttribute('aria-pressed', String(!p));
    playBtn.title = p ? 'Pause (space)' : 'Play (space)';
    $('paused-note').hidden = p;
    stepBtn.disabled = p;
    if (p) kick(); else if (!pointer.down) stop();
  }
  playBtn.addEventListener('click', () => setPlaying(!playing));
  stepBtn.addEventListener('click', stepOnce);
  function stepOnce() { if (playing) return; sim.step(1); frameNo++; requestDraw(); }
  $('clear').addEventListener('click', () => { sim.clear(); requestDraw(); });
  $('flip').addEventListener('click', () => { sim.flip(); requestDraw(); });

  const brush = $('brush'), brushOut = $('brush-out');
  function setBrush(v) {
    ui.brush = Math.max(1, Math.min(12, v));
    brush.value = ui.brush; brushOut.textContent = ui.brush;
    saveSettings();
  }
  brush.addEventListener('input', () => setBrush(+brush.value));

  function radio(attr, value) {
    for (const b of document.querySelectorAll(`[${attr}]`)) b.setAttribute('aria-checked', String(b.getAttribute(attr) === String(value)));
  }
  for (const b of document.querySelectorAll('[data-speed]')) b.addEventListener('click', () => {
    ui.speed = +b.dataset.speed; radio('data-speed', ui.speed); saveSettings();
  });
  for (const b of document.querySelectorAll('[data-edges]')) b.addEventListener('click', () => {
    ui.edges = b.dataset.edges; sim.setEdges(ui.edges); radio('data-edges', ui.edges); saveSettings();
  });

  addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const tag = e.target.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
    if (e.key === ' ' && tag !== 'BUTTON') { e.preventDefault(); setPlaying(!playing); }
    else if (e.key === 'ArrowRight' && !playing) { e.preventDefault(); stepOnce(); }
    else if (e.key === '[') setBrush(ui.brush - 1);
    else if (e.key === ']') setBrush(ui.brush + 1);
    else if (e.key === 'e' || e.key === 'E') setMat(MAT.EMPTY);
    else if (/^[0-9]$/.test(e.key)) setMat(NAMES.indexOf(KEYS_ORDER[(+e.key + 9) % 10]));
  });

  // ---- scenes, saves and the picture ----------------------------------------------------------

  for (const b of document.querySelectorAll('[data-scene]')) b.addEventListener('click', () => {
    SCENES[b.dataset.scene](sim); requestDraw();
  });

  // The box is kept when the page is hidden or closed, and comes back on the next visit.
  function keepBox() { if (started) store.set('last', sim.serialize()); }
  function firstScene() {
    const last = store.get('last');
    if (!(last && sim.load(last))) SCENES.volcano(sim);
  }

  const note = $('save-note');
  const slotKey = (n) => 'slot-' + n;
  function readSlot(n) {
    try { const s = JSON.parse(store.get(slotKey(n))); return s && typeof s.scene === 'string' ? s : null; } catch { return null; }
  }
  function renderSlots() {
    if (!lut) return;
    for (const li of document.querySelectorAll('#slots li')) {
      const n = li.dataset.slot, s = readSlot(n), thumb = li.querySelector('canvas');
      li.querySelector('[data-act="load"]').disabled = !s;
      li.querySelector('.when').textContent = s ? new Date(s.at).toLocaleString(undefined, { dateStyle: 'short', timeStyle: 'short' }) : 'Empty';
      const src = s && Sand.parse(s.scene);
      if (!src) { thumb.width = thumb.height = 1; thumb.getContext('2d').clearRect(0, 0, 1, 1); continue; }
      const t = new Sand({ width: src.w, height: src.h, seed: 1 });
      t.load(s.scene);
      thumb.width = src.w; thumb.height = src.h;
      const tc = thumb.getContext('2d'), ti = tc.createImageData(src.w, src.h);
      t.render(new Uint32Array(ti.data.buffer), lut, 0);
      tc.putImageData(ti, 0, 0);
    }
  }
  document.getElementById('slots').addEventListener('click', (e) => {
    const b = e.target.closest('button'), li = b && b.closest('li');
    if (!li) return;
    const n = li.dataset.slot;
    if (b.dataset.act === 'save') {
      const ok = store.set(slotKey(n), JSON.stringify({ scene: sim.serialize(), at: Date.now() }));
      note.textContent = ok ? `Saved in slot ${n}.` : 'Could not save: this browser\'s storage is full or blocked.';
      renderSlots();
    } else {
      const s = readSlot(n);
      if (s && sim.load(s.scene)) { note.textContent = `Loaded slot ${n}.`; requestDraw(); }
      else note.textContent = 'That save could not be read.';
    }
  });

  $('png').addEventListener('click', () => {
    const k = Math.max(2, Math.min(8, Math.round(cell * dpr), Math.floor(2400 / sim.w)));
    const c = document.createElement('canvas');
    c.width = sim.w * k; c.height = sim.h * k;
    const cx = c.getContext('2d');
    cx.imageSmoothingEnabled = false;
    draw();
    cx.drawImage(canvas, 0, 0, c.width, c.height);
    c.toBlob((blob) => {
      if (!blob) return;
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = 'falling-sand.png';
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    }, 'image/png');
  });

  // ---- start ---------------------------------------------------------------------------------

  setMat(ui.mat);
  setBrush(ui.brush);
  radio('data-speed', ui.speed);
  radio('data-edges', ui.edges);
  readColors();
  fit();
  setPlaying(true);
})();
