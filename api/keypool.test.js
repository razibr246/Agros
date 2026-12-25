import test from 'node:test';
import assert from 'node:assert/strict';
import { poolCall, geminiKeys, restFor, resetPool, available, soonest, markRest, fromTurn, maySearch, searchRefused } from './_keypool.js';

const keys = ['key-aaaaaaaaaaaaaaaaaaaa1', 'key-bbbbbbbbbbbbbbbbbbbb2', 'key-cccccccccccccccccccc3'];
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

test('keys come from GEMINI_API_KEYS then GEMINI_API_KEY, in order, without repeats or junk', () => {
  assert.deepEqual(geminiKeys({ GEMINI_API_KEYS: `${keys[1]}, ${keys[0]},bad key`, GEMINI_API_KEY: keys[1] }), [keys[1], keys[0]]);
  assert.deepEqual(geminiKeys({}), []);
});

test('a key out of its daily quota is skipped for that model, and the next key answers', async () => {
  resetPool();
  const seen = [];
  const r = await poolCall('m1', async (k, i) => { seen.push(i); return i === 0 ? { status: 429, body: 'Quota exceeded: limit 10 requests per day' } : { status: 200, value: `from ${i}` }; }, { keys });
  assert.deepEqual([r.ok, r.value, r.index], [true, 'from 1', 1]);
  assert.deepEqual(seen, [0, 1]);
  assert.deepEqual(available(keys, 'm1').map((x) => x.index), [1, 2]); // key 0 rests for m1…
  assert.deepEqual(available(keys, 'm2').map((x) => x.index), [0, 1, 2]); // …but not for another model
});

test('per-minute and per-day limits rest for different times', () => {
  assert.ok(restFor(429, 'limit: 3 requests per minute') < 2 * 60_000);
  assert.ok(restFor(429, 'limit: 10 requests per day') >= 6 * 3_600_000);
  assert.equal(restFor(500, 'boom'), 0);
});

test('a slow key gets company: the second starts after hedgeMs and the first good answer wins', async () => {
  resetPool();
  const r = await poolCall('m3', async (k, i, signal) => { if (i === 0) { await wait(400); return signal.aborted ? { status: 504 } : { status: 200, value: 'slow' }; } await wait(20); return { status: 200, value: 'fast' }; }, { keys, hedgeMs: 50 });
  assert.equal(r.value, 'fast'); // without the second key starting, the slow first one would have answered
  assert.equal(r.index, 1);
});

test('a malformed request stops at once instead of spending every key; all resting says so', async () => {
  resetPool();
  let n = 0;
  const r = await poolCall('m4', async () => { n++; return { status: 400, error: 'bad request' }; }, { keys });
  assert.equal(r.status, 400);
  assert.equal(n, 1);
  resetPool();
  await poolCall('m5', async () => ({ status: 429, body: 'per day' }), { keys });
  const again = await poolCall('m5', async () => ({ status: 200, value: 'x' }), { keys });
  assert.deepEqual([again.ok, again.status], [false, 429]);
  assert.equal((await poolCall('m6', async () => ({ status: 200 }), { keys: [] })).status, 503);
});

test('three failures in a row rest a key (the circuit breaker); a timeout moves on', async () => {
  resetPool();
  for (let i = 0; i < 3; i++) await poolCall('m7', async (k, idx) => (idx === 0 ? { status: 503 } : { status: 200, value: 'ok' }), { keys });
  assert.ok(!available(keys, 'm7').some((x) => x.index === 0));
  resetPool();
  const r = await poolCall('m8', async (k, i, signal) => { if (i === 0) { await new Promise((res) => signal.addEventListener('abort', res)); throw signal.reason; } return { status: 200, value: 'next' }; }, { keys, timeoutMs: 50 });
  assert.equal(r.value, 'next');
});

test('deadlineMs covers all the keys together, so a model that hangs gives way in time', async () => {
  resetPool();
  let calls = 0;
  const t = Date.now();
  const r = await poolCall('m-dead', async (k, i, signal) => { calls++; await new Promise((res) => signal.addEventListener('abort', res)); throw signal.reason; }, { keys, timeoutMs: 250, deadlineMs: 450 });
  assert.equal(r.ok, false);
  assert.equal(r.status, 504);
  assert.equal(calls, 2);
  assert.ok(Date.now() - t < 1500);
});

test('three keys out for the day end this call at once; the next call goes on from the untouched keys', async () => {
  const many = ['a1', 'a2', 'a3', 'a4', 'a5'], seen = [];
  const spent = { status: 429, body: '"quotaId": "GenerateRequestsPerDayPerProjectPerModel-FreeTier"' };
  const first = await poolCall('m-spent', async (k) => { seen.push(k); return spent; }, { keys: many });
  assert.deepEqual([first.ok, first.status, seen], [false, 429, ['a1', 'a2', 'a3']]);
  const second = await poolCall('m-spent', async (k) => ({ status: 200, value: k }), { keys: many });
  assert.equal(second.value, 'a4');
});

test('a caller may pass its own limit of spent keys: the voice goes on to the fourth key instead of a slower model', async () => {
  const keys = ['spent-a', 'spent-b', 'spent-c', 'fresh-d'];
  const attempt = async (key) => (key === 'fresh-d' ? { status: 200, value: 'spoken' } : { status: 429, body: 'limit: 10 requests per day' });
  resetPool();
  assert.equal((await poolCall('tts:x', attempt, { keys })).ok, false);
  resetPool();
  assert.equal((await poolCall('tts:x', attempt, { keys, spentLimit: Infinity })).value, 'spoken');
  resetPool();
});

