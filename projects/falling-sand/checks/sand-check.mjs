// Node check for site/assets/sand.js. Run: bun projects/falling-sand/checks/sand-check.mjs (or node).
// Exits non-zero on failure. VERBOSE=1 prints every check and the measured numbers.
//
//  1. inert materials keep their mass: sand, water and stone counts never change (box and wrap)
//  2. sand ends up below water (poured in on top of a pool, it sinks through)
//  3. oil ends up above water
//  4. lava + water make stone and steam (and the steam later rains back as water)
//  5. fire burns out: wood and oil burn away, and after a while no fire is left
//  6. plants grow into water; seeds sprout
//  7. same seed, same result; save → load gives back the same cells
//  8. dirty chunks: a settled pile stops being visited; a new grain wakes only nearby chunks; chunks
//     left asleep really are settled (visiting them anyway changes nothing)
//  9. every starter scene runs without errors and keeps every cell a known material
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

const here = dirname(fileURLToPath(import.meta.url));
const ctx = { module: { exports: {} }, Math, Object, Array, Set, Uint8Array, Uint32Array, Int32Array, Float64Array, String, Number, btoa, atob };
vm.runInNewContext(readFileSync(join(here, '../site/assets/sand.js'), 'utf8'), ctx);
const { Sand, MAT, SCENES, COUNT } = ctx.module.exports;
const { EMPTY, SAND, WATER, STONE, WOOD, FIRE, SMOKE, STEAM, OIL, PLANT, SEED, LAVA } = MAT;

let failures = 0, checks = 0;
function ok(cond, msg) {
  checks++;
  if (!cond) { failures++; console.log('FAIL ' + msg); } else if (process.env.VERBOSE) console.log('ok   ' + msg);
}
const avgY = (sim, m) => {
  let s = 0, n = 0;
  for (let i = 0; i < sim.type.length; i++) if (sim.type[i] === m) { s += Math.floor(i / sim.w); n++; }
  return n ? s / n : NaN;
};
// a box with a stone floor and walls, so it works the same in wrap mode
function boxed(sim) {
  const { w, h } = sim;
  sim.rect(0, h - 1, w - 1, h - 1, STONE);
  sim.rect(0, 0, 0, h - 1, STONE);
  sim.rect(w - 1, 0, w - 1, h - 1, STONE);
}

// 1. mass of inert materials
for (const edges of ['box', 'wrap']) {
  for (const seed of [1, 7, 99]) {
    const sim = new Sand({ width: 90, height: 70, seed, edges });
    sim.rect(10, 5, 40, 30, SAND, 0.7);
    sim.rect(45, 0, 80, 25, WATER, 0.8);
    sim.rect(20, 40, 60, 42, STONE);
    sim.rect(0, 55, 89, 60, SAND, 0.3);
    for (let k = 0; k < 40; k++) sim.paint(sim.randInt(0, 89), sim.randInt(0, 69), 2, sim.rand() & 1 ? SAND : WATER, 0.5);
    const before = sim.counts();
    let same = true, step = 0;
    for (; step < 1500; step++) {
      sim.step();
      if (step % 50 === 0) {
        const c = sim.counts();
        if (c[SAND] !== before[SAND] || c[WATER] !== before[WATER] || c[STONE] !== before[STONE]) { same = false; break; }
      }
    }
    const after = sim.counts();
    same = same && after[SAND] === before[SAND] && after[WATER] === before[WATER] && after[STONE] === before[STONE];
    ok(same, `${edges} seed ${seed}: sand/water/stone counts stay ${before[SAND]}/${before[WATER]}/${before[STONE]} (now ${after[SAND]}/${after[WATER]}/${after[STONE]}, step ${step})`);
  }
}

