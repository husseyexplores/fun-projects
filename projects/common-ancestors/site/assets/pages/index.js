/* Page code for index.html: Eve/Adam switch, controls, playback loop and stats. */
(() => {
  'use strict';

  const { Simulation, lineageLabel } = window.AncestorSim;
  const { ROW_H, treeHeight, rowTop, readColors, drawTree, drawChart, drawShares, formatYears } = window.AncestorRender;
  const Line = window.LineMode;

  const $ = (id) => document.getElementById(id);

  const treeCanvas = $('tree');
  const chartCanvas = $('chart');
  const sharesCanvas = $('shares');
  const playBtn = $('play');
  const speedInput = $('speed');
  const speedLabel = $('speedLabel');
  const statsEl = $('stats');
  const banner = $('banner');
  const showOthers = $('showOthers');
  const treeScroll = $('treeScroll');
  const treeSpacer = $('treeSpacer');
  const toLatest = $('toLatest');
  const toMrca = $('toMrca');
  const switchLinks = [...document.querySelectorAll('.line-switch a[data-line]')];

  const num = (id) => Number($(id).value);

  function readConfig() {
    const line = Line.current();
    const initialCount = Math.min(1000, Math.max(2, Math.round(num('initialCount')) || 2));
    let minChildren = Math.max(0, Math.round(num('minChildren')) || 0);
    let maxChildren = Math.max(0, Math.round(num('maxChildren')) || 0);
    if (minChildren > maxChildren) [minChildren, maxChildren] = [maxChildren, minChildren];
    return {
      line,
      initialCount,
      minChildren,
      maxChildren,
      carrierProb: Math.min(0.95, Math.max(0.05, num('carrierProb') || 0.5)),
      capacity: Math.max(1, Math.round(num('capacity')) || initialCount),
      yearsPerGen: Math.max(1, num('yearsPerGen') || 25),
      // only men's numbers of children get the extra variation
      spread: line === 'adam' ? Math.max(0, num('spread') || 0) : 0,
    };
  }

  let sim = new Simulation(readConfig());
  let playing = false;
  let acc = 0;
  let lastT = performance.now();
  let pausedOnConverge = false;
  let dirty = true; // redraw on the next frame
  let colors = readColors();
  let follow = true; // tree view sticks to the newest generation until the user scrolls up
  let firstGen = 0; // generation of the oldest kept row (rows drop off the top after 400)

  /** Slider 0..100 -> 0.25 .. ~500 generations per second (log scale). */
  const gensPerSecond = () => 0.25 * Math.pow(2, (Number(speedInput.value) / 100) * 11);

  function setPlaying(p) {
    playing = p;
    playBtn.textContent = p ? '⏸ Pause' : '▶ Play';
    playBtn.setAttribute('aria-pressed', String(p));
    acc = 0;
    lastT = performance.now();
    dirty = true;
  }

  function reset() {
    sim = new Simulation(readConfig());
    pausedOnConverge = false;
    follow = true;
    firstGen = 0;
    setPlaying(false);
  }

  function advance() {
    sim.step();
    dirty = true;
    if (sim.extinct) {
      setPlaying(false);
      return false;
    }
    if (sim.converged && !pausedOnConverge) {
      pausedOnConverge = true;
      setPlaying(false);
      return false;
    }
    return true;
  }

  /** Switch between Eve and Adam: new simulation with the same settings. */
  function showLine(line) {
    Line.set(line);
    for (const a of switchLinks) {
      if (a.dataset.line === Line.current()) a.setAttribute('aria-current', 'page');
      else a.removeAttribute('aria-current');
    }
    colors = readColors();
    reset();
  }

  /** Size the scroll box to the whole tree and keep the view where the user left it. */
  function syncTreeScroll() {
    const spacerH = Math.max(0, treeHeight(sim.rows.length) - treeScroll.clientHeight);
    if (treeSpacer.style.height !== spacerH + 'px') treeSpacer.style.height = spacerH + 'px';
    const dropped = sim.rows[0].gen - firstGen;
    firstGen = sim.rows[0].gen;
    if (follow) treeScroll.scrollTop = spacerH;
    else if (dropped > 0) treeScroll.scrollTop -= dropped * ROW_H; // same generations stay in view
    toLatest.hidden = follow;
    const mrcaRow = sim.mrca ? sim.mrca.gen - firstGen : -1;
    const onScreen = mrcaRow >= 0 && rowTop(mrcaRow) >= treeScroll.scrollTop && rowTop(mrcaRow) + ROW_H <= treeScroll.scrollTop + treeScroll.clientHeight;
    toMrca.hidden = mrcaRow < 0 || onScreen;
  }

  function render() {
    const m = Line.MODES[sim.line];
    const { yearsPerGen } = sim.cfg;
    syncTreeScroll();
    drawTree(treeCanvas, sim, { showOthers: showOthers.checked, yearsPerGen, otherSymbol: m.otherSymbol, mrcaLabel: `⭐ ${m.mrca}` }, colors, treeScroll.scrollTop);
    drawChart(chartCanvas, sim, colors);
    drawShares(sharesCanvas, sim, colors);

    const freq = sim.lineageFrequencies();
    const others = sim.current.children.length - sim.current.people.length;
    const expected = sim.expectedGens();
    const rows = [
      ['Generation', sim.gen.toLocaleString()],
      ['Years elapsed', formatYears(sim.gen * yearsPerGen)],
      [`Living ${m.carriers}`, sim.current.people.length.toLocaleString()],
      [`${m.Others} this gen`, others.toLocaleString()],
      ['Living lineages', `${freq.size} / ${sim.founders}`],
      ['Expected to converge', expected ? `~${formatYears(expected * yearsPerGen)}` : '…'],
    ];
    if (sim.convergedAtGen !== null) rows.push(['Converged at', `g${sim.convergedAtGen} · ${formatYears(sim.convergedAtGen * yearsPerGen)}`]);
    if (sim.mrca) {
      rows.push([`${m.mrca} generation`, `g${sim.mrca.gen}`]);
      rows.push([`${m.mrca} lived`, `${formatYears((sim.gen - sim.mrca.gen) * yearsPerGen)} ago`]);
    }
    statsEl.innerHTML = rows.map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join('');

    speedLabel.textContent = `${formatSpeed(gensPerSecond())} gen/s`;

    if (sim.extinct) {
      banner.hidden = false;
      banner.textContent = `💀 Population went extinct at generation ${sim.gen}. Try a higher max children.`;
    } else if (sim.convergedAtGen !== null && sim.mrca) {
      const lineage = lineageLabel(sim.mrca.lineage);
      banner.hidden = false;
      banner.innerHTML =
        `⭐ All living ${m.carriers} now carry ${m.dna} lineage <b>${lineage}</b>, converged after ` +
        `${sim.convergedAtGen} generations (~${formatYears(sim.convergedAtGen * yearsPerGen)}).<br>` +
        `Their most recent common ${m.side} ancestor ("${m.mrca}") lived in generation ${sim.mrca.gen}, ` +
        `${formatYears((sim.gen - sim.mrca.gen) * yearsPerGen)} ago. Press Play to keep going: ` +
        `${m.mrca} moves forward in time as more branches die out.`;
    } else {
      banner.hidden = true;
    }
  }

  const formatSpeed = (g) => (g < 10 ? g.toFixed(2) : Math.round(g).toString());

  function frame(t) {
    if (playing) {
      // cap the time step so returning to a background tab doesn't jump ahead
      acc += (Math.min(250, t - lastT) / 1000) * gensPerSecond();
      let steps = Math.min(Math.floor(acc), 2000);
      acc -= Math.floor(acc);
      while (steps-- > 0 && advance());
    }
    lastT = t;
    if (dirty) {
      dirty = false;
      render();
    }
    requestAnimationFrame(frame);
  }

  // Eve / Adam links: switch in place and keep the settings. If the browser won't let the page
  // change its URL (some do this for files opened from disk), the link just loads the other mode.
  for (const a of switchLinks) {
    a.addEventListener('click', (e) => {
      if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const line = a.dataset.line;
      if (line !== Line.current()) {
        try { history.pushState(null, '', Line.urlFor(line)); } catch { return; }
        showLine(line);
      }
      e.preventDefault();
    });
  }
  addEventListener('popstate', () => { if (Line.fromUrl() !== Line.current()) showLine(Line.fromUrl()); });

  playBtn.addEventListener('click', () => {
    if (sim.extinct) reset();
    setPlaying(!playing);
  });
  $('step').addEventListener('click', () => {
    setPlaying(false);
    advance();
  });
  $('reset').addEventListener('click', reset);
  // Keep capacity in sync with the initial count unless the user changed it.
  $('initialCount').addEventListener('input', (e) => {
    const cap = $('capacity');
    if (cap.dataset.touched !== '1') cap.value = e.target.value;
  });
  $('capacity').addEventListener('input', (e) => { e.target.dataset.touched = '1'; });
  // Years per generation only rescales the estimate; apply it live.
  $('yearsPerGen').addEventListener('input', () => {
    sim.cfg.yearsPerGen = Math.max(1, num('yearsPerGen') || 25);
    dirty = true;
  });
  // A different amount of variation is a different population: start over.
  $('spread').addEventListener('change', reset);
  showOthers.addEventListener('change', () => { dirty = true; });
  treeScroll.addEventListener('scroll', () => {
    follow = treeScroll.scrollTop >= treeScroll.scrollHeight - treeScroll.clientHeight - 4;
    dirty = true;
  }, { passive: true });
  toLatest.addEventListener('click', () => {
    // smooth only when paused: while playing, new rows would keep moving the bottom
    treeScroll.scrollTo({ top: treeScroll.scrollHeight, behavior: playing ? 'instant' : 'smooth' });
    if (playing) follow = true;
  });
  toMrca.addEventListener('click', () => {
    if (!sim.mrca) return;
    const top = rowTop(sim.mrca.gen - firstGen) - treeScroll.clientHeight / 3;
    treeScroll.scrollTo({ top: Math.max(0, top), behavior: 'smooth' });
  });
  speedInput.addEventListener('input', () => { dirty = true; });
  document.addEventListener('keydown', (e) => {
    if (e.code !== 'Space' || e.target.closest?.('input, textarea, select, button, a')) return;
    e.preventDefault();
    playBtn.click();
  });

  // Redraw when a canvas changes size or the theme changes.
  const resized = new ResizeObserver(() => { dirty = true; });
  for (const c of [treeCanvas, chartCanvas, sharesCanvas]) resized.observe(c);
  const themeChanged = () => { colors = readColors(); dirty = true; };
  new MutationObserver(themeChanged).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', themeChanged);

  showLine(Line.current()); // marks the active link
  requestAnimationFrame(frame);
})();
