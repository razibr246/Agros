import { test } from 'node:test';
import assert from 'node:assert/strict';
import { generateKeyPair, SignJWT, createLocalJWKSet, exportJWK } from 'jose';
import { makeHandler, missingConfig, verifyToken, mayClash, readBoundary, MAX_CORNERS } from './land.js';
import { makeAccountsHandler, memoryStore, hashPassword } from './_accounts.js';
import { accountId } from '../src/engine/accounts.js';

const env = { AUTH0_DOMAIN: 'agros.example.auth0.com', AUTH0_AUDIENCE: 'https://api.agros', DATABASE_URL: 'postgres://u:p@db.example/neondb', KV_REST_API_URL: 'x', KV_REST_API_TOKEN: 'y' };
const field = { type: 'Polygon', coordinates: [[[88.491, 24.4162], [88.49127, 24.4162], [88.49127, 24.41647], [88.491, 24.41647], [88.491, 24.4162]]] };
const form = { upazila: 'godagari', union: 'Deopara', mouza: 'Deopara', jl: '42', dag: '1234', khatian: '56', survey: 'RS', declaredDec: '22', boundary: field, boundarySource: 'drawn', consent: true };

// A tiny in-memory stand-in for the SQL the handler sends, matched by statement.
function fakeDb() {
  const t = { accounts: new Map(), officers: new Map([['officer|1', { upazila: 'godagari' }], ['officer|2', { upazila: 'dhamrai' }]]), apps: new Map(), audit: [], seq: 0 };
  const sql = async (q, p = []) => {
    if (q.startsWith('select id, role, name, phone')) { const a = t.people?.get(p[0]); return a ? [a] : []; }
    if (q.startsWith('select upazila from land_officers')) { const o = t.officers.get(p[0]); return o ? [o] : []; }
    if (q.startsWith('select sub, name')) { const a = t.accounts.get(p[0]); return a ? [a] : []; }
    if (q.startsWith('insert into land_accounts')) { if (!t.accounts.has(p[0])) t.accounts.set(p[0], { sub: p[0], name: p[1], email: p[2], phone: p[3], upazila: p[5], union_id: p[6] }); return []; }
    if (q.startsWith('select count(*)')) return [{ n: [...t.apps.values()].filter((a) => a.applicant_sub === p[0]).length }];
    if (q.startsWith("select nextval")) return [{ seq: ++t.seq }];
    if (q.startsWith('insert into land_applications')) { t.apps.set(p[0], { id: p[0], applicant_sub: p[1], office_upazila: p[2], status: p[3], doc: p[4] }); return []; }
    if (q.startsWith('select doc from land_applications where office_upazila')) return [...t.apps.values()].filter((a) => a.office_upazila === p[0]);
    if (q.startsWith('select doc from land_applications where applicant_sub')) return [...t.apps.values()].filter((a) => a.applicant_sub === p[0]);
    if (q.startsWith('select doc from land_applications where id')) { const a = t.apps.get(p[0]); return a ? [a] : []; }
    if (q.startsWith('update land_applications set doc')) { const a = t.apps.get(p[1]); const d = a && (typeof a.doc === 'string' ? JSON.parse(a.doc) : a.doc); if (!a || d.updatedAt !== p[2]) return []; a.doc = p[0]; return [{ id: a.id }]; }
    if (q.startsWith('update land_applications')) { const a = t.apps.get(p[2]); if (!a || a.status !== p[3]) return []; Object.assign(a, { status: p[0], doc: p[1] }); return [{ id: a.id }]; }
    if (q.startsWith('select sha256')) { const r = t.audit.filter((x) => x[0] === p[0]); return r.length ? [{ sha256: r.at(-1)[9] }] : []; }
    if (q.startsWith('insert into land_audit')) { t.audit.push(p); return []; }
    throw new Error(`unexpected sql: ${q}`);
  };
  return { sql, t };
}
const run = async (h, { method = 'GET', query = {}, body, sub = null }) => {
  const out = { status: 0, json: null, headers: {} };
  const res = { setHeader: (k, v) => { out.headers[k] = v; }, status: (s) => { out.status = s; return res; }, json: (j) => { out.json = j; return res; } };
  await h({ method, query, body, headers: sub ? { authorization: `Bearer ${sub}` } : {} }, res);
  return out;
};
const handler = (db, rl = async () => ({ ok: true })) => makeHandler({ env, sql: db.sql, verify: async (req) => (req.headers.authorization ?? '').slice(7) || null, rateLimit: rl });

