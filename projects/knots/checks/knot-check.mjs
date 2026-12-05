// Checks every knot figure and its text. Run: bun projects/knots/checks/knot-check.mjs (Node works too).
// VERBOSE=1 prints each knot's crossing code and invariants.
//
// For every knot, in every frame (each step and half-way between steps):
//   - the rope is continuous (no gaps between samples) and the working end stays inside the picture
//   - every crossing has a clear over/under (heights differ) and a clear angle
//   - no two rope parts overlap anywhere except at a crossing (so nothing is hidden or ambiguous)
//   - the redrawn stretch at a crossing never covers another crossing where that strand lies underneath
//     (unless that crossing is redrawn later)
//   - steps only move forward: each rope's progress never goes back, and a step is a smooth motion
// For the final picture:
//   - the crossing sequence (Gauss code) equals the `code` written down for the knot
//   - where a closure is given, the knot type matches (`expect`: determinant, Jones polynomial, chirality)
//   - "spot the mistake" variants really differ from the correct knot (and match their own `expect`)
// And the text: every figure has its text and the other way round, fields are filled in, related knots exist,
// there is a line of text for every step.
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

const here = dirname(fileURLToPath(import.meta.url));
const ctx = { console, Math, JSON };
ctx.window = ctx;
for (const f of ['rope.js', 'knots-data.js', 'knots-info.js']) {
  vm.runInNewContext(readFileSync(join(here, '../site/assets', f), 'utf8'), ctx, { filename: f });
}
const { Rope, KnotsData, KnotsInfo } = ctx;
const VERBOSE = !!process.env.VERBOSE;
const ONLY = process.argv[2];

let fails = 0, checks = 0;
const fail = (id, msg) => { fails++; console.log(`FAIL ${id}: ${msg}`); };
const ok = (cond, id, msg) => { checks++; if (!cond) fail(id, msg); return cond; };
const strip = (code) => code.replace(/[+-](?=\s|$|\s\/)/g, '').replace(/[+-]( |$)/g, '$1').trim();

const TYPES = ['stopper', 'loop', 'hitch', 'bend', 'binding'];
const USES = ['everyday', 'camping', 'boating', 'climbing', 'fishing'];

