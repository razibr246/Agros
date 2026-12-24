import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { makeAnchorHandler, memoryAnchorStore, runTick, upgrade } from './_anchor.js';
import { checkProof } from '../src/engine/merkle.js';
import { CALENDARS, readOts, sha256, toHex, fromHex } from '../src/engine/ots.js';
import { sha256Hex } from '../src/engine/ledgers.js';
import { SignJWT } from 'jose';
import { sessionSecret, passwordMark } from './_accounts.js';

const u8 = (...a) => Uint8Array.from(a.flatMap((x) => (typeof x === 'number' ? [x] : [...x])));
const res = (bytes, status = 200) => ({ ok: status < 400, status, arrayBuffer: async () => bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.length), text: async () => bytes, json: async () => bytes });
const uri = (c) => new TextEncoder().encode(c);
const pending = (c) => u8(0xf0, 1, 7, 0x08, 0x00, fromHex('83dfe30d2ef90c8e'), uri(c).length + 1, uri(c).length, uri(c));
const HASH = 'ab'.repeat(32);

// A small stand-in for the calendars and the explorer: block 900000 holds whatever the calendar committed to.
function world({ ready = false, liar = false, down = [] } = {}) {
  const w = { ready, posted: [], asked: [], root: null };
  w.fetch = async (url, o = {}) => {
    const c = CALENDARS.find((x) => url.startsWith(x));
    if (c && down.includes(c)) throw new Error('down');
    if (c && url.endsWith('/digest')) { w.posted.push(o.body); return res(pending(c)); }
    if (c) {
      w.asked.push(url);
      if (!w.ready) return res(u8(), 404);
      const msg = fromHex(url.split('/').pop());
      w.root = toHex(sha256(u8(msg, 9)).reverse());
      return res(u8(0xf0, 1, 9, 0x08, 0x00, fromHex('0588960d73d71901'), 3, 0xa0, 0xf7, 0x36)); // height 900000
    }
    if (url.endsWith('/block-height/900000')) return res(HASH);
    return res({ merkle_root: liar ? 'cd'.repeat(32) : w.root, timestamp: 1766556000 });
  };
  return w;
}
const logOf = (n) => Array.from({ length: n }, (_, i) => ({ seq: i + 1, entity_type: 'account', entity_id: `AC-${i % 3}`, action: 'signup', created_at: 'x', chain_sha256: sha256Hex(`c${i}`) }));

describe('api/anchor', () => {
  it('seals the log, waits, and says "bitcoin" only after the block was compared', async () => {
    const log = logOf(7), store = memoryAnchorStore(() => log), w = world({ down: [CALENDARS[1]] });
    let t = Date.parse('2026-12-24T00:00:00Z'); const now = () => new Date(t);
    assert.equal((await runTick({ store, now, fetchFn: w.fetch })).sealed, 7);
    let [a] = await store.list();
    assert.equal(a.state, 'waiting', 'one calendar down is not a failure');
    assert.equal(toHex(w.posted[0]), a.root, 'only the root leaves');
    await runTick({ store, now, fetchFn: w.fetch });
    assert.equal((await store.list()).length, 1, 'one seal a day');
    assert.equal((await store.get(1)).state, 'waiting');
    w.ready = true;
    await runTick({ store, now, fetchFn: w.fetch });
    a = await store.get(1);
    assert.deepEqual([a.state, a.block_height], ['bitcoin', 900000]);
    log.push(...logOf(9).slice(7)); t += 864e5;
    await runTick({ store, now, fetchFn: w.fetch });
    const b = await store.get(2);
    assert.deepEqual([b.from_seq, b.to_seq, b.prev_root], [8, 9, a.root], 'each seal covers the one before');
  });
  it('a proof that names a block with another Merkle root is not believed', async () => {
    const store = memoryAnchorStore(() => logOf(2)), w = world({ ready: true, liar: true });
    await runTick({ store, fetchFn: w.fetch }); await runTick({ store, fetchFn: w.fetch });
    assert.equal((await store.get(1)).state, 'waiting');
  });
  it('a proof cannot send the server to an address of its own', async () => {
    const d = sha256(u8(1)), evil = pending('http://169.254.169.254/x'), w = world();
    const head = toHex(u8(0x00, uri('OpenTimestamps'), 0, 0, uri('Proof'), fromHex('00bf89e2e884e89294')));
    await upgrade(u8(fromHex(head), 1, 0x08, d, evil), async (u) => { w.asked.push(u); return res(u8(), 404); });
    assert.deepEqual(w.asked, []);
  });
  it('shows a person their own entries only while the session’s password is still the password', async () => {
    const row = { id: 'AC-1', role: 'farmer', status: 'active', password_hash: 'h' }, h = makeAnchorHandler({ env: {}, store: memoryAnchorStore(() => logOf(4)), accountOf: async (id) => (id === row.id ? row : null) });
    const token = (pv) => new SignJWT({ role: 'farmer', pv }).setProtectedHeader({ alg: 'HS256' }).setSubject('AC-1').setIssuer('agros').setAudience('agros-accounts').setExpirationTime('5m').sign(sessionSecret({}));
    const mine = async (pv) => { const o = {}; await h({ method: 'GET', headers: { authorization: `Bearer ${await token(pv)}` }, query: { mine: '1' } }, { setHeader() {}, status(c) { o.status = c; return this; }, json(b) { o.body = b; return this; } }); return o; };
    const mark = passwordMark(row), r = await mine(mark);
    assert.equal(r.status, 200); assert.ok(r.body.entries.length > 0);
    assert.equal((await mine(undefined)).status, 401);
    row.password_hash = 'changed';
    assert.equal((await mine(mark)).status, 401);
  });
  it('gives out a seal with its text and proof; ticks are rare', async () => {
    const store = memoryAnchorStore(() => logOf(4)), w = world(), h = makeAnchorHandler({ env: {}, store, fetchFn: w.fetch });
    const call = async (query) => { const o = {}; await h({ method: 'GET', headers: {}, query }, { setHeader() {}, status(c) { o.status = c; return this; }, json(b) { o.body = b; return this; } }); return o; };
    assert.equal((await call({})).body.waiting, 4);
    assert.equal((await call({ op: 'tick' })).body.sealed, 4);
    assert.equal((await call({ op: 'tick' })).body.skipped, true);
    const { body } = await call({ n: '1' });
    assert.equal(sha256Hex(body.text), body.seal.root);
    assert.equal(toHex(readOts(Uint8Array.from(Buffer.from(body.ots, 'base64'))).digest), body.seal.root);
    assert.equal((await call({ n: '9' })).status, 404);
    assert.equal((await call({ mine: '1' })).status, 401);
    assert.ok(!checkProof({ seq: 1, chain: 'x' }, [], body.seal));
  });
});
