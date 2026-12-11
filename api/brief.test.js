// /api/brief: input checks, key rotation and errors, with a stand-in writer (no model, no network).
import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import handler, { statusOf } from './brief.js';
import { resetPool } from './_keypool.js';

delete process.env.VERCEL; delete process.env.VERCEL_ENV; delete process.env.KV_REST_API_URL; delete process.env.UPSTASH_REDIS_REST_URL;
process.env.NODE_ENV = 'test';
const resOf = () => { const r = { code: 0, body: null, headers: {} }; r.status = (c) => { r.code = c; return r; }; r.json = (b) => { r.body = b; return r; }; r.setHeader = (k, v) => { r.headers[k] = v; }; return r; };
const post = async (body, write) => { const res = resOf(); await handler({ method: 'POST', headers: {}, body: JSON.stringify(body) }, res, { write }); return res; };
const ok = { upazila: 'godagari', crops: ['rice', 'potato'], lang: 'en' };
beforeEach(() => { resetPool(); process.env.GEMINI_API_KEYS = 'k1,k2,k3'; delete process.env.GEMINI_API_KEY; });

test('only POST, valid JSON, a known upazila and 1-4 crop keys', async () => {
  const res = resOf(); await handler({ method: 'GET', headers: {} }, res); assert.equal(res.code, 405);
  const bad = resOf(); await handler({ method: 'POST', headers: {}, body: '{nope' }, bad); assert.equal(bad.code, 400);
  const never = () => assert.fail('the writer must not run');
  assert.equal((await post({ ...ok, upazila: 'dhaka' }, never)).code, 400);
  assert.equal((await post({ ...ok, crops: [] }, never)).code, 400);
  assert.equal((await post({ ...ok, crops: ['rice', 'Rice; drop'] }, never)).code, 400);
  assert.equal((await post({ ...ok, crops: ['a1', 'b2', 'c3', 'd4', 'e5'] }, never)).code, 400);
});

test('no key: 503, and the writer never runs', async () => {
  process.env.GEMINI_API_KEYS = '';
  assert.equal((await post(ok, () => assert.fail())).code, 503);
});

test('a draft comes back marked as a draft that needs approval, with no-store', async () => {
  let seen;
  const res = await post(ok, async (a) => { seen = a; return { brief: 'x', status: 'draft', needsApproval: true }; });
  assert.equal(res.code, 200);
  assert.equal(res.headers['Cache-Control'], 'no-store');
  assert.equal(res.body.needsApproval, true);
  assert.equal(seen.upazila.id, 'godagari');
  assert.deepEqual(seen.crops, ['rice', 'potato']);
  assert.equal(seen.apiKey, 'k1');
});

test('a key out of quota rests and the next key writes the brief', async () => {
  const used = [];
  const res = await post(ok, async ({ apiKey }) => {
    used.push(apiKey);
    if (apiKey === 'k1') throw Object.assign(new Error('Resource exhausted'), { status: 429 });
    return { brief: 'from ' + apiKey };
  });
  assert.equal(res.code, 200);
  assert.deepEqual(used, ['k1', 'k2']);
  // k1 is resting now: the next brief starts on k2
  const again = []; await post(ok, async ({ apiKey }) => { again.push(apiKey); return { brief: 'y' }; });
  assert.deepEqual(again, ['k2']);
});

test('every key busy: 429; a malformed request stops at the first key', async () => {
  assert.equal((await post(ok, async () => { throw Object.assign(new Error('x'), { status: 429 }); })).code, 429);
  resetPool();
  const used = [];
  const res = await post(ok, async ({ apiKey }) => { used.push(apiKey); throw new Error('[400 Bad Request] schema'); });
  assert.equal(res.code, 502);
  assert.deepEqual(used, ['k1'], 'a 400 fails the same on every key, so the others are not spent');
});

test('statusOf reads the status from the error or its message', () => {
  assert.equal(statusOf({ status: 429 }), 429);
  assert.equal(statusOf(new Error('Error 403 Forbidden')), 403);
  assert.equal(statusOf(Object.assign(new Error('t'), { name: 'TimeoutError' })), 504);
  assert.equal(statusOf(new Error('socket hang up')), 502);
});
