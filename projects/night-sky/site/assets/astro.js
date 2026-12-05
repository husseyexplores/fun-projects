/* Astronomy math for the night-sky app. No dependencies; also loads in Node (module.exports).
 *
 * Accuracy target: about a tenth of a degree for the Sun and Moon, and well under 1° for the
 * planets between 1800 and 2050 (a few arcminutes in practice). Good enough to find things by eye,
 * not for telescopes. Sources:
 *   - Sun: Jean Meeus, "Astronomical Algorithms" (2nd ed.), ch. 25 (low accuracy).
 *   - Moon: Paul Schlyter, "How to compute planetary positions" (orbital elements + the largest
 *     perturbation terms).
 *   - Planets: E. M. Standish (JPL), "Keplerian Elements for Approximate Positions of the Major
 *     Planets", table 1 (valid 1800-2050).
 *   - Precession, sidereal time, rise/set altitudes, planet magnitudes: Meeus ch. 12, 15, 21, 41, 45, 48.
 *
 * Conventions: angles in degrees, times as Julian Day (UT) unless a name says otherwise.
 * Azimuth is measured from north through east (N 0°, E 90°, S 180°, W 270°).
 * Longitude is east-positive.
 */
(() => {
  'use strict';

  const RAD = Math.PI / 180;
  const DEG = 180 / Math.PI;
  const J2000 = 2451545.0;
  const sin = (d) => Math.sin(d * RAD), cos = (d) => Math.cos(d * RAD);
  const norm360 = (x) => ((x % 360) + 360) % 360;
  const norm180 = (x) => norm360(x + 180) - 180;

  const jdFromMs = (ms) => ms / 86400000 + 2440587.5;
  const msFromJd = (jd) => (jd - 2440587.5) * 86400000;

  // TT - UT in days (Espenak & Meeus polynomials; rough outside 1900-2100, which is fine here).
  function deltaT(jd) {
    const y = 2000 + (jd - J2000) / 365.25;
    let s;
    if (y >= 2005 && y < 2050) { const t = y - 2000; s = 62.92 + 0.32217 * t + 0.005589 * t * t; }
    else if (y >= 1986 && y < 2005) { const t = y - 2000; s = 63.86 + 0.3345 * t - 0.060374 * t * t; }
    else { const u = (y - 1820) / 100; s = -20 + 32 * u * u; }
    return s / 86400;
  }

  // Mean obliquity of the ecliptic (degrees), T = Julian centuries TT from J2000.
  const obliquity = (T) => 23.439291 - 0.0130042 * T;
  const EPS0 = 23.4392911; // at J2000

  // Greenwich mean sidereal time in degrees (Meeus 12.4).
  function gmst(jd) {
    const T = (jd - J2000) / 36525;
    return norm360(280.46061837 + 360.98564736629 * (jd - J2000) + 0.000387933 * T * T - T * T * T / 38710000);
  }

  // Ecliptic (lon, lat) -> equatorial (ra, dec), all degrees, obliquity eps.
  function eclToEq(lon, lat, eps) {
    const x = cos(lat) * cos(lon);
    const y = cos(lat) * sin(lon) * cos(eps) - sin(lat) * sin(eps);
    const z = cos(lat) * sin(lon) * sin(eps) + sin(lat) * cos(eps);
    return { ra: norm360(Math.atan2(y, x) * DEG), dec: Math.asin(Math.max(-1, Math.min(1, z))) * DEG };
  }

  // Precession matrix from J2000 mean equator to the mean equator of date (Meeus ch. 21).
  function precessionMatrix(jdTT) {
    const T = (jdTT - J2000) / 36525;
    const zeta = (2306.2181 * T + 0.30188 * T * T + 0.017998 * T * T * T) / 3600;
    const z = (2306.2181 * T + 1.09468 * T * T + 0.018203 * T * T * T) / 3600;
    const th = (2004.3109 * T - 0.42665 * T * T - 0.041833 * T * T * T) / 3600;
    const cz = cos(zeta), sz = sin(zeta), cZ = cos(z), sZ = sin(z), ct = cos(th), st = sin(th);
    return [
      cZ * ct * cz - sZ * sz, -cZ * ct * sz - sZ * cz, -cZ * st,
      sZ * ct * cz + cZ * sz, -sZ * ct * sz + cZ * cz, -sZ * st,
      st * cz, -st * sz, ct,
    ];
  }
  function applyMatrix(m, x, y, z) {
    return [m[0] * x + m[1] * y + m[2] * z, m[3] * x + m[4] * y + m[5] * z, m[6] * x + m[7] * y + m[8] * z];
  }
  function vecToRaDec(x, y, z) {
    const r = Math.hypot(x, y, z);
    return { ra: norm360(Math.atan2(y, x) * DEG), dec: Math.asin(z / r) * DEG };
  }
  // Precess J2000 (ra, dec) to the mean equator of date.
  function precess(ra, dec, jdTT, matrix) {
    const m = matrix || precessionMatrix(jdTT);
    const [x, y, z] = applyMatrix(m, cos(dec) * cos(ra), cos(dec) * sin(ra), sin(dec));
    return vecToRaDec(x, y, z);
  }

  // Equatorial (of date) -> horizontal for an observer. lst = local sidereal time (degrees).
  function toHorizontal(ra, dec, lat, lst) {
    const H = lst - ra;
    const sa = sin(lat) * sin(dec) + cos(lat) * cos(dec) * cos(H);
    const alt = Math.asin(Math.max(-1, Math.min(1, sa))) * DEG;
    const az = norm360(Math.atan2(sin(H), cos(H) * sin(lat) - Math.tan(dec * RAD) * cos(lat)) * DEG + 180);
    return { alt, az };
  }

  // Kepler's equation, M and e in radians / plain number.
  function kepler(M, e) {
    let E = M + e * Math.sin(M) * (1 + e * Math.cos(M));
    for (let i = 0; i < 20; i++) {
      const dE = (E - e * Math.sin(E) - M) / (1 - e * Math.cos(E));
      E -= dE;
      if (Math.abs(dE) < 1e-12) break;
    }
    return E;
  }

  // ---- Sun (apparent, equinox of date) -------------------------------------------------------
  function sunPosition(jd) {
    const jdTT = jd + deltaT(jd);
    const T = (jdTT - J2000) / 36525;
    const L0 = 280.46646 + 36000.76983 * T + 0.0003032 * T * T;
    const M = 357.52911 + 35999.05029 * T - 0.0001537 * T * T;
    const e = 0.016708634 - 0.000042037 * T;
    const C = (1.914602 - 0.004817 * T - 0.000014 * T * T) * sin(M) + (0.019993 - 0.000101 * T) * sin(2 * M) + 0.000289 * sin(3 * M);
    const nu = M + C;
    const R = 1.000001018 * (1 - e * e) / (1 + e * cos(nu));
    const om = 125.04 - 1934.136 * T;
    const lon = norm360(L0 + C - 0.00569 - 0.00478 * sin(om));
    const eps = obliquity(T) + 0.00256 * cos(om);
    const { ra, dec } = eclToEq(lon, 0, eps);
    return { ra, dec, lon, lat: 0, dist: R };
  }

  // ---- Moon (geocentric, equinox of date) -----------------------------------------------------
  const EARTH_RADII_PER_AU = 23454.78;
  function moonPosition(jd) {
    const jdTT = jd + deltaT(jd);
    const d = jdTT - 2451543.5; // Schlyter's day 0 = 1999 Dec 31 0h
    const N = 125.1228 - 0.0529538083 * d;
    const i = 5.1454;
    const w = 318.0634 + 0.1643573223 * d;
    const a = 60.2666, e = 0.0549;
    const M = norm360(115.3654 + 13.0649929509 * d);
    const E = kepler(M * RAD, e);
    const xv = a * (Math.cos(E) - e), yv = a * Math.sqrt(1 - e * e) * Math.sin(E);
    const v = Math.atan2(yv, xv) * DEG;
    let r = Math.hypot(xv, yv);
    const xh = r * (cos(N) * cos(v + w) - sin(N) * sin(v + w) * cos(i));
    const yh = r * (sin(N) * cos(v + w) + cos(N) * sin(v + w) * cos(i));
    const zh = r * sin(v + w) * sin(i);
    let lon = Math.atan2(yh, xh) * DEG;
    let lat = Math.atan2(zh, Math.hypot(xh, yh)) * DEG;
    // perturbations
    const Ms = norm360(356.047 + 0.9856002585 * d), ws = 282.9404 + 4.70935e-5 * d;
    const Ls = Ms + ws, Lm = M + w + N, D = Lm - Ls, F = Lm - N, Mm = M;
    lon += -1.274 * sin(Mm - 2 * D) + 0.658 * sin(2 * D) - 0.186 * sin(Ms) - 0.059 * sin(2 * Mm - 2 * D)
      - 0.057 * sin(Mm - 2 * D + Ms) + 0.053 * sin(Mm + 2 * D) + 0.046 * sin(2 * D - Ms) + 0.041 * sin(Mm - Ms)
      - 0.035 * sin(D) - 0.031 * sin(Mm + Ms) - 0.015 * sin(2 * F - 2 * D) + 0.011 * sin(Mm - 4 * D);
    lat += -0.173 * sin(F - 2 * D) - 0.055 * sin(Mm - F - 2 * D) - 0.046 * sin(Mm + F - 2 * D)
      + 0.033 * sin(F + 2 * D) + 0.017 * sin(2 * Mm + F);
    r += -0.58 * cos(Mm - 2 * D) - 0.46 * cos(2 * D);
    lon = norm360(lon);
    const T = (jdTT - J2000) / 36525;
    const { ra, dec } = eclToEq(lon, lat, obliquity(T));
    return { ra, dec, lon, lat, dist: r / EARTH_RADII_PER_AU, distEarthRadii: r };
  }

  // ---- Planets (JPL approximate elements, J2000 ecliptic) ------------------------------------
  // [a, e, I, L, long. perihelion, long. node] and their rates per Julian century.
  const ELEMENTS = {
    mercury: [[0.38709927, 0.20563593, 7.00497902, 252.2503235, 77.45779628, 48.33076593],
      [0.00000037, 0.00001906, -0.00594749, 149472.67411175, 0.16047689, -0.12534081]],
    venus: [[0.72333566, 0.00677672, 3.39467605, 181.9790995, 131.60246718, 76.67984255],
      [0.0000039, -0.00004107, -0.0007889, 58517.81538729, 0.00268329, -0.27769418]],
    earth: [[1.00000261, 0.01671123, -0.00001531, 100.46457166, 102.93768193, 0],
      [0.00000562, -0.00004392, -0.01294668, 35999.37244981, 0.32327364, 0]],
    mars: [[1.52371034, 0.0933941, 1.84969142, -4.55343205, -23.94362959, 49.55953891],
      [0.00001847, 0.00007882, -0.00813131, 19140.30268499, 0.44441088, -0.29257343]],
    jupiter: [[5.202887, 0.04838624, 1.30439695, 34.39644051, 14.72847983, 100.47390909],
      [-0.00011607, -0.00013253, -0.00183714, 3034.74612775, 0.21252668, 0.20469106]],
    saturn: [[9.53667594, 0.05386179, 2.48599187, 49.95424423, 92.59887831, 113.66242448],
      [-0.0012506, -0.00050991, 0.00193609, 1222.49362201, -0.41897216, -0.28867794]],
    uranus: [[19.18916464, 0.04725744, 0.77263783, 313.23810451, 170.9542763, 74.01692503],
      [-0.00196176, -0.00004397, -0.00242939, 428.48202785, 0.40805281, 0.04240589]],
    neptune: [[30.06992276, 0.00859048, 1.77004347, -55.12002969, 44.96476227, 131.78422574],
      [0.00026291, 0.00005105, 0.00035372, 218.45945325, -0.32241464, -0.00508664]],
  };

  // Heliocentric position in AU, J2000 ecliptic frame.
  function helio(name, jdTT) {
    const T = (jdTT - J2000) / 36525;
    const [el, rate] = ELEMENTS[name];
    const a = el[0] + rate[0] * T, e = el[1] + rate[1] * T, I = el[2] + rate[2] * T;
    const L = el[3] + rate[3] * T, peri = el[4] + rate[4] * T, node = el[5] + rate[5] * T;
    const w = peri - node;
    const M = norm180(L - peri);
    const E = kepler(M * RAD, e);
    const xp = a * (Math.cos(E) - e), yp = a * Math.sqrt(1 - e * e) * Math.sin(E);
    const cw = cos(w), sw = sin(w), cO = cos(node), sO = sin(node), cI = cos(I), sI = sin(I);
    return [
      (cw * cO - sw * sO * cI) * xp + (-sw * cO - cw * sO * cI) * yp,
      (cw * sO + sw * cO * cI) * xp + (-sw * sO + cw * cO * cI) * yp,
      sw * sI * xp + cw * sI * yp,
    ];
  }

  // Geocentric astrometric position (J2000 equator, light time applied) + distances.
  function planetJ2000(name, jd) {
    const jdTT = jd + deltaT(jd);
    const earth = helio('earth', jdTT);
    let p = helio(name, jdTT), g, dist = 0;
    for (let k = 0; k < 2; k++) {
      g = [p[0] - earth[0], p[1] - earth[1], p[2] - earth[2]];
      dist = Math.hypot(g[0], g[1], g[2]);
      p = helio(name, jdTT - dist * 0.0057755183);
    }
    g = [p[0] - earth[0], p[1] - earth[1], p[2] - earth[2]];
    dist = Math.hypot(g[0], g[1], g[2]);
    const ce = cos(EPS0), se = sin(EPS0);
    const x = g[0], y = ce * g[1] - se * g[2], z = se * g[1] + ce * g[2];
    const r = Math.hypot(p[0], p[1], p[2]);
    const sunEarth = Math.hypot(earth[0], earth[1], earth[2]);
    // ecliptic geocentric longitude / latitude (J2000), used for Saturn's rings
    const eLon = norm360(Math.atan2(g[1], g[0]) * DEG), eLat = Math.asin(g[2] / dist) * DEG;
    return { ...vecToRaDec(x, y, z), dist, r, sunEarth, eLon, eLat, helioLon: norm360(Math.atan2(p[1], p[0]) * DEG), T: (jdTT - J2000) / 36525 };
  }

  // Apparent magnitude (Meeus ch. 41, older formulas; Saturn with its rings, ch. 45).
  function planetMagnitude(name, pos) {
    const { r, dist: D, sunEarth: R } = pos;
    const cosI = (r * r + D * D - R * R) / (2 * r * D);
    const i = Math.acos(Math.max(-1, Math.min(1, cosI))) * DEG; // phase angle
    const base = 5 * Math.log10(r * D);
    switch (name) {
      case 'mercury': return -0.42 + base + 0.038 * i - 0.000273 * i * i + 0.000002 * i * i * i;
      case 'venus': return -4.4 + base + 0.0009 * i + 0.000239 * i * i - 0.00000065 * i * i * i;
      case 'mars': return -1.52 + base + 0.016 * i;
      case 'jupiter': return -9.4 + base + 0.005 * i;
      case 'saturn': {
        const T = pos.T, inc = 28.075216 - 0.012998 * T, node = 169.50847 + 1.394681 * T;
        const B = Math.asin(sin(inc) * cos(pos.eLat) * sin(pos.eLon - node) - cos(inc) * sin(pos.eLat)) * DEG;
        const sB = Math.abs(sin(B));
        return -8.88 + base - 2.6 * sB + 1.25 * sB * sB; // ignores the small phase term
      }
      case 'uranus': return -7.19 + base;
      case 'neptune': return -6.87 + base;
      default: return 0;
    }
  }

  // ---- Moon phase -----------------------------------------------------------------------------
  // Elongation of the Moon east of the Sun (0 new, 90 first quarter, 180 full, 270 last quarter).
  function moonElongation(jd) {
    return norm360(moonPosition(jd).lon - sunPosition(jd).lon);
  }
  // Lit fraction and elongation only (cheap: no search for the last new moon).
  function moonLight(jd) {
    const s = sunPosition(jd), m = moonPosition(jd);
    const elong = norm360(m.lon - s.lon);
    const cpsi = cos(m.lat) * cos(m.lon - s.lon);
    const psi = Math.acos(cpsi) * DEG;
    const i = Math.atan2(s.dist * sin(psi), m.dist - s.dist * cpsi) * DEG; // phase angle
    return { elong, illum: (1 + cos(i)) / 2, phaseAngle: i, waxing: elong < 180, name: phaseName(elong) };
  }
  function moonPhase(jd) {
    const light = moonLight(jd);
    const prevNew = nextPhase(jd - 30, 0, jd);
    return { ...light, age: jd - prevNew, lastNew: prevNew };
  }
  function phaseName(elong) {
    const names = ['New moon', 'Waxing crescent', 'First quarter', 'Waxing gibbous', 'Full moon', 'Waning gibbous', 'Last quarter', 'Waning crescent'];
    return names[Math.floor(norm360(elong + 22.5) / 45) % 8];
  }
  // Time (JD) of the next moment after jd when the elongation equals target (0 new, 180 full, ...).
  // With `before`, returns the last such moment before that JD instead (searching from jd).
  function nextPhase(jd, target, before) {
    const solve = (start) => {
      let t = start + norm360(target - moonElongation(start)) / 12.19;
      for (let k = 0; k < 12; k++) {
        const f = norm180(moonElongation(t) - target);
        const rate = norm180(moonElongation(t + 0.05) - moonElongation(t)) / 0.05;
        const dt = f / rate;
        t -= dt;
        if (Math.abs(dt) < 1e-5) break;
      }
      return t;
    };
    if (before === undefined) {
      let t = solve(jd);
      if (t <= jd) t = solve(jd + 2);
      return t;
    }
    // last one before `before`
    let t = solve(before - 29.6);
    if (t > before) t = solve(before - 31);
    let n = solve(t + 2);
    while (n < before) { t = n; n = solve(t + 2); }
    return t;
  }

  // ---- Positions of everything for an observer -------------------------------------------------
  const PLANETS = ['mercury', 'venus', 'mars', 'jupiter', 'saturn', 'uranus', 'neptune'];
  const NAMES = { sun: 'Sun', moon: 'Moon', mercury: 'Mercury', venus: 'Venus', mars: 'Mars', jupiter: 'Jupiter', saturn: 'Saturn', uranus: 'Uranus', neptune: 'Neptune' };

  // Equatorial of-date position of a body (ra, dec) + extra info. Moon includes parallax info.
  function bodyEquatorial(id, jd, pm) {
    if (id === 'sun') { const s = sunPosition(jd); return { ra: s.ra, dec: s.dec, dist: s.dist, mag: -26.7 }; }
    if (id === 'moon') {
      const m = moonPosition(jd);
      return { ra: m.ra, dec: m.dec, dist: m.dist, parallax: Math.asin(1 / m.distEarthRadii) * DEG };
    }
    const p = planetJ2000(id, jd);
    const q = precess(p.ra, p.dec, jd + deltaT(jd), pm);
    return { ra: q.ra, dec: q.dec, dist: p.dist, mag: planetMagnitude(id, p), j2000: p };
  }

  // Alt/az of a body for an observer {lat, lon}. Moon altitude is topocentric (parallax).
  function bodyHorizontal(id, jd, obs, pm) {
    const q = bodyEquatorial(id, jd, pm);
    const lst = gmst(jd) + obs.lon;
    const h = toHorizontal(q.ra, q.dec, obs.lat, lst);
    if (q.parallax) h.alt -= q.parallax * cos(h.alt);
    return { ...q, ...h };
  }

  // Standard altitudes for rise/set: refraction 34' (+ semidiameter 16' for Sun and Moon).
  const H0 = { sun: -0.8333, moon: -0.8333 };
  const DEFAULT_H0 = -0.5667;

  // Rise, transit and set within [jd0, jd0 + span). altFn(jd) returns altitude in degrees.
  // Returns { rise, set, transit, transitAlt, alwaysUp, alwaysDown, events } (JD or null):
  // rise/set are the first of each in the window (so a set can come before the rise), and
  // events lists every rise and set plus the transit, in time order.
  function riseSet(altFn, jd0, h0, span = 1) {
    const step = 1 / 72; // 20 minutes
    const n = Math.round(span / step);
    let prevT = jd0, prevA = altFn(jd0) - h0;
    let rise = null, set = null, transit = jd0, transitAlt = prevA + h0, anyUp = prevA > 0, anyDown = prevA <= 0;
    const events = [];
    const refine = (t1, a1, t2) => {
      let lo = t1, hi = t2;
      const up = a1 <= 0;
      for (let k = 0; k < 12; k++) {
        const mid = (lo + hi) / 2, a = altFn(mid) - h0;
        if ((a > 0) === up) hi = mid; else lo = mid;
      }
      return (lo + hi) / 2;
    };
    const samples = [[prevT, prevA + h0]];
    for (let k = 1; k <= n; k++) {
      const t = jd0 + k * step, a = altFn(t) - h0;
      samples.push([t, a + h0]);
      if (a > 0) anyUp = true; else anyDown = true;
      if (prevA <= 0 && a > 0) { const x = refine(prevT, prevA, t); events.push({ type: 'rise', jd: x }); if (rise === null) rise = x; }
      if (prevA > 0 && a <= 0) { const x = refine(prevT, prevA, t); events.push({ type: 'set', jd: x }); if (set === null) set = x; }
      prevT = t; prevA = a;
    }
    // transit: highest sample, refined with a parabola through its neighbours
    let best = 0;
    for (let k = 1; k < samples.length; k++) if (samples[k][1] > samples[best][1]) best = k;
    transit = samples[best][0]; transitAlt = samples[best][1];
    if (best > 0 && best < samples.length - 1) {
      const y0 = samples[best - 1][1], y1 = samples[best][1], y2 = samples[best + 1][1];
      const den = y0 - 2 * y1 + y2;
      if (den < 0) {
        const off = 0.5 * (y0 - y2) / den;
        transit += off * step;
        transitAlt = y1 - 0.25 * (y0 - y2) * off;
      }
    }
    if (best > 0 && best < samples.length - 1) events.push({ type: 'transit', jd: transit, alt: transitAlt });
    events.sort((a, b) => a.jd - b.jd);
    return { rise, set, transit, transitAlt, alwaysUp: !anyDown, alwaysDown: !anyUp, events };
  }

  function bodyRiseSet(id, jd0, obs, span = 1) {
    const pm = precessionMatrix(jd0);
    const fn = (jd) => {
      const q = bodyEquatorial(id, jd, pm);
      const h = toHorizontal(q.ra, q.dec, obs.lat, gmst(jd) + obs.lon);
      return q.parallax ? h.alt - q.parallax * cos(h.alt) : h.alt;
    };
    return riseSet(fn, jd0, H0[id] ?? DEFAULT_H0, span);
  }

  // Fixed object (of-date ra/dec): rise/set by the same sampler (cheap, no orbit math).
  function starRiseSet(ra, dec, jd0, obs, span = 1) {
    return riseSet((jd) => toHorizontal(ra, dec, obs.lat, gmst(jd) + obs.lon).alt, jd0, DEFAULT_H0, span);
  }

  const api = {
    RAD, DEG, J2000, norm360, norm180, jdFromMs, msFromJd, deltaT, obliquity, gmst, eclToEq,
    precessionMatrix, applyMatrix, precess, toHorizontal, kepler,
    sunPosition, moonPosition, planetJ2000, planetMagnitude, moonPhase, moonLight, moonElongation, nextPhase, phaseName,
    PLANETS, NAMES, bodyEquatorial, bodyHorizontal, riseSet, bodyRiseSet, starRiseSet, H0, DEFAULT_H0,
  };
  if (typeof window !== 'undefined') window.Astro = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})();
