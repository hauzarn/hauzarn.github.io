// Checks the manifest before anything is built. Returns a list of problems;
// an empty list means the site is safe to build.

import { existsSync } from 'node:fs';
import path from 'node:path';

// A .jpg screenshot has a half-width copy beside it: shots/x.jpg -> shots/x-small.jpg.
export const smallShot = (file) => file.replace(/\.jpg$/, '-small.jpg');

const DASHES = new RegExp("[\\u2013\\u2014]");

function walkStrings(value, where, out) {
  if (typeof value === 'string') out.push([where, value]);
  else if (Array.isArray(value)) value.forEach((v, i) => walkStrings(v, `${where}[${i}]`, out));
  else if (value && typeof value === 'object') {
    for (const [k, v] of Object.entries(value)) walkStrings(v, where ? `${where}.${k}` : k, out);
  }
  return out;
}

export function validate(manifest, { root, repos = {} } = {}) {
  const problems = [];
  const fail = (msg) => problems.push(msg);

  for (const [where, text] of walkStrings(manifest, '', [])) {
    if (DASHES.test(text)) fail(`${where}: contains an em or en dash`);
  }

  const rooms = new Set((manifest.rooms || []).map((r) => r.id));
  const slugs = new Set();

  for (const p of manifest.projects || []) {
    const at = p.slug || '(no slug)';
    if (!p.slug || !/^[a-z0-9-]+$/.test(p.slug)) fail(`${at}: slug must be lowercase letters, digits and hyphens`);
    if (slugs.has(p.slug)) fail(`${at}: duplicate slug`);
    slugs.add(p.slug);
    if (!rooms.has(p.room)) fail(`${at}: room "${p.room}" does not exist`);
    for (const key of ['title', 'medium']) if (!p[key]) fail(`${at}: missing ${key}`);

    const art = p.artwork || {};
    if (!art.file) fail(`${at}: missing artwork.file`);
    if (!art.title) fail(`${at}: missing artwork.title`);
    if (!art.alt || art.alt.length < 20) fail(`${at}: artwork.alt is missing or too short to describe the picture`);
    if (art.file && root) {
      const small = art.file.replace(/\.webp$/, '-600.webp');
      for (const f of [art.file, small]) if (!existsSync(path.join(root, f))) fail(`${at}: artwork file ${f} not found`);
    }

    const shot = p.screenshot;
    if (shot) {
      if (!shot.file) fail(`${at}: screenshot has no file`);
      if (!['desktop', 'phone', 'chart'].includes(shot.device)) fail(`${at}: screenshot.device must be desktop, phone or chart`);
      if (!(shot.width > 0 && shot.height > 0)) fail(`${at}: screenshot needs its width and height in pixels`);
      if (!shot.alt || shot.alt.length < 20) fail(`${at}: screenshot.alt is missing or too short to describe the picture`);
      if (shot.file && root) {
        const files = [shot.file];
        if (shot.file.endsWith('.jpg')) files.push(smallShot(shot.file));
        for (const f of files) if (!existsSync(path.join(root, f))) fail(`${at}: screenshot file ${f} not found`);
      }
    }

    const factIds = new Set();
    for (const f of p.facts || []) {
      if (!f.id || !f.text) fail(`${at}: every fact needs id and text`);
      if (factIds.has(f.id)) fail(`${at}: duplicate fact id ${f.id}`);
      factIds.add(f.id);
    }
    if (factIds.size === 0) fail(`${at}: no facts, so nothing can be claimed`);

    const claims = [['summary', p.summary], ['label', p.label]];
    for (const [name, claim] of claims) {
      if (!claim?.text) { fail(`${at}: ${name} has no text`); continue; }
      if (!claim.facts?.length) fail(`${at}: ${name} makes a claim with no facts behind it`);
      for (const id of claim.facts || []) if (!factIds.has(id)) fail(`${at}: ${name} cites unknown fact ${id}`);
    }

    const links = p.links || {};
    if (links.live != null && !/^https:\/\//.test(links.live)) fail(`${at}: links.live must be an https URL or null`);
    if (typeof links.code !== 'boolean') fail(`${at}: links.code must be true or false`);
    const info = repos[p.slug];
    if (links.code && info && info.private) fail(`${at}: code link is on but the repo is private`);
  }

  return problems;
}
