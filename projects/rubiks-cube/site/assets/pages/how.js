/* how-it-works.html: piece explorer, links to "impossible" cubes in Paint, and a commutator builder. */
(() => {
  'use strict';
  const CC = window.CubeCore;
  const $ = (id) => document.getElementById(id);

  /* ---- piece explorer: show only one kind of piece ---- */
  const holder = $('pieces-cube');
  const show = (mask) => {
    holder.innerHTML = '';
    new CubeUI.Player(holder, { bare: true, size: 210, solvedStart: true, mask });
    for (const b of document.querySelectorAll('[data-pieces]')) b.setAttribute('aria-pressed', String(b.dataset.pieces === mask));
  };
  for (const b of document.querySelectorAll('[data-pieces]')) b.addEventListener('click', () => show(b.dataset.pieces));
  show('full');

  /* ---- links that open an impossible cube in Paint ---- */
  // facelet index of the sticker at position pos on face f
  const index = (f, pos) => {
    for (let k = 0; k < 9; k++) {
      const g = CC.gridPos(f, Math.floor(k / 3), k % 3);
      if (g.every((v, i) => v === pos[i])) return CC.FACELET_FACES.indexOf(f) * 9 + k;
    }
    return -1;
  };
  const solved = new CC.Cube('cfop').faceletString().split('');
  const swapStickers = (s, a, b) => { const t = s[a]; s[a] = s[b]; s[b] = t; };
  const flipped = solved.slice();
  swapStickers(flipped, index('U', [0, 1, 1]), index('F', [0, 1, 1]));
  const twisted = solved.slice();
  {
    const u = index('U', [1, 1, 1]), f = index('F', [1, 1, 1]), r = index('R', [1, 1, 1]);
    const [cu, cf, cr] = [twisted[u], twisted[f], twisted[r]];
    twisted[u] = cr; twisted[f] = cu; twisted[r] = cf;
  }
  const swapped = solved.slice();
  swapStickers(swapped, index('U', [0, 1, 1]), index('U', [0, 1, -1]));
  swapStickers(swapped, index('F', [0, 1, 1]), index('B', [0, 1, -1]));
  const links = { flip: flipped, twist: twisted, swap: swapped };
  for (const a of document.querySelectorAll('[data-impossible]')) a.href = 'paint.html#c=' + links[a.dataset.impossible].join('');

  /* ---- commutator builder ---- */
  const box = $('comm-cube');
  function build() {
    const out = $('comm-out');
    let A, B;
    try { A = CC.parse($('comm-a').value); B = CC.parse($('comm-b').value); } catch (e) { out.innerHTML = `<span style="color:var(--c-r)">Couldn't read that: ${e.message.split(' in:')[0]}</span>`; return; }
    const text = (ms) => ms.map((m) => m.text).join(' ');
    const a = text(A), b = text(B), ai = text(CC.invertMoves(A)), bi = text(CC.invertMoves(B));
    const all = [a, b, ai, bi].join(' ');
    // which pieces end up somewhere else (or turned) after A B A' B'
    const c = new CC.Cube('cfop').apply(all);
    const moved = c.cubies.filter((q) => !(q.pos.every((v, i) => v === q.home[i]) && c.pieceOk(q)));
    const names = moved.map((q) => pieceName(q.home));
    box.innerHTML = '';
    const mask = moved.length && moved.length <= 12 ? 'pieces:' + names.join(',') : null;
    new CubeUI.Player(box, { steps: [['A', a], ['B', b], ['A′', ai], ['B′', bi]], solvedStart: true, size: 220, mask });
    out.innerHTML = moved.length
      ? `<b>A B A′ B′ = <code class="wrap">${all}</code></b><br>It changes <b>${moved.length}</b> piece${moved.length === 1 ? '' : 's'}: ${names.join(', ')}.${mask ? ' Only those are colored on the cube.' : ''}`
      : `<b>A B A′ B′ = <code class="wrap">${all}</code></b><br>It changes nothing: A and B don't get in each other's way.`;
  }
  const pieceName = (h) => (h[1] === 1 ? 'U' : h[1] === -1 ? 'D' : '') + (h[2] === 1 ? 'F' : h[2] === -1 ? 'B' : '') + (h[0] === 1 ? 'R' : h[0] === -1 ? 'L' : '');
  $('comm-go').addEventListener('click', build);
  for (const id of ['comm-a', 'comm-b']) $(id).addEventListener('keydown', (e) => { if (e.key === 'Enter') build(); });
  for (const b of document.querySelectorAll('[data-comm]')) {
    b.addEventListener('click', () => { const [x, y] = b.dataset.comm.split('|'); $('comm-a').value = x; $('comm-b').value = y; build(); });
  }
  build();
})();
