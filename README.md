<div align="center">

# Fun projects

**Seven small things to play with and learn from, in the browser.**

Flocking birds, falling sand, the night sky, knots, music theory, a Rubik's cube and our common ancestors.<br>Plain HTML, CSS and JavaScript: no framework, no accounts, no tracking. Each one installs as an app and works offline.

### [projects.husseyexplores.com](https://projects.husseyexplores.com)

</div>

<table>
<tr>
<td width="50%" valign="top">
<a href="projects/boids/"><img src="projects/boids/media/boids.gif" alt="Boids demo"></a>
<h3><a href="https://projects.husseyexplores.com/boids/">Boids</a></h3>
Birds that flock with no leader. Three rules per bird, a flock emerges. Switch each rule off and watch what breaks. <a href="projects/boids/">More</a>
</td>
<td width="50%" valign="top">
<a href="projects/falling-sand/"><img src="projects/falling-sand/media/falling-sand.gif" alt="Falling sand demo"></a>
<h3><a href="https://projects.husseyexplores.com/falling-sand/">Falling sand</a></h3>
A pixel sandbox. Pour sand, water, oil and lava, grow plants, start fires. Every grain only looks at its neighbours. <a href="projects/falling-sand/">More</a>
</td>
</tr>
<tr>
<td width="50%" valign="top">
<a href="projects/night-sky/"><img src="projects/night-sky/media/night-sky.gif" alt="Night sky demo"></a>
<h3><a href="https://projects.husseyexplores.com/night-sky/">Night sky</a></h3>
What's up tonight: planets, the Moon and about 900 stars for any place and time, worked out on your phone with no network. <a href="projects/night-sky/">More</a>
</td>
<td width="50%" valign="top">
<a href="projects/knots/"><img src="projects/knots/media/knots.gif" alt="Knots demo"></a>
<h3><a href="https://projects.husseyexplores.com/knots/">Knots</a></h3>
26 useful knots that tie themselves one step at a time, with what each is for, when not to use it and how to check it. <a href="projects/knots/">More</a>
</td>
</tr>
<tr>
<td width="50%" valign="top">
<a href="projects/music-theory/"><img src="projects/music-theory/media/music-theory.gif" alt="Music theory demo"></a>
<h3><a href="https://projects.husseyexplores.com/music-theory/">Music theory</a></h3>
Lessons, play-along songs, and scales, chords and the circle of fifths on a piano you can play. Drills that bring back what you miss. <a href="projects/music-theory/">More</a>
</td>
<td width="50%" valign="top">
<a href="projects/rubiks-cube/"><img src="projects/rubiks-cube/media/rubiks-cube.gif" alt="Rubik's cube demo"></a>
<h3><a href="https://projects.husseyexplores.com/rubiks-cube/">Rubik's cube</a></h3>
Solve it the J Perm way: beginner method, then CFOP with all 78 last-layer cases, each on a 3D cube you can step through. <a href="projects/rubiks-cube/">More</a>
</td>
</tr>
<tr>
<td colspan="2" valign="top" align="center">
<a href="projects/common-ancestors/"><img src="projects/common-ancestors/media/common-ancestors.gif" width="720" alt="Eve & Adam demo"></a>
<h3><a href="https://projects.husseyexplores.com/common-ancestors/">Eve &amp; Adam</a></h3>
Every maternal line alive today goes back to one woman. Run the generations and watch the other lines die out.<br>Switch to Adam for the same story told through fathers and sons. <a href="projects/common-ancestors/">More</a>
</td>
</tr>
</table>

## How the site is built

One static site hosts all of them: the homepage at `/`, each project at `/<name>/`, deployed to
Cloudflare Pages (also reachable at https://fun-projects-4rv.pages.dev). Every page also works
opened straight from disk. The tools run on [Bun](https://bun.sh) (Node works too); the only
dependency is Cloudflare's `wrangler`, used to deploy.

```
hub/                       homepage (served at /), lists every project
projects/<name>/site/      a project (served at /<name>/), opens directly from disk too
projects/<name>/partials/  shared pieces for that project's pages
projects/<name>/media/     the README's demo GIF (not deployed)
partials/                  shared pieces for every project and the homepage (light/dark switch)
tools/sync.mjs             writes partials into pages, in place
tools/build.mjs            sync + offline-cache stamp + assemble dist/
tools/preview.mjs          serves dist/ locally, with Cloudflare-style URLs
tools/cf.mjs               runs wrangler pinned to the account in .env
CLAUDE.md                  instructions for Claude, for the whole repo (projects add their own)
```

## Commands

```sh
bun install          # first time: installs wrangler (pinned in bun.lock)
cp .env.example .env # first time: fill in your Cloudflare account ID
bun run sync         # write partials into pages
bun run check        # fail if any page is out of date
bun run watch        # re-sync while you edit partials
bun run build        # build dist/
bun run preview      # build, then serve at http://127.0.0.1:8765
bun run login        # sign in to Cloudflare (first time only)
bun run whoami       # show the signed-in user and the account deploys go to
bun run deploy       # build, then upload dist/ to Cloudflare Pages
```

The Cloudflare project name (and so the `*.pages.dev` address) is set in `wrangler.jsonc`.
The account goes in `.env`: copy `.env.example` and fill in `CLOUDFLARE_ACCOUNT_ID`
(Pages config files don't accept `account_id`). `deploy` and `whoami` run wrangler through
`tools/cf.mjs`, which reads it and stops if it's missing. The first deploy asks to create
the project.

Cleaning up: `rm -rf node_modules dist` removes everything installed or built in this folder.
`bun pm cache rm` clears Bun's global package cache (shared by all your projects).

## Shared pieces (partials)

A page marks where a shared piece goes:

```html
<!-- shared:header -->
…filled in by the sync script…
<!-- /shared -->
```

`bun run sync` replaces what's between the markers with `partials/header.html`
(from the project's own `partials/` first, then the repo-wide one). The pages stay complete
HTML, so they work without JavaScript and open directly from disk.

- Options: `<!-- shared:footer sources="…" -->` fills `{{sources}}` in the partial.
- `{{page}}` is the page's file name.
- Nav links written as `<a data-nav href="x.html">` get `class="on" aria-current="page"` on x.html.

## Adding a project

1. Create `projects/<name>/site/index.html` (relative links only, so it works at `/<name>/` and from disk).
2. Optional: add a `manifest.webmanifest` and a service worker to make it installable and offline.
   Copy `projects/rubiks-cube/site/sw.js` (it works out its own folder; give its cache a unique
   prefix) and register it from the project's pages. Each project installs separately.
3. Run `bun run build`. The homepage gets a card from the manifest (name, description, icon;
   cards are listed alphabetically by name),
   or from the page's `<title>` and description if there's no manifest.

Keep storage keys and cache names unique per project: all projects share one domain, so they
share the browser's storage area. Clearing site data clears every project.
