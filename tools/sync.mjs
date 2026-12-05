// Fills shared HTML pieces ("partials") into pages, in place. No dependencies.
//
// In a page:     <!-- shared:header -->  …anything…  <!-- /shared -->
// With options:  <!-- shared:footer sources="Video A; Video B" -->  …  <!-- /shared -->
//
// The text between the markers is replaced with the partial, so pages stay complete HTML
// files that open directly from disk. Running it again changes nothing.
//
// Partials are looked up in  projects/<project>/partials/<name>.html,  then  partials/<name>.html
// (shared by every project and the homepage). Inside a partial:
//   {{option}}   the value of that option on the marker
//   {{page}}     the page's file name without .html (e.g. "f2l")
//   {{> name}}   includes another partial (e.g. the shared theme button inside a project's header)
//   <a data-nav href="f2l.html">   becomes  <a class="on" aria-current="page" href="f2l.html">  on f2l.html
//
// Usage:  bun run sync     update pages            (same as: bun tools/sync.mjs; Node works too)
//         bun run check    exit 1 if any page is out of date (changes nothing)
//         bun run watch    update pages whenever a partial changes
import { readdirSync, readFileSync, writeFileSync, existsSync, statSync, watch } from 'node:fs';
import { join, relative, basename } from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = fileURLToPath(new URL('..', import.meta.url));
const MARKER = /<!-- shared:([\w-]+)((?:\s+[\w-]+="[^"]*")*)\s*-->[\s\S]*?<!-- \/shared -->/g;

function htmlFiles(dir) {
  return readdirSync(dir).sort().flatMap((name) => {
    if (name.startsWith('.')) return [];
    const full = join(dir, name);
    if (statSync(full).isDirectory()) return htmlFiles(full);
    return name.endsWith('.html') ? [full] : [];
  });
}

// Every page, with the folders its partials come from (most specific first).
export function pages() {
  const shared = join(ROOT, 'partials');
  const list = htmlFiles(join(ROOT, 'hub')).map((file) => ({ file, dirs: [shared] }));
  for (const p of readdirSync(join(ROOT, 'projects')).sort()) {
    const site = join(ROOT, 'projects', p, 'site');
    if (!existsSync(site)) continue;
    for (const file of htmlFiles(site)) list.push({ file, dirs: [join(ROOT, 'projects', p, 'partials'), shared] });
  }
  return list;
}

function render(name, attrs, page, dirs, where, depth = 0) {
  const dir = dirs.find((d) => existsSync(join(d, name + '.html')));
  if (!dir) throw new Error(`${where}: no partial "${name}" (looked in ${dirs.map((d) => relative(ROOT, d)).join(', ')})`);
  if (depth > 5) throw new Error(`${where}: partials include each other in a loop ("${name}")`);
  const vars = { page, ...attrs };
  let out = readFileSync(join(dir, name + '.html'), 'utf8').replace(/\n+$/, '');
  // {{> other}} includes another partial (same lookup order, same options)
  out = out.replace(/\{\{>\s*([\w-]+)\s*\}\}/g, (m, inc) => render(inc, attrs, page, dirs, where, depth + 1));
  out = out.replace(/\{\{([\w-]+)\}\}/g, (m, key) => {
    if (!(key in vars)) throw new Error(`${where}: partial "${name}" needs ${key}="…" on its marker`);
    return vars[key];
  });
  return out.replace(/<a data-nav href="([^"]*)"/g, (m, href) =>
    href === page + '.html' ? `<a class="on" aria-current="page" href="${href}"` : `<a href="${href}"`);
}

export function syncAll({ check = false, log = console.log } = {}) {
  const stale = [];
  for (const { file, dirs } of pages()) {
    const html = readFileSync(file, 'utf8');
    const where = relative(ROOT, file);
    const page = basename(file, '.html');
    const next = html.replace(MARKER, (m, name, attrStr) => {
      const attrs = Object.fromEntries([...attrStr.matchAll(/([\w-]+)="([^"]*)"/g)].map((a) => [a[1], a[2]]));
      return `<!-- shared:${name}${attrStr} -->\n${render(name, attrs, page, dirs, where)}\n<!-- /shared -->`;
    });
    if (next === html) continue;
    stale.push(where);
    if (!check) writeFileSync(file, next);
  }
  if (check) {
    if (stale.length) { log('Out of date (run: bun run sync):\n  ' + stale.join('\n  ')); return false; }
    log('All pages up to date.');
    return true;
  }
  log(stale.length ? `Updated ${stale.length} page(s):\n  ${stale.join('\n  ')}` : 'All pages up to date.');
  return true;
}

function watchPartials() {
  const dirs = [join(ROOT, 'partials'), ...readdirSync(join(ROOT, 'projects')).map((p) => join(ROOT, 'projects', p, 'partials'))]
    .filter((d) => existsSync(d));
  let timer = null;
  const run = () => { try { syncAll(); } catch (e) { console.error(e.message); } };
  for (const d of dirs) watch(d, () => { clearTimeout(timer); timer = setTimeout(run, 100); });
  console.log('Watching ' + dirs.map((d) => relative(ROOT, d)).join(', ') + ' (Ctrl+C to stop)');
  run();
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  if (process.argv.includes('--watch')) watchPartials();
  else process.exit(syncAll({ check: process.argv.includes('--check') }) ? 0 : 1);
}
