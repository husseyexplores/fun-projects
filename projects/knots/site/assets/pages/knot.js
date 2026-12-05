/* One knot (knot.html#id): animated steps, what it is for, checks, mistakes, related knots. */
(() => {
  'use strict';

  const { ALL, BY, TYPES, h, link, tags, Player, lazyPicture } = window.KnotsUI;
  const root = document.getElementById('knot');
  let player = null;

  function show() {
    const id = decodeURIComponent(location.hash.slice(1));
    const k = BY[id];
    if (player) { player.destroy(); player = null; }
    if (!k) {
      document.title = 'Knots';
      root.replaceChildren(h('h1', {}, 'Knot not found'), h('p', {}, 'Pick one from ', h('a', { href: 'index.html' }, 'the list of knots'), '.'));
      return;
    }
    document.title = `${k.name} – Knots`;
    const i = ALL.indexOf(k);
    const prev = ALL[(i - 1 + ALL.length) % ALL.length], next = ALL[(i + 1) % ALL.length];
    const playerBox = h('section', { class: 'card player', 'aria-label': 'How to tie it' });
    const field = (label, text) => (text ? [h('dt', {}, label), h('dd', {}, text)] : []);

    root.replaceChildren(
      h('h1', {}, k.name),
      k.aka ? h('p', { class: 'aka' }, 'Also called: ' + k.aka) : '',
      tags(k),
      h('p', { class: 'lead' }, k.summary),
      k.safety ? h('p', { class: 'safety', role: 'note' }, h('b', {}, 'Climbing and rescue: '), 'this app is no substitute for training. Learn to tie and check life-safety knots from a qualified instructor, and have every knot checked by a partner before you rely on it.') : '',
      h('div', { class: 'knot-layout' },
        playerBox,
        h('div', { class: 'facts' },
          h('dl', { class: 'card info' },
            ...field('What it is for', k.use),
            ...field('When not to use it', k.avoid),
            ...field('Strength and security', k.strength),
            ...field('Check it', k.check),
            k.mistakes && k.mistakes.length ? [h('dt', {}, 'Common mistakes'), h('dd', {}, h('ul', {}, ...k.mistakes.map((m) => h('li', {}, m))))] : [],
            ...field('Untying', k.untie),
            ...field('Ashley Book of Knots', k.abok ? `ABOK #${k.abok}` : 'Not listed here (no reliable number, or a newer knot).')),
          h('p', { class: 'note' }, h('a', { href: 'practice.html?knot=' + k.id + '#timed' }, 'Time yourself tying it')))),
      k.related && k.related.length ? h('section', { class: 'related' }, h('h2', {}, 'Related knots'),
        h('div', { class: 'mini-grid' }, ...k.related.filter((r) => BY[r]).map((r) => {
          const pic = h('span', { class: 'thumb' });
          const a = h('a', { class: 'mini', href: link(r) }, pic, h('span', {}, BY[r].name, h('small', {}, BY[r].types.map((t) => TYPES[t]).join(', '))));
          lazyPicture(pic, BY[r]);
          return a;
        }))) : '',
      h('nav', { class: 'prevnext', 'aria-label': 'Other knots' },
        h('a', { href: link(prev.id) }, '← ' + prev.name), h('a', { href: link(next.id) }, next.name + ' →')));
    player = new Player(playerBox, k);
    scrollTo(0, 0);
  }

  addEventListener('hashchange', show);
  show();
})();
