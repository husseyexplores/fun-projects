/* Knot data (window.KnotsData, also loads in Node). Figures are drawn by rope.js; the format is in its
 * top comment. Every figure is checked by checks/knot-check.mjs: `code` is the knot's crossing
 * sequence (Gauss code) in the final picture, written down from the knot's known structure.
 */
(() => {
  'use strict';

  const KNOTS = [];
  const add = (k) => KNOTS.push(k);

  // scale + move a list of control points (strings: crossing names / step markers stay as they are)
  const sc = (pts, k, dx, dy) => pts.map((p) => (Array.isArray(p) ? [p[0] * k + dx, p[1] * k + dy, ...p.slice(2)] : p));
  const scx = (xs, k, dx, dy) => Object.fromEntries(Object.entries(xs).map(([n, p]) => [n, [p[0] * k + dx, p[1] * k + dy]]));


  // Turns of a rope wrapped around straight lines (a coil). Starts on one side of the axis and makes
  // `halves` half-turns, moving along the axis by `pitch` per full turn. Front half-turns are at height z,
  // back ones at -z, so the wrapped lines (height 0) are crossed over in front and under behind.
  //   at: [x, y] where the coil starts on the axis; dir: [dx, dy] unit vector along the axis;
  //   side: 1 or -1 (which side of the axis the first half-turn starts); half: distance of the turn edges
  const coil = ({ at, dir, halves, pitch, half, side = 1, z = 2, frontFirst = true }) => {
    const [ux, uy] = dir, nx = -uy, ny = ux, out = [];
    let sd = side;
    for (let k = 0; k <= halves; k++) {
      const a = k * pitch / 2;
      out.push([at[0] + ux * a + nx * half * sd, at[1] + uy * a + ny * half * sd, 0]);
      if (k === halves) break;
      const front = (k % 2 === 0) === frontFirst;
      const m = a + pitch / 4;
      out.push([at[0] + ux * m, at[1] + uy * m, front ? z : -z]);
      sd = -sd;
    }
    return out;
  };

  // figure-eight path (stopper form), reused by the loop knots
  const F8X = { c2: [60, 140], c1: [100, 140], c4: [138, 140], c3: [108, 98] };
  const F8 = [[-30, 140], [20, 140], '|', 'c2+', 'c1-', 'c4+', [175, 138], [205, 115], [205, 78], [180, 55], [140, 52], [118, 64], 'c3-', 'c1+', [88, 178], '|', [60, 192], [35, 180], 'c2-', [58, 106], '|', [78, 88], 'c3+', 'c4-'];
  // overhand path
  const OHX = { a: [135, 168], b: [178, 158], c: [106, 80] };
  const OH = [[-30, 176], [40, 176], [95, 174], '|', 'a-', 'b+', [210, 122], [205, 72], [170, 44], [128, 48], 'c-', [108, 125], 'a+', [160, 205], '|',
    [198, 214], [222, 192], 'b-', [150, 120], '|', 'c+', [72, 52], [40, 30]];

  // ---------------- stoppers ----------------
  add({
    id: 'overhand',
    fig: {
      view: [20, 10, 240, 230],
      x: { a: [135, 168], b: [178, 158], c: [106, 80] },
      ropes: [{
        split: 2,
        pts: [[-30, 176], [40, 176], [95, 174], '|', 'a-', 'b+', [210, 122], [205, 72], [170, 44], [128, 48], 'c-', [108, 125], 'a+', [160, 205], '|',
          [198, 214], [222, 192], 'b-', [150, 120], '|', 'c+', [72, 52], [40, 30], '|'],
      }],
    },
    code: 'U1 O2 U3 O1 U2 O3',
    closure: ['0'], expect: { det: 3, jones: 't + t^3 - t^4' }, // trefoil
  });

  add({
    id: 'figure-eight',
    fig: {
      view: [0, 30, 240, 210],
      x: { c2: [60, 140], c1: [100, 140], c4: [138, 140], c3: [108, 98] },
      ropes: [{
        split: 1,
        pts: [[-30, 140], [20, 140], '|', 'c2+', 'c1-', 'c4+', [175, 138], [205, 115], [205, 78], [180, 55], [140, 52], [118, 64], 'c3-', 'c1+', [88, 178], '|',
          [60, 192], [35, 180], 'c2-', [58, 106], '|', [78, 88], 'c3+', 'c4-', [150, 180], [158, 232], '|'],
      }],
    },
    code: 'O1 U2 O3 U4 O2 U1 O4 U3',
    closure: ['0'], expect: { det: 5, amphichiral: true, jones: 't^-2 - t^-1 + 1 - t + t^2' }, // figure-eight knot 4_1
    wrong: [{ id: 'overhand-twist', label: 'An overhand knot with a twist', flip: ['c3', 'c4'], expect: { det: 3 },
      why: 'The end went down through the loop from behind instead of from the front. It looks a bit like an eight, but it is just an overhand knot with an extra twist: it jams and is smaller.' }],
  });

  // ---------------- bends ----------------
  add({
    id: 'reef',
    fig: {
      view: [0, 50, 360, 170],
      x: { p1: [236, 116], p2: [160, 100], p3: [120, 100], p4: [120, 170], p5: [160, 170], p6: [236, 154] },
      ropes: [
        { color: 'a', labels: { start: 'Standing part', end: 'End' },
          pts: [[-30, 100], [60, 100], 'p3+', 'p2-', [205, 102], 'p1+', [249, 135], 'p6+', [205, 168], 'p5-', 'p4+', [60, 170], [12, 170]] },
        { color: 'c', labels: { start: 'Standing part', end: 'End' }, labelAt: 1,
          pts: [[390, 152], [300, 152], '|', 'p6-', [195, 152], '|1', 'p5+', [150, 197], [128, 196], 'p4-', 'p3-', [128, 73], [150, 74], '|', 'p2+', [195, 118], 'p1-', [290, 118], [335, 118], '|'] },
      ],
    },
    code: 'O1 U2 O3 O4 U5 O6 / U4 O5 U6 U1 O2 U3',
    closure: ['0', '1'], expect: { det: 9, amphichiral: true, jones: '-t^-3 + t^-2 - t^-1 + 3 - t + t^2 - t^3' }, // closes to the square knot
    wrong: [{ id: 'granny', label: 'A granny knot', flip: ['p4', 'p5', 'p6'], expect: { det: 9, amphichiral: false, jones: 't^2 + 2t^4 - 2t^5 + t^6 - 2t^7 + t^8' },
      why: 'The second half knot was tied the same way as the first (right over left twice). The ends stick out across the knot instead of lying beside their own standing parts, and it slips or jams.' }],
  });

  add({
    id: 'sheet-bend',
    fig: {
      view: [0, 45, 360, 175],
      x: { k0: [236, 152], k1: [160, 100], k2: [110, 100], k3: [110, 170], k4: [140, 170], k6: [215, 100], q5: [192, 122] },
      ropes: [
        { color: 'a', labels: { start: 'Standing part', end: 'Short end' },
          pts: [[-30, 170], [60, 170], 'k3+', 'k4-', [200, 169], 'k0+', [252, 130], [238, 108], 'k6-', 'k1-', 'k2+', [60, 100], [25, 100]] },
        { color: 'c', labels: { start: 'Standing part', end: 'End' }, labelAt: 1,
          pts: [[390, 152], [300, 152], '|', 'k0-', 'q5+', '|', 'k1+', [148, 78], [126, 72], [110, 82], 'k2-', 'k3-', [116, 192], [136, 194], '|', 'k4+', 'q5-', 'k6+', [230, 80], [240, 64], '|'] },
      ],
    },
    code: 'O1 U2 O3 U4 U5 O6 / U3 O7 O5 U6 U1 O2 U7 O4',
    wrong: [{ id: 'untucked', label: 'Not tucked under itself', flip: ['q5'],
      why: 'The end lies on top of its own standing part instead of being tucked under it, so nothing traps it and the bend can pull apart.' }],
  });

  // ---------------- loops ----------------
  add({
    id: 'bowline',
    fig: {
      view: [70, 10, 200, 275],
      x: { S: [188, 124], B1: [128, 157], B2: [126, 87], B3: [192, 34], B4: [192, 66], B5: [155, 82], B6: [155, 161] },
      ropes: [{
        split: 1, labelSide: -1,
        pts: [[192, -40], [192, 0], 'B3+', 'B4-', [192, 100], '|', 'S-', [174, 150], 'B6+', 'B1+', [110, 135], [107, 110], 'B2-', 'B5-', [172, 96], 'S+',
          [214, 142], '|', [236, 190], [226, 240], [186, 268], [140, 264], [108, 236], [102, 198], [114, 170], 'B1-', 'B2+', [130, 58], '|',
          'B3-', [228, 28], [234, 54], 'B4+', [166, 70], '|', 'B5+', 'B6-', [152, 195], [150, 222], '|'],
      }],
    },
    code: 'O1 U2 U3 O4 O5 U6 U7 O3 U5 O6 U1 O2 O7 U4',
  });

  // ---------------- hitches ----------------
  add({
    id: 'clove-hitch',
    fig: {
      view: [40, 50, 290, 150],
      objects: [{ type: 'post', from: [180, -20], to: [180, 280], w: 44 }],
      x: { d1: [176, 137], d2: [190, 112] },
      ropes: [{
        split: 1,
        pts: [[-30, 138, 1], [60, 138, 1], '|', [125, 138, 1], 'd1@1', [198, 136, 1], [211, 142, 0], [198, 149, -1], [180, 153, -1], [162, 158, -1], [149, 164, 0], [158, 170, 1], '|',
          'd1@2', 'd2@2', [203, 88, 1], [211, 84, 0], [198, 79, -1], [180, 82, -1], [162, 90, -1], [149, 98, 0], '|',
          [160, 106, 1], [172, 110, 1], 'd2@1', [215, 113, 1], [260, 114, 1], [300, 114, 1], '|'],
      }],
    },
    code: 'U1- O2 U3 U4+ O4+ O1- O5 O6- U7 O8 U6- / O7 U8 U5 U2 O3',
    closure: ['0'], expect: { det: 1, jones: '1' }, // falls apart when slid off the post
    wrong: [{ id: 'untucked', label: 'End not tucked under the diagonal', flip: ['d2'], expect: { det: 1 },
      why: 'The end goes over the diagonal instead of under it. Then nothing holds the end and the turns just unwind.' }],
  });

  // constrictor: a clove hitch whose two ends cross under the diagonal (slid off the post it is an overhand knot)
  add({
    id: 'constrictor',
    fig: {
      view: [60, 80, 330, 230],
      objects: [{ type: 'post', from: [250, -40], to: [250, 400], w: 40 }],
      x: { x1: [225, 160], d1: [262, 172], d2: [244, 208] },
      ropes: [{
        split: 2,
        pts: [[20, 150, 1], [80, 150, 1], [150, 152, 1], '|', [190, 156, 1], 'x1@1.6', 'd1@1', [282, 177, 1], [292, 186, 0], [272, 206, -1], [245, 232, -1], [220, 252, -1], [208, 264, 0], [216, 274, 1], '|',
          [226, 254, 2], 'd2@2', 'd1@2', [283, 124, 1], [292, 110, 0], [270, 100, -1], [240, 98, -1], [210, 104, 0], [214, 114, 1], '|',
          [219, 132, 1], 'x1@0.6', 'd2@1', [275, 248, 1], [320, 270, 1], [390, 290, 1], '|'],
      }],
    },
    code: 'O1- O2 U3- U4- U5 U6+ O6+ O7- O8 O3- U9 U1- U7- O10 O4- / O9 U2 U8 U10 O5',
    closure: ['0'], expect: { det: 3 }, // slid off the post it is an overhand knot
    wrong: [{ id: 'clove', label: 'Ends not crossed', flip: ['x1'], expect: { det: 1 },
      why: 'The end went under the diagonal but not under the standing part, so this is only a clove hitch. It does not grip nearly as hard.' }],
  });

  add({
    id: 'two-half-hitches',
    fig: {
      view: [0, 60, 345, 170],
      objects: [{ type: 'post', from: [290, 30], to: [290, 260], w: 40 }],
      x: { h1: [200, 110], h2: [222, 110], l1: [222, 140], h3: [128, 110], h4: [150, 110], l2: [150, 162] },
      ropes: [{
        split: 1,
        pts: [[-30, 110], [60, 110], '|', 'h3-', 'h4+', [175, 110], 'h1-', 'h2+', [262, 110, 1], [290, 110, 1], [312, 111, 1], [321, 117, 0], [310, 124, -1], [290, 127, -1],
          [270, 130, -1], [259, 135, 0], [248, 140, 0], 'l1-', [205, 140], '|', [199, 128], 'h1+', [203, 94], [214, 89], [223, 96], 'h2-', [222, 126], 'l1+', [217, 157], [200, 163], [175, 162], '|',
          'l2-', [134, 160], [127, 146], 'h3+', [131, 94], [142, 89], [151, 96], 'h4-', [150, 127], 'l2+', [150, 185], [146, 210], '|'],
      }],
    },
    code: 'U1- O2- U3- O4- O5 U6 U7- O3- U4- O7- U8- O1- U2- O8- / U5 O6',
    closure: ['0'], expect: { det: 9, amphichiral: false, jones: 't^2 + 2t^4 - 2t^5 + t^6 - 2t^7 + t^8' }, // two same-handed hitches
    wrong: [{ id: 'cow', label: 'Hitches made opposite ways', flip: ['h3', 'h4', 'l2'], expect: { det: 9, amphichiral: true, jones: '-t^-3 + t^-2 - t^-1 + 3 - t + t^2 - t^3' },
      why: 'The second hitch goes the opposite way to the first. Together they make a cow hitch around the standing part, which can slip. Make both hitches the same way so they form a clove hitch.' }],
  });

  add({
    id: 'round-turn',
    fig: {
      view: [0, 55, 345, 180],
      objects: [{ type: 'post', from: [290, 20], to: [290, 260], w: 40 }],
      x: { h1: [200, 100], h2: [222, 100], l1: [222, 147], h3: [128, 100], h4: [150, 100], l2: [150, 170] },
      ropes: [{
        split: 1,
        pts: [[-30, 100], [60, 100], '|', 'h3-', 'h4+', [175, 100], 'h1-', 'h2+', [262, 100, 1], [290, 100, 1], [312, 101, 1], [321, 107, 0], [310, 113, -1], [290, 115, -1], [270, 117, -1],
          [259, 121, 0], [270, 124, 1], [290, 124, 1], [312, 125, 1], [321, 131, 0], [310, 137, -1], [290, 139, -1], [270, 141, -1], [259, 145, 0], [248, 147, 0], '|',
          'l1-', [205, 147], [199, 134], 'h1+', [203, 84], [214, 79], [223, 86], 'h2-', [222, 120], 'l1+', [217, 163], [200, 170], [175, 170], '|',
          'l2-', [134, 168], [127, 154], 'h3+', [131, 84], [142, 79], [151, 86], 'h4-', [150, 120], 'l2+', [150, 192], [146, 215], '|'],
      }],
    },
    code: 'U1- O2- U3- O4- O5 U6 O7 U8 U9- O3- U4- O9- U10- O1- U2- O10- / U5 O6 U7 O8',
    closure: ['0'], expect: { det: 9, amphichiral: false, jones: 't^2 + 2t^4 - 2t^5 + t^6 - 2t^7 + t^8' },
    wrong: [{ id: 'cow', label: 'Hitches made opposite ways', flip: ['h3', 'h4', 'l2'], expect: { det: 9, amphichiral: true, jones: '-t^-3 + t^-2 - t^-1 + 3 - t + t^2 - t^3' },
      why: 'The two half hitches go opposite ways, making a cow hitch on the standing part that can slip. Both hitches should go the same way.' }],
  });

  add({
    id: 'slip-knot',
    fig: {
      view: [20, 10, 240, 225],
      x: { a: [135, 168], b: [178, 158], b2: [190, 145], c: [106, 80], c2: [116, 68] },
      ropes: [{
        split: 2,
        pts: [[-30, 176], [40, 176], [95, 174], '|', 'a-', 'b+', 'b2+', [210, 122], [205, 72], [170, 44], [130, 46], 'c2-', 'c-', [108, 125], 'a+', [150, 200], [170, 215], '|',
          [182, 196], 'b-', [150, 120], 'c+', [88, 60], [85, 46], [96, 40], [104, 52], 'c2+', [162, 108], 'b2-', [212, 168], [228, 188], '|'],
      }],
    },
    code: 'U1+ O2+ O3- U4- U5+ O1+ U2+ O5+ O4- U3-',
    closure: ['0'], expect: { det: 1, jones: '1' }, // pull the end and it is gone
  });

  add({
    id: 'figure-eight-loop',
    fig: {
      view: [0, 70, 350, 375],
      x: scx(F8X, 1.6, 0, 0),
      ropes: [{
        bight: true, tail: 1, split: 1, spread: [21, 34], labels: { start: 'Standing part', end: 'Tail' },
        pts: sc([...F8, [150, 180], '|', [154, 212], [156, 250], '|'], 1.6, 0, 0),
      }],
    },
    code: 'O1- O2+ U3+ U4- O5- O6+ U7+ U8- O9- O3+ U2+ U10- O8- O11+ U12+ U5- U6+ U13- O14- O7+ U15+ U1- O4- O16+ U11+ U14- O13- O12+ U16+ U9- O10- O15+',
  });

  add({
    id: 'figure-eight-follow-through',
    fig: {
      view: [0, 70, 350, 390],
      objects: [{ type: 'ring', c: [246, 398], r: 26, ry: 12, w: 9 }],
      x: { ...scx(F8X, 1.6, 0, 0), r1: [240, 386], r2: [240, 410] },
      ropes: [{
        retrace: true, tail: 1, split: 1, labels: { start: 'Standing part', end: 'Tail' },
        pts: sc([...F8, [150, 180], '|', [152, 205]], 1.6, 0, 0),
        loop: [[236, 362], 'r1+', 'r2-', [238, 430], [262, 440], [290, 420], [292, 380], [282, 352], '|'],
        back: [[14, 5], [1, 6]],
      }],
    },
    code: 'O1- O2+ U3+ U4- O5- O6+ U7+ U8- O9- O3+ U2+ U10- O8- O11+ U12+ U5- O13 U14 U6+ U15- O16- O7+ U17+ U1- O4- O18+ U11+ U16- O15- O12+ U18+ U9- O10- O17+ / O14 U13',
  });

  add({
    id: 'water-knot',
    fig: {
      view: [0, 0, 370, 360],
      x: scx(OHX, 1.5, 0, 10),
      ropes: [
        { look: 'tape', w: 16, labels: { start: 'Tape 1', end: 'End 1' },
          pts: sc([...OH, '|'], 1.5, 0, 10) },
        { look: 'tape', w: 16, color: 'd', enter: true, labels: { start: 'Tape 2', end: 'End 2' }, labelAt: 0,
          pts: [[-40, -10], [10, 30], '|4'],
          follow: { rope: 0, from: 19, to: 0.6, side: -1, back: [[12.5, 5], [0.6, 6]] } },
      ],
    },
    code: 'U1- U2+ O3+ O4- U5- U6+ O2+ O7- U8- U3+ O6+ O9- / O10+ O5- U4- U11+ O12+ O1- U9- U10+ O11+ O8- U7- U12+',
  });

  add({
    id: 'timber-hitch',
    fig: {
      view: [50, 55, 290, 150],
      objects: [{ type: 'post', from: [290, -20], to: [290, 260], w: 40 }],
      x: { h1: [124, 108], h2: [150, 108] },
      ropes: [{
        split: 2, labelAt: 1,
        pts: [[20, 108], [60, 108], [96, 108], '|', 'h1-', 'h2+', [230, 108], [262, 108, -1], [290, 108, -1], [312, 112, -0.5], [320, 124, 0], [310, 138, 1], [290, 146, 1], [266, 150, 0.5], [235, 152], [190, 152], [150, 152], '|',
          [122, 150], [112, 132], 'h1+', [118, 84], [136, 78], [150, 88], 'h2-', [158, 132], '|',
          ...coil({ at: [170, 152], dir: [1, 0], halves: 6, pitch: 20, half: 14, side: -1 }).slice(1), '|'],
      }],
    },
    code: 'U1- O2- U3 O4 O5- U6- O7- U8- O9- U10- O1- U2- O10- U9- O8- U7- O6- U5- / O3 U4',
  });

  // trucker's hitch: a slipped loop made from the standing part (the bight comes from the load side, so
  // pulling the end locks it), the end round a rail and back through the loop, then two half hitches.
  add({
    id: 'truckers-hitch',
    fig: {
      view: [60, -20, 290, 540],
      objects: [{ type: 'bar', from: [40, 472], to: [380, 472], w: 18 }],
      x: { q: [178, 129], u1: [205, 111], u2: [275, 111], w1: [205, 189], w2: [275, 189], p1: [228, 269], p2: [252, 269],
        h1: [228.0, 337.8], h2: [228.0, 313.6], l1: [261.0, 313.6], h3: [228.0, 417.0], h4: [228.0, 392.8], l2: [285.2, 392.8] },
      ropes: [{
        split: 2, labelAt: 1,
        pts: [[300, -40], [296, -10], [290, 20], '|', [277, 60], 'u2-', 'w2+', [275, 240], [266, 262], 'p2', 'p1', [214, 262], [205, 240], 'w1+', 'u1-', [205, 80], '|',
          [196, 58], [176, 54], [162, 70], [166, 102], 'q+', [170, 150], [178, 175], 'w1-', [240, 195], 'w2-', [300, 175], [310, 150], [300, 125], 'u2+', [240, 105], 'u1+', 'q-', [150, 140], '|',
          [125, 170], [118, 230], [118, 380], [120, 445], [120, 472, 1], [122, 492, 0.5], [138, 502, 0], [156, 494, -0.5], [165, 472, -1], [172, 452, 0], [200, 444], [226, 434], '|',
          'h3-', 'h4+', 'h1-', 'h2+', [228, 285], 'p1-', [229, 240], [240, 226], [251, 240], 'p2+', [261.0, 285.0], '|',
          'l1-', [261.0, 332.3], [247.8, 338.9], 'h1+', [210.4, 334.5], [204.9, 322.4], [212.6, 312.5], 'h2-', [245.6, 313.6], 'l1+', [279.7, 319.1], [286.3, 337.8], [285.2, 365.3], '|',
          'l2-', [283.0, 410.4], [267.6, 418.1], 'h3+', [210.4, 413.7], [204.9, 401.6], [212.6, 391.7], 'h4-', [246.7, 392.8], 'l2+', [310.5, 392.8], [338.0, 397.2], '|'],
      }],
    },
    code: 'U1+ O2+ U3- O4- O5- U6- O7- U5- U2+ O1+ O6- U7- O8 U9 U10- O11- U12- O13- U4- O3- U14- O12- U13- O14- U15- O10- U11- O15- / U8 O9',
  });

  add({
    id: 'rolling-hitch',
    fig: {
      view: [60, 60, 230, 300],
      objects: [{ type: 'post', from: [180, 20], to: [180, 380], w: 40 }],
      x: { r1: [172, 172], r2: [172, 218], e1: [187, 107] },
      ropes: [{
        split: 1, labelAt: 1,
        pts: [[172, 420, 1], [172, 330, 1], '|', [172, 250, 1], 'r2@1', 'r1@1', [173, 150, 1], [184, 140, 1], [200, 139, 1], [209, 143, 0], [200, 150, -1], [180, 155, -1], [160, 160, -1], [151, 166, 0], [160, 168, 1], 'r1@2', [200, 182, 1],
          [209, 187, 0], [200, 196, -1], [180, 201, -1], [160, 206, -1], [151, 212, 0], '|', [160, 213, 1], 'r2@2', [200, 228, 1], [209, 233, 0], [200, 225, -1], [180, 180, -1], [160, 128, -1], [151, 121, 0], '|',
          [160, 119, 1], 'e1@2', [200, 100, 1], [209, 97, 0], [200, 92, -1], [180, 89, -1], [160, 88, -1], [151, 90, 0], [160, 92, 1], 'e1@1', [210, 118, 1], [245, 130, 1], [275, 140, 1], '|'],
      }],
    },
    code: 'U1+ O2+ U3+ O4+ O5+ O6 U7 O8- U4+ O3+ O9+ O10 O11- U12 U2+ O1+ O13 U11- U14 U9+ U8- U5+ O15 O16- U17 O18 U16- / O17 U18 U15 U6 O7 U10 O14 O12 U13',
  });

  add({
    id: 'anchor-bend',
    fig: {
      view: [70, 0, 220, 290],
      objects: [{ type: 'ring', c: [178, -10], r: 60, w: 10 }],
      x: { t1: [158, 62], t2: [173, 62], t3: [188, 62], t4: [203, 62], s1: [158, 150], s2: [158, 215], s3: [158, 190], l1: [185, 215] },
      ropes: [{
        split: 1,
        pts: [[158, 340], [158, 270], '|', 's2-', 's3+', 's1+', [158, 100, 1], 't1@1', [158, 47, 1], [160, 32, 0.5], [166, 24, 0], [172, 30, -0.5], [173, 47, -1], 't2@-1', [173, 78, -1], [178, 88, 0],
          [186, 80, 1], 't3@1', [188, 47, 1], [190, 32, 0.5], [196, 24, 0], [202, 30, -0.5], [203, 47, -1], 't4@-1', [203, 78, -1], [206, 90, 0], [212, 106, 1], '|',
          [214, 130], [196, 150], 's1-', [128, 148], [118, 120], [125, 86], [140, 66], 't1', 't2', 't3', 't4', [224, 62], [244, 74], '|', [250, 112], [244, 178], [216, 212], 'l1-', 's2+', [138, 210], [130, 195], [140, 186], 's3-',
          [178, 193], [187, 202], 'l1+', [184, 240], [180, 265], '|'],
      }],
    },
    code: 'U1- O2- O3+ O4- O5 U6 U7- O8- O9 U10 U11- U3+ U4- O7- U8- O11- U12- O1- U2- O12- / O10 U9 O6 U5',
  });

  add({
    id: 'cleat-hitch',
    fig: {
      view: [30, 30, 300, 260],
      objects: [{ type: 'cleat', c: [192, 150], len: 180 }, { type: 'horn', from: [78, 150], to: [306, 150], w: 20, look: 'metal' }],
      x: { d1: [175, 150], d2: [225, 150], xx: [200, 120], ld: [262, 196], e1: [140, 150], e2: [140, 91] },
      ropes: [{
        split: 1,
        pts: [[20, 330], [110, 270], '|', [200, 240], [245, 222], 'ld@0', [263, 172], [262, 150, -1], [256, 120], [225, 104], [160, 104], [124, 118], [118, 150, -1], [124, 180], [142, 195], '|',
          'd1@1', 'xx@1', [226, 97, 1], [262, 96, 1], [290, 118, 0.5], [296, 150, -1], [296, 182], [284, 202], 'ld@1', 'd2@1', 'xx@2', [172, 92, 1], 'e2@1', [130, 90], '|',
          [100, 110], [88, 150, -1], [95, 184, 0.5], [122, 192, 1], [136, 172, 1], 'e1@1', 'e2-', [139, 64], [138, 40], '|'],
      }],
    },
    code: 'U1- U2 U3+ U4+ O5- U6 U7- O8 U9- O3+ U10 O1- O11 O9- O4+ O12- U13 O7- O14 U5- U12- / O13 O6 U14 U8 U11 O2 O10',
  });

  add({
    id: 'double-fishermans',
    fig: {
      view: [0, 60, 360, 150],
      ropes: [
        { color: 'a', labels: { start: 'Rope 1', end: 'End' },
          pts: [[-30, 112], [40, 112], [180, 112], [258, 112], '|', [276, 108], [270, 94],
            ...coil({ at: [262, 135], dir: [-1, 0], halves: 4, pitch: 28, half: 40, side: 1 }).slice(1), '|',
            [196, 106, 1], [200, 126], [214, 135], [300, 135], [330, 135], '|'] },
        { color: 'c', labels: { start: 'Rope 2', end: 'End' },
          pts: [[390, 158], [320, 158], [180, 158], [102, 158], '|', [84, 162], [90, 176],
            ...coil({ at: [98, 135], dir: [1, 0], halves: 4, pitch: 28, half: 40, side: 1 }).slice(1), '|3',
            [164, 164, 1], [160, 144], [146, 135], [60, 135], [30, 135], '|'] },
      ],
    },
    code: 'U1- O2- U3- O4- U5+ O6+ U7+ O8+ U9+ O9+ O10+ O11- U12- U13+ U8+ O7+ O14+ O15- U16- U17+ U6+ O5+ O17+ U14+ O13+ U10+ / U11- O12- U15- O16- U18+ O19+ U20+ O21+ U22+ O22+ O23+ O1- U2- U24+ U21+ O20+ O25+ O3- U4- U26+ U19+ O18+ O26+ U25+ O24+ U23+',
  });

  // prusik: a cord loop wrapped three times round a rope. Traced along the cord: one leg, its wraps going up,
  // the bridge down the back, the other strand's wraps (wound the other way) and the second leg.
  add({
    id: 'prusik',
    fig: {
      view: [110, 70, 230, 370],
      ropes: [
        { color: 'a', labels: { start: 'Rope', end: null }, pts: [[200, 20], [200, 200], [200, 425], '|'] },
        { color: 'c', w: 9, startEnd: true, labels: { start: 'Cord loop', end: null }, labelAt: 0,
          pts: [[330, 400], [300, 330], [282, 300], '|', [262, 262], [232, 240],
            ...coil({ at: [200, 236], dir: [0, -1], halves: 6, pitch: 13, half: 16, side: 1 }), '|',
            [222, 214, -3], [222, 234, -3], [206, 244, -3], [188, 250, -3], [170, 268, -2], [172, 290, -1],
            ...coil({ at: [200, 284], dir: [0, -1], halves: 5, pitch: 13, half: 16, side: -1 }), '|',
            [244, 262], [276, 320], [292, 400], '|'] },
      ],
    },
    code: 'O1+ U2+ O3+ U4+ O5+ U6+ O7- U8- O9- U10- O11- U12- / O13+ O6+ U5+ O4+ U3+ O2+ U1+ U13+ U7- O12- U11- O10- U9- O8-',
  });

  add({
    id: 'taut-line-hitch',
    fig: {
      view: [110, 20, 180, 285],
      objects: [{ type: 'post', from: [200, 248], to: [200, 330], w: 18 }],
      x: { u1: [190, 111], h1: [225, 62], h2: [225, 94], l1: [188, 56] },
      ropes: [{
        split: 1, labelSide: 1,
        pts: [[225, -30], [225, 20], 'h1-', 'h2+', [225, 160], [225, 220], [222, 252, 1], [214, 266, 1], [200, 271, 1], [186, 267, 0], [176, 256, -0.5], '|',
          [166, 236], [160, 200], [160, 140], [160, 112], 'u1-', [200, 112], '|',
          ...coil({ at: [225, 118], dir: [0, 1], halves: 4, pitch: 28, half: 26, side: -1 }), '|',
          [225, 180, 1], [192, 182], [186, 150], 'u1+', 'l1-', [190, 40], [205, 42], 'h1+', [248, 74], [244, 92], 'h2-', [204, 88], [192, 74], 'l1+', [176, 40], [160, 34], '|'],
      }],
    },
    code: 'U1- O2- O3+ U4+ O5+ U6+ O7+ U8+ O9 U10- U3+ O4+ U5+ O6+ U7+ O8+ O10- U11- O1- U2- O11- / U9',
  });

  add({
    id: 'uni-knot',
    fig: {
      view: [20, 60, 260, 170],
      objects: [{ type: 'ring', c: [52, 147], r: 12, ry: 15, w: 5 }, { type: 'hook', eye: [52, 147], len: 70, r: 18 }],
      x: { e1: [63, 141], e2: [42, 155] },
      ropes: [{
        w: 7, split: 1, labelAt: 1,
        pts: [[330, 140], [260, 140], [140, 140], [90, 140], '|', 'e1+', 'e2-', [34, 166], [50, 177], [72, 170], [92, 157], [200, 156], [236, 156], '|',
          [256, 152], [264, 140, 1], [262, 122], [246, 102], [210, 98], [176, 108], [154, 120],
          ...coil({ at: [150, 148], dir: [1, 0], halves: 12, pitch: 14, half: 22, side: -1 }), '|',
          [240, 124], [248, 110], '|'],
      }],
    },
    code: 'U1+ O2- U3- O4- U5- O6- U7- O8- U9- O10- U11- O12- U13- O14 U15 U16+ O17+ U18+ O19+ U20+ O21+ U22+ O23+ U24+ O25+ U26+ O27+ O1+ O13- O16+ U17+ U12- O11- O18+ U19+ U10- O9- O20+ U21+ U8- O7- O22+ U23+ U6- O5- O24+ U25+ U4- O3- O26+ U27+ U2- / O15 U14',
  });

  // Palomar: the overhand-loop path (turned and scaled) with the hook's eye at the far end of its loop;
  // the finished loop lies round the hook's shank (a thin bar, so the loop can pass behind it).
  add({
    id: 'palomar',
    fig: {
      view: [60, -30, 440, 540],
      objects: [{ type: 'ring', c: [230, 282], r: 10, ry: 22, w: 6 }, { type: 'hook', eye: [230, 297], len: 180, r: 30 },
        { type: 'bar', from: [230, 310], to: [230, 477], w: 7 }],
      x: { a: [223.2, 85.0], b: [169.6, 130.9], c: [329.4, 188.5], e1: [220.2, 280.3], e2: [239.8, 283.7] },
      ropes: [{
        bight: true, tail: 1, split: 1, spread: [27, 40], w: 9, labels: { start: 'Line', end: 'Tag end' },
        pts: [[451.5, -48.3], [352.1, 3.4], [275.5, 46.9], '|', 'a-', 'b+', [150.8, 205.7], [194.8, 272.9], 'e1+', 'e2-', [265.2, 286.8], [321.8, 250.1], '|', 'c-', [293.3, 126.1], 'a+', [160.4, 50.9], '|',
          [99.8, 66.2], [82.0, 115.2], 'b-', [237.4, 164.2], 'c+', [398.3, 203.1], [460.0, 210.7], '|', [478, 262], [450, 318], [380, 342], [300, 346], [255, 348, 1], [234, 362, 1], [230, 390, 0], [230, 412, -1], '|'],
      }],
    },
    code: 'U1+ U2- O3- O4+ O5 U6 U7+ U8- O9- O1+ U4+ U10- O11- O7+ O12 U13 O8- O14+ U15+ U3- O2- O16+ U14+ U11- U17 O18 O10- O15+ U16+ U9- / O6 U5 U18 O17 / U12 O13',
  });

  add({
    id: 'overhand-loop',
    fig: {
      view: [0, 45, 420, 410],
      x: scx(OHX, 1.6, 40, 100),
      ropes: [{
        bight: true, tail: 1, split: 1, spread: [19, 30], labels: { start: 'Standing part', end: 'Tail' },
        pts: sc([...OH, [22, 16], '|', [4, 0], [-6, -14], '|'], 1.6, 40, 100),
      }],
    },
    code: 'U1+ U2- O3- O4+ U5+ U6- O7- O1+ U4+ U8- O9- O5+ O6- O10+ U11+ U3- O2- O12+ U10+ U9- O8- O11+ U12+ U7-',
  });

  add({
    id: 'girth-hitch',
    fig: {
      view: [60, 20, 260, 250],
      objects: [{ type: 'bar', from: [40, 90], to: [340, 90], w: 18 }],
      x: { g1: [160, 186], g2: [210, 186] },
      ropes: [{
        color: 'd', labels: { start: 'End', end: 'End' }, startEnd: true,
        pts: [[150, 262], [154, 222], 'g1@2', [158, 140], [158, 110, -1], [158, 90, -1], [156, 68, -0.5], [146, 58, 0], [134, 66, 0.5], [130, 90, 1], [130, 130, 1], [134, 172, 1], 'g1@1', [185, 194, 1], 'g2@1',
          [236, 172, 1], [240, 130, 1], [240, 90, 1], [236, 66, 0.5], [224, 58, 0], [214, 68, -0.5], [212, 90, -1], [212, 110, -1], [212, 140], 'g2@2', [216, 222], [220, 262]],
      }],
    },
    code: 'O1- U2 O3 U1- U4+ O5 U6 O4+ / U3 O2 O6 U5',
  });

  add({
    id: 'sheepshank',
    fig: {
      view: [20, 50, 330, 175],
      x: { sx: [91, 100], l1: [112, 140], l2: [112, 180], l3: [92, 180], l4: [92, 140], sy: [269, 180], r1: [248, 140], r2: [248, 100], r3: [268, 100], r4: [268, 140] },
      ropes: [{
        split: 1, labels: { start: 'Standing part', end: 'Other end' },
        pts: [[-30, 100], [30, 100], '|', 'sx-', [110, 108], 'l1+', 'l2+', [110, 200], [95, 206], [86, 194], 'l3-', 'l4-', 'sx+', [93, 84], [110, 78], [140, 94], '|',
          [200, 98], 'r2-', 'r3+', [290, 100], [304, 120], [290, 140], 'r4+', 'r1-', [180, 140], 'l1-', 'l4+', [70, 140], [54, 160], [70, 180], 'l3+', 'l2-', [180, 182], '|',
          [220, 184], [250, 202], [268, 196], 'sy+', 'r4-', 'r3-', [272, 84], [265, 74], [250, 80], 'r2+', 'r1+', [250, 172], 'sy-', [310, 180], [338, 180], '|'],
      }],
    },
    code: 'U1- O2- O3+ U4+ U5- O1- U6+ O7+ O8- U9- U2- O5- O4+ U3+ O10- U8- U7+ O6+ O9- U10-',
  });

  const api = { KNOTS, byId: Object.fromEntries(KNOTS.map((k) => [k.id, k])) };
  if (typeof window !== 'undefined') window.KnotsData = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})();
