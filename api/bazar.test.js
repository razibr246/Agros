import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { makeAccountsHandler, memoryStore, passwordMark } from './_accounts.js';
import { makeBazarHandler, memoryBazarStore } from './_bazar.js';
import { accountId } from '../src/engine/accounts.js';

const DEV = { AGROS_SESSION_SECRET: 'a-test-session-secret-that-is-long-enough-1234' };
const okLimit = async () => ({ ok: true });
function mockRes() { const out = { statusCode: 200, headers: {}, body: null }; return { out, setHeader(k, v) { out.headers[k] = v; }, status(c) { out.statusCode = c; return this; }, json(b) { out.body = b; return this; } }; }
const call = async (h, req) => { const r = mockRes(); await h({ headers: {}, query: {}, ...req }, r); return r.out; };
const cookie = (out) => String(out.headers['Set-Cookie'] ?? '').split(';')[0];

async function world() {
  const accts = memoryStore();
  const A = makeAccountsHandler({ env: DEV, store: accts, rateLimit: okLimit });
  const B = makeBazarHandler({ env: DEV, store: memoryBazarStore((id) => accts.get(id)), rateLimit: okLimit });
  const mk = async (role, phone, extra = {}) => {
    await call(A, { method: 'POST', body: { op: 'signup', role, name: `Test ${role}`, nameEn: `Test ${role}`, guardian: 'Rahim Mia', dob: '1985-04-12', gender: 'male', nid: '19852612345678901', union: 'Kulla', address: 'Kulla village, house 4', postCode: '1350', licenceExpiry: '2099-06-30', phone, upazila: 'dhamrai', password: 'a long enough pass phrase', consent: true, ...extra } });
    await accts.update(accountId(phone, role), { status: 'active' });
    const r = await call(A, { method: 'POST', body: { op: 'login', role, phone, password: 'a long enough pass phrase' } });
    return { headers: { cookie: cookie(r) }, id: accountId(phone, role) };
  };
  return { accts, B, mk };
}

