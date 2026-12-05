/* Uniparental population model (window.AncestorSim; also loads in Node).
 * One engine for both lines:
 *   line "eve"  : mitochondrial DNA, passed from mothers to daughters
 *   line "adam" : the Y chromosome, passed from fathers to sons
 * The "carriers" are the people who pass the line on (women for Eve, men for Adam). Every carrier
 * keeps the lineage (founder id) of their carrier parent. Children of the other sex are recorded
 * but are dead ends.
 *
 * Person: { id, lineage, parent, gen, liveMark }   lineage = index of their founder in generation 0
 * Child:  { carrier: true, person } | { carrier: false, parent }
 * Row:    { gen, children (ordered by parent), people (only the carriers) }
 * Config: { line, initialCount, minChildren, maxChildren, carrierProb, capacity, yearsPerGen, spread }
 *   carrierProb = chance a child is a carrier (a daughter for Eve, a son for Adam)
 *   spread      = how unequal carriers' numbers of children are (0 = each draws min..max on their
 *                 own). Above 0 the generation's children are shared out by a lottery with
 *                 lognormal weights (sigma = spread): same average, more variation. Used for Adam.
 */
(() => {
  'use strict';

  const HISTORY_LIMIT = 400;
  const LINES = ['eve', 'adam'];

  const randInt = (min, max) => min + Math.floor(Math.random() * (max - min + 1));

  function gauss() {
    let u = 0;
    while (u === 0) u = Math.random();
    return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * Math.random());
  }

  function shuffle(a) {
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
  }

  /** Number of children for each parent. */
  function childCounts(n, { minChildren, maxChildren, spread = 0 }) {
    const counts = Array.from({ length: n }, () => randInt(minChildren, maxChildren));
    if (!(spread > 0) || n < 2) return counts;
    // Same total, shared out unequally: each parent gets a lognormal "success" weight.
    const total = counts.reduce((a, b) => a + b, 0);
    const cum = new Float64Array(n);
    let sum = 0;
    for (let i = 0; i < n; i++) cum[i] = sum += Math.exp(spread * gauss());
    counts.fill(0);
    for (let k = 0; k < total; k++) {
      const r = Math.random() * sum;
      let lo = 0, hi = n - 1;
      while (lo < hi) {
        const mid = (lo + hi) >> 1;
        if (cum[mid] > r) hi = mid; else lo = mid + 1;
      }
      counts[lo]++;
    }
    return counts;
  }

  class Simulation {
    constructor(cfg) {
      this.cfg = { spread: 0, ...cfg, line: LINES.includes(cfg.line) ? cfg.line : 'eve' };
      this.line = this.cfg.line;
      this.rows = [];
      this.gen = 0;
      this.founders = cfg.initialCount;
      this.lineageCounts = [cfg.initialCount]; // distinct living lineages per generation
      this.extinct = false;
      this.convergedAtGen = null;
      this.mrca = null;
      this.nextId = 0;
      // Running average of the chance that two carriers picked at random share a parent
      // (used for the theory estimate, see expectedGens).
      this.pairRateSum = 0;
      this.pairRateGens = 0;
      const people = [];
      for (let i = 0; i < cfg.initialCount; i++) {
        people.push({ id: this.nextId++, lineage: i, parent: null, gen: 0, liveMark: 0 });
      }
      this.rows.push({ gen: 0, people, children: people.map((person) => ({ carrier: true, person })) });
    }

    get current() { return this.rows[this.rows.length - 1]; }
    get converged() { return this.convergedAtGen !== null; }

    /** Living lineage id -> number of carriers in it. */
    lineageFrequencies() {
      const m = new Map();
      for (const p of this.current.people) m.set(p.lineage, (m.get(p.lineage) ?? 0) + 1);
      return m;
    }

    step() {
      if (this.extinct) return;
      const { carrierProb, capacity } = this.cfg;
      const gen = this.gen + 1;
      const parents = this.current.people;

      // Each carrier has some children; each child is a carrier or a dead end.
      const counts = childCounts(parents.length, this.cfg);
      const raw = [];
      let carrierCount = 0;
      parents.forEach((parent, i) => {
        for (let k = 0; k < counts[i]; k++) {
          const carrier = Math.random() < carrierProb;
          if (carrier) carrierCount++;
          raw.push({ carrier, parent });
        }
      });

      // Carrying capacity: only `capacity` carrier children survive to have children.
      // The others are thinned by the same ratio so rows stay a sensible size.
      const carrierIdx = [];
      raw.forEach((c, i) => { if (c.carrier) carrierIdx.push(i); });
      if (carrierCount > capacity) shuffle(carrierIdx);
      const keep = new Set(carrierIdx.slice(0, capacity));
      const survival = carrierCount > 0 ? Math.min(1, capacity / carrierCount) : 1;

      const children = [];
      const people = [];
      const perParent = new Map();
      raw.forEach((c, i) => {
        if (c.carrier) {
          if (!keep.has(i)) return;
          const person = { id: this.nextId++, lineage: c.parent.lineage, parent: c.parent, gen, liveMark: 0 };
          people.push(person);
          children.push({ carrier: true, person });
          perParent.set(c.parent, (perParent.get(c.parent) ?? 0) + 1);
        } else if (Math.random() < survival) {
          children.push({ carrier: false, parent: c.parent });
        }
      });

      const n = people.length;
      if (n >= 2) {
        let pairs = 0;
        for (const k of perParent.values()) pairs += k * (k - 1);
        this.pairRateSum += pairs / (n * (n - 1));
        this.pairRateGens++;
      }

      this.rows.push({ gen, children, people });
      if (this.rows.length > HISTORY_LIMIT) this.rows.shift();
      this.gen = gen;

      const freq = this.lineageFrequencies();
      this.lineageCounts.push(freq.size);

      if (n === 0) {
        this.extinct = true;
        return;
      }
      if (freq.size === 1 && this.convergedAtGen === null) this.convergedAtGen = gen;
      if (this.convergedAtGen !== null) this.mrca = this.findMrca();
    }

    /** Coalescent estimate of generations until one lineage is left: 2(1 - 1/n) / c, where c is the
     *  average chance per generation that two carriers share a parent. More variation in numbers
     *  of children means a higher c, so lines die out sooner. null until there's data. */
    expectedGens() {
      if (!this.pairRateGens || !this.pairRateSum) return null;
      return (2 * (1 - 1 / this.founders)) / (this.pairRateSum / this.pairRateGens);
    }

    /** Most recent common ancestor of all living carriers along this line ("Eve" or "Adam"). */
    findMrca() {
      let set = new Set(this.current.people);
      while (set.size > 1) {
        const next = new Set();
        for (const p of set) {
          if (!p.parent) return null; // reached distinct founders: no common ancestor
          next.add(p.parent);
        }
        set = next;
      }
      return set.values().next().value ?? null;
    }
  }

  /** 0 -> A, 25 -> Z, 26 -> AA, … */
  function lineageLabel(i) {
    let s = '';
    let n = i;
    do {
      s = String.fromCharCode(65 + (n % 26)) + s;
      n = Math.floor(n / 26) - 1;
    } while (n >= 0);
    return s;
  }

  function lineageColor(i, alpha = 1) {
    const hue = (i * 137.508) % 360;
    return `hsla(${hue.toFixed(1)}, 70%, 55%, ${alpha})`;
  }

  const api = { Simulation, LINES, childCounts, lineageLabel, lineageColor, HISTORY_LIMIT };
  if (typeof window !== 'undefined') window.AncestorSim = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})();