// 2. sand ends below water
{
  const sim = new Sand({ width: 60, height: 80, seed: 3 });
  sim.rect(0, 40, 59, 79, WATER);
  sim.rect(0, 0, 59, 25, SAND, 0.8);
  for (let t = 0; t < 2500; t++) sim.step();
  // every sand grain should be lower than every water cell (up to a few stragglers)
  let maxSandAboveWater = 0;
  let lowestWaterTop = Infinity;
  for (let x = 0; x < sim.w; x++) {
    for (let y = 0; y < sim.h; y++) {
      const t = sim.type[y * sim.w + x];
      if (t === WATER) lowestWaterTop = Math.min(lowestWaterTop, y);
    }
  }
  let sandHigh = 0;
  for (let i = 0; i < sim.type.length; i++) if (sim.type[i] === SAND && Math.floor(i / sim.w) < sim.h - 1 - 40) sandHigh++;
  const ys = avgY(sim, SAND), yw = avgY(sim, WATER);
  ok(ys > yw + 15, `sand sinks below water (mean row sand ${ys.toFixed(1)}, water ${yw.toFixed(1)})`);
  ok(sandHigh < 20, `nearly all sand reaches the bottom layer (${sandHigh} grains left higher)`);
  maxSandAboveWater = lowestWaterTop;
}

// 3. oil floats on water
{
  const sim = new Sand({ width: 50, height: 60, seed: 4 });
  sim.rect(0, 30, 49, 59, OIL);
  sim.rect(0, 0, 49, 25, WATER, 0.9);
  for (let t = 0; t < 3000; t++) sim.step();
  const yo = avgY(sim, OIL), yw = avgY(sim, WATER);
  ok(yo < yw - 10, `oil ends above water (mean row oil ${yo.toFixed(1)}, water ${yw.toFixed(1)})`);
}

// 4. lava + water → stone + steam, and steam rains back as water
{
  const sim = new Sand({ width: 60, height: 60, seed: 5 });
  sim.rect(0, 45, 59, 59, LAVA);
  sim.rect(0, 25, 59, 35, WATER);
  const before = sim.counts();
  let sawSteam = 0, minWater = Infinity;
  for (let t = 0; t < 200; t++) { sim.step(); const c = sim.counts(); sawSteam = Math.max(sawSteam, c[STEAM]); minWater = Math.min(minWater, c[WATER]); }
  const mid = sim.counts();
  ok(mid[STONE] > 30 && sawSteam > 30, `lava under water makes stone (${mid[STONE]}) and steam (up to ${sawSteam})`);
  ok(mid[LAVA] < before[LAVA] && minWater < before[WATER], `…using up lava (${before[LAVA]} → ${mid[LAVA]}) and water (${before[WATER]} → ${minWater} at the lowest)`);
  // the stone forms a crust between them, which stops the reaction
  ok(mid[LAVA] > before[LAVA] * 0.8, `a stone crust stops it (${mid[LAVA]} lava left)`);
  // stone made = lava used (each reaction turns one lava cell into stone)
  ok(mid[STONE] === before[LAVA] - mid[LAVA], `one stone per lava cell used (${mid[STONE]} stone, ${before[LAVA] - mid[LAVA]} lava used)`);
  for (let t = 0; t < 3000; t++) sim.step();
  const end = sim.counts();
  ok(end[STEAM] < sawSteam / 4, `steam condenses back (steam ${sawSteam} → ${end[STEAM]}, water now ${end[WATER]})`);
}

