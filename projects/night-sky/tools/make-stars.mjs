// Writes site/assets/stars.js from the Yale Bright Star Catalogue, 5th revised edition
// (Hoffleit & Warren 1991, public domain; http://tdc-www.harvard.edu/catalogs/bsc5.dat.gz).
//
// Usage: bun projects/night-sky/tools/make-stars.mjs <path to unzipped bsc5.dat>
//
// Keeps stars down to magnitude 4.5, plus fainter stars that constellation lines need.
// Star names (proper names) and constellation lines below are written by hand.
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const MAG_LIMIT = 4.5;
const src = process.argv[2];
if (!src) { console.error('usage: make-stars.mjs <bsc5.dat>'); process.exit(1); }
const out = join(dirname(fileURLToPath(import.meta.url)), '../site/assets/stars.js');

// Proper names, by Bayer designation as written in the catalogue ("Alp CMa").
const NAMES = {
  'Alp CMa': 'Sirius', 'Alp Car': 'Canopus', 'Alp Boo': 'Arcturus', 'Alp Cen': 'Rigil Kentaurus', 'Alp Lyr': 'Vega',
  'Alp Aur': 'Capella', 'Bet Ori': 'Rigel', 'Alp CMi': 'Procyon', 'Alp Eri': 'Achernar', 'Alp Ori': 'Betelgeuse',
  'Bet Cen': 'Hadar', 'Alp Aql': 'Altair', 'Alp Cru': 'Acrux', 'Alp Tau': 'Aldebaran', 'Alp Sco': 'Antares',
  'Alp Vir': 'Spica', 'Bet Gem': 'Pollux', 'Alp PsA': 'Fomalhaut', 'Alp Cyg': 'Deneb', 'Bet Cru': 'Mimosa',
  'Alp Leo': 'Regulus', 'Eps CMa': 'Adhara', 'Alp Gem': 'Castor', 'Lam Sco': 'Shaula', 'Gam Cru': 'Gacrux',
  'Gam Ori': 'Bellatrix', 'Bet Tau': 'Elnath', 'Bet Car': 'Miaplacidus', 'Eps Ori': 'Alnilam', 'Alp Gru': 'Alnair',
  'Zet Ori': 'Alnitak', 'Eps UMa': 'Alioth', 'Alp UMa': 'Dubhe', 'Alp Per': 'Mirfak', 'Del CMa': 'Wezen',
  'The Sco': 'Sargas', 'Eps Sgr': 'Kaus Australis', 'Eps Car': 'Avior', 'Eta UMa': 'Alkaid', 'Bet Aur': 'Menkalinan',
  'Alp TrA': 'Atria', 'Gam Gem': 'Alhena', 'Alp Pav': 'Peacock', 'Alp UMi': 'Polaris', 'Bet CMa': 'Mirzam',
  'Alp Hya': 'Alphard', 'Alp Ari': 'Hamal', 'Gam Leo': 'Algieba', 'Bet Cet': 'Diphda', 'Sig Sgr': 'Nunki',
  'Zet UMa': 'Mizar', 'Kap Ori': 'Saiph', 'Alp And': 'Alpheratz', 'Bet And': 'Mirach', 'Bet Per': 'Algol',
  'Bet Leo': 'Denebola', 'Alp Oph': 'Rasalhague', 'Bet UMi': 'Kochab', 'Alp Cas': 'Schedar', 'Bet Cyg': 'Albireo',
  'Bet UMa': 'Merak', 'Gam UMa': 'Phecda', 'Del UMa': 'Megrez', 'Alp Peg': 'Markab', 'Bet Peg': 'Scheat',
  'Gam Peg': 'Algenib', 'Eps Peg': 'Enif', 'Alp Lib': 'Zubenelgenubi', 'Gam Cyg': 'Sadr', 'Bet Cas': 'Caph',
  'Gam Dra': 'Eltanin', 'Alp Cep': 'Alderamin', 'Alp Cet': 'Menkar', 'Gam And': 'Almach', 'Eps Boo': 'Izar',
  'Del Sco': 'Dschubba', 'Eta Tau': 'Alcyone (Pleiades)', 'Bet Lib': 'Zubeneschamali', 'Alp Ser': 'Unukalhai',
  'Alp Col': 'Phact', 'Alp Lep': 'Arneb', 'Bet Lyr': 'Sheliak', 'Gam Lyr': 'Sulafat', 'Del Cas': 'Ruchbah',
  'Gam Cas': 'Navi', 'Alp CrB': 'Alphecca', 'Bet Ari': 'Sheratan', 'Omi Cet': 'Mira', 'Alp Phe': 'Ankaa',
  'Gam Vel': 'Regor', 'Del Vel': 'Alsephina', 'Lam Vel': 'Suhail', 'Bet Eri': 'Cursa', 'Zet Pup': 'Naos',
};

