// Refreshes data/repos.json (visibility and last push date per work).
// Repo names live in the PORTFOLIO_REPOS secret, a JSON map of slug to
// owner/repo, so they never appear in this public repo or its logs.
// Locally, without secrets, the committed file is kept. In CI any failure
// stops the job and the live site keeps its last good version.

import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as yaml from 'js-yaml';
import { failureHint } from './fetch-utils.mjs';

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const OUT = path.join(ROOT, 'data', 'repos.json');
const token = process.env.GITHUB_TOKEN;
const map = process.env.PORTFOLIO_REPOS;

if (!token || !map) {
  if (process.env.CI) {
    console.error(`fetch: missing the ${!token ? 'PORTFOLIO_TOKEN' : 'PORTFOLIO_REPOS'} secret.`);
    process.exit(1);
  }
  console.log('fetch: no secrets, keeping the committed data/repos.json');
  process.exit(0);
}

let repoOf;
try { repoOf = JSON.parse(map); } catch {
  console.error('fetch: PORTFOLIO_REPOS is not valid JSON.');
  process.exit(1);
}

const { projects } = yaml.load(await readFile(path.join(ROOT, 'projects.yml'), 'utf8'));
const result = {};
const failed = [];

for (const { slug } of projects) {
  const repo = repoOf[slug];
  if (!repo) {
    console.error(`fetch: ${slug} has no entry in the PORTFOLIO_REPOS secret.`);
    failed.push(slug);
    continue;
  }
  const res = await fetch(`https://api.github.com/repos/${repo}`, {
    headers: { Authorization: `Bearer ${token}`, Accept: 'application/vnd.github+json', 'User-Agent': 'portfolio-build' },
    signal: AbortSignal.timeout(15000),
  });
  if (!res.ok) {
    console.error(`fetch: ${slug} returned ${res.status}: ${failureHint(res.status)}`);
    failed.push(slug);
    continue;
  }
  const r = await res.json();
  result[slug] = { private: r.private, url: r.private ? null : r.html_url, pushed_at: r.pushed_at };
  console.log(`fetch: ${slug} ok`);
}

if (failed.length) {
  console.error(`fetch: ${failed.length} failed. Nothing deployed; the live site keeps its last good version.`);
  process.exit(1);
}

await writeFile(OUT, JSON.stringify(result, null, 2) + '\n');
console.log(`fetch: wrote ${projects.length} works`);
