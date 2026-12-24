import { test } from 'node:test';
import assert from 'node:assert/strict';
import { usageOf, usageMeter } from './usage_meter.mjs';

test('a Gemini stream: the last usage counts, thinking tokens are output', () => {
  const sse = 'data: {"usageMetadata":{"promptTokenCount":10}}\n\ndata: {"candidates":[{"groundingMetadata":{"webSearchQueries":["a","b"]}}],"usageMetadata":{"promptTokenCount":100,"cachedContentTokenCount":40,"candidatesTokenCount":20,"thoughtsTokenCount":5}}\n';
  assert.deepEqual(usageOf(sse), { input: 100, cached: 40, output: 25, searches: 2 });
});
test('an OpenAI-style answer, and a body with no usage', () => {
  assert.deepEqual(usageOf('{"usage":{"prompt_tokens":7,"completion_tokens":3}}'), { input: 7, cached: 0, output: 3, searches: 0 });
  assert.equal(usageOf('{"error":"busy"}'), null);
});
test('two questions at once keep their own calls, and fetch is put back', async () => {
  const before = globalThis.fetch;
  globalThis.fetch = async (u) => new Response(JSON.stringify({ usageMetadata: { promptTokenCount: u.includes('m-a') ? 1 : 2, candidatesTokenCount: 1 } }));
  const mine = globalThis.fetch, meter = usageMeter();
  const [a, b] = await Promise.all(['m-a', 'm-b'].map((m) => meter.run(async () => (await fetch(`https://x/models/${m}:generateContent`)).json())));
  meter.stop();
  assert.equal(globalThis.fetch, mine); globalThis.fetch = before;
  assert.deepEqual([a.calls[0].model, a.calls[0].input, b.calls[0].model, b.calls[0].input], ['m-a', 1, 'm-b', 2]);
});
