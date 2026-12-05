// Node check for site/assets/astro.js. Run: bun projects/night-sky/checks/astro-check.mjs
// (or node). Exits non-zero on failure.
//
// Reference values come from JPL Horizons (ssd.jpl.nasa.gov, geocentric, fetched 2026-11-13):
//   planets: astrometric RA/Dec, J2000 (quantity 1)
//   Sun and Moon: apparent RA/Dec of date (quantity 2)
//   Moon phases: times when the Moon's and Sun's geocentric ecliptic longitudes differ by 0/180°
//   (quantity 31, 10-minute steps, interpolated)
// Precession: Meeus, Astronomical Algorithms, example 21.b.
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

const here = dirname(fileURLToPath(import.meta.url));
const ctx = { module: { exports: {} }, Math, console };
vm.runInNewContext(readFileSync(join(here, '../site/assets/astro.js'), 'utf8'), ctx);
const A = ctx.module.exports;
const starsCtx = { module: { exports: {} } };
vm.runInNewContext(readFileSync(join(here, '../site/assets/stars.js'), 'utf8'), starsCtx);
const STARS = starsCtx.module.exports;

let failures = 0, checks = 0;
function ok(cond, msg) {
  checks++;
  if (!cond) { failures++; console.log('FAIL ' + msg); } else if (process.env.VERBOSE) console.log('ok   ' + msg);
}
// angular separation in degrees
function sep(ra1, d1, ra2, d2) {
  const r = Math.PI / 180;
  const c = Math.sin(d1 * r) * Math.sin(d2 * r) + Math.cos(d1 * r) * Math.cos(d2 * r) * Math.cos((ra1 - ra2) * r);
  return Math.acos(Math.min(1, c)) / r;
}
const jdOf = (iso) => A.jdFromMs(Date.parse(iso));

// [JD (UT), [ra, dec] for each body]
const REF = {
  2451545.0: { sun: [281.27838, -23.03243], moon: [222.4522, -10.90065], mercury: [272.08522, -24.42038], venus: [239.90118, -18.45185], mars: [330.5246, -13.1805], jupiter: [23.86983, 8.5959], saturn: [38.766, 12.61628], uranus: [317.48381, -17.01884], neptune: [305.44265, -19.21243] },
  2459204.5: { sun: [269.53567, -23.43644], moon: [351.54116, -9.39783], mercury: [269.75235, -24.95631], venus: [244.69761, -20.2973], mars: [20.70311, 9.38227], jupiter: [302.32554, -20.60948], saturn: [302.39161, -20.49182], uranus: [34.50461, 13.3142], neptune: [349.4044, -5.73756] },
  2461041.5: { sun: [281.4947, -23.01725], moon: [63.92031, 26.4037], mercury: [268.13109, -23.99489], venus: [279.66547, -23.64468], mars: [283.48904, -23.75166], jupiter: [112.72933, 22.03458], saturn: [357.04711, -3.74068], uranus: [55.35629, 19.42464], neptune: [359.74402, -1.56338] },
  2466154.5: { sun: [281.04888, -23.046], moon: [118.89326, 24.43904], mercury: [277.91708, -24.79425], venus: [241.53583, -18.96093], mars: [103.33817, 26.64048], jupiter: [181.33592, 0.81853], saturn: [191.13123, -2.21365], uranus: [124.07975, 20.35793], neptune: [28.80741, 9.91615] },
};
const TOL = { sun: 0.05, moon: 0.25, mercury: 0.1, venus: 0.1, mars: 0.1, jupiter: 0.2, saturn: 0.2, uranus: 0.2, neptune: 0.2 };

let worst = {};
for (const [jdStr, bodies] of Object.entries(REF)) {
  const jd = +jdStr;
  for (const [id, [ra, dec]] of Object.entries(bodies)) {
    let p;
    if (id === 'sun') p = A.sunPosition(jd);
    else if (id === 'moon') p = A.moonPosition(jd);
    else p = A.planetJ2000(id, jd);
    const d = sep(p.ra, p.dec, ra, dec);
    worst[id] = Math.max(worst[id] || 0, d);
    ok(d < TOL[id], `${id} at JD ${jd}: off by ${d.toFixed(3)}° (limit ${TOL[id]}°)`);
  }
}
console.log('Largest position errors (°):', Object.entries(worst).map(([k, v]) => `${k} ${v.toFixed(3)}`).join(', '));