test('without its production settings the endpoint reports demo mode and refuses work', async () => {
  const h = makeHandler({ env: {} });
  assert.deepEqual((await run(h, { query: { health: 1 } })).json.mode, 'demo');
  assert.equal((await run(h, {})).status, 503);
  assert.deepEqual(missingConfig({}).sort(), ['DATABASE_URL', 'SIGN_IN']);
});

test('tokens are verified for issuer, audience and signature', async () => {
  const { publicKey, privateKey } = await generateKeyPair('RS256');
  const keySet = createLocalJWKSet({ keys: [{ ...(await exportJWK(publicKey)), alg: 'RS256' }] });
  const sign = (o = {}) => new SignJWT({}).setProtectedHeader({ alg: 'RS256' }).setSubject('auth0|abc').setIssuer(o.iss ?? `https://${env.AUTH0_DOMAIN}/`).setAudience(o.aud ?? env.AUTH0_AUDIENCE).setExpirationTime('5m').sign(privateKey);
  const req = (t) => ({ headers: { authorization: `Bearer ${t}` } });
  assert.equal(await verifyToken(req(await sign()), env, { keySet }), 'auth0|abc');
  assert.equal(await verifyToken(req(await sign({ aud: 'other' })), env, { keySet }), null);
  assert.equal(await verifyToken(req(await sign({ iss: 'https://evil/' })), env, { keySet }), null);
  assert.equal(await verifyToken({ headers: {} }, env, { keySet }), null);
});

test('a farmer registers and files; only that upazila officer sees and acts on it', async () => {
  const db = fakeDb(); const h = handler(db);
  assert.equal((await run(h, {})).status, 401);
  assert.equal((await run(h, { method: 'POST', sub: 'farmer|1', body: { op: 'submit', form } })).status, 403, 'needs an account first');
  const acc = await run(h, { method: 'POST', sub: 'farmer|1', body: { op: 'account', account: { name: 'Rahim', email: 'r@x.org', upazila: 'godagari', union: 'Deopara', consent: true, role: 'officer' } } });
  assert.equal(acc.status, 201); assert.equal(acc.json.me.role, 'farmer', 'cannot self-register as officer');
  const sub = await run(h, { method: 'POST', sub: 'farmer|1', body: { op: 'submit', form } });
  assert.equal(sub.status, 201); const id = sub.json.app.id;
  assert.equal((await run(h, { sub: 'officer|2' })).json.apps.length, 0, 'other upazila sees nothing');
  assert.equal((await run(h, { sub: 'officer|1' })).json.apps.length, 1);
  assert.equal((await run(h, { method: 'POST', sub: 'officer|2', body: { op: 'act', id, action: 'start_review' } })).status, 403);
  assert.equal((await run(h, { method: 'POST', sub: 'farmer|1', body: { op: 'act', id, action: 'start_review' } })).status, 403);
  const ok = await run(h, { method: 'POST', sub: 'officer|1', body: { op: 'act', id, action: 'start_review' } });
  assert.equal(ok.status, 200); assert.equal(ok.json.app.status, 'pending_review');
  assert.deepEqual(db.t.audit.map((x) => x[5]), ['submit', 'agent_check', 'start_review'], 'the agent looks the moment it arrives'); assert.equal(new Set(db.t.audit.map((x) => x[9])).size, 3);
  assert.equal(ok.json.app.agent.band, 'consistent'); assert.equal(ok.json.app.status, 'pending_review', 'the agent never changes the status');
});

test('bad input and rate limits are refused', async () => {
  const db = fakeDb();
  const limited = handler(db, async () => ({ ok: false, status: 429 }));
  assert.equal((await run(limited, { sub: 'farmer|1' })).status, 429);
  const h = handler(db);
  await run(h, { method: 'POST', sub: 'f', body: { op: 'account', account: { name: 'Rahim', email: 'r@x.org', upazila: 'godagari', union: 'Deopara', consent: true } } });
  assert.equal((await run(h, { method: 'POST', sub: 'f', body: { op: 'submit', form: { ...form, dag: 'abc' } } })).status, 400);
  assert.equal((await run(h, { method: 'POST', sub: 'f', body: '{bad' })).status, 400);
});

