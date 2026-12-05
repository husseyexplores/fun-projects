/* Algorithm data. OLL list from J Perm's "All 57 OLL" video description;
   2-look OLL/PLL from his beginner CFOP videos; full PLL from his "All 21 PLL" video set (jperm.net). */
((root) => {
  'use strict';

  const OLL_ALGS = {
    1: "R U2' R2' F R F' U2' R' F R F'",
    2: "L F L' U2 R U2' R' U2 L F' L'",
    3: "r' R2 U R' U r U2' r' U M'",
    4: "l L2' U' L U' l' U2 l U' M'",
    5: "l' U2 L U L' U l",
    6: "r U2' R' U' R U' r'",
    7: "r U R' U R U2' r'",
    8: "l' U' L U' L' U2 l",
    9: "R U R' U' R' F R2 U R' U' F'",
    10: "r R2' U2 R U R' U R U R r'",
    11: "S' U2 R U R' U R U2' R' S",
    12: "M' R' U' R U' R' U2 R U' R r'",
    13: "F U R U' R2' F' R U R U' R'",
    14: "R' F R U R' F' R F U' F'",
    15: "l' U' l L' U' L U l' U l",
    16: "r U r' R U R' U' r U' r'",
    17: "F R' F' R2 r' U R U' R' U' M'",
    18: "r U R' U R U2' r2 U' R U' R' U2' r",
    19: "r' R U R U R' U' M' R' F R F'",
    20: "r U R' U' M2 U R U' R' U' M'",
    21: "R U R' U R U' R' U R U2' R'",
    22: "R U2' R2' U' R2 U' R2' U2' R",
    23: "R2 D R' U2 R D' R' U2 R'",
    24: "r U R' U' r' F R F'",
    25: "F R' F' r U R U' r'",
    26: "R U2' R' U' R U' R'",
    27: "R U R' U R U2 R'",
    28: "r U R' U' r' R U R U' R'",
    29: "l D l' U l D' l2' U l U' l' U' l",
    30: "r' D' r U' r' D r2 U' r' U r U r'",
    31: "R' U' F U R U' R' F' R",
    32: "L U F' U' L' U L F L'",
    33: "R U R' U' R' F R F'",
    34: "f R f' U' r' U' R U M'",
    35: "R U2' R2' F R F' R U2' R'",
    36: "L' U' L U' L' U L U L F' L' F",
    37: "F R' F' R U R U' R'",
    38: "R U R' U R U' R' U' R' F R F'",
    39: "f' L F L' U' L' U L S",
    40: "f R' F' R U R U' R' S'",
    41: "R U R' U R U2 R' F R U R' U' F'",
    42: "R' F R F' R' F R F' R U R' U' R U R'",
    43: "R' U' F' U F R",
    44: "F U R U' R' F'",
    45: "F R U R' U' F'",
    46: "R' U' R' F R F' U R",
    47: "F R' F' R U2 R U' R' U R U2 R'",
    48: "F R U R' U' R U R' U' F'",
    49: "r U' r2' U r2 U r2' U' r",
    50: "l' U l2 U' l2' U' l2 U l'",
    51: "F U R U' R' U R U' R' F'",
    52: "R' F' U' F U' R U R' U R",
    53: "l' U' L U' L' U L U' L' U2 l",
    54: "r U R' U R U' R' U R U2 r'",
    55: "R' F U R U' R2' F' R2 U R' U' R",
    56: "r U r' U R U' R' U R U' M' U' r'",
    57: "R U R' U' M' U R U' r'"
  };

  // Categories in the order J Perm teaches them (roughly easiest -> hardest).
  const OLL_GROUPS = [
    { name: 'All Edges Oriented', note: 'The cross is already on top. These 7 are the same as 2-look OLL step 2.', cases: [21, 22, 23, 24, 25, 26, 27] },
    { name: 'All Corners Oriented', cases: [28, 57] },
    { name: 'T Shapes', cases: [33, 45] },
    { name: 'W Shapes', cases: [36, 38] },
    { name: 'Square Shapes', cases: [5, 6] },
    { name: 'P Shapes', cases: [31, 32, 43, 44] },
    { name: 'Fish Shapes', cases: [9, 10, 35, 37] },
    { name: 'C Shapes', cases: [34, 46] },
    { name: 'Small Lightning Bolts', cases: [7, 8, 11, 12] },
    { name: 'Big Lightning Bolts', cases: [39, 40] },
    { name: 'Small L Shapes', cases: [47, 48, 49, 50, 53, 54] },
    { name: 'Knight Move Shapes', cases: [13, 14, 15, 16] },
    { name: 'I Shapes', cases: [51, 52, 55, 56] },
    { name: 'Awkward Shapes', cases: [29, 30, 41, 42] },
    { name: 'No Edges Oriented (Dot)', cases: [1, 2, 3, 4, 17, 18, 19, 20] }
  ];

  const OLL_NAMES = { 21: 'H', 22: 'Pi', 23: 'Headlights (U)', 24: 'Chameleon (T)', 25: 'Bowtie (L)', 26: 'Antisune', 27: 'Sune', 28: 'Stealth', 57: 'Mummy (H)' };

  const PLL = [
    { group: 'Edges Only', cases: [
      { id: 'Ua', alg: "M2 U M U2 M' U M2" },
      { id: 'Ub', alg: "M2 U' M U2 M' U' M2" },
      { id: 'H', alg: "M2 U M2 U2 M2 U M2" },
      { id: 'Z', alg: "M' U M2 U M2 U M' U2 M2" }
    ] },
    { group: 'Corners Only', cases: [
      { id: 'Aa', alg: "x R' U R' D2 R U' R' D2 R2 x'" },
      { id: 'Ab', alg: "x R2' D2 R U R' D2 R U' R x'" },
      { id: 'E', alg: "x' (R U' R' D) (R U R' D') (R U R' D) (R U' R' D') x" }
    ] },
    { group: 'Adjacent Corner Swap', cases: [
      { id: 'T', alg: "(R U R' U') R' F R2 U' R' U' (R U R' F')" },
      { id: 'F', alg: "R' U' F' (R U R' U') R' F R2 U' R' U' R U R' U R" },
      { id: 'Ja', alg: "x R2 F R F' R U2 r' U r U2 x'" },
      { id: 'Jb', alg: "(R U R' F') (R U R' U') R' F R2 U' R'" },
      { id: 'Ra', alg: "R U' R' U' R U R D R' U' R D' R' U2 R'" },
      { id: 'Rb', alg: "R2 F R U R U' R' F' R U2 R' U2 R" }
    ] },
    { group: 'Diagonal Corner Swap', cases: [
      { id: 'V', alg: "R' U R' U' y R' F' R2 U' R' U R' F R F" },
      { id: 'Y', alg: "F R U' R' U' R U R' F' (R U R' U') R' F R F'" },
      { id: 'Na', alg: "R U R' U R U R' F' R U R' U' R' F R2 U' R' U2 R U' R'" },
      { id: 'Nb', alg: "R' U R U' R' F' U' F R U R' F R' F' R U' R" }
    ] },
    { group: 'G Perms', cases: [
      { id: 'Ga', alg: "R2 U R' U R' U' R U' R2 U' D R' U R D'" },
      { id: 'Gb', alg: "R' U' R U D' R2 U R' U R U' R U' R2 D" },
      { id: 'Gc', alg: "R2 U' R U' R U R' U R2 U D' R U' R' D" },
      { id: 'Gd', alg: "R U R' U' D R2 U' R U' R' U R' U R2 D'" }
    ] }
  ];

  // 2-look OLL (10 algs) — from the video description, with J Perm's memory tricks.
  const OLL2 = {
    edges: [
      { id: 'Line', alg: "F (R U R' U') F'", hold: 'Hold the line horizontal.', tip: 'Front clockwise, the four "sexy" moves, then undo the front turn.' },
      { id: 'L shape', alg: "f (R U R' U') f'", hold: 'Hold the L so the two yellow edges are at the FRONT and RIGHT.', tip: 'Same as the line, but the front turns are double-layer (f = F + middle slice).' },
      { id: 'Dot', alg: "F (R U R' U') F' f (R U R' U') f'", hold: 'Any angle.', tip: 'Do the Line alg (it makes an L), then the L alg. Both halves are things you already know.' }
    ],
    corners: [
      { id: 'H', name: 'H (no corners, 2 + 2 facing each way)', alg: "F (R U R' U')3 F'", tip: 'Front, sexy move three times, undo front. Hold it so the yellow side stickers face front and back.' },
      { id: 'Pi', name: 'Pi (no corners)', alg: "R U2 (R2 U' R2 U' R2) U2 R", tip: 'Put the two stickers that face away from each other on the left side. R, U2, then R2 and U\' over and over, end with U2 R.' },
      { id: 'Sune', name: 'Sune (1 corner)', alg: "R U R' U R U2 R'", tip: 'One corner solved in the front-left, yellow on the front of the front-right corner. Take the front-right pair out, move it over, then put it back with a U2.' },
      { id: 'Antisune', name: 'Antisune (1 corner)', alg: "L' U' L U' L' U2 L", tip: 'Mirror of Sune with the left hand. J Perm does this as a left-handed Sune.' },
      { id: 'L', name: 'L / Bowtie (2 corners, diagonal)', alg: "x (R' U R D') (R' U' R D) x'", tip: 'x = tilt so you face the bottom. R side goes down, up, down, up while the top/bottom push left, then right.' },
      { id: 'T', name: 'T / Chameleon (2 corners, side stickers face opposite ways)', alg: "x (L U R' U') (L' U R U') x'", tip: 'Put the solid block on the right. Face the bottom: left down, top one way, right down, top back. Then the same going up.' },
      { id: 'U', name: 'U / Headlights (2 corners, side stickers face the same way)', alg: "R2 D (R' U2 R) D' (R' U2 R')", tip: 'Headlights facing you. No clean pattern, so drill it: R2 D, R\' U2 R, D\', R\' U2 R\'.' }
    ]
  };

  // 2-look PLL (6 algs)
  const PLL2 = {
    corners: [
      { id: 'Adjacent', name: 'Adjacent corner swap (headlights on one side)', alg: "(R U R' U' R' F) R2 (U' R' U' R U R' F')", tip: 'Put the headlights on the LEFT (unsolved corners on the right). This is the T perm.' },
      { id: 'Diagonal', name: 'Diagonal corner swap (no headlights anywhere)', alg: "(F R U' R' U' R U R' F') (R U R' U' R' F R F')", tip: 'Two halves: F, move the pair in, U\', take it out, F\' — then the sledgehammer-style finish. This is the Y perm.' }
    ],
    edges: [
      { id: 'Ua', name: 'Ua (3 edges, counter-clockwise)', alg: "R U' R U R U R U' R' U' R2", tip: 'Solved edge in the back. Starts R U\', then "up and out" twice, one more up, then put everything back.' },
      { id: 'Ub', name: 'Ub (3 edges, clockwise)', alg: "R2 U R U R' U' R' U' R' U R'", tip: 'Solved edge in the back. The exact reverse of Ua.' },
      { id: 'H', name: 'H (opposite edges swap)', alg: "M2 U' M2 U2 M2 U' M2", tip: 'M2 U\' M2 U2 M2 U\' M2 — U or U\' both work here. Do M2 as ring finger then middle finger flicking up from the back.' },
      { id: 'Z', name: 'Z (adjacent edges swap)', alg: "M' U' M2 U' M2 U' M' U2 M2", tip: 'Put the edges that swap on the front and right. M\' goes UP (like L\').' }
    ]
  };

  const data = { OLL_ALGS, OLL_GROUPS, OLL_NAMES, PLL, OLL2, PLL2 };
  if (typeof module !== 'undefined' && module.exports) module.exports = data;
  root.ALGS = data;
})(typeof window !== 'undefined' ? window : globalThis);
