// Node check for site/assets/flock.js. Run: bun projects/boids/checks/flock-check.mjs (or node).
// Exits non-zero on failure. VERBOSE=1 prints every check and the measured numbers.
//
//  1. grid neighbour search = brute force (wrap and walls, several radii, view angles, world sizes)
//  2. alignment only: headings converge (order parameter goes from random to near 1)
//  3. separation only: birds packed together spread out (nearest-neighbour spacing grows)
//  4. speed always stays between speed·MIN_SPEED and speed (all rules, walls, obstacles, pointer)
//  5. same seed, same result (deterministic)
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

const here = dirname(fileURLToPath(import.meta.url));
const ctx = { module: { exports: {} }, Math, Object, Array, Int32Array, Float64Array, Infinity };
vm.runInNewContext(readFileSync(join(here, '../site/assets/flock.js'), 'utf8'), ctx);
const { Flock, MIN_SPEED, PRESETS } = ctx.module.exports;

let failures = 0, checks = 0;
function ok(cond, msg) {
  checks++;
  if (!cond) { failures++; console.log('FAIL ' + msg); } else if (process.env.VERBOSE) console.log('ok   ' + msg);
}
const off = { separation: false, alignment: false, cohesion: false };

// 1. grid vs brute force
{
  const cases = [];
  for (const edges of ['wrap', 'walls'])
    for (const [w, h] of [[800, 600], [375, 500], [120, 90], [60, 300]])
      for (const radius of [15, 50, 110])
        for (const angle of [360, 270, 120])
          cases.push({ edges, w, h, radius, angle });
  let mismatches = 0, pairs = 0, seed = 1;
  for (const c of cases) {
    const f = new Flock({ width: c.w, height: c.h, seed: seed++, params: { count: 250, radius: c.radius, angle: c.angle, spacing: c.radius / 2, edges: c.edges } });
    for (let t = 0; t < 30; t++) f.step(); // let them clump a bit, so cells are uneven
    // a few birds exactly on edges / outside (walls) to test clamping
    f.px[0] = 0; f.py[0] = 0; f.px[1] = c.w - 1e-9; f.py[1] = c.h - 1e-9;
    if (c.edges === 'walls') { f.px[2] = c.w; f.py[2] = c.h; }
    f.buildGrid(); f._gridStep = f.steps; f._gridN = f.n;
    for (let i = 0; i < f.n; i++) {
      const a = f.neighbors(i).join(), b = f.neighborsBrute(i).join();
      pairs += f.neighborsBrute(i).length;
      if (a !== b) { mismatches++; if (mismatches < 5) console.log('  mismatch', JSON.stringify(c), 'bird', i, a, '|', b); }
    }
  }
  ok(mismatches === 0, `grid neighbour search matches brute force (${cases.length} setups, ${pairs} neighbour pairs, ${mismatches} mismatches)`);
}

// 2. alignment only: headings converge
{
  let worst = 1, first = 0;
  for (const seed of [1, 2, 3]) {
    const f = new Flock({ width: 600, height: 600, seed, params: { count: 200, radius: 80, angle: 360, on: { ...off, alignment: true }, alignment: 1 } });
    const before = f.order();
    first = Math.max(first, before);
    for (let t = 0; t < 900; t++) f.step();
    worst = Math.min(worst, f.order());
  }
  if (process.env.VERBOSE) console.log(`     order before ≤ ${first.toFixed(3)}, after ≥ ${worst.toFixed(3)}`);
  ok(first < 0.25, `random start is disordered (order ${first.toFixed(3)} < 0.25)`);
  ok(worst > 0.95, `alignment only: headings converge (order ${worst.toFixed(3)} > 0.95)`);

  // and without alignment, they don't
  const f = new Flock({ width: 600, height: 600, seed: 1, params: { count: 200, radius: 80, angle: 360, on: off } });
  for (let t = 0; t < 900; t++) f.step();
  ok(f.order() < 0.25, `no rules: headings stay random (order ${f.order().toFixed(3)})`);
}

