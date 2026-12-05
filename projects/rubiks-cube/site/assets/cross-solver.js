/* Optimal white-cross solver (cross on the bottom). Breadth-first search over the 4 cross edges:
 * 24^4 = 331,776 states; every cross is solvable in 8 moves or fewer. Needs cube-core.js.
 */
((root) => {
  'use strict';
  const CC = root.CubeCore || (typeof require !== 'undefined' ? require('./cube-core.js') : null);
  const FACES = ['U', 'D', 'R', 'L', 'F', 'B'];
  const FACE_AXIS = { U: 0, D: 0, R: 1, L: 1, F: 2, B: 2 };
  const MOVES = FACES.flatMap((f) => [1, -1, 2].map((a) => ({ base: f, amount: a, text: f + (a === 2 ? '2' : a === -1 ? "'" : '') })));

  // 24 edge "states": an edge position plus the direction its white sticker faces.
  const EDGE = [], KEY = {};
  const keyOf = (p, n) => p.join() + '|' + n.join();
  for (const x of [-1, 0, 1]) for (const y of [-1, 0, 1]) for (const z of [-1, 0, 1]) {
    const p = [x, y, z];
    if (Math.abs(x) + Math.abs(y) + Math.abs(z) !== 2) continue;
    for (const ax of [0, 1, 2]) {
      if (!p[ax]) continue;
      const n = [0, 0, 0]; n[ax] = p[ax];
      KEY[keyOf(p, n)] = EDGE.length; EDGE.push({ p, n });
    }
  }

  // TABLE[move][edgeState] = edgeState after the move
  const TABLE = MOVES.map((m) => {
    const def = CC.BASE[m.base], Q = CC.rotMatrix(def.axis, def.q * m.amount);
    return EDGE.map((e) => def.layers.includes(e.p[def.axis]) ? KEY[keyOf(CC.mulMV(Q, e.p), CC.mulMV(Q, e.n))] : KEY[keyOf(e.p, e.n)]);
  });

  const HOMES = [[0, -1, 1], [1, -1, 0], [0, -1, -1], [-1, -1, 0]]; // DF DR DB DL
  const WHITE = [0, -1, 0];
  const encode = (e) => ((e[0] * 24 + e[1]) * 24 + e[2]) * 24 + e[3];
  function decode(s) {
    const e3 = s % 24; s = (s - e3) / 24;
    const e2 = s % 24; s = (s - e2) / 24;
    const e1 = s % 24;
    return [(s - e1) / 24, e1, e2, e3];
  }
  const applyTo = (e, t) => encode([t[e[0]], t[e[1]], t[e[2]], t[e[3]]]);
  const step = (s, mi) => applyTo(decode(s), TABLE[mi]);
  const SOLVED = encode(HOMES.map((h) => KEY[keyOf(h, WHITE)]));

  // DIST[state] = fewest moves to solve the cross from that state
  let DIST = null;
  function buildTable() {
    if (DIST) return DIST;
    DIST = new Uint8Array(331776).fill(255);
    let frontier = [SOLVED];
    DIST[SOLVED] = 0;
    for (let d = 0; frontier.length; d++) {
      const next = [];
      for (const s of frontier) {
        const e = decode(s);
        for (const t of TABLE) {
          const s2 = applyTo(e, t);
          if (DIST[s2] === 255) { DIST[s2] = d + 1; next.push(s2); }
        }
      }
      frontier = next;
    }
    return DIST;
  }

  const stateOf = (cube) => encode(HOMES.map((h) => {
    const c = cube.find(h);
    return KEY[keyOf(c.pos, CC.mulMV(c.rot, WHITE))];
  }));

  // Lower score = nicer to execute (J Perm: start with U/D, avoid F/B, especially as the first move).
  function score(sol) {
    let s = 0;
    sol.forEach((m, i) => {
      if (m.base === 'B') s += 3;
      if (m.base === 'F') s += 1.2;
      if (m.base === 'L' || m.base === 'R') s += 0.2;
      if (i === 0) {
        if (m.base === 'F' || m.base === 'B') s += 2;
        if ((m.base === 'R' || m.base === 'L') && Math.abs(m.amount) === 2) s += 0.6;
      }
    });
    return s;
  }

  function solve(cube, limit = 400) {
    buildTable();
    const start = stateOf(cube), found = [];
    const dfs = (s, path) => {
      if (found.length >= limit) return;
      const d = DIST[s];
      if (d === 0) { found.push(path.slice()); return; }
      const last = path[path.length - 1];
      MOVES.forEach((m, mi) => {
        if (last && last.base === m.base) return;
        // R L and L R are the same thing: only keep one order for opposite faces
        if (last && FACE_AXIS[last.base] === FACE_AXIS[m.base] && FACES.indexOf(m.base) < FACES.indexOf(last.base)) return;
        const s2 = step(s, mi);
        if (DIST[s2] === d - 1) { path.push(m); dfs(s2, path); path.pop(); }
      });
    };
    dfs(start, []);
    found.sort((a, b) => score(a) - score(b));
    return { length: DIST[start], solutions: found.map((sol) => sol.map((m) => m.text).join(' ')) };
  }

  const api = { solve, scramble: CC.scramble, buildTable };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.CrossSolver = api;
})(typeof window !== 'undefined' ? window : globalThis);
