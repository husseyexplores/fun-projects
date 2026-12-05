/* 3D player (CSS 3D), 2D top-view diagrams, modal player, auto-init. Needs cube-core.js. */
(() => {
  'use strict';
  const CC = window.CubeCore;
  const COLORS = { Y: 'var(--c-y)', W: 'var(--c-w)', G: 'var(--c-g)', B: 'var(--c-b)', R: 'var(--c-r)', O: 'var(--c-o)', X: 'var(--c-x)', K: 'var(--c-k)' };
  const U4 = ['', 'U', 'U2', "U'"];

  /* ---------- masks: which stickers are shown in color (the rest are gray) ---------- */
  const isCenter = (h) => Math.abs(h[0]) + Math.abs(h[1]) + Math.abs(h[2]) === 1;
  const isEdge = (h) => Math.abs(h[0]) + Math.abs(h[1]) + Math.abs(h[2]) === 2;
  const MASKS = {
    full: () => true,
    cross: (h) => isCenter(h) || (h[1] === -1 && isEdge(h)),
    crossTop: (h) => isCenter(h) || (h[1] === 1 && isEdge(h)),
    firstLayer: (h) => isCenter(h) || h[1] === -1,
    f2l: (h) => isCenter(h) || h[1] <= 0,
    oll: (h, face) => isCenter(h) || h[1] <= 0 || face === 'U',
    ollEdges: (h, face) => isCenter(h) || h[1] <= 0 || (isEdge(h) && face === 'U'),
    llEdges: (h) => isCenter(h) || h[1] <= 0 || isEdge(h),
    cpll: (h, face) => isCenter(h) || h[1] <= 0 || !isEdge(h) || face === 'U',
    pll: () => true,
    // piece types (how-it-works page)
    centers: (h) => isCenter(h),
    edges: (h) => isEdge(h),
    corners: (h) => !isCenter(h) && !isEdge(h),
    // Roux: first block (left 1x2x3), both blocks, + top corners, last six edges
    fb: (h) => isCenter(h) || (h[0] === -1 && h[1] <= 0),
    blocks: (h) => isCenter(h) || (h[0] !== 0 && h[1] <= 0),
    cmll: (h) => isCenter(h) || (h[0] !== 0 && h[1] <= 0) || (h[1] === 1 && !isEdge(h)),
    // edge orientation: of the six last edges, only the yellow/white stickers count
    eo: (h, face) => isCenter(h) || (h[0] !== 0 && h[1] <= 0) || (h[1] === 1 && !isEdge(h)) || face === 'U' || face === 'D',
    ulur: (h, face) => isCenter(h) || h[0] !== 0 || face === 'U' || face === 'D',
  };
  // Piece names like UFR or DB -> home position
  const pieceHome = (name) => [name.includes('R') ? 1 : name.includes('L') ? -1 : 0, name.includes('U') ? 1 : name.includes('D') ? -1 : 0, name.includes('F') ? 1 : name.includes('B') ? -1 : 0];
  function maskFn(name) {
    if (!name) return MASKS.full;
    const m = /^pair:(FR|FL|BR|BL)$/.exec(name);
    if (m) {
      // one F2L pair: cross + that slot's corner and edge
      const sx = m[1].includes('R') ? 1 : -1, sz = m[1][0] === 'F' ? 1 : -1;
      return (h) => isCenter(h) || (h[1] === -1 && isEdge(h)) || (h[0] === sx && h[2] === sz && h[1] <= 0);
    }
    // pieces:UFR,UBL,DF -> only those pieces (and the centers) in color
    const p = /^pieces:([A-Z,]+)$/.exec(name);
    if (p) {
      const keys = new Set(p[1].split(',').map((n) => pieceHome(n).join(',')));
      return (h) => isCenter(h) || keys.has(h.join(','));
    }
    return MASKS[name] || MASKS.full;
  }

  /* ---------- small helpers ---------- */
  function el(tag, cls, html) {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (html != null) e.innerHTML = html;
    return e;
  }
  const fmt = (n) => Math.round(n * 1e6) / 1e6;
  function rotFloat(axis, ang) {
    const c = Math.cos(ang), s = Math.sin(ang);
    if (axis === 0) return [[1, 0, 0], [0, c, -s], [0, s, c]];
    if (axis === 1) return [[c, 0, s], [0, 1, 0], [-s, 0, c]];
    return [[c, -s, 0], [s, c, 0], [0, 0, 1]];
  }
  // Cube coordinates (y up) -> CSS matrix3d (y down)
  function cssMatrix(L, t) {
    const f = [1, -1, 1];
    const a = (i, j) => fmt(f[i] * f[j] * L[i][j]);
    return `matrix3d(${[a(0, 0), a(1, 0), a(2, 0), 0, a(0, 1), a(1, 1), a(2, 1), 0, a(0, 2), a(1, 2), a(2, 2), 0, fmt(t[0]), fmt(-t[1]), fmt(t[2]), 1].join(',')})`;
  }
  const FACE_CSS = { U: 'rotateX(90deg)', D: 'rotateX(-90deg)', R: 'rotateY(90deg)', L: 'rotateY(-90deg)', F: '', B: 'rotateY(180deg)' };
  const VIEWS = { default: [-28, -38], top: [-58, -30], bottom: [28, -38], front: [-14, -24], back: [-28, 142], left: [-28, 38] };
  const cross3 = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const SINGLE_LAYER = ['R', 'L', 'U', 'D', 'F', 'B', 'M', 'E', 'S'];
  const ICON_RESET = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 12a8 8 0 1 0 2.6-5.9M4 4v5h5" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  const lockIcon = (open) => `<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="11" width="14" height="10" rx="2" fill="currentColor"/><path d="${open ? 'M8 11V7a4 4 0 0 1 7.6-1.7' : 'M8 11V7a4 4 0 0 1 8 0v4'}" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/></svg>`;

  /* ---------- the 3D cube ---------- */
  // Performance: every face is its own 3D layer, so a page with 20+ cubes means
  // thousands of layers. Two things keep scrolling smooth:
  //  1. cubes away from the screen are hidden (display: none drops their layers);
  //  2. inner plastic faces (.cp-inner) are only shown while a layer is turning.
  const nearScreen = 'IntersectionObserver' in window ? new IntersectionObserver((entries) => {
    for (const e of entries) e.target.firstChild.style.display = e.isIntersecting ? '' : 'none';
  }, { rootMargin: '200px 0px' }) : null;
  const onScreen = 'IntersectionObserver' in window ? new IntersectionObserver((entries) => {
    for (const e of entries) if (e.isIntersecting) { onScreen.unobserve(e.target); e.target._demo(); }
  }, { threshold: 0.6 }) : null;

  class Cube3D {
    constructor(container, opts) {
      this.opts = opts;
      this.size = opts.size || 220;
      this.S = this.size / 4.5;
      [this.rx, this.ry] = VIEWS[opts.view] || VIEWS.default;
      const stage = this.stage = el('div', 'cp-stage');
      stage.style.width = stage.style.height = this.size + 'px';
      stage.style.perspective = (this.size * 3.4) + 'px';
      this.cubeEl = el('div', 'cp-cube');
      stage.appendChild(this.cubeEl);
      container.appendChild(stage);
      this.mask = maskFn(opts.mask);
      this.scheme = CC.SCHEMES[opts.scheme || 'cfop'];
      this.build();
      // small buttons in the corners: turn-layers toggle (top left), reset view (top right)
      if (!opts.mini && this.size >= 140) this.addCorners();
      this.applyView();
      this.enableDrag();
      nearScreen?.observe(stage);
    }
    // Faces sit directly in the cube (no wrapper per cubie, which would be one more 3D layer each).
    // render() gives every face its cubie's transform followed by the face's own offset.
    build() {
      const S = this.S;
      this.nodes = [];
      this.stickerEls = [];
      for (const c of new CC.Cube(this.opts.scheme || 'cfop').cubies) {
        this.stickerEls[c.id] = {};
        this.nodes[c.id] = ['U', 'D', 'R', 'L', 'F', 'B'].map((f) => {
          const st = c.stickers.find((s) => s.face === f);
          const face = el('div', st ? 'cp-face' : 'cp-face cp-inner');
          face.style.width = face.style.height = S + 'px';
          face.style.left = face.style.top = (-S / 2) + 'px';
          if (st) {
            face.dataset.piece = c.id; face.dataset.face = f;
            const sticker = el('i');
            sticker.dataset.piece = c.id; sticker.dataset.face = f;
            sticker.style.background = COLORS[this.opts.colorFn ? this.opts.colorFn(c.id, f) : this.mask(c.home, f) ? this.scheme[f] : 'X'];
            face.appendChild(sticker);
            this.stickerEls[c.id][f] = sticker;
          }
          this.cubeEl.appendChild(face);
          return { el: face, offset: ` ${FACE_CSS[f]} translateZ(${S / 2}px)` };
        });
      }
    }
    // Show the inner faces while turning; hide them again once the cube has been still for a moment.
    turning(on) {
      const c = this.cubeEl;
      clearTimeout(this._still);
      if (on) c.classList.add('turning');
      else this._still = setTimeout(() => c.classList.remove('turning'), 400);
    }
    applyView() {
      this.cubeEl.style.transform = `rotateX(${this.rx}deg) rotateY(${this.ry}deg)`;
      const [rx, ry] = VIEWS[this.opts.view] || VIEWS.default;
      this.stage.classList.toggle('cp-rotated', Math.abs(this.rx - rx) > 1 || Math.abs(this.ry - ry) > 1);
    }
    resetView() {
      [this.rx, this.ry] = VIEWS[this.opts.view] || VIEWS.default;
      this.applyView();
    }
    addCorners() {
      const add = (cls, html, fn) => {
        const b = el('button', 'cp-corner ' + cls, html);
        b.type = 'button';
        // keep the press away from the cube's drag handling
        b.addEventListener('pointerdown', (e) => e.stopPropagation());
        b.addEventListener('dblclick', (e) => e.stopPropagation());
        b.addEventListener('click', (e) => { e.stopPropagation(); fn(); });
        this.stage.appendChild(b);
        return b;
      };
      const reset = add('cp-reset', ICON_RESET, () => this.resetView());
      reset.title = 'Reset the view'; reset.setAttribute('aria-label', 'Reset the view');
      this.modeBtn = add('cp-mode', '', () => this.setTurnMode(!this.turnMode));
      this.setTurnMode(false);
    }
    // Turn mode: dragging a sticker turns its layer; dragging outside the cube still rotates the view.
    setTurnMode(on) {
      this.turnMode = on;
      this.stage.classList.toggle('cp-turn-mode', on);
      const b = this.modeBtn;
      if (!b) return;
      b.innerHTML = lockIcon(!on);
      b.setAttribute('aria-pressed', String(on));
      b.title = on ? 'Turn mode on: drag a sticker to turn its layer (drag outside the cube to look around). Click to go back to rotating.' : 'Turn mode: lock the view and turn layers by dragging';
      b.setAttribute('aria-label', 'Turn mode: turn layers by dragging');
    }
    // Which move a drag starting on a sticker means: the sticker moves along the cube axis whose
    // on-screen direction best matches the drag, so its layer turns about (face normal × that axis).
    moveFromDrag(pieceId, face, dx, dy) {
      const c = this.lastCube?.cubies[pieceId];
      if (!c) return null;
      const n = CC.mulMV(c.rot, CC.FACE_NORMALS[face]);
      const M = new DOMMatrix(this.cubeEl.style.transform);
      const len = Math.hypot(dx, dy);
      let best = null;
      for (let k = 0; k < 3; k++) {
        if (n[k] !== 0) continue;
        for (const s of [1, -1]) {
          const t = [0, 0, 0]; t[k] = s;
          const p = M.transformPoint(new DOMPoint(t[0], -t[1], t[2], 0)); // cube y is up, CSS y is down
          const pl = Math.hypot(p.x, p.y);
          if (pl < 0.2) continue; // this direction points almost straight at the viewer
          const score = (p.x * dx + p.y * dy) / (pl * len);
          if (!best || score > best.score) best = { score, t };
        }
      }
      if (!best || best.score < 0.5) return null;
      const r = cross3(n, best.t);
      const k = r.findIndex((v) => v !== 0);
      const base = SINGLE_LAYER.find((b) => CC.BASE[b].axis === k && CC.BASE[b].layers[0] === c.pos[k]);
      return CC.parse(base + (r[k] * CC.BASE[base].q === 1 ? '' : "'"))[0];
    }
    // Recolor every sticker: fn(pieceId, homeFace) -> color key (Y W G B R O X K).
    recolor(fn) {
      for (const [id, faces] of this.stickerEls.entries()) {
        if (!faces) continue;
        for (const f in faces) faces[f].style.background = COLORS[fn(id, f)] || COLORS.X;
      }
    }
    enableDrag() {
      const stage = this.stage;
      let sx, sy, rx0, ry0, active = false, target = null, moved = false, turnFrom = null;
      stage.addEventListener('pointerdown', (e) => {
        active = true; sx = e.clientX; sy = e.clientY; rx0 = this.rx; ry0 = this.ry;
        target = e.target; moved = false;
        // in turn mode, a drag that starts on a sticker turns a layer (once per drag)
        const f = this.turnMode && this.onMove ? e.target.closest?.('[data-piece]') : null;
        turnFrom = f ? { piece: +f.dataset.piece, face: f.dataset.face } : null;
        stage.setPointerCapture(e.pointerId); stage.classList.add('dragging');
      });
      stage.addEventListener('pointermove', (e) => {
        if (!active) return;
        if (Math.abs(e.clientX - sx) + Math.abs(e.clientY - sy) > 6) moved = true;
        if (!moved) return;
        if (turnFrom) {
          const dx = e.clientX - sx, dy = e.clientY - sy;
          if (turnFrom.done || Math.hypot(dx, dy) < 14) return;
          turnFrom.done = true;
          const m = this.moveFromDrag(turnFrom.piece, turnFrom.face, dx, dy);
          if (m) this.onMove(m);
          return;
        }
        this.ry = ry0 + (e.clientX - sx) * 0.6;
        this.rx = Math.max(-89, Math.min(89, rx0 - (e.clientY - sy) * 0.6));
        this.applyView();
      });
      const end = () => { active = false; stage.classList.remove('dragging'); };
      // a tap (press and release without dragging) on a sticker: opts.onTap(pieceId, homeFace)
      stage.addEventListener('pointerup', (e) => {
        const wasTap = active && !moved;
        end();
        if (wasTap && this.opts.onTap && target?.dataset?.piece != null) this.opts.onTap(+target.dataset.piece, target.dataset.face, e);
      });
      stage.addEventListener('pointercancel', end);
      stage.addEventListener('dblclick', () => { if (!this.turnMode) this.resetView(); });
    }
    // Draw a cube state; during a turn, anim = { def, angle } rotates the turning layer.
    render(cube, anim) {
      const S = this.S;
      this.lastCube = cube;
      for (const c of cube.cubies) {
        let L = c.rot, t = [c.pos[0] * S, c.pos[1] * S, c.pos[2] * S];
        if (anim && anim.def.layers.includes(c.pos[anim.def.axis])) {
          const Rm = rotFloat(anim.def.axis, anim.angle);
          L = CC.mulMM(Rm, L); t = CC.mulMV(Rm, t);
        }
        const m = cssMatrix(L, t);
        for (const f of this.nodes[c.id]) f.el.style.transform = m + f.offset;
      }
    }
  }

  /* ---------- player: cube + controls + move list ---------- */
  // Animation timing at 1× (the speed menu offers 0.5×, 1×, 2×, 4×). 1× is deliberately slow
  // enough to follow each turn while learning.
  const QUARTER_TURN_MS = 600, HALF_TURN_MS = 840, PAUSE_BETWEEN_MOVES_MS = 120;
  const nextFrame = () => new Promise((r) => requestAnimationFrame(r));
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));

  class Player {
    // opts: alg | steps [[label, alg]], auf, setup ('auto' | moves), scheme, mask, view, size,
    //       mini (small auto-playing demo), bare (cube only), solvedStart, keepCenters, speed,
    //       onTurn(move) (called when the user turns a layer by dragging, in turn mode)
    constructor(container, opts) {
      this.opts = opts;
      this.speed = parseFloat(opts.speed || 1);
      container.classList.add('cp');
      if (opts.mini) container.classList.add('cp-mini');
      container.innerHTML = '';
      let steps = opts.steps || [[null, opts.alg || '']];
      if (opts.auf) steps = steps.concat([['AUF', opts.auf]]);
      this.setSteps(steps);
      // starting state
      const scheme = opts.scheme || 'cfop';
      // keepCenters: start from exactly "solved, then the moves backwards", without turning the whole
      // cube to put yellow on top. For slice-move steps (Roux) where the centers are meant to be off.
      if (opts.keepCenters) this.start = new CC.Cube(scheme).apply(opts.setup && opts.setup !== 'auto' ? opts.setup : CC.invertMoves(this.moves));
      else if (opts.setup && opts.setup !== 'auto') this.start = new CC.Cube(scheme).apply(opts.setup).normalize();
      else if (opts.setup === 'auto' || (opts.setup == null && this.moves.length && !opts.solvedStart)) this.start = CC.caseFor(this.moves, scheme);
      else this.start = new CC.Cube(scheme);
      this.state = this.start.clone();
      this.idx = 0; this.playing = false; this.busy = false;
      this.forward = { steps: this.steps, start: this.start };

      this.view = new Cube3D(container, opts);
      this.view.onMove = (m) => this.handTurn(m);
      this.view.render(this.state);
      if (opts.bare) return;
      if (opts.mini) {
        container.appendChild(el('div', 'cp-mini-hint', '▶'));
        container.addEventListener('click', () => this.replayMini());
        container.tabIndex = 0;
        container.addEventListener('keydown', (e) => {
          if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); this.replayMini(); }
        });
        // play the demo once the cube is actually on screen (not while it's only built ahead of time)
        const demo = () => setTimeout(() => this.replayMini(), 300);
        if (onScreen) { container._demo = demo; onScreen.observe(container); } else demo();
        return;
      }
      this.buildControls(container);
      this.updateUI();
    }
    setSteps(steps) {
      this.steps = steps;
      this.moves = []; this.stepOf = [];
      steps.forEach((s, si) => {
        for (const m of CC.parse(s[1])) { this.moves.push(m); this.stepOf.push(si); }
      });
    }
    // Reverse: play the moves backwards (each one inverted), starting where the algorithm ends, so you
    // can watch how to undo it. Pressing again goes back to the algorithm as written.
    toggleReverse() {
      if (this.busy || this._pending) return;
      this.pause();
      this.reversed = !this.reversed;
      if (this.reversed) {
        const end = this.forward.start.clone();
        for (const m of CC.parse(this.forward.steps.map((x) => x[1]).join(' '))) end.applyMove(m);
        this.setSteps(this.forward.steps.slice().reverse()
          .map(([label, alg]) => [label ? 'Undo ' + label : null, CC.invertMoves(CC.parse(alg)).map((m) => m.text).join(' ')]));
        this.start = end;
      } else {
        this.setSteps(this.forward.steps);
        this.start = this.forward.start;
      }
      this.buildChips();
      this.jump(0);
    }
    buildControls(container) {
      const bar = el('div', 'cp-bar');
      const button = (label, title, fn, cls) => {
        const x = el('button', 'cp-btn' + (cls ? ' ' + cls : ''), label);
        x.type = 'button'; x.title = title; x.setAttribute('aria-label', title);
        x.addEventListener('click', fn);
        bar.appendChild(x);
        return x;
      };
      button('⏮', 'Back to start', () => { this.pause(); this.jump(0); });
      button('◀', 'Previous move', () => { this.pause(); this.stepBack(); });
      this.playBtn = button('▶', 'Play / pause', () => (this.playing ? this.pause() : this.play()), 'cp-play');
      button('▶|', 'Next move', () => { this.pause(); this.stepForward(); });
      button('⏭', 'Jump to end', () => { this.pause(); this.jump(this.moves.length); });
      const sp = el('select', 'cp-speed');
      sp.title = 'Speed'; sp.setAttribute('aria-label', 'Speed');
      for (const [value, label] of [['0.5', '0.5×'], ['1', '1×'], ['2', '2×'], ['4', '4×']]) {
        const op = el('option', null, label);
        op.value = value;
        if (parseFloat(value) === this.speed) op.selected = true;
        sp.appendChild(op);
      }
      sp.addEventListener('change', () => { this.speed = parseFloat(sp.value); });
      bar.appendChild(sp);
      container.appendChild(bar);

      this.listEl = el('div', 'cp-moves');
      this.buildChips();
      container.appendChild(this.listEl);
      container.tabIndex = 0;
      container.addEventListener('keydown', (e) => {
        if (e.target.tagName === 'SELECT' || e.target.tagName === 'INPUT' || e.target.closest('.cp-corner')) return;
        if (e.key === ' ') { e.preventDefault(); this.playing ? this.pause() : this.play(); }
        else if (e.key === 'ArrowRight') { e.preventDefault(); this.pause(); this.stepForward(); }
        else if (e.key === 'ArrowLeft') { e.preventDefault(); this.pause(); this.stepBack(); }
      });
    }
    // move chips, grouped by step label, then the small reverse switch
    buildChips() {
      const list = this.listEl;
      list.innerHTML = '';
      this.chips = [];
      let lastStep = -1, group = null;
      this.moves.forEach((m, i) => {
        const si = this.stepOf[i];
        if (si !== lastStep) {
          group = el('span', 'cp-group');
          const label = this.steps[si][0];
          if (label) group.appendChild(el('span', 'cp-label', label));
          list.appendChild(group);
          lastStep = si;
        }
        const chip = el('button', 'cp-chip', m.text.replace(/'/g, '′'));
        chip.type = 'button';
        // clicking a move puts the cube just before it, so the next ▶ / → plays that move first
        chip.addEventListener('click', () => { this.pause(); this.jump(i); });
        group.appendChild(chip);
        this.chips.push(chip);
      });
      if (!this.moves.length) { list.appendChild(el('span', 'cp-label', 'No moves')); return; }
      const rev = el('button', 'cp-rev', this.reversed ? '⇄ Forward' : '⇄ Reverse');
      rev.type = 'button';
      rev.title = this.reversed ? 'Back to the moves as written' : 'Reverse: start where the moves end and undo them';
      rev.setAttribute('aria-pressed', String(!!this.reversed));
      rev.addEventListener('click', () => this.toggleReverse());
      list.appendChild(rev);
    }
    updateUI() {
      if (!this.chips) return;
      const idx = this.idx;
      this.chips.forEach((c, i) => { c.classList.toggle('done', i < idx); c.classList.toggle('next', i === idx && !this.offScript); });
      this.playBtn.textContent = this.playing ? '❚❚' : (idx >= this.moves.length ? '↻' : '▶');
    }
    duration(m) { return (Math.abs(m.amount) === 2 ? HALF_TURN_MS : QUARTER_TURN_MS) / this.speed; }
    // Animate one move, then apply it to the state.
    async animate(m, ms) {
      const view = this.view;
      // off screen: nobody can see the animation, so just apply the move
      if (view.cubeEl.style.display === 'none') {
        this.state.applyMove(m); view.render(this.state);
        return;
      }
      const def = CC.BASE[m.base], target = def.q * m.amount * Math.PI / 2, dur = ms || this.duration(m);
      view.turning(true);
      const t0 = await nextFrame();
      for (let ts = t0; ; ts = await nextFrame()) {
        const p = Math.min(1, (ts - t0) / dur);
        if (p >= 1) break;
        const e = p < 0.5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) / 2; // ease in-out
        view.render(this.state, { def, angle: target * e });
      }
      this.state.applyMove(m); view.render(this.state); view.turning(false);
    }
    async stepForward() {
      if (this.busy) return false;
      if (this.offScript) this.jump(this.idx); // turned by hand: put the cube back on the algorithm first
      if (this.idx >= this.moves.length) return false;
      this.busy = true;
      await this.animate(this.moves[this.idx]);
      this.idx++; this.busy = false; this.updateUI();
      return true;
    }
    async stepBack() {
      if (this.busy) return false;
      if (this.offScript) this.jump(this.idx);
      if (this.idx <= 0) return false;
      this.busy = true;
      await this.animate(CC.invertMoves([this.moves[this.idx - 1]])[0]);
      this.idx--; this.busy = false; this.updateUI();
      return true;
    }
    jump(i) {
      if (this.busy) return;
      this.state = this.start.clone();
      for (let k = 0; k < i; k++) this.state.applyMove(this.moves[k]);
      this.idx = i; this.offScript = false;
      this.view.render(this.state);
      this.updateUI();
    }
    async play() {
      if (this.playing) return;
      if (this.idx >= this.moves.length) this.jump(0);
      this.playing = true; this.updateUI();
      while (this.playing && this.idx < this.moves.length) {
        await this.stepForward();
        await wait(PAUSE_BETWEEN_MOVES_MS / this.speed);
      }
      if (this.playing) { this.playing = false; this.updateUI(); }
    }
    pause() { this.playing = false; this.updateUI(); }
    async replayMini() {
      if (this.busy) return;
      this.state = this.start.clone(); this.idx = 0; this.view.render(this.state);
      while (this.idx < this.moves.length) {
        if (!(await this.stepForward())) return;
        await wait(80);
      }
    }
    // Free play (used by the sandbox): animate moves in order, queued after any running ones.
    queueMoves(moves, ms) {
      this._pending = (this._pending || 0) + 1;
      this._q = (this._q || Promise.resolve()).then(async () => {
        for (const m of moves) {
          while (this.busy) await wait(30); // a step of the algorithm is still turning
          this.busy = true;
          try { await this.animate(m, ms); } finally { this.busy = false; }
        }
      }).finally(() => { this._pending--; });
      return this._q;
    }
    // A layer turned by dragging (turn mode). In a player with an algorithm, the cube is now off the
    // algorithm until a control puts it back.
    handTurn(m) {
      // ignored while the cube is still turning: the dragged sticker may be about to move
      if (this.busy || this._pending || this.playing) { if (this.playing) this.pause(); return; }
      if (this.moves.length) { this.offScript = true; this.updateUI(); }
      this.queueMoves([m], Math.abs(m.amount) === 2 ? 300 : 200);
      this.opts.onTurn?.(m);
    }
    setState(cube) { this.state = cube; this.view.render(cube); }
  }
  // A small ⇄ button (added to holder) that switches textEl between the algorithm and its reverse
  // (the moves backwards, each one inverted: what undoes it). fwd / rev are HTML.
  const invertText = (alg) => CC.invertMoves(CC.parse(alg)).map((m) => m.text).join(' ');
  function reverseToggle(holder, textEl, fwd, rev) {
    const b = el('button', 'rev-btn', '⇄');
    b.type = 'button';
    const set = (on) => {
      textEl.innerHTML = on ? rev : fwd;
      b.setAttribute('aria-pressed', String(on));
      b.title = on ? 'Show the moves as written' : 'Show it reversed (the moves that undo it)';
      b.setAttribute('aria-label', b.title);
    };
    set(false);
    b.addEventListener('click', (e) => { e.stopPropagation(); set(b.getAttribute('aria-pressed') !== 'true'); });
    holder.appendChild(b);
    return b;
  }
  // Load a new algorithm into an existing (non-mini) player container.
  const replacePlayer = (container, opts) => new Player(container, opts);

  /* ---------- 2D top-view diagram ---------- */
  // type: 'oll' | 'ollEdges' | 'cpll' | 'pll'; returns an SVG string for a normalized cube state
  function diagram(cube, opts = {}) {
    const type = opts.type || 'pll', size = opts.size || 120;
    const mask = maskFn(type === 'pll' ? 'full' : type);
    const cell = 30, gap = 3, strip = 10, off = strip + gap * 2;
    const W = cell * 3 + off * 2;
    const parts = [`<svg class="dia" viewBox="0 0 ${W} ${W}" width="${size}" height="${size}" role="img" aria-label="${opts.label || 'last layer diagram'}">`];
    const col = (pos, face) => {
      const s = cube.sticker(pos, face);
      if (!s) return COLORS.X;
      return mask(s.cubie.home, s.homeFace) ? COLORS[cube.scheme[s.homeFace]] : COLORS.X;
    };
    const rect = (x, y, w, h, fill) => parts.push(`<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="3" fill="${fill}" stroke="var(--dia-stroke)" stroke-width="1.2"/>`);
    for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) {
      rect(off + c * cell + gap / 2, off + r * cell + gap / 2, cell - gap, cell - gap, col([c - 1, 1, r - 1], 'U'));
    }
    for (let i = 0; i < 3; i++) {
      const a = off + i * cell + gap / 2, len = cell - gap;
      rect(a, gap, len, strip, col([i - 1, 1, -1], 'B'));             // back strip (top)
      rect(a, W - gap - strip, len, strip, col([i - 1, 1, 1], 'F'));  // front strip (bottom)
      rect(gap, a, strip, len, col([-1, 1, i - 1], 'L'));             // left strip
      rect(W - gap - strip, a, strip, len, col([1, 1, i - 1], 'R'));  // right strip
    }
    if (opts.arrows) parts.push(arrows(cube, off, cell, type === 'cpll'));
    parts.push('</svg>');
    return parts.join('');
  }
  // PLL arrows: one per top-layer piece that isn't home (a double-headed arrow for swaps).
  function arrows(cube, off, cell, cornersOnly) {
    const moves = cube.cubies
      .filter((c) => c.pos[1] === 1 && !isCenter(c.home) && !(cornersOnly && isEdge(c.home)))
      .filter((c) => c.pos[0] !== c.home[0] || c.pos[2] !== c.home[2])
      .map((c) => ({ from: c.pos, to: c.home }));
    const key = (p) => p[0] + ',' + p[2];
    const ctr = (p) => [off + (p[0] + 1) * cell + cell / 2, off + (p[2] + 1) * cell + cell / 2];
    const done = new Set(), out = [];
    for (const m of moves) {
      const k1 = key(m.from) + '>' + key(m.to);
      if (done.has(k1)) continue;
      const back = moves.some((n) => key(n.from) === key(m.to) && key(n.to) === key(m.from));
      if (back) done.add(key(m.to) + '>' + key(m.from));
      done.add(k1);
      const a = ctr(m.from), b = ctr(m.to);
      const dx = b[0] - a[0], dy = b[1] - a[1], d = Math.sqrt(dx * dx + dy * dy), ux = dx / d, uy = dy / d;
      const pad = 7; // keep arrow ends off the sticker centers
      const x1 = a[0] + ux * pad, y1 = a[1] + uy * pad, x2 = b[0] - ux * pad, y2 = b[1] - uy * pad;
      out.push(`<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" class="dia-arrow" marker-end="url(#ah)"${back ? ' marker-start="url(#ah)"' : ''}/>`);
    }
    if (!out.length) return '';
    return '<defs><marker id="ah" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="4.2" markerHeight="4.2" orient="auto-start-reverse"><path d="M0,0 L10,5 L0,10 z" class="dia-head"/></marker></defs>' + out.join('');
  }

  // For PLL: which post-alg AUF makes the picture tidiest (fewest pieces moving)
  function bestAuf(alg) {
    let best = null;
    for (const auf of U4) {
      const cube = CC.caseFor(alg + ' ' + auf);
      const n = cube.cubies.filter((q) => q.pos[1] === 1 && !isCenter(q.home) && (q.pos[0] !== q.home[0] || q.pos[2] !== q.home[2])).length;
      if (!best || n < best.n) best = { auf, n, cube };
    }
    return best;
  }

  /* ---------- modal player ---------- */
  let modal = null;
  function openModal(o) {
    if (!modal) {
      modal = el('div', 'cp-modal');
      modal.innerHTML = '<div class="cp-modal-box" role="dialog" aria-modal="true"><button class="cp-modal-close" type="button" aria-label="Close">✕</button><h3></h3><p class="cp-modal-alg"></p><div class="cp-modal-player"></div><p class="cp-modal-note"></p></div>';
      document.body.appendChild(modal);
      modal.addEventListener('click', (e) => { if (e.target === modal) closeModal(); });
      modal.querySelector('.cp-modal-close').addEventListener('click', closeModal);
      document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && modal.classList.contains('open')) closeModal(); });
    }
    modal.querySelector('h3').textContent = o.title || '';
    modal.querySelector('.cp-modal-alg').textContent = o.alg || '';
    modal.querySelector('.cp-modal-note').textContent = o.note || 'Press ▶ to play, or click a move to start from it. Drag the cube to look around. The lock (top left) lets you turn layers by dragging instead. Space = play, ←/→ = step.';
    const holder = modal.querySelector('.cp-modal-player');
    // opens on the starting position; nothing plays until the user asks
    // o.solved: start from a solved cube (patterns) instead of the case the algorithm solves
    new Player(holder, { alg: o.alg, auf: o.auf, mask: o.mask, size: Math.min(300, window.innerWidth - 80), setup: o.solved ? null : 'auto', solvedStart: !!o.solved, view: o.view });
    modal.classList.add('open');
    document.documentElement.classList.add('no-scroll');
    holder.focus();
  }
  function closeModal() {
    if (!modal) return;
    modal.classList.remove('open');
    document.documentElement.classList.remove('no-scroll');
    modal.querySelector('.cp-modal-player').innerHTML = '';
  }

  /* ---------- progress (learning / learned), stored per browser ---------- */
  const PKEY = 'cfop-guide-progress';
  function getProgress() {
    try { return JSON.parse(localStorage.getItem(PKEY) || '{}'); } catch { return {}; }
  }
  function setProgress(id, v) {
    try {
      const p = getProgress();
      if (v) p[id] = v; else delete p[id];
      localStorage.setItem(PKEY, JSON.stringify(p));
    } catch { /* storage blocked: ignore */ }
  }

  // forget the marks of some cases (the "clear marks on this page" button)
  function clearProgress(keys) {
    try {
      const p = getProgress();
      for (const k of keys) delete p[k];
      if (Object.keys(p).length) localStorage.setItem(PKEY, JSON.stringify(p)); else localStorage.removeItem(PKEY);
    } catch { /* storage blocked: ignore */ }
    document.dispatchEvent(new CustomEvent('progress-changed'));
  }

  /* ---------- everything the guide saves in this browser ---------- */
  // localStorage keys and offline caches all start with this; "site-theme" is shared with the
  // other projects on the site, so it's not ours to delete.
  const PREFIX = 'cfop-guide-';
  // Paint's saved patterns: kept apart, never deleted by clearAllSaved (they have their own delete buttons)
  const PATTERNS_KEY = 'cfop-guide-patterns';
  function savedKeys() {
    const out = [];
    try { for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k?.startsWith(PREFIX) && k !== PATTERNS_KEY) out.push(k); } } catch { /* storage blocked */ }
    return out;
  }
  async function offlineCaches() {
    try { return typeof caches === 'undefined' ? [] : (await caches.keys()).filter((n) => n.startsWith(PREFIX)); } catch { return []; }
  }
  // Deletes saved progress, the painted cube and the offline copy (and its service worker).
  // The offline copy comes back on the next visit while online, like on a first visit.
  async function clearAllSaved() {
    for (const k of savedKeys()) try { localStorage.removeItem(k); } catch { /* storage blocked */ }
    try { for (const n of await offlineCaches()) await caches.delete(n); } catch { /* not available */ }
    try {
      const base = new URL('./', location.href).href;
      const reg = await navigator.serviceWorker?.getRegistration();
      if (reg && reg.scope === base) await reg.unregister();
    } catch { /* not available (file://) */ }
    document.dispatchEvent(new CustomEvent('progress-changed'));
  }

  /* ---------- auto-init from data attributes ---------- */
  // <div data-cube data-alg="…" data-steps='[["label","alg"]]' data-mask data-scheme data-view
  //      data-setup data-size data-auf data-mini data-bare data-solved data-keep data-speed>
  function initPlayers(root = document) {
    const nodes = root.querySelectorAll('[data-cube]:not([data-ready])');
    const make = (n) => {
      n.setAttribute('data-ready', '1');
      const d = n.dataset;
      new Player(n, {
        alg: d.alg, steps: d.steps ? JSON.parse(d.steps) : null, mask: d.mask, scheme: d.scheme, view: d.view,
        setup: d.setup, size: d.size ? parseInt(d.size, 10) : (d.mini != null ? 120 : 220), auf: d.auf,
        mini: d.mini != null, bare: d.bare != null, solvedStart: d.solved != null, keepCenters: d.keep != null, speed: d.speed,
      });
    };
    if (!('IntersectionObserver' in window)) { nodes.forEach(make); return; }
    // build each cube shortly before it scrolls into view
    const io = new IntersectionObserver((entries) => {
      for (const e of entries) if (e.isIntersecting) { io.unobserve(e.target); make(e.target); }
    }, { rootMargin: '300px' });
    nodes.forEach((n) => io.observe(n));
  }
  // <div data-diagram="oll|ollEdges|cpll|pll" data-alg="…" data-size data-label data-play>
  function initDiagrams(root = document) {
    root.querySelectorAll('[data-diagram]:not([data-ready])').forEach((n) => {
      n.setAttribute('data-ready', '1');
      const d = n.dataset, type = d.diagram || 'pll';
      let cube, auf = '';
      if (type === 'pll') ({ cube, auf } = bestAuf(d.alg));
      else cube = CC.caseFor(d.alg);
      n.innerHTML = diagram(cube, { type, size: d.size ? parseInt(d.size, 10) : 110, arrows: type === 'pll' || type === 'cpll', label: d.label });
      if (d.play != null) {
        n.classList.add('dia-play');
        n.tabIndex = 0; n.setAttribute('role', 'button'); n.title = 'Watch it in 3D';
        const open = () => openModal({ title: d.label, alg: d.alg, auf, mask: type === 'pll' ? 'pll' : type });
        n.addEventListener('click', open);
        n.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); open(); } });
      }
    });
  }
  function init(root) { initDiagrams(root); initPlayers(root); }
  document.addEventListener('DOMContentLoaded', () => {
    init();
    // on narrow screens the nav scrolls sideways: show the current page's link
    const nav = document.querySelector('.top nav'), on = nav?.querySelector('a.on');
    if (on && nav.scrollWidth > nav.clientWidth) nav.scrollLeft = on.offsetLeft - nav.offsetLeft - (nav.clientWidth - on.offsetWidth) / 2;
  });

  window.CubeUI = { Player, Cube3D, diagram, bestAuf, openModal, closeModal, init, getProgress, setProgress, clearProgress, savedKeys, offlineCaches, clearAllSaved, PATTERNS_KEY, replacePlayer, reverseToggle, invertText };
})();
