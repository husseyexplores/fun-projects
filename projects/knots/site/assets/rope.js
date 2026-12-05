/* Rope geometry, crossing analysis and SVG drawing for the knot pictures (window.Rope, also loads in Node).
 *
 * A knot figure (see knots-data.js) is a viewBox, some objects (posts, rings, ...) and one or two ropes.
 * A rope is a list of control points; a smooth curve (centripetal Catmull-Rom) runs through them.
 *   [x, y]        plain point (height 0)
 *   [x, y, z]     point with a height: z > 0 lies on top, z < 0 underneath
 *   'a+' / 'a-'   the named crossing point a (from fig.x) passed over (+) or under (-)
 *   '|' / '|3'    step marker: the end of the rope has reached this point at the end of the next step
 *                 (or of step 3). Step 0 is the starting pose.
 * Rope kinds:
 *   line     a single strand traced from its start; the working end is the moving tip
 *   bight    a doubled rope: the centre line is traced and drawn as two touching strands joined by a
 *            U-turn (a knot tied "on a bight"); `tail` (index) is where the second leg ends
 *   retrace  `pts` is tied first (one strand, offset to one side), then the end runs round `loop` and
 *            follows the same path back, side by side (figure-eight follow-through, water knot);
 *            `back: [[index, step], ...]` marks steps on the way back, `tail` is where it stops
 * Height decides every crossing: the strand with the larger interpolated z at the crossing is on top.
 * The picture: every strand is drawn once, then at each crossing the upper strand is drawn again over a
 * short stretch with a soft shadow, so the lower strand is visibly broken and shaded there.
 */
