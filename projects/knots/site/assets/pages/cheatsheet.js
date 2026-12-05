/* Cheat sheet: every knot's finished picture, what it is for and how to check it. Printable. */
(() => {
  'use strict';

  const { ALL, TYPES, h, link, lazyPicture } = window.KnotsUI;
  const sheet = document.getElementById('sheet');
  const order = ['stopper', 'bend', 'loop', 'hitch', 'binding'];
  const sorted = [...ALL].sort((a, b) => order.indexOf(a.types[0]) - order.indexOf(b.types[0]));
  let last = null;
  for (const k of sorted) {
    if (k.types[0] !== last) {
      last = k.types[0];
      sheet.append(h('h2', { class: 'sheet-h' }, TYPES[last] + (last === 'binding' ? ' knots' : last === 'loop' ? 's' : last === 'hitch' ? 'es' : 's')));
    }
    const pic = h('div', { class: 'thumb' });
    sheet.append(h('article', { class: 'sheet-card' + (k.safety ? ' safety-card' : '') }, pic,
      h('div', {},
        h('h3', {}, h('a', { href: link(k.id) }, k.name), k.abok ? h('small', {}, ` ABOK ${k.abok}`) : ''),
        h('p', {}, h('b', {}, 'For: '), k.summary),
        h('p', {}, h('b', {}, 'Check: '), k.check),
        h('p', { class: 'avoid' }, h('b', {}, 'Not for: '), k.avoid.split(/(?<=\.)\s/)[0]),
        k.safety ? h('p', { class: 'warn-line' }, 'Life safety: get trained first.') : '')));
    lazyPicture(pic, k, { labels: false });
  }
  // printing needs every picture drawn
  const drawAll = () => {
    for (const el of sheet.querySelectorAll('.thumb')) if (!el.firstChild) el.innerHTML = window.KnotsUI.picture(window.KnotsUI.BY[el.dataset.knot]);
  };
  addEventListener('beforeprint', drawAll);
  document.getElementById('print').addEventListener('click', () => { drawAll(); print(); });
})();
