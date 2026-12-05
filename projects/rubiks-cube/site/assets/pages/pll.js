/* pll.html: 2-look PLL cards and all 21 PLLs in groups, with a learned counter. */
(() => {
  'use strict';
  const A = window.ALGS;
  const $ = (id) => document.getElementById(id);

  for (const x of A.PLL2.corners) $('pll2-corners').appendChild(Cases.card({ key: 'PLL2-' + x.id, title: x.name, alg: x.alg, type: 'cpll', note: x.tip }));
  for (const x of A.PLL2.edges) $('pll2-edges').appendChild(Cases.card({ key: 'PLL2-' + x.id, title: x.name, alg: x.alg, type: 'pll', note: x.tip }));

  const full = $('pll-full'), keys = [];
  for (const g of A.PLL) {
    const head = document.createElement('div');
    head.className = 'group-head';
    head.innerHTML = `<h3>${g.group}</h3><span class="count">${g.cases.length} cases</span>`;
    full.appendChild(head);
    const grid = document.createElement('div');
    grid.className = 'cases';
    for (const x of g.cases) {
      keys.push('PLL-' + x.id);
      grid.appendChild(Cases.card({ key: 'PLL-' + x.id, title: x.id + ' perm', alg: x.alg, type: 'pll' }));
    }
    full.appendChild(grid);
  }

  const showProgress = () => { $('pll-progress').textContent = `${Cases.countLearned(keys)} / 21 learned`; };
  showProgress();
  document.addEventListener('progress-changed', showProgress);
  Cases.resetButton($('pll-reset'));
})();
