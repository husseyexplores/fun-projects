# fun-projects: instructions for every project

One static site hosting several small projects: homepage at `/`, each project at `/<name>/`,
deployed to Cloudflare Pages. See README.md for the folder layout and commands.

## Stack rules

- Plain HTML, CSS and JavaScript. No framework, no runtime dependencies, no build step for the
  pages themselves. The only package is `wrangler` (dev dependency, used to deploy).
- Tools run on Bun (`bun run …`); they must keep working on Node too (only `node:` imports).
- Every page must also work when opened directly from disk (`file://`):
  - classic `<script src="…">` only: no ES modules, no `fetch()` of local files
  - relative links and paths only (a project must work at `/<name>/` and from disk)
- JavaScript: modern syntax (ES2022: `const`/`let`, arrows, classes, template literals, async/await,
  `?.`). Wrap each script file in `(() => { 'use strict'; … })();`, because classic scripts share one
  global scope. Expose shared APIs as `window.Name` (and `module.exports` if Node tests load the file).
- Page-specific code goes in `assets/pages/<page>.js`, not inline `<script>` blocks
  (exception: the shared theme script, see below).

## Shared HTML (partials)

- Shared pieces are written into pages by `bun run sync` between markers:
  `<!-- shared:name opt="…" -->` … `<!-- /shared -->`. Never edit the text between markers in a page;
  edit the partial and re-sync. `bun run check` must pass before finishing.
- Lookup order: `projects/<p>/partials/<name>.html`, then repo-wide `partials/<name>.html`.
- In partials: `{{opt}}` = marker option, `{{page}}` = file name without `.html`,
  `{{> other}}` = include another partial, `<a data-nav href="x.html">` = nav link that gets
  `class="on" aria-current="page"` on x.html. Don't write `{{` in partials for anything else.

## Light/dark theme (every page, every project)

- Default follows the system. Repo-wide partials: `theme-head` (inline style + script, in `<head>`
  after the `theme-color` metas) and `theme-button` (the switch). Choice is saved in
  `localStorage["site-theme"]` and shared by all projects.
- Page CSS must define colors as tokens on `:root`, redefine them for dark under
  `@media (prefers-color-scheme: dark) { :root:not([data-theme="light"]) { … } }` and again under
  `:root[data-theme="dark"] { … }`, and give `body` an explicit background.
  The switch uses each page's `--text`, `--muted` and `--line`.
- Put the switch outside any horizontally scrolling nav so it stays visible on phones.

## Installable / offline projects (PWA)

- Each project is its own app: `manifest.webmanifest` with `"id"`, `"start_url"` and `"scope"` set
  to `"./"`, its own `sw.js` (copy `projects/rubiks-cube/site/sw.js`), registered only when served
  over http(s) (see `assets/pwa.js`). The homepage is not an app: never put a service worker at `/`,
  it would take over every project's pages.
- All projects share one origin, so storage is shared: give every cache name and storage key a
  project-specific prefix (e.g. `cfop-guide-…`). `site-theme` is the one intentionally shared key.
- `tools/build.mjs` writes each project's file list + content hash into the `BUILD` block of its
  `sw.js`; always deploy through `bun run deploy` (or build first) so installed copies update.
- The homepage card comes from the manifest (`name`, `description`, first non-maskable icon).
  Cards are sorted alphabetically by that name.

## Performance

- Build heavy widgets lazily (IntersectionObserver) and hide them when far off screen.
- Avoid `backdrop-filter` on sticky headers and anything that repaints large areas while scrolling.
- Check scroll smoothness on the heaviest page after UI changes (target ~16 ms frames).

## Deploying (Cloudflare Pages)

- Live site: **https://projects.husseyexplores.com** (main address: a custom domain on the Pages
  project, DNS in Cloudflare; install the apps from here). Also reachable at
  https://fun-projects-4rv.pages.dev (the Cloudflare project is `fun-projects`; the `-4rv` suffix
  was added because the name was taken). The two are different origins, so installs, saved
  progress and the theme choice don't carry over between them. Each deploy also gets a permanent snapshot
  URL like `https://<hash>.fun-projects-4rv.pages.dev`: fine for checking a deploy, but it's a
  different origin, so never install the apps from it.
- First deployed 2026-11-11. No `404.html` yet, so unknown paths show the homepage (Cloudflare's
  default when a site has no 404 page).
- Caching: a Cloudflare Cache Rule on `projects.husseyexplores.com` makes browsers respect the
  site's own headers. Pages sends `max-age=0, must-revalidate` + ETag, so browsers revalidate every
  file (cheap 304s) and pick up a deploy on the next load. No filename hashing needed. Without the
  rule, the zone's Browser Cache TTL (4 h) overrides scripts/styles/images and can mix new HTML with
  old assets after a deploy. If a project ever needs a `_headers` file, this rule is what lets it apply.
- `wrangler.jsonc`: project name `fun-projects`, output `./dist`.
- The user's login can reach two Cloudflare accounts. Deploys must go to the **personal** account,
  pinned with `CLOUDFLARE_ACCOUNT_ID` in `.env` (gitignored; `.env.example` has a placeholder).
  The `deploy` and `whoami` scripts run wrangler through `tools/cf.mjs`, which reads `.env` and
  refuses to run without the ID. Pages config files reject `account_id`, so don't move it into
  `wrangler.jsonc`, and don't write the ID into any committed file (the repo is on GitHub).
- Only deploy when the user asks. Don't run Cloudflare's "agent setup" prompt from the Wrangler
  login page (it installs global plugins/MCP servers and edits ~/.claude/CLAUDE.md); the user
  decided not to use it.

## Checking work before calling it done

- `bun run check`, `bun run build`, and the project's own checks (see its CLAUDE.md).
- Look at it in a real browser: `bun run preview` (Cloudflare-style URLs at http://127.0.0.1:8765).
  The app's built-in browser pane blocks service workers and pauses while hidden, so test offline
  and install behavior in headless Brave instead.
- Headless Brave: run `/opt/brave.com/brave/brave --headless=new --remote-debugging-port=…
  --user-data-dir=<scratch dir>` directly. Don't launch `brave-browser`: it's a wrapper, and
  killing it leaves the real browser running (later runs then reuse its old state).
- Cover: light and dark, phone width (375px, no horizontal page scroll), opened from disk,
  served at `/<name>/`, offline after first visit, update after a rebuild, no console errors.

## Writing for the user

- Plain, short user-facing text. No personal details (name, email) in pages or configs.
