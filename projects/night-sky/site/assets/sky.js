/* Sky chart canvas (window.SkyChart) and the Moon phase drawing (SkyChart.drawMoon).
 *
 * The chart is the whole sky above the observer: the edge is the horizon, the middle is straight up
 * (stereographic projection, so constellation shapes stay recognizable near the horizon). The
 * direction the observer faces is at the bottom; looking up with south at the bottom, east is on the
 * left, as on a printed star chart.
 *
 * The page gives it a scene (see pages/index.js, computeScene) and calls request() when something
 * changed; it draws at most once per animation frame and never on its own.
 * Sky colors are fixed (a night sky in both themes); only the page around it follows the theme.
 */
(() => {
  'use strict';

  const RAD = Math.PI / 180;
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
  const lerp = (a, b, t) => a + (b - a) * t;
  const mix = (c1, c2, t) => c1.map((v, i) => Math.round(lerp(v, c2[i], t)));
  const rgb = (c, a = 1) => `rgba(${c[0]},${c[1]},${c[2]},${a})`;

  // Star color from the B-V color index (blue-white to orange).
  const BV = [[-0.3, [155, 180, 255]], [0, [210, 222, 255]], [0.4, [255, 250, 240]], [0.8, [255, 232, 196]], [1.2, [255, 205, 150]], [1.8, [255, 170, 110]]];
  function bvColor(bv) {
    if (bv <= BV[0][0]) return BV[0][1];
    for (let k = 1; k < BV.length; k++) {
      if (bv <= BV[k][0]) return mix(BV[k - 1][1], BV[k][1], (bv - BV[k - 1][0]) / (BV[k][0] - BV[k - 1][0]));
    }
    return BV[BV.length - 1][1];
  }

  const BODY_COLORS = {
    sun: [255, 220, 120], moon: [235, 235, 225], mercury: [205, 190, 175], venus: [255, 246, 220], mars: [255, 140, 95],
    jupiter: [245, 220, 175], saturn: [235, 210, 140], uranus: [160, 228, 225], neptune: [130, 165, 255],
  };

  // Sky gradient stops: [inner, outer] for night, twilight and day.
  const SKY = { night: [[6, 9, 22], [14, 22, 50]], twilight: [[16, 28, 62], [48, 64, 112]], day: [[62, 112, 176], [140, 185, 228]] };

  const vec = (alt, az) => [Math.cos(alt * RAD) * Math.cos(az * RAD), Math.cos(alt * RAD) * Math.sin(az * RAD), Math.sin(alt * RAD)];
  const altAz = (v) => [Math.asin(clamp(v[2], -1, 1)) / RAD, Math.atan2(v[1], v[0]) / RAD];

  // Moon disc: lit fraction `illum`, lit side toward +x (rotate the context to aim it).
  function drawMoon(ctx, x, y, r, illum, angle, dark = 'rgba(70, 76, 92, 0.9)') {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.fillStyle = dark; ctx.fill();
    const k = clamp(illum, 0, 1);
    const rx = r * Math.abs(1 - 2 * k);
    ctx.beginPath();
    ctx.arc(0, 0, r, -Math.PI / 2, Math.PI / 2, false); // lit half (right side)
    ctx.ellipse(0, 0, Math.max(rx, 0.001), r, 0, Math.PI / 2, -Math.PI / 2, k < 0.5); // terminator back to the top
    ctx.closePath();
    ctx.fillStyle = '#f2f0e6';
    ctx.fill();
    ctx.restore();
  }

  class SkyChart {
    constructor(canvas) {
      this.canvas = canvas;
      this.ctx = canvas.getContext('2d');
      this.scene = null;
      this.opts = { lines: true, names: true, ecliptic: true, facing: 180 };
      this.selected = null; // { kind: 'body', id } | { kind: 'star', index }
      this.hits = [];
      this.pending = false;
      this.size = 0;
      this.starStyle = null;
      this.resize();
    }

    resize() {
      const w = this.canvas.clientWidth || 300;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      if (w === this.size && dpr === this.dpr) return;
      this.size = w; this.dpr = dpr;
      this.canvas.width = Math.round(w * dpr);
      this.canvas.height = Math.round(w * dpr);
      this.request();
    }

    request() {
      if (this.pending) return;
      this.pending = true;
      requestAnimationFrame(() => { this.pending = false; this.draw(); });
    }

    // alt/az -> canvas point (CSS pixels). Valid for alt > -90.
    project(alt, az) {
      const z = (90 - alt) * RAD;
      const r = this.R * Math.tan(z / 2);
      const th = (az - this.opts.facing) * RAD;
      return [this.cx + r * Math.sin(th), this.cy + r * Math.cos(th)];
    }

    // nearest object to a canvas point, or null
    hitTest(x, y) {
      let best = null, bestD = Infinity;
      for (const h of this.hits) {
        const d = Math.hypot(h.x - x, h.y - y) - (h.kind === 'body' ? 4 : 0);
        if (d < Math.max(14, h.r + 8) && d < bestD) { best = h; bestD = d; }
      }
      return best;
    }

    draw() {
      const { ctx, size, dpr } = this;
      const sc = this.scene;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, size, size);
      if (!sc) return;
      const R = this.R = size / 2 - 2;
      const cx = this.cx = size / 2, cy = this.cy = size / 2;
      const k = clamp(size / 640, 0.62, 1.3); // overall size scale for dots and text
      this.hits = [];
      const hits = this.hits;

      // --- sky background, brighter with the Sun higher
      const sunAlt = sc.sunAlt;
      const t1 = clamp((sunAlt + 18) / 12, 0, 1), t2 = clamp((sunAlt + 6) / 10, 0, 1);
      const inner = mix(mix(SKY.night[0], SKY.twilight[0], t1), SKY.day[0], t2);
      const outer = mix(mix(SKY.night[1], SKY.twilight[1], t1), SKY.day[1], t2);
      ctx.save();
      ctx.beginPath(); ctx.arc(cx, cy, R, 0, Math.PI * 2); ctx.clip();
      const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, R);
      g.addColorStop(0, rgb(inner)); g.addColorStop(1, rgb(outer));
      ctx.fillStyle = g; ctx.fillRect(0, 0, size, size);

      // sunset / sunrise glow on the horizon below the Sun
      const sun = sc.bodies.find((b) => b.id === 'sun');
      if (sun && sunAlt > -15 && sunAlt < 8) {
        const a = sunAlt < -3 ? (sunAlt + 15) / 12 : sunAlt < 3 ? 1 : (8 - sunAlt) / 5;
        const [gx, gy] = this.project(Math.max(sunAlt, -10), sun.az);
        const glow = ctx.createRadialGradient(gx, gy, 0, gx, gy, R * 0.9);
        glow.addColorStop(0, `rgba(255,150,80,${0.55 * a})`); glow.addColorStop(0.5, `rgba(255,120,90,${0.18 * a})`); glow.addColorStop(1, 'rgba(255,120,90,0)');
        ctx.fillStyle = glow; ctx.fillRect(0, 0, size, size);
      }

      // how visible stars are: full at night, faint in twilight, only the brightest by day
      const starVis = clamp((-sunAlt - 1) / 10, 0, 1);
      const magLimit = lerp(1.2, 4.6, starVis);

      // --- altitude rings (30°, 60°) and the zenith mark
      ctx.lineWidth = 1;
      ctx.strokeStyle = 'rgba(150,170,220,0.13)';
      ctx.setLineDash([2, 4]);
      for (const alt of [30, 60]) {
        const r = R * Math.tan((90 - alt) * RAD / 2);
        ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.stroke();
      }
      ctx.setLineDash([]);
      ctx.beginPath(); ctx.moveTo(cx - 4, cy); ctx.lineTo(cx + 4, cy); ctx.moveTo(cx, cy - 4); ctx.lineTo(cx, cy + 4); ctx.stroke();

      // --- ecliptic (the path of the Sun, Moon and planets)
      if (this.opts.ecliptic && sc.ecliptic) {
        ctx.strokeStyle = 'rgba(230,200,120,0.28)';
        ctx.setLineDash([5, 5]);
        ctx.beginPath();
        let pen = false;
        for (const [alt, az] of sc.ecliptic) {
          if (alt < -40) { pen = false; continue; }
          const [x, y] = this.project(alt, az);
          if (pen) ctx.lineTo(x, y); else ctx.moveTo(x, y);
          pen = true;
        }
        ctx.stroke();
        ctx.setLineDash([]);
      }

      const stars = window.StarData.stars;
      const sAlt = sc.starAlt, sAz = sc.starAz;
      const pts = this._pts || (this._pts = new Float32Array(stars.length * 2));
      for (let i = 0; i < stars.length; i++) {
        if (sAlt[i] < -40) { pts[2 * i] = NaN; continue; }
        const [x, y] = this.project(sAlt[i], sAz[i]);
        pts[2 * i] = x; pts[2 * i + 1] = y;
      }

      // --- constellation lines + names
      if (this.opts.lines) {
        ctx.strokeStyle = `rgba(120,150,215,${lerp(0.22, 0.42, starVis)})`;
        ctx.lineWidth = 1;
        ctx.beginPath();
        for (const pairs of Object.values(window.StarData.lines)) {
          for (let j = 0; j < pairs.length; j += 2) {
            const a = pairs[j], b = pairs[j + 1];
            if (sAlt[a] < -5 && sAlt[b] < -5) continue;
            if (Number.isNaN(pts[2 * a]) || Number.isNaN(pts[2 * b])) continue;
            ctx.moveTo(pts[2 * a], pts[2 * a + 1]); ctx.lineTo(pts[2 * b], pts[2 * b + 1]);
          }
        }
        ctx.stroke();
        ctx.fillStyle = `rgba(150,175,230,${lerp(0.45, 0.65, starVis)})`;
        ctx.font = `italic ${Math.round(11 * k)}px system-ui, sans-serif`;
        ctx.textAlign = 'center';
        const labels = window.StarData.lineLabels;
        for (const [con, pairs] of Object.entries(window.StarData.lines)) {
          let sx = 0, sy = 0, n = 0, total = 0;
          for (const i of new Set(pairs)) { total++; if (sAlt[i] > 3) { sx += pts[2 * i]; sy += pts[2 * i + 1]; n++; } }
          if (n < Math.max(2, total * 0.6)) continue;
          ctx.fillText(labels[con] || window.StarData.constellations[con].replace(/ \(.*/, ''), sx / n, sy / n + 14 * k);
        }
      }

      // --- stars (brightest last so they sit on top)
      if (!this.starStyle) {
        this.starStyle = stars.map((s) => ({ c: rgb(bvColor(s[3])), r: clamp(2.9 - 0.52 * s[2], 0.55, 4.2) }));
      }
      const fade = lerp(0.35, 1, starVis);
      for (let i = stars.length - 1; i >= 0; i--) {
        const m = stars[i][2];
        if (m > magLimit || sAlt[i] < -1 || Number.isNaN(pts[2 * i])) continue;
        const st = this.starStyle[i];
        const r = st.r * k;
        const x = pts[2 * i], y = pts[2 * i + 1];
        ctx.globalAlpha = fade * clamp(1.2 - (m - magLimit + 1.5) * 0.25, 0.35, 1);
        ctx.fillStyle = st.c;
        if (r < 1.1) ctx.fillRect(x - r, y - r, 2 * r, 2 * r);
        else { ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill(); }
        if (sAlt[i] > 0) hits.push({ kind: 'star', index: i, x, y, r });
      }
      ctx.globalAlpha = 1;

      // star names (brightest only)
      if (this.opts.names && starVis > 0.2) {
        ctx.font = `${Math.round(11 * k)}px system-ui, sans-serif`;
        ctx.textAlign = 'left';
        ctx.fillStyle = `rgba(205,215,240,${0.75 * starVis})`;
        for (let i = 0; i < stars.length && stars[i][2] < 1.6; i++) {
          if (sAlt[i] < 2 || !stars[i][4]) continue;
          ctx.fillText(stars[i][4], pts[2 * i] + 5 * k, pts[2 * i + 1] - 4 * k);
        }
      }

      // --- Sun, Moon and planets
      ctx.textAlign = 'left';
      ctx.font = `600 ${Math.round(12 * k)}px system-ui, sans-serif`;
      const bodyLabels = [];
      const order = ['neptune', 'uranus', 'saturn', 'jupiter', 'mars', 'mercury', 'venus', 'moon', 'sun'];
      for (const id of order) {
        const b = sc.bodies.find((o) => o.id === id);
        if (!b || b.alt < -2) continue;
        const [x, y] = this.project(b.alt, b.az);
        const c = BODY_COLORS[id];
        let r;
        if (id === 'sun') {
          r = 9 * k;
          const glow = ctx.createRadialGradient(x, y, 0, x, y, r * 4);
          glow.addColorStop(0, 'rgba(255,235,170,0.9)'); glow.addColorStop(0.3, 'rgba(255,220,120,0.35)'); glow.addColorStop(1, 'rgba(255,220,120,0)');
          ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(x, y, r * 4, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = rgb(c); ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
        } else if (id === 'moon') {
          r = 9 * k;
          // aim the lit side at the Sun: a point a little way from the Moon toward the Sun
          let angle = 0;
          if (sun) {
            const m = vec(b.alt, b.az), s = vec(sun.alt, sun.az);
            const d = m[0] * s[0] + m[1] * s[1] + m[2] * s[2];
            const p = m.map((v, i) => v + 0.02 * (s[i] - d * v));
            const n = Math.hypot(p[0], p[1], p[2]);
            const [pa, pz] = altAz(p.map((v) => v / n));
            const [px, py] = this.project(pa, pz);
            angle = Math.atan2(py - y, px - x);
          }
          ctx.fillStyle = 'rgba(235,235,220,0.12)';
          ctx.beginPath(); ctx.arc(x, y, r * 2.2, 0, Math.PI * 2); ctx.fill();
          drawMoon(ctx, x, y, r, sc.moonIllum, angle, `rgba(50,56,72,${lerp(0.45, 0.92, starVis)})`);
        } else {
          r = clamp(3.6 - 0.45 * b.mag, 2.2, 5.6) * k;
          if (b.mag > 6) r = 2 * k;
          ctx.fillStyle = rgb(c, b.mag > 6 ? 0.7 : 1);
          ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
        }
        bodyLabels.push([b.name, x, y, r, c]);
        hits.push({ kind: 'body', id, x, y, r });
      }

      // --- selection ring
      const sel = this.selected && hits.find((h) => h.kind === this.selected.kind && (h.kind === 'body' ? h.id === this.selected.id : h.index === this.selected.index));
      if (sel) {
        ctx.strokeStyle = 'rgba(255,255,255,0.85)';
        ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.arc(sel.x, sel.y, sel.r + 6, 0, Math.PI * 2); ctx.stroke();
      }
      ctx.restore();

      // body names, drawn outside the clip so they aren't cut off at the horizon; on the right-hand
      // side of the chart they go to the left of the dot
      ctx.font = `600 ${Math.round(12 * k)}px system-ui, sans-serif`;
      const placed = [];
      const lh = 14 * k;
      for (const [name, x, y, r, c] of bodyLabels.reverse()) { // Sun and Moon first
        const left = x > cx + R * 0.55;
        const w = ctx.measureText(name).width;
        const lx = left ? x - r - 4 * k - w : x + r + 4 * k;
        // move down or up a line if it would overlap a label already drawn
        let ly = y + 4 * k;
        for (const dy of [0, lh, -lh, 2 * lh, -2 * lh]) {
          const ty = y + 4 * k + dy;
          if (!placed.some((p) => lx < p[0] + p[2] && lx + w > p[0] && ty - lh * 0.8 < p[1] && ty > p[1] - lh * 0.8)) { ly = ty; break; }
        }
        placed.push([lx, ly, w]);
        ctx.textAlign = 'left';
        ctx.fillStyle = rgb(c, 0.95);
        ctx.fillText(name, lx, ly);
      }

      // --- horizon ring and compass points
      ctx.strokeStyle = 'rgba(160,180,230,0.55)';
      ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.arc(cx, cy, R, 0, Math.PI * 2); ctx.stroke();
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const points = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
      points.forEach((p, i) => {
        const az = i * 45, major = i % 2 === 0;
        const th = (az - this.opts.facing) * RAD;
        const rr = R - (major ? 13 : 12) * k;
        ctx.font = `${major ? 700 : 500} ${Math.round((major ? 14 : 10.5) * k)}px system-ui, sans-serif`;
        ctx.fillStyle = major ? 'rgba(235,240,255,0.92)' : 'rgba(190,200,230,0.6)';
        ctx.fillText(p, cx + rr * Math.sin(th), cy + rr * Math.cos(th));
      });
      ctx.textBaseline = 'alphabetic';
    }
  }

  SkyChart.drawMoon = drawMoon;
  SkyChart.bodyColor = (id) => rgb(BODY_COLORS[id] || [255, 255, 255]);
  window.SkyChart = SkyChart;
})();