// 5. fire burns out
{
  const sim = new Sand({ width: 80, height: 60, seed: 6 });
  boxed(sim);
  sim.rect(10, 35, 40, 58, WOOD);
  sim.rect(45, 50, 75, 58, OIL);
  sim.rect(20, 25, 60, 34, EMPTY);
  sim.paint(25, 34, 3, FIRE);
  sim.paint(50, 49, 2, FIRE);
  const before = sim.counts();
  let peak = 0, t = 0;
  for (; t < 8000; t++) {
    sim.step();
    if (t % 20 === 0) {
      const c = sim.counts();
      peak = Math.max(peak, c[FIRE]);
      if (t > 100 && c[FIRE] === 0 && c[SMOKE] === 0) break;
    }
  }
  const end = sim.counts();
  ok(peak > 50, `fire spreads (peak ${peak} burning cells)`);
  ok(end[FIRE] === 0, `fire burns out (no fire left after ${t} steps)`);
  ok(end[WOOD] < before[WOOD] * 0.1 && end[OIL] === 0, `fuel is used up (wood ${before[WOOD]} → ${end[WOOD]}, oil ${before[OIL]} → ${end[OIL]})`);
  ok(end[SMOKE] === 0, `smoke fades away (${end[SMOKE]} left)`);
  // water puts fire out
  const s2 = new Sand({ width: 40, height: 40, seed: 8 });
  s2.rect(0, 30, 39, 39, WOOD);
  s2.paint(20, 29, 3, FIRE);
  for (let k = 0; k < 5; k++) s2.step();
  s2.rect(0, 0, 39, 15, WATER);
  for (let k = 0; k < 600; k++) s2.step();
  const c2 = s2.counts();
  ok(c2[FIRE] === 0 && c2[WOOD] > 39 * 10 * 0.8, `water puts out a fire (fire ${c2[FIRE]}, wood left ${c2[WOOD]} of 400)`);
}

// 6. plants grow into water; seeds sprout
{
  const sim = new Sand({ width: 40, height: 40, seed: 9 });
  sim.rect(0, 20, 39, 39, WATER);
  sim.rect(19, 39, 21, 39, PLANT);
  const w0 = sim.counts()[WATER];
  for (let t = 0; t < 3000; t++) sim.step();
  const c = sim.counts();
  ok(c[PLANT] > 200 && c[PLANT] + c[WATER] === w0 + 3, `plant grows into water (plant ${c[PLANT]}, water ${w0} → ${c[WATER]}, total kept)`);
  const s2 = new Sand({ width: 30, height: 30, seed: 10 });
  s2.rect(0, 28, 29, 29, SAND);
  for (const x of [5, 15, 25]) s2.set(5 * 30 + x, SEED);
  for (let t = 0; t < 400; t++) s2.step();
  const c2 = s2.counts();
  ok(c2[SEED] === 0 && c2[PLANT] >= 3 * 3, `seeds land and sprout (${c2[PLANT]} plant cells, ${c2[SEED]} seeds left)`);
}

// 7. determinism and save/load
{
  const run = (seed) => {
    const sim = new Sand({ width: 100, height: 80, seed });
    SCENES.volcano(sim);
    sim.paint(20, 10, 4, SAND, 0.6);
    for (let t = 0; t < 600; t++) sim.step();
    return sim;
  };
  const a = run(42), b = run(42), c = run(43);
  const same = (x, y) => Buffer.compare(Buffer.from(x.type), Buffer.from(y.type)) === 0 && Buffer.compare(Buffer.from(x.data), Buffer.from(y.data)) === 0;
  ok(same(a, b), 'same seed gives the same world after 600 steps');
  ok(!same(a, c), 'a different seed gives a different world');
  const text = a.serialize();
  const d = new Sand({ width: 100, height: 80, seed: 1 });
  // saved: every material, plus the data that matters (fire/smoke/steam life, sprout height), not falling speed
  const keeps = new Set([FIRE, SMOKE, STEAM, PLANT]);
  const restored = d.load(text) && a.type.every((t, i) => d.type[i] === t && (keeps.has(t) ? d.data[i] === a.data[i] : d.data[i] === 0));
  ok(restored, `save → load restores every cell (${text.length} characters)`);
  const e = new Sand({ width: 50, height: 40, seed: 1 });
  ok(e.load(text) && e.counts()[STONE] > 0, 'a save loads into a smaller grid (scaled)');
  ok(!d.load('nonsense') && !d.load('fs1,2,2,AAAA'), 'bad save text is refused');
}

