/* paint.html: a blank cube you color in. Paint on the 3D cube or the flat net, turn it, set up cases,
   check whether the coloring is a real cube position, and recognize OLL/PLL cases. */
(() => {
  'use strict';
  const CC = window.CubeCore, A = window.ALGS;
  const $ = (id) => document.getElementById(id);
  const KEY = 'cfop-guide-paint';
  const NAMES = { W: 'White', Y: 'Yellow', G: 'Green', B: 'Blue', R: 'Red', O: 'Orange', K: 'Blank' };
  const PALETTE = ['W', 'Y', 'G', 'B', 'R', 'O', 'K'];
  const SIDE_OF = { G: 'F', O: 'R', B: 'B', R: 'L' }; // standard scheme, yellow on top

  // The cube is a normal cube model (pieces move when you turn), and the paint belongs to each
  // piece's sticker: paint[pieceId + homeFace] = color. So turning carries the paint along.
  let cube = new CC.Cube('cfop');
  let paint = {};
  let color = null; // nothing picked until the user picks a color
  const undoStack = [];

  const colorAt = (id, face) => paint[id + face] || 'K';
  // color of the sticker currently at position pos facing `face`
  const colorOf = (c, pos, face) => { const s = c.sticker(pos, face); return colorAt(s.cubie.id, s.homeFace); };
  function facelets(c = cube) {
    let out = '';
    for (const f of CC.FACELET_FACES) for (let k = 0; k < 9; k++) {
      const col = colorOf(c, CC.gridPos(f, Math.floor(k / 3), k % 3), f);
      out += col === 'K' ? 'X' : col;
    }
    return out;
  }
  // Load a coloring: the pieces start at home and get painted where the stickers are.
  function fromFacelets(str) {
    cube = new CC.Cube('cfop');
    paint = {};
    CC.FACELET_FACES.forEach((f, i) => {
      for (let k = 0; k < 9; k++) {
        const ch = str[i * 9 + k];
        const s = cube.sticker(CC.gridPos(f, Math.floor(k / 3), k % 3), f);
        paint[s.cubie.id + s.homeFace] = /[WYGBRO]/.test(ch) ? ch : 'K';
      }
    });
  }
  // first visit: centers only (they show which color belongs on which face)
  const DEFAULT = new CC.Cube('cfop').faceletString().split('').map((c, i) => (i % 9 === 4 ? c : 'X')).join('');
  const validFacelets = (s) => typeof s === 'string' && /^[WYGBROX]{54}$/.test(s);

  /* ---------- 3D cube ---------- */
  const box = $('paint-cube');
  const size = Math.min(260, Math.max(200, window.innerWidth - 120));
  const player = new CubeUI.Player(box, {
    bare: true, size, solvedStart: true,
    colorFn: (id, f) => colorAt(id, f),
    // tapping a sticker that already has the picked color blanks it (tap again to paint it back)
    onTap: (id, f) => { if (!needColor()) return; snapshot(); paint[id + f] = toggled(colorAt(id, f)); changed(); },
    onTurn: (m) => { snapshot(); cube.applyMove(m); changed(); },
  });

  /* ---------- flat net ---------- */
  // grid rows/cols (1-based) of each face's top-left sticker in a 12 x 9 grid
  const NET = { U: [1, 4], L: [4, 1], F: [4, 4], R: [4, 7], B: [4, 10], D: [7, 4] };
  const FACE_LABEL = { U: 'Up', D: 'Down', F: 'Front', B: 'Back', R: 'Right', L: 'Left' };
  const net = $('paint-net'), cells = [];
  for (const f of Object.keys(NET)) {
    for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'net-cell' + (r === 1 && c === 1 ? ' net-center' : '');
      b.style.gridRow = NET[f][0] + r; b.style.gridColumn = NET[f][1] + c;
      b.dataset.face = f; b.dataset.r = r; b.dataset.c = c;
      if (r === 1 && c === 1) b.textContent = f;
      net.appendChild(b);
      cells.push(b);
    }
  }
  const cellSticker = (b) => cube.sticker(CC.gridPos(b.dataset.face, +b.dataset.r, +b.dataset.c), b.dataset.face);
  const cellColor = (b) => { const s = cellSticker(b); return colorAt(s.cubie.id, s.homeFace); };
  // picked color on a sticker that already has it -> blank; anything else -> picked color
  const toggled = (current) => (current === color && color !== 'K' ? 'K' : color);
  // erase: blank stickers that have the picked color (a drag that started on one); else paint
  function paintCell(b, erase) {
    const s = cellSticker(b), cur = colorAt(s.cubie.id, s.homeFace);
    const next = erase ? (cur === color ? 'K' : cur) : color;
    if (cur === next) return;
    paint[s.cubie.id + s.homeFace] = next;
    changed();
  }
  // press and drag across the net to paint several stickers; starting on a sticker that already has
  // the picked color blanks instead (that one and the others of that color you drag over)
  let painting = false, erasing = false;
  net.addEventListener('pointerdown', (e) => {
    const b = e.target.closest('.net-cell');
    if (!b) return;
    e.preventDefault();
    if (!needColor()) return;
    erasing = color !== 'K' && cellColor(b) === color;
    painting = true; snapshot(); paintCell(b, erasing);
  });
  net.addEventListener('pointermove', (e) => {
    if (!painting) return;
    const b = document.elementFromPoint(e.clientX, e.clientY)?.closest?.('.net-cell');
    if (b) paintCell(b, erasing);
  });
  addEventListener('pointerup', () => { painting = false; });
  // keyboard: Enter/Space on a focused cell paints it
  net.addEventListener('keydown', (e) => {
    const b = e.target.closest('.net-cell');
    if (b && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); if (needColor()) { snapshot(); paintCell(b, color !== 'K' && cellColor(b) === color); } }
  });

  /* ---------- palette ---------- */
  const pal = $('paint-palette');
  PALETTE.forEach((c, i) => {
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'swatch'; b.dataset.color = c;
    b.innerHTML = `<i style="background:var(--c-${c.toLowerCase()})"></i><span>${NAMES[c]}</span><kbd>${c === 'K' ? 0 : i + 1}</kbd>`;
    b.setAttribute('aria-pressed', 'false');
    b.addEventListener('click', () => pick(color === c ? null : c)); // clicking the picked color again unpicks it
    pal.appendChild(b);
  });
  function pick(c) {
    color = c;
    for (const b of pal.children) b.setAttribute('aria-pressed', String(b.dataset.color === c));
    if (c) $('paint-pick-note').textContent = '';
  }
  // painting with no color picked: point at the palette instead
  function needColor() {
    if (color) return true;
    $('paint-pick-note').textContent = 'Pick a color first.';
    pal.classList.remove('nudge'); void pal.offsetWidth; pal.classList.add('nudge');
    return false;
  }
  document.addEventListener('keydown', (e) => {
    if (e.target.tagName === 'INPUT' || e.target.closest?.('dialog') || e.ctrlKey || e.metaKey || e.altKey) return;
    const n = '1234560'.indexOf(e.key);
    if (n >= 0) pick(PALETTE[n]);
    if (e.key === 'Escape') pick(null);
    if (e.key === 'z' && undoStack.length) undo();
  });

  /* ---------- history ---------- */
  function snapshot() {
    undoStack.push({ cube: cube.clone(), paint: { ...paint } });
    if (undoStack.length > 200) undoStack.shift();
  }
  async function undo() {
    const s = undoStack.pop();
    if (!s) return;
    cube = s.cube; paint = s.paint;
    await player._q; // let any running turns finish first
    player.setState(cube.clone());
    changed();
  }

  /* ---------- turning ---------- */
  function turn(str, { setup = false } = {}) {
    const err = $('paint-error');
    err.textContent = '';
    let moves;
    try { moves = CC.parse(str); } catch (e) { err.textContent = "Couldn't read that: " + e.message.split(' in:')[0]; return; }
    if (setup) moves = CC.setupFor(moves) || CC.invertMoves(moves); // without leaving the cube rotated
    if (!moves.length) return;
    snapshot();
    for (const m of moves) cube.applyMove(m);
    player.queueMoves(moves);
    changed();
  }
  const pad = $('paint-movepad');
  for (const mv of ['R', "R'", 'L', "L'", 'U', "U'", 'D', "D'", 'F', "F'", 'B', "B'", 'M', "M'", 'E', 'S', 'x', 'y', 'z', 'R2', 'U2', 'M2']) {
    const b = document.createElement('button');
    b.type = 'button'; b.textContent = mv.replace(/'/g, '′');
    b.title = mv[0] === 'x' || mv[0] === 'y' || mv[0] === 'z' ? 'Turn the whole cube' : 'Turn ' + mv;
    b.addEventListener('click', () => turn(mv));
    pad.appendChild(b);
  }
  $('paint-do').addEventListener('click', () => turn($('paint-alg').value));
  $('paint-setup').addEventListener('click', () => turn($('paint-alg').value, { setup: true }));
  $('paint-alg').addEventListener('keydown', (e) => { if (e.key === 'Enter') turn(e.target.value); });
  $('paint-undo').addEventListener('click', undo);
  $('paint-scramble').addEventListener('click', () => turn(CC.scramble()));

  /* ---------- starting points ---------- */
  const isCenter = (h) => Math.abs(h[0]) + Math.abs(h[1]) + Math.abs(h[2]) === 1;
  const isEdge = (h) => Math.abs(h[0]) + Math.abs(h[1]) + Math.abs(h[2]) === 2;
  const STARTS = {
    blank: () => false,
    solved: () => true,
    centers: (h) => isCenter(h),
    cross: (h) => isCenter(h) || (h[1] === -1 && isEdge(h)),
    f2l: (h) => isCenter(h) || h[1] <= 0,
    oll: (h, f) => isCenter(h) || f === 'U',
    top: (h) => isCenter(h) || h[1] === 1,
  };
  for (const b of document.querySelectorAll('[data-start]')) {
    b.addEventListener('click', async () => {
      await player._q; // let any running turns finish first
      snapshot();
      const show = STARTS[b.dataset.start];
      cube = new CC.Cube('cfop');
      paint = {};
      for (const q of cube.cubies) for (const s of q.stickers) paint[q.id + s.face] = show(q.home, s.face) ? cube.scheme[s.face] : 'K';
      player.setState(cube.clone());
      changed();
    });
  }

  /* ---------- check + recognize ---------- */
  const tally = $('paint-tally');
  function showTally(counts) {
    tally.innerHTML = PALETTE.map((c) => {
      const n = counts[c === 'K' ? 'X' : c] || 0;
      const over = c !== 'K' && n > 9;
      return `<span class="tally${over ? ' over' : ''}" title="${NAMES[c]}"><i style="background:var(--c-${c.toLowerCase()})"></i>${n}${c === 'K' ? '' : '/9'}</span>`;
    }).join('');
  }
  function showCheck(res) {
    const el = $('paint-check');
    if (!res.complete) {
      el.className = 'paint-check';
      el.innerHTML = `<b>${res.counts.X} sticker${res.counts.X === 1 ? '' : 's'} still blank.</b> Color all 54 to check whether this is a real cube position.`;
    } else if (res.ok) {
      el.className = 'paint-check ok';
      el.innerHTML = '<b>✓ This is a real cube position.</b> A cube can be turned into it, so it can be solved.';
    } else {
      el.className = 'paint-check bad';
      el.innerHTML = '<b>✗ No cube can be turned into this.</b><ul>' + res.problems.map((p) => `<li>${p}</li>`).join('') + '</ul><p>Why? See <a href="how-it-works.html#laws">the three laws of the cube</a>.</p>';
    }
  }

  // Top layer as 21 stickers: 9 on top, then the top row of F, R, B, L.
  const TOP = [];
  for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) TOP.push(['U', CC.gridPos('U', r, c)]);
  for (const f of ['F', 'R', 'B', 'L']) for (let c = 0; c < 3; c++) TOP.push([f, CC.gridPos(f, 0, c)]);
  const SIDES = TOP.slice(9);
  const realColor = (c, pos, face) => c.sticker(pos, face).color;

  // Precompute every OLL and PLL case (from each of the 4 angles) once.
  let OLLS = null, PLLS = null;
  function buildCases() {
    OLLS = [];
    for (const n of Object.keys(A.OLL_ALGS)) {
      const base = CC.caseFor(A.OLL_ALGS[n]);
      for (const pre of ['', 'U', 'U2', "U'"]) {
        const c = base.clone().apply(pre);
        OLLS.push({ n, key: TOP.map(([f, p]) => (realColor(c, p, f) === 'Y' ? 1 : 0)).join('') });
      }
    }
    PLLS = [];
    const all = A.PLL.flatMap((g) => g.cases).concat([{ id: 'solved', alg: '' }]);
    for (const p of all) {
      for (const auf of ['', 'U', 'U2', "U'"]) {
        const base = CC.caseFor(p.alg + ' ' + auf);
        for (const pre of ['', 'U', 'U2', "U'"]) {
          const c = base.clone().apply(pre);
          PLLS.push({ id: p.id, alg: p.alg, auf, pre, key: SIDES.map(([f, pos]) => SIDE_OF[realColor(c, pos, f)]).join('') });
        }
      }
    }
  }
  function recognize() {
    const out = $('paint-recognize');
    if (!A) { out.textContent = ''; return; }
    if (!OLLS) buildCases();
    const top = colorOf(cube, [0, 1, 0], 'U');
    const topColor = top === 'K' ? 'Y' : top;
    const cols = TOP.map(([f, p]) => colorOf(cube, p, f));
    const nTop = cols.filter((c) => c === topColor).length;
    const lines = [];
    if (nTop === 0) {
      out.innerHTML = `<p class="muted">Paint the top layer's ${NAMES[topColor].toLowerCase()} stickers (top face and the top row of the sides) and this names the OLL case. Paint the sides too and it names the PLL.</p>`;
      return;
    }
    if (nTop !== 9) {
      lines.push(`<p>The top layer has ${nTop} ${NAMES[topColor].toLowerCase()} stickers. A real last layer always has exactly 9.</p>`);
    } else {
      const key = cols.map((c) => (c === topColor ? 1 : 0)).join('');
      const hit = OLLS.find((o) => o.key === key);
      if (key.startsWith('111111111')) lines.push('<p><b>OLL:</b> the top is already all one color (OLL skip).</p>');
      else if (hit) {
        const name = A.OLL_NAMES[hit.n] ? ` (${A.OLL_NAMES[hit.n]})` : '';
        lines.push(`<p><b>OLL:</b> this is <b>OLL ${hit.n}${name}</b>. <button class="play-btn" type="button" data-show="oll" data-n="${hit.n}">▶ Show the algorithm</button></p>`);
      } else lines.push('<p><b>OLL:</b> no OLL case looks like this. Check the top-layer stickers.</p>');
      // PLL: top all one color and every side sticker of the top layer painted
      if (key.startsWith('111111111') && SIDES.every(([f, p]) => colorOf(cube, p, f) !== 'K')) {
        // map colors to faces using the side centers if they're painted, else the standard scheme
        const faceOfColor = {};
        for (const f of ['F', 'R', 'B', 'L']) { const c = colorOf(cube, CC.FACE_NORMALS[f], f); if (c !== 'K') faceOfColor[c] = f; }
        const map = Object.keys(faceOfColor).length === 4 ? faceOfColor : SIDE_OF;
        const pk = SIDES.map(([f, p]) => map[colorOf(cube, p, f)] || '?').join('');
        const p = PLLS.find((x) => x.key === pk);
        if (!p) lines.push('<p><b>PLL:</b> no PLL case has these side colors. Check them against the centers.</p>');
        else if (p.id === 'solved') lines.push(`<p><b>PLL:</b> the top layer is solved${p.pre ? `, just turn it: <code>${CC.invert(p.pre)}</code>` : ''}.</p>`);
        else lines.push(`<p><b>PLL:</b> this is the <b>${p.id} perm</b>. <button class="play-btn" type="button" data-show="pll" data-id="${p.id}">▶ Show the algorithm</button></p>`);
      }
    }
    out.innerHTML = lines.join('');
  }
  $('paint-recognize').addEventListener('click', (e) => {
    const b = e.target.closest('[data-show]');
    if (!b) return;
    if (b.dataset.show === 'oll') {
      const n = b.dataset.n;
      CubeUI.openModal({ title: 'OLL ' + n + (A.OLL_NAMES[n] ? ` (${A.OLL_NAMES[n]})` : ''), alg: A.OLL_ALGS[n], mask: 'oll' });
    } else {
      const p = A.PLL.flatMap((g) => g.cases).find((x) => x.id === b.dataset.id);
      CubeUI.openModal({ title: p.id + ' perm', alg: p.alg, auf: CubeUI.bestAuf(p.alg).auf, mask: 'pll' });
    }
  });

  /* ---------- share / save ---------- */
  $('paint-link').addEventListener('click', async () => {
    const url = location.href.split('#')[0] + '#c=' + facelets();
    const note = $('paint-link-note');
    try { await navigator.clipboard.writeText(url); note.textContent = 'Link copied. Opening it shows this exact coloring.'; }
    catch { note.innerHTML = `Copy this link: <code class="wrap">${url}</code>`; }
  });

  /* ---------- after every change ---------- */
  function changed({ save = true } = {}) {
    player.view.recolor(colorAt);
    for (const b of cells) {
      const col = colorOf(cube, CC.gridPos(b.dataset.face, +b.dataset.r, +b.dataset.c), b.dataset.face);
      b.style.background = `var(--c-${col.toLowerCase()})`;
      b.setAttribute('aria-label', `${FACE_LABEL[b.dataset.face]} face, row ${+b.dataset.r + 1}, column ${+b.dataset.c + 1}: ${NAMES[col].toLowerCase()}`);
    }
    const str = facelets();
    const res = CC.checkFacelets(str);
    showTally(res.counts);
    showCheck(res);
    recognize();
    if (save) try { localStorage.setItem(KEY, str); } catch { /* storage blocked */ }
  }

  /* ---------- start ---------- */
  const fromHash = /[#&]c=([WYGBROX]{54})/.exec(location.hash)?.[1];
  let saved = null;
  try { saved = localStorage.getItem(KEY); } catch { /* storage blocked */ }
  if (fromHash) {
    fromFacelets(fromHash);
    // drop the coloring from the address bar so a reload shows your latest work
    try { history.replaceState(null, '', location.href.split('#')[0]); } catch { /* file:// in some browsers */ }
  }
  else if (validFacelets(saved)) fromFacelets(saved);
  else fromFacelets(DEFAULT);
  player.setState(cube.clone());
  // nothing is saved until you change something
  changed({ save: !!fromHash });

  /* ---------- my patterns: named colorings, kept until deleted here ---------- */
  // Stored apart from everything else (CubeUI.PATTERNS_KEY): "Delete all saved data" leaves them alone.
  const PKEY = CubeUI.PATTERNS_KEY;
  const dlg = $('pat-dialog'), listEl = $('pat-list'), search = $('pat-search'), nameIn = $('pat-name'), status = $('pat-status');
  const loadPatterns = () => {
    try { const l = JSON.parse(localStorage.getItem(PKEY) || '[]'); return Array.isArray(l) ? l.filter((p) => validFacelets(p?.c)) : []; } catch { return []; }
  };
  let patterns = loadPatterns();
  function store() {
    try {
      if (patterns.length) localStorage.setItem(PKEY, JSON.stringify(patterns)); else localStorage.removeItem(PKEY);
      return true;
    } catch { status.textContent = "Couldn't save: this browser blocks storage or is full."; return false; }
  }
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  // small flat net of a coloring (same layout as the big one)
  function thumb(str) {
    let r = '';
    CC.FACELET_FACES.forEach((f, i) => {
      for (let k = 0; k < 9; k++) {
        const x = (NET[f][1] - 1 + (k % 3)) * 6, y = (NET[f][0] - 1 + Math.floor(k / 3)) * 6;
        r += `<rect x="${x}" y="${y}" width="5.4" height="5.4" rx="1" class="t-${str[i * 9 + k]}"/>`;
      }
    });
    return `<svg viewBox="0 0 72 54" width="72" height="54" aria-hidden="true">${r}</svg>`;
  }
  const when = (t) => new Date(t).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
  function render() {
    $('pat-count').textContent = patterns.length;
    $('pat-title-count').textContent = patterns.length ? `(${patterns.length})` : '';
    search.hidden = patterns.length < 7;
    $('pat-clear').hidden = !patterns.length;
    const q = search.hidden ? '' : search.value.trim().toLowerCase();
    const shown = patterns.filter((p) => !q || p.name.toLowerCase().includes(q));
    listEl.innerHTML = !patterns.length ? '<p class="hint">No saved patterns yet. Name the cube above and press <b>Save</b>.</p>'
      : !shown.length ? '<p class="hint">No pattern has that name.</p>'
      : shown.map((p) => `<div class="pat-item" data-id="${p.id}">
          <button type="button" class="pat-load" title="Put this pattern on the cube">${thumb(p.c)}<span><b>${esc(p.name)}</b><small>${when(p.t)}</small></span></button>
          <button type="button" class="pat-icon" data-act="rename" title="Rename" aria-label="Rename ${esc(p.name)}">✎</button>
          <button type="button" class="pat-icon" data-act="delete" title="Delete" aria-label="Delete ${esc(p.name)}">✕</button>
        </div>`).join('');
  }
  function openPatterns(focusName) {
    status.textContent = '';
    nameIn.value = '';
    nameIn.placeholder = `Pattern ${patterns.length + 1}`;
    search.value = '';
    render();
    if (!dlg.open) dlg.showModal();
    if (focusName) nameIn.focus(); else (listEl.querySelector('.pat-load') || nameIn).focus();
  }
  function savePattern() {
    const c = facelets();
    const same = patterns.find((p) => p.c === c);
    if (same) { status.textContent = `This exact cube is already saved as “${same.name}”.`; return; }
    const name = (nameIn.value.trim() || nameIn.placeholder).slice(0, 60);
    patterns.unshift({ id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6), name, c, t: Date.now() });
    if (!store()) { patterns.shift(); return; }
    nameIn.value = ''; nameIn.placeholder = `Pattern ${patterns.length + 1}`;
    render();
    status.textContent = `Saved “${name}”.`;
  }
  let lastDeleted = null;
  listEl.addEventListener('click', async (e) => {
    const item = e.target.closest('.pat-item');
    if (!item) return;
    const i = patterns.findIndex((p) => p.id === item.dataset.id), p = patterns[i];
    if (!p) return;
    const act = e.target.closest('[data-act]')?.dataset.act;
    if (act === 'delete') {
      lastDeleted = { p, i };
      patterns.splice(i, 1); store(); render();
      status.innerHTML = `Deleted “${esc(p.name)}”. <button type="button" class="pat-undo">Undo</button>`;
    } else if (act === 'rename') {
      const name = prompt('New name for this pattern:', p.name);
      if (name && name.trim()) { p.name = name.trim().slice(0, 60); store(); render(); }
    } else if (e.target.closest('.pat-load')) {
      await player._q; // let any running turns finish first
      snapshot();
      fromFacelets(p.c);
      player.setState(cube.clone());
      changed();
      dlg.close();
      $('pat-note').textContent = `Loaded “${p.name}”. Undo goes back to the cube you had before.`;
    }
  });
  status.addEventListener('click', (e) => {
    if (!e.target.closest('.pat-undo') || !lastDeleted) return;
    patterns.splice(lastDeleted.i, 0, lastDeleted.p); lastDeleted = null;
    store(); render(); status.textContent = 'Restored.';
  });
  $('pat-save').addEventListener('click', () => openPatterns(true));
  $('pat-open').addEventListener('click', () => openPatterns(false));
  $('pat-save-btn').addEventListener('click', savePattern);
  nameIn.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); savePattern(); } });
  search.addEventListener('input', render);
  $('pat-close').addEventListener('click', () => dlg.close());
  dlg.addEventListener('click', (e) => { if (e.target === dlg) dlg.close(); }); // click outside the box
  $('pat-clear').addEventListener('click', () => {
    if (!confirm(`Delete all ${patterns.length} saved pattern${patterns.length === 1 ? '' : 's'}? This can't be undone.`)) return;
    patterns = []; lastDeleted = null; store(); render(); status.textContent = 'All saved patterns deleted.';
  });
  // another tab (or the home page) changed them
  addEventListener('storage', (e) => { if (e.key === PKEY || e.key === null) { patterns = loadPatterns(); render(); } });
  render();

  /* ---------- forget the saved cube ---------- */
  // back to centers only, with nothing saved and Undo cleared
  async function forget() {
    await player._q; // let any running turns finish first
    undoStack.length = 0;
    fromFacelets(DEFAULT);
    player.setState(cube.clone());
    pick(null);
    changed({ save: false });
  }
  $('paint-forget').addEventListener('click', async () => {
    if (!confirm('Forget the cube saved in this browser? The page goes back to centers only, and Undo is cleared.')) return;
    try { localStorage.removeItem(KEY); } catch { /* storage blocked */ }
    await forget();
    $('paint-forget-note').textContent = 'Done. Nothing is saved until you paint or turn again.';
  });
  $('paint-forget-all').addEventListener('click', async () => {
    if (!confirm('Delete everything the guide saved in this browser: learning progress, this cube and the offline copy? Saved patterns are kept. This can\'t be undone. The offline copy downloads again the next time you open the guide online.')) return;
    const note = $('paint-forget-all-note');
    note.textContent = 'Deleting…';
    await CubeUI.clearAllSaved();
    await forget();
    $('paint-forget-note').textContent = '';
    note.textContent = 'Deleted. Saved patterns are still in My patterns.';
  });
  // The saved cube was deleted somewhere else ("Delete all saved data" on the home page, in another tab,
  // or before coming back here with Back): don't keep showing it, or the next change would save it again.
  function forgetIfDeleted() {
    let gone = false;
    try { gone = localStorage.getItem(KEY) === null; } catch { return; /* storage blocked */ }
    if (gone && facelets() !== DEFAULT) forget();
  }
  addEventListener('storage', (e) => { if (e.key === KEY || e.key === null) forgetIfDeleted(); });
  addEventListener('pageshow', (e) => { if (e.persisted) forgetIfDeleted(); });
})();