(() => {
  'use strict';

  const W = 14;          // rope width in viewBox units
  const STEP = 2.5;      // sample spacing along the curve
  const LAY = 6.5;       // length of one lay band

  const hyp = Math.hypot;

  // ---------- control points ----------
  function parse(tokens, xs, where, autoStart) {
    const pts = [], marks = [];
    let auto = autoStart || 0;
    for (const t of tokens) {
      if (typeof t === 'string') {
        if (t[0] === '|') {
          const n = t.length > 1 ? Number(t.slice(1)) : auto;
          if (!Number.isInteger(n)) throw new Error(`${where}: bad step marker ${t}`);
          if (!pts.length) throw new Error(`${where}: step marker before any point`);
          auto = n + 1;
          marks.push({ i: pts.length - 1, step: n });
          continue;
        }
        // 'a+' over, 'a-' under, 'a@2' explicit height
        const m = /^([A-Za-z][A-Za-z0-9_]*?)(?:([+-])|@(-?\d+(?:\.\d+)?))?$/.exec(t);
        const p = m && xs && xs[m[1]];
        if (!p) throw new Error(`${where}: unknown point ${t}`);
        const z = m[3] != null ? Number(m[3]) : m[2] === '+' ? 1 : m[2] === '-' ? -1 : 0;
        pts.push({ x: p[0], y: p[1], z, name: m[1] });
      } else if (Array.isArray(t) && t.length >= 2) {
        pts.push({ x: t[0], y: t[1], z: t[2] || 0 });
      } else throw new Error(`${where}: bad point ${JSON.stringify(t)}`);
    }
    return { pts, marks };
  }

  // Centripetal Catmull-Rom through pts. pre/post: optional phantom neighbours for the end tangents.
  // Returns samples { x, y, z, u } (u = control index + fraction).
  function spline(pts, pre, post) {
    const n = pts.length, out = [];
    if (n === 1) return [{ x: pts[0].x, y: pts[0].y, z: pts[0].z, u: 0 }];
    const P = (i) => {
      if (i < 0) return pre || { x: 2 * pts[0].x - pts[1].x, y: 2 * pts[0].y - pts[1].y };
      if (i >= n) return post || { x: 2 * pts[n - 1].x - pts[n - 2].x, y: 2 * pts[n - 1].y - pts[n - 2].y };
      return pts[i];
    };
    for (let i = 0; i < n - 1; i++) {
      const p0 = P(i - 1), p1 = P(i), p2 = P(i + 1), p3 = P(i + 2);
      const d01 = Math.max(Math.sqrt(hyp(p1.x - p0.x, p1.y - p0.y)), 1e-3);
      const d12 = Math.max(Math.sqrt(hyp(p2.x - p1.x, p2.y - p1.y)), 1e-3);
      const d23 = Math.max(Math.sqrt(hyp(p3.x - p2.x, p3.y - p2.y)), 1e-3);
      const t0 = 0, t1 = d01, t2 = t1 + d12, t3 = t2 + d23;
      const len = hyp(p2.x - p1.x, p2.y - p1.y);
      const k = Math.max(2, Math.ceil(len / (STEP * 0.8)));
      for (let j = 0; j < k; j++) {
        const f = j / k, t = t1 + (t2 - t1) * f;
        const L = (a, b, ta, tb) => {
          const w = (t - ta) / (tb - ta);
          return { x: a.x + (b.x - a.x) * w, y: a.y + (b.y - a.y) * w };
        };
        const A1 = L(p0, p1, t0, t1), A2 = L(p1, p2, t1, t2), A3 = L(p2, p3, t2, t3);
        const B1 = L(A1, A2, t0, t2), B2 = L(A2, A3, t1, t3);
        const C = L(B1, B2, t1, t2);
        out.push({ x: C.x, y: C.y, z: p1.z + (p2.z - p1.z) * f, u: i + f });
      }
    }
    const last = pts[n - 1];
    out.push({ x: last.x, y: last.y, z: last.z, u: n - 1 });
    return out;
  }

  function arcs(pts) {
    let s = 0;
    pts[0].s = 0;
    for (let i = 1; i < pts.length; i++) {
      s += hyp(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y);
      pts[i].s = s;
    }
    return pts;
  }

  // Point at arc length s (clamped), interpolated.
  function at(pts, s) {
    if (s <= 0) return { ...pts[0], i: 0 };
    const n = pts.length;
    if (s >= pts[n - 1].s) return { ...pts[n - 1], i: n - 1 };
    let lo = 0, hi = n - 1;
    while (hi - lo > 1) { const m = (lo + hi) >> 1; if (pts[m].s <= s) lo = m; else hi = m; }
    const a = pts[lo], b = pts[hi], f = (s - a.s) / ((b.s - a.s) || 1);
    return { x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f, z: a.z + (b.z - a.z) * f, s, i: lo };
  }

  // Sub-polyline between arc lengths a and b (a < b).
  function cut(pts, a, b) {
    const n = pts.length;
    a = Math.max(0, a); b = Math.min(pts[n - 1].s, b);
    if (b <= a) return [];
    const out = [at(pts, a)];
    for (let i = 0; i < n; i++) if (pts[i].s > a && pts[i].s < b) out.push(pts[i]);
    out.push(at(pts, b));
    return out;
  }

  function tangent(pts, i) {
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)];
    const l = hyp(b.x - a.x, b.y - a.y) || 1;
    return { x: (b.x - a.x) / l, y: (b.y - a.y) / l };
  }

  // Parallel copy at distance d (positive = to the left of the direction of travel on screen).
  function offset(pts, d) {
    return pts.map((p, i) => {
      const t = tangent(pts, i);
      return { x: p.x + t.y * d, y: p.y - t.x * d, z: p.z, u: p.u };
    });
  }

  // Arc length on a sampled path where control index u is reached.
  function arcAtU(pts, u) {
    for (let i = 0; i < pts.length; i++) {
      if (pts[i].u >= u - 1e-9) {
        if (i === 0) return 0;
        const a = pts[i - 1], b = pts[i], f = (u - a.u) / ((b.u - a.u) || 1);
        return a.s + (b.s - a.s) * f;
      }
    }
    return pts[pts.length - 1].s;
  }

  // ---------- one rope: its full path and where it is at each step ----------
  function buildRope(rope, xs, where, built) {
    const w = rope.w || W, h = w / 2 + 0.3;
    const kind = rope.bight ? 'bight' : rope.retrace ? 'retrace' : 'line';
    const main = parse(rope.pts, xs, where);
    let centre = arcs(spline(main.pts));
    const marks = main.marks.map((m) => ({ step: m.step, s: arcAtU(centre, m.i) }));
    let path = centre, tailS = 0, splitS = null;
    if (rope.follow) {
      // lead-in points, then alongside another rope's path (touching it), optionally reversed
      const F = rope.follow, other = built[F.rope];
      if (!other) throw new Error(`${where}: follows a rope that is not built yet`);
      const d = (other.w + w) / 2 + 0.3;
      const off = offset(other.centre, (F.side || 1) * d);
      const lo = Math.min(F.from, F.to), hi = Math.max(F.from, F.to);
      const part = off.filter((q) => q.u >= lo && q.u <= hi);
      if (F.from > F.to) part.reverse();
      const t0 = tangent(part, 0);
      const leadS = spline([...main.pts, { x: part[0].x, y: part[0].y, z: part[0].z }], null,
        { x: part[0].x + t0.x * 20, y: part[0].y + t0.y * 20 });
      let tailPart = [];
      if (F.after && F.after.length) {
        const ap = parse(F.after, xs, where + ' after').pts;
        const e = part[part.length - 1], te = tangent(part, part.length - 1);
        tailPart = spline([{ x: e.x, y: e.y, z: e.z }, ...ap], { x: e.x - te.x * 20, y: e.y - te.y * 20 }).slice(1);
      }
      path = arcs([...leadS.map((q) => ({ ...q })), ...part.slice(1).map((q) => ({ ...q, u: null, fu: q.u })), ...tailPart.map((q) => ({ ...q, u: null }))]);
      for (const m of marks) m.s = arcAtU(path, main.marks[marks.indexOf(m)].i);
      const n0 = leadS.length;
      for (const [u, step] of F.back || []) {
        let k = n0;
        while (k < path.length - 1 && path[k].fu != null && (F.from > F.to ? path[k].fu > u : path[k].fu < u)) k++;
        marks.push({ step, s: path[k].s });
      }
      centre = path;
    } else if (kind === 'retrace') {
      const first = offset(centre, -h), back = offset(centre, h);
      const tailU = rope.tail == null ? 0 : rope.tail;
      const lp = parse(rope.loop || [], xs, where + ' loop', main.marks.length ? Math.max(...main.marks.map((m) => m.step)) + 1 : 0);
      const fEnd = first[first.length - 1], bEnd = back[back.length - 1];
      const tEnd = tangent(first, first.length - 1);
      const loopPts = [{ x: fEnd.x, y: fEnd.y, z: fEnd.z }, ...lp.pts, { x: bEnd.x, y: bEnd.y, z: bEnd.z }];
      const tB = tangent(back, back.length - 1);
      const loopS = spline(loopPts, { x: fEnd.x - tEnd.x * 20, y: fEnd.y - tEnd.y * 20 }, { x: bEnd.x - tB.x * 20, y: bEnd.y - tB.y * 20 });
      const backPart = back.filter((p) => p.u >= tailU).reverse();
      path = arcs([...first.map((p) => ({ ...p })), ...loopS.slice(1).map((p) => ({ ...p, u: null })), ...backPart.slice(1).map((p) => ({ ...p }))]);
      // re-map marks: main marks are on the first pass (same u), loop marks after it, back marks on the way back
      const nFirst = first.length;
      const firstS = path[nFirst - 1].s;
      for (const m of marks) m.s = arcAtU(path.slice(0, nFirst), main.marks[marks.indexOf(m)].i);
      for (const m of lp.marks) {
        const local = arcs(loopS.map((p) => ({ ...p })));
        marks.push({ step: m.step, s: firstS + arcAtU(local, m.i + 1) });
      }
      const backStart = nFirst - 1 + loopS.length - 1;
      for (const [u, step] of rope.back || []) {
        let k = backStart + 1;
        while (k < path.length - 1 && (path[k].u == null || path[k].u > u)) k++;
        marks.push({ step, s: path[k].s });
      }
      tailS = 0;
    } else if (kind === 'bight') {
      tailS = rope.tail == null ? 0 : arcAtU(centre, rope.tail);
    }
    if (rope.split != null) splitS = arcAtU(kind === 'retrace' ? path : centre, rope.split);
    marks.sort((a, b) => a.step - b.step || a.s - b.s);
    return { rope, kind, w, h, path, centre, marks, tailS, splitS, color: rope.color || 'a', work: rope.work || 'b' };
  }

  // Arc length reached by a rope at step k (marks hold; before its first mark a rope is fully shown
  // only if it has no marks at all).
  function progressAt(R, k) {
    const end = R.path[R.path.length - 1].s;
    if (!R.marks.length) return end;
    let s = null;
    for (const m of R.marks) if (m.step <= k) s = m.s;
    if (s == null) {
      // before this rope's first mark: hidden if it enters later (`enter`), else in its starting pose
      s = R.rope.enter ? 0 : R.marks[0].s;
    }
    return Math.min(s, end);
  }

  // Visible strand of a rope at arc progress p. Returns { pts, ends: [startWhipped, endWhipped], colors }.
  function strandOf(R, p, opts) {
    let pts, colors = [];
    const ca = R.color, cb = R.work;
    if (R.kind === 'bight') {
      const c = cut(R.path, 0, Math.max(p, 1));
      // legs touch (distance h from the centre line); with `spread: [u, r]` they open into a loop after u
      let dist = () => R.h;
      if (R.rope.spread) {
        const s0 = arcAtU(R.path, R.rope.spread[0]), s1 = R.path[R.path.length - 1].s, rr = R.rope.spread[1];
        dist = (sv) => sv <= s0 ? R.h : R.h + (rr - R.h) * Math.sin(Math.min(1, (sv - s0) / (s1 - s0)) * Math.PI / 2);
      }
      const offv = (sign) => c.map((q, i) => { const t = tangent(c, i), dd = dist(q.s) * sign; return { x: q.x + t.y * dd, y: q.y - t.x * dd, z: q.z }; });
      const a = offv(-1), b = offv(1);
      const e = c[c.length - 1], t = tangent(c, c.length - 1), rc = dist(e.s);
      const cap = [], nc = Math.max(16, Math.ceil(rc * Math.PI * 1.3 / 2.5));
      for (let j = 1; j < nc; j++) {
        const ang = Math.PI * j / nc;
        // from the -h side round the front to the +h side
        const nx = t.y, ny = -t.x; // left normal
        const dx = -nx * Math.cos(ang) * rc + t.x * Math.sin(ang) * rc * (rc > R.h * 1.5 ? 1.25 : 1);
        const dy = -ny * Math.cos(ang) * rc + t.y * Math.sin(ang) * rc * (rc > R.h * 1.5 ? 1.25 : 1);
        cap.push({ x: e.x + dx, y: e.y + dy, z: e.z });
      }
      const bTail = b.filter((_, i) => c[i].s >= R.tailS - 1e-6).reverse();
      pts = arcs([...a.map((q) => ({ x: q.x, y: q.y, z: q.z })), ...cap, ...bTail.map((q) => ({ x: q.x, y: q.y, z: q.z }))]);
      const total = pts[pts.length - 1].s;
      const split = R.splitS != null ? Math.min(R.splitS, pts[a.length - 1].s) : null;
      colors = split != null ? [[0, split, ca], [split, total, cb]] : [[0, total, ca]];
      return { pts, colors, endA: R.rope.startEnd || false, endB: R.tailS > 0, w: R.w, rope: R };
    }
    pts = cut(R.path, 0, Math.max(p, 1)).map((q) => ({ x: q.x, y: q.y, z: q.z }));
    arcs(pts);
    const total = pts[pts.length - 1].s;
    if (R.splitS != null && R.splitS < total) colors = [[0, R.splitS, ca], [R.splitS, total, cb]];
    else colors = [[0, total, ca]];
    return { pts, colors, endA: R.rope.startEnd || false, endB: true, w: R.w, rope: R };
  }

  // ---------- objects ----------
  function objectStrand(o) {
    if (o.type === 'post' || o.type === 'bar' || o.type === 'horn') {
      const [x1, y1] = o.from, [x2, y2] = o.to;
      const n = Math.max(2, Math.ceil(hyp(x2 - x1, y2 - y1) / 4));
      const pts = [];
      for (let i = 0; i <= n; i++) pts.push({ x: x1 + (x2 - x1) * i / n, y: y1 + (y2 - y1) * i / n, z: o.z || 0 });
      return { pts: arcs(pts), w: o.w || 34, obj: o, closed: false };
    }
    if (o.type === 'ring') {
      const [cx, cy] = o.c, r = o.r, ry = o.ry || r;
      const n = Math.max(24, Math.ceil(2 * Math.PI * r / 3));
      const pts = [];
      for (let i = 0; i <= n; i++) {
        const a = (o.start || 0) + 2 * Math.PI * i / n;
        pts.push({ x: cx + Math.cos(a) * r, y: cy + Math.sin(a) * ry, z: o.z || 0 });
      }
      return { pts: arcs(pts), w: o.w || 7, obj: o, closed: true };
    }
    return null; // decoration only
  }

  // ---------- figure at a step ----------
  // Builds every rope once (cached on the figure).
  function prepare(fig, where) {
    if (fig._built) return fig._built;
    const ropes = [];
    fig.ropes.forEach((r, i) => ropes.push(buildRope(r, fig.x || {}, `${where} rope ${i + 1}`, ropes)));
    let steps = 0;
    for (const R of ropes) for (const m of R.marks) steps = Math.max(steps, m.step + 1);
    fig._built = { ropes, steps: Math.max(steps, 1) };
    return fig._built;
  }

  // Arc progress of every rope at a fractional step position t (0 .. steps-1), eased within each step.
  function progressFor(B, t) {
    const k = Math.floor(t), f = t - k;
    return B.ropes.map((R) => {
      const a = progressAt(R, k), b = progressAt(R, Math.min(k + 1, B.steps - 1));
      const e = f <= 0 ? 0 : f >= 1 ? 1 : f * f * (3 - 2 * f);
      return a + (b - a) * e;
    });
  }

  // All strands (ropes then objects) for a figure at fractional step t.
  // view: { mirror, back } flips x (mirror) and also swaps over/under (back).
  function strands(fig, t, view) {
    const B = prepare(fig, fig.id || 'figure');
    const prog = progressFor(B, t == null ? B.steps - 1 : t);
    const [vx, , vw] = fig.view;
    const flip = view && (view.mirror || view.back);
    const zs = view && view.back ? -1 : 1;
    const tf = (pts) => pts.map((p) => ({ ...p, x: flip ? 2 * vx + vw - p.x : p.x, z: p.z * zs }));
    const out = [];
    B.ropes.forEach((R, i) => {
      if (prog[i] < 2) return;
      const st = strandOf(R, prog[i]);
      st.pts = arcs(tf(st.pts));
      st.kind = 'rope';
      st.index = i;
      st.progress = prog[i];
      out.push(st);
    });
    for (const o of fig.objects || []) {
      const st = objectStrand(o);
      if (!st) continue;
      st.pts = arcs(tf(st.pts));
      st.kind = 'object';
      out.push(st);
    }
    return out;
  }

  // ---------- crossings ----------
  function segX(a, b, c, d) {
    const r = { x: b.x - a.x, y: b.y - a.y }, q = { x: d.x - c.x, y: d.y - c.y };
    const den = r.x * q.y - r.y * q.x;
    if (Math.abs(den) < 1e-9) return null;
    const t = ((c.x - a.x) * q.y - (c.y - a.y) * q.x) / den;
    const u = ((c.x - a.x) * r.y - (c.y - a.y) * r.x) / den;
    if (t < 0 || t >= 1 || u < 0 || u >= 1) return null;
    return { t, u };
  }

  // Every place two strands cross. For the same strand, parts closer than 2 rope widths along the
  // rope are ignored (a sharp bend can't cross itself).
  function crossings(list) {
    const cell = 24, grid = new Map(), out = [];
    const key = (gx, gy) => gx * 100003 + gy;
    list.forEach((st, si) => {
      const p = st.pts;
      for (let i = 0; i < p.length - 1; i++) {
        const x0 = Math.min(p[i].x, p[i + 1].x), x1 = Math.max(p[i].x, p[i + 1].x);
        const y0 = Math.min(p[i].y, p[i + 1].y), y1 = Math.max(p[i].y, p[i + 1].y);
        for (let gx = Math.floor(x0 / cell); gx <= Math.floor(x1 / cell); gx++) {
          for (let gy = Math.floor(y0 / cell); gy <= Math.floor(y1 / cell); gy++) {
            const k = key(gx, gy);
            if (!grid.has(k)) grid.set(k, []);
            grid.get(k).push(si, i);
          }
        }
      }
    });
    const seen = new Set();
    for (const arr of grid.values()) {
      for (let a = 0; a < arr.length; a += 2) {
        for (let b = a + 2; b < arr.length; b += 2) {
          let s1 = arr[a], i1 = arr[a + 1], s2 = arr[b], i2 = arr[b + 1];
          if (s1 > s2 || (s1 === s2 && i1 > i2)) { [s1, s2] = [s2, s1]; [i1, i2] = [i2, i1]; }
          const id = s1 + ':' + i1 + ':' + s2 + ':' + i2;
          if (seen.has(id)) continue;
          seen.add(id);
          const A = list[s1].pts, Bp = list[s2].pts;
          if (s1 === s2) {
            if (Math.abs(A[i1].s - A[i2].s) < 2 * list[s1].w) continue;
            if (list[s1].closed) continue;
          }
          const r = segX(A[i1], A[i1 + 1], Bp[i2], Bp[i2 + 1]);
          if (!r) continue;
          const pa = A[i1], pb = Bp[i2];
          const sa = pa.s + (A[i1 + 1].s - pa.s) * r.t, sb = pb.s + (Bp[i2 + 1].s - pb.s) * r.u;
          const za = pa.z + (A[i1 + 1].z - pa.z) * r.t, zb = pb.z + (Bp[i2 + 1].z - pb.z) * r.u;
          const da = { x: A[i1 + 1].x - pa.x, y: A[i1 + 1].y - pa.y }, db = { x: Bp[i2 + 1].x - pb.x, y: Bp[i2 + 1].y - pb.y };
          const la = hyp(da.x, da.y) || 1, lb = hyp(db.x, db.y) || 1;
          const sin = Math.abs(da.x * db.y - da.y * db.x) / (la * lb);
          const aOver = za >= zb;
          const o = aOver ? da : db, u = aOver ? db : da;
          // sign: + when, looking along the upper strand, the lower one passes from right to left (y is down)
          const sign = -(o.x * u.y - o.y * u.x) > 0 ? 1 : -1;
          out.push({
            x: pa.x + da.x * r.t, y: pa.y + da.y * r.t,
            a: s1, sa, za, b: s2, sb, zb, over: aOver ? s1 : s2, dz: Math.abs(za - zb), sin, sign,
          });
        }
      }
    }
    // the same crossing found twice (exactly on a sample point): keep one
    const keep = [];
    for (const c of out) {
      if (!keep.some((k) => k.a === c.a && k.b === c.b && Math.abs(k.sa - c.sa) < 1.5 && Math.abs(k.sb - c.sb) < 1.5)) keep.push(c);
    }
    return keep;
  }

  // Gauss code: each strand in order, its crossings along it as O/U + label (+ sign for rope-rope
  // crossings). Labels count up in order of first meeting. Strands are joined with " / ".
  function gauss(list, xs, opts) {
    const visits = [];
    xs.forEach((c, ci) => {
      const top = topOf(c);
      visits.push({ st: c.a, s: c.sa, ci, over: top === 'a' });
      visits.push({ st: c.b, s: c.sb, ci, over: top === 'b' });
    });
    const label = new Map();
    let next = 1;
    const parts = [];
    const signs = !(opts && opts.noSigns);
    list.forEach((st, si) => {
      const v = visits.filter((q) => q.st === si).sort((p, q) => p.s - q.s);
      const tok = v.map((q) => {
        if (!label.has(q.ci)) label.set(q.ci, next++);
        const c = xs[q.ci];
        const objX = list[c.a].kind === 'object' || list[c.b].kind === 'object';
        return (q.over ? 'O' : 'U') + label.get(q.ci) + (signs && !objX ? (c.sign > 0 ? '+' : '-') : '');
      });
      if (st.kind === 'object' && !tok.length) return;
      parts.push(tok.join(' '));
    });
    return parts.join(' / ');
  }

  // Fix over/under for self crossings: `over` holds the strand index, which is ambiguous for a strand
  // crossing itself, so keep which visit (by arc) is on top.
  function topOf(c) {
    if (c.a !== c.b) return c.over === c.a ? 'a' : 'b';
    return c.za >= c.zb ? 'a' : 'b';
  }

  // ---------- knot invariants (for the checks) ----------
  // Closes the given ropes into one loop (rope order, '<' = run backwards), keeping only crossings
  // between those ropes, and returns the visits in order: [{ ci, over }].
  function closedVisits(list, xs, order) {
    const seq = [];
    for (const item of order) {
      const back = item.endsWith('<');
      const si = Number(back ? item.slice(0, -1) : item);
      const v = [];
      xs.forEach((c, ci) => {
        const inSet = (k) => order.some((o) => Number(o.replace('<', '')) === k);
        if (!inSet(c.a) || !inSet(c.b)) return;
        const top = topOf(c);
        if (c.a === si) v.push({ s: c.sa, ci, over: top === 'a' });
        if (c.b === si) v.push({ s: c.sb, ci, over: top === 'b' });
      });
      v.sort((p, q) => p.s - q.s);
      if (back) v.reverse();
      seq.push(...v);
    }
    return seq;
  }

  // Kauffman bracket → normalised (writhe-corrected) polynomial in A, as a Map exponent → coefficient.
  function bracket(list, xs, order) {
    const seq = closedVisits(list, xs, order);
    const n = seq.length / 2;
    if (!n) return { poly: new Map([[0, 1]]), n: 0, writhe: 0 };
    if (n > 18) return null;
    // edges: edge k runs from visit k to visit k+1 (cyclic)
    const byC = new Map();
    seq.forEach((v, k) => {
      if (!byC.has(v.ci)) byC.set(v.ci, {});
      const e = byC.get(v.ci);
      const inE = (k - 1 + seq.length) % seq.length, outE = k;
      if (v.over) { e.oi = inE; e.oo = outE; } else { e.ui = inE; e.uo = outE; }
      if (v.over) e.k = k;
    });
    // sign must follow the closed loop's direction: reversed ropes flip their direction
    const dir = new Map();
    for (const item of order) dir.set(Number(item.replace('<', '')), item.endsWith('<') ? -1 : 1);
    let writhe = 0;
    const X = [];
    for (const [ci, e] of byC) {
      const c = xs[ci];
      const sgn = c.sign * dir.get(c.a) * dir.get(c.b);
      writhe += sgn;
      // PD: positive [ui, oo, uo, oi], negative [ui, oi, uo, oo]
      X.push(sgn > 0 ? [e.ui, e.oo, e.uo, e.oi] : [e.ui, e.oi, e.uo, e.oo]);
    }
    const m = seq.length;
    const poly = new Map();
    const add = (p, e, c) => p.set(e, (p.get(e) || 0) + c);
    const parent = new Int32Array(m);
    const find = (a) => { while (parent[a] !== a) { parent[a] = parent[parent[a]]; a = parent[a]; } return a; };
    for (let state = 0; state < (1 << n); state++) {
      for (let i = 0; i < m; i++) parent[i] = i;
      let na = 0;
      for (let j = 0; j < n; j++) {
        const [a, b, c, d] = X[j];
        const uni = (p, q) => { parent[find(p)] = find(q); };
        if (state & (1 << j)) { uni(a, b); uni(c, d); na++; } else { uni(a, d); uni(b, c); }
      }
      let loops = 0;
      for (let i = 0; i < m; i++) if (find(i) === i) loops++;
      // A^(na - nb) * d^(loops-1), d = -A^2 - A^-2
      let p = new Map([[na - (n - na), 1]]);
      for (let l = 1; l < loops; l++) {
        const q = new Map();
        for (const [e, c] of p) { add(q, e + 2, -c); add(q, e - 2, -c); }
        p = q;
      }
      for (const [e, c] of p) add(poly, e, c);
    }
    // multiply by (-A^3)^(-writhe)
    const norm = new Map();
    const sgn = writhe % 2 === 0 ? 1 : -1;
    for (const [e, c] of poly) if (c) norm.set(e - 3 * writhe, c * sgn);
    return { poly: norm, n, writhe };
  }

  // Jones polynomial V(t) (t = A^-4) as a string like "-t^-4 + t^-3 + t^-1", and the determinant |V(-1)|.
  function jones(list, xs, order) {
    const b = bracket(list, xs, order);
    if (!b) return null;
    const terms = [...b.poly].filter(([, c]) => c).map(([e, c]) => [-e / 4, c]).sort((p, q) => p[0] - q[0]);
    const fmt = (ts) => ts.map(([e, c], i) => {
      const mag = Math.abs(c), sgn = c < 0 ? '-' : i ? '+' : '';
      const v = e === 0 ? '1' : 't' + (e === 1 ? '' : '^' + e);
      return (i ? ' ' + sgn + ' ' : sgn) + (mag === 1 && e !== 0 ? '' : mag) + (e === 0 ? '' : v);
    }).join('');
    let det = 0;
    for (const [e, c] of terms) det += c * (Math.abs(e) % 2 === 0 ? 1 : -1);
    const mirror = terms.map(([e, c]) => [-e, c]).sort((p, q) => p[0] - q[0]);
    const s1 = fmt(terms), s2 = fmt(mirror);
    return { jones: s1, mirror: s2, det: Math.abs(det), amphichiral: s1 === s2, n: b.n, writhe: b.writhe, integral: terms.every(([e]) => Number.isInteger(e)) };
  }

  // ---------- drawing ----------
  const f1 = (v) => Math.round(v * 10) / 10;
  function dOf(pts) {
    if (pts.length < 2) return '';
    let d = 'M' + f1(pts[0].x) + ' ' + f1(pts[0].y);
    for (let i = 1; i < pts.length; i++) d += 'L' + f1(pts[i].x) + ' ' + f1(pts[i].y);
    return d;
  }

  // Copy of a polyline shifted sideways by k(n) * d, where n is the left normal at each point.
  function shifted(p, f) {
    return p.map((q, i) => {
      const t = tangent(p, i), nx = t.y, ny = -t.x, k = f(nx, ny);
      return { x: q.x + nx * k, y: q.y + ny * k };
    });
  }

  // A stretch [a, b] of a rope strand, in its colours: dark edge, body, three twisted strands
  // (dashes offset across the rope so they run diagonally), and a highlight on the side facing up.
  function ropePiece(st, a, b, shadow) {
    let out = '';
    if (shadow) {
      const p = cut(st.pts, a, b);
      out += `<path class="sh" d="${dOf(p)}" style="stroke-width:${f1(st.w + 7)}"/>`;
    }
    const w = st.w, P = LAY;
    for (const [c0, c1, col] of st.colors) {
      const lo = Math.max(a, c0), hi = Math.min(b, c1);
      if (hi - lo < 0.3) continue;
      const p = cut(st.pts, lo, hi), d = dOf(p);
      if (st.rope && st.rope.rope.look === 'tape') {
        // flat webbing: body plus woven edge lines
        const e1 = shifted(p, () => w * 0.3), e2 = shifted(p, () => -w * 0.3);
        out += `<g class="r-${col} tape"><path class="ol" d="${d}" style="stroke-width:${w}"/>` +
          `<path class="bd" d="${d}" style="stroke-width:${f1(w - 2.4)}"/>` +
          `<path class="ly" d="${dOf(e1)}" style="stroke-width:1.4"/><path class="ly" d="${dOf(e2)}" style="stroke-width:1.4"/>` +
          `<path class="tw" d="${d}" style="stroke-width:${f1(w - 6)};stroke-dashoffset:${f1(-lo)}"/></g>`;
        continue;
      }
      let lay = '';
      for (let k = -1; k <= 1; k++) {
        const q = k ? shifted(p, () => k * w * 0.27) : p;
        lay += `<path class="ly" d="${dOf(q)}" style="stroke-width:${f1(w * 0.26)};stroke-dasharray:${f1(P * 0.42)} ${f1(P * 0.58)};stroke-dashoffset:${f1(-lo + (k + 1) * P / 3)}"/>`;
      }
      const hl = shifted(p, (nx, ny) => -ny * w * 0.2);
      out += `<g class="r-${col}"><path class="ol" d="${d}" style="stroke-width:${w}"/>` +
        `<path class="bd" d="${d}" style="stroke-width:${f1(w - 2.6)}"/>${lay}` +
        `<path class="hl" d="${dOf(hl)}" style="stroke-width:${f1(w * 0.2)}"/></g>`;
    }
    // whipped ends inside this stretch
    const total = st.pts[st.pts.length - 1].s;
    if (st.endB && b >= total - 0.01 && total > 8) out += whip(st, total - 6, total);
    if (st.endA && a <= 0.01 && total > 8) out += whip(st, 0, 6);
    return out;
  }

  function whip(st, a, b) {
    const p = cut(st.pts, a, b);
    return `<path class="wp" d="${dOf(p)}" style="stroke-width:${f1(st.w - 1)}"/>`;
  }

  function objectPiece(st, a, b, shadow) {
    const o = st.obj, cls = o.look || (o.type === 'ring' || o.type === 'bar' ? 'metal' : 'wood');
    const p = cut(st.pts, a, b), d = dOf(p), w = st.w;
    let out = '';
    void shadow;
    const cap = o.type === 'horn' ? 'round' : 'butt';
    out += `<g class="o-${cls}" style="stroke-linecap:${cap}"><path class="ol" d="${d}" style="stroke-width:${f1(w)}"/>` +
      `<path class="bd" d="${d}" style="stroke-width:${f1(w - 3)}"/>` +
      `<path class="hl" d="${d}" style="stroke-width:${f1(w * 0.22)};transform:translate(${f1(-w * 0.18)}px,${f1(-w * 0.12)}px)"/></g>`;
    return out;
  }

  function piece(st, a, b, shadow) {
    return st.kind === 'object' ? objectPiece(st, a, b, shadow) : ropePiece(st, a, b, shadow);
  }

  // Window along the upper strand that must be redrawn at crossing c.
  function overWindow(list, c) {
    const top = topOf(c);
    const si = top === 'a' ? c.a : c.b, s = top === 'a' ? c.sa : c.sb;
    const under = list[top === 'a' ? c.b : c.a];
    const over = list[si];
    const sin = Math.max(c.sin, 0.3), cos = Math.sqrt(1 - sin * sin);
    const L = (under.w / 2 + 1.5) / sin + (over.w / 2) * cos / sin + 2;
    return { si, a: s - L, b: s + L, z: top === 'a' ? c.za : c.zb };
  }

  function decoration(o, view, fig) {
    const [vx, , vw] = fig.view;
    const X = (x) => (view && (view.mirror || view.back) ? 2 * vx + vw - x : x);
    if (o.type === 'cleat') {
      const [cx, cy] = o.c, L = o.len || 120;
      return `<g class="cleat-base"><rect x="${f1(X(cx) - L * 0.22)}" y="${f1(cy - 15)}" width="${f1(L * 0.44)}" height="30" rx="8"/>` +
        `<circle cx="${f1(X(cx) - L * 0.12)}" cy="${f1(cy)}" r="3.2"/><circle cx="${f1(X(cx) + L * 0.12)}" cy="${f1(cy)}" r="3.2"/></g>`;
    }
    if (o.type === 'hook') {
      // shank from the eye down, bend and point (no crossings: drawn under the rope)
      const [ex, ey] = o.eye;
      const L = o.len || 120, r = o.r || 26;
      const x = X(ex), sx = view && (view.mirror || view.back) ? -1 : 1;
      const y0 = ey + 9, y1 = ey + L;
      const d = `M${f1(x)} ${f1(y0)}L${f1(x)} ${f1(y1)}A${r} ${r} 0 0 ${sx > 0 ? 0 : 1} ${f1(x + sx * 2 * r)} ${f1(y1)}L${f1(x + sx * 2 * r)} ${f1(y1 - 34)}`;
      return `<g class="o-metal hook"><path class="ol" d="${d}" style="stroke-width:7"/><path class="bd" d="${d}" style="stroke-width:4"/>` +
        `<path class="bd" d="M${f1(x + sx * 2 * r)} ${f1(y1 - 34)}l${-sx * 7} 9" style="stroke-width:4"/></g>`;
    }
    if (o.type === 'ground') {
      const [x1, y1] = o.from, [x2] = o.to;
      return `<rect class="ground" x="${f1(Math.min(X(x1), X(x2)))}" y="${f1(y1)}" width="${f1(Math.abs(x2 - x1))}" height="${o.h || 40}"/>`;
    }
    return '';
  }

  // Full SVG markup for a figure at fractional step t.
  // opts: { view: {mirror, back}, labels: bool, ghost: bool, cls }
  function render(fig, t, opts) {
    opts = opts || {};
    const B = prepare(fig, fig.id || 'figure');
    if (t == null) t = B.steps - 1;
    const list = strands(fig, t, opts.view);
    const xs = crossings(list);
    let below = '', base = '', over = '', top = '';
    for (const o of fig.objects || []) if (!objectStrand(o)) below += decoration(o, opts.view, fig);
    const hasObj = list.some((st) => st.kind === 'object');
    const ropes = list.filter((st) => st.kind === 'rope'), objs = list.filter((st) => st.kind === 'object');
    // With objects (posts, rings at height 0): rope runs below 0 are drawn first, then the objects,
    // then the rest of the rope; crossings are redrawn in the layer of their upper strand.
    const runs = (st, back) => {
      const out = [], p = st.pts;
      let start = null;
      for (let i = 0; i < p.length; i++) {
        const isBack = p[i].z < 0;
        if (isBack === back && start == null) start = i;
        if ((isBack !== back || i === p.length - 1) && start != null) {
          const end = isBack !== back ? i : i;
          // cut at the interpolated z = 0 points
          const zc = (j) => (j <= 0 || j >= p.length ? null : p[j - 1].s + (p[j].s - p[j - 1].s) * (p[j - 1].z / ((p[j - 1].z - p[j].z) || 1)));
          const a = start === 0 ? 0 : zc(start), b = isBack !== back ? zc(end) : p[p.length - 1].s;
          if (b - a > 0.2) out.push([Math.max(0, a - 0.6), Math.min(p[p.length - 1].s, b + 0.6)]);
          start = null;
        }
      }
      return out;
    };
    const rxs = xs.filter((c) => list[c.a].kind === 'rope' && list[c.b].kind === 'rope');
    const wins = rxs.map((c) => overWindow(list, c)).sort((p, q) => p.z - q.z);
    const drawWin = (wdw) => {
      const st = list[wdw.si];
      if (st.closed) {
        const total = st.pts[st.pts.length - 1].s;
        if (wdw.a < 0) return piece(st, total + wdw.a, total, true) + piece(st, 0, wdw.b, true);
        if (wdw.b > total) return piece(st, wdw.a, total, true) + piece(st, 0, wdw.b - total, true);
      }
      return piece(st, wdw.a, wdw.b, true);
    };
    if (hasObj || ropes.some((st) => st.pts.some((q) => q.z < 0))) {
      for (const st of ropes) for (const [a, b] of runs(st, true)) base += piece(st, a, b, false);
      for (const wdw of wins) if (wdw.z < 0) base += drawWin(wdw);
      for (const st of objs) base += piece(st, 0, st.pts[st.pts.length - 1].s, false);
      for (const st of ropes) for (const [a, b] of runs(st, false)) base += piece(st, a, b, false);
      for (const wdw of wins) if (wdw.z >= 0) over += drawWin(wdw);
    } else {
      for (const st of ropes) base += piece(st, 0, st.pts[st.pts.length - 1].s, false);
      for (const wdw of wins) over += drawWin(wdw);
    }
    if (opts.ghost && opts.ghostTo != null) top += ghost(fig, list, t, opts);
    if (opts.labels) top += labels(fig, list, opts);
    const [vx, vy, vw, vh] = fig.view;
    return `<svg class="knot-svg ${opts.cls || ''}" viewBox="${vx} ${vy} ${vw} ${vh}" role="img" aria-label="${esc(opts.alt || '')}">` +
      `<g class="below">${below}</g><g class="base">${base}</g><g class="over">${over}</g><g class="top">${top}</g></svg>`;
  }

  // Dashed preview of where the working end goes during the coming step.
  function ghost(fig, list, t, opts) {
    const B = prepare(fig, fig.id || 'figure');
    const to = opts.ghostTo;
    let out = '';
    B.ropes.forEach((R, i) => {
      const s0 = progressFor(B, t)[i], s1 = progressAt(R, to);
      if (s1 - s0 < 4) return;
      let p = cut(R.path, s0, s1);
      const [vx, , vw] = fig.view;
      const flip = opts.view && (opts.view.mirror || opts.view.back);
      if (flip) p = p.map((q) => ({ ...q, x: 2 * vx + vw - q.x }));
      if (p.length < 2) return;
      const e = p[p.length - 1], tn = tangent(p, p.length - 1);
      const ax = e.x - tn.x * 9, ay = e.y - tn.y * 9;
      out += `<path class="ghost" d="${dOf(p)}"/>` +
        `<path class="ghost-head" d="M${f1(ax + tn.y * 5)} ${f1(ay - tn.x * 5)}L${f1(e.x)} ${f1(e.y)}L${f1(ax - tn.y * 5)} ${f1(ay + tn.x * 5)}"/>`;
    });
    return out;
  }

  function esc(s) { return String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]); }

  // "Standing part" / "Working end" labels (or the rope's own names).
  function labels(fig, list, opts) {
    const [vx, vy, vw, vh] = fig.view;
    let out = '';
    const fs = Math.max(9, Math.min(13, vw / 27));
    const boxes = [];
    const put = (x, y, text, anchor) => {
      const tw = text.length * fs * 0.6 + 4;
      let ax = anchor;
      if (ax === 'start' && x + tw > vx + vw - 4) ax = 'end';
      if (ax === 'end' && x - tw < vx + 4) ax = 'start';
      const left = () => (ax === 'start' ? x : ax === 'end' ? x - tw : x - tw / 2);
      x = Math.min(Math.max(x, vx + 4 + (ax === 'end' ? tw : ax === 'middle' ? tw / 2 : 0)), vx + vw - 4 - (ax === 'start' ? tw : ax === 'middle' ? tw / 2 : 0));
      y = Math.min(Math.max(y, vy + fs + 2), vy + vh - 4);
      // move down (or up) until it does not overlap a label already placed
      const hits = (yy) => boxes.some((b) => left() < b.x + b.w && left() + tw > b.x && Math.abs(yy - b.y) < fs * 1.25);
      for (const dy of [0, 1.3, -1.3, 2.6, -2.6]) {
        const yy = y + dy * fs;
        if (yy < vy + fs + 2 || yy > vy + vh - 4 || hits(yy)) continue;
        y = yy;
        break;
      }
      boxes.push({ x: left(), w: tw, y });
      out += `<text class="lbl" x="${f1(x)}" y="${f1(y)}" text-anchor="${ax}" style="font-size:${f1(fs)}px;stroke-width:${f1(fs * 0.36)}px">${esc(text)}</text>`;
    };
    list.forEach((st) => {
      if (st.kind !== 'rope') return;
      const r = st.rope.rope;
      const L = r.labels || {};
      const sName = L.start === undefined ? (fig.ropes.length > 1 ? null : 'Standing part') : L.start;
      const eName = L.end === undefined ? 'Working end' : L.end;
      const flip = opts.view && (opts.view.mirror || opts.view.back);
      if (sName) {
        let s = r.labelAt != null ? arcAtU(st.rope.path, r.labelAt) : null;
        if (s == null) {
          const inside = st.pts.find((q) => q.x > vx + 20 && q.x < vx + vw - 20 && q.y > vy + 16 && q.y < vy + vh - 16);
          s = (inside ? inside.s : 0) + 14;
        }
        const p = at(st.pts, Math.min(s, st.pts[st.pts.length - 1].s));
        const tn = tangent(st.pts, p.i);
        const side = (r.labelSide || 1) * (flip ? -1 : 1);
        const nx = tn.y * side, ny = -tn.x * side;
        put(p.x + nx * 16, p.y + ny * 16 + 4, sName, nx < -0.3 ? 'end' : nx > 0.3 ? 'start' : 'middle');
      }
      if (eName && st.endB) {
        const n = st.pts.length - 1, p = st.pts[n], tn = tangent(st.pts, n);
        const side = (r.endSide || 1) * (flip ? -1 : 1);
        const nx = tn.x * 0.6 + tn.y * side * 0.8, ny = tn.y * 0.6 - tn.x * side * 0.8;
        put(p.x + nx * 20, p.y + ny * 20 + 4, eName, nx < -0.3 ? 'end' : nx > 0.3 ? 'start' : 'middle');
      }
    });
    return out;
  }

  // ---------- analysis of one figure (used by the checks and the debug view) ----------
  function analyse(fig, t, view) {
    const B = prepare(fig, fig.id || 'figure');
    if (t == null) t = B.steps - 1;
    const list = strands(fig, t, view);
    const xs = crossings(list);
    return { list, xs, code: gauss(list, xs), steps: B.steps };
  }

  // The same figure with the named crossings flipped (over <-> under): used for "spot the mistake".
  function variant(fig, flip, id) {
    const set = new Set(flip || []);
    const RE = /^([A-Za-z][A-Za-z0-9_]*?)(?:([+-])|@(-?\d+(?:\.\d+)?))?$/;
    // heights of every visit to each flipped crossing, in rope order; the order is reversed so the strand
    // that was on top goes underneath (keeping the same heights, so posts and other layers stay right)
    const zs = new Map();
    for (const r of fig.ropes) for (const p of r.pts) {
      const m = typeof p === 'string' && RE.exec(p);
      if (!m || !set.has(m[1])) continue;
      const z = m[3] != null ? Number(m[3]) : m[2] === '+' ? 1 : m[2] === '-' ? -1 : 0;
      if (!zs.has(m[1])) zs.set(m[1], []);
      zs.get(m[1]).push(z);
    }
    for (const v of zs.values()) v.reverse();
    const ropes = fig.ropes.map((r) => ({
      ...r,
      pts: r.pts.map((p) => {
        const m = typeof p === 'string' && RE.exec(p);
        if (!m || !set.has(m[1])) return p;
        return m[1] + '@' + zs.get(m[1]).shift();
      }),
    }));
    return { ...fig, ropes, _built: null, id: id || fig.id };
  }

  const api = {
    variant,
    W, LAY, parse, spline, arcs, at, cut, offset, tangent, prepare, progressAt, progressFor, strands, crossings,
    gauss, topOf, closedVisits, bracket, jones, render, analyse, overWindow,
  };
  if (typeof window !== 'undefined') window.Rope = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})();
