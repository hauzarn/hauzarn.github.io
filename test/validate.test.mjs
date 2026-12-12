import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as yaml from 'js-yaml';
import { validate } from '../scripts/validate.mjs';

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const load = async () => yaml.load(await readFile(path.join(ROOT, 'projects.yml'), 'utf8'));
const repos = JSON.parse(await readFile(path.join(ROOT, 'data', 'repos.json'), 'utf8'));

test('the real manifest passes', async () => {
  assert.deepEqual(validate(await load(), { root: ROOT, repos }), []);
});

test('a claim with no facts is refused', async () => {
  const m = await load();
  m.projects[0].summary.facts = [];
  assert.match(validate(m).join('\n'), /summary makes a claim with no facts/);
});

test('missing screenshot files are refused', async () => {
  const m = await load();
  const p = m.projects.find((x) => x.screenshot);
  p.screenshot.file = 'shots/not-there.jpg';
  const out = validate(m, { root: ROOT }).join('\n');
  assert.match(out, /screenshot file shots\/not-there\.jpg not found/);
  assert.match(out, /screenshot file shots\/not-there-small\.jpg not found/);
});

test('a screenshot needs a known device and real alt text', async () => {
  const m = await load();
  const p = m.projects.find((x) => x.screenshot);
  p.screenshot.device = 'tablet';
  p.screenshot.alt = 'Screen';
  const out = validate(m).join('\n');
  assert.match(out, /screenshot\.device must be desktop, phone or chart/);
  assert.match(out, /screenshot\.alt is missing or too short/);
});

test('a claim citing a missing fact is refused', async () => {
  const m = await load();
  m.projects[0].label.facts.push('nope-9');
  assert.match(validate(m).join('\n'), /cites unknown fact nope-9/);
});

test('em and en dashes are refused anywhere', async () => {
  const m = await load();
  m.projects[1].label.text += ' \u2014 oops';
  m.site.intro += ' 2024\u20132026';
  const out = validate(m).join('\n');
  assert.match(out, /projects\[1\]\.label\.text: contains an em or en dash/);
  assert.match(out, /site\.intro: contains an em or en dash/);
});

test('a code link on a private repo is refused', async () => {
  const m = await load();
  const p = m.projects.find((x) => x.slug === 'docqual-os');
  p.links.code = true;
  assert.match(validate(m, { repos }).join('\n'), /code link is on but the repo is private/);
});

test('missing artwork files are refused', async () => {
  const m = await load();
  m.projects[0].artwork.file = 'art/not-there.webp';
  assert.match(validate(m, { root: ROOT }).join('\n'), /artwork file art\/not-there\.webp not found/);
});

test('short alt text is refused', async () => {
  const m = await load();
  m.projects[0].artwork.alt = 'A picture';
  assert.match(validate(m).join('\n'), /artwork\.alt is missing or too short/);
});
