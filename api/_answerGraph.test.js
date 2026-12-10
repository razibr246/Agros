// The Chakra answer graph (api/_answerGraph.js): every path it can take, with stand-in answers and checks.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { runAnswerGraph } from './_answerGraph.js';

const good = { ok: true, problems: [] };
const bad = { ok: false, problems: [{ id: 'R1_RAIN_OFFSET', level: 'fix' }] };
const checkBy = (map) => (out) => map[out.reply];

test('a good first answer is checked once and kept', async () => {
  const r = await runAnswerGraph({ first: async () => ({ reply: 'a' }), retry: () => assert.fail('no retry'), check: checkBy({ a: good }) });
  assert.deepEqual(r.path, ['answer', 'check']);
  assert.equal(r.attempts, 1);
  assert.equal(r.out.reply, 'a');
  assert.equal(r.c.ok, true);
});

test('a failing answer is asked for once more, and the second is checked', async () => {
  let asked = null;
  const r = await runAnswerGraph({
    first: async () => ({ reply: 'a', sources: ['s1'] }),
    retry: async (out, c) => { asked = c.problems[0].id; return { reply: 'b', sources: [] }; },
    check: checkBy({ a: bad, b: good }),
    merge: (o, a) => ({ ...a, sources: a.sources.length ? a.sources : o.sources }),
  });
  assert.equal(asked, 'R1_RAIN_OFFSET', 'the retry is told which rule failed');
  assert.deepEqual(r.path, ['answer', 'check', 'retry', 'check']);
  assert.equal(r.attempts, 2);
  assert.equal(r.out.reply, 'b');
  assert.deepEqual(r.out.sources, ['s1'], 'the first answer\'s sources are kept when the second has none');
  assert.equal(r.c.ok, true);
});

test('never more than one retry: a second failure ends the graph for repair', async () => {
  let retries = 0;
  const r = await runAnswerGraph({ first: async () => ({ reply: 'a' }), retry: async () => { retries++; return { reply: 'b' }; }, check: checkBy({ a: bad, b: bad }) });
  assert.equal(retries, 1);
  assert.equal(r.attempts, 2);
  assert.equal(r.c.ok, false, 'api/agent.js repairs it');
});

test('a retry that throws or is unusable keeps the first answer and its check', async () => {
  for (const retry of [async () => { throw new Error('timeout'); }, async () => null, () => { throw new Error('sync'); }]) {
    const r = await runAnswerGraph({ first: async () => ({ reply: 'a' }), retry, check: checkBy({ a: bad }) });
    assert.equal(r.out.reply, 'a');
    assert.equal(r.attempts, 1);
    assert.equal(r.c.ok, false);
    assert.equal('retryFailed' in r.c, false, 'the internal flag never leaves the graph');
  }
});

test('no retry when canRetry says no (out of time, or the answer still holds tool calls)', async () => {
  const r = await runAnswerGraph({ first: async () => ({ reply: 'a' }), retry: () => assert.fail('no retry'), check: checkBy({ a: bad }), canRetry: () => false });
  assert.deepEqual(r.path, ['answer', 'check']);
  assert.equal(r.attempts, 1);
});

test('a stop (error or refusal) ends at once, unchecked', async () => {
  const r = await runAnswerGraph({ first: async () => ({ stop: true, status: 422 }), retry: () => assert.fail(), check: () => assert.fail('not checked') });
  assert.equal(r.stopped, true);
  assert.deepEqual(r.path, ['answer']);
  assert.equal(r.out.status, 422);
});

test('requests do not share state', async () => {
  const [x, y] = await Promise.all([
    runAnswerGraph({ first: async () => ({ reply: 'a' }), retry: async () => ({ reply: 'b' }), check: checkBy({ a: bad, b: good }) }),
    runAnswerGraph({ first: async () => ({ reply: 'b' }), retry: () => assert.fail(), check: checkBy({ b: good }) }),
  ]);
  assert.equal(x.attempts, 2);
  assert.equal(y.attempts, 1);
});

test('LangChain stays on the server: nothing in src/ imports it', () => {
  const walk = (d) => readdirSync(d).flatMap((f) => (statSync(join(d, f)).isDirectory() ? walk(join(d, f)) : [join(d, f)]));
  const root = new URL('../src', import.meta.url).pathname;
  const hits = walk(root).filter((f) => /\.(m?js|jsx)$/.test(f))
    .filter((f) => /from ['"](@langchain\/|langchain|deepagents|langsmith)|_answerGraph/.test(readFileSync(f, 'utf8')));
  assert.deepEqual(hits, []);
});
