/* Boids (Craig Reynolds, 1987): the flocking simulation, with no drawing (window.Flock, also
 * loads in Node via module.exports).
 *
 * Each bird looks at the birds it can see (within `radius`, inside a cone of `angle` degrees
 * around its heading) and steers by three rules, each multiplied by that rule's strength:
 *   separation: push away from birds closer than `spacing`, harder the closer they are
 *               (each adds 1 - d/spacing; force = min(SEP_MAX, SEP_GAIN·sum) max forces)
 *   alignment:  Reynolds steering toward the average heading of the birds it sees
 *               (desired velocity minus current velocity, capped at the max force)
 *   cohesion:   pull toward the middle of the birds it sees, growing with distance
 *               (full max force once the middle is radius/COH_GAIN away)
 * Distance-scaled separation and cohesion keep flocks evenly spaced instead of collapsing into
 * knots. The max force (how fast a bird can turn) is TURN·speed. Walls, obstacles and the pointer
 * add more forces. Speed is kept between `speed`·MIN_SPEED and `speed`.
 *
 * Units: pixels, and one step = 1/60 s (so `speed` is pixels per step). step(s) advances s steps'
 * worth of time (the page passes s ≈ frame time × 60, so 120 Hz screens stay smooth).
 *
 * Neighbour search uses a uniform grid (cells at least as big as the search radius), rebuilt
 * every step with a counting sort, so each bird only checks its own and the 8 surrounding cells.
 * In "wrap" mode the world is a torus: distances and grid cells wrap around the edges.
 */