// 8. dirty chunks
{
  const sim = new Sand({ width: 128, height: 96, seed: 11 });
  sim.rect(30, 0, 90, 30, SAND, 0.8);
  for (let t = 0; t < 1500; t++) sim.step();
  const idle = sim.activeChunks();
  ok(idle === 0, `a settled sand pile wakes no chunks (${idle} of ${sim.awake.length} awake)`);
  sim.paint(60, 5, 2, SAND);
  sim.step();
  const busy = sim.activeChunks();
  ok(busy > 0 && busy < sim.awake.length / 4, `a new grain wakes only nearby chunks (${busy} of ${sim.awake.length})`);

  // a sleeping chunk must really be settled: from the same world, a step that visits every chunk
  // changes nothing in chunks that were asleep (along with all their neighbour chunks)
  let moved = 0, sampled = 0;
  for (const scene of ['bonfire', 'volcano', 'garden', 'hourglass']) {
    const sim = new Sand({ width: 100, height: 90, seed: 12 });
    SCENES[scene](sim);
    sim.paint(70, 10, 5, WATER, 0.6);
    for (let t = 0; t < 1200; t++) {
      sim.step();
      if (t % 100 !== 99) continue;
      const asleep = sim.next.slice(), { cw, ch } = sim;
      const copy = new Sand({ width: sim.w, height: sim.h, seed: 1 });
      copy.type.set(sim.type); copy.data.set(sim.data);
      copy.wakeAll(); copy.step();
      for (let cy = 0; cy < ch; cy++) for (let cx = 0; cx < cw; cx++) {
        let quiet = true;
        for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
          const x = cx + dx, y = cy + dy;
          if (x >= 0 && y >= 0 && x < cw && y < ch && asleep[y * cw + x]) quiet = false;
        }
        if (!quiet) continue;
        sampled++;
        for (let y = cy * 16; y < Math.min(sim.h, cy * 16 + 16); y++) for (let x = cx * 16; x < Math.min(sim.w, cx * 16 + 16); x++) {
          const i = y * sim.w + x;
          if (copy.type[i] !== sim.type[i]) moved++;
        }
      }
    }
  }
  ok(sampled > 50 && moved === 0, `sleeping chunks are settled: visiting them changes nothing (${sampled} quiet chunks checked, ${moved} cells changed)`);
}

// 9. scenes
for (const [name, fn] of Object.entries(SCENES)) {
  for (const [w, h] of [[125, 190], [400, 220], [40, 30]]) {
    const sim = new Sand({ width: w, height: h, seed: 13 });
    let err = null;
    try { fn(sim); for (let t = 0; t < 300; t++) sim.step(); } catch (e) { err = e; }
    let bad = 0;
    for (let i = 0; i < sim.type.length; i++) if (sim.type[i] >= COUNT) bad++;
    ok(!err && bad === 0, `scene ${name} at ${w}×${h} runs (${err ? err.message : 'ok'})`);
  }
}
{
  const sim = new Sand({ width: 125, height: 190, seed: 14 });
  SCENES.hourglass(sim);
  const s0 = sim.counts()[SAND];
  for (let t = 0; t < 4000; t++) sim.step();
  const lowerHalf = (() => { let n = 0; for (let i = (sim.h >> 1) * sim.w; i < sim.type.length; i++) n += sim.type[i] === SAND; return n; })();
  ok(s0 > 1000 && lowerHalf > s0 * 0.95, `hourglass: sand runs through the neck (${lowerHalf} of ${s0} grains in the bottom half)`);
  sim.flip();
  ok(sim.counts()[SAND] === s0, 'flipping keeps every grain');
}

// speed (informative)
{
  const sim = new Sand({ width: 125, height: 190, seed: 15 });
  SCENES.volcano(sim);
  sim.rect(0, 0, 124, 60, SAND, 0.5);
  sim.rect(0, 60, 124, 80, WATER, 0.6);
  const t0 = performance.now();
  for (let t = 0; t < 300; t++) sim.step();
  const ms = (performance.now() - t0) / 300;
  if (process.env.VERBOSE) console.log(`     speed: ${ms.toFixed(2)} ms per step at 125×190 (busy volcano + falling sand and water)`);
}

console.log(`${checks - failures}/${checks} checks passed${failures ? `, ${failures} FAILED` : ''}`);
process.exit(failures ? 1 : 0);