test('the office records a neighbour\'s answer on one side; farmers and other offices cannot', async () => {
  const db = fakeDb(); const h = handler(db);
  await run(h, { method: 'POST', sub: 'farmer|1', body: { op: 'account', account: { name: 'Rahim', email: 'r@x.org', upazila: 'godagari', union: 'Deopara', consent: true } } });
  const { id } = (await run(h, { method: 'POST', sub: 'farmer|1', body: { op: 'submit', form: { ...form, chauhaddi: [{ side: 'north', kind: 'neighbour', name: 'Karim Sheikh' }] } } })).json.app;
  const witness = { side: 'north', says: 'disagree', via: 'officer_call', name: 'Karim Sheikh', note: 'The bund was moved last season' };
  assert.equal((await run(h, { method: 'POST', sub: 'farmer|1', body: { op: 'witness', id, witness } })).status, 403);
  assert.equal((await run(h, { method: 'POST', sub: 'officer|2', body: { op: 'witness', id, witness } })).status, 403);
  const ok = await run(h, { method: 'POST', sub: 'officer|1', body: { op: 'witness', id, witness } });
  assert.equal(ok.status, 200);
  assert.equal(ok.json.app.witnesses[0].says, 'disagree');
  assert.deepEqual(db.t.audit.slice(-2).map((x) => x[5]), ['witness', 'agent_check']);
  assert.equal(ok.json.app.agent.next, 'schedule_inspection', 'a disputed bund asks for a visit');
});

test('an Agros account is enough: the farmer files, the agent compares the account’s plot, only their own officer sees it', async () => {
  const db = fakeDb(), store = memoryStore(), secret = 's'.repeat(40), aenv = { DATABASE_URL: env.DATABASE_URL, AGROS_SESSION_SECRET: secret };
  const accounts = makeAccountsHandler({ env: { AGROS_SESSION_SECRET: secret }, store, rateLimit: async () => ({ ok: true }) });
  db.t.people = { get: (id) => people.get(id) }; const people = new Map(), cookies = {};
  const pw = 'rice and river 2026', hash = await hashPassword(pw);
  for (const [key, role, phone, upazila, details] of [['farmer', 'farmer', '01811000001', 'rajshahi-godagari', { memberCode: 'FR-1', profile: { union: 'Deopara' }, verified: { phone: true }, land: { dag: '1234', khatian: '56', state: 'seen' } }], ['mine', 'officer', '01811000002', 'rajshahi-godagari', {}], ['other', 'officer', '01811000003', 'dhaka-dhamrai', {}], ['buyer', 'buyer', '01811000004', 'rajshahi-godagari', {}]]) {
    const row = { id: accountId(phone, role), role, name: key, phone, upazila, details, status: 'active', password_hash: hash, created_at: 'x' };
    await store.insert(row); people.set(row.id, row);
    let c = ''; await accounts({ method: 'POST', headers: {}, query: {}, body: { op: 'login', role, phone, password: pw } }, { setHeader: (k, v) => { if (k === 'Set-Cookie') c = v.split(';')[0]; }, status() { return this; }, json() { return this; } });
    cookies[key] = c;
  }
  const h = makeHandler({ env: aenv, sql: db.sql, verify: async () => null, rateLimit: async () => ({ ok: true }) });
  const as = async (who, method = 'GET', body) => { const o = {}; await h({ method, query: {}, body, headers: { cookie: cookies[who] ?? '' } }, { setHeader() {}, status(c) { o.status = c; return this; }, json(j) { o.json = j; return this; } }); return o; };
  assert.equal((await as('nobody')).status, 401); assert.equal((await as('buyer')).status, 401);
  assert.equal((await as('farmer')).json.me.upazila, 'godagari');
  const sent = await as('farmer', 'POST', { op: 'submit', form }); assert.equal(sent.status, 201);
  const a = sent.json.app; assert.equal(a.account.memberCode, 'FR-1'); assert.equal(a.agent.band, undefined, 'the farmer is not told the agent’s verdict'); assert.ok(!a.agent.look.includes('V12_ACCOUNT'));
  const seen = (await as('mine')).json.apps; assert.equal(seen.length, 1); assert.equal(seen[0].agent.band, 'consistent'); assert.equal((await as('other')).json.apps.length, 0);
  assert.equal((await as('other', 'POST', { op: 'act', id: a.id, action: 'start_review' })).status, 403);
  people.get(accountId('01811000002', 'officer')).status = 'suspended';
  assert.equal((await as('mine')).status, 401, 'a suspended officer sees nothing at once');
});

