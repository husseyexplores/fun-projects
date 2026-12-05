/* trainer.html: random OLL/PLL case at a random angle; reveal shows the algorithm and recognition time. */
(() => {
  'use strict';
  const A = window.ALGS, CC = window.CubeCore;
  const $ = (id) => document.getElementById(id);

  const SETS = {
    oll2e: A.OLL2.edges.map((c) => ({ key: 'OLL2-' + c.id, name: '2-look OLL: ' + c.id, alg: c.alg, type: 'ollEdges' })),
    oll2c: A.OLL2.corners.map((c) => ({ key: 'OLL2-' + c.id, name: '2-look OLL: ' + c.name, alg: c.alg, type: 'oll' })),
    pll2c: A.PLL2.corners.map((c) => ({ key: 'PLL2-' + c.id, name: '2-look PLL: ' + c.name, alg: c.alg, type: 'cpll' })),
    pll2e: A.PLL2.edges.map((c) => ({ key: 'PLL2-' + c.id, name: '2-look PLL: ' + c.name, alg: c.alg, type: 'pll' })),
    pll: A.PLL.flatMap((g) => g.cases.map((c) => ({ key: 'PLL-' + c.id, name: c.id + ' perm', alg: c.alg, type: 'pll' }))),
    oll: Object.keys(A.OLL_ALGS).map((n) => ({ key: 'OLL' + n, name: 'OLL ' + n + (A.OLL_NAMES[n] ? ` (${A.OLL_NAMES[n]})` : ''), alg: A.OLL_ALGS[n], type: 'oll' })),
  };
  let cur = null, t0 = 0, revealed = false, last = null;
  const times = [];

  // Cases from the ticked sets (optionally only ones marked learning/learned).
  function pool() {
    const mine = $('tr-mine').checked, prog = CubeUI.getProgress(), out = [];
    for (const cb of document.querySelectorAll('.sets input[type=checkbox][value]')) {
      if (!cb.checked) continue;
      for (const c of SETS[cb.value]) if (!mine || prog[c.key]) out.push(c);
    }
    $('tr-pool').textContent = `${out.length} case${out.length === 1 ? '' : 's'} in the pool.`;
    return out;
  }
  function next() {
    const p = pool();
    if (!p.length) {
      $('tr-dia').innerHTML = `<p>No cases selected. Tick a set on the right${$('tr-mine').checked ? ', or mark some cases on the OLL/PLL pages.' : '.'}</p>`;
      cur = null;
      hide();
      return;
    }
    let c;
    do { c = p[Math.floor(Math.random() * p.length)]; } while (p.length > 1 && last && c.key === last.key);
    const pre = ['', 'U', 'U2', "U'"][Math.floor(Math.random() * 4)];
    const base = (c.type === 'pll' || c.type === 'cpll') ? CubeUI.bestAuf(c.alg) : { cube: CC.caseFor(c.alg), auf: '' };
    const cube = base.cube.clone().apply(pre);
    cur = { c, pre, auf: base.auf, counted: false };
    $('tr-dia').innerHTML = CubeUI.diagram(cube, { type: c.type, size: 210, arrows: false, label: 'Mystery case' });
    last = c;
    hide();
  }
  // Back to the unrevealed state for the current case (answer hidden, timer restarted).
  function hide() {
    revealed = false;
    $('tr-answer').innerHTML = '';
    $('tr-time').innerHTML = '&nbsp;';
    $('tr-reveal').innerHTML = 'Reveal <kbd>Space</kbd>';
    t0 = performance.now();
  }
  function reveal() {
    if (!cur || revealed) return;
    revealed = true;
    $('tr-reveal').innerHTML = 'Hide <kbd>Space</kbd>';
    const dt = (performance.now() - t0) / 1000;
    // only the first look at a case counts toward the stats; later reveals are practice
    const counts = !cur.counted;
    if (counts) { cur.counted = true; times.push(dt); }
    $('tr-time').textContent = `Recognized in ${dt.toFixed(2)} s${counts ? '' : ' (practice, not counted)'}`;
    const preFix = cur.pre ? CC.invert(cur.pre) : '';
    $('tr-answer').innerHTML = `<h3 style="margin:.6rem 0 .2rem">${cur.c.name}</h3>` +
      (preFix ? `<p style="margin:.2rem 0;color:var(--muted);font-size:.9rem">Turn the top first: <code>${preFix}</code> (or recognize it from this angle)</p>` : '') +
      `<p id="tr-alg"><code class="alg"></code></p>` +
      '<button class="play-btn" type="button" id="tr-3d">▶ Watch in 3D</button>';
    const { c, auf } = cur;
    const algP = $('tr-alg'), inv = CubeUI.invertText;
    CubeUI.reverseToggle(algP, algP.querySelector('code'), `${c.alg}${auf ? ` (${auf})` : ''}`, `${auf ? `(${inv(auf)}) ` : ''}${inv(c.alg)}`);
    $('tr-3d').addEventListener('click', () => {
      CubeUI.openModal({ title: c.name, alg: (preFix ? preFix + ' ' : '') + c.alg, auf, mask: c.type === 'pll' ? 'pll' : c.type });
    });
    const avg = times.reduce((a, b) => a + b, 0) / times.length;
    $('tr-stats').textContent = `${times.length} case${times.length === 1 ? '' : 's'} · average recognition ${avg.toFixed(2)} s · best ${Math.min(...times).toFixed(2)} s`;
  }

  const toggle = () => (revealed ? hide() : reveal());
  $('tr-reveal').addEventListener('click', (e) => { e.currentTarget.blur(); toggle(); });
  $('tr-next').addEventListener('click', (e) => { e.currentTarget.blur(); next(); });
  for (const cb of document.querySelectorAll('.sets input')) cb.addEventListener('change', () => { pool(); next(); });
  document.addEventListener('keydown', (e) => {
    if (document.documentElement.classList.contains('no-scroll')) return; // modal open
    // let focused buttons/checkboxes handle their own Space/Enter
    if (e.target.tagName === 'INPUT' || e.target.tagName === 'BUTTON') return;
    // Space shows/hides the answer; only Enter (or →) moves on to the next case
    if (e.key === ' ') { e.preventDefault(); toggle(); }
    else if (e.key === 'Enter' || e.key === 'ArrowRight') { e.preventDefault(); next(); }
  });
  next();
})();
