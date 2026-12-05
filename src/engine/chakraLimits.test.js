import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CHAKRA_LIMITS, trimHistory, fitMessages } from './chakraLimits.js';

test('Chakra takes long messages and long answers', () => {
  assert.ok(CHAKRA_LIMITS.messageChars >= 12000 && CHAKRA_LIMITS.replyChars >= 8000 && CHAKRA_LIMITS.historyTurns >= 80);
  assert.ok(CHAKRA_LIMITS.historyTotalChars >= 200000);
  assert.ok(CHAKRA_LIMITS.smallModelChars < CHAKRA_LIMITS.historyTotalChars, 'the small model gets a trimmed copy');
  assert.ok(Object.isFrozen(CHAKRA_LIMITS));
});

test('trimHistory keeps the newest turns, clips each, and drops the oldest past the total', () => {
  const L = { historyTurns: 4, historyTurnChars: 5, historyTotalChars: 12 };
  const h = ['aaaaaaaa', 'bb', '', 'cccccc', 'dddddd'].map((text, i) => ({ who: i % 2 ? 'bot' : 'user', text }));
  const t = trimHistory(h, L);
  assert.deepEqual(t.map((m) => m.text), ['bb', 'ccccc', 'ddddd']); // 2 + 5 + 5 = 12 fits; the oldest would not
  assert.equal(trimHistory(null).length, 0);
});

test('fitMessages keeps the system prompt and the current question, and drops the oldest turns first', () => {
  const m = [
    { role: 'system', content: 'S'.repeat(10) },
    { role: 'user', content: 'a'.repeat(20) },
    { role: 'assistant', content: 'b'.repeat(20) },
    { role: 'user', content: 'c'.repeat(20) },
    { role: 'assistant', content: 'd'.repeat(20) },
    { role: 'user', content: 'Q'.repeat(15) },
  ];
  const all = fitMessages(m, 1000);
  assert.deepEqual(all, m);
  assert.notEqual(all, m, 'returns a copy');
  // 10 + 15 = 25 fixed; room 40 fits d and c (newest two) -> starts on the user turn c
  assert.deepEqual(fitMessages(m, 65).map((x) => x.content[0]), ['S', 'c', 'd', 'Q']);
  // room 20 fits only d (assistant), which cannot follow the system prompt, so it goes too
  assert.deepEqual(fitMessages(m, 45).map((x) => x.content[0]), ['S', 'Q']);
  // the question alone too long: clipped from the front, keeping its end
  const q = fitMessages([{ role: 'system', content: 'SS' }, { role: 'user', content: 'xxxxEND' }], 5);
  assert.deepEqual(q.map((x) => x.content), ['SS', 'END']);
  assert.equal(m[5].content.length, 15, 'input unchanged');
  assert.deepEqual(fitMessages(null, 10), []);
});
