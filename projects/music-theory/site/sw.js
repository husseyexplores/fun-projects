/* Service worker: saves the whole app on first visit so it works offline.
 *
 * Cache-first: pages always load from the saved copy. When a new version is
 * deployed, this file changes (VERSION below), the browser installs the new
 * worker, it downloads every file again, and the old copy is deleted.
 *
 * The block between the BUILD markers is written by tools/build.mjs (in the repo root).
 * It runs as part of `bun run build` and `bun run deploy`.
 */

// BUILD:START
const VERSION = 'd16794c2b4';
const FILES = [
  'assets/audio.js',
  'assets/learn.js',
  'assets/pages/chords.js',
  'assets/pages/circle.js',
  'assets/pages/index.js',
  'assets/pages/intervals.js',
  'assets/pages/lessons.js',
  'assets/pages/practice.js',
  'assets/pages/progress.js',
  'assets/pages/scales.js',
  'assets/pages/songs.js',
  'assets/pwa.js',
  'assets/staff.js',
  'assets/store.js',
  'assets/style.css',
  'assets/theory.js',
  'assets/ui.js',
  'chords.html',
  'circle.html',
  'icons/apple-touch-icon.png',
  'icons/favicon.svg',
  'icons/icon-192.png',
  'icons/icon-512.png',
  'icons/icon-maskable-512.png',
  'icons/icon.svg',
  'index.html',
  'intervals.html',
  'lessons.html',
  'manifest.webmanifest',
  'practice.html',
  'progress.html',
  'scales.html',
  'songs.html'
];
// BUILD:END

const CACHE = 'music-theory-' + VERSION;
const BASE = new URL('./', self.location).href;

// One cache key per file, whatever URL it was asked for by.
// Cloudflare Pages serves "/scales.html" at "/scales" and "/index.html" at "/",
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
      if (name.startsWith('music-theory-') && name !== CACHE) await caches.delete(name);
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
