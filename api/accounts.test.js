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

  it('the per-IP limit answers 429 with Retry-After', async () => {
    const h = makeAccountsHandler({ env: DEV, store: memoryStore(), rateLimit: async () => ({ ok: false, status: 429, retryAfter: 60 }) });
    const r = await call(h, { method: 'POST', body: signup });
    assert.equal(r.statusCode, 429);
    assert.equal(r.headers['Retry-After'], '60');
  });
});
