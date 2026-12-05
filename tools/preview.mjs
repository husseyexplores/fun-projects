// Local preview of dist/ that handles URLs the way Cloudflare Pages does:
//   /notation.html -> 308 /notation     /index.html -> 308 /     /rubiks-cube -> 308 /rubiks-cube/
//   /notation serves notation.html      /rubiks-cube/ serves rubiks-cube/index.html
// Usage: bun run preview   (builds first)   or   bun tools/preview.mjs [port]
import { existsSync, statSync } from 'node:fs';
import { join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

const DIST = fileURLToPath(new URL('../dist/', import.meta.url));
const port = Number(process.argv[2] || process.env.PORT || 8765);
const isDir = (p) => existsSync(p) && statSync(p).isDirectory();
const redirect = (to) => new Response(null, { status: 308, headers: { Location: to } });

Bun.serve({
  port,
  hostname: '127.0.0.1',
  fetch(req) {
    const url = new URL(req.url);
    const path = decodeURIComponent(url.pathname);
    if (normalize(path).includes('..')) return new Response('Bad path', { status: 400 });
    if (path.endsWith('/index.html')) return redirect(path.slice(0, -'index.html'.length) + url.search);
    if (path.endsWith('.html')) return redirect(path.slice(0, -'.html'.length) + url.search);
    if (!path.endsWith('/') && isDir(join(DIST, path))) return redirect(path + '/' + url.search);
    const rel = path.endsWith('/') ? path + 'index.html' : /\.[^/]+$/.test(path) ? path : path + '.html';
    const file = Bun.file(join(DIST, rel));
    return file.exists().then((ok) => ok
      ? new Response(file, { headers: { 'Cache-Control': 'public, max-age=0, must-revalidate' } })
      : new Response('Not found', { status: 404 }));
  },
});
console.log(`Preview: http://127.0.0.1:${port}/  (Ctrl+C to stop)`);
