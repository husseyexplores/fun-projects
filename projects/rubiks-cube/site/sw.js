/* Service worker: saves the whole guide on first visit so it works offline.
 *
 * Cache-first: pages always load from the saved copy. When a new version is
 * deployed, this file changes (VERSION below), the browser installs the new
 * worker, it downloads every file again, and the old copy is deleted.
 *
 * The block between the BUILD markers is written by tools/build.mjs (in the repo root).
 * It runs as part of `bun run build` and `bun run deploy`.
 */

// BUILD:START
const VERSION = 'ad884012f8';
const FILES = [
  'assets/algs.js',
  'assets/cases.js',
  'assets/cross-solver.js',
  'assets/cube-core.js',
  'assets/cube-ui.js',
  'assets/pages/cross.js',
  'assets/pages/home.js',
  'assets/pages/how.js',
  'assets/pages/notation.js',
  'assets/pages/oll.js',
  'assets/pages/paint.js',
  'assets/pages/patterns.js',
  'assets/pages/pll.js',
  'assets/pages/trainer.js',
  'assets/pwa.js',
  'assets/style.css',
  'beginner.html',
  'cross.html',
  'f2l.html',
  'how-it-works.html',
  'icons/apple-touch-icon.png',
  'icons/favicon.svg',
  'icons/icon-192.png',
  'icons/icon-512.png',
  'icons/icon-maskable-512.png',
  'icons/icon.svg',
  'index.html',
  'manifest.webmanifest',
  'notation.html',
  'oll.html',
  'paint.html',
  'patterns.html',
  'pll.html',
  'roux.html',
  'tips.html',
  'trainer.html'
];
// BUILD:END

const CACHE = 'cfop-guide-' + VERSION;
const BASE = new URL('./', self.location).href;

// One cache key per file, whatever URL it was asked for by.
// Cloudflare Pages serves "/notation.html" at "/notation" and "/index.html" at "/",
// so both forms map to the same saved file.
function keyFor(url) {
  const u = new URL(url);
  let path = u.pathname;
  if (path.endsWith('/')) path += 'index.html';
  else if (!path.slice(path.lastIndexOf('/') + 1).includes('.')) path += '.html';
  return u.origin + path;
}

// A response that came through a redirect can't be used to answer a page
// navigation, so store a plain copy.
async function plain(res) {
  return new Response(await res.blob(), { status: res.status, statusText: res.statusText, headers: res.headers });
}

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    await Promise.all(FILES.map(async (f) => {
      const url = new URL(f, BASE).href;
      const res = await fetch(url, { cache: 'reload' });
      if (!res.ok) throw new Error('Could not save ' + f + ' (' + res.status + ')');
      await cache.put(keyFor(url), await plain(res));
    }));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    for (const name of await caches.keys()) {
      if (name.startsWith('cfop-guide-') && name !== CACHE) await caches.delete(name);
    }
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET' || !req.url.startsWith(BASE)) return; // let the browser handle it
  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const key = keyFor(req.url);
    const hit = await cache.match(key);
    if (hit) return hit;
    try {
      const res = await fetch(key);
      if (res.ok) {
        const copy = await plain(res);
        await cache.put(key, copy.clone());
        return copy;
      }
      return res;
    } catch (err) {
      // offline and not saved: show the home page for page loads
      if (req.mode === 'navigate') {
        const home = await cache.match(BASE + 'index.html');
        if (home) return home;
      }
      throw err;
    }
  })());
});
