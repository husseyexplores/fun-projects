/* notation.html: move cards (small auto-playing cubes) and the "try it yourself" sandbox. */
(() => {
  'use strict';
  const CC = window.CubeCore;
  const $ = (id) => document.getElementById(id);

  // [moves, description, view?] per card grid
  const CARDS = {
    'cards-faces': [
      ['R', 'Right face clockwise: right side up.'], ['L', 'Left face clockwise: left side down.', 'left'],
      ['U', 'Top clockwise: front stickers go left.'], ['D', 'Bottom clockwise: front stickers go right.', 'bottom'],
      ['F', 'Front face clockwise.'], ['B', 'Back face clockwise (as seen from behind).', 'back'],
    ],
    'cards-mod': [["R'", 'Right side down.'], ['R2', 'Half turn.'], ["U'", 'Top counter-clockwise: front stickers go right.'], ['U2', 'Half turn of the top.'], ["L'", 'Left side up.', 'left'], ["F'", 'Front counter-clockwise.']],
    'cards-slice': [['M', 'Middle slice, follows L (front goes down).'], ["M'", 'Middle slice up.'], ['M2', 'Middle slice half turn.'], ['E', 'Equator, follows D.'], ['S', 'Standing slice, follows F.']],
    'cards-wide': [['r', 'R + middle slice (= Rw).'], ["r'", 'Two right layers down.'], ['l', 'L + middle slice.', 'left'], ['f', 'F + S slice (two front layers).'], ['u', 'U + E slice.'], ['d', 'D + E slice.', 'bottom']],
    'cards-rot': [['x', 'Whole cube, like R.'], ['y', 'Whole cube, like U.'], ['z', 'Whole cube, like F.']],
    'cards-trig': [
      ["R U R' U'", 'The "four moves" from the beginner method (often called the sexy move). Right side up, push with right hand, right side down, push with left hand. Six of them in a row brings the cube back.'],
      ["L' U' L U", 'The left-hand version: left side up, push with left, left side down, push with right.'],
      ["R' F R F'", 'The "sledgehammer". Ends many OLLs and PLLs.'],
      ["R U R' U R U2 R'", 'Sune: 2-look OLL and the beginner yellow-edges step.'],
    ],
  };
  for (const [id, cards] of Object.entries(CARDS)) {
    const holder = $(id);
    for (const [moves, text, view] of cards) {
      const card = document.createElement('div');
      card.className = 'card move-card';
      const cube = document.createElement('div');
      cube.setAttribute('data-cube', '');
      cube.setAttribute('data-mini', '');
      cube.setAttribute('data-solved', '');
      cube.setAttribute('data-alg', moves);
      cube.setAttribute('data-size', id === 'cards-trig' ? '130' : '110');
      if (view) cube.setAttribute('data-view', view);
      cube.setAttribute('aria-label', 'Play ' + moves);
      card.appendChild(cube);
      const txt = document.createElement('div');
      txt.innerHTML = `<div class="big">${moves.replace(/'/g, '′')}</div><p>${text}</p>`;
      card.appendChild(txt);
      holder.appendChild(card);
    }
  }

  /* ---- sandbox ---- */
  const box = $('sandbox-cube'), whiteTop = $('sb-white');
  let player = null, history = [];
  // "White on top" = how you hold the cube while scrambling (WCA: white top, green front; x2 from the guide's yellow top, blue front)
  const freshCube = () => new CC.Cube('cfop').apply(whiteTop.checked ? 'x2' : '');
  const showHistory = () => { $('history').textContent = history.length ? history.join(' ') : 'Moves you make show up here.'; };
  function build() {
    box.innerHTML = '';
    player = new CubeUI.Player(box, { bare: true, size: 230, solvedStart: true, onTurn: (m) => { history.push(m.text); showHistory(); } });
    player.setState(freshCube());
    history = []; showHistory();
  }
  function run(str) {
    const err = $('alg-error');
    err.textContent = '';
    let moves;
    try { moves = CC.parse(str); } catch (e) { err.textContent = "Couldn't read that: " + e.message.split(' in:')[0]; return; }
    for (const m of moves) history.push(m.text);
    showHistory();
    player.queueMoves(moves);
  }
  const pad = $('movepad');
  for (const mv of ['R', "R'", 'L', "L'", 'U', "U'", 'D', "D'", 'F', "F'", 'B', "B'", 'M', "M'", 'E', 'S', 'r', 'l', 'x', 'y', 'z', 'R2', 'U2', 'M2']) {
    const b = document.createElement('button');
    b.type = 'button'; b.textContent = mv.replace(/'/g, '′');
    b.addEventListener('click', () => run(mv));
    pad.appendChild(b);
  }
  $('alg-play').addEventListener('click', () => run($('alg-input').value));
  $('alg-input').addEventListener('keydown', (e) => { if (e.key === 'Enter') run(e.target.value); });
  $('sb-reset').addEventListener('click', build);
  whiteTop.addEventListener('change', build);
  $('sb-undo').addEventListener('click', () => {
    if (!history.length || history[history.length - 1].startsWith('(')) return;
    const last = history.pop(); showHistory();
    player.queueMoves(CC.invertMoves(CC.parse(last)));
  });
  $('sb-scramble').addEventListener('click', () => {
    const sc = CC.scramble();
    player.setState(freshCube().apply(sc));
    history = [`(scramble: ${sc})`];
    showHistory();
  });
  build();
})();
