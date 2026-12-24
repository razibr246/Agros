import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { makeAccountsHandler, memoryStore, passwordMark, verifyPassword } from './_accounts.js';
import { makeConnectHandler, memoryConnectStore } from './_connect.js';
import { SignJWT } from 'jose';

const secret = 'x'.repeat(40), env = { AGROS_SESSION_SECRET: secret };
const now = () => new Date('2026-12-24T06:00:00Z'), ok = async () => ({ ok: true });
const H = (id) => `p-${Buffer.from(id).toString('hex').padStart(32, '0')}`, MARK = passwordMark({ password_hash: 'h' });
const row = (id, role, more = {}) => ({ id, public_id: H(id), role, name: id, phone: `0171100000${id.length}`, upazila: 'dhaka-dhamrai', status: 'active', password_hash: 'h', details: { profile: { union: 'চৌহাট' } }, ...more });
const call = async (h, method, { as, pv = MARK, body, query = {} } = {}) => {
  const out = { statusCode: 200, headers: {}, setHeader(k, v) { this.headers[k] = v; }, status(c) { this.statusCode = c; return this; }, json(b) { this.body = b; return this; } };
  const cookie = as && `agros_session=${await new SignJWT({ role: 'x', pv }).setProtectedHeader({ alg: 'HS256' }).setSubject(as).setIssuer('agros').setAudience('agros-accounts').setIssuedAt().setExpirationTime('1h').sign(new TextEncoder().encode(secret))}`;
  await h({ method, body, query, headers: cookie ? { authorization: `Bearer ${cookie.split('=')[1]}` } : {} }, out);
  return out;
};
function world() {
  const people = new Map([row('F', 'farmer'), row('DD', 'driver'), row('DDD', 'driver', { status: 'pending' }), row('BBBB', 'buyer'), row('DDDDD', 'driver', { upazila: 'rajshahi-godagari' })].map((r) => [r.id, r]));
  const store = memoryConnectStore({ account: async (id) => people.get(id) ?? null, accounts: async () => [...people.values()] });
  return { people, h: makeConnectHandler({ env, store, rateLimit: ok, now }) };
}
const truck = { op: 'send', toId: H('DD'), kind: 'truck', details: { goods: 'আলু', weightKg: 2000, pickup: 'চৌহাট', drop: 'ঢাকা', date: '2026-12-25' } };

