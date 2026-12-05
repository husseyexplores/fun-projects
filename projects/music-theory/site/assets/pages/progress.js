/* Progress: per-drill summary, per-item boxes and accuracy, and reset. */
(() => {
  'use strict';
  const T = Theory, { $, h } = MTUI;
  const pct = (a, b) => (b ? Math.round((100 * a) / b) : 0);

  function render() {
    const all = MTStore.all();
    const ids = Object.keys(T.DRILLS);
    $('#summary').replaceChildren(...ids.map((id) => {
      const d = all[id];
      const acc = d && d.answered ? pct(d.correct, d.answered) : null;
      return h('tr', {},
        h('td', {}, h('a', { href: '#d-' + id, text: T.DRILLS[id].title })),
        h('td', { class: 'num', text: d ? String(d.answered) : '0' }),
        h('td', { class: 'num' }, acc == null ? '–' : `${acc}%`, acc == null ? '' : h('div', { class: 'bar' + (acc < 60 ? ' low' : '') }, h('i', { style: `width:${acc}%` }))),
        h('td', { class: 'num', text: d ? String(d.streak) : '0' }),
        h('td', { class: 'num', text: d ? String(d.best) : '0' }));
    }));

    const details = ids.filter((id) => all[id] && all[id].answered).map((id) => {
      const d = all[id];
      const items = Object.entries(d.items).map(([item, it]) => ({ item, ...it }))
        .sort((a, b) => a.box - b.box || (a.right / a.seen) - (b.right / b.seen));
      const weak = items.filter((it) => it.box === 0 && it.seen > it.right);
      return h('section', { class: 'card', id: 'd-' + id },
        h('h2', { style: 'margin-top:0', text: T.DRILLS[id].title }),
        h('p', { class: 'note', text: `${d.answered} answered, ${pct(d.correct, d.answered)}% right, best streak ${d.best}. Level: ${MTStore.level(id)}.` }),
        weak.length ? h('div', {}, h('p', { class: 'note', style: 'margin-bottom:.3rem', text: 'Needs work (missed last time):' }),
          h('div', { class: 'weak' }, weak.map((it) => h('span', { text: T.itemLabel(id, it.item) })))) : h('p', { class: 'note', text: 'Nothing missed last time.' }),
        h('div', { class: 'table-wrap' }, h('table', {},
          h('thead', {}, h('tr', {}, h('th', { text: 'Item' }), h('th', { text: 'Right' }), h('th', { text: 'Box' }))),
          h('tbody', {}, items.map((it) => h('tr', {},
            h('td', { text: T.itemLabel(id, it.item) }),
            h('td', { class: 'num', text: `${it.right} / ${it.seen}` }),
            h('td', { class: 'box-dots', title: `Box ${it.box + 1} of 5`, text: '●'.repeat(it.box + 1) + '○'.repeat(4 - it.box) })))))),
        h('button', { type: 'button', onclick: () => { if (confirm(`Reset progress for "${T.DRILLS[id].title}"?`)) MTStore.reset(id); } }, 'Reset this drill'));
    });
    $('#details').replaceChildren(...details);

    const L = MTStore.learn();
    const lessons = MTLearn.LESSONS.filter((l) => L.lessons[l.id]).length;
    const tunes = MTLearn.TUNES.filter((t) => L.tunes[t.id]);
    $('#learn-sum').textContent = `${lessons} of ${MTLearn.LESSONS.length} lessons done. ` +
      (tunes.length ? `Songs played: ${tunes.map((t) => {
        const r = L.tunes[t.id], bits = [`${r.plays}×`];
        if (r.best != null) bits.push(`best ${r.best} wrong`);
        if (r.practiceBest != null) bits.push(`best practice ${r.practiceBest} wrong`);
        if (r.timedBest != null) bits.push(`best in time ${r.timedBest}%`);
        return `${t.title} (${bits.join(', ')})`;
      }).join(', ')}.` : 'No songs played yet.');
  }

  document.addEventListener('DOMContentLoaded', () => {
    render();
    MTStore.on((what) => { if (what === 'progress' || what === 'learn' || what === 'settings') render(); });
    $('#reset-learn').addEventListener('click', () => {
      if (!confirm('Mark every lesson as not done and clear song scores?')) return;
      MTStore.resetLearn();
      $('#reset-learn-msg').textContent = 'Cleared.';
    });
    $('#reset-all').addEventListener('click', () => {
      if (!confirm('Clear everything this app saved on this device (drills, lessons, songs and settings)? This can\'t be undone.')) return;
      MTStore.resetAll();
      $('#reset-msg').textContent = 'Everything cleared.';
    });
    $('#reset').addEventListener('click', () => {
      if (!confirm('Reset all practice progress? This can\'t be undone.')) return;
      MTStore.reset();
      $('#reset-msg').textContent = 'Drill progress cleared.';
    });
  });
})();
