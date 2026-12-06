// Builds the static gallery into dist/. Reads projects.yml and data/repos.json,
// refuses to build if the manifest fails validation, and writes one front page
// plus one exhibit page per work. All paths are relative, so the site works at
// a domain root or under a sub-path.

import { readFile, writeFile, mkdir, cp, rm } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as yaml from 'js-yaml';
import { validate } from './validate.mjs';

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const DIST = path.join(ROOT, 'dist');

const manifest = yaml.load(await readFile(path.join(ROOT, 'projects.yml'), 'utf8'));
const repos = JSON.parse(await readFile(path.join(ROOT, 'data', 'repos.json'), 'utf8'));

const problems = validate(manifest, { root: ROOT, repos });
if (problems.length) {
  console.error('build: the manifest has problems, nothing was built:\n  ' + problems.join('\n  '));
  process.exit(1);
}

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const monthYear = (iso) => { const d = new Date(iso); return `${months[d.getUTCMonth()]} ${d.getUTCFullYear()}`; };
const year = (iso) => new Date(iso).getUTCFullYear();

const { site, rooms, projects } = manifest;
const roomOf = Object.fromEntries(rooms.map((r) => [r.id, r]));

if (!/^https:\/\/[^/]+/.test(site.url ?? '')) {
  console.error('build: site.url in projects.yml must be the full https address of the site, nothing was built');
  process.exit(1);
}
const SITE_URL = site.url.replace(/\/*$/, '/');

function liveLink(p) {
  return p.links.live || null;
}

function codeLink(p) {
  const info = repos[p.slug];
  if (!p.links.code || !info || info.private) return null;
  return info.url;
}

function img(p, prefix, { sizes, eager = false, cls = '' } = {}) {
  const big = prefix + p.artwork.file;
  const small = prefix + p.artwork.file.replace(/\.webp$/, '-600.webp');
  return `<img class="${cls}" src="${esc(small)}" srcset="${esc(small)} 600w, ${esc(big)} 1200w" sizes="${sizes}" width="1200" height="1500" alt="${esc(p.artwork.alt)}" ${eager ? 'fetchpriority="high"' : 'loading="lazy"'} decoding="async">`;
}

// Search engines and link previews need full addresses, not relative ones.
const abs = (p = '') => SITE_URL + p;

// canonicalPath is null for pages that should stay out of search results.
// image is { path, width, height, alt }, relative to the site root.
function head({ title, description, prefix, canonicalPath = '', image = null }) {
  const url = canonicalPath === null ? null : abs(canonicalPath);
  const seo = url
    ? `<link rel="canonical" href="${esc(url)}">
<meta property="og:url" content="${esc(url)}">`
    : '<meta name="robots" content="noindex">';
  const og = image
    ? `<meta property="og:image" content="${esc(abs(image.path))}">
<meta property="og:image:type" content="image/webp">
<meta property="og:image:width" content="${image.width}">
<meta property="og:image:height" content="${image.height}">
<meta property="og:image:alt" content="${esc(image.alt)}">
<meta name="twitter:card" content="summary_large_image">`
    : '';
  return `<!doctype html>
<html lang="en-GB">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(description)}">
${seo}
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(description)}">
<meta property="og:type" content="website">
<meta property="og:site_name" content="${esc(site.name)}">
${og}
<link rel="icon" href="${prefix}assets/favicon.svg" type="image/svg+xml">
<link rel="preload" href="${prefix}assets/fonts/bodoni-moda-normal.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="${prefix}assets/styles.css">
<script>try { if (localStorage.getItem('walls') === 'light') document.documentElement.dataset.theme = 'light'; } catch (e) {}</script>
<script src="${prefix}assets/theme.js" defer></script>
</head>`;
}

// The H mark, redrawn from the logo: two uprights joined by a broken crossbar.
const H_PATHS = '<rect x="0" y="0" width="22" height="114"/><rect x="31" y="48" width="18" height="14"/><rect x="58" y="48" width="31" height="14"/><rect x="88" y="0" width="22" height="114"/>';
const logoMark = `<svg class="mark-h" viewBox="0 0 110 114" fill="currentColor" aria-hidden="true" focusable="false">${H_PATHS}</svg>`;

// Hidden until theme.js runs, so without scripts there is no dead button.
const themeToggle = `<button class="theme-toggle" type="button" hidden><span class="swatch" aria-hidden="true"></span><span class="label">White walls</span></button>`;

function footer(prefix) {
  const links = site.links.map((l) => `<li><a href="${esc(l.url)}">${esc(l.label)}</a></li>`).join('');
  return `<footer class="site-foot">
  <p class="foot-name">${esc(site.name)}</p>
  <ul class="foot-links">${links}</ul>
  <p class="foot-note">Each painting here was made in code, a small portrait of the work beside it.</p>
</footer>`;
}

// ---------- front page ----------

function workCard(p) {
  const info = repos[p.slug];
  const status = liveLink(p) ? '<span class="tag">Live</span>' : '';
  return `<article class="work" id="work-${p.slug}">
  <div class="hang"><div class="frame">${img(p, '', { sizes: '(max-width: 820px) 86vw, 34vh' })}</div></div>
  <div class="placard">
    <h3 class="placard-title"><a class="stretch" href="exhibits/${p.slug}/">${esc(p.title)}</a></h3>
    <p class="placard-art"><em>${esc(p.artwork.title)}</em>, <span class="num">${year(info.pushed_at)}</span></p>
    <p class="placard-medium">${esc(p.medium)}</p>
    <p class="placard-text">${esc(p.label.text)}</p>
    <p class="placard-more" aria-hidden="true">View the exhibit ${status}</p>
  </div>
</article>`;
}

function roomSection(room) {
  const works = projects.filter((p) => p.room === room.id);
  // Each room opens with a doorway: the jambs and lintel are the wall of the
  // space you are leaving, and they part as you walk in.
  return `<section class="room" id="room-${room.id}" aria-labelledby="room-${room.id}-title">
  <header class="threshold">
    <div class="opening">
      <p class="room-num">Room ${esc(room.numeral)}</p>
      <h2 class="room-title" id="room-${room.id}-title">${esc(room.title)}</h2>
    </div>
    <div class="door" aria-hidden="true"><span class="jamb jamb-l"></span><span class="jamb jamb-r"></span><span class="lintel"></span></div>
  </header>
  <div class="walls">
    <div class="wall-text">
      <p class="room-note">${esc(room.note)}</p>
      <p class="room-count">${works.length} ${works.length === 1 ? 'work' : 'works'}</p>
    </div>
    ${works.map(workCard).join('\n')}
  </div>
</section>`;
}

function frontPage() {
  const nav = rooms.map((r) => `<li><a href="#room-${r.id}"><span>${esc(r.numeral)}</span> ${esc(r.title)}</a></li>`).join('');
  const image = { path: 'art/hero-portrait.webp', width: 1016, height: 1528, alt: `${site.name}, seated with an open laptop in front of a large red H` };
  return `${head({ title: `${site.name}, a gallery of work`, description: site.truth, prefix: '', canonicalPath: '', image })}
<body class="front">
<a class="skip" href="#rooms">Skip to the gallery</a>
<header class="site-head">
  <a class="mark" href="./">${logoMark}<span>${esc(site.name)}</span></a>
  <div class="head-end">
    <nav aria-label="Rooms"><ul class="room-nav">${nav}</ul></nav>
    ${themeToggle}
  </div>
</header>
<main>
  <section class="hero">
    <div class="hero-text">
      <p class="eyebrow">A gallery of work, 2024 to ${new Date().getFullYear()}</p>
      <h1>${esc(site.name)}</h1>
      <p class="truth">${esc(site.truth)}</p>
      <p class="intro">${esc(site.intro)}</p>
      <a class="enter" href="#room-${rooms[0].id}">Come in</a>
    </div>
    <div class="salon">
      <div class="hang salon-portrait"><div class="frame"><img src="art/hero-portrait-600.webp" srcset="art/hero-portrait-600.webp 600w, art/hero-portrait.webp 1016w" sizes="(max-width: 900px) 70vw, 32vw" width="1016" height="1528" alt="${esc(site.name)} in a black suit, seated in a black armchair with an open laptop on his lap, in front of a large red H painted on a pale wall" fetchpriority="high" decoding="async"></div></div>
    </div>
  </section>
  <div id="rooms">${rooms.map(roomSection).join('\n')}</div>
</main>
${footer('')}
<script src="assets/gallery.js" defer></script>
</body>
</html>`;
}

// ---------- exhibit pages ----------

function exhibitPage(p, i) {
  const prefix = '../../';
  const room = roomOf[p.room];
  const info = repos[p.slug];
  const live = liveLink(p);
  const code = codeLink(p);
  const prev = projects[(i - 1 + projects.length) % projects.length];
  const next = projects[(i + 1) % projects.length];
  const facts = p.facts.map((f) => `<li>${esc(f.text)}</li>`).join('');
  const linkItems = [];
  if (live) linkItems.push(`<a class="btn" href="${esc(live)}">Visit the live project</a>`);
  if (code) linkItems.push(`<a class="btn ghost" href="${esc(code)}">View the code on GitHub</a>`);
  const privateNote = info.private ? '<p class="private">The code lives in a private repository.</p>' : '';

  const image = { path: p.artwork.file, width: 1200, height: 1500, alt: p.artwork.alt };
  return `${head({ title: `${p.title}, ${site.name}`, description: p.ladder.benefit_of_benefit.text, prefix, canonicalPath: `exhibits/${p.slug}/`, image })}
<body class="exhibit">
<a class="skip" href="#content">Skip to the exhibit</a>
<header class="site-head">
  <a class="mark" href="${prefix}">${logoMark}<span>${esc(site.name)}</span></a>
  <div class="head-end">
    <a class="back" href="${prefix}#work-${p.slug}">Back to Room ${esc(room.numeral)}, ${esc(room.title)}</a>
    ${themeToggle}
  </div>
</header>
<main id="content" class="exhibit-grid">
  <div class="exhibit-art">
    <div class="hang"><div class="frame">${img(p, prefix, { sizes: '(max-width: 900px) 90vw, 45vw', eager: true })}</div></div>
    <p class="caption"><em>${esc(p.artwork.title)}</em>. ${esc(p.artwork.alt)}</p>
  </div>
  <article class="exhibit-text">
    <p class="eyebrow">Room ${esc(room.numeral)}, ${esc(room.title)}</p>
    <h1>${esc(p.title)}</h1>
    <p class="meta">${esc(p.medium)}<span aria-hidden="true"> · </span><span class="sr-only">. </span>Last worked on <span class="num">${monthYear(info.pushed_at)}</span></p>
    <p class="promise">${esc(p.ladder.benefit_of_benefit.text)}</p>
    <p class="label-text">${esc(p.label.text)}</p>
    <dl class="ladder">
      <div><dt>What it is</dt><dd>${esc(p.ladder.feature.text)}</dd></div>
      <div><dt>What it does</dt><dd>${esc(p.ladder.benefit.text)}</dd></div>
    </dl>
    ${linkItems.length ? `<p class="links">${linkItems.join('')}</p>` : ''}
    ${privateNote}
    <section class="archive" aria-labelledby="archive-title">
      <h2 id="archive-title">Look closer</h2>
      <ul>${facts}</ul>
    </section>
  </article>
</main>
<nav class="exhibit-nav" aria-label="More exhibits">
  <a href="${prefix}exhibits/${prev.slug}/"><span>Previous</span> ${esc(prev.title)}</a>
  <a href="${prefix}exhibits/${next.slug}/"><span>Next</span> ${esc(next.title)}</a>
</nav>
${footer(prefix)}
</body>
</html>`;
}

function notFound() {
  return `${head({ title: `Not found, ${site.name}`, description: site.truth, prefix: '/', canonicalPath: null })}
<body class="exhibit">
<main class="lost">
  <p class="eyebrow">Empty wall</p>
  <h1>Nothing hangs here yet.</h1>
  <p><a class="btn" href="/">Take me back to the rooms</a></p>
</main>
</body>
</html>`;
}

// ---------- for search engines ----------

function sitemap() {
  const day = (iso) => new Date(iso).toISOString().slice(0, 10);
  const newest = projects.map((p) => repos[p.slug].pushed_at).sort().at(-1);
  const entries = [
    [abs(), newest],
    ...projects.map((p) => [abs(`exhibits/${p.slug}/`), repos[p.slug].pushed_at]),
  ];
  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${entries.map(([loc, mod]) => `  <url><loc>${esc(loc)}</loc><lastmod>${day(mod)}</lastmod></url>`).join('\n')}
</urlset>
`;
}

const robots = () => `User-agent: *
Allow: /

Sitemap: ${abs('sitemap.xml')}
`;

await rm(DIST, { recursive: true, force: true });
await mkdir(path.join(DIST, 'exhibits'), { recursive: true });
await cp(path.join(ROOT, 'src'), path.join(DIST, 'assets'), { recursive: true });
// Fonts are served from this site, so nothing loads from a third party.
const nm = (...p) => path.join(ROOT, 'node_modules', ...p);
const vendor = [
  [nm('@fontsource-variable', 'bodoni-moda', 'files', 'bodoni-moda-latin-standard-normal.woff2'), 'fonts/bodoni-moda-normal.woff2'],
  [nm('@fontsource-variable', 'bodoni-moda', 'files', 'bodoni-moda-latin-standard-italic.woff2'), 'fonts/bodoni-moda-italic.woff2'],
  [nm('@fontsource', 'atkinson-hyperlegible', 'files', 'atkinson-hyperlegible-latin-400-normal.woff2'), 'fonts/atkinson-400.woff2'],
  [nm('@fontsource', 'atkinson-hyperlegible', 'files', 'atkinson-hyperlegible-latin-400-italic.woff2'), 'fonts/atkinson-400-italic.woff2'],
  [nm('@fontsource', 'atkinson-hyperlegible', 'files', 'atkinson-hyperlegible-latin-700-normal.woff2'), 'fonts/atkinson-700.woff2'],
];
for (const [from, to] of vendor) {
  await mkdir(path.dirname(path.join(DIST, 'assets', to)), { recursive: true });
  await cp(from, path.join(DIST, 'assets', to));
}
await cp(path.join(ROOT, 'art'), path.join(DIST, 'art'), { recursive: true, filter: (f) => !f.endsWith('.svg') });
await writeFile(path.join(DIST, 'index.html'), frontPage());
await writeFile(path.join(DIST, '404.html'), notFound());
await writeFile(path.join(DIST, '.nojekyll'), '');
await writeFile(path.join(DIST, 'sitemap.xml'), sitemap());
await writeFile(path.join(DIST, 'robots.txt'), robots());
for (const [i, p] of projects.entries()) {
  const dir = path.join(DIST, 'exhibits', p.slug);
  await mkdir(dir, { recursive: true });
  await writeFile(path.join(dir, 'index.html'), exhibitPage(p, i));
}
console.log(`build: ${projects.length} exhibits in ${rooms.length} rooms written to dist/`);
