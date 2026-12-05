/* Canvas drawing (window.AncestorRender): the family tree, the lineage chart and the share bar.
 * Colors come from the page's CSS tokens (see readColors), so both themes work.
 */
(() => {
  'use strict';

  const { lineageColor, lineageLabel } = window.AncestorSim;

  const ROW_H = 46;
  const GUTTER = 70;
  const PAD_TOP = 18;

  let liveStamp = 0;

  /** Canvas colors from the CSS tokens on :root. Call again after a theme change. */
  function readColors() {
    const cs = getComputedStyle(document.documentElement);
    const v = (name) => cs.getPropertyValue(name).trim();
    return {
      text: v('--text'),
      muted: v('--muted'),
      line: v('--line'),
      accent: v('--accent'),
      mrca: v('--mrca'),
      nodeText: v('--node-text'),
      deadEdge: v('--dead-edge'),
      other: v('--other'),
      otherText: v('--other-text'),
      deadAlpha: Number(v('--dead-alpha')) || 0.18,
    };
  }

  function fitCanvas(canvas) {
    const dpr = window.devicePixelRatio || 1;
    const { width, height } = canvas.getBoundingClientRect();
    const w = Math.max(1, Math.round(width * dpr));
    const h = Math.max(1, Math.round(height * dpr));
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
    const ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    return { ctx, width, height };
  }

  /** Height of the whole tree (every kept generation), in CSS pixels. */
  const treeHeight = (rowCount) => PAD_TOP * 2 + rowCount * ROW_H;
  /** Top of row i in the whole tree (for scrolling to a generation). */
  const rowTop = (i) => PAD_TOP + i * ROW_H;

  // Mark every kept carrier who still has living descendants (their line survives).
  // Only recomputed when a new generation arrives.
  let liveFor = { sim: null, gen: -1, stamp: 0 };
  function markLive(sim) {
    if (liveFor.sim === sim && liveFor.gen === sim.gen) return liveFor.stamp;
    const stamp = ++liveStamp;
    const rows = sim.rows;
    for (const p of rows[rows.length - 1].people) p.liveMark = stamp;
    for (let r = rows.length - 1; r > 0; r--) {
      for (const p of rows[r].people) if (p.liveMark === stamp && p.parent) p.parent.liveMark = stamp;
    }
    liveFor = { sim, gen: sim.gen, stamp };
    return stamp;
  }

  /** The family tree: one row per generation, newest at the bottom.
   *  opts: { showOthers, yearsPerGen, otherSymbol ('♂' or '♀'), mrcaLabel ('⭐ Eve' or '⭐ Adam') }
   *  scrollTop = how far down the whole tree the canvas shows (0 = oldest kept generation). */
  function drawTree(canvas, sim, opts, colors, scrollTop = 0) {
    const { ctx, width, height } = fitCanvas(canvas);
    ctx.clearRect(0, 0, width, height);

    const stamp = markLive(sim);
    // rows on screen, plus one above so edges into the top row still draw
    const first = Math.max(0, Math.floor((scrollTop - PAD_TOP) / ROW_H) - 1);
    const last = Math.min(sim.rows.length - 1, Math.ceil((scrollTop + height - PAD_TOP) / ROW_H));
    const rows = sim.rows.slice(first, last + 1);

    const treeW = width - GUTTER - 12;
    const pos = new Map();
    const layout = rows.map((row, r) => {
      const items = opts.showOthers ? row.children : row.children.filter((c) => c.carrier);
      const slot = treeW / Math.max(1, items.length);
      const radius = Math.max(1.5, Math.min(13, slot / 2.3));
      const y = rowTop(first + r) + 13 - scrollTop;
      const xs = items.map((c, i) => {
        const x = GUTTER + (i + 0.5) * slot;
        if (c.carrier) pos.set(c.person, x);
        return x;
      });
      return { row, items, radius, y, xs };
    });

    // Edges parent -> child
    for (let r = 1; r < layout.length; r++) {
      const { items, xs, y, radius } = layout[r];
      const prev = layout[r - 1];
      items.forEach((c, i) => {
        const parent = c.carrier ? c.person.parent : c.parent;
        const mx = parent ? pos.get(parent) : undefined;
        if (mx === undefined) return;
        const live = c.carrier && c.person.liveMark === stamp;
        ctx.strokeStyle = live ? lineageColor(parent.lineage, 0.85) : colors.deadEdge;
        ctx.lineWidth = live ? 1.6 : 1;
        ctx.beginPath();
        ctx.moveTo(mx, prev.y + prev.radius);
        ctx.lineTo(xs[i], y - radius);
        ctx.stroke();
      });
    }

    // Nodes
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (const { items, xs, y, radius } of layout) {
      items.forEach((c, i) => {
        const x = xs[i];
        if (c.carrier) {
          const live = c.person.liveMark === stamp;
          ctx.fillStyle = lineageColor(c.person.lineage, live ? 1 : colors.deadAlpha);
          ctx.beginPath();
          ctx.arc(x, y, radius, 0, Math.PI * 2);
          ctx.fill();
          if (radius >= 5) {
            ctx.globalAlpha = live ? 1 : 0.35;
            ctx.fillStyle = colors.nodeText;
            ctx.font = `bold ${Math.max(8, Math.round(radius * 0.95))}px system-ui, sans-serif`;
            ctx.fillText(lineageLabel(c.person.lineage), x, y + 0.5);
            ctx.globalAlpha = 1;
          }
        } else {
          const r = radius * 0.6;
          ctx.fillStyle = colors.other;
          ctx.beginPath();
          ctx.arc(x, y, r, 0, Math.PI * 2);
          ctx.fill();
          if (r >= 6) {
            ctx.fillStyle = colors.otherText;
            ctx.font = `${Math.round(r * 1.3)}px system-ui, sans-serif`;
            ctx.fillText(opts.otherSymbol, x, y + 0.5);
          }
        }
      });
    }

    // Common ancestor marker (Eve or Adam)
    const mrca = sim.mrca;
    if (mrca && pos.has(mrca)) {
      const l = layout.find((l) => l.row.gen === mrca.gen);
      const x = pos.get(mrca);
      const right = x > width - 80;
      ctx.strokeStyle = colors.mrca;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(x, l.y, l.radius + 5, 0, Math.PI * 2);
      ctx.stroke();
      ctx.font = 'bold 13px system-ui, sans-serif';
      ctx.fillStyle = colors.mrca;
      ctx.textAlign = right ? 'right' : 'left';
      ctx.fillText(opts.mrcaLabel, x + (right ? -(l.radius + 9) : l.radius + 9), l.y);
    }

    // Generation gutter
    ctx.textAlign = 'left';
    ctx.font = '11px ui-monospace, monospace';
    for (const { row, y } of layout) {
      ctx.fillStyle = colors.text;
      ctx.globalAlpha = 0.75;
      ctx.fillText(`g${row.gen}`, 8, y - 6);
      ctx.fillStyle = colors.muted;
      ctx.fillText(formatYears(row.gen * opts.yearsPerGen), 8, y + 7);
      ctx.globalAlpha = 1;
    }
  }

  /** Living lineage count over all generations. */
  function drawChart(canvas, sim, colors) {
    const { ctx, width, height } = fitCanvas(canvas);
    ctx.clearRect(0, 0, width, height);
    const data = sim.lineageCounts;
    const max = sim.founders;
    const pad = 6;
    const n = Math.max(2, data.length);

    ctx.strokeStyle = colors.line;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(pad, height - pad);
    ctx.lineTo(width - pad, height - pad);
    ctx.stroke();

    // Long runs: draw about two points per pixel instead of every generation.
    const stride = Math.max(1, Math.floor(data.length / (width * 2)));
    ctx.strokeStyle = colors.accent;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    for (let i = 0; i < data.length; i += stride) {
      const x = pad + (i / (n - 1)) * (width - pad * 2);
      const y = height - pad - (data[i] / max) * (height - pad * 2);
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    const last = data.length - 1;
    if (last % stride) ctx.lineTo(pad + (last / (n - 1)) * (width - pad * 2), height - pad - (data[last] / max) * (height - pad * 2));
    ctx.stroke();
  }

  /** Share of the living population held by each surviving lineage. */
  function drawShares(canvas, sim, colors) {
    const { ctx, width, height } = fitCanvas(canvas);
    ctx.clearRect(0, 0, width, height);
    const freq = [...sim.lineageFrequencies()].sort((a, b) => b[1] - a[1]);
    const total = sim.current.people.length || 1;
    let x = 0;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = 'bold 11px system-ui, sans-serif';
    for (const [lineage, count] of freq) {
      const w = (count / total) * width;
      ctx.fillStyle = lineageColor(lineage);
      ctx.fillRect(x, 0, w, height);
      if (w > 16) {
        ctx.fillStyle = colors.nodeText;
        ctx.fillText(lineageLabel(lineage), x + w / 2, height / 2);
      }
      x += w;
    }
  }

  function formatYears(y) {
    if (y >= 1_000_000) return `${(y / 1_000_000).toFixed(2)}M y`;
    if (y >= 10_000) return `${(y / 1000).toFixed(1)}k y`;
    return `${Math.round(y).toLocaleString()} y`;
  }

  window.AncestorRender = { ROW_H, treeHeight, rowTop, readColors, drawTree, drawChart, drawShares, formatYears };
})();
