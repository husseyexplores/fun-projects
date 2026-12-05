/* oll.html: 2-look OLL cards and all 57 OLLs in J Perm's groups, with a learned counter. */
(() => {
  'use strict';
  const A = window.ALGS;
  const $ = (id) => document.getElementById(id);

  for (const c of A.OLL2.edges) {
    $('oll2-edges').appendChild(Cases.card({ key: 'OLL2-' + c.id, title: c.id, alg: c.alg, type: 'ollEdges', note: `<b>Hold:</b> ${c.hold} ${c.tip}` }));
  }
  for (const c of A.OLL2.corners) {
    $('oll2-corners').appendChild(Cases.card({ key: 'OLL2-' + c.id, title: c.name, alg: c.alg, type: 'oll', note: c.tip }));
  }

  const full = $('oll-full'), keys = [];
  for (const g of A.OLL_GROUPS) {
    const head = document.createElement('div');
    head.className = 'group-head';
    head.innerHTML = `<h3>${g.name}</h3><span class="count">${g.cases.length} cases</span>`;
    full.appendChild(head);
    if (g.note) {
      const p = document.createElement('p');
      p.textContent = g.note;
      full.appendChild(p);
    }
    const grid = document.createElement('div');
    grid.className = 'cases';
    for (const n of g.cases) {
      keys.push('OLL' + n);
      grid.appendChild(Cases.card({ key: 'OLL' + n, title: 'OLL ' + n, sub: A.OLL_NAMES[n], alg: A.OLL_ALGS[n], type: 'oll' }));
    }
    full.appendChild(grid);
  }

  const showProgress = () => { $('oll-progress').textContent = `${Cases.countLearned(keys)} / 57 learned`; };
  showProgress();
  document.addEventListener('progress-changed', showProgress);
  Cases.resetButton($('oll-reset'));
})();