test('a farmer is never told about another person’s application; the office is', async () => {
  const db = fakeDb(); const h = handler(db), ids = [];
  for (const sub of ['farmer|1', 'farmer|2']) {
    await run(h, { method: 'POST', sub, body: { op: 'account', account: { name: 'Rahim', email: 'r@x.org', upazila: 'godagari', union: 'Deopara', consent: true } } });
    const r = await run(h, { method: 'POST', sub, body: { op: 'submit', form } }); assert.equal(r.status, 201); ids.push(r.json.app.id);
    assert.ok(!sub.endsWith('2') || !JSON.stringify(r.json).includes(ids[0]), 'not in the answer to sending');
  }
  const mine = (await run(h, { sub: 'farmer|2' })).json.apps; assert.equal(mine.length, 1);
  const text = JSON.stringify(mine);
  assert.ok(!text.includes(ids[0])); assert.doesNotMatch(text, /V6_OVERLAP|V7_DUPLICATE_CLAIM|"clashes"|"band"|"sum"/);
  const office = (await run(h, { sub: 'officer|1' })).json.apps.find((a) => a.id === ids[1]);
  assert.ok(JSON.stringify(office.agent.clashes).includes(ids[0]), 'the office still sees the clash');
});

test('a boundary with too many corners is refused before any work; far fields are not compared', async () => {
  const db = fakeDb(); const h = handler(db);
  await run(h, { method: 'POST', sub: 'f', body: { op: 'account', account: { name: 'Rahim', email: 'r@x.org', upazila: 'godagari', union: 'Deopara', consent: true } } });
  const ring = Array.from({ length: MAX_CORNERS + 1 }, (_, i) => [88.49 + i / 1e7, 24.41]);
  assert.equal(readBoundary({ type: 'Polygon', coordinates: [ring] }).tooMany, true);
  const t = Date.now();
  assert.equal((await run(h, { method: 'POST', sub: 'f', body: { op: 'submit', form: { ...form, boundary: { type: 'Polygon', coordinates: [ring] } } } })).status, 413);
  assert.ok(Date.now() - t < 500); assert.equal(db.t.apps.size, 0);
  const at = (dx, dag) => ({ claim: { dag }, boundary: { type: 'Polygon', coordinates: [field.coordinates[0].map(([x, y]) => [x + dx, y])] } });
  assert.deepEqual(mayClash(at(0, '1'), [at(0.0001, '2'), at(1, '3'), at(1, '1')]).map((o) => o.claim.dag), ['2', '1'], 'touching, or the same dag');
});

test('a boundary is read one way only: decoy coordinates and odd shapes cannot hide a clash or slip past the limit', async () => {
  const db = fakeDb(); const h = handler(db), far = [[[10, 10], [11, 10], [11, 11], [10, 10]]];
  const send = async (sub, boundary, dag) => {
    await run(h, { method: 'POST', sub, body: { op: 'account', account: { name: 'Rahim', email: 'r@x.org', upazila: 'godagari', union: 'Deopara', consent: true } } });
    return run(h, { method: 'POST', sub, body: { op: 'submit', form: { ...form, dag, boundary } } });
  };
  const first = await send('farmer|1', field, '1'); assert.equal(first.status, 201);
  const second = await send('farmer|2', { type: 'Feature', coordinates: far, geometry: { ...field, geometry: { coordinates: far } } }, '2'); assert.equal(second.status, 201);
  assert.deepEqual(Object.keys(second.json.app.boundary).sort(), ['coordinates', 'type'], 'only the clean geometry is kept');
  const office = (await run(h, { sub: 'officer|1' })).json.apps.find((a) => a.id === second.json.app.id);
  assert.ok(JSON.stringify(office.agent.clashes).includes(first.json.app.id), 'the clash is still found');
  const many = Array.from({ length: MAX_CORNERS + 1 }, (_, i) => [88.49 + i / 1e7, 24.41]);
  assert.equal((await send('farmer|2', { type: 'Polygon', coordinates: [[1, ...many]] }, '3')).status, 413);
  for (const bad of [{ type: 'Polygon', coordinates: [[1, [88, 24], [88.1, 24], [88.1, 24.1]]] }, { type: 'Polygon', coordinates: [[['88', 24], [88.1, 24], [88.1, 24.1]]] }, { type: 'Polygon', coordinates: 'x' }, { type: 'Point', coordinates: [88, 24] }, { type: 'MultiPolygon', coordinates: [[]] }, 7]) assert.equal((await send('farmer|2', bad, '3')).status, 400);
  assert.deepEqual(mayClash({ claim: {}, boundary: field }, [{ claim: {}, boundary: { type: 'Polygon', coordinates: 'x' } }]).length, 1, 'unreadable is compared, not skipped');
});
