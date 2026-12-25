import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { SignJWT } from 'jose';
import { passwordMark } from './_accounts.js';
import { makeMemoryHandler, memoryMemoryStore, askSummary } from './_memory.js';

const secret = 'x'.repeat(40), env = { AGROS_SESSION_SECRET: secret }, MARK = passwordMark({ password_hash: 'h' });
const T = Date.parse('2026-12-26T06:00:00Z'), day = 864e5;
const people = { A: 'active', B: 'active', S: 'suspended' };
function world({ summarise = async () => null, rateLimit = async () => ({ ok: true }) } = {}) {
  const store = memoryMemoryStore(), clock = { t: T };
  const h = makeMemoryHandler({ env, store, rateLimit, summarise, now: () => new Date(clock.t), account: async (id) => (people[id] ? { id, role: 'farmer', upazila: 'x', status: people[id], password_hash: 'h' } : null) });
  const call = async (method, as, v) => {
    const out = { setHeader() {}, status(c) { this.statusCode = c; return this; }, json(b) { this.body = b; return this; } };
    const tok = as && await new SignJWT({ role: 'farmer', pv: MARK }).setProtectedHeader({ alg: 'HS256' }).setSubject(as).setIssuer('agros').setAudience('agros-accounts').setIssuedAt().setExpirationTime('1h').sign(new TextEncoder().encode(secret));
    await h({ method, headers: tok ? { authorization: `Bearer ${tok}` } : {}, ...(method === 'GET' ? { query: { role: 'farmer', person: 'RAHIM', ...v } } : { body: { role: 'farmer', person: 'RAHIM', ...v } }) }, out);
    return out;
  };
  return { store, clock, call };
}
const msg = (i, d = 0) => ({ id: `m${i}`, who: i % 2 ? 'bot' : 'user', text: `গোপন কথা ${i}, ফোন 01712345678`, at: new Date(T - d * day).toISOString() });
const chat = (list, more = {}) => ({ id: 'tabc', title: 'আমার গোপন জমি', created: T, updated: T, messages: list, ...more });

describe('api/memory', () => {
  it('needs a live session and shows a chat only to its own account', async () => {
    const { call } = world();
    assert.equal((await call('GET', null)).statusCode, 401);
    assert.equal((await call('GET', 'S')).statusCode, 403);
    assert.equal((await call('POST', 'A', { op: 'save', chat: chat([msg(0), msg(1)]) })).body.n, 2);
    assert.equal((await call('GET', 'A')).body.chats[0].title, 'আমার গোপন জমি');
    assert.deepEqual((await call('GET', 'B')).body.chats, []);
    assert.equal((await call('GET', 'B', { op: 'chat', id: 'tabc' })).statusCode, 404);
    assert.equal((await call('GET', 'A', { person: 'KARIM' })).body.chats.length, 0);
    assert.equal((await call('GET', 'A', { person: '../x' })).statusCode, 400);
  });
  it('keeps words locked and numbers hidden, and a row moved to another account does not open', async () => {
    const { call, store } = world();
    await call('POST', 'A', { op: 'save', chat: chat([msg(0), msg(1)]) });
    assert.doesNotMatch(JSON.stringify([...store.rows.values()]), /গোপন|01712345678/);
    assert.doesNotMatch((await call('GET', 'A', { op: 'chat', id: 'tabc' })).body.chat.messages[0].text, /01712345678/);
    const row = [...store.rows.values()][0]; store.rows.set('B|farmer|RAHIM|tabc', { ...row, account_id: 'B' });
    assert.deepEqual((await call('GET', 'B')).body.chats, []);
  });
  it('joins what two phones send, and refuses a chat that is not one', async () => {
    const { call } = world();
    await call('POST', 'A', { op: 'save', chat: chat([msg(0, 3), msg(1, 3)]) });
    assert.equal((await call('POST', 'A', { op: 'save', chat: chat([msg(1, 3), msg(2, 1)]) })).body.n, 3);
    assert.equal((await call('POST', 'A', { op: 'save', chat: { id: '!', messages: [] } })).statusCode, 400);
    assert.equal((await call('POST', 'A', { op: 'save', chat: chat(Array(201).fill(msg(1))) })).statusCode, 400);
  });
  it('lets the words go after four months and keeps the short summary', async () => {
    const { call, clock } = world({ summarise: async () => 'ব্যক্তি নিজের জমি নিয়ে কথা বলেছেন, কিছু ঠিক হয়নি।' });
    await call('POST', 'A', { op: 'save', chat: chat([0, 1, 2, 3].map((i) => msg(i))) });
    assert.equal((await call('POST', 'A', { op: 'sum', id: 'tabc' })).body.summary.by, 'ai');
    clock.t = T + 120 * day; assert.equal((await call('GET', 'A')).body.chats[0].n, 4);
    clock.t = T + 124 * day;
    const [c] = (await call('GET', 'A')).body.chats;
    assert.equal(c.n, 0); assert.match(c.summary.text, /নিজের জমি/);
    assert.deepEqual((await call('GET', 'A', { op: 'chat', id: 'tabc' })).body.chat.messages, []);
  });
  it('sums up by rule when no AI answers or its numbers were never said', async () => {
    for (const summarise of [async () => null, async () => { throw new Error('x'); }, async () => 'ফলন ৯৮৭ মণ হবে।']) {
      const { call } = world({ summarise });
      await call('POST', 'A', { op: 'save', chat: chat([0, 1, 2, 3].map((i) => msg(i))) });
      const { summary } = (await call('POST', 'A', { op: 'sum', id: 'tabc' })).body;
      assert.equal(summary.by, 'rule'); assert.match(summary.text, /জিজ্ঞেস করেছেন|বলেছেন/);
    }
  });
  it('forgets one chat or all of them, of this account only', async () => {
    const { call } = world();
    for (const a of ['A', 'B']) for (const id of ['tabc', 'tdef']) await call('POST', a, { op: 'save', chat: chat([msg(0)], { id }) });
    await call('POST', 'A', { op: 'forget', id: 'tabc' }); assert.equal((await call('GET', 'A')).body.chats.length, 1);
    await call('POST', 'A', { op: 'forget' }); assert.equal((await call('GET', 'A')).body.chats.length, 0);
    assert.equal((await call('GET', 'B')).body.chats.length, 2);
  });
  it('is closed on a hosted server without a database, and answers a limit with 429', async () => {
    const out = { setHeader() {}, status(c) { this.statusCode = c; return this; }, json(b) { this.body = b; return this; } };
    await makeMemoryHandler({ env: { VERCEL: '1', VERCEL_ENV: 'production' } })({ method: 'GET', headers: {}, query: {} }, out);
    assert.equal(out.statusCode, 503);
    assert.equal((await world({ rateLimit: async () => ({ ok: false, status: 429 }) }).call('GET', 'A')).statusCode, 429);
    assert.equal(typeof askSummary, 'function');
  });
});
