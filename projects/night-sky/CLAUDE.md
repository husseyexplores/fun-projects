# night-sky: Night sky

Where the Sun, Moon, planets (Mercury to Neptune) and ~900 bright stars are for any date and place,
worked out on the device with no network. Sky chart with constellation lines, a time slider and
playback, a Moon card (phase, % lit, age, rise/set, next full/new) and a "Tonight" list in plain words.
Served at `/night-sky/`. Repo-wide rules are in the root CLAUDE.md. First built 2026-11-13.

## Code map (`site/assets/`)

- `astro.js` (`Astro`, also loads in Node): all the math. Sun (Meeus ch. 25), Moon (Schlyter, with
  the main perturbations), planets (JPL approximate Keplerian elements, table 1, 1800-2050; light time
  applied), ΔT, precession J2000 → date (Meeus ch. 21), sidereal time, alt/az, planet magnitudes
  (Meeus ch. 41, Saturn's rings ch. 45), Moon phase / `nextPhase` (Newton search on elongation),
  `riseSet` (samples altitude every 20 min over a window, bisects crossings; returns first rise/set
  plus `events` in time order, since a set can come before the rise in a noon-to-noon window).
  Frames: Sun and Moon are of date; planets and stars are J2000, precessed to date for display.
  Moon altitude is topocentric (parallax). Azimuth from north through east; longitude east-positive.
- `stars.js` (`StarData`): generated, don't edit. `[ra, dec, mag, B-V, proper name, constellation,
  Bayer label]`, brightest first; `lines` (constellation → index pairs), `lineLabels`, `constellations`.
- `sky.js` (`SkyChart`): canvas chart. Stereographic, zenith in the middle, horizon at the edge, the
  facing direction at the bottom (E on the left when facing S). Draws only on `request()` (once per
  frame at most). Sky colors are fixed (always a night/twilight/day sky), so it needs no theme tokens.
  Also `SkyChart.drawMoon` (phase disc, lit side toward +x).
- `pages/index.js`: controls, time zones, the "window", scene, Moon card, Tonight, details.
- `pwa.js`, `sw.js`: install/offline, copied from the other projects.

## Behaviour worth knowing

- Times are UTC ms internally, shown in the place's zone: a city's own IANA zone (via `Intl`, works
  offline), or the device's zone for typed coordinates and "Use my location". `fromWall` converts a
  wall-clock time in a zone back to UTC.
- The slider covers a "window" from local noon to the next local noon (23/25 h across DST changes).
  Star precession, the ecliptic and cached rise/set times are per window. The Tonight card covers the
  window's night, except in the morning once the Sun is up, when it shows the coming night.
- Playback loops within the window. The Moon card and details refresh at most 4×/s while playing.
- Changing the city keeps the same wall-clock time there, unless the page is following "Now".
- Facing defaults to the equator (S in the north, N in the south) until the user picks one.
- Storage: `localStorage["night-sky-place"]` (name, lat, lon, tz; only after the user picks a place;
  geolocation is rounded to 0.01°), `localStorage["night-sky-view"]` (toggles, chosen facing). Caches
  `night-sky-<version>`.

## Star data

`tools/make-stars.mjs <bsc5.dat>` rebuilds `site/assets/stars.js` from the Yale Bright Star Catalogue
(5th rev. ed., public domain, http://tdc-www.harvard.edu/catalogs/bsc5.dat.gz; download it outside
the repo). Magnitude limit, proper names and constellation lines (chains of Bayer letters, e.g.
`'Alp-Bet-Gam'`, `'Bet Tau'` for a star in another constellation) are written in that script. Where a
letter has several components (α¹, α²), the brightest is used.

## Checks for this project

- `bun projects/night-sky/checks/astro-check.mjs` (Node works too; `VERBOSE=1` lists every check).
  Compares against JPL Horizons values hard-coded in the file (planets ≤0.2°, Sun 0.05°, Moon 0.25°
  at four dates 2000-2040; new/full moons within 1 h), Meeus worked examples (precession, sidereal
  time), London midsummer sunrise/sunset, midnight sun, Polaris altitude, magnitudes, and the star
  file (count, every constellation line < 30° long). Current worst errors: Saturn 0.16°, Moon 0.05°.
- In headless Brave: a night sky (e.g. New York 21:00) and a daytime one, both themes, 375 px wide,
  Sydney (southern sky, faces N), Reykjavík in June (no dark night), hover and tap on a dot, Tonight
  list buttons, playback (should stay at ~16.7 ms frames), from disk and served, offline.
