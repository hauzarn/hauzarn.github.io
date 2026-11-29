// Pulls the latest details for every repo in the manifest from the GitHub API
// and writes data/repos.json. Needs GITHUB_TOKEN with read access to the
// private repos (contents: read, metadata: read). A 404 for a repo the token
// cannot see keeps its committed metadata; other failed requests stop the build.
//
// Locally, with no token, it keeps the committed data/repos.json and exits
// cleanly. In CI a missing token or an uncached failed request stops the job,
// so the deploy step never runs and the live site keeps its last good version.

import { readFile, writeFile, mkdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as yaml from 'js-yaml';
import { cachedRepoAfterNotFound } from './fetch-utils.mjs';

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const OUT = path.join(ROOT, 'data', 'repos.json');
const token = process.env.GITHUB_TOKEN || process.env.PORTFOLIO_TOKEN;
const inCI = Boolean(process.env.CI);

if (!token) {
  if (inCI) {
    console.error('fetch: no GITHUB_TOKEN in CI. Refusing to build with stale data.');
    process.exit(1);
  }
  console.log('fetch: no token, keeping the committed data/repos.json');
  process.exit(0);
}

const manifest = yaml.load(await readFile(path.join(ROOT, 'projects.yml'), 'utf8'));
const cachedRepos = JSON.parse(await readFile(OUT, 'utf8'));
const result = {};
const failed = [];

for (const p of manifest.projects) {
  const res = await fetch(`https://api.github.com/repos/${p.repo}`, {
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: 'application/vnd.github+json',
      'X-GitHub-Api-Version': '2022-11-28',
      'User-Agent': 'hauzarn-portfolio-build',
    },
    signal: AbortSignal.timeout(15000),
  });
  if (!res.ok) {
    const cached = cachedRepoAfterNotFound(res, p.repo, cachedRepos);
    if (cached) {
      console.warn(`fetch: ${p.repo} returned 404 Not Found; using committed metadata`);
      result[p.repo] = cached;
      continue;
    }
    console.error(`fetch: ${p.repo} returned ${res.status} ${res.statusText}`);
    failed.push(p.repo);
    continue;
  }
  const r = await res.json();
  result[p.repo] = {
    private: r.private,
    url: r.html_url,
    homepage: r.homepage || null,
    description: r.description || null,
    language: r.language || null,
    pushed_at: r.pushed_at,
  };
  console.log(`fetch: ${p.repo} ok`);
}

if (failed.length) {
  console.error(`fetch: ${failed.length} repo(s) failed without usable cached metadata. Check the API response and token access.`);
  process.exit(1);
}

await mkdir(path.dirname(OUT), { recursive: true });
await writeFile(OUT, JSON.stringify(result, null, 2) + '\n');
console.log(`fetch: wrote ${Object.keys(result).length} repos`);
