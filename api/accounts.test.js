import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { makeAccountsHandler, memoryStore, hashPassword, verifyPassword, missingAccountsConfig } from './_accounts.js';
import { accountId } from '../src/engine/accounts.js';

const SECRET = 'a-test-session-secret-that-is-long-enough-1234';
const DEV = { AGROS_SESSION_SECRET: SECRET };
const okLimit = async () => ({ ok: true });

function mockRes() {
  const out = { statusCode: 200, headers: {}, body: null };
  return { out, setHeader(k, v) { out.headers[k] = v; }, status(c) { out.statusCode = c; return this; }, json(b) { out.body = b; return this; } };
}
const call = async (h, req) => { const r = mockRes(); await h({ headers: {}, query: {}, ...req }, r); return r.out; };
const cookieFrom = (out) => String(out.headers['Set-Cookie'] ?? '').split(';')[0];

const signup = { nameEn: 'Abdul Halim', guardian: 'Rahim Mia', dob: '1985-04-12', gender: 'male', nid: '19852612345678901', union: 'Kulla', address: 'Kulla village, house 4', postCode: '1350', licenceExpiry: '2099-06-30', op: 'signup', role: 'coldstore', name: 'Dhamrai Himagar', phone: '01811223344', upazila: 'dhamrai', password: 'potatoes keep cold here', consent: true, orgName: 'Dhamrai Himagar Ltd', licenceNo: 'CS-2026-114', capacityT: 3000 };