describe('api/connect', () => {
  it('needs an active account, and lists only active people, nearest first, with no phone number', async () => {
    const { h } = world();
    assert.equal((await call(h, 'GET')).statusCode, 401);
    assert.equal((await call(h, 'GET', { as: 'DDD' })).statusCode, 403);
    const r = await call(h, 'GET', { as: 'F', query: { op: 'find', role: 'driver' } });
    assert.deepEqual(r.body.people.map((p) => p.id), [H('DD'), H('DDDDD')]);
    assert.doesNotMatch(JSON.stringify(r.body), /0171/);
    assert.equal((await call(h, 'GET', { as: 'BBBB', query: { op: 'find', role: 'farmer' } })).statusCode, 400, 'farmers cannot be looked up');
  });
  it('runs a truck request from ask to done; the number shows only after both agree', async () => {
    const { h } = world(), post = (as, body) => call(h, 'POST', { as, body });
    assert.equal((await post('F', { ...truck, toId: H('BBBB') })).statusCode, 404);
    assert.equal((await post('F', { ...truck, details: {} })).statusCode, 422);
    const id = (await post('F', truck)).body.request.id;
    assert.equal((await post('BBBB', { op: 'answer', id, action: 'cancel' })).statusCode, 404, 'a stranger sees nothing');
    assert.equal((await call(h, 'GET', { as: 'BBBB', query: { op: 'thread', id } })).statusCode, 404);
    await post('F', { op: 'write', id, text: 'সকাল ৭টায় আসবেন?' });
    let r = (await call(h, 'GET', { as: 'DD' })).body.requests[0];
    assert.deepEqual([r.unread, r.otherPhone, r.actions], [1, null, ['offer', 'decline']]);
    const t = await call(h, 'GET', { as: 'DD', query: { op: 'thread', id } });
    assert.deepEqual(t.body.messages.map((m) => m.mine), [false]);
    assert.equal((await call(h, 'GET', { as: 'DD' })).body.requests[0].unread, 0);
    await post('DD', { op: 'answer', id, action: 'offer', priceBdt: 4500 });
    assert.equal((await post('F', { op: 'answer', id, action: 'accept', seenPrice: 4000 })).statusCode, 409);
    r = (await post('F', { op: 'answer', id, action: 'accept', seenPrice: 4500 })).body.request;
    assert.equal(r.status, 'accepted'); assert.match(r.otherPhone, /^017/);
    assert.equal((await post('F', { op: 'answer', id, action: 'done' })).body.request.status, 'done');
    assert.equal((await post('DD', { op: 'write', id, text: 'x' })).statusCode, 409);
  });
  it('never gives another person’s account id, which is a hash of their phone, and does not accept one', async () => {
    const { h, people } = world();
    people.set('AC-0123456789', row('AC-0123456789', 'driver', { name: 'Driver' }));
    const found = await call(h, 'GET', { as: 'F', query: { op: 'find', role: 'driver' } });
    const sent = await call(h, 'POST', { as: 'F', body: { ...truck, toId: H('AC-0123456789') } });
    assert.equal(sent.statusCode, 201);
    const list = await call(h, 'GET', { as: 'F' }), thread = await call(h, 'GET', { as: 'F', query: { op: 'thread', id: sent.body.request.id } });
    assert.doesNotMatch(JSON.stringify([found.body, sent.body, list.body, thread.body]), /AC-0123456789/);
    assert.equal((await call(h, 'POST', { as: 'F', body: { ...truck, toId: 'AC-0123456789' } })).statusCode, 404);
    const store = memoryStore();
    for (const id of ['a', 'b']) await store.insert({ id });
    const [a, b] = [await store.get('a'), await store.get('b')];
    assert.match(a.public_id, /^p-[0-9a-f]{32}$/); assert.notEqual(a.public_id, b.public_id);
  });
  it('counts news for the side that has not seen it: a request, a price, a yes, a message; never one’s own', async () => {
    let t = Date.parse('2026-12-24T06:00:00Z');
    const people = new Map([row('F', 'farmer'), row('DD', 'driver')].map((r) => [r.id, r]));
    const h = makeConnectHandler({ env, store: memoryConnectStore({ account: async (id) => people.get(id) ?? null, accounts: async () => [...people.values()] }), rateLimit: ok, now: () => new Date(t += 1000) });
    const post = (as, body) => call(h, 'POST', { as, body }), n = async () => Promise.all(['F', 'DD'].map(async (as) => (await call(h, 'GET', { as, query: { op: 'count' } })).body.requests));
    const id = (await post('F', truck)).body.request.id;
    assert.deepEqual(await n(), [0, 1], 'the driver has a new request');
    await call(h, 'GET', { as: 'DD', query: { op: 'thread', id } }); assert.deepEqual(await n(), [0, 0]);
    await post('DD', { op: 'answer', id, action: 'offer', priceBdt: 4500 }); assert.deepEqual(await n(), [1, 0], 'the farmer has a price');
    await post('F', { op: 'answer', id, action: 'accept', seenPrice: 4500 }); assert.deepEqual(await n(), [0, 1], 'the driver has a yes');
    await post('DD', { op: 'write', id, text: 'আসছি' }); assert.deepEqual(await n(), [1, 0]);
    assert.equal((await call(h, 'GET', { as: 'F' })).body.requests[0].fresh, true);
  });
  it('an officer writes to anyone in the own upazila, a farmer too, and to nobody outside it', async () => {
    const { h, people } = world();
    people.set('OOOOOO', row('OOOOOO', 'officer')); people.set('FFFFFFF', row('FFFFFFF', 'farmer', { upazila: 'rajshahi-godagari' }));
    const say = (as, to) => call(h, 'POST', { as, body: { op: 'send', kind: 'notice', toId: H(to), details: { text: 'আগামীকাল অফিসে আসুন' } } });
    const found = await call(h, 'GET', { as: 'OOOOOO', query: { op: 'find', role: 'farmer' } });
    assert.deepEqual(found.body.people.map((p) => p.id), [H('F')]); assert.doesNotMatch(JSON.stringify(found.body), /0171/);
    assert.equal((await say('OOOOOO', 'F')).statusCode, 201);
    assert.equal((await say('OOOOOO', 'FFFFFFF')).statusCode, 404);
    assert.equal((await say('BBBB', 'F')).statusCode, 422, 'only the office');
    const r = (await call(h, 'GET', { as: 'F' })).body.requests[0];
    assert.deepEqual([r.kind, r.fresh, r.actions], ['notice', true, ['accept', 'decline']]);
  });
  it('a changed password, or a session with no password mark, is nobody', async () => {
    const { h, people } = world();
    assert.equal((await call(h, 'GET', { as: 'F', pv: undefined })).statusCode, 200);
    assert.equal((await call(h, 'GET', { as: 'F', pv: null })).statusCode, 401);
    people.get('F').password_hash = 'new';
    assert.equal((await call(h, 'GET', { as: 'F' })).statusCode, 401);
  });
  it('a person cannot flood one driver with requests', async () => {
    const { h } = world();
    for (let i = 0; i < 3; i++) assert.equal((await call(h, 'POST', { as: 'F', body: truck })).statusCode, 201);
    assert.equal((await call(h, 'POST', { as: 'F', body: truck })).statusCode, 409);
  });
  it('a sample officer opens only on a developer’s own server', async () => {
    const hosted = makeAccountsHandler({ env: { ...env, VERCEL: '1' }, store: memoryStore(), rateLimit: ok, now });
    assert.equal((await call(hosted, 'POST', { body: { op: 'dev_officer', upazila: 'dhamrai' } })).statusCode, 400);
    const store = memoryStore(), local = makeAccountsHandler({ env, store, rateLimit: ok, now });
    assert.equal((await call(local, 'POST', { body: { op: 'dev_officer', upazila: 'dhamrai' } })).statusCode, 200);
    const { password_hash } = await store.get('AC-SAMPLE-dhaka-dhamrai');
    assert.match(password_hash, /^scrypt\$/, 'the database accepts only this form');
    for (const pw of ['', 'none', password_hash]) assert.equal(await verifyPassword(pw, password_hash), false, 'no password opens it');
  });
});
