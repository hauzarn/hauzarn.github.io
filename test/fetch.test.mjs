import { test } from 'node:test';
import assert from 'node:assert/strict';
import { failureHint } from '../scripts/fetch-utils.mjs';

test('an expired token says to renew it', () => {
  assert.match(failureHint(401), /expired or was revoked/);
});

test('a repo the token cannot see says to add it', () => {
  assert.match(failureHint(404), /cannot see this repo/);
});

test('rate limits and server errors say to re-run', () => {
  assert.match(failureHint(429), /Re-run/);
  assert.match(failureHint(502), /Re-run/);
});
