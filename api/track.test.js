import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { SignJWT } from 'jose';
import { makeTrackHandler, memoryTrackStore } from './_track.js';
import { passwordMark } from './_accounts.js';

const secret = 'x'.repeat(40), env = { AGROS_SESSION_SECRET: secret }, T0 = Date.parse('2026-12-24T06:00:00Z'), ID = 'cr-abcdefghijklmnop';
const call = async (h, method, { as, body, query = {} } = {}) => {
  const out = { statusCode: 200, headers: {}, setHeader(k, v) { this.headers[k] = v; }, status(c) { this.statusCode = c; return this; }, json(b) { this.body = b; return this; } };
  const token = as && await new SignJWT({ role: 'x', pv: passwordMark({ password_hash: 'h' }) }).setProtectedHeader({ alg: 'HS256' }).setSubject(as).setIssuer('agros').setAudience('agros-accounts').setIssuedAt().setExpirationTime('1h').sign(new TextEncoder().encode(secret));
  await h({ method, body, query, headers: token ? { authorization: `Bearer ${token}` } : {} }, out); return out;
};
function world(limit = async () => ({ ok: true })) {
  const people = Object.fromEntries(['F', 'D', 'X', 'P'].map((id) => [id, { id, status: id === 'P' ? 'pending' : 'active', password_hash: 'h' }])), req = { id: ID, kind: 'truck', status: 'accepted', from_id: 'F', to_id: 'D' }, clock = { t: T0 };
  const store = memoryTrackStore({ account: async (id) => people[id] ?? null, request: async (id) => (id === ID ? req : null) }), h = makeTrackHandler({ env, store, rateLimit: limit, now: () => new Date(clock.t) });
  return { req, clock, store, get: (as, query = {}) => call(h, 'GET', { as, query: { id: ID, ...query } }), post: (as, body) => call(h, 'POST', { as, body: { id: ID, ...body } }) };
}
const fix = (s, more = {}) => ({ at: new Date(T0 + s * 1000).toISOString(), lat: 23.9, lon: 90.2, accuracyM: 10, ...more });

describe('api/track', () => {
  it('shows a trip to its two people only; a stranger cannot tell it from one that does not exist', async () => {
    const w = world(); assert.equal((await w.get()).statusCode, 401); assert.equal((await w.get('P')).statusCode, 403);
    const x = await w.get('X'), none = await w.get('X', { id: 'cr-zzzzzzzzzzzzzzzz' }); assert.equal(x.statusCode, 404); assert.deepEqual(x.body, none.body);
    assert.equal((await w.post('X', { op: 'fix', fixes: [fix(0)] })).statusCode, 404);
    assert.equal((await w.get('F')).body.side, 'customer'); assert.equal((await w.get('D')).body.side, 'driver'); assert.equal((await w.get('F')).headers['Cache-Control'], 'no-store');
  });
  it('carries the truck to the farmer and the farmer’s place to the driver, and only what is new', async () => {
    const w = world(); await w.post('F', { op: 'pin', which: 'pickup', lat: 24.001, lon: 90.1 }); await w.post('F', { op: 'fix', fixes: [fix(-5, { lat: 24.0011 })] });
    assert.equal((await w.post('D', { op: 'fix', fixes: [fix(-8), fix(-4), fix(-2, { accuracyM: 5000 })] })).body.kept, 2);
    const f = (await w.get('F')).body; assert.equal(f.truck.length, 2); assert.deepEqual((await w.get('F', { since: f.truck[0].at })).body.truck.length, 1);
    const d = (await w.get('D')).body; assert.deepEqual(d.pins.pickup, { lat: 24.001, lon: 90.1 }); assert.equal(d.customer.lat, 24.0011);
  });
  it('lets each side do only its own part, one step at a time', async () => {
    const w = world(); assert.equal((await w.post('D', { op: 'pin', which: 'drop', lat: 24, lon: 90 })).statusCode, 409); assert.equal((await w.post('F', { op: 'phase', phase: 'to_pickup' })).statusCode, 409);
    assert.equal((await w.post('F', { op: 'pin', which: 'drop', lat: 51, lon: 0 })).statusCode, 422); assert.equal((await w.post('F', { op: 'pin', which: '__proto__', lat: 24, lon: 90 })).statusCode, 422);
    assert.equal((await w.post('D', { op: 'phase', phase: 'to_drop' })).statusCode, 409); assert.equal((await w.post('D', { op: 'phase', phase: 'to_pickup' })).statusCode, 200); assert.equal((await w.post('D', { op: 'phase', phase: 'to_pickup' })).statusCode, 409);
    assert.equal((await w.get('F')).body.phase, 'to_pickup'); assert.equal((await w.post('D', { op: 'rob' })).statusCode, 400);
  });
  it('is shut until both agree, and forgets every position when the trip ends, on "stop" and after a day', async () => {
    const w = world(); await w.post('D', { op: 'fix', fixes: [fix(-1)] }); await w.post('D', { op: 'stop' }); assert.equal((await w.get('F')).body.truck.length, 0);
    await w.post('D', { op: 'fix', fixes: [fix(-1)] }); w.clock.t += 25 * 3600e3; await w.post('D', { op: 'fix', fixes: [fix(25 * 3600)] }); assert.equal((await w.get('F')).body.truck.length, 1);
    w.req.status = 'done'; assert.equal((await w.get('F')).statusCode, 409); assert.equal(await w.store.last(ID, 'driver'), null);
    w.req.status = 'offered'; assert.equal((await w.post('D', { op: 'fix', fixes: [fix(0)] })).statusCode, 409);
  });
  it('stops when the limit is reached', async () => { const w = world(async () => ({ ok: false, status: 429, retryAfter: 9 })), r = await w.post('D', { op: 'fix', fixes: [fix(0)] }); assert.equal(r.statusCode, 429); assert.equal(r.headers['Retry-After'], '9'); });
});
