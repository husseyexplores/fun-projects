/* Night sky page: date/place controls, time slider and playback, the sky chart's scene,
 * the Moon card, the "Tonight" list and the details of the selected object.
 *
 * Times: everything is kept as a UTC timestamp (ms). It is shown in the place's time zone: a city's
 * own zone, or the device's zone for typed coordinates and "Use my location".
 * The "night window" runs from local noon to the next local noon; the slider covers that window,
 * and rise/set times, the Tonight list and the star positions (precessed to date) are worked out
 * once per window.
 */
(() => {
  'use strict';

  const A = window.Astro, SD = window.StarData, SkyChart = window.SkyChart;
  const $ = (id) => document.getElementById(id);
  const PLACE_KEY = 'night-sky-place', VIEW_KEY = 'night-sky-view';
  const BODIES = ['sun', 'moon', ...A.PLANETS];

  const deviceTz = (() => { try { return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'; } catch { return 'UTC'; } })();
  const tzOk = (tz) => { try { new Intl.DateTimeFormat('en', { timeZone: tz }); return true; } catch { return false; } };

  // [name, latitude, longitude, time zone]
  const CITIES = [
    ['Anchorage, USA', 61.22, -149.9, 'America/Anchorage'], ['Athens, Greece', 37.98, 23.73, 'Europe/Athens'],
    ['Auckland, New Zealand', -36.85, 174.76, 'Pacific/Auckland'], ['Bangkok, Thailand', 13.76, 100.5, 'Asia/Bangkok'],
    ['Beijing, China', 39.9, 116.4, 'Asia/Shanghai'], ['Berlin, Germany', 52.52, 13.4, 'Europe/Berlin'],
    ['Bogotá, Colombia', 4.71, -74.07, 'America/Bogota'], ['Buenos Aires, Argentina', -34.6, -58.38, 'America/Argentina/Buenos_Aires'],
    ['Cairo, Egypt', 30.04, 31.24, 'Africa/Cairo'], ['Cape Town, South Africa', -33.92, 18.42, 'Africa/Johannesburg'],
    ['Chicago, USA', 41.88, -87.63, 'America/Chicago'], ['Delhi, India', 28.61, 77.21, 'Asia/Kolkata'],
    ['Denver, USA', 39.74, -104.99, 'America/Denver'], ['Dhaka, Bangladesh', 23.81, 90.41, 'Asia/Dhaka'],
    ['Dubai, UAE', 25.2, 55.27, 'Asia/Dubai'], ['Hong Kong', 22.32, 114.17, 'Asia/Hong_Kong'],
    ['Honolulu, USA', 21.31, -157.86, 'Pacific/Honolulu'], ['Istanbul, Türkiye', 41.01, 28.98, 'Europe/Istanbul'],
    ['Jakarta, Indonesia', -6.21, 106.85, 'Asia/Jakarta'], ['Johannesburg, South Africa', -26.2, 28.05, 'Africa/Johannesburg'],
    ['Karachi, Pakistan', 24.86, 67.0, 'Asia/Karachi'], ['Lagos, Nigeria', 6.52, 3.38, 'Africa/Lagos'],
    ['Lima, Peru', -12.05, -77.04, 'America/Lima'], ['London, UK', 51.51, -0.13, 'Europe/London'],
    ['Los Angeles, USA', 34.05, -118.24, 'America/Los_Angeles'], ['Madrid, Spain', 40.42, -3.7, 'Europe/Madrid'],
    ['Melbourne, Australia', -37.81, 144.96, 'Australia/Melbourne'], ['Mexico City, Mexico', 19.43, -99.13, 'America/Mexico_City'],
    ['Moscow, Russia', 55.76, 37.62, 'Europe/Moscow'], ['Mumbai, India', 19.08, 72.88, 'Asia/Kolkata'],
    ['Nairobi, Kenya', -1.29, 36.82, 'Africa/Nairobi'], ['New York, USA', 40.71, -74.01, 'America/New_York'],
    ['Paris, France', 48.86, 2.35, 'Europe/Paris'], ['Perth, Australia', -31.95, 115.86, 'Australia/Perth'],
    ['Reykjavík, Iceland', 64.15, -21.94, 'Atlantic/Reykjavik'], ['Rio de Janeiro, Brazil', -22.91, -43.17, 'America/Sao_Paulo'],
    ['Rome, Italy', 41.9, 12.5, 'Europe/Rome'], ['Santiago, Chile', -33.45, -70.67, 'America/Santiago'],
    ['São Paulo, Brazil', -23.55, -46.63, 'America/Sao_Paulo'], ['Seoul, South Korea', 37.57, 126.98, 'Asia/Seoul'],
    ['Singapore', 1.35, 103.82, 'Asia/Singapore'], ['Stockholm, Sweden', 59.33, 18.07, 'Europe/Stockholm'],
    ['Sydney, Australia', -33.87, 151.21, 'Australia/Sydney'], ['Tokyo, Japan', 35.68, 139.69, 'Asia/Tokyo'],
    ['Toronto, Canada', 43.65, -79.38, 'America/Toronto'], ['Vancouver, Canada', 49.28, -123.12, 'America/Vancouver'],
  ];

  // ---- storage (project-prefixed keys; storage may be blocked) --------------------------------
  const load = (key) => { try { return JSON.parse(localStorage.getItem(key) || 'null'); } catch { return null; } };
  const save = (key, v) => { try { localStorage.setItem(key, JSON.stringify(v)); } catch { /* storage blocked */ } };

  // ---- time zone helpers ------------------------------------------------------------------------
  const fmts = new Map();
  function fmt(tz, opts) {
    const key = tz + JSON.stringify(opts);
    let f = fmts.get(key);
    if (!f) { f = new Intl.DateTimeFormat(undefined, { timeZone: tz, ...opts }); fmts.set(key, f); }
    return f;
  }
  const partsFmt = (tz) => {
    const key = 'parts' + tz;
    let f = fmts.get(key);
    if (!f) {
      f = new Intl.DateTimeFormat('en-US', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' });
      fmts.set(key, f);
    }
    return f;
  };
  function wall(ms, tz) {
    const p = {};
    for (const x of partsFmt(tz).formatToParts(ms)) p[x.type] = x.value;
    return { y: +p.year, mo: +p.month, d: +p.day, h: +p.hour % 24, mi: +p.minute, s: +p.second };
  }
  const offsetMin = (ms, tz) => { const w = wall(ms, tz); return Math.round((Date.UTC(w.y, w.mo - 1, w.d, w.h, w.mi, w.s) - ms) / 60000); };
  function fromWall(y, mo, d, h, mi, tz) {
    const guess = Date.UTC(y, mo - 1, d, h, mi);
    const first = guess - offsetMin(guess, tz) * 60000;
    return guess - offsetMin(first, tz) * 60000;
  }
  const pad = (n) => String(n).padStart(2, '0');

  const tz = () => state.place.tz;
  const fmtTime = (ms) => fmt(tz(), { hour: 'numeric', minute: '2-digit' }).format(ms);
  const fmtDay = (ms) => fmt(tz(), { weekday: 'short', day: 'numeric', month: 'short' }).format(ms);
  const fmtDate = (ms) => fmt(tz(), { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' }).format(ms);
  const jdTime = (jd) => fmtTime(A.msFromJd(jd));
  // time with the weekday, for lists that span noon to noon
  const jdDayTime = (jd) => fmt(tz(), { weekday: 'short', hour: 'numeric', minute: '2-digit' }).format(A.msFromJd(jd));

  // ---- words ------------------------------------------------------------------------------------
  const DIRS = ['north', 'northeast', 'east', 'southeast', 'south', 'southwest', 'west', 'northwest'];
  const dir = (az) => DIRS[Math.round(A.norm360(az) / 45) % 8];
  const DIR_SHORT = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
  const dirShort = (az) => DIR_SHORT[Math.round(A.norm360(az) / 45) % 8];
  function brightness(mag) {
    if (mag < -3) return 'brilliant';
    if (mag < -1) return 'very bright';
    if (mag < 1) return 'bright';
    if (mag < 3.5) return 'easy to see';
    if (mag < 6.3) return 'faint, binoculars help';
    return 'telescope only';
  }
  const where = (alt, az) => (alt > 80 ? 'nearly straight up' : `${Math.round(alt)}° up in the ${dir(az)}`);
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

  // ---- state ------------------------------------------------------------------------------------
  const savedView = load(VIEW_KEY) || {};
  const state = {
    place: null,
    t: Date.now(),
    followNow: true,
    playing: false,
    selected: null,
    view: { lines: savedView.lines !== false, names: savedView.names !== false, ecliptic: savedView.ecliptic !== false, facing: savedView.facing },
  };
  let win = null; // per-window data, see computeWindow
  let scene = null;

  function initialPlace() {
    const p = load(PLACE_KEY);
    if (p && Number.isFinite(p.lat) && Number.isFinite(p.lon) && Math.abs(p.lat) <= 90 && Math.abs(p.lon) <= 180) {
      return { name: String(p.name || 'Custom place'), lat: p.lat, lon: p.lon, tz: tzOk(p.tz) ? p.tz : deviceTz };
    }
    const c = CITIES.find((x) => x[3] === deviceTz) || CITIES.find((x) => x[0].startsWith('London'));
    return { name: c[0], lat: c[1], lon: c[2], tz: tzOk(c[3]) ? c[3] : deviceTz };
  }

  // ---- per-window data (noon to noon) -----------------------------------------------------------
  function windowStart(ms) {
    const w = wall(ms, tz());
    const day = new Date(Date.UTC(w.y, w.mo - 1, w.d - (w.h < 12 ? 1 : 0)));
    const start = fromWall(day.getUTCFullYear(), day.getUTCMonth() + 1, day.getUTCDate(), 12, 0, tz());
    const next = new Date(day.getTime() + 86400000);
    const end = fromWall(next.getUTCFullYear(), next.getUTCMonth() + 1, next.getUTCDate(), 12, 0, tz());
    return [start, end];
  }

  function computeWindow() {
    const [start, end] = windowStart(state.t);
    const obs = { lat: state.place.lat, lon: state.place.lon };
    const jd0 = A.jdFromMs(start), span = (end - start) / 86400000;
    const jdMid = jd0 + span / 2;
    const pm = A.precessionMatrix(jdMid + A.deltaT(jdMid));
    // stars precessed to date: ra + sin/cos of dec
    const n = SD.stars.length;
    const ra = new Float64Array(n), sd = new Float64Array(n), cd = new Float64Array(n);
    SD.stars.forEach((s, i) => {
      const q = A.precess(s[0], s[1], 0, pm);
      ra[i] = q.ra; sd[i] = Math.sin(q.dec * A.RAD); cd[i] = Math.cos(q.dec * A.RAD);
    });
    // ecliptic, every 4°, as of-date ra/dec
    const eps = A.obliquity((jdMid - A.J2000) / 36525);
    const ecl = [];
    for (let l = 0; l <= 360; l += 4) ecl.push(A.eclToEq(l, 0, eps));

    win = { start, end, jd0, span, obs, pm, ra, sd, cd, ecl, riseSet: new Map(), night: null };
    const scrub = $('scrub');
    scrub.max = Math.round((end - start) / 60000);
  }

  // The night the Tonight card describes: this window's, except in the morning once the Sun is up,
  // when it's the coming night (the next window). Star positions are reused (a day apart is nothing).
  function computeNight(start, end) {
    const jd0 = A.jdFromMs(start), span = (end - start) / 86400000, obs = win.obs;
    const sunAltFn = (jd) => A.bodyHorizontal('sun', jd, obs).alt;
    win.night = { start, end, jd0, span, sun: A.bodyRiseSet('sun', jd0, obs, span), dark: A.riseSet(sunAltFn, jd0, -18, span) };
    win.night.tonight = computeTonight();
    renderTonight();
  }

  function riseSetFor(sel) {
    const key = sel.kind === 'body' ? sel.id : 'star' + sel.index;
    let r = win.riseSet.get(key);
    if (!r) {
      r = sel.kind === 'body'
        ? A.bodyRiseSet(sel.id, win.jd0, win.obs, win.span)
        : A.starRiseSet(win.ra[sel.index], Math.atan2(win.sd[sel.index], win.cd[sel.index]) * A.DEG, win.jd0, win.obs, win.span);
      win.riseSet.set(key, r);
    }
    return r;
  }

  // ---- scene for the chart (every frame while playing) ------------------------------------------
  function computeScene() {
    const jd = A.jdFromMs(state.t);
    const { lat, lon } = state.place;
    const lst = A.gmst(jd) + lon;
    const sl = Math.sin(lat * A.RAD), cl = Math.cos(lat * A.RAD);
    const n = SD.stars.length;
    const starAlt = scene?.starAlt || new Float32Array(n), starAz = scene?.starAz || new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const H = (lst - win.ra[i]) * A.RAD;
      const ch = Math.cos(H);
      starAlt[i] = Math.asin(Math.max(-1, Math.min(1, sl * win.sd[i] + cl * win.cd[i] * ch))) * A.DEG;
      starAz[i] = (Math.atan2(Math.sin(H), ch * sl - (win.sd[i] / win.cd[i]) * cl) * A.DEG + 540) % 360;
    }
    const bodies = BODIES.map((id) => ({ id, name: A.NAMES[id], ...A.bodyHorizontal(id, jd, win.obs, win.pm) }));
    const ecliptic = win.ecl.map((q) => { const h = A.toHorizontal(q.ra, q.dec, lat, lst); return [h.alt, h.az]; });
    const light = A.moonLight(jd);
    scene = { jd, bodies, starAlt, starAz, ecliptic, sunAlt: bodies[0].alt, moonIllum: light.illum };
    chart.scene = scene;
    chart.request();
  }

  // ---- Tonight ----------------------------------------------------------------------------------
  function computeTonight() {
    const { jd0, span } = win.night, { obs, pm } = win;
    const step = 10 / 1440;
    const samples = [];
    for (let jd = jd0; jd <= jd0 + span; jd += step) {
      const sunAlt = A.bodyHorizontal('sun', jd, obs).alt;
      if (sunAlt > -6) continue; // only dark-enough moments
      samples.push({ jd, pos: Object.fromEntries(['moon', ...A.PLANETS].map((id) => [id, A.bodyHorizontal(id, jd, obs, pm)])) });
    }
    if (!samples.length) return { dark: false, items: [] };
    const items = [];
    for (const id of ['moon', ...A.PLANETS]) {
      const minAlt = id === 'moon' ? 0 : 5;
      const vis = samples.filter((s) => s.pos[id].alt > minAlt);
      const mag = samples[Math.floor(samples.length / 2)].pos[id].mag;
      const item = { id, name: A.NAMES[id], mag };
      if (!vis.length) {
        const mid = samples[Math.floor(samples.length / 2)].jd;
        const sun = A.sunPosition(mid), q = A.bodyEquatorial(id, mid, pm);
        const sep = Math.acos(Math.sin(sun.dec * A.RAD) * Math.sin(q.dec * A.RAD) + Math.cos(sun.dec * A.RAD) * Math.cos(q.dec * A.RAD) * Math.cos((sun.ra - q.ra) * A.RAD)) * A.DEG;
        item.hidden = sep < 25 ? 'too close to the Sun to see' : 'below the horizon while it\'s dark';
        items.push(item);
        continue;
      }
      let best = vis[0];
      for (const s of vis) if (s.pos[id].alt > best.pos[id].alt) best = s;
      item.evening = vis[0] === samples[0];
      item.morning = vis[vis.length - 1] === samples[samples.length - 1];
      item.first = vis[0]; item.last = vis[vis.length - 1]; item.best = best;
      item.rs = A.bodyRiseSet(id, jd0, obs, span);
      items.push(item);
    }
    // bright stars and constellations well placed 1.5 h into the dark (or at the darkest moment)
    const at = samples[Math.min(samples.length - 1, 9)].jd;
    const lst = A.gmst(at) + obs.lon;
    const starsUp = [];
    for (let i = 0; i < SD.stars.length && starsUp.length < 6; i++) {
      if (!SD.stars[i][4] || SD.stars[i][2] > 1.6) continue;
      const h = A.toHorizontal(win.ra[i], Math.atan2(win.sd[i], win.cd[i]) * A.DEG, obs.lat, lst);
      if (h.alt > 20) starsUp.push({ name: SD.stars[i][4], index: i, ...h });
    }
    const cons = [];
    for (const [con, pairs] of Object.entries(SD.lines)) {
      const idx = [...new Set(pairs)];
      let alt = 0, x = 0, y = 0;
      for (const i of idx) {
        const h = A.toHorizontal(win.ra[i], Math.atan2(win.sd[i], win.cd[i]) * A.DEG, obs.lat, lst);
        alt += h.alt; x += Math.cos(h.az * A.RAD); y += Math.sin(h.az * A.RAD);
      }
      alt /= idx.length;
      if (alt > 25 && idx.length >= 4) cons.push({ name: SD.lineLabels[con] || SD.constellations[con], alt, az: Math.atan2(y, x) * A.DEG });
    }
    cons.sort((a, b) => b.alt - a.alt);
    return { dark: true, darkStart: samples[0].jd, darkEnd: samples[samples.length - 1].jd, items, starsAt: at, starsUp, cons: cons.slice(0, 5) };
  }

  function describe(item) {
    if (item.hidden) return `Not visible: ${item.hidden}.`;
    const { rs, best, evening, morning, first, last } = item;
    const pos = (s) => s.pos[item.id];
    const parts = [];
    const midDark = (win.night.tonight.darkStart + win.night.tonight.darkEnd) / 2;
    if (evening && morning) parts.push('Up all night.');
    else if (evening) {
      const setT = rs.events.find((e) => e.type === 'set' && e.jd > first.jd)?.jd ?? null;
      const at = setT ? `sets ${jdTime(setT)} in the ${dir(pos(last).az)}` : `until about ${jdTime(last.jd)}`;
      parts.push((setT || last.jd) > midDark ? `Up from dusk; ${at}.` : `In the evening sky; ${at}.`);
    } else if (morning) {
      const riseT = rs.events.filter((e) => e.type === 'rise' && e.jd < last.jd).pop()?.jd ?? null;
      const at = riseT ? `Rises ${jdTime(riseT)} in the ${dir(pos(first).az)}` : `Up from about ${jdTime(first.jd)}`;
      parts.push((riseT || first.jd) < midDark ? `${at}; up until dawn.` : `${at}; in the morning sky until dawn.`);
    } else {
      const riseT = rs.events.filter((e) => e.type === 'rise' && e.jd <= first.jd + 0.01).pop()?.jd ?? first.jd;
      const setT = rs.events.find((e) => e.type === 'set' && e.jd >= last.jd - 0.01)?.jd ?? last.jd;
      parts.push(`Rises ${jdTime(riseT)} in the ${dir(pos(first).az)}, sets ${jdTime(setT)} in the ${dir(pos(last).az)}.`);
    }
    const b = pos(best);
    parts.push(best === first && evening && !morning
      ? `Best right after dark: ${where(b.alt, b.az)}.`
      : `Highest around ${jdTime(best.jd)}: ${where(b.alt, b.az)}.`);
    return parts.join(' ');
  }

  function renderTonight() {
    const { start, end, sun, dark, tonight } = win.night;
    $('tonightTitle').textContent = `Tonight · ${fmtDay(start)} → ${fmtDay(end)}`;
    const rows = [];
    const t = (jd) => fmtTime(A.msFromJd(jd));
    if (sun.alwaysUp) rows.push(['Sun', 'doesn\'t set']);
    else if (sun.alwaysDown) rows.push(['Sun', 'doesn\'t rise']);
    else {
      if (sun.set) rows.push(['Sunset', t(sun.set)]);
      if (dark.set) rows.push(['Fully dark', t(dark.set)]);
      else if (!dark.alwaysDown && !sun.alwaysDown) rows.push(['Fully dark', 'not tonight (twilight all night)']);
      if (dark.rise) rows.push(['First light', t(dark.rise)]);
      if (sun.rise) rows.push(['Sunrise', t(sun.rise)]);
    }
    $('sunTimes').innerHTML = rows.map(([a, b]) => `<dt>${a}</dt><dd>${esc(b)}</dd>`).join('');
    const list = $('tonightList');
    if (!tonight.dark) {
      list.innerHTML = '<li class="note">The sky doesn\'t get dark tonight, so only the Moon and the brightest planets may show.</li>';
      $('starsTonight').textContent = '';
      return;
    }
    const lit = A.moonLight(A.jdFromMs((start + end) / 2));
    list.innerHTML = tonight.items.map((it) => {
      const extra = it.id === 'moon' ? `about ${Math.round(lit.illum * 100)}% lit` : `${brightness(it.mag)}, mag ${it.mag.toFixed(1)}`;
      return `<li class="${it.hidden ? 'off' : ''}"><button type="button" data-select="${it.id}"><span class="dot" style="background:${SkyChart.bodyColor(it.id)}"></span><b>${it.name}</b> <span class="muted">${esc(extra)}</span></button><span class="desc">${esc(describe(it))}</span></li>`;
    }).join('');
    const s = tonight.starsUp.map((x) => `${x.name} (${x.alt > 75 ? 'overhead' : dirShort(x.az)})`);
    const c = tonight.cons.map((x) => `${x.name} (${x.alt > 75 ? 'overhead' : dirShort(x.az)})`);
    $('starsTonight').textContent = (s.length ? `Bright stars around ${jdTime(tonight.starsAt)}: ${s.join(', ')}. ` : '') + (c.length ? `Easy patterns: ${c.join(', ')}.` : '');
  }

  // ---- Moon card --------------------------------------------------------------------------------
  let moonKey = '';
  function renderMoon() {
    const jd = A.jdFromMs(state.t);
    const ph = A.moonPhase(jd);
    const nextFull = A.nextPhase(jd, 180), nextNew = A.nextPhase(jd, 0);
    const pic = $('moonPic'), ctx = pic.getContext('2d');
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const css = 104;
    if (pic.width !== css * dpr) { pic.width = css * dpr; pic.height = css * dpr; }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, css, css);
    // as seen from the place: waxing Moon lit on the right in the north, on the left in the south
    const right = ph.waxing === (state.place.lat >= 0);
    SkyChart.drawMoon(ctx, css / 2, css / 2, css / 2 - 4, ph.illum, right ? 0 : Math.PI, '#3a3f4d');
    pic.setAttribute('aria-label', `${ph.name}, ${Math.round(ph.illum * 100)}% lit`);
    const m = A.moonPosition(jd);
    const rs = riseSetFor({ kind: 'body', id: 'moon' });
    const rows = [
      ['Phase', ph.name], ['Lit', `${Math.round(ph.illum * 100)}%`], ['Age', `${ph.age.toFixed(1)} days`],
      ...rs.events.filter((e) => e.type !== 'transit').map((e) => [e.type === 'rise' ? 'Moonrise' : 'Moonset', jdDayTime(e.jd)]),
      ['Next full', fmtDate(A.msFromJd(nextFull))], ['Next new', fmtDate(A.msFromJd(nextNew))],
      ['Distance', `${(Math.round(m.dist * 149597870.7 / 100) * 100).toLocaleString()} km`],
    ];
    $('moonStats').innerHTML = rows.map(([a, b]) => `<dt>${a}</dt><dd>${esc(b)}</dd>`).join('');
  }

  // ---- details of the selected object -----------------------------------------------------------
  function renderDetails() {
    const el = $('details');
    const sel = state.selected;
    if (!sel || !scene) {
      el.innerHTML = '<p class="note">Tap or hover over a dot to see what it is. The edge of the circle is the horizon; the middle is straight up.</p>';
      return;
    }
    let title, kind, alt, az, mag, extra = '';
    if (sel.kind === 'body') {
      const b = scene.bodies.find((x) => x.id === sel.id);
      title = b.name; alt = b.alt; az = b.az; mag = b.mag;
      kind = sel.id === 'sun' ? 'Our star' : sel.id === 'moon' ? 'Moon' : 'Planet';
      if (sel.id === 'sun') extra = '<p class="warn">Never look straight at the Sun, and never through binoculars or a telescope.</p>';
      if (sel.id === 'moon') {
        const l = A.moonLight(scene.jd);
        kind = `Moon · ${l.name.toLowerCase()}, ${Math.round(l.illum * 100)}% lit`;
      }
      if (A.PLANETS.includes(sel.id)) {
        const minutes = b.dist * 8.3167;
        kind += ` · ${b.dist.toFixed(2)} AU away (${Math.round(b.dist * 149.6).toLocaleString()} million km; its light takes ${minutes < 90 ? Math.round(minutes) + ' min' : (minutes / 60).toFixed(1) + ' h'})`;
      }
    } else {
      const s = SD.stars[sel.index];
      title = s[4] || (s[6] ? `${s[6]} ${s[5]}` : 'Star');
      if (s[4] && s[6]) title += ` <span class="muted">(${esc(s[6])} ${esc(s[5])})</span>`;
      kind = s[5] ? `Star in ${SD.constellations[s[5]] || s[5]}` : 'Star';
      alt = scene.starAlt[sel.index]; az = scene.starAz[sel.index]; mag = s[2];
    }
    const rs = riseSetFor(sel);
    const times = [];
    if (rs.alwaysUp) times.push('Above the horizon all day and night here');
    else if (rs.alwaysDown) times.push('Never rises here on this date');
    else {
      for (const e of rs.events) {
        if (e.type === 'transit' && e.alt <= 0) continue;
        times.push(e.type === 'rise' ? `rises ${jdDayTime(e.jd)}` : e.type === 'set' ? `sets ${jdDayTime(e.jd)}` : `highest ${jdDayTime(e.jd)} (${Math.round(e.alt)}°)`);
      }
      if (times.length) times[0] = times[0][0].toUpperCase() + times[0].slice(1);
    }
    const pos = alt > 0 ? `${where(alt, az)} (azimuth ${Math.round(az)}°)` : `Below the horizon (${Math.round(alt)}°, toward the ${dir(az)})`;
    el.innerHTML = `<h3>${sel.kind === 'body' ? `<span class="dot" style="background:${SkyChart.bodyColor(sel.id)}"></span>` : ''}${title}</h3>
      <p class="muted">${esc(kind)}</p>
      <dl><dt>Now</dt><dd>${esc(pos)}</dd>
      <dt>Times</dt><dd>${esc(times.join(', '))}</dd>
      ${mag !== undefined ? `<dt>Brightness</dt><dd>magnitude ${mag.toFixed(1)}, ${esc(brightness(mag))}</dd>` : ''}</dl>${extra}`;
  }

  // ---- update cycle -----------------------------------------------------------------------------
  let slowAt = 0;
  function update({ newWindow = false, slow = true } = {}) {
    if (newWindow || !win || state.t < win.start || state.t >= win.end) computeWindow();
    computeScene();
    let ns = win.start, ne = win.end;
    if (wall(state.t, tz()).h < 12 && scene.sunAlt > -0.8) [ns, ne] = windowStart(win.end + 3600000);
    if (!win.night || win.night.start !== ns) computeNight(ns, ne);
    $('scrub').value = Math.round((state.t - win.start) / 60000);
    $('skyTime').textContent = fmtDate(state.t);
    const now = performance.now();
    if (slow || now - slowAt > 250) {
      slowAt = now;
      renderMoon();
      renderDetails();
      // the date field follows the time (also while playing), but not while someone is typing in it
      const when = $('when');
      if (document.activeElement !== when) {
        const w = wall(state.t, tz());
        when.value = `${w.y}-${pad(w.mo)}-${pad(w.d)}T${pad(w.h)}:${pad(w.mi)}`;
      }
    }
  }

  function setPlace(place, { persist = true } = {}) {
    // keep the same wall-clock time in the new place, unless following "now"
    const w = wall(state.t, tz());
    state.place = place;
    if (!state.followNow) state.t = fromWall(w.y, w.mo, w.d, w.h, w.mi, place.tz);
    if (persist) save(PLACE_KEY, place);
    if (state.view.facing === undefined) applyFacing(place.lat >= 0 ? 180 : 0, false); // not chosen yet: face the equator
    renderPlace();
    update({ newWindow: true });
  }

  function renderPlace() {
    const p = state.place;
    const sel = $('city');
    const idx = CITIES.findIndex((c) => c[0] === p.name);
    sel.value = idx >= 0 ? String(idx) : 'custom';
    $('lat').value = p.lat; $('lon').value = p.lon;
    const offset = offsetMin(state.t, p.tz);
    const gmt = `GMT${offset >= 0 ? '+' : '−'}${Math.floor(Math.abs(offset) / 60)}${Math.abs(offset) % 60 ? ':' + pad(Math.abs(offset) % 60) : ''}`;
    const latS = `${Math.abs(p.lat).toFixed(2)}° ${p.lat >= 0 ? 'N' : 'S'}`, lonS = `${Math.abs(p.lon).toFixed(2)}° ${p.lon >= 0 ? 'E' : 'W'}`;
    $('placeNote').textContent = `${idx >= 0 ? p.name : p.name || 'Custom place'} (${latS}, ${lonS}). Times are ${idx >= 0 ? 'local' : 'in this device\'s time zone'}: ${p.tz.replace(/_/g, ' ')}, ${gmt}.`;
  }

  // persist = the user picked it (saved, and kept when the place changes)
  function applyFacing(f, persist = true) {
    if (persist) state.view.facing = f;
    chart.opts.facing = f;
    for (const b of document.querySelectorAll('[data-face]')) b.setAttribute('aria-pressed', String(+b.dataset.face === f));
    if (persist) save(VIEW_KEY, state.view);
    chart.request();
  }

  // ---- playback ---------------------------------------------------------------------------------
  let lastFrame = 0;
  function frame(now) {
    if (!state.playing) return;
    const dt = Math.min(0.1, (now - lastFrame) / 1000);
    lastFrame = now;
    let t = state.t + dt * +$('speed').value * 60000;
    if (t >= win.end) t = win.start + (t - win.end); // loop the night
    state.t = t;
    update({ slow: false });
    requestAnimationFrame(frame);
  }
  function setPlaying(on) {
    state.playing = on;
    const b = $('play');
    b.textContent = on ? '❚❚' : '▶';
    b.setAttribute('aria-pressed', String(on));
    b.setAttribute('aria-label', on ? 'Pause' : 'Play');
    b.title = on ? 'Pause' : 'Play';
    if (on) { state.followNow = false; lastFrame = performance.now(); requestAnimationFrame(frame); }
    else update();
  }

  // ---- wiring -----------------------------------------------------------------------------------
  const chart = new SkyChart($('sky'));
  chart.opts.lines = state.view.lines; chart.opts.names = state.view.names; chart.opts.ecliptic = state.view.ecliptic;

  const citySel = $('city');
  citySel.innerHTML = '<option value="custom">Custom place (latitude/longitude below)</option>' +
    CITIES.map((c, i) => `<option value="${i}">${esc(c[0])}</option>`).join('');
  citySel.addEventListener('change', () => {
    if (citySel.value === 'custom') return;
    const c = CITIES[+citySel.value];
    setPlace({ name: c[0], lat: c[1], lon: c[2], tz: tzOk(c[3]) ? c[3] : deviceTz });
  });
  for (const id of ['lat', 'lon']) {
    $(id).addEventListener('change', () => {
      const lat = parseFloat($('lat').value), lon = parseFloat($('lon').value);
      if (!Number.isFinite(lat) || !Number.isFinite(lon) || Math.abs(lat) > 90 || Math.abs(lon) > 180) {
        $('placeNote').textContent = 'Latitude must be between −90 and 90, longitude between −180 and 180 (east positive).';
        return;
      }
      setPlace({ name: 'Custom place', lat: +lat.toFixed(4), lon: +lon.toFixed(4), tz: deviceTz });
    });
  }
  if ('geolocation' in navigator) {
    const btn = $('locate');
    btn.hidden = false;
    btn.addEventListener('click', () => {
      $('placeNote').textContent = 'Finding your location…';
      navigator.geolocation.getCurrentPosition(
        (p) => setPlace({ name: 'My location', lat: +p.coords.latitude.toFixed(2), lon: +p.coords.longitude.toFixed(2), tz: deviceTz }),
        (err) => { renderPlace(); $('placeNote').textContent = `Couldn't get your location (${err.code === 1 ? 'permission denied' : 'not available'}). Pick a city or type the coordinates.`; },
        { enableHighAccuracy: false, timeout: 15000, maximumAge: 600000 },
      );
    });
  }

  $('when').addEventListener('change', () => {
    const m = /^(\d{4})-(\d\d)-(\d\d)T(\d\d):(\d\d)/.exec($('when').value);
    if (!m) return;
    state.followNow = false;
    state.t = fromWall(+m[1], +m[2], +m[3], +m[4], +m[5], tz());
    update();
  });
  $('now').addEventListener('click', () => {
    if (state.playing) setPlaying(false);
    state.followNow = true;
    state.t = Date.now();
    update();
  });
  $('scrub').addEventListener('input', () => {
    state.followNow = false;
    state.t = win.start + +$('scrub').value * 60000;
    update({ slow: false });
  });
  $('scrub').addEventListener('change', () => update());
  $('play').addEventListener('click', () => setPlaying(!state.playing));

  for (const [id, key] of [['showLines', 'lines'], ['showNames', 'names'], ['showEcliptic', 'ecliptic']]) {
    const box = $(id);
    box.checked = state.view[key];
    box.addEventListener('change', () => {
      state.view[key] = box.checked; chart.opts[key] = box.checked;
      save(VIEW_KEY, state.view);
      chart.request();
    });
  }
  for (const b of document.querySelectorAll('[data-face]')) b.addEventListener('click', () => applyFacing(+b.dataset.face));

  // pointer: hover shows a name, tap/click selects
  const canvas = $('sky'), tip = $('tip');
  const nameOf = (h) => (h.kind === 'body' ? A.NAMES[h.id] : SD.stars[h.index][4] || `${SD.stars[h.index][6] || ''} ${SD.stars[h.index][5] || ''}`.trim() || 'Star');
  const at = (e) => { const r = canvas.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  canvas.addEventListener('pointermove', (e) => {
    if (e.pointerType !== 'mouse') return;
    const [x, y] = at(e);
    const h = chart.hitTest(x, y);
    canvas.style.cursor = h ? 'pointer' : '';
    if (!h) { tip.hidden = true; return; }
    tip.textContent = nameOf(h);
    tip.hidden = false;
    tip.style.left = `${Math.min(x + 12, canvas.clientWidth - tip.offsetWidth - 4)}px`;
    tip.style.top = `${Math.max(4, y - 30)}px`;
  });
  canvas.addEventListener('pointerleave', () => { tip.hidden = true; });
  canvas.addEventListener('click', (e) => {
    const [x, y] = at(e);
    const h = chart.hitTest(x, y);
    select(h ? (h.kind === 'body' ? { kind: 'body', id: h.id } : { kind: 'star', index: h.index }) : null);
  });
  function select(sel) {
    state.selected = sel;
    chart.selected = sel;
    chart.request();
    renderDetails();
  }
  $('tonightList').addEventListener('click', (e) => {
    const b = e.target.closest('[data-select]');
    if (!b) return;
    select({ kind: 'body', id: b.dataset.select });
    if (matchMedia('(max-width: 820px)').matches) $('skyWrap').scrollIntoView({ behavior: 'smooth', block: 'center' });
  });

  new ResizeObserver(() => chart.resize()).observe($('skyWrap'));
  // follow the clock while showing "now" (once a minute is plenty)
  setInterval(() => { if (state.followNow && !state.playing && !document.hidden) { state.t = Date.now(); update(); } }, 60000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden && state.followNow) { state.t = Date.now(); update(); } });

  state.place = initialPlace();
  applyFacing(state.view.facing ?? (state.place.lat >= 0 ? 180 : 0), false);
  renderPlace();
  update({ newWindow: true });
})();
