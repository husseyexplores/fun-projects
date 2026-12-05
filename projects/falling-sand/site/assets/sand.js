/* Falling sand: the simulation. No drawing to the screen here (only filling a pixel buffer).
 * Loads in the browser (window.Sand) and in Node (module.exports).
 *
 * The world is a grid of cells. Each cell holds a material id (`type`), one byte of extra data
 * (`data`: how long fire, smoke and steam have left; how tall a sprout may still grow; how fast a
 * grain or drop is falling) and a colour variation (`shade`, picked at random when the grain is
 * made, so piles look grainy).
 *
 * One step:
 *   - rows are visited from the bottom up, so a falling grain moves into a row that was already done;
 *   - left-to-right on even steps, right-to-left on odd ones, so nothing drifts to one side;
 *   - a grain that moved this step is stamped in `clock` and skipped if it is met again;
 *   - the grid is split into 16×16 chunks. Only chunks where something changed last step (or that
 *     touch such a change) are visited. A finished sand pile costs nothing.
 *
 * Rules (each cell looks only at its 8 neighbours, plus up to 4 cells sideways for runny liquids):
 *   sand, seed  fall (faster the longer they fall); if blocked, slide down diagonally; sink through
 *               liquids and gases.
 *   water, oil  fall, slide, then flow sideways. Oil is lighter, so it floats on water.
 *   lava        like a thick liquid. Turns water next to it into steam and itself into stone; lights
 *               things that burn.
 *   fire        burns for a short time. Spreads to wood, oil, plants and seeds next to it (they become
 *               burning fire that stays put and throws up flames). Water puts it out (and turns to steam).
 *   smoke       rises and fades. Steam rises and turns back into water when it cools (or hits a ceiling).
 *   plant       grows into water next to it. A seed that lands becomes a sprout that grows up a few cells.
 *   stone, wood don't move.
 */
