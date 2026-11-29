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

function liveLink(p) {
  if (p.links.hold) return null;
  return p.links.live || repos[p.repo]?.homepage || null;
}

function codeLink(p) {
  const info = repos[p.repo];
  if (!p.links.code || !info || info.private) return null;
  return info.url;
}

function img(p, prefix, { sizes, eager = false, cls = '' } = {}) {
  const big = prefix + p.artwork.file;
  const small = prefix + p.artwork.file.replace(/\.webp$/, '-600.webp');
  return `<img class="${cls}" src="${esc(small)}" srcset="${esc(small)} 600w, ${esc(big)} 1200w" sizes="${sizes}" width="1200" height="1500" alt="${esc(p.artwork.alt)}" ${eager ? 'fetchpriority="high"' : 'loading="lazy"'} decoding="async">`;
}

function head({ title, description, prefix, canonicalPath = '' }) {
  return `<!doctype html>
<html lang="en-GB">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(description)}">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(description)}">
<meta property="og:type" content="website">
<link rel="icon" href="${prefix}assets/favicon.svg" type="image/svg+xml">
<link rel="preload" href="${prefix}assets/fonts/bodoni-moda-normal.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="${prefix}assets/styles.css">
</head>`;
}

function footer(prefix) {
  const links = site.links.map((l) => `<li><a href="${esc(l.url)}">${esc(l.label)}</a></li>`).join('');
  return `<footer class="site-foot">
  <p class="foot-name">${esc(site.name)}</p>
  <ul class="foot-links">${links}</ul>
  <p class="foot-note">Artwork painted in code for this gallery. Labels drawn from each project's own repository.</p>
</footer>`;
}

// ---------- front page ----------

function workCard(p) {
  const info = repos[p.repo];
  const status = liveLink(p) ? '<span class="tag">Live</span>' : '';
  return `<article class="work" id="work-${p.slug}">
  <div class="frame">${img(p, '', { sizes: '(max-width: 820px) 86vw, 34vh' })}</div>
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
  return `<section class="room" id="room-${room.id}" aria-labelledby="room-${room.id}-title">
  <div class="track">
    <header class="room-head">
      <p class="room-num">Room ${esc(room.numeral)}</p>
      <h2 class="room-title" id="room-${room.id}-title">${esc(room.title)}</h2>
      <p class="room-note">${esc(room.note)}</p>
      <p class="room-count">${works.length} ${works.length === 1 ? 'work' : 'works'}</p>
    </header>
    ${works.map(workCard).join('\n')}
  </div>
</section>`;
}

function frontPage() {
  const feature = ['maturity-assessment', 'docqual-os', 'acareview'].map((s) => projects.find((p) => p.slug === s));
  const nav = rooms.map((r) => `<li><a href="#room-${r.id}"><span>${esc(r.numeral)}</span> ${esc(r.title)}</a></li>`).join('');
  return `${head({ title: `${site.name}, a gallery of work`, description: site.truth, prefix: '' })}
<body class="front">
<a class="skip" href="#rooms">Skip to the gallery</a>
<header class="site-head">
  <a class="mark" href="./">${esc(site.name)}</a>
  <nav aria-label="Rooms"><ul class="room-nav">${nav}</ul></nav>
</header>
<main>
  <section class="hero">
    <div class="hero-text">
      <p class="eyebrow">A gallery of work, <span class="num">2024</span> to <span class="num">${new Date().getFullYear()}</span></p>
      <h1>${esc(site.name)}</h1>
      <p class="truth">${esc(site.truth)}</p>
      <p class="intro">${esc(site.intro)}</p>
      <a class="enter" href="#room-${rooms[0].id}">Enter the gallery</a>
    </div>
    <div class="salon" aria-hidden="true">
      ${feature.map((p, i) => `<div class="frame salon-${i}">${img(p, '', { sizes: '30vw', eager: i === 0 })}</div>`).join('')}
    </div>
  </section>
  <div id="rooms">${rooms.map(roomSection).join('\n')}</div>
</main>
${footer('')}
<script src="assets/vendor/gsap.min.js" defer></script>
<script src="assets/vendor/ScrollTrigger.min.js" defer></script>
<script src="assets/gallery.js" defer></script>
</body>
</html>`;
}

// ---------- exhibit pages ----------

function exhibitPage(p, i) {
  const prefix = '../../';
  const room = roomOf[p.room];
  const info = repos[p.repo];
  const live = liveLink(p);
  const code = codeLink(p);
  const prev = projects[(i - 1 + projects.length) % projects.length];
  const next = projects[(i + 1) % projects.length];
  const facts = p.facts.map((f) => `<li><p>${esc(f.text)}</p><p class="src">${esc(f.source)}</p></li>`).join('');
  const linkItems = [];
  if (live) linkItems.push(`<a class="btn" href="${esc(live)}">Visit the live project</a>`);
  if (code) linkItems.push(`<a class="btn ghost" href="${esc(code)}">View the code on GitHub</a>`);
  const privateNote = info.private ? '<p class="private">The code lives in a private repository.</p>' : '';

  return `${head({ title: `${p.title}, ${site.name}`, description: p.ladder.benefit_of_benefit.text, prefix })}
<body class="exhibit">
<a class="skip" href="#content">Skip to the exhibit</a>
<header class="site-head">
  <a class="mark" href="${prefix}">${esc(site.name)}</a>
  <a class="back" href="${prefix}#work-${p.slug}">Back to Room ${esc(room.numeral)}, ${esc(room.title)}</a>
</header>
<main id="content" class="exhibit-grid">
  <div class="exhibit-art">
    <div class="frame">${img(p, prefix, { sizes: '(max-width: 900px) 90vw, 45vw', eager: true })}</div>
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
      <h2 id="archive-title">From the archive</h2>
      <p class="archive-note">Every claim on this page comes from the project's own repository.</p>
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
  return `${head({ title: `Not found, ${site.name}`, description: site.truth, prefix: '/' })}
<body class="exhibit">
<main class="lost">
  <p class="eyebrow">Empty wall</p>
  <h1>Nothing hangs here.</h1>
  <p><a class="btn" href="/">Back to the gallery</a></p>
</main>
</body>
</html>`;
}

await rm(DIST, { recursive: true, force: true });
await mkdir(path.join(DIST, 'exhibits'), { recursive: true });
await cp(path.join(ROOT, 'src'), path.join(DIST, 'assets'), { recursive: true });
// Fonts and GSAP are served from this site, so nothing loads from a third party.
const nm = (...p) => path.join(ROOT, 'node_modules', ...p);
const vendor = [
  [nm('gsap', 'dist', 'gsap.min.js'), 'vendor/gsap.min.js'],
  [nm('gsap', 'dist', 'ScrollTrigger.min.js'), 'vendor/ScrollTrigger.min.js'],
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
for (const [i, p] of projects.entries()) {
  const dir = path.join(DIST, 'exhibits', p.slug);
  await mkdir(dir, { recursive: true });
  await writeFile(path.join(dir, 'index.html'), exhibitPage(p, i));
}
console.log(`build: ${projects.length} exhibits in ${rooms.length} rooms written to dist/`);