function frameChecks(id, fig, t, B) {
  const list = Rope.strands(fig, t);
  const xs = Rope.crossings(list);
  const [vx, vy, vw, vh] = fig.view;
  const where = `step ${t}`;
  const resting = Number.isInteger(t);
  // parts behind a post or ring are hidden, so they may overlap or cross without a clear order
  const objs = list.filter((st) => st.kind === 'object');
  const covered = (q) => q.z < 0 && objs.some((o) => {
    const p = o.pts;
    for (let i = 1; i < p.length; i++) {
      const ax = p[i].x - p[i - 1].x, ay = p[i].y - p[i - 1].y, l2 = ax * ax + ay * ay || 1;
      const f = Math.max(0, Math.min(1, ((q.x - p[i - 1].x) * ax + (q.y - p[i - 1].y) * ay) / l2));
      if (Math.hypot(q.x - p[i - 1].x - ax * f, q.y - p[i - 1].y - ay * f) < o.w / 2 + 3) return true;
    }
    return false;
  });
  // while a step is moving, the end may touch what it is about to cross
  const nearTip = (st, q) => !resting && st.endB && st.pts[st.pts.length - 1].s - q.s < 1.6 * st.w;
  for (const st of list) {
    const p = st.pts;
    for (let i = 1; i < p.length; i++) {
      const d = Math.hypot(p[i].x - p[i - 1].x, p[i].y - p[i - 1].y);
      if (!ok(d < 6, id, `${where}: gap of ${d.toFixed(1)} in a ${st.kind} at (${p[i].x.toFixed(0)}, ${p[i].y.toFixed(0)})`)) break;
    }
    if (st.kind === 'rope' && st.endB && resting) {
      const e = p[p.length - 1];
      ok(e.x > vx - 2 && e.x < vx + vw + 2 && e.y > vy - 2 && e.y < vy + vh + 2, id, `${where}: rope end outside the picture at (${e.x.toFixed(0)}, ${e.y.toFixed(0)})`);
    }
  }
  for (const c of xs) {
    const pos = `(${c.x.toFixed(0)}, ${c.y.toFixed(0)})`;
    const hidden = covered({ x: c.x, y: c.y, z: Math.max(c.za, c.zb) });
    if (!hidden) ok(c.dz >= 0.35, id, `${where}: unclear over/under at ${pos} (heights ${c.za.toFixed(2)} / ${c.zb.toFixed(2)})`);
    ok(c.sin >= 0.3, id, `${where}: crossing at ${pos} is too shallow (${(Math.asin(Math.min(1, c.sin)) * 180 / Math.PI).toFixed(0)}°)`);
    ok(c.x > vx && c.x < vx + vw && c.y > vy && c.y < vy + vh, id, `${where}: crossing at ${pos} outside the picture`);
  }
  // overlaps between rope parts that are not crossings
  const ropes = list.map((st, i) => i).filter((i) => list[i].kind === 'rope');
  const cell = 20, grid = new Map();
  for (const i of ropes) list[i].pts.forEach((q, j) => {
    if (j % 2) return;
    const k = Math.floor(q.x / cell) * 7919 + Math.floor(q.y / cell);
    if (!grid.has(k)) grid.set(k, []);
    grid.get(k).push([i, j]);
  });
  const reported = new Set();
  for (const i of ropes) {
    const A = list[i];
    A.pts.forEach((q, j) => {
      if (j % 2) return;
      const gx = Math.floor(q.x / cell), gy = Math.floor(q.y / cell);
      for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) {
        for (const [i2, j2] of grid.get((gx + dx) * 7919 + gy + dy) || []) {
          if (i2 < i) continue;
          const Bs = list[i2], r = Bs.pts[j2];
          if (i2 === i && Math.abs(r.s - q.s) < 3 * A.w) continue;
          const d = Math.hypot(r.x - q.x, r.y - q.y), lim = 0.72 * (A.w + Bs.w) / 2;
          // parts at clearly different heights (a coil's front and back turns) are drawn in order, so touching is fine
          if (d >= lim || covered(q) || covered(r) || nearTip(A, q) || nearTip(Bs, r) || Math.abs(q.z - r.z) >= 1.2) continue;
          const near = xs.some((c) => ((c.a === i && c.b === i2 && Math.abs(c.sa - q.s) < 3.2 * A.w / Math.max(c.sin, 0.3) && Math.abs(c.sb - r.s) < 3.2 * A.w / Math.max(c.sin, 0.3)) ||
            (c.a === i2 && c.b === i && Math.abs(c.sb - q.s) < 3.2 * A.w / Math.max(c.sin, 0.3) && Math.abs(c.sa - r.s) < 3.2 * A.w / Math.max(c.sin, 0.3))));
          const key = `${Math.round(q.x / 15)},${Math.round(q.y / 15)}`;
          if (!near && !reported.has(key)) {
            reported.add(key);
            ok(false, id, `${where}: rope parts overlap without crossing near (${q.x.toFixed(0)}, ${q.y.toFixed(0)}), ${d.toFixed(1)} apart`);
          }
        }
      }
    });
  }
  // a redrawn stretch must not cover a crossing where that strand is underneath, unless that crossing is drawn later
  const wins = xs.filter((c) => list[c.a].kind === 'rope' && list[c.b].kind === 'rope').map((c) => ({ c, ...Rope.overWindow(list, c) }));
  for (const w of wins) {
    for (const v of wins) {
      if (v === w) continue;
      const under = Rope.topOf(v.c) === 'a' ? { si: v.c.b, s: v.c.sb } : { si: v.c.a, s: v.c.sa };
      if (under.si !== w.si) continue;
      const reach = (list[v.si].w / 2) / Math.max(v.c.sin, 0.3);
      if (under.s > w.a - reach && under.s < w.b + reach && v.z <= w.z) {
        ok(false, id, `${where}: crossing at (${w.c.x.toFixed(0)}, ${w.c.y.toFixed(0)}) is too close to one at (${v.c.x.toFixed(0)}, ${v.c.y.toFixed(0)}) where the same strand goes under`);
      }
    }
  }
  return { list, xs };
}

function invariants(id, fig, closure, expect, label) {
  const { list, xs } = Rope.analyse(fig);
  const j = Rope.jones(list, xs, closure);
  if (!ok(j && j.integral, id, `${label}: closure is not a single knot (are both ends on the outside?)`)) return null;
  if (VERBOSE) console.log(`  ${label}: det ${j.det}, ${j.amphichiral ? 'amphichiral' : 'chiral'}, V = ${j.jones}`);
  if (expect) {
    if (expect.det != null) ok(j.det === expect.det, id, `${label}: determinant ${j.det}, expected ${expect.det}`);
    if (expect.amphichiral != null) ok(j.amphichiral === expect.amphichiral, id, `${label}: expected ${expect.amphichiral ? 'an amphichiral' : 'a chiral'} knot`);
    if (expect.jones) ok(j.jones === expect.jones || j.mirror === expect.jones, id, `${label}: Jones polynomial ${j.jones}, expected ${expect.jones} (or its mirror)`);
  }
  return j;
}