// Constellation lines: per constellation, a list of chains "A-B-C" (Bayer names in that
// constellation; "Bet Tau" style for a star in another one).
const LINES = {
  And: ['Alp-Del-Bet-Gam'],
  Aql: ['Gam-Alp-Bet', 'Alp-Del-Lam', 'Del-Zet', 'Del-The'],
  Ari: ['Alp-Bet-Gam'],
  Aur: ['Alp-Bet-The-Bet Tau-Iot-Alp'],
  Boo: ['Alp-Eps-Del-Bet-Gam-Rho-Alp', 'Alp-Eta'],
  CMa: ['Bet-Alp-Del-Eps', 'Del-Eta'],
  CMi: ['Alp-Bet'],
  Cas: ['Eps-Del-Gam-Alp-Bet'],
  Cen: ['Alp-Bet-Eps-Gam'],
  Cep: ['Alp-Bet-Gam-Iot-Zet-Alp'],
  Crv: ['Gam-Del-Bet-Eps-Gam'],
  Cru: ['Alp-Gam', 'Bet-Del'],
  Cyg: ['Alp-Gam-Eta-Bet', 'Del-Gam-Eps'],
  Del: ['Alp-Bet-Del-Gam-Alp', 'Bet-Eps'],
  Gem: ['Alp-Tau-Eps-Mu', 'Bet-Del-Zet-Gam', 'Alp-Bet'],
  Her: ['Eps-Zet-Eta-Pi-Eps', 'Zet-Bet', 'Pi-Del'],
  Leo: ['Alp-Eta-Gam-Zet-Mu-Eps', 'Gam-Del-Bet-The-Alp', 'The-Del'],
  Lyr: ['Alp-Zet-Bet-Gam-Del-Zet'],
  Ori: ['Alp-Lam-Gam', 'Alp-Zet-Eps-Del-Gam', 'Zet-Kap', 'Del-Bet'],
  Peg: ['Alp-Bet-Alp And', 'Alp And-Gam-Alp', 'Alp-Zet-The-Eps'],
  Per: ['Gam-Alp-Del-Eps-Zet', 'Alp-Bet-Rho'],
  Sco: ['Bet-Del-Pi', 'Del-Sig-Alp-Tau-Eps-Mu-Zet-Eta-The-Iot-Kap-Lam'],
  Sgr: ['Gam-Del-Eps-Gam', 'Eps-Zet-Phi-Del-Lam-Phi', 'Phi-Sig-Tau-Zet'],
  Tau: ['Gam-Del-Eps-Bet', 'Gam-The-Alp-Zet'],
  TrA: ['Alp-Bet-Gam-Alp'],
  UMa: ['Eta-Zet-Eps-Del-Alp-Bet-Gam-Del'],
  UMi: ['Alp-Del-Eps-Zet-Bet-Gam-Eta-Zet'],
  Vir: ['Alp-Gam-Del-Eps', 'Gam-Eta-Bet', 'Alp-Zet-Del'],
};

const CON_NAMES = {
  And: 'Andromeda', Ant: 'Antlia', Aps: 'Apus', Aqr: 'Aquarius', Aql: 'Aquila', Ara: 'Ara', Ari: 'Aries', Aur: 'Auriga',
  Boo: 'Boötes', Cae: 'Caelum', Cam: 'Camelopardalis', Cnc: 'Cancer', CVn: 'Canes Venatici', CMa: 'Canis Major',
  CMi: 'Canis Minor', Cap: 'Capricornus', Car: 'Carina', Cas: 'Cassiopeia', Cen: 'Centaurus', Cep: 'Cepheus',
  Cet: 'Cetus', Cha: 'Chamaeleon', Cir: 'Circinus', Col: 'Columba', Com: 'Coma Berenices', CrA: 'Corona Australis',
  CrB: 'Corona Borealis', Crv: 'Corvus', Crt: 'Crater', Cru: 'Crux (Southern Cross)', Cyg: 'Cygnus', Del: 'Delphinus',
  Dor: 'Dorado', Dra: 'Draco', Equ: 'Equuleus', Eri: 'Eridanus', For: 'Fornax', Gem: 'Gemini', Gru: 'Grus',
  Her: 'Hercules', Hor: 'Horologium', Hya: 'Hydra', Hyi: 'Hydrus', Ind: 'Indus', Lac: 'Lacerta', Leo: 'Leo',
  LMi: 'Leo Minor', Lep: 'Lepus', Lib: 'Libra', Lup: 'Lupus', Lyn: 'Lynx', Lyr: 'Lyra', Men: 'Mensa',
  Mic: 'Microscopium', Mon: 'Monoceros', Mus: 'Musca', Nor: 'Norma', Oct: 'Octans', Oph: 'Ophiuchus', Ori: 'Orion',
  Pav: 'Pavo', Peg: 'Pegasus', Per: 'Perseus', Phe: 'Phoenix', Pic: 'Pictor', Psc: 'Pisces', PsA: 'Piscis Austrinus',
  Pup: 'Puppis', Pyx: 'Pyxis', Ret: 'Reticulum', Sge: 'Sagitta', Sgr: 'Sagittarius', Sco: 'Scorpius',
  Scl: 'Sculptor', Sct: 'Scutum', Ser: 'Serpens', Sex: 'Sextans', Tau: 'Taurus', Tel: 'Telescopium',
  Tri: 'Triangulum', TrA: 'Triangulum Australe', Tuc: 'Tucana', UMa: 'Ursa Major', UMi: 'Ursa Minor', Vel: 'Vela',
  Vir: 'Virgo', Vol: 'Volans', Vul: 'Vulpecula',
};
const LINE_LABELS = { UMa: 'Big Dipper', UMi: 'Little Dipper', Sgr: 'Teapot' };