// Moon phases: within 1 hour
const PHASES = [
  ['2026-02-01T22:09Z', 180], ['2026-02-17T12:01Z', 0], ['2026-03-03T11:38Z', 180], ['2026-03-19T01:23Z', 0],
];
for (const [iso, target] of PHASES) {
  const jd = jdOf(iso);
  const found = A.nextPhase(jd - 5, target);
  const errH = Math.abs(found - jd) * 24;
  ok(errH < 1, `${target ? 'full' : 'new'} moon ${iso}: off by ${(errH * 60).toFixed(0)} min`);
}
// previous new moon / age
const ph = A.moonPhase(jdOf('2026-02-20T12:01Z'));
ok(Math.abs(ph.age - 3) < 0.05, `moon age 3 days after new moon: ${ph.age.toFixed(3)}`);
ok(ph.waxing && ph.name === 'Waxing crescent', `phase name ${ph.name}`);
const full = A.moonPhase(jdOf('2026-03-03T11:38Z'));
ok(full.illum > 0.99 && full.name === 'Full moon', `full moon illumination ${full.illum.toFixed(4)}`);

// Precession (Meeus example 21.b): theta Persei, J2000 -> 2028 Nov 13.19 TD
{
  const jdTT = 2462088.69;
  const q = A.precess(41.054063, 49.22775, jdTT);
  const d = sep(q.ra, q.dec, 41.547214, 49.348483);
  ok(d < 0.0005, `precession example: off by ${(d * 3600).toFixed(2)}"`);
}

// Sidereal time (Meeus example 12.a): 1987 April 10, 0h UT -> 13h10m46.3668s
{
  const g = A.gmst(2446895.5);
  const ref = (13 + 10 / 60 + 46.3668 / 3600) * 15;
  ok(Math.abs(g - ref) < 0.0001, `GMST example: ${g.toFixed(6)} vs ${ref.toFixed(6)}`);
}

// Sunrise/sunset: London (51.5074 N, 0.1278 W), 2026-06-21: sunrise 04:43 UTC+1, sunset 21:21 UTC+1
{
  const obs = { lat: 51.5074, lon: -0.1278 };
  const rs = A.bodyRiseSet('sun', jdOf('2026-06-21T00:00Z'), obs);
  const t = (jd) => new Date(A.msFromJd(jd)).toISOString().slice(11, 16);
  const rise = (rs.rise - jdOf('2026-06-21T03:43Z')) * 1440, set = (rs.set - jdOf('2026-06-21T20:21Z')) * 1440;
  ok(Math.abs(rise) < 3 && Math.abs(set) < 3, `London midsummer sunrise ${t(rs.rise)} / sunset ${t(rs.set)} UTC (expected 03:43 / 20:21)`);
  const noon = A.bodyRiseSet('sun', jdOf('2026-06-21T00:00Z'), { lat: 78, lon: 15 });
  ok(noon.alwaysUp, 'midnight sun at Svalbard in June');
}

// Alt/az sanity: Polaris altitude ~ observer latitude
{
  const pol = STARS.stars.find((s) => s[4] === 'Polaris');
  ok(!!pol, 'Polaris is in the catalogue');
  const jd = jdOf('2026-01-01T00:00Z');
  const q = A.precess(pol[0], pol[1], jd);
  const h = A.toHorizontal(q.ra, q.dec, 40, A.gmst(jd) + 10);
  ok(Math.abs(h.alt - 40) < 1, `Polaris altitude at 40° N: ${h.alt.toFixed(2)}`);
}

// Planet magnitudes in a sensible range (Venus around -4, Jupiter around -2.5)
{
  const jd = jdOf('2026-01-10T00:00Z');
  const v = A.bodyEquatorial('venus', jd).mag, j = A.bodyEquatorial('jupiter', jd).mag, s = A.bodyEquatorial('saturn', jd).mag;
  ok(v > -4.9 && v < -3.7, `Venus magnitude ${v.toFixed(2)}`);
  ok(j > -2.9 && j < -1.9, `Jupiter magnitude ${j.toFixed(2)}`);
  ok(s > -0.5 && s < 1.5, `Saturn magnitude ${s.toFixed(2)}`);
}

// Star catalogue: size, brightest star, every constellation line joins two stars that look close
{
  ok(STARS.stars.length > 500 && STARS.stars.length < 1500, `star count ${STARS.stars.length}`);
  const sirius = STARS.stars.find((s) => s[4] === 'Sirius');
  ok(sirius && Math.abs(sirius[2] + 1.46) < 0.01, 'Sirius magnitude -1.46');
  let long = 0;
  for (const [, pairs] of Object.entries(STARS.lines)) {
    for (let k = 0; k < pairs.length; k += 2) {
      const a = STARS.stars[pairs[k]], b = STARS.stars[pairs[k + 1]];
      if (!a || !b || sep(a[0], a[1], b[0], b[1]) > 30) long++;
    }
  }
  ok(long === 0, `constellation lines longer than 30° or broken: ${long}`);
}

console.log(`${checks - failures}/${checks} checks passed`);
if (failures) process.exit(1);
