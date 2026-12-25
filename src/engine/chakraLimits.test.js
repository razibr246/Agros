import { test } from 'node:test';
import assert from 'node:assert/strict';
import { APP_DATA_MARK, CHAKRA_LIMITS, trimHistory, fitMessages } from './chakraLimits.js';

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
  // with app data after it, the question itself is never what gets clipped
  const ask = `Do I water today?${APP_DATA_MARK}`;
  const d = fitMessages([{ role: 'system', content: 'SS' }, { role: 'user', content: `${ask}${'x'.repeat(500)}END` }], 100)[1].content;
  assert.ok(d.startsWith(ask) && d.endsWith('END')); assert.equal(d.length, 98);
  // a question longer than the whole limit cannot push the copy past it, and the end (the language rule) still stands
  const big = fitMessages([{ role: 'system', content: 'SS' }, { role: 'user', content: `${'q'.repeat(900)}${APP_DATA_MARK}${'x'.repeat(500)}END` }], 300)[1].content;
  assert.equal(big.length, 298); assert.ok(big.includes(APP_DATA_MARK) && big.endsWith('END'));
  assert.equal(fitMessages([{ role: 'system', content: 'S'.repeat(50) }, { role: 'user', content: ask }], 20)[1].content, '');
  assert.equal(m[5].content.length, 15, 'input unchanged');
  assert.deepEqual(fitMessages(null, 10), []);
});

test('Chakra keeps up to a 500K-token context: history by estimated tokens, Claude fallback trimmed to its window', async () => {
  const { estTokens, fitTokens } = await import('./chakraLimits.js');
  assert.equal(CHAKRA_LIMITS.contextTokens, 500000);
  assert.ok(CHAKRA_LIMITS.historyTokens <= CHAKRA_LIMITS.contextTokens && CHAKRA_LIMITS.historyTokens >= 400000);
  assert.ok(CHAKRA_LIMITS.claudeTokens < CHAKRA_LIMITS.historyTokens);
  assert.equal(estTokens('abcdefgh'), 2);            // English: ~4 characters a token
  assert.equal(estTokens('ধানধানধান'), 4);            // Bangla: ~2.5 characters a token (9 chars -> 3.6 -> 4)
  // a long chat: 3000 Bangla turns of 800 characters (~320 tokens each) keeps the newest that fit the token budget
  const long = Array.from({ length: 3000 }, (_, i) => ({ who: i % 2 ? 'bot' : 'user', text: `${i} ` + 'ধ'.repeat(800) }));
  const kept = trimHistory(long);
  const used = kept.reduce((s, m) => s + estTokens(m.text), 0);
  assert.ok(used <= CHAKRA_LIMITS.historyTokens && used > CHAKRA_LIMITS.historyTokens - 400, `${used}`);
  assert.equal(kept[kept.length - 1].text, long[long.length - 1].text, 'the newest turn is kept');
  assert.ok(kept.length > 1000, 'far more than the old 80 turns');
  const msgs = [{ role: 'system', content: 'S' }, ...kept.map((m) => ({ role: m.who === 'user' ? 'user' : 'assistant', content: m.text })), { role: 'user', content: 'Q' }];
  const forClaude = fitTokens(msgs, CHAKRA_LIMITS.claudeTokens);
  assert.ok(forClaude.reduce((s, m) => s + estTokens(m.content), 0) <= CHAKRA_LIMITS.claudeTokens);
  assert.equal(forClaude[forClaude.length - 1].content, 'Q');
});