(() => {
  'use strict';

  const MIN_SPEED = 0.5;    // slowest speed, as a fraction of `speed`
  const TURN = 0.02;        // maximum steering force per step, as a fraction of `speed`
  const SEP_GAIN = 1.5;     // separation force per unit of crowding, in units of the max force
  const SEP_MAX = 2;        // separation force cap, in units of the max force
  const COH_GAIN = 2;       // cohesion reaches full force when the middle is radius/COH_GAIN away
  const WALL_MARGIN = 70;   // soft walls start pushing this far from the edge (px)
  const OBSTACLE_MARGIN = 34;
  const SCATTER_RADIUS = 140;
  const ATTRACT_RADIUS = 420;

  const DEFAULTS = Object.freeze({
    separation: 1.5,   // rule strengths (0 to 3)
    alignment: 1.2,
    cohesion: 1.0,
    radius: 50,        // how far a bird sees (px)
    spacing: 22,       // separation distance (px)
    angle: 270,        // field of view (degrees, 360 = all round)
    speed: 3,          // top speed (px per step)
    count: 300,
    edges: 'wrap',     // 'wrap' or 'walls'
    on: Object.freeze({ separation: true, alignment: true, cohesion: true }),
  });

  const PRESETS = Object.freeze({
    classic: { label: 'Classic', separation: 1.5, alignment: 1.2, cohesion: 1.0, radius: 50, spacing: 22, angle: 270, speed: 3 },
    tight: { label: 'Tight flock', separation: 1.7, alignment: 1.6, cohesion: 1.4, radius: 65, spacing: 17, angle: 300, speed: 3.2 },
    swarm: { label: 'Loose swarm', separation: 1.6, alignment: 0.15, cohesion: 0.7, radius: 70, spacing: 24, angle: 360, speed: 2.2 },
    chaos: { label: 'Chaos', separation: 2.6, alignment: 0.0, cohesion: 0.25, radius: 30, spacing: 26, angle: 360, speed: 4.6 },
    fish: { label: 'Fish school', separation: 1.3, alignment: 2.4, cohesion: 0.9, radius: 45, spacing: 16, angle: 200, speed: 2.4 },
  });

  // Reynolds steering: the force that turns velocity (vx, vy) toward direction (dx, dy) at full
  // speed, capped at `limit`. Result in F (reused, to avoid allocating in the hot loop).
  const F = { x: 0, y: 0 };
  function steer(vx, vy, dx, dy, maxSpeed, limit) {
    const d = Math.hypot(dx, dy);
    if (d === 0) { F.x = 0; F.y = 0; return; }
    let fx = (dx / d) * maxSpeed - vx, fy = (dy / d) * maxSpeed - vy;
    const f = Math.hypot(fx, fy);
    if (f > limit) { fx *= limit / f; fy *= limit / f; }
    F.x = fx; F.y = fy;
  }

  /** Small seedable random number generator (mulberry32). Returns () => number in [0, 1). */
  function createRng(seed) {
    let a = (seed >>> 0) || 0x9e3779b9;
    return () => {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  class Flock {
    constructor({ width = 800, height = 600, seed = 1, params = {} } = {}) {
      this.params = { ...DEFAULTS, ...params, on: { ...DEFAULTS.on, ...(params.on || {}) } };
      this.rng = createRng(seed);
      this.width = width;
      this.height = height;
      this.n = 0;
      this.cap = 0;
      this.px = this.py = this.vx = this.vy = this.ax = this.ay = new Float64Array(0);
      this.obstacles = [];   // { x, y, r }
      this.pointer = null;   // { x, y, mode: 'scatter' | 'attract' }
      this.focus = -1;       // bird whose view is recorded in focusInfo (-1 = none)
      this.focusInfo = null;
      this.steps = 0;
      this._ox = 0; this._oy = 0; this._gridStep = -1; this._gridN = -1;
      this.grid = { cols: 0, rows: 0, cw: 1, ch: 1, start: new Int32Array(1), items: new Int32Array(0), cell: new Int32Array(0) };
      this._xs = new Int32Array(64);   // candidate grid columns / rows for one search
      this._ys = new Int32Array(64);
      this.setCount(this.params.count);
    }

    set(params) {
      if (params.on) this.params.on = { ...this.params.on, ...params.on };
      for (const k of Object.keys(params)) if (k !== 'on' && k in DEFAULTS) this.params[k] = params[k];
      if (params.count != null) this.setCount(params.count);
    }

    _grow(cap) {
      const grow = (a) => { const b = new Float64Array(cap); b.set(a.subarray(0, this.n)); return b; };
      this.px = grow(this.px); this.py = grow(this.py); this.vx = grow(this.vx); this.vy = grow(this.vy);
      this.ax = new Float64Array(cap); this.ay = new Float64Array(cap);
      this.grid.items = new Int32Array(cap); this.grid.cell = new Int32Array(cap);
      this._nb = new Int32Array(cap); this._dx = new Float64Array(cap); this._dy = new Float64Array(cap); this._d2 = new Float64Array(cap);
      this.cap = cap;
    }

    _spawn(i) {
      const r = this.rng, s = this.params.speed * (MIN_SPEED + (1 - MIN_SPEED) * r());
      const a = r() * Math.PI * 2;
      this.px[i] = r() * this.width; this.py[i] = r() * this.height;
      this.vx[i] = Math.cos(a) * s; this.vy[i] = Math.sin(a) * s;
    }

    /** Add or remove birds (new ones start at random places and headings). */
    setCount(n) {
      n = Math.max(0, Math.floor(n));
      if (n > this.cap) this._grow(Math.max(n, Math.ceil(this.cap * 1.5)));
      for (let i = this.n; i < n; i++) this._spawn(i);
      this.n = n;
      this.params.count = n;
      if (this.focus >= n) { this.focus = n ? 0 : -1; this.focusInfo = null; }
    }

    /** Scatter every bird to a random place and heading. */
    randomize() {
      for (let i = 0; i < this.n; i++) this._spawn(i);
      this.focusInfo = null;
    }

    /** Change the world size; birds and obstacles keep their relative positions. */
    resize(width, height) {
      if (width === this.width && height === this.height) return;
      const sx = width / this.width, sy = height / this.height;
      for (let i = 0; i < this.n; i++) { this.px[i] *= sx; this.py[i] *= sy; }
      for (const o of this.obstacles) { o.x *= sx; o.y *= sy; }
      this.width = width; this.height = height;
    }

    /** The radius the grid is built for: the larger of what birds see and the separation distance. */
    searchRadius() { return Math.max(1, this.params.radius, this.params.spacing); }

    /** Sort birds into grid cells (counting sort). */
    buildGrid() {
      const g = this.grid, R = this.searchRadius(), n = this.n;
      const cols = Math.max(1, Math.min(4096, Math.floor(this.width / R)));
      const rows = Math.max(1, Math.min(4096, Math.floor(this.height / R)));
      const cells = cols * rows;
      if (g.start.length < cells + 1) g.start = new Int32Array(cells + 1);
      g.cols = cols; g.rows = rows; g.cw = this.width / cols; g.ch = this.height / rows;
      const start = g.start, cell = g.cell, items = g.items, px = this.px, py = this.py;
      start.fill(0, 0, cells + 1);
      for (let i = 0; i < n; i++) {
        let cx = Math.floor(px[i] / g.cw), cy = Math.floor(py[i] / g.ch);
        cx = cx < 0 ? 0 : cx >= cols ? cols - 1 : cx;
        cy = cy < 0 ? 0 : cy >= rows ? rows - 1 : cy;
        const c = cy * cols + cx;
        cell[i] = c;
        start[c + 1]++;
      }
      for (let c = 0; c < cells; c++) start[c + 1] += start[c];
      // place each bird; walk start[] forward as a cursor, then shift it back
      for (let i = 0; i < n; i++) items[start[cell[i]]++] = i;
      for (let c = cells; c > 0; c--) start[c] = start[c - 1];
      start[0] = 0;
    }

    /** Is the offset (dx, dy) inside bird i's view (distance < R and within the view angle)? */
    _sees(i, dx, dy, d2, R2, cosHalf) {
      if (d2 >= R2) return false;
      if (cosHalf <= -1 || d2 === 0) return true;
      const vx = this.vx[i], vy = this.vy[i], s = Math.hypot(vx, vy);
      if (s === 0) return true;
      return dx * vx + dy * vy >= cosHalf * Math.sqrt(d2) * s;
    }

    _cosHalf() { return this.params.angle >= 360 ? -2 : Math.cos((this.params.angle / 2) * Math.PI / 180); }

    /** Offset from bird i to point (x, y), wrapped in "wrap" mode. Sets this._ox/_oy. */
    _offset(fromX, fromY, x, y) {
      let dx = x - fromX, dy = y - fromY;
      if (this.params.edges === 'wrap') {
        const W = this.width, H = this.height;
        if (dx > W / 2) dx -= W; else if (dx < -W / 2) dx += W;
        if (dy > H / 2) dy -= H; else if (dy < -H / 2) dy += H;
      }
      this._ox = dx; this._oy = dy;
    }

    /** Fill the scratch buffers (_nb, _dx, _dy, _d2) with the birds that bird i sees within R,
     *  using the grid (call buildGrid first). Returns how many. */
    _gather(i, R, cosHalf) {
      const g = this.grid, cols = g.cols, rows = g.rows, wrap = this.params.edges === 'wrap';
      const px = this.px, py = this.py, x = px[i], y = py[i];
      const W = this.width, H = this.height, hw = W / 2, hh = H / 2, R2 = R * R;
      const xs = this._xs, ys = this._ys;
      let nx = 0, ny = 0;
      const ci = g.cell[i] % cols, ri = (g.cell[i] - ci) / cols;
      if (cols < 3) { for (let c = 0; c < cols; c++) xs[nx++] = c; } else {
        for (let o = -1; o <= 1; o++) { let c = ci + o; if (c < 0 || c >= cols) { if (!wrap) continue; c = (c + cols) % cols; } xs[nx++] = c; }
      }
      if (rows < 3) { for (let r = 0; r < rows; r++) ys[ny++] = r; } else {
        for (let o = -1; o <= 1; o++) { let r = ri + o; if (r < 0 || r >= rows) { if (!wrap) continue; r = (r + rows) % rows; } ys[ny++] = r; }
      }
      const vx = this.vx[i], vy = this.vy[i], sp = Math.hypot(vx, vy);
      const cone = cosHalf > -1 && sp > 0, kx = cone ? vx / sp : 0, ky = cone ? vy / sp : 0;
      const start = g.start, items = g.items, nb = this._nb, odx = this._dx, ody = this._dy, od2 = this._d2;
      let k = 0;
      for (let a = 0; a < ny; a++) {
        const rowBase = ys[a] * cols;
        for (let b = 0; b < nx; b++) {
          const c = rowBase + xs[b];
          for (let p = start[c], end = start[c + 1]; p < end; p++) {
            const j = items[p];
            if (j === i) continue;
            let dx = px[j] - x, dy = py[j] - y;
            if (wrap) {
              if (dx > hw) dx -= W; else if (dx < -hw) dx += W;
              if (dy > hh) dy -= H; else if (dy < -hh) dy += H;
            }
            const d2 = dx * dx + dy * dy;
            if (d2 >= R2) continue;
            if (cone && d2 > 0 && dx * kx + dy * ky < cosHalf * Math.sqrt(d2)) continue;
            nb[k] = j; odx[k] = dx; ody[k] = dy; od2[k] = d2; k++;
          }
        }
      }
      return k;
    }

    /** Indices of the birds bird i sees within distance r (default: the view radius), via the grid.
     *  Builds the grid if it isn't current. */
    neighbors(i, r = this.params.radius) {
      if (r > this.searchRadius()) return this.neighborsBrute(i, r);
      if (this._gridStep !== this.steps || this._gridN !== this.n) { this.buildGrid(); this._gridStep = this.steps; this._gridN = this.n; }
      const k = this._gather(i, r, this._cosHalf());
      return Array.from(this._nb.subarray(0, k)).sort((a, b) => a - b);
    }

    /** Same as neighbors(), checking every bird (for tests). */
    neighborsBrute(i, r = this.params.radius) {
      const out = [], cosHalf = this._cosHalf(), R2 = r * r;
      for (let j = 0; j < this.n; j++) {
        if (j === i) continue;
        this._offset(this.px[i], this.py[i], this.px[j], this.py[j]);
        const dx = this._ox, dy = this._oy;
        if (this._sees(i, dx, dy, dx * dx + dy * dy, R2, cosHalf)) out.push(j);
      }
      return out;
    }

    /** Advance the simulation by s steps' worth of time (default 1). */
    step(s = 1) {
      const P = this.params, n = this.n;
      const maxSpeed = Math.max(0.05, P.speed), minSpeed = maxSpeed * MIN_SPEED, maxForce = maxSpeed * TURN;
      const r2 = P.radius * P.radius, s2 = P.spacing * P.spacing;
      const R = this.searchRadius(), cosHalf = this._cosHalf();
      const useSep = P.on.separation && P.separation > 0, useAli = P.on.alignment && P.alignment > 0, useCoh = P.on.cohesion && P.cohesion > 0;
      const px = this.px, py = this.py, vx = this.vx, vy = this.vy, ax = this.ax, ay = this.ay;
      const W = this.width, H = this.height, walls = P.edges === 'walls';
      const wallMargin = Math.min(WALL_MARGIN, W * 0.2, H * 0.2);
      const obstacles = this.obstacles, pointer = this.pointer;
      const needNeighbours = useSep || useAli || useCoh || this.focus >= 0;
      if (needNeighbours) this.buildGrid();
      this._gridStep = this.steps + 1; this._gridN = n;

      const focus = this.focus;
      let info = null;
      for (let i = 0; i < n; i++) {
        let sumX = 0, sumY = 0;
        const k = needNeighbours ? this._gather(i, R, cosHalf) : 0;
        const dxs = this._dx, dys = this._dy, d2s = this._d2, nb = this._nb;
        let sepX = 0, sepY = 0, nSep = 0, aliX = 0, aliY = 0, cohX = 0, cohY = 0, nSee = 0;
        for (let q = 0; q < k; q++) {
          const d2 = d2s[q];
          if (d2 < r2) { const j = nb[q]; aliX += vx[j]; aliY += vy[j]; cohX += dxs[q]; cohY += dys[q]; nSee++; }
          if (d2 < s2) {
            if (d2 > 0) { const d = Math.sqrt(d2), w = (1 - d / P.spacing) / d; sepX -= dxs[q] * w; sepY -= dys[q] * w; } else { sepX += this.rng() - 0.5; sepY += this.rng() - 0.5; }
            nSep++;
          }
        }
        let sx = 0, sy = 0, lx = 0, ly = 0, cx = 0, cy = 0;
        if (useSep && nSep) {
          // push away, harder the closer they are (each neighbour adds up to 1 when touching)
          const m = Math.hypot(sepX, sepY);
          if (m > 0) { const f = Math.min(SEP_MAX, m * SEP_GAIN) * maxForce * P.separation / m; sx = sepX * f; sy = sepY * f; }
        }
        if (useAli && nSee) { steer(vx[i], vy[i], aliX, aliY, maxSpeed, maxForce); lx = F.x * P.alignment; ly = F.y * P.alignment; }
        if (useCoh && nSee) {
          // pull toward the middle, harder the further away it is (full force from half the view distance)
          const ox = cohX / nSee, oy = cohY / nSee, d = Math.hypot(ox, oy);
          if (d > 0) { const f = Math.min(1, (COH_GAIN * d) / P.radius) * maxForce * P.cohesion / d; cx = ox * f; cy = oy * f; }
        }
        sumX = sx + lx + cx; sumY = sy + ly + cy;

        let ex = 0, ey = 0; // everything else: walls, obstacles, pointer
        if (walls) {
          const x = px[i], y = py[i], push = maxForce * 3;
          if (x < wallMargin) ex += push * (1 - x / wallMargin);
          else if (x > W - wallMargin) ex -= push * (1 - (W - x) / wallMargin);
          if (y < wallMargin) ey += push * (1 - y / wallMargin);
          else if (y > H - wallMargin) ey -= push * (1 - (H - y) / wallMargin);
        }
        for (let o = 0; o < obstacles.length; o++) {
          const ob = obstacles[o];
          this._offset(ob.x, ob.y, px[i], py[i]);
          const d = Math.hypot(this._ox, this._oy), reach = ob.r + OBSTACLE_MARGIN;
          if (d < reach && d > 0) {
            const f = maxForce * 5 * Math.min(1, (reach - d) / OBSTACLE_MARGIN);
            ex += (this._ox / d) * f; ey += (this._oy / d) * f;
          }
        }
        if (pointer) {
          this._offset(px[i], py[i], pointer.x, pointer.y);
          const d = Math.hypot(this._ox, this._oy);
          if (pointer.mode === 'attract') {
            if (d < ATTRACT_RADIUS) { steer(vx[i], vy[i], this._ox, this._oy, maxSpeed, maxForce * 2.5); ex += F.x; ey += F.y; }
          } else if (d < SCATTER_RADIUS && d > 0) {
            const f = maxForce * 10 * (1 - d / SCATTER_RADIUS);
            ex -= (this._ox / d) * f; ey -= (this._oy / d) * f;
          }
        }
        ax[i] = sumX + ex; ay[i] = sumY + ey;

        if (i === focus) {
          const seen = [], close = [];
          for (let q = 0; q < k; q++) { if (d2s[q] < r2) seen.push(nb[q]); if (d2s[q] < s2) close.push(nb[q]); }
          info = { index: i, neighbors: seen, close, maxForce,
            separation: [sx, sy], alignment: [lx, ly], cohesion: [cx, cy], other: [ex, ey] };
        }
      }

      // Move every bird (after all forces are known, so the order of birds doesn't matter).
      for (let i = 0; i < n; i++) {
        let nvx = vx[i] + ax[i] * s, nvy = vy[i] + ay[i] * s;
        const sp = Math.hypot(nvx, nvy);
        if (sp > maxSpeed) { nvx *= maxSpeed / sp; nvy *= maxSpeed / sp; } else if (sp < minSpeed) {
          if (sp < 1e-9) { const a = this.rng() * Math.PI * 2; nvx = Math.cos(a) * minSpeed; nvy = Math.sin(a) * minSpeed; } else { nvx *= minSpeed / sp; nvy *= minSpeed / sp; }
        }
        vx[i] = nvx; vy[i] = nvy;
        let x = px[i] + nvx * s, y = py[i] + nvy * s;
        if (walls) {
          if (x < 0) { x = 0; vx[i] = Math.abs(nvx); } else if (x > W) { x = W; vx[i] = -Math.abs(nvx); }
          if (y < 0) { y = 0; vy[i] = Math.abs(nvy); } else if (y > H) { y = H; vy[i] = -Math.abs(nvy); }
        } else {
          if (x < 0) x += W; else if (x >= W) x -= W;
          if (y < 0) y += H; else if (y >= H) y -= H;
          if (x < 0 || x >= W) x = ((x % W) + W) % W;
          if (y < 0 || y >= H) y = ((y % H) + H) % H;
        }
        // never inside an obstacle
        for (let o = 0; o < obstacles.length; o++) {
          const ob = obstacles[o];
          this._offset(ob.x, ob.y, x, y);
          const d = Math.hypot(this._ox, this._oy);
          if (d < ob.r) {
            const ux = d > 0 ? this._ox / d : 1, uy = d > 0 ? this._oy / d : 0;
            x = ob.x + ux * ob.r; y = ob.y + uy * ob.r;
            if (!walls) { x = ((x % W) + W) % W; y = ((y % H) + H) % H; }
          }
        }
        px[i] = x; py[i] = y;
      }
      this.focusInfo = info;
      this.steps++;
    }

    /** How lined up the birds are: length of the average unit heading (0 = random, 1 = all the same way). */
    order() {
      let sx = 0, sy = 0, m = 0;
      for (let i = 0; i < this.n; i++) {
        const s = Math.hypot(this.vx[i], this.vy[i]);
        if (s > 0) { sx += this.vx[i] / s; sy += this.vy[i] / s; m++; }
      }
      return m ? Math.hypot(sx, sy) / m : 0;
    }

    /** Index of the bird nearest to (x, y) within maxDist, or -1. */
    nearest(x, y, maxDist = Infinity) {
      let best = -1, bd = maxDist * maxDist;
      for (let i = 0; i < this.n; i++) {
        this._offset(x, y, this.px[i], this.py[i]);
        const d2 = this._ox * this._ox + this._oy * this._oy;
        if (d2 < bd) { bd = d2; best = i; }
      }
      return best;
    }
  }

  const api = { Flock, createRng, DEFAULTS, PRESETS, MIN_SPEED, TURN, SCATTER_RADIUS, ATTRACT_RADIUS };
  if (typeof window !== 'undefined') window.Flock = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})();
