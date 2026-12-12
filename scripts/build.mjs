// Builds the static site into dist/. Reads projects.yml and data/repos.json,
// refuses to build if the manifest fails validation, and writes one front page
// plus one page per project. All paths are relative, so the site works at a
// domain root or under a sub-path.

import { readFile, writeFile, mkdir, cp, rm } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as yaml from 'js-yaml';
import { validate, smallShot } from './validate.mjs';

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

const { site, rooms, projects } = manifest;
const roomOf = Object.fromEntries(rooms.map((r) => [r.id, r]));

if (!/^https:\/\/[^/]+/.test(site.url ?? '')) {
  console.error('build: site.url in projects.yml must be the full https address of the site, nothing was built');
  process.exit(1);
}
const SITE_URL = site.url.replace(/\/*$/, '/');
const mailto = `mailto:${site.email}`;

function liveLink(p) {
  return p.links.live || null;
}

function codeLink(p) {
  const info = repos[p.slug];
  if (!p.links.code || !info || info.private) return null;
  return info.url;
}

// The picture for a project: its screenshot where there is one, otherwise its
// illustration. kind is desktop, phone, chart or art, and drives the styling.
function media(p) {
  const s = p.screenshot;
  if (s) {
    const small = s.file.endsWith('.jpg') ? smallShot(s.file) : null;
    return { kind: s.device, file: s.file, small, smallW: Math.round(s.width / 2), width: s.width, height: s.height, alt: s.alt };
  }
  const a = p.artwork;
  return { kind: 'art', file: a.file, small: a.file.replace(/\.webp$/, '-600.webp'), smallW: 600, width: 1200, height: 1500, alt: a.alt };
}

function img(m, prefix, { sizes, eager = false, preferSmall = false } = {}) {
  const big = prefix + m.file;
  const small = m.small ? prefix + m.small : null;
  const src = small && preferSmall ? small : big;
  const srcset = small ? ` srcset="${esc(small)} ${m.smallW}w, ${esc(big)} ${m.width}w" sizes="${sizes}"` : '';
  return `<img src="${esc(src)}"${srcset} width="${m.width}" height="${m.height}" alt="${esc(m.alt)}" ${eager ? 'fetchpriority="high"' : 'loading="lazy"'} decoding="async">`;
}

// Illustrations hang in a frame; screenshots sit in a plain screen or phone outline.
function figure(m, prefix, opts) {
  const pic = img(m, prefix, opts);
  if (m.kind === 'art') return `<div class="frame">${pic}</div>`;
  return `<div class="screen screen-${m.kind}">${pic}</div>`;
}

// Search engines and link previews need full addresses, not relative ones.
const abs = (p = '') => SITE_URL + p;
const imageType = (file) => (file.endsWith('.jpg') ? 'image/jpeg' : file.endsWith('.png') ? 'image/png' : 'image/webp');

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
<meta property="og:image:type" content="${imageType(image.path)}">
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
// It shows a sun in dark mode and a moon in light mode: the mode it switches to.
const sun = '<svg class="icon icon-sun" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>';
const moon = '<svg class="icon icon-moon" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/></svg>';
const themeToggle = `<button class="theme-toggle" type="button" hidden>${sun}${moon}<span class="label">Light mode</span></button>`;

function siteHead(prefix, navHtml) {
  return `<header class="site-head">
  <a class="mark" href="${prefix || './'}">${logoMark}<span>${esc(site.name)}</span></a>
  <div class="head-end">
    ${navHtml}
    ${themeToggle}
  </div>
</header>`;
}

function footer() {
  const links = site.links.map((l) => `<li><a href="${esc(l.url)}">${esc(l.label)}</a></li>`).join('');
  return `<footer class="site-foot">
  <p class="foot-name">${esc(site.name)}</p>
  <ul class="foot-links"><li><a href="${esc(mailto)}">${esc(site.email)}</a></li>${links}</ul>
</footer>`;
}

const arrow = '<span aria-hidden="true">&nbsp;&rarr;</span>';
const outArrow = '<span aria-hidden="true">&nbsp;&nearr;</span>';

// ---------- front page ----------

function featuredCard(p) {
  const m = media(p);
  const live = liveLink(p);
  const sizes = m.kind === 'phone' ? '(max-width: 900px) 60vw, 300px' : '(max-width: 900px) 92vw, 50vw';
  return `<article class="feature feature-${m.kind}" id="work-${p.slug}" style="--tint: var(--room-${p.room})">
  <a class="feature-media" href="exhibits/${p.slug}/" tabindex="-1" aria-hidden="true">${figure(m, '', { sizes })}</a>
  <div class="feature-text">
    <p class="kicker">${esc(roomOf[p.room].title)}</p>
    <h3 class="feature-title"><a href="exhibits/${p.slug}/">${esc(p.title)}</a></h3>
    <p class="feature-summary">${esc(p.summary.text)}</p>
    <p class="medium">${esc(p.medium)}</p>
    <p class="feature-links"><a class="text-link" href="exhibits/${p.slug}/">Read more${arrow}</a>${live ? `<a class="text-link" href="${esc(live)}">Open the app${outArrow}</a>` : ''}</p>
  </div>
</article>`;
}

function listItem(p) {
  const m = media(p);
  const tag = liveLink(p) ? '<span class="tag">Live</span>' : '';
  return `<li class="item" id="work-${p.slug}">
  <a class="item-link" href="exhibits/${p.slug}/">
    <span class="thumb thumb-${m.kind}">${img(m, '', { sizes: '120px', preferSmall: true })}</span>
    <span class="item-text">
      <span class="item-title">${esc(p.title)}${tag}</span>
      <span class="item-summary">${esc(p.summary.text)}</span>
      <span class="medium">${esc(p.medium)}</span>
    </span>
  </a>
</li>`;
}

function frontPage() {
  const featured = projects.filter((p) => p.featured);
  const rest = projects.filter((p) => !p.featured);
  const groups = rooms
    .map((r) => ({ room: r, works: rest.filter((p) => p.room === r.id) }))
    .filter((g) => g.works.length);
  const nav = `<nav aria-label="Site"><ul class="site-nav"><li><a href="#work">Work</a></li><li><a href="#contact">Contact</a></li></ul></nav>`;
  const image = { path: 'art/hero-portrait.webp', width: 1016, height: 1528, alt: `${site.name}, seated with an open laptop in front of a large red H` };
  return `${head({ title: `${site.name}, ${site.role}`, description: `${site.role} ${site.truth}`, prefix: '', canonicalPath: '', image })}
<body class="front">
<a class="skip" href="#work">Skip to the work</a>
${siteHead('', nav)}
<main>
  <section class="hero">
    <div class="hero-text">
      <h1>${esc(site.name)}</h1>
      <p class="role">${esc(site.role)}</p>
      <p class="intro">${esc(site.truth)} ${esc(site.intro)}</p>
      <p class="hero-actions"><a class="btn" href="#work">See the work</a><a class="btn ghost" href="${esc(mailto)}">Email me</a></p>
    </div>
    <div class="portrait">
      <div class="frame"><img src="art/hero-portrait-600.webp" srcset="art/hero-portrait-600.webp 600w, art/hero-portrait.webp 1016w" sizes="(max-width: 900px) 70vw, 32vw" width="1016" height="1528" alt="${esc(site.name)} in a black suit, seated in a black armchair with an open laptop, in front of a large red H painted on a pale wall" fetchpriority="high" decoding="async"></div>
    </div>
  </section>

  <section class="work" id="work" aria-labelledby="work-title">
    <h2 class="section-title" id="work-title">Selected work</h2>
    <div class="features">
${featured.map(featuredCard).join('\n')}
    </div>
  </section>

  <section class="more" aria-labelledby="more-title">
    <h2 class="section-title" id="more-title">More projects</h2>
    <div class="groups">
${groups.map((g) => `      <div class="group">
        <h3 class="group-title">${esc(g.room.title)}</h3>
        <ul class="items">${g.works.map(listItem).join('\n')}</ul>
      </div>`).join('\n')}
    </div>
  </section>

  <section class="contact" id="contact" aria-labelledby="contact-title">
    <div class="contact-inner">
      <h2 class="section-title" id="contact-title">Work with me</h2>
      <p class="contact-text">I help healthcare organisations plan digital transformation through Hauzarn Advisory, and I build tools like the ones above. If a process in your organisation has got messy, write to me.</p>
      <p class="hero-actions"><a class="btn" href="${esc(mailto)}">${esc(site.email)}</a><a class="btn ghost" href="https://hauzarn.cc">Visit hauzarn.cc</a></p>
    </div>
  </section>
</main>
${footer()}
</body>
</html>`;
}

// ---------- project pages ----------

function exhibitPage(p, i) {
  const prefix = '../../';
  const room = roomOf[p.room];
  const info = repos[p.slug];
  const live = liveLink(p);
  const code = codeLink(p);
  const m = media(p);
  const prev = projects[(i - 1 + projects.length) % projects.length];
  const next = projects[(i + 1) % projects.length];
  const facts = p.facts.map((f) => `<li>${esc(f.text)}</li>`).join('');
  const linkItems = [];
  if (live) linkItems.push(`<a class="btn" href="${esc(live)}">Open the app${outArrow}</a>`);
  if (code) linkItems.push(`<a class="btn ghost" href="${esc(code)}">Code on GitHub${outArrow}</a>`);
  const privateNote = info.private ? '<p class="private">The code is in a private repository.</p>' : '';
  const caption = m.kind === 'art' ? '<p class="caption">Illustration, not a screenshot.</p>' : '';
  const sizes = m.kind === 'phone' ? '(max-width: 900px) 70vw, 360px' : m.kind === 'art' ? '(max-width: 900px) 80vw, 480px' : '(max-width: 1200px) 92vw, 1100px';
  const nav = `<a class="back" href="${prefix}#work-${p.slug}"><span aria-hidden="true">&larr;&nbsp;</span>All work</a>`;

  const image = { path: m.file, width: m.width, height: m.height, alt: m.alt };
  return `${head({ title: `${p.title}, ${site.name}`, description: p.summary.text, prefix, canonicalPath: `exhibits/${p.slug}/`, image })}
<body class="exhibit">
<a class="skip" href="#content">Skip to the project</a>
${siteHead(prefix, nav)}
<main id="content" class="project">
  <header class="project-head">
    <p class="kicker">${esc(room.title)}</p>
    <h1>${esc(p.title)}</h1>
    <p class="lead">${esc(p.summary.text)}</p>
    <p class="meta">${esc(p.medium)}<span aria-hidden="true"> · </span><span class="sr-only">. </span>Last worked on ${monthYear(info.pushed_at)}</p>
    ${linkItems.length ? `<p class="links">${linkItems.join('')}</p>` : ''}
    ${privateNote}
  </header>
  <figure class="project-media project-${m.kind}" style="--tint: var(--room-${p.room})">
    ${figure(m, prefix, { sizes, eager: true })}
    ${caption ? `<figcaption>${caption}</figcaption>` : ''}
  </figure>
  <div class="project-body">
    <p class="label-text">${esc(p.label.text)}</p>
    <section class="details" aria-labelledby="details-title">
      <h2 id="details-title">Details</h2>
      <ul>${facts}</ul>
    </section>
  </div>
</main>
<nav class="project-nav" aria-label="More projects">
  <a href="${prefix}exhibits/${prev.slug}/"><span>Previous</span> ${esc(prev.title)}</a>
  <a href="${prefix}exhibits/${next.slug}/"><span>Next</span> ${esc(next.title)}</a>
</nav>
${footer()}
</body>
</html>`;
}

function notFound() {
  return `${head({ title: `Not found, ${site.name}`, description: site.role, prefix: '/', canonicalPath: null })}
<body class="exhibit">
<main class="lost">
  <h1>Page not found</h1>
  <p>That address does not match any page on this site.</p>
  <p><a class="btn" href="/">Back to the work</a></p>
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
await cp(path.join(ROOT, 'shots'), path.join(DIST, 'shots'), { recursive: true });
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
console.log(`build: ${projects.length} projects written to dist/`);
