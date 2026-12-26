import test from 'node:test';
import assert from 'node:assert/strict';
import handler, { deviceKeys, signBody, verifySig, ackFor, _memory } from './_sensors.js';
import { parseMessage, toValues } from '../src/engine/sensors.js';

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

test('the receipt: only for a message the server holds, and never the same for another number or key', async () => {
  const key = Buffer.from(KEY, 'hex');
  const first = await post(msg(3));
  assert.equal(first.body.ack, ackFor(3, key));
  assert.match(first.body.ack, /^[0-9a-f]{16}$/);
  const again = await post(msg(3)); // the first receipt was lost on the radio
  assert.equal(again.code, 409);
  assert.equal(again.body.ack, first.body.ack);
  const other = JSON.stringify({ d: 'AGR-0001', n: 3, t: 1, r: {} }).replace('"t":1', '"t":1796359999');
  assert.equal((await post(other)).body.ack, undefined, 'same number, another message: not held, so no receipt');
  const unreadable = JSON.stringify({ d: 'AGR-0001', n: 9, t: 5, r: {} });
  const bad = await post(unreadable);
  assert.deepEqual([bad.code, bad.body.ack, bad.body.kept], [400, ackFor(9, key), false], 'signed but unusable: let go, and said so');
  assert.equal((await post(unreadable, { sig: 'ab'.repeat(32) })).body.ack, undefined);
  assert.notEqual(ackFor(3, key), ackFor(4, key));
  assert.notEqual(ackFor(3, key), ackFor(3, Buffer.alloc(32)));
});

test('reading back works in development and is refused on hosted builds', async () => {
  const res = resOf();
  await handler({ method: 'GET', query: { device: 'AGR-0001', limit: '10' } }, res);
  assert.equal(res.code, 200);
  assert.deepEqual(res.body.messages.map((m) => m.n), [1, 2, 3]);
  process.env.VERCEL = '1';
  const hosted = resOf();
  await handler({ method: 'GET', query: { device: 'AGR-0001' } }, hosted);
  assert.equal(hosted.code, 503);
  delete process.env.VERCEL; process.env.NODE_ENV = prevEnv;
});

test("the field station's own messages, copied from its simulator run, pass the signature and are read", () => {
  const key = Buffer.from(Array.from({ length: 32 }, (_, i) => i)); // the simulator's test key 00 01 … 1f
  const log = [
    ['82568aab7cc770656a7699d03184e13a2c69074715cf734d0401e4ed298d0397', '{"d":"AGR-SIM1","n":1,"t":1798276689,"r":{"vwc":31.0,"soil_t":23.0,"ec":0.85,"ph":6.2,"vwc2_raw":1965,"soil_t2":22.5,"dist_cm":26.4,"bat":4.06}}'],
    ['f5db0bcb1477d263980c64dea237bee23ee006ee6f2b027c87e09e76be4e4b92', '{"d":"AGR-SIM1","n":2,"t":1798276689,"r":{"air_t":24.0,"rh":78,"lux":62000,"tips":2,"wind":3.1,"gust":3.1,"wdir":204,"leaf":20}}'],
  ];
  for (const [sig, body] of log) assert.ok(verifySig(body, sig, key), body.slice(0, 40));
  const [soil, air] = log.map(([, body]) => toValues(parseMessage(body).msg, { mountCm: 30 }));
  assert.deepEqual([soil.vwc, soil.ec, soil.ph, soil.soil_t2, Number(soil.water_cm.toFixed(1))], [31, 0.85, 6.2, 22.5, 3.6]);
  assert.ok(soil.vwc2 > 5 && soil.vwc2 < 45);
  assert.deepEqual([air.lux, air.wind, air.wdir, air.leaf, air.rain], [62000, 3.1, 204, 20, 0.4]);
});