describe('api/accounts', () => {
  it('fails closed when hosted without a database or session secret', async () => {
    const h = makeAccountsHandler({ env: { VERCEL: '1' } });
    assert.equal((await call(h, { method: 'GET', query: { health: '1' } })).body.mode, 'off');
    assert.equal((await call(h, { method: 'POST', body: signup })).statusCode, 503);
    assert.deepEqual(missingAccountsConfig({ DATABASE_URL: 'x', AGROS_SESSION_SECRET: 'short' }), ['AGROS_SESSION_SECRET (32+ characters)']);
  });

  it('hashes with scrypt and a salt; checks in constant time', async () => {
    const a = await hashPassword('সরিষা ফুলের মাঠে');
    const b = await hashPassword('সরিষা ফুলের মাঠে');
    assert.match(a, /^scrypt\$32768\$8\$1\$/);
    assert.notEqual(a, b, 'a new salt each time');
    assert.ok(await verifyPassword('সরিষা ফুলের মাঠে', a));
    assert.ok(!(await verifyPassword('wrong password here', a)));
    assert.ok(!(await verifyPassword('x', 'plain-text')));
  });

  it('signs up as pending, never stores the password, and the office approves', async () => {
    const store = memoryStore();
    const h = makeAccountsHandler({ env: DEV, store, rateLimit: okLimit });
    const r = await call(h, { method: 'POST', body: signup });
    assert.equal(r.statusCode, 201);
    assert.equal(r.body.next, 'wait_for_office');
    assert.equal(r.body.account.status, 'pending');
    assert.equal(r.body.account.passwordHash, undefined);
    const id = accountId('01811223344', 'coldstore');
    const row = await store.get(id);
    assert.equal(row.upazila, 'dhaka-dhamrai');
    assert.ok(!JSON.stringify(row).includes('potatoes keep cold here'));
    assert.equal((await call(h, { method: 'POST', body: signup })).statusCode, 409);

    // A pending account can sign in but may not trade; the office is created by the database owner.
    const officer = { id: accountId('01700000001', 'officer'), role: 'officer', name: 'UAO Dhamrai', phone: '01700000001', upazila: 'dhaka-dhamrai', details: {}, status: 'active', password_hash: await hashPassword('office of dhamrai 2026'), created_at: 'x' };
    const other = { ...officer, id: accountId('01700000002', 'officer'), phone: '01700000002', upazila: 'rajshahi-godagari' };
    await store.insert(officer); await store.insert(other);

    const lo = await call(h, { method: 'POST', body: { op: 'login', role: 'officer', phone: '01700000002', password: 'office of dhamrai 2026' } });
    assert.equal(lo.statusCode, 200);
    assert.match(lo.headers['Set-Cookie'], /HttpOnly; SameSite=Strict/);
    const otherCookie = cookieFrom(lo);
    assert.equal((await call(h, { method: 'GET', query: { op: 'queue' }, headers: { cookie: otherCookie } })).body.queue.length, 0);
    assert.equal((await call(h, { method: 'POST', body: { op: 'review', id, decision: 'approve' }, headers: { cookie: otherCookie } })).statusCode, 403);

    const mine = cookieFrom(await call(h, { method: 'POST', body: { op: 'login', role: 'officer', phone: '01700000001', password: 'office of dhamrai 2026' } }));
    const q = await call(h, { method: 'GET', query: { op: 'queue' }, headers: { cookie: mine } });
    assert.equal(q.body.queue.length, 1);
    assert.equal(q.body.queue[0].phone, '018•••••344');
    assert.equal((await call(h, { method: 'POST', body: { op: 'review', id, decision: 'reject', note: '' }, headers: { cookie: mine } })).statusCode, 422);
    const ok = await call(h, { method: 'POST', body: { op: 'review', id, decision: 'approve' }, headers: { cookie: mine } });
    assert.equal(ok.body.account.status, 'active');

    // A buyer's own cookie cannot approve anything.
    const me = cookieFrom(await call(h, { method: 'POST', body: { op: 'login', role: 'coldstore', phone: '01811223344', password: signup.password } }));
    assert.equal((await call(h, { method: 'POST', body: { op: 'review', id, decision: 'suspend', note: 'testing' }, headers: { cookie: me } })).statusCode, 403);
    assert.equal((await call(h, { method: 'GET', headers: { cookie: me } })).body.account.status, 'active');
  });

  it('officers cannot sign up; a forged cookie is ignored', async () => {
    const h = makeAccountsHandler({ env: DEV, store: memoryStore(), rateLimit: okLimit });
    const r = await call(h, { method: 'POST', body: { ...signup, role: 'officer' } });
    assert.equal(r.statusCode, 422);
    assert.equal(r.body.fields.role, 'appointed');
    const nobody = await call(h, { method: 'GET', query: { session: '1' }, headers: { cookie: 'agros_session=eyJhbGciOiJub25lIn0.eyJzdWIiOiJ4Iiwicm9sZSI6ImFkbWluIn0.' } });
    assert.equal(nobody.statusCode, 200);
    assert.equal(nobody.body.account, null, 'a forged cookie is nobody');
    assert.equal((await call(h, { method: 'GET', headers: { cookie: 'agros_session=eyJhbGciOiJub25lIn0.eyJzdWIiOiJ4Iiwicm9sZSI6ImFkbWluIn0.' } })).statusCode, 401);
  });

  it('the same answer for an unknown number and a wrong password; lock after five', async () => {
    const store = memoryStore();
    const h = makeAccountsHandler({ env: DEV, store, rateLimit: okLimit });
    await call(h, { method: 'POST', body: { ...signup, role: 'farmer' } });
    const bad = { op: 'login', role: 'farmer', phone: '01811223344', password: 'not the password!' };
    const unknown = await call(h, { method: 'POST', body: { ...bad, phone: '01999999999' } });
    const wrong = await call(h, { method: 'POST', body: bad });
    assert.equal(unknown.statusCode, 401);
    assert.deepEqual(unknown.body, wrong.body);
    for (let i = 0; i < 4; i++) await call(h, { method: 'POST', body: bad });
    const locked = await call(h, { method: 'POST', body: { ...bad, password: signup.password } });
    assert.equal(locked.statusCode, 423, 'even the right password waits out the lock');
  });

  it('thirty guesses at the same moment still get five tries', async () => {
    const store = memoryStore();
    const h = makeAccountsHandler({ env: DEV, store, rateLimit: okLimit });
    await call(h, { method: 'POST', body: { ...signup, role: 'farmer' } });
    const bad = { op: 'login', role: 'farmer', phone: '01811223344', password: 'not the password!' };
    const rs = await Promise.all(Array.from({ length: 30 }, () => call(h, { method: 'POST', body: bad })));
    assert.equal(rs.filter((r) => r.statusCode === 401).length, 5);
    assert.equal(rs.filter((r) => r.statusCode === 423).length, 25);
  });

  it('the per-IP limit answers 429 with Retry-After', async () => {
    const h = makeAccountsHandler({ env: DEV, store: memoryStore(), rateLimit: async () => ({ ok: false, status: 429, retryAfter: 60 }) });
    const r = await call(h, { method: 'POST', body: signup });
    assert.equal(r.statusCode, 429);
    assert.equal(r.headers['Retry-After'], '60');
  });

  it('an admin appoints an officer and sees national counts; nobody else can', async () => {
    const store = memoryStore(), h = makeAccountsHandler({ env: DEV, store, rateLimit: okLimit });
    const person = async (role, phone, upazila) => { await store.insert({ id: accountId(phone, role), role, name: role, phone, upazila, details: {}, status: 'active', password_hash: await hashPassword('rice fields of bengal 26'), created_at: 'x' }); return cookieFrom(await call(h, { method: 'POST', body: { op: 'login', role, phone, password: 'rice fields of bengal 26' } })); };
    const admin = await person('admin', '01700000009', null), officer = await person('officer', '01700000001', 'dhaka-dhamrai');
    await call(h, { method: 'POST', body: signup });
    const national = (cookie) => call(h, { method: 'GET', query: { op: 'national' }, headers: { cookie } });
    assert.equal((await national(officer)).statusCode, 403);
    const got = await national(admin);
    assert.deepEqual(got.body.upazilas['dhaka-dhamrai'], { accounts: 1, active: 0, farmers: 0, officers: 1, waiting: 1, oldestDays: 0 });
    assert.ok(!/0181|0170|Halim|Himagar/.test(JSON.stringify(got.body)), 'counts only');

    const post = { op: 'appoint', name: 'New Officer', phone: '01700000005', upazila: 'rajshahi-godagari', orderNo: 'DAE-2026-88' };
    assert.equal((await call(h, { method: 'POST', body: post })).statusCode, 403);
    assert.equal((await call(h, { method: 'POST', body: post, headers: { cookie: officer } })).statusCode, 403);
    assert.deepEqual(Object.keys((await call(h, { method: 'POST', body: { ...post, orderNo: '', upazila: 'atlantis' }, headers: { cookie: admin } })).body.fields), ['orderNo', 'upazila']);
    assert.equal((await call(h, { method: 'POST', body: { ...post, role: 'admin' }, headers: { cookie: admin } })).statusCode, 201);
    assert.equal((await store.get(accountId('01700000005', 'officer'))).role, 'officer', 'never an admin');
    assert.equal(store.log.at(-1).action, 'appointed');
    assert.equal((await call(h, { method: 'POST', body: post, headers: { cookie: admin } })).statusCode, 409);
  });

  it('keeps a farmer’s own field with the account: own upazila only, one random id, never for another role', async () => {
    const { UNIONS } = await import('../src/data/demo.js');
    const store = memoryStore(), h = makeAccountsHandler({ env: DEV, store, rateLimit: okLimit });
    const add = async (role, phone, upazila) => {
      await store.insert({ id: accountId(phone, role), role, name: 'Test', phone, upazila, details: {}, status: 'active', password_hash: await hashPassword('fields by the river 1') });
      return cookieFrom(await call(h, { method: 'POST', body: { op: 'login', role, phone, password: 'fields by the river 1' } }));
    };
    const farmer = await add('farmer', '01700000011', 'dhaka-dhamrai'), buyer = await add('buyer', '01700000012', 'dhaka-dhamrai');
    const at = (id) => { const u = UNIONS.find((x) => x.upazila === id); return { lat: u.lat, lon: u.lon, area_dec: 40, last_crop: 'mustard', irrigation: 'stw' }; };
    const send = (cookie, field) => call(h, { method: 'POST', body: { op: 'field', field }, headers: { cookie } });
    assert.equal((await send('', at('dhamrai'))).statusCode, 401);
    assert.equal((await send(buyer, at('dhamrai'))).statusCode, 403);
    assert.equal((await send(farmer, at('godagari'))).statusCode, 422);
    const one = await send(farmer, { ...at('dhamrai'), id: 'RAHIM', note: 'x' });
    assert.equal(one.statusCode, 200);
    assert.match(one.body.account.field.id, /^OWN-[0-9a-f]{12}$/);
    assert.equal(one.body.account.field.note, undefined);
    assert.equal(one.body.account.details.field, undefined);
    const two = await send(farmer, { ...at('dhamrai'), area_dec: 55 });
    assert.equal(two.body.account.field.id, one.body.account.field.id);
    const again = await call(h, { method: 'GET', query: { session: '1' }, headers: { cookie: farmer } });
    assert.equal(again.body.account.field.area_dec, 55);
    const send2 = (body) => call(h, { method: 'POST', body: { ...body, op: 'field' }, headers: { cookie: farmer } });
    const more = await send2({ add: true, field: at('dhamrai') });
    assert.equal(more.body.account.field.more.length, 1);
    assert.equal((await send2({ id: 'OWN-000000000000', remove: true })).statusCode, 422);
    const { reviewAccount } = await import('../src/engine/accounts.js');
    assert.equal(reviewAccount(more.body.account).field, undefined, 'the office queue does not carry where the field is');
  });
});
