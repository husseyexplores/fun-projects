/* All knots: search, filters (use, type, level) and the card list. */
(() => {
  'use strict';

  const { ALL, TYPES, USES, LEVELS, h, link, lazyPicture } = window.KnotsUI;
  const FKEY = 'knots-filters';

  const groups = [
    { key: 'use', label: 'Use', opts: Object.entries(USES) },
    { key: 'type', label: 'Type', opts: Object.entries(TYPES) },
    { key: 'level', label: 'Level', opts: Object.entries(LEVELS) },
  ];
  let state = { q: '', use: [], type: [], level: [] };
  try { const saved = JSON.parse(sessionStorage.getItem(FKEY) || 'null') || {}; for (const key of Object.keys(state)) if (key in saved) state[key] = saved[key]; } catch { /* blocked */ }
  const remember = () => { try { sessionStorage.setItem(FKEY, JSON.stringify(state)); } catch { /* blocked */ } };

  const q = document.getElementById('q');
  const chips = document.getElementById('chips');
  const list = document.getElementById('list');
  const count = document.getElementById('count');
  const none = document.getElementById('none');

  // one card per knot, built once; filtering only hides them
  const cards = new Map();
  for (const k of ALL) {
    const pic = h('div', { class: 'thumb', 'aria-hidden': 'true' });
    const card = h('a', { class: 'knot-card', href: link(k.id) },
      pic,
      h('span', { class: 'kc-body' },
        h('span', { class: 'kc-name' }, k.name),
        h('span', { class: 'kc-sum' }, k.summary),
        h('span', { class: 'kc-tags' }, [...k.types.map((t) => TYPES[t]), LEVELS[k.level]].join(' · '))));
    cards.set(k.id, { card, k });
    lazyPicture(pic, k);
    list.append(card);
  }

  for (const g of groups) {
    const row = h('div', { class: 'chip-row', role: 'group', 'aria-label': g.label }, h('span', { class: 'chip-label' }, g.label));
    for (const [v, label] of g.opts) {
      const b = h('button', { type: 'button', class: 'chip', 'aria-pressed': String(state[g.key].includes(v)) }, label);
      b.addEventListener('click', () => {
        const on = state[g.key].includes(v);
        state[g.key] = on ? state[g.key].filter((x) => x !== v) : [...state[g.key], v];
        b.setAttribute('aria-pressed', String(!on));
        update();
      });
      row.append(b);
    }
    chips.append(row);
  }

  const norm = (s) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ']/g, '');
  function matches(k) {
    if (state.use.length && !state.use.some((u) => k.uses.includes(u))) return false;
    if (state.type.length && !state.type.some((t) => k.types.includes(t))) return false;
    if (state.level.length && !state.level.includes(String(k.level))) return false;
    if (state.q) {
      const hay = norm([k.name, k.aka || '', k.summary, k.use, k.types.join(' '), k.uses.join(' ')].join(' '));
      if (!norm(state.q).split(/\s+/).filter(Boolean).every((w) => hay.includes(w))) return false;
    }
    return true;
  }

  function update() {
    let n = 0;
    for (const { card, k } of cards.values()) {
      const show = matches(k);
      card.hidden = !show;
      if (show) n++;
    }
    count.textContent = n === ALL.length ? `${n} knots` : `${n} of ${ALL.length} knots`;
    none.hidden = n > 0;
    remember();
  }

  q.value = state.q;
  q.addEventListener('input', () => { state.q = q.value.trim(); update(); });
  document.getElementById('clear').addEventListener('click', () => {
    state = { q: '', use: [], type: [], level: [] };
    q.value = '';
    for (const b of chips.querySelectorAll('.chip')) b.setAttribute('aria-pressed', 'false');
    update();
  });
  update();
})();
