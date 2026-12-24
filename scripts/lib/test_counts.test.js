import { test } from 'node:test';
import assert from 'node:assert/strict';
import { testCounts } from './test_counts.mjs';

test('reads the spec style that Node 23+ prints', () => {
  assert.deepEqual(testCounts('✔ a (1ms)\n✖ b breaks (2.1ms)\nℹ tests 2\nℹ suites 0\nℹ pass 1\nℹ fail 1\n\n✖ failing tests:\n\n✖ b breaks (2.1ms)\n'),
    { tests: 2, pass: 1, fail: 1, failed: ['b breaks'] });
});
test('reads the TAP style that Node 22 prints on GitHub Actions', () => {
  assert.deepEqual(testCounts('TAP version 13\nok 1 - a\nnot ok 2 - b breaks\n1..2\n# tests 2\n# pass 1\n# fail 1\n'),
    { tests: 2, pass: 1, fail: 1, failed: ['b breaks'] });
});
test('no totals gives null, never NaN', () => {
  assert.deepEqual(testCounts('npm: command not found'), { tests: null, pass: null, fail: null, failed: [] });
});
