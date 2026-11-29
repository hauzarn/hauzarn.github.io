import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cachedRepoAfterNotFound } from '../scripts/fetch-utils.mjs';

const cachedRepos = {
  'hauzarn/private-project': { private: true, url: 'https://github.com/hauzarn/private-project' },
};

test('a not-found repo uses committed metadata when available', () => {
  assert.deepEqual(
    cachedRepoAfterNotFound({ status: 404 }, 'hauzarn/private-project', cachedRepos),
    cachedRepos['hauzarn/private-project'],
  );
});

test('other failures and uncached repos do not use committed metadata', () => {
  assert.equal(cachedRepoAfterNotFound({ status: 500 }, 'hauzarn/private-project', cachedRepos), undefined);
  assert.equal(cachedRepoAfterNotFound({ status: 404 }, 'hauzarn/missing-project', cachedRepos), undefined);
});