(() => {
  'use strict';

  const EMPTY = 0, SAND = 1, WATER = 2, STONE = 3, WOOD = 4, FIRE = 5, SMOKE = 6, STEAM = 7,
    OIL = 8, PLANT = 9, SEED = 10, LAVA = 11;
  const COUNT = 12;
  const NAMES = ['empty', 'sand', 'water', 'stone', 'wood', 'fire', 'smoke', 'steam', 'oil', 'plant', 'seed', 'lava'];
  const MAT = Object.freeze({ EMPTY, SAND, WATER, STONE, WOOD, FIRE, SMOKE, STEAM, OIL, PLANT, SEED, LAVA });

  // Heavier things sink through lighter fluids. FLUID = can be pushed aside.
  const DENS = new Uint8Array(COUNT);
  const FLUID = new Uint8Array(COUNT);
  DENS[EMPTY] = 0; DENS[SMOKE] = 1; DENS[STEAM] = 1; DENS[OIL] = 5; DENS[WATER] = 6; DENS[LAVA] = 8;
  DENS[SAND] = 10; DENS[SEED] = 9; DENS[STONE] = DENS[WOOD] = DENS[PLANT] = DENS[FIRE] = 255;
  for (const m of [EMPTY, SMOKE, STEAM, OIL, WATER, LAVA]) FLUID[m] = 1;

  // Chance per step that fire next to it catches (out of 2^32), and how long it then burns.
  const BURN = new Float64Array(COUNT);
  BURN[WOOD] = 0.035 * 2 ** 32; BURN[OIL] = 0.6 * 2 ** 32; BURN[PLANT] = 0.25 * 2 ** 32; BURN[SEED] = 0.3 * 2 ** 32;
  const BURN_LIFE = { [WOOD]: [50, 110], [OIL]: [14, 30], [PLANT]: [10, 24], [SEED]: [6, 12] };

  const EMBER = 128;              // fire data bit: burning fuel (stays put); otherwise a free flame
  const FLAME_LIFE = [6, 18];     // steps
  const SMOKE_LIFE = [50, 120];
  const STEAM_LIFE = [140, 240];
  const MAX_FALL = 12;            // falling speed cap: 1 + 12/4 = 4 cells per step
  const CH = 4, CS = 1 << CH, CM = CS - 1; // chunks of 16×16 cells

  const DX = [-1, 0, 1, -1, 1, -1, 0, 1];
  const DY = [-1, -1, -1, 0, 0, 1, 1, 1];
  const P = (p) => p * 2 ** 32; // probability → threshold for rnd()

  class Sand {
    constructor({ width = 100, height = 100, seed = 1, edges = 'box' } = {}) {
      this.rng = (seed >>> 0) || 0x9e3779b9;
      this.edges = edges === 'wrap' ? 'wrap' : 'box';
      this.tick = 0;
      this.steps = 0;
      this.w = 0; this.h = 0;
      this.resize(width, height);
    }

    // Random 32-bit unsigned int (xorshift32).
    rand() {
      let s = this.rng;
      s ^= s << 13; s ^= s >>> 17; s ^= s << 5;
      this.rng = s;
      return s >>> 0;
    }
    randInt(a, b) { return a + (this.rand() % (b - a + 1)); }

    // New size. Existing cells are scaled (nearest cell) so a scene keeps its look.
    resize(w, h) {
      w = Math.max(1, w | 0); h = Math.max(1, h | 0);
      if (w === this.w && h === this.h) return;
      const old = this.w ? { w: this.w, h: this.h, type: this.type, data: this.data, shade: this.shade } : null;
      this.w = w; this.h = h;
      const n = w * h;
      this.type = new Uint8Array(n);
      this.data = new Uint8Array(n);
      this.shade = new Uint8Array(n);
      this.clock = new Uint8Array(n);
      this.cw = Math.ceil(w / CS); this.ch = Math.ceil(h / CS);
      this.awake = new Uint8Array(this.cw * this.ch);
      this.next = new Uint8Array(this.cw * this.ch);
      if (old) this._resample(old);
      this.wakeAll();
    }

    _resample(src) {
      const { w, h } = this;
      for (let y = 0; y < h; y++) {
        const sy = Math.min(src.h - 1, Math.floor((y + 0.5) * src.h / h));
        for (let x = 0; x < w; x++) {
          const sx = Math.min(src.w - 1, Math.floor((x + 0.5) * src.w / w));
          const i = y * w + x, j = sy * src.w + sx;
          this.type[i] = src.type[j];
          this.data[i] = src.data[j];
          this.shade[i] = src.shade ? src.shade[j] : this.rand() & 255;
        }
      }
    }

    setEdges(e) { this.edges = e === 'wrap' ? 'wrap' : 'box'; this.wakeAll(); }
    wakeAll() { this.next.fill(1); }
    clear() { this.type.fill(0); this.data.fill(0); this.wakeAll(); }

    // Number of chunks that will be visited next step (for the debug readout).
    activeChunks() { let n = 0; for (let k = 0; k < this.next.length; k++) n += this.next[k]; return n; }

    // Cells of each material (Int32Array by id).
    counts() {
      const c = new Int32Array(COUNT), t = this.type;
      for (let i = 0; i < t.length; i++) c[t[i]]++;
      return c;
    }

    // Turn the world upside down (for the hourglass).
    flip() {
      const { w, h } = this;
      for (const a of [this.type, this.data, this.shade]) {
        for (let y = 0; y < h >> 1; y++) {
          const r1 = y * w, r2 = (h - 1 - y) * w;
          for (let x = 0; x < w; x++) { const t = a[r1 + x]; a[r1 + x] = a[r2 + x]; a[r2 + x] = t; }
        }
      }
      this.wakeAll();
    }

    // Wake the chunks covering cells x0..x1, y0..y1 (plus a one-cell border).
    wakeRect(x0, y0, x1, y1) {
      const xs = this._chunkSpan(x0 - 1, x1 + 1, this.w), ys = this._chunkSpan(y0 - 1, y1 + 1, this.h);
      for (const cy of ys) for (const cx of xs) this.next[cy * this.cw + cx] = 1;
    }
    _chunkSpan(a, b, n) {
      const out = new Set(), wrap = this.edges === 'wrap';
      if (b - a >= n) { a = 0; b = n - 1; }
      for (let v = a; ; v = Math.min(b, v + CS)) {
        let u = v;
        if (u < 0 || u >= n) { if (!wrap) u = Math.max(0, Math.min(n - 1, u)); else u = ((u % n) + n) % n; }
        out.add(u >> CH);
        if (v === b) break;
      }
      // the end of a span can fall in a chunk the stepping skipped over
      let u = b; if (u < 0 || u >= n) u = wrap ? ((u % n) + n) % n : Math.max(0, Math.min(n - 1, u));
      out.add(u >> CH);
      return out;
    }

    // Put one cell (no checks). Fire, smoke and steam get a fresh life.
    set(i, m) {
      this.type[i] = m;
      this.shade[i] = this.rand() & 255;
      this.data[i] = this._freshData(m);
      this.clock[i] = 0;
    }
    _freshData(m) {
      switch (m) {
        case FIRE: return this.randInt(FLAME_LIFE[0] + 10, FLAME_LIFE[1] + 20);
        case SMOKE: return this.randInt(SMOKE_LIFE[0], SMOKE_LIFE[1]);
        case STEAM: return this.randInt(STEAM_LIFE[0], STEAM_LIFE[1]);
        default: return 0;
      }
    }
    ignite(i) {
      const t = this.type[i], life = BURN_LIFE[t];
      if (!life) return;
      this.type[i] = FIRE;
      this.data[i] = EMBER | this.randInt(life[0], life[1]);
    }

    // Paint a round brush at (cx, cy) with radius r (cells). `density` 0..1 = share of cells filled.
    // Solids (stone, wood, plant) replace anything but stone; other materials fill only empty cells
    // and gas. Fire also lights anything that burns under the brush. EMPTY erases.
    paint(cx, cy, r, m, density = 1) {
      const { w, h, type } = this;
      const wrap = this.edges === 'wrap';
      const solid = m === STONE || m === WOOD || m === PLANT;
      const thr = P(Math.max(0, Math.min(1, density)));
      const rr = r * r + r * 0.8;
      let changed = false;
      for (let dy = -r; dy <= r; dy++) {
        for (let dx = -r; dx <= r; dx++) {
          if (dx * dx + dy * dy > rr) continue;
          let x = cx + dx, y = cy + dy;
          if (x < 0 || x >= w || y < 0 || y >= h) {
            if (!wrap) continue;
            x = ((x % w) + w) % w; y = ((y % h) + h) % h;
          }
          const i = y * w + x, t = type[i];
          if (m === EMPTY) { if (t !== EMPTY) { type[i] = EMPTY; this.data[i] = 0; changed = true; } continue; }
          if (m === FIRE && BURN_LIFE[t]) { if (this.rand() < thr) { this.ignite(i); changed = true; } continue; }
          if (solid ? (t === m || t === STONE) : !(t === EMPTY || t === SMOKE || t === STEAM)) continue;
          if (density < 1 && this.rand() >= thr) continue;
          this.set(i, m);
          if (m === PLANT) this.data[i] = 0;
          changed = true;
        }
      }
      if (changed) this.wakeRect(cx - r, cy - r, cx + r, cy + r);
      return changed;
    }

    // Paint along a line (for a dragged finger or mouse), brush every half radius.
    paintLine(x0, y0, x1, y1, r, m, density = 1) {
      const d = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0));
      const n = Math.max(1, Math.ceil(d / Math.max(1, r * 0.5)));
      let changed = false;
      for (let k = 1; k <= n; k++) {
        const x = Math.round(x0 + (x1 - x0) * k / n), y = Math.round(y0 + (y1 - y0) * k / n);
        if (this.paint(x, y, r, m, density)) changed = true;
      }
      return changed;
    }

    // Fill a rectangle (inclusive, clipped). Used by the scenes.
    rect(x0, y0, x1, y1, m, density = 1) {
      x0 = Math.max(0, Math.round(x0)); y0 = Math.max(0, Math.round(y0));
      x1 = Math.min(this.w - 1, Math.round(x1)); y1 = Math.min(this.h - 1, Math.round(y1));
      const thr = P(density);
      for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
        if (density < 1 && this.rand() >= thr) continue;
        this.set(y * this.w + x, m);
      }
      this.wakeRect(x0, y0, x1, y1);
    }

    // ---- the step ---------------------------------------------------------------------------

    step(n = 1) { for (let k = 0; k < n; k++) this._step(); }

    _step() {
      const W = this.w, H = this.h, CW = this.cw;
      const type = this.type, data = this.data, shade = this.shade, clock = this.clock;
      const wrap = this.edges === 'wrap';
      // this step visits the chunks marked last step; changes now mark chunks for the next one
      const awake = this.next, next = this.awake;
      next.fill(0);
      this.awake = awake; this.next = next;
      const tick = this.tick = (this.tick % 255) + 1;
      const ltr = (this.steps++ & 1) === 0;
      let s = this.rng;

      const rnd = () => { s ^= s << 13; s ^= s >>> 17; s ^= s << 5; return s >>> 0; };

      // index of (x, y), or -1 outside the box
      const at = (x, y) => {
        if (x < 0 || x >= W) { if (!wrap) return -1; x = ((x % W) + W) % W; }
        if (y < 0 || y >= H) { if (!wrap) return -1; y = ((y % H) + H) % H; }
        return y * W + x;
      };

      const wakeEdge = (x, y) => {
        for (let dy = -1; dy <= 1; dy++) {
          let ny = y + dy;
          if (ny < 0 || ny >= H) { if (!wrap) continue; ny = (ny + H) % H; }
          for (let dx = -1; dx <= 1; dx++) {
            let nx = x + dx;
            if (nx < 0 || nx >= W) { if (!wrap) continue; nx = (nx + W) % W; }
            next[(ny >> CH) * CW + (nx >> CH)] = 1;
          }
        }
      };
      // something changed at (x, y): visit its chunk (and the neighbouring one at a border) next step
      const wake = (x, y) => {
        next[(y >> CH) * CW + (x >> CH)] = 1;
        const lx = x & CM, ly = y & CM;
        if (lx === 0 || lx === CM || ly === 0 || ly === CM || x === W - 1 || y === H - 1) wakeEdge(x, y);
      };
      const wakeI = (j) => { const x = j % W; wake(x, (j - x) / W); };

      // swap cells i (at x, y) and j
      const move = (i, x, y, j) => {
        const t = type[i]; type[i] = type[j]; type[j] = t;
        const d = data[i]; data[i] = data[j]; data[j] = d;
        const c = shade[i]; shade[i] = shade[j]; shade[j] = c;
        clock[i] = tick; clock[j] = tick;
        wake(x, y); wakeI(j);
      };
      const make = (j, m, d) => { type[j] = m; data[j] = d; shade[j] = rnd() & 255; clock[j] = tick; wakeI(j); };
      const life = (r) => r[0] + rnd() % (r[1] - r[0] + 1);

      // can a grain of density d go into cell j? 0 = no, 1 = yes, 2 = only sometimes (liquid in the way)
      const into = (j, d) => {
        if (j < 0) return 0;
        const bt = type[j];
        if (bt === EMPTY) return 1;
        if (!FLUID[bt] || DENS[bt] >= d) return 0;
        return DENS[bt] <= 1 ? 1 : 2;
      };
      // try going down, then down-left/right (only if the side is open too, so nothing leaks
      // through diagonal walls). Returns true if it moved or is waiting to.
      // Falling grains and liquids keep their speed in `data`: it grows by 1 each step they fall
      // freely, and they move 1 + speed/4 cells (up to 1 + MAX_FALL/4) through empty cells.
      const fall = (i, x, y, d) => {
        const b = at(x, y + 1);
        let k = into(b, d);
        if (k) {
          if (type[b] === EMPTY) {
            const v = data[i] < MAX_FALL ? data[i] + 1 : MAX_FALL;
            let dst = b;
            for (let m = 2, n = 1 + (v >> 2); m <= n; m++) {
              const j = at(x, y + m);
              if (j < 0 || type[j] !== EMPTY) break;
              dst = j;
            }
            data[i] = v;
            move(i, x, y, dst);
          } else {
            data[i] = 0;
            if (k === 1 || (rnd() & 1)) move(i, x, y, b); else wake(x, y);
          }
          return true;
        }
        const dir = (rnd() & 1) ? 1 : -1;
        for (let n = 0; n < 2; n++) {
          const dx = n ? -dir : dir;
          if (!into(at(x + dx, y), d)) continue;
          const j = at(x + dx, y + 1);
          k = into(j, d);
          if (!k) continue;
          data[i] >>= 1;
          if (k === 1 || (rnd() & 1)) move(i, x, y, j); else wake(x, y);
          return true;
        }
        data[i] = 0;
        return false;
      };
      // flow sideways up to `disp` cells through empty cells or gas; stop above a hole
      const flow = (i, x, y, disp) => {
        const dir = (rnd() & 1) ? 1 : -1;
        for (let n = 0; n < 2; n++) {
          const dx = n ? -dir : dir;
          let last = -1;
          for (let k = 1; k <= disp; k++) {
            const j = at(x + dx * k, y);
            if (j < 0) break;
            const tt = type[j];
            if (tt !== EMPTY && !(FLUID[tt] && DENS[tt] <= 1)) break;
            last = j;
            const b = at(x + dx * k, y + 1);
            if (b >= 0 && type[b] === EMPTY) break;
          }
          if (last >= 0) { move(i, x, y, last); return true; }
        }
        return false;
      };
      const rise = (i, x, y) => {
        const r = rnd();
        const dir = (r & 1) ? 1 : -1;
        let j = at(x, y - 1);
        if (j >= 0 && type[j] === EMPTY && (r & 6)) { move(i, x, y, j); return true; }
        j = at(x + dir, y - 1);
        if (j >= 0 && type[j] === EMPTY) { move(i, x, y, j); return true; }
        j = at(x + dir, y);
        if (j >= 0 && type[j] === EMPTY && (r & 8)) { move(i, x, y, j); return true; }
        return false;
      };
      const ignite = (j, nt) => {
        const r = BURN_LIFE[nt];
        make(j, FIRE, EMBER | life(r));
      };

      const update = (i, x, y, t) => {
        switch (t) {
          case SAND:
            fall(i, x, y, DENS[SAND]);
            return;
          case SEED:
            if (!fall(i, x, y, DENS[SEED])) { type[i] = PLANT; data[i] = 3 + rnd() % 10; clock[i] = tick; wake(x, y); }
            return;
          case WATER:
            if (!fall(i, x, y, DENS[WATER])) flow(i, x, y, 4);
            return;
          case OIL:
            if (!fall(i, x, y, DENS[OIL])) flow(i, x, y, 3);
            return;
          case LAVA: {
            wake(x, y); // glows and reacts, so always visited
            const r = rnd();
            const j = at(x + DX[r & 7], y + DY[r & 7]);
            if (j >= 0) {
              const nt = type[j];
              if (nt === WATER) { make(i, STONE, 0); make(j, STEAM, life(STEAM_LIFE)); return; }
              if (BURN[nt] && ((r >>> 3) & 3) === 0) ignite(j, nt);
            }
            if (((r >>> 8) & 511) === 0) { const u = at(x, y - 1); if (u >= 0 && type[u] === EMPTY) make(u, FIRE, life(FLAME_LIFE)); }
            if (((r >>> 20) & 7) < 3 && !fall(i, x, y, DENS[LAVA])) flow(i, x, y, 1);
            return;
          }
          case FIRE: {
            wake(x, y);
            const d = data[i], ember = d & EMBER;
            for (let n = 0; n < 2; n++) {
              const r = rnd();
              const j = at(x + DX[r & 7], y + DY[r & 7]);
              if (j < 0) continue;
              const nt = type[j];
              if (nt === WATER) {
                if (r & 0x100) make(j, STEAM, life(STEAM_LIFE));
                if (r & 0x200) make(i, SMOKE, life(SMOKE_LIFE)); else make(i, EMPTY, 0);
                return;
              }
              if (BURN[nt] && rnd() < BURN[nt]) ignite(j, nt);
            }
            const left = (d & 127) - 1;
            if (left <= 0) {
              const r = rnd();
              if (r < (ember ? P(0.35) : P(0.12))) make(i, SMOKE, life(SMOKE_LIFE));
              else make(i, EMPTY, 0);
              return;
            }
            data[i] = ember | left;
            if (ember) {
              const r = rnd();
              if ((r & 3) === 0) {
                const j = at(x + ((r >>> 2) % 3) - 1, y - 1);
                if (j >= 0 && type[j] === EMPTY) make(j, FIRE, life(FLAME_LIFE));
              }
            } else {
              const r = rnd();
              if (r & 3) {
                const j = at(x + ((r >>> 2) % 3) - 1, y - 1);
                if (j >= 0 && type[j] === EMPTY) move(i, x, y, j);
              }
            }
            return;
          }
          case SMOKE:
          case STEAM: {
            wake(x, y);
            let l = data[i];
            if (l <= 1) {
              if (t === STEAM) make(i, WATER, 0); else make(i, EMPTY, 0);
              return;
            }
            data[i] = l - 1;
            if (!rise(i, x, y) && t === STEAM) {
              // under a ceiling it cools faster: clouds rain
              const u = at(x, y - 1);
              if (u < 0 || !(FLUID[type[u]] && DENS[type[u]] <= 1)) data[i] = l > 4 ? l - 4 : 1;
            }
            return;
          }
          case PLANT: {
            let busy = false;
            const g = data[i];
            if (g > 0) {
              busy = true;
              const r = rnd();
              if ((r & 7) === 0) {
                const j = at(x + ((r >>> 3) % 3) - 1, y - 1);
                if (j >= 0 && (type[j] === EMPTY || type[j] === WATER)) make(j, PLANT, g - 1);
                data[i] = 0;
              }
            }
            for (let n = 0; n < 4; n++) {
              const j = n === 0 ? at(x, y - 1) : n === 1 ? at(x - 1, y) : n === 2 ? at(x + 1, y) : at(x, y + 1);
              if (j >= 0 && type[j] === WATER) {
                busy = true;
                if ((rnd() & 127) === 0) make(j, PLANT, 0);
              }
            }
            if (busy) wake(x, y);
            return;
          }
          default:
            return;
        }
      };

      for (let y = H - 1; y >= 0; y--) {
        const crow = (y >> CH) * CW, row = y * W;
        for (let c = 0; c < CW; c++) {
          const cx = ltr ? c : CW - 1 - c;
          if (!awake[crow + cx]) continue;
          const x0 = cx << CH, x1 = Math.min(W, x0 + CS);
          if (ltr) {
            for (let x = x0; x < x1; x++) {
              const i = row + x, t = type[i];
              if (t === EMPTY || t === STONE || t === WOOD || clock[i] === tick) continue;
              update(i, x, y, t);
            }
          } else {
            for (let x = x1 - 1; x >= x0; x--) {
              const i = row + x, t = type[i];
              if (t === EMPTY || t === STONE || t === WOOD || clock[i] === tick) continue;
              update(i, x, y, t);
            }
          }
        }
      }
      this.rng = s;
    }

    // ---- pixels -----------------------------------------------------------------------------

    // Fill `u32` (an ImageData's pixels viewed as Uint32Array) from the grid with colours from
    // `palette()`. `frame` makes fire and lava flicker.
    render(u32, lut, frame = 0) {
      const t = this.type, d = this.data, sh = this.shade, n = t.length;
      const fl = frame & 255, lv = (frame >> 3) & 255;
      for (let i = 0; i < n; i++) {
        const m = t[i];
        let k;
        if (m === EMPTY) { u32[i] = lut[0]; continue; }
        if (m === FIRE) {
          const v = d[i];
          k = v & EMBER ? 5 + ((sh[i] + fl * 5) % 11) : 15 - Math.min(15, v & 127);
        } else if (m === SMOKE) k = Math.min(15, d[i] >> 3);
        else if (m === STEAM) k = Math.min(15, d[i] >> 4);
        else if (m === LAVA) k = (sh[i] + lv) & 15;
        else k = sh[i] & 15;
        u32[i] = lut[(m << 4) | k];
      }
    }

    // ---- saving -----------------------------------------------------------------------------

    // Compact text form: "fs1,<w>,<h>," + base64 of runs of [type, data, count lo, count hi].
    serialize() {
      const t = this.type, d = this.data, n = t.length;
      const out = [];
      let i = 0;
      const keep = (a) => a === FIRE || a === SMOKE || a === STEAM || a === PLANT; // materials whose data matters
      while (i < n) {
        const a = t[i], b = keep(a) ? d[i] : 0;
        let j = i + 1;
        while (j < n && j - i < 65535 && t[j] === a && (keep(a) ? d[j] : 0) === b) j++;
        const c = j - i;
        out.push(a, b, c & 255, c >> 8);
        i = j;
      }
      return `fs1,${this.w},${this.h},` + toBase64(Uint8Array.from(out));
    }

    // Load a saved scene (scaled to this grid's size). Returns false if the text isn't a scene.
    load(text) {
      const src = Sand.parse(text);
      if (!src) return false;
      const shade = new Uint8Array(src.type.length);
      for (let i = 0; i < shade.length; i++) shade[i] = this.rand() & 255;
      if (src.w === this.w && src.h === this.h) {
        this.type.set(src.type); this.data.set(src.data); this.shade.set(shade);
      } else {
        this._resample({ ...src, shade });
      }
      this.clock.fill(0);
      this.wakeAll();
      return true;
    }

    static parse(text) {
      const m = /^fs1,(\d+),(\d+),([A-Za-z0-9+/=]*)$/.exec(String(text || ''));
      if (!m) return null;
      const w = +m[1], h = +m[2];
      if (!(w > 0 && h > 0 && w * h <= 4e6)) return null;
      let bytes;
      try { bytes = fromBase64(m[3]); } catch { return null; }
      const type = new Uint8Array(w * h), data = new Uint8Array(w * h);
      let i = 0;
      for (let k = 0; k + 3 < bytes.length; k += 4) {
        const a = bytes[k], b = bytes[k + 1], c = bytes[k + 2] | (bytes[k + 3] << 8);
        if (a >= COUNT || i + c > type.length) return null;
        type.fill(a, i, i + c); data.fill(b, i, i + c);
        i += c;
      }
      if (i !== type.length) return null;
      return { w, h, type, data };
    }
  }

  function toBase64(bytes) {
    let s = '';
    for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
    return btoa(s);
  }
  function fromBase64(str) {
    const s = atob(str), out = new Uint8Array(s.length);
    for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i);
    return out;
  }

  // ---- colours --------------------------------------------------------------------------------

  // Two ends of each material's colour range (16 shades in between). Smoke and steam fade into
  // the background (their colour comes from the page), fire runs from white-hot to dark red.
  const BASE = {
    [SAND]: ['#e9cc8a', '#c79f55'],
    [WATER]: ['#3d8bf0', '#2a6fd6'],
    [STONE]: ['#838a95', '#6b727e'],
    [WOOD]: ['#94612f', '#6f4520'],
    [FIRE]: ['#fff4b8', '#c42a12'],
    [OIL]: ['#6b4a22', '#4a3214'],
    [PLANT]: ['#4cbf55', '#2c8a3a'],
    [SEED]: ['#d8c27a', '#a8893f'],
    [LAVA]: ['#ffb43c', '#e23d0d'],
  };
  const hex = (h) => { const n = parseInt(h.replace('#', ''), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
  const mix = (a, b, f) => [0, 1, 2].map((k) => Math.round(a[k] + (b[k] - a[k]) * f));
  const pack = (c) => (255 << 24 | c[2] << 16 | c[1] << 8 | c[0]) >>> 0; // little-endian RGBA

  // Colour lookup table: lut[(material << 4) | shade]. Colours are '#rrggbb' strings.
  function palette({ empty = '#f4efe4', smoke = '#6b6b6b', steam = '#d7e6f5' } = {}) {
    const lut = new Uint32Array(COUNT * 16);
    const bg = hex(empty);
    for (let m = 0; m < COUNT; m++) {
      for (let k = 0; k < 16; k++) {
        let c;
        if (m === EMPTY) c = bg;
        else if (m === SMOKE) c = mix(bg, hex(smoke), 0.25 + 0.6 * k / 15);
        else if (m === STEAM) c = mix(bg, hex(steam), 0.3 + 0.6 * k / 15);
        else if (m === FIRE) {
          const stops = ['#fff6c2', '#ffd24a', '#ff9a1f', '#f2541b', '#b8200f'].map(hex);
          const f = k / 15 * (stops.length - 1), a = Math.floor(f);
          c = mix(stops[a], stops[Math.min(stops.length - 1, a + 1)], f - a);
        } else if (m === LAVA) {
          // shimmer: bright and dark bands that drift as `frame` advances
          const [a, b] = BASE[LAVA].map(hex);
          c = mix(a, b, 0.5 + 0.5 * Math.sin(k / 16 * Math.PI * 2));
        } else if (BASE[m]) {
          const [a, b] = BASE[m].map(hex);
          // a little hash so neighbouring shades aren't a smooth ramp
          c = mix(a, b, ((k * 7) % 16) / 15);
        } else c = bg;
        lut[(m << 4) | k] = pack(c);
      }
    }
    return lut;
  }

  // Middle colour of a material, as CSS (for the palette buttons).
  function swatch(m) {
    if (m === EMPTY) return null;
    if (m === SMOKE) return '#8a8a8a';
    if (m === STEAM) return '#c9dcf0';
    if (m === FIRE) return '#ff8a1f';
    const [a, b] = BASE[m].map(hex), c = mix(a, b, 0.5);
    return `rgb(${c[0]}, ${c[1]}, ${c[2]})`;
  }

  // ---- scenes ---------------------------------------------------------------------------------

  // Starter scenes, drawn to fit the grid. Each clears first.
  const SCENES = {
    hourglass(sim) {
      sim.clear();
      const { w, h } = sim;
      const cx = (w - 1) / 2;
      const top = Math.round(h * 0.06), bot = h - 1 - top, mid = Math.round((top + bot) / 2);
      const maxHW = Math.max(6, Math.min(w * 0.42, (bot - top) * 0.36));
      const neck = Math.max(1, Math.round(maxHW * 0.06));
      const hw = (y) => {
        const f = Math.abs(y - mid) / (mid - top); // 0 at the neck, 1 at the ends
        const g = Math.min(1, f * 1.15);
        return neck + (maxHW - neck) * Math.sin(g * Math.PI / 2) ** 1.4;
      };
      for (let y = top; y <= bot; y++) {
        const a = hw(y), b = Math.max(hw(y - 1), hw(y + 1));
        const t = Math.max(2, Math.ceil(Math.abs(b - a)) + 1);
        sim.rect(cx - a - t, y, cx - a - 1, y, STONE);
        sim.rect(cx + a + 1, y, cx + a + t, y, STONE);
        // sand fills most of the top bulb
        if (y > top + (mid - top) * 0.18 && y < mid - 3) sim.rect(cx - a, y, cx + a, y, SAND);
      }
      const capW = maxHW + 4;
      sim.rect(cx - capW, top - 2, cx + capW, top - 1, WOOD);
      sim.rect(cx - capW, bot + 1, cx + capW, bot + 2, WOOD);
    },

    volcano(sim) {
      sim.clear();
      const { w, h } = sim;
      const ground = h - Math.max(3, Math.round(h * 0.05));
      const cx = Math.round(w * 0.5), peakY = Math.round(h * 0.42);
      const half = Math.min(w * 0.36, (ground - peakY) * 1.3);
      const slope = (ground - peakY) / half;
      sim.rect(0, ground, w - 1, h - 1, STONE);
      // the mountain, with a vent of lava up the middle
      for (let x = 0; x < w; x++) {
        const top = Math.round(peakY + Math.abs(x - cx) * slope);
        if (top < ground) sim.rect(x, top, x, ground - 1, Math.abs(x - cx) <= 2 ? LAVA : STONE);
      }
      // crater and the lava overflowing it
      const r = Math.max(3, Math.round(half * 0.22));
      for (let y = -r; y <= r; y++) for (let x = -r; x <= r; x++) {
        if (x * x + y * y <= r * r) { const X = cx + x, Y = peakY - r + 2 + y; if (X >= 0 && X < w && Y >= 0) sim.set(Y * w + X, LAVA); }
      }
      // a lake at the foot on the left, trees on the right
      const surface = (x) => Math.min(ground, Math.round(peakY + Math.abs(x - cx) * slope));
      const waterLevel = Math.round(ground - Math.max(3, h * 0.1));
      for (let x = 0; x < cx; x++) if (surface(x) > waterLevel) sim.rect(x, waterLevel, x, surface(x) - 1, WATER);
      for (const fx of [0.62, 0.7, 0.78, 0.88]) {
        const x = Math.round(cx + half * fx * (w > h ? 1 : 0.9));
        const base = surface(x);
        const th = Math.max(4, Math.round(h * 0.08));
        sim.rect(x, base - th, x, base - 1, WOOD);
        const cr = Math.max(2, Math.round(th * 0.45));
        for (let y = -cr; y <= cr; y++) for (let dx = -cr; dx <= cr; dx++) {
          if (dx * dx + y * y <= cr * cr + 1) { const X = x + dx, Y = base - th - cr + 1 + y; if (X >= 0 && X < w && Y >= 0 && sim.type[Y * w + X] === EMPTY) sim.set(Y * w + X, PLANT); }
        }
      }
      sim.wakeAll();
    },

    garden(sim) {
      sim.clear();
      const { w, h } = sim;
      const base = h - Math.round(h * 0.16);
      const pond = [Math.round(w * 0.55), Math.round(w * 0.8)];
      for (let x = 0; x < w; x++) {
        let top = Math.round(base + Math.sin(x / w * Math.PI * 3) * h * 0.025);
        if (x > pond[0] && x < pond[1]) top += Math.round(Math.sin((x - pond[0]) / (pond[1] - pond[0]) * Math.PI) * h * 0.09);
        sim.rect(x, top, x, h - 1, SAND);
        sim.rect(x, Math.min(h - 1, top + Math.round(h * 0.11)), x, h - 1, STONE);
        if (x > pond[0] && x < pond[1] && top > base + 1) sim.rect(x, base + 1, x, top - 1, WATER);
      }
      // seeds scattered in the air, and a rain cloud
      for (let k = 0; k < Math.round(w * 0.12); k++) {
        const x = sim.randInt(2, w - 3), y = sim.randInt(Math.round(h * 0.3), Math.round(h * 0.55));
        sim.set(y * w + x, SEED);
      }
      sim.rect(w * 0.08, h * 0.04, w * 0.45, h * 0.1, STEAM, 0.55);
      sim.wakeAll();
    },

    bonfire(sim) {
      sim.clear();
      const { w, h } = sim;
      const ground = h - Math.max(3, Math.round(h * 0.06));
      sim.rect(0, ground, w - 1, h - 1, STONE);
      const cx = Math.round(w * 0.35), lw = Math.max(6, Math.round(Math.min(w, h) * 0.12)), lh = Math.max(2, Math.round(h * 0.022));
      // a stack of logs, each row a little narrower
      for (let row = 0; row < 6; row++) {
        const y1 = ground - 1 - row * (lh + 1), y0 = y1 - lh + 1;
        const n = 3 - (row >> 1), span = lw * n + (n - 1) * 2;
        for (let k = 0; k < n; k++) {
          const x0 = cx - span / 2 + k * (lw + 2) + (row & 1 ? lw / 3 : 0);
          sim.rect(x0, y0, x0 + lw - 1, y1, WOOD);
        }
      }
      // an oil pool in a stone dish, grass, and a spark
      const ox = Math.round(w * 0.72), ow = Math.round(w * 0.16), od = Math.max(3, Math.round(h * 0.05));
      sim.rect(ox - ow, ground - od - 1, ox - ow + 1, ground - 1, STONE);
      sim.rect(ox + ow - 1, ground - od - 1, ox + ow, ground - 1, STONE);
      sim.rect(ox - ow + 2, ground - od, ox + ow - 2, ground - 1, OIL);
      for (let x = 0; x < w; x++) {
        if ((x > cx - lw * 2 && x < cx + lw * 2) || (x >= ox - ow && x <= ox + ow)) continue;
        sim.rect(x, ground - 1 - (sim.rand() % 3), x, ground - 1, PLANT);
      }
      sim.rect(cx - 2, ground - 3, cx + 2, ground - 1, FIRE);
      for (let i = 0; i < w * h; i++) if (sim.type[i] === FIRE) sim.data[i] = EMBER | 40;
      sim.wakeAll();
    },
  };

  const api = { Sand, MAT, NAMES, COUNT, DENS, palette, swatch, SCENES, EMBER };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (typeof window !== 'undefined') window.Sand = api;
})();
