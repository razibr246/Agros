import { test } from 'node:test';
import assert from 'node:assert/strict';
import { generateKeyPair, SignJWT, createLocalJWKSet, exportJWK } from 'jose';
import { makeHandler, missingConfig, verifyToken } from './land.js';

const env = { AUTH0_DOMAIN: 'agros.example.auth0.com', AUTH0_AUDIENCE: 'https://api.agros', DATABASE_URL: 'postgres://u:p@db.example/neondb', KV_REST_API_URL: 'x', KV_REST_API_TOKEN: 'y' };
const field = { type: 'Polygon', coordinates: [[[88.491, 24.4162], [88.49127, 24.4162], [88.49127, 24.41647], [88.491, 24.41647], [88.491, 24.4162]]] };
const form = { upazila: 'godagari', union: 'Deopara', mouza: 'Deopara', jl: '42', dag: '1234', khatian: '56', survey: 'RS', declaredDec: '22', boundary: field, boundarySource: 'drawn', consent: true };

// A tiny in-memory stand-in for the SQL the handler sends, matched by statement.
function fakeDb() {
  const t = { accounts: new Map(), officers: new Map([['officer|1', { upazila: 'godagari' }], ['officer|2', { upazila: 'dhamrai' }]]), apps: new Map(), audit: [], seq: 0 };
  const sql = async (q, p = []) => {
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
  assert.deepEqual(missingConfig({}).sort(), ['AUTH0_AUDIENCE', 'AUTH0_DOMAIN', 'DATABASE_URL', 'RATE_LIMIT_STORE']);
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
  assert.equal(db.t.audit.length, 2); assert.notEqual(db.t.audit[0][9], db.t.audit[1][9]);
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
  assert.equal(db.t.audit.at(-1)[5], 'witness');
});
