// Builds the deployable site into dist/. No dependencies.
//
//   dist/                 homepage (hub/), with a card for every project
//   dist/<project>/       projects/<project>/site/
//
// Steps:
//   1. sync shared partials into every page (in place, see tools/sync.mjs)
//   2. stamp each project's site/sw.js with its file list + a content hash (in place),
//      so installed copies of that project update when its files change
//   3. copy hub/ and each project's site/ into a fresh dist/
//   4. fill the homepage's project list from each project's manifest.webmanifest (alphabetical by name)
//
// Usage: bun run build   (or: bun tools/build.mjs / node tools/build.mjs)
import { createHash } from 'node:crypto';
import { cpSync, existsSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { ROOT, syncAll } from './sync.mjs';

const DIST = join(ROOT, 'dist');
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

function files(dir) {
  return readdirSync(dir).sort().flatMap((name) => {
    if (name.startsWith('.')) return [];
    const full = join(dir, name);
    return statSync(full).isDirectory() ? files(full) : [full];
  });
}

// Write the offline file list and version into the BUILD block of site/sw.js.
function stampServiceWorker(site) {
  const swPath = join(site, 'sw.js');
  if (!existsSync(swPath)) return null;
  const list = files(site).map((f) => relative(site, f).split(sep).join('/')).filter((f) => f !== 'sw.js');
  const hash = createHash('sha256');
  for (const f of list) hash.update(f + '\0').update(readFileSync(join(site, f)));
  const version = hash.digest('hex').slice(0, 10);
  const block = `// BUILD:START\nconst VERSION = '${version}';\nconst FILES = [\n${list.map((f) => `  '${f}'`).join(',\n')}\n];\n// BUILD:END`;
  const sw = readFileSync(swPath, 'utf8');
  if (!/\/\/ BUILD:START[\s\S]*?\/\/ BUILD:END/.test(sw)) throw new Error(`${relative(ROOT, swPath)} has no BUILD:START/BUILD:END block`);
  const next = sw.replace(/\/\/ BUILD:START[\s\S]*?\/\/ BUILD:END/, block);
  if (next !== sw) writeFileSync(swPath, next);
  return { version, count: list.length };
}

// Name, description and icon for a project's homepage card.
function projectInfo(name, site) {
  const manifestPath = join(site, 'manifest.webmanifest');
  if (existsSync(manifestPath)) {
    const m = JSON.parse(readFileSync(manifestPath, 'utf8'));
    const icons = m.icons || [];
    const icon = icons.find((i) => i.type === 'image/svg+xml' && i.purpose !== 'maskable')
      || icons.filter((i) => i.purpose !== 'maskable').sort((a, b) => parseInt(b.sizes) - parseInt(a.sizes))[0];
    return { title: m.name || name, description: m.description || '', icon: icon && icon.src, app: true };
  }
  // no manifest: fall back to the home page's <title> and description
  const html = existsSync(join(site, 'index.html')) ? readFileSync(join(site, 'index.html'), 'utf8') : '';
  const title = (/<title>([^<]*)<\/title>/.exec(html) || [])[1] || name;
  const description = (/<meta name="description" content="([^"]*)"/.exec(html) || [])[1] || '';
  return { title, description, icon: null, app: false };
}

function projectCard(name, info) {
  const icon = info.icon
    ? `<img src="${esc(name)}/${esc(info.icon)}" alt="" width="56" height="56">`
    : `<span class="placeholder" aria-hidden="true">${esc(info.title.slice(0, 1))}</span>`;
  return `<a class="project" href="${esc(name)}/">${icon}<span><span class="title">${esc(info.title)}</span>` +
    `<span class="desc">${esc(info.description)}</span>${info.app ? '<span class="badge">Installable · works offline</span>' : ''}</span></a>`;
}

export function build() {
  syncAll();

  rmSync(DIST, { recursive: true, force: true });
  cpSync(join(ROOT, 'hub'), DIST, { recursive: true, filter: (src) => !src.split(sep).pop().startsWith('.') });

  const cards = [];
  for (const name of readdirSync(join(ROOT, 'projects')).sort()) {
    const site = join(ROOT, 'projects', name, 'site');
    if (!existsSync(join(site, 'index.html'))) continue;
    if (existsSync(join(DIST, name))) throw new Error(`Project "${name}" clashes with hub/${name}`);
    const sw = stampServiceWorker(site);
    cpSync(site, join(DIST, name), { recursive: true, filter: (src) => !src.split(sep).pop().startsWith('.') });
    cards.push({ name, info: projectInfo(name, site) });
    console.log(`  /${name}/` + (sw ? `  (offline version ${sw.version}, ${sw.count} files)` : ''));
  }

  // Homepage list: alphabetical by the title people see (not the folder name).
  cards.sort((a, b) => a.info.title.localeCompare(b.info.title, 'en', { sensitivity: 'base' }));
  const hubPath = join(DIST, 'index.html');
  const hub = readFileSync(hubPath, 'utf8');
  if (!hub.includes('<!-- build:projects -->')) throw new Error('hub/index.html needs a <!-- build:projects --> marker');
  writeFileSync(hubPath, hub.replace('<!-- build:projects -->', cards.map((c) => projectCard(c.name, c.info)).join('\n')));
  console.log(`Built dist/ with ${cards.length} project(s).`);
}

build();