test('a key refused for the minute comes back when Google says, not a minute later', () => {
  const body = (id, delay) => JSON.stringify({ error: { details: [{ violations: [{ quotaId: id }] }, { retryDelay: delay }] } }, null, 2);
  assert.equal(restFor(429, body('GenerateRequestsPerMinutePerProjectPerModel-FreeTier', '5s')), 5_500);
  assert.equal(restFor(429, body('GenerateRequestsPerMinutePerProjectPerModel-FreeTier', '900s')), 65_000, 'never longer than the minute');
  assert.ok(restFor(429, body('GenerateRequestsPerDayPerProjectPerModel-FreeTier', '5s')) >= 6 * 3_600_000, 'a spent day stays spent');
  resetPool();
  const now = Date.now();
  assert.equal(soonest([], ['m'], now), Infinity);
  markRest('a', 'm', 5_000, now); markRest('b', 'm', 9_000, now);
  assert.equal(soonest(['a', 'b'], ['m'], now), 5_000);
  assert.equal(soonest(['a', 'b'], ['m', 'n'], now), 0, 'another model still has room');
  resetPool();
});

test('a model that hangs does not hold the answer: the next one starts beside it', async () => {
  const { firstModel } = await import('./agent.js');
  const after = (ms, v) => new Promise((r) => setTimeout(r, ms, v)), asked = [];
  const t = Date.now(), got = await firstModel(['slow', 'quick'], (m) => { asked.push(m); return m === 'slow' ? after(600, { ok: true, value: m }) : after(10, { ok: true, value: m }); }, 40);
  assert.equal(got.value, 'quick'); assert.ok(Date.now() - t < 400);
  asked.length = 0;
  assert.equal((await firstModel(['a', 'b'], (m) => { asked.push(m); return after(5, { ok: true, value: m }); }, 200)).value, 'a');
  assert.deepEqual(asked, ['a'], 'a quick model is asked alone');
  assert.equal((await firstModel(['a', 'b'], async (m) => (m === 'a' ? { ok: false, status: 429 } : { ok: true, value: m }))).value, 'b', 'a refusal moves on at once');
  assert.equal((await firstModel(['a', 'b'], async () => ({ ok: false, status: 429 }))).status, 429);
});

test('every call starts at another key, so all keys share the work; a caller with its own order keeps it', async () => {
  const old = process.env.GEMINI_API_KEYS, one = process.env.GEMINI_API_KEY;
  process.env.GEMINI_API_KEYS = keys.join(','); delete process.env.GEMINI_API_KEY;
  try {
    resetPool();
    const asked = [];
    const go = async (o) => (await poolCall('t1', async (k, i) => { asked.push(i); return { status: 200, value: i }; }, o)).index;
    assert.deepEqual([await go(), await go(), await go(), await go()], [0, 1, 2, 0]);
    assert.deepEqual([await go({ keys }), await go({ keys })], [0, 0]);
    markRest(keys[1], 't1', 60_000); // the key whose turn it is rests: the next free one answers
    assert.equal(await go(), 2);
  } finally { resetPool(); if (old === undefined) delete process.env.GEMINI_API_KEYS; else process.env.GEMINI_API_KEYS = old; if (one !== undefined) process.env.GEMINI_API_KEY = one; }
  assert.deepEqual(fromTurn([], 0, 5), []);
  assert.deepEqual(fromTurn([{ index: 0 }], 3, 2), [{ index: 0 }]);
});

test('a model under high demand is left after three keys, rests a moment, and the other models are not touched', async () => {
  const many = Array.from({ length: 9 }, (_, i) => `key-dddddddddddddddddddd${i}`), old = process.env.GEMINI_API_KEYS, one = process.env.GEMINI_API_KEY;
  process.env.GEMINI_API_KEYS = many.join(','); delete process.env.GEMINI_API_KEY;
  try {
    resetPool();
    let n = 0;
    const hot = async () => { n++; return { status: 503, body: 'high demand' }; };
    assert.equal((await poolCall('hot', hot)).status, 503);
    assert.equal(n, 3);
    assert.equal((await poolCall('hot', hot)).error, 'model busy');
    assert.equal(n, 3); // not asked again while it rests
    assert.equal((await poolCall('cool', async () => ({ status: 200, value: 1 }))).ok, true);
  } finally { resetPool(); if (old === undefined) delete process.env.GEMINI_API_KEYS; else process.env.GEMINI_API_KEYS = old; if (one !== undefined) process.env.GEMINI_API_KEY = one; }
});

test('a key without a search quota is asked without search next time, and two of them speak for all', () => {
  resetPool();
  assert.ok(maySearch(keys[0]));
  searchRefused(keys[0]);
  assert.deepEqual([maySearch(keys[0]), maySearch(keys[1])], [false, true]);
  searchRefused(keys[1]);
  assert.equal(maySearch(keys[2]), false);
  assert.equal(maySearch(keys[2], Date.now() + 2 * 3_600_000), true);
  resetPool();
});

test('a crowd on Google\'s side is not a spent key: a short rest, and the caller goes on after three', async () => {
  resetPool();
  const crowd = '{"error":{"code":429,"message":"Resource has been exhausted (e.g. check quota).","status":"RESOURCE_EXHAUSTED"}}';
  assert.equal(restFor(429, crowd), 15_000);
  let asked = 0;
  const r = await poolCall('crowd-test', async () => { asked++; return { status: 429, body: crowd }; }, { keys: Array.from({ length: 20 }, (_, i) => `k${i}`) });
  assert.equal(r.ok, false); assert.equal(asked, 3);
  resetPool();
});
