import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { makeAccountsHandler, memoryStore } from './_accounts.js';
import { makeTradeHandler, memoryTradeStore } from './_trade.js';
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

async function setup() {
  const accts = memoryStore();
  const A = makeAccountsHandler({ env: DEV, store: accts, rateLimit: okLimit });
  const T = makeTradeHandler({ env: DEV, store: memoryTradeStore((id) => accts.get(id)) });
  const mk = async (role, phone, extra) => {
    await call(A, { method: 'POST', body: { op: 'signup', role, name: `Test ${role}`, nameEn: `Test ${role}`, guardian: 'Rahim Mia', dob: '1985-04-12', gender: 'male', nid: '19852612345678901', union: 'Kulla', address: 'Kulla village, house 4', postCode: '1350', licenceExpiry: '2099-06-30', phone, upazila: 'dhamrai', password: 'a long enough pass phrase', consent: true, ...extra } });
    await accts.update(accountId(phone, role), { status: 'active' });
    const login = await call(A, { method: 'POST', body: { op: 'login', role, phone, password: 'a long enough pass phrase' } });
    return { cookie: cookieFrom(login), id: accountId(phone, role) };
  };
  return { accts, A, T, mk };
}
const storeRec = { name: 'Dhamrai Himagar', capacityKg: 300000, rentBdtPerKgSeason: 4, bookings: [] };
const pool = { name: 'Dhamrai potato lot', crop: 'potato', members: [{ memberId: 'm1', name: 'Member one', kg: 200, grade: 'A' }], prices: { A: 22 }, costs: [], feeShare: 0.02 };

describe('api/trade', () => {
  it('fails closed when hosted without a database and refuses anyone not signed in', async () => {
    assert.equal((await call(makeTradeHandler({ env: { VERCEL: '1' } }), { method: 'GET' })).statusCode, 503);
    const { T } = await setup();
    assert.equal((await call(T, { method: 'GET' })).statusCode, 401);
  });

  it('saves, lists and deletes only the owner’s records', async () => {
    const { T, mk } = await setup();
    const cs1 = await mk('coldstore', '01711000201', { orgName: 'Dhamrai Himagar Ltd', licenceNo: 'CS-2026-101', capacityT: 300 });
    const other = await mk('coldstore', '01711000202', { orgName: 'Other Himagar Ltd', licenceNo: 'CS-2026-102', capacityT: 300 });
    const saved = await call(T, { method: 'POST', headers: { cookie: cs1.cookie }, body: { op: 'save', kind: 'store', data: storeRec } });
    assert.equal(saved.statusCode, 200);
    const id = saved.body.record.id;
    assert.equal((await call(T, { method: 'GET', headers: { cookie: cs1.cookie } })).body.records.length, 1);
    assert.equal((await call(T, { method: 'GET', headers: { cookie: other.cookie } })).body.records.length, 0, 'another account sees nothing');
    const steal = await call(T, { method: 'POST', headers: { cookie: other.cookie }, body: { op: 'save', kind: 'store', id, data: { ...storeRec, name: 'Taken over' } } });
    assert.equal(steal.statusCode, 404, 'cannot overwrite another account’s record');
    assert.equal((await call(T, { method: 'POST', headers: { cookie: other.cookie }, body: { op: 'delete', id } })).statusCode, 404);
    const upd = await call(T, { method: 'POST', headers: { cookie: cs1.cookie }, body: { op: 'save', kind: 'store', id, data: { ...storeRec, name: 'Renamed store' } } });
    assert.equal(upd.body.record.data.name, 'Renamed store');
    assert.equal((await call(T, { method: 'POST', headers: { cookie: cs1.cookie }, body: { op: 'delete', id } })).statusCode, 200);
  });

  it('a session from before a password change is nobody', async () => {
    const { T, mk, accts } = await setup();
    const d = await mk('driver', '01711000209', { licenceNo: 'DK0145678HV', vehicleReg: 'Dhaka Metro Ta 11-4821', capacityT: 5 });
    assert.equal((await call(T, { method: 'GET', headers: { cookie: d.cookie } })).statusCode, 200);
    await accts.update(d.id, { password_hash: 'changed' });
    assert.equal((await call(T, { method: 'GET', headers: { cookie: d.cookie } })).statusCode, 401);
  });

  it('checks role, account status and the record’s shape', async () => {
    const { T, mk, accts } = await setup();
    const driver = await mk('driver', '01711000203', { licenceNo: 'DK0145678HV', vehicleReg: 'Dhaka Metro Ta 11-4821', capacityT: 5 });
    assert.equal((await call(T, { method: 'POST', headers: { cookie: driver.cookie }, body: { op: 'save', kind: 'pool', data: pool } })).statusCode, 403, 'a driver keeps trips, not co-op lots');
    const bad = await call(T, { method: 'POST', headers: { cookie: driver.cookie }, body: { op: 'save', kind: 'trip', data: { capacityKg: 0, fareBdt: 1, lots: [] } } });
    assert.equal(bad.statusCode, 422);
    assert.deepEqual(bad.body.fields, ['capacityKg']);
    await accts.update(driver.id, { status: 'suspended' });
    const stopped = await call(T, { method: 'POST', headers: { cookie: driver.cookie }, body: { op: 'save', kind: 'trip', data: { capacityKg: 5000, fareBdt: 9000, lots: [] } } });
    assert.equal(stopped.statusCode, 403, 'a suspension takes effect at once');
  });
});
