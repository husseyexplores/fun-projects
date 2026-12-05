/* Saved player settings (localStorage, project-prefixed key).
 *   knots-settings  { speed, mirror, labels, ghost }
 * Every read and write is wrapped: with storage blocked the app still works, it just doesn't remember.
 */
(() => {
  'use strict';

  const SKEY = 'knots-settings';
  const DEFAULTS = { speed: 1, mirror: false, labels: true, ghost: true };

  function read(key) {
    try { return JSON.parse(localStorage.getItem(key) || 'null'); } catch { return null; }
  }
  function write(key, value) {
    try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* storage blocked or full */ }
  }

  let settings = { ...DEFAULTS, ...(read(SKEY) || {}) };
  const listeners = new Set();
  const emit = (what) => listeners.forEach((fn) => fn(what));

  addEventListener('storage', (e) => {
    if (e.key === SKEY || e.key === null) { settings = { ...DEFAULTS, ...(read(SKEY) || {}) }; emit('settings'); }
  });

  window.KnotsStore = {
    get: (k) => settings[k],
    set(k, v) { settings[k] = v; write(SKEY, settings); emit('settings'); },
    on(fn) { listeners.add(fn); return () => listeners.delete(fn); },
  };
})();
