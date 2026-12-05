/* index.html: the "Saved data" section (what the guide keeps in this browser, and deleting it). */
(() => {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const list = $('saved-list'), note = $('saved-note');
  const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;
  const patterns = () => { try { const l = JSON.parse(localStorage.getItem(CubeUI.PATTERNS_KEY) || '[]'); return Array.isArray(l) ? l.length : 0; } catch { return 0; } };

  async function show() {
    const p = CubeUI.getProgress(), marks = Object.values(p);
    const learned = marks.filter((v) => v === 'learned').length, learning = marks.length - learned;
    const keys = CubeUI.savedKeys(), offline = await CubeUI.offlineCaches();
    const items = [
      `<b>Learning progress</b>: ${marks.length ? `${plural(learned, 'case')} learned, ${learning} learning` : 'none'} (OLL and PLL pages, used by the trainer)`,
      `<b>Painted cube</b>: ${keys.includes('cfop-guide-paint') ? 'saved' : 'none'} (Paint page)`,
      `<b>Saved patterns</b>: ${patterns() ? plural(patterns(), 'pattern') + ', kept when you delete everything else' : 'none'} (Paint page)`,
      `<b>Offline copy</b>: ${offline.length ? 'saved, so the guide works without internet' : location.protocol === 'file:' ? 'not used when the pages are opened as files' : 'none yet'}`,
    ];
    list.innerHTML = items.map((t) => `<li>${t}</li>`).join('');
    $('saved-patterns-clear').hidden = !patterns();
  }

  $('saved-clear').addEventListener('click', async () => {
    if (!confirm('Delete everything the guide saved in this browser: learning progress, the painted cube and the offline copy? Saved patterns are kept. This can\'t be undone. The offline copy downloads again the next time you open the guide online.')) return;
    note.textContent = 'Deleting…';
    await CubeUI.clearAllSaved();
    note.textContent = 'Deleted.';
    await show();
  });
  $('saved-patterns-clear').addEventListener('click', async () => {
    const n = patterns();
    if (!confirm(`Delete all ${plural(n, 'saved pattern')} from Paint? This can't be undone.`)) return;
    try { localStorage.removeItem(CubeUI.PATTERNS_KEY); } catch { /* storage blocked */ }
    note.textContent = 'Saved patterns deleted.';
    await show();
  });
  document.addEventListener('progress-changed', show);
  show();
})();