const GREEK = {
  Alp: 'α', Bet: 'β', Gam: 'γ', Del: 'δ', Eps: 'ε', Zet: 'ζ', Eta: 'η', The: 'θ', Iot: 'ι', Kap: 'κ', Lam: 'λ', Mu: 'μ',
  Nu: 'ν', Xi: 'ξ', Omi: 'ο', Pi: 'π', Rho: 'ρ', Sig: 'σ', Tau: 'τ', Ups: 'υ', Phi: 'φ', Chi: 'χ', Psi: 'ψ', Ome: 'ω',
};

// Parse the fixed-width catalogue.
const all = [];
for (const line of readFileSync(src, 'latin1').split('\n')) {
  if (line.length < 107) continue;
  const f = (a, b) => line.slice(a - 1, b);
  const rah = f(76, 77).trim();
  const vmag = f(103, 107).trim();
  if (!rah || !vmag) continue; // a few entries (novae, galaxies) have no position or magnitude
  const ra = (+rah + +f(78, 79) / 60 + +f(80, 83) / 3600) * 15;
  const dec = (f(84, 84) === '-' ? -1 : 1) * (+f(85, 86) + +f(87, 88) / 60 + +f(89, 90) / 3600);
  const bayer = f(8, 10).trim(), sup = f(11, 11).trim(), con = f(12, 14).trim(), flam = f(5, 7).trim();
  const bv = f(110, 114).trim();
  all.push({ hr: +f(1, 4), ra, dec, mag: +vmag, bv: bv ? +bv : 0.6, bayer, sup, con, flam });
}

// Find a star by "Alp" (+ default constellation) or "Alp And". Several components (Alp1, Alp2):
// take the brightest.
function find(spec, con) {
  const [b, c] = spec.includes(' ') ? spec.split(' ') : [spec, con];
  const m = all.filter((s) => s.bayer === b && s.con === c).sort((x, y) => x.mag - y.mag);
  if (!m.length) throw new Error(`No star ${b} ${c}`);
  return m[0];
}

const keep = new Set(all.filter((s) => s.mag <= MAG_LIMIT));
const named = new Map();
for (const [key, name] of Object.entries(NAMES)) { const s = find(key); keep.add(s); named.set(s, name); }
const lineStars = {};
for (const [con, chains] of Object.entries(LINES)) {
  lineStars[con] = chains.map((ch) => ch.split('-').map((spec) => { const s = find(spec, con); keep.add(s); return s; }));
}

const stars = [...keep].sort((a, b) => a.mag - b.mag);
const index = new Map(stars.map((s, i) => [s, i]));
const lines = {};
for (const [con, chains] of Object.entries(lineStars)) {
  const pairs = [];
  for (const ch of chains) for (let k = 1; k < ch.length; k++) pairs.push(index.get(ch[k - 1]), index.get(ch[k]));
  lines[con] = pairs;
}

const r = (x, d) => +x.toFixed(d);
const label = (s) => (s.bayer ? (GREEK[s.bayer] || s.bayer) + (s.sup ? s.sup : '') : s.flam) || '';
const rows = stars.map((s) => JSON.stringify([r(s.ra, 3), r(s.dec, 3), r(s.mag, 2), r(s.bv, 2), named.get(s) || null, s.con || null, label(s) || null]));

const js = `/* Bright stars for the night-sky app. Generated by tools/make-stars.mjs, do not edit by hand.
 * Source: Yale Bright Star Catalogue, 5th revised edition (Hoffleit & Warren 1991), public domain,
 * via http://tdc-www.harvard.edu/catalogs/bsc5.html. Stars to magnitude ${MAG_LIMIT} plus a few fainter ones
 * used by constellation lines. Positions are J2000 (proper motion ignored).
 * stars: [ra°, dec°, magnitude, B-V color index, proper name, constellation, Bayer/Flamsteed label],
 *        sorted brightest first. lines: constellation -> flat list of star index pairs.
 */
(() => {
  'use strict';
  const data = {
    stars: [
${rows.map((x) => '      ' + x).join(',\n')}
    ],
    lines: ${JSON.stringify(lines)},
    lineLabels: ${JSON.stringify(LINE_LABELS)},
    constellations: ${JSON.stringify(CON_NAMES)},
  };
  if (typeof window !== 'undefined') window.StarData = data;
  if (typeof module !== 'undefined' && module.exports) module.exports = data;
})();
`;
writeFileSync(out, js);
console.log(`Wrote ${stars.length} stars, ${Object.keys(lines).length} constellations to ${out} (${(js.length / 1024).toFixed(0)} KB)`);