const ids = new Set();
for (const k of KnotsData.KNOTS) {
  if (ONLY && k.id !== ONLY) continue;
  const id = k.id;
  ok(!ids.has(id), id, 'duplicate id');
  ids.add(id);
  const info = KnotsInfo.INFO[id];
  if (!ok(info, id, 'no text in knots-info.js')) continue;
  ok(typeof info.name === 'string' && info.name.length > 3, id, 'no name');
  for (const f of ['summary', 'use', 'avoid', 'strength', 'check', 'untie']) ok(typeof info[f] === 'string' && info[f].length > 10, id, `text field "${f}" missing or too short`);
  ok(Array.isArray(info.mistakes) && info.mistakes.length > 0, id, 'no common mistakes listed');
  ok(info.types.length && info.types.every((t) => TYPES.includes(t)), id, 'bad types');
  ok(info.uses.length && info.uses.every((u) => USES.includes(u)), id, 'bad uses');
  ok([1, 2, 3].includes(info.level), id, 'level must be 1, 2 or 3');
  ok(info.abok === null || Number.isInteger(info.abok), id, 'abok must be a number or null');
  for (const r of info.related || []) ok(KnotsInfo.INFO[r] && KnotsData.KNOTS.some((x) => x.id === r), id, `related knot "${r}" does not exist`);
  if (info.uses.includes('climbing') && !info.types.includes('hitch')) ok(info.safety || id === 'clove-hitch', id, 'climbing knot without the training note (safety: true)');

  let B;
  try { B = Rope.prepare(k.fig, id); } catch (e) { fail(id, e.message); continue; }
  ok(info.steps.length >= B.steps, id, `${B.steps} steps in the figure but ${info.steps.length} lines of step text`);
  ok(info.steps.length <= B.steps + 2, id, `${info.steps.length - B.steps} step text lines without a step`);
  // progress only moves forward, and every step but the finishing ones moves something
  let prev = Rope.progressFor(B, 0);
  for (let s = 1; s < B.steps; s++) {
    const cur = Rope.progressFor(B, s);
    ok(cur.every((v, i) => v >= prev[i] - 0.01), id, `step ${s} moves a rope backwards`);
    ok(cur.some((v, i) => v - prev[i] > 3), id, `step ${s} does not move anything`);
    prev = cur;
  }
  try {
    for (let t = 0; t < B.steps; t += 0.5) frameChecks(id, k.fig, t, B);
  } catch (e) { fail(id, 'frame error: ' + e.stack); continue; }

  const a = Rope.analyse(k.fig);
  if (VERBOSE) console.log(`${id}: ${a.xs.length} crossings, ${B.steps} steps\n  ${a.code}`);
  if (ok(k.code, id, `no expected crossing code; computed:\n    ${a.code}`)) {
    const want = k.code, got = /[+-]/.test(want) ? a.code : strip(a.code);
    ok(got === want, id, `crossing code differs\n    want ${want}\n    got  ${got}`);
  }
  const j = k.closure ? invariants(id, k.fig, k.closure, k.expect, 'closure') : null;
  for (const w of k.wrong || []) {
    const wf = Rope.variant(k.fig, w.flip, id + '-' + w.id);
    for (const n of w.flip) ok(k.fig.ropes.some((r) => r.pts.some((p) => typeof p === 'string' && p.replace(/[+-]$|@.*$/, '') === n)), id, `wrong "${w.id}": no crossing named ${n}`);
    const wa = Rope.analyse(wf);
    ok(wa.code !== a.code, id, `wrong "${w.id}" has the same crossings as the correct knot`);
    for (let t = 0; t < B.steps; t += 1) frameChecks(id + ` (wrong ${w.id})`, wf, t, B);
    if (k.closure) {
      const wj = invariants(id, wf, k.closure, w.expect, `wrong "${w.id}"`);
      if (j && wj && !w.expect) ok(wj.jones !== j.jones || wj.amphichiral !== j.amphichiral, id, `wrong "${w.id}" closes to the same knot type`);
    }
    ok(w.label && w.why, id, `wrong "${w.id}" needs a label and a reason`);
  }
}
if (!ONLY) for (const id of Object.keys(KnotsInfo.INFO)) ok(ids.has(id), id, 'text without a figure in knots-data.js');

console.log(`${fails ? 'FAILED' : 'OK'}: ${checks} checks on ${ids.size} knots, ${fails} failed.`);
process.exit(fails ? 1 : 0);
