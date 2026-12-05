/* OLL/PLL case cards: diagram + name + 3D button + progress toggle + algorithm. Needs cube-core.js + cube-ui.js. */
(() => {
  'use strict';
  const CC = window.CubeCore;
  const NEXT = { '': 'learning', learning: 'learned', learned: '' };
  const LABEL = { '': 'Not started', learning: 'Learning', learned: 'Learned ✓' };
  const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' };
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ESC[c]);

  // o: { key, title, sub, alg, type: 'oll' | 'ollEdges' | 'pll' | 'cpll', note (HTML), size, progress (default true) }
  function card(o) {
    let cube, auf = '';
    if (o.type === 'pll' || o.type === 'cpll') ({ cube, auf } = CubeUI.bestAuf(o.alg));
    else cube = CC.caseFor(o.alg);
    const el = document.createElement('div');
    el.className = 'case';
    if (o.key) el.id = 'case-' + o.key.replace(/\s+/g, '-');
    const svg = CubeUI.diagram(cube, { type: o.type, size: o.size || 92, arrows: o.type === 'pll' || o.type === 'cpll', label: o.title });
    el.innerHTML =
      `<div class="dia-wrap dia-play" tabindex="0" role="button" title="Watch it in 3D">${svg}</div>` +
      `<div class="name">${esc(o.title)}${o.sub ? ` <span class="pill">${esc(o.sub)}</span>` : ''}</div>` +
      '<div class="meta"><button class="play-btn" type="button">▶ 3D</button></div>' +
      `<div class="alg-row"><code class="alg"></code></div>` +
      (o.note ? `<p style="grid-column:1/-1;margin:.2rem 0 0;font-size:.88rem;color:var(--muted)">${o.note}</p>` : '');
    // the algorithm, with a ⇄ to show it reversed (AUF first, undone)
    const inv = CubeUI.invertText;
    CubeUI.reverseToggle(el.querySelector('.alg-row'), el.querySelector('.alg-row .alg'),
      `${esc(o.alg)}${auf ? ` <span style="opacity:.6">(${auf})</span>` : ''}`,
      `${auf ? `<span style="opacity:.6">(${inv(auf)})</span> ` : ''}${esc(inv(o.alg))}`);
    const open = () => CubeUI.openModal({ title: o.title, alg: o.alg, auf, mask: o.type === 'pll' ? 'pll' : o.type });
    el.querySelector('.play-btn').addEventListener('click', open);
    const dw = el.querySelector('.dia-wrap');
    dw.addEventListener('click', open);
    dw.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); open(); } });
    if (o.progress !== false && o.key) {
      const btn = document.createElement('button');
      btn.type = 'button'; btn.className = 'status-btn';
      const set = (v) => { btn.dataset.v = v; btn.textContent = LABEL[v]; el.dataset.status = v; };
      set(CubeUI.getProgress()[o.key] || '');
      keys.push(o.key);
      document.addEventListener('progress-changed', () => set(CubeUI.getProgress()[o.key] || ''));
      btn.addEventListener('click', () => {
        const v = NEXT[btn.dataset.v || ''];
        CubeUI.setProgress(o.key, v); set(v);
        document.dispatchEvent(new CustomEvent('progress-changed'));
      });
      el.querySelector('.meta').appendChild(btn);
    }
    return el;
  }

  const countLearned = (keys) => {
    const p = CubeUI.getProgress();
    return keys.filter((k) => p[k] === 'learned').length;
  };

  // every card with a learning/learned mark on this page, for "clear marks on this page"
  const keys = [];
  function resetButton(btn) {
    btn.addEventListener('click', () => {
      const marked = keys.filter((k) => CubeUI.getProgress()[k]);
      if (!marked.length) { btn.nextElementSibling.textContent = 'Nothing is marked on this page.'; return; }
      if (!confirm(`Clear the learning/learned marks of ${marked.length} case${marked.length === 1 ? '' : 's'} on this page?`)) return;
      CubeUI.clearProgress(keys);
      btn.nextElementSibling.textContent = 'Cleared.';
    });
  }
  window.Cases = { card, countLearned, resetButton };
})();
