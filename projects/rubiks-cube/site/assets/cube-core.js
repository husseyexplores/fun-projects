/* Cube model: 26 cubies, each with a position and a rotation matrix.
 * Coordinates: x = right (R), y = up (U), z = front (F).
 * Plain script (works from file://) that also loads in Node for the tests.
 */
((root) => {
  'use strict';

  // axis: 0=x 1=y 2=z · layers: which slice coordinates turn · q: quarter turns about +axis (right-hand rule)
  const BASE = {
    R: { axis: 0, layers: [1], q: -1 }, L: { axis: 0, layers: [-1], q: 1 }, M: { axis: 0, layers: [0], q: 1 },
    U: { axis: 1, layers: [1], q: -1 }, D: { axis: 1, layers: [-1], q: 1 }, E: { axis: 1, layers: [0], q: 1 },
    F: { axis: 2, layers: [1], q: -1 }, B: { axis: 2, layers: [-1], q: 1 }, S: { axis: 2, layers: [0], q: -1 },
    r: { axis: 0, layers: [0, 1], q: -1 }, l: { axis: 0, layers: [-1, 0], q: 1 },
    u: { axis: 1, layers: [0, 1], q: -1 }, d: { axis: 1, layers: [-1, 0], q: 1 },
    f: { axis: 2, layers: [0, 1], q: -1 }, b: { axis: 2, layers: [-1, 0], q: 1 },
    x: { axis: 0, layers: [-1, 0, 1], q: -1 }, y: { axis: 1, layers: [-1, 0, 1], q: -1 }, z: { axis: 2, layers: [-1, 0, 1], q: -1 },
  };

  const FACE_NORMALS = { U: [0, 1, 0], D: [0, -1, 0], R: [1, 0, 0], L: [-1, 0, 0], F: [0, 0, 1], B: [0, 0, -1] };
  const FACE_NAMES = ['U', 'D', 'R', 'L', 'F', 'B'];

  const SCHEMES = {
    // CFOP: cross (white) on the bottom, yellow on top, blue in front, red on the right
    cfop: { U: 'Y', D: 'W', F: 'B', B: 'G', R: 'R', L: 'O' },
    // Beginner first steps: white on top, green in front, red on the right (cfop turned over with x2)
    whiteTop: { U: 'W', D: 'Y', F: 'G', B: 'B', R: 'R', L: 'O' },
  };

  /* ---------- small vector math (integer 3x3 matrices) ---------- */
  const I3 = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
  const eq = (a, b) => a[0] === b[0] && a[1] === b[1] && a[2] === b[2];

  function rotMatrix(axis, q) {
    const [c, s] = [[1, 0], [0, 1], [-1, 0], [0, -1]][((q % 4) + 4) % 4];
    if (axis === 0) return [[1, 0, 0], [0, c, -s], [0, s, c]];
    if (axis === 1) return [[c, 0, s], [0, 1, 0], [-s, 0, c]];
    return [[c, -s, 0], [s, c, 0], [0, 0, 1]];
  }
  const mulMV = (m, v) => m.map((row) => row[0] * v[0] + row[1] * v[1] + row[2] * v[2]);
  function mulMM(a, b) {
    const r = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
    for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) for (let k = 0; k < 3; k++) r[i][j] += a[i][k] * b[k][j];
    return r;
  }
  const faceOf = (n) => FACE_NAMES.find((f) => eq(FACE_NORMALS[f], n));

  // All 24 whole-cube rotations as matrices.
  const ROTATIONS = (() => {
    const list = [], seen = new Set();
    const gens = [rotMatrix(0, 1), rotMatrix(1, 1), rotMatrix(2, 1)];
    const queue = [I3];
    while (queue.length) {
      const m = queue.shift(), key = JSON.stringify(m);
      if (seen.has(key)) continue;
      seen.add(key); list.push(m);
      for (const g of gens) queue.push(mulMM(g, m));
    }
    return list;
  })();

  /* ---------- notation ---------- */
  const moveText = (m) => m.base + (Math.abs(m.amount) === 2 ? '2' : '') + (m.amount < 0 ? "'" : '');

  // Returns a flat array of moves {base, amount, text}.
  // Supports R R' R2 R2' Rw r M E S x y z, brackets, and ( ... )N repeats.
  function parse(input) {
    if (!input) return [];
    const str = String(input).replace(/[’`´]/g, "'").replace(/\[/g, '(').replace(/\]/g, ')');
    let pos = 0;
    const parseSeq = (untilParen) => {
      let out = [];
      while (pos < str.length) {
        const ch = str[pos];
        if (/\s|,|\./.test(ch)) { pos++; continue; }
        if (ch === '(') {
          pos++;
          const inner = parseSeq(true);
          const rep = /^\s*[×*]?(\d+)/.exec(str.slice(pos));
          let n = 1;
          if (rep) { n = parseInt(rep[1], 10); pos += rep[0].length; }
          for (let k = 0; k < n; k++) out = out.concat(inner);
          continue;
        }
        if (ch === ')') { pos++; if (untilParen) return out; continue; }
        const mm = /^([RLUDFB]w|[RLUDFBMESxyzrludfb])(\d*)('?)(\d*)/.exec(str.slice(pos));
        if (!mm) throw new Error(`Cannot parse move at "${str.slice(pos, pos + 8)}" in: ${str}`);
        pos += mm[0].length;
        const base = mm[1].length === 2 ? mm[1][0].toLowerCase() : mm[1];
        let amount = parseInt(mm[2] || mm[4] || '1', 10) % 4;
        if (amount === 3) amount = -1;
        if (mm[3]) amount = -amount;
        if (amount === 0) continue;
        out.push({ base, amount, text: mm[1] + (Math.abs(amount) === 2 ? '2' : '') + (amount < 0 ? "'" : '') });
      }
      return out;
    };
    return parseSeq(false);
  }
  const invertMoves = (moves) => moves.slice().reverse().map((m) => {
    const r = { base: m.base, amount: Math.abs(m.amount) === 2 ? m.amount : -m.amount };
    r.text = moveText(r);
    return r;
  });
  const invert = (str) => invertMoves(parse(str)).map((m) => m.text).join(' ');

  // 3x3 grid position of a face, as seen from outside:
  // U: back row first (seen from above, F at the bottom). D: front row first (seen from below, F at the top).
  // Side faces: top row first, seen with U on top.
  function gridPos(face, r, c) {
    const a = c - 1, b = r - 1; // a: left->right, b: top->bottom
    switch (face) {
      case 'U': return [a, 1, b];
      case 'D': return [a, -1, -b];
      case 'F': return [a, -b, 1];
      case 'B': return [-a, -b, -1];
      case 'R': return [1, -b, -a];
      case 'L': return [-1, -b, a];
    }
  }

  /* ---------- cube ---------- */
  class Cube {
    constructor(scheme) {
      this.scheme = typeof scheme === 'string' ? SCHEMES[scheme] : (scheme || SCHEMES.cfop);
      this.cubies = [];
      for (let x = -1; x <= 1; x++) for (let y = -1; y <= 1; y++) for (let z = -1; z <= 1; z++) {
        if (!x && !y && !z) continue;
        const home = [x, y, z];
        const stickers = FACE_NAMES
          .filter((f) => { const n = FACE_NORMALS[f], ax = n[0] ? 0 : n[1] ? 1 : 2; return home[ax] === n[ax]; })
          .map((f) => ({ face: f, normal: FACE_NORMALS[f] }));
        this.cubies.push({ id: this.cubies.length, home, pos: home.slice(), rot: I3, stickers });
      }
    }
    clone() {
      const c = Object.create(Cube.prototype);
      c.scheme = this.scheme;
      c.cubies = this.cubies.map((q) => ({ id: q.id, home: q.home, pos: q.pos.slice(), rot: q.rot, stickers: q.stickers }));
      return c;
    }
    applyMove(m) {
      const def = BASE[m.base];
      const Q = rotMatrix(def.axis, def.q * m.amount);
      for (const c of this.cubies) {
        if (def.layers.includes(c.pos[def.axis])) { c.pos = mulMV(Q, c.pos); c.rot = mulMM(Q, c.rot); }
      }
      return this;
    }
    apply(alg) {
      for (const m of typeof alg === 'string' ? parse(alg) : alg) this.applyMove(m);
      return this;
    }
    applyMatrix(G) {
      for (const c of this.cubies) { c.pos = mulMV(G, c.pos); c.rot = mulMM(G, c.rot); }
    }
    // Rotate the whole cube so the centers are back home (yellow up / blue front for cfop).
    normalize() {
      const uC = this.find([0, 1, 0]), fC = this.find([0, 0, 1]);
      const G = ROTATIONS.find((R) => mulMV(R, uC.pos)[1] === 1 && mulMV(R, fC.pos)[2] === 1);
      if (!G) throw new Error('normalize failed');
      this.applyMatrix(G);
      return this;
    }
    // Whole-cube rotation currently carried by the centers.
    centerRotation() {
      const uC = this.find([0, 1, 0]).pos, fC = this.find([0, 0, 1]).pos;
      return ROTATIONS.find((R) => eq(mulMV(R, [0, 1, 0]), uC) && eq(mulMV(R, [0, 0, 1]), fC));
    }
    find(home) { return this.cubies.find((c) => eq(c.home, home)); }
    at(pos) { return this.cubies.find((c) => eq(c.pos, pos)); }
    // The sticker at position pos facing the given face direction.
    sticker(pos, face) {
      const c = this.at(pos), n = FACE_NORMALS[face];
      const s = c.stickers.find((st) => eq(mulMV(c.rot, st.normal), n));
      return s ? { color: this.scheme[s.face], homeFace: s.face, cubie: c } : null;
    }
    faceGrid(face) {
      return [0, 1, 2].map((r) => [0, 1, 2].map((c) => this.sticker(gridPos(face, r, c), face).color));
    }
    faceletString() {
      return ['U', 'R', 'F', 'D', 'L', 'B'].map((f) => this.faceGrid(f).map((r) => r.join('')).join('')).join('');
    }

    /* state checks (call on a normalized cube) */
    stickerOk(c, s) { return this.scheme[s.face] === this.scheme[faceOf(mulMV(c.rot, s.normal))]; }
    pieceOk(c) { return c.stickers.every((s) => this.stickerOk(c, s)); }
    isSolved() { return this.cubies.every((c) => this.pieceOk(c)); }
    // Every piece currently sitting in the bottom two layers is solved.
    f2lSolved() { return this.cubies.every((c) => c.pos[1] === 1 || this.pieceOk(c)); }
    crossSolved() {
      return this.cubies.every((c) => {
        const isCrossSlot = c.pos[1] === -1 && Math.abs(c.pos[0]) + Math.abs(c.pos[2]) === 1;
        return !isCrossSlot || this.pieceOk(c);
      });
    }
    topOriented() { return this.faceGrid('U').every((r) => r.every((x) => x === this.scheme.U)); }
    // Is the pair (corner + edge) of a slot solved? slot: 'FR', 'FL', 'BR', 'BL'
    slotSolved(slot) {
      const sx = slot.includes('R') ? 1 : -1, sz = slot[0] === 'F' ? 1 : -1;
      return [[sx, -1, sz], [sx, 0, sz]].every((h) => { const c = this.find(h); return eq(c.pos, h) && this.pieceOk(c); });
    }
  }

  // The state an algorithm solves: start from a solved cube already turned the way the alg
  // leaves it (net rotation), undo the alg, then hold it yellow-up / green-front.
  function caseFor(alg, scheme) {
    const moves = typeof alg === 'string' ? parse(alg) : alg;
    const G = new Cube(scheme).apply(moves).centerRotation();
    const c = new Cube(scheme);
    c.applyMatrix(G);
    c.apply(invertMoves(moves));
    return c.normalize();
  }

  // Same pieces in the same places, turned the same way.
  const sameState = (a, b) => a.cubies.every((q, i) => eq(q.pos, b.cubies[i].pos) && q.rot.every((row, r) => eq(row, b.cubies[i].rot[r])));

  // How to set up the case an algorithm solves on a solved cube held the usual way (yellow up,
  // blue front): the algorithm backwards, rewritten without cube rotations, wide moves or slices,
  // so the cube never leaves your grip. The plain reverse is used when it already does that.
  // Returns the moves, or null if no setup could be checked.
  const FACE_TURNS = ['R', 'L', 'U', 'D', 'F', 'B'];
  // whole-cube rotations written as one or two of x y z (single ones first)
  const ROTATION_MOVES = (() => {
    const one = [];
    for (const b of ['y', 'x', 'z']) for (const a of [1, -1, 2]) { const m = { base: b, amount: a }; m.text = moveText(m); one.push([m]); }
    const two = [];
    for (const p of one) for (const q of one) if (p[0].base !== q[0].base) two.push(p.concat(q));
    return one.concat(two);
  })();
  function setupFor(alg, scheme) {
    const moves = typeof alg === 'string' ? parse(alg) : alg;
    const target = caseFor(moves, scheme);
    const inv = invertMoves(moves);
    const ok = (ms) => sameState(new Cube(scheme).apply(ms), target);
    if (ok(inv)) return simplify(inv);
    // the algorithm turns the whole cube: turn it the same way first, then do it backwards
    // (e.g. y R U R' is set up with y R U' R' y')
    for (const rot of ROTATION_MOVES) {
      const ms = simplify(rot.concat(inv));
      if (ok(ms)) return ms;
    }
    // G: how the cube is turned in your hands (cube's own axes -> your hands' axes). The backwards
    // algorithm starts where the algorithm ends, so with the algorithm's own net rotation. A move
    // named in your hands' frame turns the layer around the cube's own axis G^T e_axis.
    let G = new Cube(scheme).apply(moves).centerRotation();
    const out = [];
    const face = (axis, layer, quarters) => {
      const base = FACE_TURNS.find((f) => BASE[f].axis === axis && BASE[f].layers[0] === layer);
      let amount = ((quarters * BASE[base].q) % 4 + 4) % 4;
      if (amount === 3) amount = -1;
      if (amount) out.push({ base, amount });
    };
    for (const m of inv) {
      const def = BASE[m.base], quarters = def.q * m.amount;
      const col = G[def.axis]; // row of G = G^T e_axis
      const k = col.findIndex((x) => x !== 0), sgn = col[k];
      const turned = def.layers.length === 3 ? [] : def.layers.includes(0) ? [-1, 0, 1].filter((l) => !def.layers.includes(l)) : def.layers;
      const sign = def.layers.length === 3 || !def.layers.includes(0) ? 1 : -1; // slices/wide: turn the other layers back
      for (const l of turned) face(k, sgn * l, sgn * sign * quarters);
      if (def.layers.includes(0)) G = mulMM(rotMatrix(def.axis, quarters), G);
    }
    out.forEach((m) => { m.text = moveText(m); });
    const res = simplify(out);
    return sameState(new Cube(scheme).apply(res), target) ? res : null;
  }
  // Merge turns of the same face next to each other (R R -> R2, U U' -> nothing).
  function simplify(moves) {
    const out = [];
    for (const m of moves) {
      const last = out[out.length - 1];
      if (last && last.base === m.base) {
        let a = ((last.amount + m.amount) % 4 + 4) % 4;
        if (a === 3) a = -1;
        if (!a) out.pop(); else { last.amount = a; last.text = moveText(last); }
      } else { const n = { base: m.base, amount: m.amount === -2 ? 2 : m.amount }; n.text = moveText(n); out.push(n); }
    }
    return out;
  }

  // Random-move scramble of face turns (WCA style: no repeated face, no three turns on one axis like R L R).
  function scramble(n = 20) {
    const AXIS = { U: 0, D: 0, R: 1, L: 1, F: 2, B: 2 };
    const out = [];
    let prev = null, prev2 = null;
    while (out.length < n) {
      const f = FACE_NAMES[Math.floor(Math.random() * 6)];
      if (f === prev) continue;
      if (prev && AXIS[f] === AXIS[prev] && prev2 && AXIS[prev2] === AXIS[f]) continue;
      out.push(f + ['', "'", '2'][Math.floor(Math.random() * 3)]);
      prev2 = prev; prev = f;
    }
    return out.join(' ');
  }

  /* ---------- is a colored-in cube a real position? ---------- */
  // Facelet strings: faces in the order U R F D L B, 9 stickers each in gridPos order,
  // colors Y W G B R O, and X for a blank sticker.
  const FACELET_FACES = ['U', 'R', 'F', 'D', 'L', 'B'];
  const OPP = { U: 'D', D: 'U', R: 'L', L: 'R', F: 'B', B: 'F' };
  const COLOR_NAMES = { Y: 'yellow', W: 'white', G: 'green', B: 'blue', R: 'red', O: 'orange' };
  const pieceName = (p) => FACE_NAMES.filter((f) => { const n = FACE_NORMALS[f], ax = n[0] ? 0 : n[1] ? 1 : 2; return p[ax] === n[ax]; })
    .sort((a, b) => 'UDFBRL'.indexOf(a) - 'UDFBRL'.indexOf(b)).join('');
  // Rotate v by +120° (right-hand rule) about the corner diagonal d (Rodrigues' formula with
  // cos = -1/2, sin = √3/2 and |d| = √3, which keeps everything in whole numbers).
  const turnAboutCorner = (v, d) => {
    const dot = d[0] * v[0] + d[1] * v[1] + d[2] * v[2];
    const cross = [d[1] * v[2] - d[2] * v[1], d[2] * v[0] - d[0] * v[2], d[0] * v[1] - d[1] * v[0]];
    return [0, 1, 2].map((i) => (-v[i] + cross[i] + d[i] * dot) / 2);
  };
  // Parity of a permutation given as an array (0 = even, 1 = odd).
  function parity(perm) {
    const seen = new Array(perm.length).fill(false);
    let p = 0;
    for (let i = 0; i < perm.length; i++) {
      if (seen[i]) continue;
      let len = 0;
      for (let j = i; !seen[j]; j = perm[j]) { seen[j] = true; len++; }
      p ^= (len - 1) & 1;
    }
    return p;
  }

  // Returns { complete, counts, problems: [text], ok }. ok = a real, solvable cube position.
  function checkFacelets(str) {
    const at = {};
    FACELET_FACES.forEach((f, i) => {
      for (let k = 0; k < 9; k++) at[f + gridPos(f, Math.floor(k / 3), k % 3).join(',')] = str[i * 9 + k];
    });
    const color = (pos, face) => at[face + pos.join(',')];
    const counts = {};
    for (const ch of str) counts[ch] = (counts[ch] || 0) + 1;
    const problems = [];
    if (counts.X) return { complete: false, counts, problems, ok: false };
    for (const c of Object.keys(COLOR_NAMES)) {
      if ((counts[c] || 0) !== 9) problems.push(`There should be 9 ${COLOR_NAMES[c]} stickers, not ${counts[c] || 0}.`);
    }
    // the centers decide which face each color belongs to
    const faceOf = {};
    for (const f of FACE_NAMES) {
      const c = color(FACE_NORMALS[f], f);
      if (faceOf[c]) problems.push(`Two centers are ${COLOR_NAMES[c]}. Each center needs its own color.`);
      faceOf[c] = f;
    }
    if (problems.length) return { complete: true, counts, problems, ok: false };

    const slots = [];
    for (let x = -1; x <= 1; x++) for (let y = -1; y <= 1; y++) for (let z = -1; z <= 1; z++) {
      const n = Math.abs(x) + Math.abs(y) + Math.abs(z);
      if (n >= 2) slots.push([x, y, z]);
    }
    const homeIndex = {}, perms = { 2: [], 3: [] }, used = {};
    slots.forEach((p) => { const n = Math.abs(p[0]) + Math.abs(p[1]) + Math.abs(p[2]); homeIndex[p.join(',')] = perms[n].length; perms[n].push(-1); });
    let twist = 0, flip = 0;
    for (const p of slots) {
      const n = Math.abs(p[0]) + Math.abs(p[1]) + Math.abs(p[2]);
      const faces = FACE_NAMES.filter((f) => { const v = FACE_NORMALS[f], ax = v[0] ? 0 : v[1] ? 1 : 2; return p[ax] === v[ax]; });
      const cols = faces.map((f) => color(p, f));
      const where = `the ${n === 3 ? 'corner' : 'edge'} at ${pieceName(p)} (${cols.map((c) => COLOR_NAMES[c]).join('/')})`;
      const homeFaces = cols.map((c) => faceOf[c]);
      if (new Set(homeFaces).size < faces.length || homeFaces.some((f, i) => homeFaces.some((g) => OPP[f] === g))) {
        problems.push(`No real piece looks like ${where}: ${n === 3 ? 'a corner' : 'an edge'} never has two colors from opposite faces or the same color twice.`);
        continue;
      }
      const home = [0, 0, 0];
      for (const f of homeFaces) { const v = FACE_NORMALS[f]; for (let i = 0; i < 3; i++) home[i] += v[i]; }
      const key = home.join(',');
      if (used[key]) { problems.push(`There are two ${cols.map((c) => COLOR_NAMES[c]).sort().join('/')} ${n === 3 ? 'corners' : 'edges'}.`); continue; }
      used[key] = true;
      // the whole-piece rotation that takes it from home to here, with every sticker where it is now
      const R = ROTATIONS.find((M) => eq(mulMV(M, home), p) && homeFaces.every((hf, i) => eq(mulMV(M, FACE_NORMALS[hf]), FACE_NORMALS[faces[i]])));
      if (!R) { problems.push(`The colors of ${where} are in mirror order. A real corner can't look like that (its stickers were swapped).`); continue; }
      perms[n][homeIndex[key]] = homeIndex[p.join(',')];
      if (n === 3) {
        const ud = homeFaces.find((f) => f === 'U' || f === 'D');
        let v = mulMV(R, FACE_NORMALS[ud]), k = 0;
        while (v[1] === 0) { v = turnAboutCorner(v, p); k++; }
        twist += k;
      } else {
        const main = homeFaces.find((f) => f === 'U' || f === 'D') || homeFaces.find((f) => f === 'F' || f === 'B');
        const now = mulMV(R, FACE_NORMALS[main]);
        const good = p[1] !== 0 ? now[1] !== 0 : now[2] !== 0;
        if (!good) flip++;
      }
    }
    if (!problems.length) {
      if (twist % 3) problems.push('A corner is twisted. Turning can never twist just one corner: the twists of all 8 corners always add up to whole turns.');
      if (flip % 2) problems.push('One edge is flipped. Turning can never flip just one edge.');
      if (parity(perms[3]) !== parity(perms[2])) problems.push('Two pieces are swapped. Turning can never swap just two pieces (only pairs of swaps, or 3-cycles).');
    }
    return { complete: true, counts, problems, ok: problems.length === 0 };
  }

  const api = { Cube, caseFor, setupFor, sameState, parse, invert, invertMoves, moveText, scramble, checkFacelets, gridPos, BASE, SCHEMES, FACE_NAMES, FACE_NORMALS, FACELET_FACES, ROTATIONS, rotMatrix, mulMV, mulMM };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.CubeCore = api;
})(typeof window !== 'undefined' ? window : globalThis);
