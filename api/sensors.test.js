import test from 'node:test';
import assert from 'node:assert/strict';
import handler, { deviceKeys, signBody, verifySig, _memory } from './_sensors.js';

const KEY = 'a1'.repeat(32);
process.env.SENSOR_DEVICE_KEYS = `AGR-0001:${KEY}, bad:xyz`;
delete process.env.VERCEL; delete process.env.VERCEL_ENV; delete process.env.KV_REST_API_URL; delete process.env.UPSTASH_REDIS_REST_URL;
const prevEnv = process.env.NODE_ENV; process.env.NODE_ENV = 'test';

const resOf = () => { const r = { code: 0, body: null, headers: {} }; r.status = (c) => { r.code = c; return r; }; r.json = (b) => { r.body = b; return r; }; r.setHeader = (k, v) => { r.headers[k] = v; }; return r; };
const msg = (n, extra = {}) => JSON.stringify({ d: 'AGR-0001', n, t: 1796350000 + n * 900, r: { air_t: 30, rh: 80, ...extra } });
const post = async (body, { device = 'AGR-0001', sig = signBody(body, Buffer.from(KEY, 'hex')) } = {}) => {
  const res = resOf(); await handler({ method: 'POST', headers: { 'x-agros-device': device, 'x-agros-sig': sig }, body }, res); return res;
};

test('device keys come only from the environment, and short or malformed ones are ignored', () => {
  const m = deviceKeys();
  assert.deepEqual([...m.keys()], ['AGR-0001']);
  assert.ok(verifySig('x', signBody('x', m.get('AGR-0001')), m.get('AGR-0001')));
  assert.equal(verifySig('x', '00', m.get('AGR-0001')), false);
});

test('a signed message is kept; a replay, a forged signature, an unknown device and a mismatched id are refused', async () => {
  _memory.clear();
  assert.equal((await post(msg(1))).code, 200);
  assert.equal((await post(msg(2))).code, 200);
  assert.equal((await post(msg(2))).code, 409, 'same counter again');
  assert.equal((await post(msg(3), { sig: 'ab'.repeat(32) })).code, 401);
  assert.equal((await post(msg(4), { device: 'AGR-9999' })).code, 401);
  const other = JSON.stringify({ d: 'AGR-0002', n: 5, t: 1796350000, r: {} });
  assert.equal((await post(other)).code, 400);
  const tampered = msg(6).replace('"air_t":30', '"air_t":45');
  assert.equal((await post(tampered, { sig: signBody(msg(6), Buffer.from(KEY, 'hex')) })).code, 401);
  const res = resOf();
  await handler({ method: 'POST', headers: {}, body: { d: 'AGR-0001' } }, res);
  assert.equal(res.code, 415, 'a parsed body cannot be checked against its signature');
});

test('reading back works in development and is refused on hosted builds', async () => {
  const res = resOf();
  await handler({ method: 'GET', query: { device: 'AGR-0001', limit: '10' } }, res);
  assert.equal(res.code, 200);
  assert.deepEqual(res.body.messages.map((m) => m.n), [1, 2]);
  process.env.VERCEL = '1';
  const hosted = resOf();
  await handler({ method: 'GET', query: { device: 'AGR-0001' } }, hosted);
  assert.equal(hosted.code, 503);
  delete process.env.VERCEL; process.env.NODE_ENV = prevEnv;
});