// 3. separation only: crowded birds spread out
{
  const nn = (f) => { // nearest-neighbour distances (brute force, wrapped)
    const out = [];
    for (let i = 0; i < f.n; i++) {
      let best = Infinity;
      for (let j = 0; j < f.n; j++) if (j !== i) { f._offset(f.px[i], f.py[i], f.px[j], f.py[j]); best = Math.min(best, Math.hypot(f._ox, f._oy)); }
      out.push(best);
    }
    return out;
  };
  const stats = (d) => ({ min: Math.min(...d), mean: d.reduce((a, b) => a + b, 0) / d.length });
  for (const seed of [4, 5]) {
    const f = new Flock({ width: 1000, height: 1000, seed, params: { count: 80, radius: 50, spacing: 30, angle: 360, separation: 2, on: { ...off, separation: true } } });
    // pack them into a 60×60 box in the middle
    for (let i = 0; i < f.n; i++) { f.px[i] = 470 + f.rng() * 60; f.py[i] = 470 + f.rng() * 60; }
    const a = stats(nn(f));
    for (let t = 0; t < 120; t++) f.step();
    const b = stats(nn(f));
    if (process.env.VERBOSE) console.log(`     seed ${seed}: min spacing ${a.min.toFixed(2)} → ${b.min.toFixed(2)}, mean ${a.mean.toFixed(2)} → ${b.mean.toFixed(2)}`);
    ok(b.min > a.min * 3 && b.min > 4, `separation only: minimum spacing grows (${a.min.toFixed(2)} → ${b.min.toFixed(2)} px)`);
    ok(b.mean > a.mean * 2.5, `separation only: mean spacing grows (${a.mean.toFixed(1)} → ${b.mean.toFixed(1)} px)`);
  }
}

// 4. speed limits, with everything going on (every preset, both edge modes, uneven time steps)
{
  let bad = 0, lo = Infinity, hi = 0, seed = 10;
  for (const name of Object.keys(PRESETS)) {
    for (const edges of ['wrap', 'walls']) {
      const p = { ...PRESETS[name], count: 300, edges };
      delete p.label;
      const f = new Flock({ width: 500, height: 400, seed: seed++, params: p });
      f.obstacles.push({ x: 250, y: 200, r: 30 }, { x: 0, y: 0, r: 20 });
      f.focus = 3;
      for (let t = 0; t < 400; t++) {
        f.pointer = t % 100 < 40 ? { x: 100 + t, y: 150, mode: t % 200 < 100 ? 'scatter' : 'attract' } : null;
        f.step(t % 7 === 0 ? 2.5 : t % 3 === 0 ? 0.5 : 1);
        const max = p.speed, min = max * MIN_SPEED;
        for (let i = 0; i < f.n; i++) {
          const s = Math.hypot(f.vx[i], f.vy[i]);
          lo = Math.min(lo, s / max); hi = Math.max(hi, s / max);
          if (s > max * (1 + 1e-9) || s < min * (1 - 1e-9)) bad++;
          const x = f.px[i], y = f.py[i];
          if (!(x >= 0 && x <= f.width && y >= 0 && y <= f.height)) bad++;
        }
      }
    }
  }
  ok(bad === 0, `speed stays within limits and birds stay in the world (speed/max from ${lo.toFixed(3)} to ${hi.toFixed(3)}, ${bad} violations)`);
}

// 5. deterministic, and the focus bird's view matches its neighbours
{
  const run = () => { const f = new Flock({ width: 400, height: 300, seed: 42, params: { count: 120 } }); for (let t = 0; t < 200; t++) f.step(); return f; };
  const a = run(), b = run();
  ok(a.px.every((x, i) => x === b.px[i]) && a.vy.every((v, i) => v === b.vy[i]), 'same seed gives the same flock');
  a.focus = 5;
  const expected = a.neighborsBrute(5).join(); // before the step: forces use the current positions
  a.step();
  ok(a.focusInfo && a.focusInfo.neighbors.slice().sort((x, y) => x - y).join() === expected, 'focus bird records the birds it sees');
}

console.log(`${checks - failures}/${checks} flock checks passed`);
if (failures) process.exit(1);
