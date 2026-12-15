import test from 'node:test';
import assert from 'node:assert/strict';
import {
  compactPromptContext,
  dedupPassages,
  createRequestBatcher,
  measureSavings,
} from './tokenOptimizer.js';

test('compactPromptContext removes duplicate lines & whitespace while keeping numeric facts', () => {
  const raw = '  [f:1]  Boro   rice needs 45 mm  \n\n\n  [f:1] Boro rice needs 45 mm \n  [f:2] EC is 3.4 dS/m  ';
  const compact = compactPromptContext(raw);
  assert.equal(compact, '[f:1] Boro rice needs 45 mm\n[f:2] EC is 3.4 dS/m');
  const stats = measureSavings(raw, compact);
  assert.ok(stats.savedPct > 20);
});

test('dedupPassages drops near-duplicate RAG chunks and keeps distinct ones', () => {
  const list = [
    { id: 'p1', text: 'BRRI AWD saves 15 to 30 percent irrigation water in Boro rice.' },
    { id: 'p2', text: 'BRRI AWD saves 15 to 30 percent irrigation water in Boro rice!' },
    { id: 'p3', text: 'Godagari Barind soils show declining groundwater levels.' },
  ];
  const deduped = dedupPassages(list, { threshold: 0.72, limit: 5 });
  assert.equal(deduped.length, 2);
  assert.deepEqual(deduped.map((x) => x.id), ['p1', 'p3']);
});

test('createRequestBatcher coalesces concurrent calls into a single batch', async () => {
  let batchCalls = 0;
  const run = createRequestBatcher(async (items) => {
    batchCalls += 1;
    return items.map((x) => x * 2);
  }, { maxBatch: 4, windowMs: 15 });

  const res = await Promise.all([run(1), run(2), run(3)]);
  assert.equal(batchCalls, 1);
  assert.deepEqual(res, [2, 4, 6]);
});