describe('api/bazar', () => {
  it('fails closed when hosted without a database', async () => {
    assert.equal((await call(makeBazarHandler({ env: { VERCEL: '1' } }), { method: 'GET' })).statusCode, 503);
  });

  it('links a farmer’s post, a buyer’s offer, the farmer’s answer and the office’s view', async () => {
    const { B, mk, accts } = await world();
    const farmer = await mk('farmer', '01711000301');
    const buyer = await mk('buyer', '01711000302', { businessName: 'Kawran Traders', tradeLicence: 'DNCC-TL-1234' });
    const post = await call(B, { method: 'POST', headers: farmer.headers, body: { op: 'post', crop: 'Potato', qty: 1000, unit: 'kg', price: 22, note: 'Diamond variety' } });
    assert.equal(post.statusCode, 201);
    const pid = post.body.post.id;
    assert.equal((await call(B, { method: 'POST', headers: buyer.headers, body: { op: 'post', crop: 'Potato', qty: 1, price: 1 } })).statusCode, 403, 'a buyer does not post crops');
    const board = await call(B, { method: 'GET' });
    assert.equal(board.body.posts.length, 1);
    assert.equal(board.body.posts[0].mine, false);
    assert.equal((await call(B, { method: 'GET', headers: farmer.headers })).body.posts[0].mine, true, 'the seller sees which post is theirs');
    assert.equal(JSON.stringify(board.body).includes('01711000301'), false, 'the public board shows no phone');
    assert.equal((await call(B, { method: 'POST', headers: farmer.headers, body: { op: 'offer', postId: pid, qtyKg: 10, priceBdtPerKg: 20 } })).statusCode, 403, 'no offers on your own post');
    const off = await call(B, { method: 'POST', headers: buyer.headers, body: { op: 'offer', postId: pid, qtyKg: 600, priceBdtPerKg: 23, message: 'Can collect Friday' } });
    assert.equal(off.statusCode, 201);
    const fmine = await call(B, { method: 'GET', headers: farmer.headers, query: { op: 'mine' } });
    assert.equal(fmine.body.unseen.newOffers, 1);
    assert.equal(fmine.body.offersOnMine[0].buyerPhone, undefined, 'no phone before acceptance');
    assert.equal((await call(B, { method: 'POST', headers: buyer.headers, body: { op: 'answer', offerId: off.body.offer.id, decision: 'accept' } })).statusCode, 409, 'the buyer cannot accept their own offer');
    const acc = await call(B, { method: 'POST', headers: farmer.headers, body: { op: 'answer', offerId: off.body.offer.id, decision: 'accept' } });
    assert.equal(acc.body.post.leftKg, 400);
    const bmine = await call(B, { method: 'GET', headers: buyer.headers, query: { op: 'mine' } });
    assert.equal(bmine.body.myOffers[0].status, 'accepted');
    assert.equal(bmine.body.myOffers[0].sellerPhone, '01711000301', 'the two sides see each other’s phone once accepted');
    assert.equal(bmine.body.unseen.answers, 1);
    const officer = { headers: {} };
    await accts.insert({ id: 'AC-OFFICER01', role: 'officer', name: 'UAO Dhamrai', phone: '01711000399', upazila: 'dhaka-dhamrai', status: 'active', password_hash: 'x', created_at: new Date().toISOString() });
    const { SignJWT } = await import('jose');
    officer.headers.cookie = `agros_session=${await new SignJWT({ role: 'officer', upz: 'dhaka-dhamrai', pv: passwordMark({ password_hash: 'x' }) }).setProtectedHeader({ alg: 'HS256' }).setSubject('AC-OFFICER01').setIssuer('agros').setAudience('agros-accounts').setIssuedAt().setExpirationTime('1h').sign(new TextEncoder().encode(DEV.AGROS_SESSION_SECRET))}`;
    const office = await call(B, { method: 'GET', headers: officer.headers, query: { op: 'office' } });
    assert.equal(office.body.posts.length, 1);
    assert.equal(office.body.offers.length, 1);
    assert.equal((await call(B, { method: 'GET', headers: buyer.headers, query: { op: 'office' } })).statusCode, 403);
    const all = JSON.stringify([post, board, off, fmine, acc, bmine, office].map((r) => r.body));
    assert.doesNotMatch(all, /AC-|ownerId|buyerId/, 'no account id leaves the server: it is a hash of the phone');
    await accts.update(farmer.id, { password_hash: 'changed' });
    assert.equal((await call(B, { method: 'GET', headers: farmer.headers, query: { op: 'mine' } })).statusCode, 401, 'a session from before a password change is nobody');
  });

  it('closing a post declines what was waiting; bad input is refused', async () => {
    const { B, mk } = await world();
    const farmer = await mk('farmer', '01711000311');
    const buyer = await mk('buyer', '01711000312', { businessName: 'Shyambazar Traders', tradeLicence: 'DSCC-TL-5678' });
    const pid = (await call(B, { method: 'POST', headers: farmer.headers, body: { op: 'post', crop: 'Onion', qty: 500, price: 40 } })).body.post.id;
    assert.equal((await call(B, { method: 'POST', headers: farmer.headers, body: { op: 'post', crop: 'O', qty: 0, price: 0 } })).statusCode, 422);
    assert.equal((await call(B, { method: 'POST', headers: buyer.headers, body: { op: 'offer', postId: pid, qtyKg: 900, priceBdtPerKg: 40 } })).statusCode, 422);
    await call(B, { method: 'POST', headers: buyer.headers, body: { op: 'offer', postId: pid, qtyKg: 100, priceBdtPerKg: 41 } });
    assert.equal((await call(B, { method: 'POST', headers: buyer.headers, body: { op: 'close', postId: pid } })).statusCode, 404);
    assert.equal((await call(B, { method: 'POST', headers: farmer.headers, body: { op: 'close', postId: pid } })).statusCode, 200);
    const bm = await call(B, { method: 'GET', headers: buyer.headers, query: { op: 'mine' } });
    assert.equal(bm.body.myOffers[0].status, 'declined');
    assert.equal((await call(B, { method: 'GET' })).body.posts.length, 0);
  });
});
