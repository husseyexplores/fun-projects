/* patterns.html: pattern cards (each a small 3D cube showing the result) and a "make your own" cube.
   Every pattern was checked in the cube model: the descriptions say what the algorithm really makes. */
(() => {
  'use strict';
  const CC = window.CubeCore;
  const $ = (id) => document.getElementById(id);

  // [name, algorithm, what you get]
  const EASY = [
    ['Checkerboard', 'M2 E2 S2', 'Every face becomes a checkerboard of its own color and the opposite color. Three half turns of the middle slices. The same thing with face turns: <code>R2 L2 U2 D2 F2 B2</code>.'],
    ['Stripes and checkers', 'R2 L2 F2 B2', 'Checkerboards on top and bottom, stripes down the four sides. Only four moves.'],
    ['Six spots', "U D' R L' F B' U D'", 'Every face is solid except its center, which shows another color. Each pair of opposite faces turns in opposite directions.'],
    ['Spots with slices', "M E M' E'", 'The same spots, made by moving the centers instead of the faces: slice moves are the only moves that move centers.'],
    ['Four spots', "F2 B2 U D' R2 L2 U D'", 'Spots on the four sides only. Top and bottom stay solid.'],
    ['Bars', 'M2 E2', 'Stripes on four faces, checkerboards on the front and back.'],
    ['H on two faces', 'M2 U2 M2 U2', 'An H on the front and the back. Underneath, it swaps two pairs of edges: top-front with top-back, and bottom-front with bottom-back.'],
    ['Two checkerboards', 'U2 F2 U2 F2 B2 U2 F2 D2', 'Checkerboards on the left and right faces only.'],
    ['Zigzag', 'R L B F R L B F R L B F', 'Zigzags around the four sides. The same four moves, three times.'],
    ['Tetris', "L R F B U' D' L' R'", 'Staircase blocks on every face, like falling Tetris pieces.'],
    ['Six T\'s', "F2 R2 U2 F' B D2 L2 F B", 'A T on every face.'],
  ];
  const CLASSIC = [
    ['Cube in a cube', "F L F U' R U F2 L2 U' L' B D' B' L2 U", 'A small 2×2×2 cube seems to sit in one corner of the big one.'],
    ['Cube in a cube in a cube', "U' L' U' F' R2 B' R F U B2 U B' L U' F U R F'", 'Three nested cubes in one corner: 1×1, 2×2 and the whole cube.'],
    ['Superflip', "U R2 F B R B2 R U2 L B2 R U' D' R2 F R' L B2 U2 F2", 'Every edge is flipped in place; corners and centers are solved. It looks almost solved, yet it is one of the hardest positions: it needs 20 moves, the most any position ever needs.'],
    ['Crosses', "U F B' L2 U2 L2 F' B U2 L2 U", 'A plus sign on every face.'],
    ['Gift box', "U B2 R2 B2 L2 F2 R2 D' F2 L2 B F' L F2 D U' R2 F' L' R'", 'Plus signs on top and bottom and stripes around the sides, like ribbon on a present.'],
    ['Vertical stripes', "F U F R L2 B D' R D2 L D' B R2 L F U F", 'Three-color stripes all the way around the sides. Top and bottom stay solid.'],
    ['Diagonals', "F U2 L F L' B L U B' R' L' U R' D' F' B R2", 'Every face is split in two along a diagonal (often called exchanged peaks).'],
    ['Twisted checkerboard', "F B2 R' D2 B R U D' R L' D' F' R2 D F2 B'", 'Checkerboards again, but each face mixes its color with a neighboring color instead of the opposite one.'],
    ['Kilt', "U' R2 L2 F2 B2 U' R L F B' U F2 D2 R2 L2 F2 U2 F2 U' F2", 'Three colors on each face: one for the center, one for the edges, one for the corners.'],
    ['Tablecloth', "R L U2 F' U2 D2 R2 L2 F' D2 F2 D R2 L2 F2 B2 D B2 L2", 'A checked pattern with a different look on every face.'],
    ['Spiral', "L' B' D U R U' R' D2 R2 D L D' L' R' F U", 'A spiral curls around each face.'],
    ['Spots + checkerboard', "U D' R L' F B' U D' M2 E2 S2", 'Patterns add up: this is Six spots followed by Checkerboard.'],
  ];

  // How many times in a row an algorithm must be done to get back to solved.
  function order(alg) {
    const moves = CC.parse(alg);
    const c = new CC.Cube('cfop');
    for (let k = 1; k <= 5000; k++) {
      c.apply(moves);
      const n = c.clone();
      n.normalize();
      if (n.isSolved()) return k;
    }
    return null;
  }
  const orderText = (n) => (n === 1 ? 'Does nothing in the end' : n === 2 ? 'Do it again to undo it' : `Back to solved after ${n} in a row`);
  // Exactly as the moves leave it (no turning the whole cube back): slice moves carry the centers along.
  const patternFacelets = (alg) => new CC.Cube('cfop').apply(alg).faceletString();

  function cards(holder, list) {
    for (const [name, alg, text] of list) {
      const card = document.createElement('div');
      card.className = 'card pattern';
      card.innerHTML = `<div class="pattern-cube" data-cube data-bare data-keep data-setup="${alg}" data-size="150" aria-label="${name}"></div>
        <div><h3>${name}</h3><p>${text}</p><p class="pattern-alg"><code class="alg">${alg}</code></p>
        <p class="pattern-meta">${orderText(order(alg))} · ${CC.parse(alg).length} moves</p>
        <div class="btn-row"><button class="play-btn" type="button">▶ Watch it</button>
        <a class="play-btn" href="paint.html#c=${patternFacelets(alg)}">Open in Paint</a></div></div>`;
      const algP = card.querySelector('.pattern-alg');
      CubeUI.reverseToggle(algP, algP.querySelector('code'), alg, CubeUI.invertText(alg));
      card.querySelector('.play-btn').addEventListener('click', () => CubeUI.openModal({
        title: name, alg, solved: true,
        note: 'Starts solved. Press ▶ to make the pattern, or click a move to start from it. Drag to look around.',
      }));
      holder.appendChild(card);
    }
  }
  cards($('easy'), EASY);
  cards($('classic'), CLASSIC);
  CubeUI.init($('easy')); CubeUI.init($('classic'));

  /* ---- make your own ---- */
  const box = $('own-cube');
  const player = new CubeUI.Player(box, { bare: true, size: 220, solvedStart: true, speed: 2, onTurn: () => { done = 0; show(''); } });
  let done = 0;
  function show(msg) { $('own-out').innerHTML = msg; }
  function run() {
    const str = $('own-alg').value;
    let moves;
    try { moves = CC.parse(str); } catch (e) { show(`<span style="color:var(--c-r)">Couldn't read that: ${e.message.split(' in:')[0]}</span>`); return; }
    if (!moves.length) return;
    player.queueMoves(moves);
    done++;
    const n = order(str);
    show(`Done ${done} time${done === 1 ? '' : 's'}. This algorithm comes back to solved after <b>${n ?? 'more than 5000'}</b> in a row${n && n > 2 && done < n ? `: ${n - done} more to go` : ''}.`);
  }
  $('own-do').addEventListener('click', run);
  $('own-alg').addEventListener('keydown', (e) => { if (e.key === 'Enter') run(); });
  $('own-reset').addEventListener('click', async () => { await player._q; player.setState(new CC.Cube('cfop')); done = 0; show(''); });
  for (const b of document.querySelectorAll('[data-try]')) {
    b.addEventListener('click', async () => {
      $('own-alg').value = b.dataset.try;
      await player._q; player.setState(new CC.Cube('cfop')); done = 0;
      run();
    });
  }
})();
