/* cross.html: cross trainer. Shows a scramble, then the shortest cross solution. */
(() => {
  'use strict';
  const CC = window.CubeCore;
  const $ = (id) => document.getElementById(id);
  let sc = '', t0 = 0, timer = null;

  // Scramble is read with white on top, green front (WCA); x2 flips it so the cross is on the bottom.
  const scrambled = () => new CC.Cube('cfop').apply(`x2 ${sc} x2`);

  function fresh() {
    sc = CrossSolver.scramble();
    $('ct-scramble').textContent = sc;
    $('ct-answer').hidden = true;
    $('ct-player-wrap').hidden = true;
    $('ct-reveal').disabled = false;
    $('ct-cube').innerHTML = '';
    const viewer = new CubeUI.Player($('ct-cube'), { bare: true, size: 210, mask: 'cross', solvedStart: true });
    viewer.setState(scrambled());
    t0 = performance.now();
    clearInterval(timer);
    timer = setInterval(() => { $('ct-timer').textContent = ((performance.now() - t0) / 1000).toFixed(1) + ' s'; }, 100);
  }
  function reveal() {
    clearInterval(timer);
    const r = CrossSolver.solve(scrambled());
    $('ct-len').textContent = `Shortest cross: ${r.length} move${r.length === 1 ? '' : 's'}`;
    $('ct-best').textContent = r.solutions[0] || '(already solved)';
    $('ct-others').textContent = r.solutions.slice(1, 8).join('  ·  ') || 'None.';
    $('ct-answer').hidden = false;
    $('ct-reveal').disabled = true;
    $('ct-player-wrap').hidden = false;
    $('ct-player').innerHTML = '';
    new CubeUI.Player($('ct-player'), { alg: r.solutions[0] || '', setup: `x2 ${sc} x2`, mask: 'cross', size: 230, view: 'bottom' });
  }
  $('ct-new').addEventListener('click', fresh);
  $('ct-reveal').addEventListener('click', reveal);
  // build the lookup table after first paint so the page stays responsive
  setTimeout(() => CrossSolver.buildTable(), 300);
  document.addEventListener('DOMContentLoaded', fresh);
})();
