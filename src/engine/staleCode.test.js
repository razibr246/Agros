import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isStaleCodeError, isFetchError, shouldAutoReload, errorSummary, AUTO_RELOAD_GAP_MS } from './staleCode.js';

test('out-of-date app files are told apart from a real fault in a page', () => {
  for (const msg of [
    'Failed to fetch dynamically imported module: http://localhost:5173/src/pages/Home.jsx',
    'Importing a module script failed.',
    "Cannot read properties of null (reading 'useState')",
    "Cannot read properties of null (reading 'useContext')",
    'Invalid hook call. Hooks can only be called inside of the body of a function component.',
    'ChunkLoadError: Loading chunk 42 failed.',
    'Outdated Optimize Dep',
  ]) assert.equal(isStaleCodeError(new Error(msg)), true, msg);
  for (const msg of [
    "Cannot read properties of undefined (reading 'map')",
    'x is not defined',
    "Cannot read properties of null (reading 'crop')",
  ]) assert.equal(isStaleCodeError(new Error(msg)), false, msg);
  assert.equal(isStaleCodeError(null), false);
  assert.equal(isStaleCodeError('Importing a module script failed.'), true);
});

test('a page that could not be fetched is a network error; a hook failure is not', () => {
  assert.equal(isFetchError(new TypeError('Failed to fetch dynamically imported module: /a.js')), true);
  assert.equal(isFetchError(new Error("Cannot read properties of null (reading 'useState')")), false);
});

test('it reloads on its own at most once a minute, so a fault a reload does not cure never loops', () => {
  const now = 1_000_000_000;
  assert.equal(shouldAutoReload(null, now), true);
  assert.equal(shouldAutoReload('', now), true);
  assert.equal(shouldAutoReload('garbage', now), true);
  assert.equal(shouldAutoReload(String(now - 5_000), now), false);
  assert.equal(shouldAutoReload(String(now - AUTO_RELOAD_GAP_MS - 1), now), true);
});

test('the details line is the error name and message on one short line', () => {
  assert.equal(errorSummary(new TypeError("Cannot read properties of null (reading 'useState')")), "TypeError: Cannot read properties of null (reading 'useState')");
  assert.equal(errorSummary(new Error('a\n  b')), 'a b');
  assert.equal(errorSummary(null), '');
  assert.equal(errorSummary(new Error('x'.repeat(500))).length, 300);
});
