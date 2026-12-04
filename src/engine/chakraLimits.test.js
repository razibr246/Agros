import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CHAKRA_LIMITS, trimHistory } from './chakraLimits.js';

test('Chakra takes long messages and long answers', () => {
  assert.ok(CHAKRA_LIMITS.messageChars >= 4000 && CHAKRA_LIMITS.replyChars >= 8000 && CHAKRA_LIMITS.historyTurns >= 30);
  assert.ok(Object.isFrozen(CHAKRA_LIMITS));
});

test('trimHistory keeps the newest turns, clips each, and drops the oldest past the total', () => {
  const L = { historyTurns: 4, historyTurnChars: 5, historyTotalChars: 12 };
  const h = ['aaaaaaaa', 'bb', '', 'cccccc', 'dddddd'].map((text, i) => ({ who: i % 2 ? 'bot' : 'user', text }));
  const t = trimHistory(h, L);
  assert.deepEqual(t.map((m) => m.text), ['bb', 'ccccc', 'ddddd']); // 2 + 5 + 5 = 12 fits; the oldest would not
  assert.equal(trimHistory(null).length, 0);
});
