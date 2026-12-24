// Seals Agros's audit log into Bitcoin, so that not even Agros can quietly change it afterwards.
//   GET /api/anchor              -> the newest seals, how many entries wait, and the state of each
//   GET /api/anchor?n=3          -> one seal with its proof: the one-line text and the .ots file (base64)
//   GET /api/anchor?mine=1       -> the signed-in account's own log entries, each with its path to a seal
//   GET /api/anchor?op=tick      -> makes the day's seal and asks after earlier ones (Vercel's daily cron; safe to call
//                                   by anyone, since it does at most one round of work every TICK_MIN minutes)
//
// How: every sign-up and every office decision is one entry in agros_audit_log, chained by SHA-256. Once a day the new
// entries' hashes go into a Merkle tree (engine/merkle.js) and only its root is sent to three free OpenTimestamps
// calendars, which put it into a Bitcoin transaction with everyone else's. Hours later the proof is fetched and the
// block's Merkle root is compared with a public block explorer. No wallet, no coin, no fee, and nothing about a person
// leaves the server: a root is a hash of hashes.
//
// What it proves: this log existed, exactly like this, before that block. It does not prove that what someone typed is
// true. Seals say "waiting" until a block is found and compared; they are never shown as done before that.
import { setSecurityHeaders, sendErr, sqlClient } from './_platform.js';
import { readLiveSession, accountReader, sessionSecret, missingAccountsConfig, devAuditLog } from './_accounts.js';
import { isHostedRuntime } from './_runtime.js';
import { seal, proofFor, FIRST_ROOT } from '../src/engine/merkle.js';
import { CALENDARS, readTimestamp, readOts, writeOts, merge, attestations, bitcoinClaims, fromHex, toHex } from '../src/engine/ots.js';

const DAY_MS = 20 * 3600e3; // a little under a day, so a daily cron never just misses
const TICK_MIN = 10;
const BATCH = 5000;
const EXPLORER = 'https://blockstream.info';
const OTS = 'application/vnd.opentimestamps.v1';

export function memoryAnchorStore(logOf) {
  const rows = [];
  let tick = 0;
  return {
    async list(limit = 10) { return rows.slice(-limit).reverse().map((r) => ({ ...r })); },
    async get(n) { return rows.find((r) => r.n === n) ?? null; },
    async insert(r) { if (rows.some((x) => x.n === r.n)) return false; rows.push({ ...r }); return true; },
    async update(n, p) { Object.assign(rows.find((r) => r.n === n), p); },
    async open() { return rows.filter((r) => r.state !== 'bitcoin').map((r) => ({ ...r })); },
    async entries(from, to = Infinity) { return logOf().filter((e) => e.seq >= from && e.seq <= to).slice(0, BATCH).map((e) => ({ seq: e.seq, chain: e.chain_sha256 })); },
    async waiting(from) { return logOf().filter((e) => e.seq >= from).length; },
    async mine(id) { return logOf().filter((e) => e.entity_type === 'account' && e.entity_id === id).map((e) => ({ seq: e.seq, chain: e.chain_sha256, action: e.action, at: e.created_at })); },
    async claimTick(at, ms) { if (at - tick < ms) return false; tick = at; return true; },
  };
}
export function sqlAnchorStore(sql) {
  const row = (r) => r && { ...r, from_seq: Number(r.from_seq), to_seq: Number(r.to_seq) };
  return {
    async list(limit = 10) { return (await sql('SELECT * FROM agros_anchors ORDER BY n DESC LIMIT $1', [limit])).map(row); },
    async get(n) { return row((await sql('SELECT * FROM agros_anchors WHERE n = $1', [n]))[0]) ?? null; },
    async insert(r) {
      return (await sql('INSERT INTO agros_anchors (n, from_seq, to_seq, count, prev_root, top, root, state, created_at) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) ON CONFLICT DO NOTHING RETURNING n',
        [r.n, r.from_seq, r.to_seq, r.count, r.prev_root, r.top, r.root, r.state, r.created_at])).length === 1;
    },
    async update(n, p) {
      const cols = Object.keys(p).filter((c) => ['state', 'ots', 'block_height', 'block_time', 'tried_at'].includes(c));
      await sql(`UPDATE agros_anchors SET ${cols.map((c, i) => `${c} = $${i + 2}`).join(', ')} WHERE n = $1`, [n, ...cols.map((c) => p[c])]);
    },
    async open() { return (await sql("SELECT * FROM agros_anchors WHERE state <> 'bitcoin' ORDER BY n LIMIT 20")).map(row); },
    async entries(from, to = null) {
      // A row can get its number before it is visible; leaving out the last minute keeps a late one from being skipped.
      const rs = to == null
        ? await sql(`SELECT seq, chain_sha256 FROM agros_audit_log WHERE seq >= $1 AND created_at < now() - interval '1 minute' ORDER BY seq LIMIT ${BATCH}`, [from])
        : await sql('SELECT seq, chain_sha256 FROM agros_audit_log WHERE seq BETWEEN $1 AND $2 ORDER BY seq', [from, to]);
      return rs.map((e) => ({ seq: Number(e.seq), chain: e.chain_sha256 }));
    },
    async waiting(from) { return Number((await sql('SELECT count(*)::int AS n FROM agros_audit_log WHERE seq >= $1', [from]))[0]?.n ?? 0); },
    async mine(id) { return (await sql("SELECT seq, chain_sha256, action, created_at FROM agros_audit_log WHERE entity_type = 'account' AND entity_id = $1 ORDER BY seq DESC LIMIT 50", [id])).reverse().map((e) => ({ seq: Number(e.seq), chain: e.chain_sha256, action: e.action, at: e.created_at })); },
    async claimTick(at, ms) {
      return (await sql(`INSERT INTO agros_rate_limits (key, count, window_end) VALUES ('anchor-tick', 1, $1)
        ON CONFLICT (key) DO UPDATE SET count = agros_rate_limits.count + 1, window_end = EXCLUDED.window_end WHERE agros_rate_limits.window_end <= $2 RETURNING key`,
      [new Date(at + ms).toISOString(), new Date(at).toISOString()])).length === 1;
    },
  };
}

const b64 = (b) => Buffer.from(b).toString('base64');
const unb64 = (s) => Uint8Array.from(Buffer.from(s, 'base64'));
const answer = async (r) => { const b = new Uint8Array(await r.arrayBuffer()); if (b.length > 20_000) throw new Error('too long'); return b; };

/** Sends a root to the calendars. One that answers is enough; three make the proof outlive any of them. */
export async function stamp(rootHex, fetchFn = fetch) {
  const digest = fromHex(rootHex);
  const got = await Promise.allSettled(CALENDARS.map(async (c) => {
    const r = await fetchFn(`${c}/digest`, { method: 'POST', body: digest, headers: { accept: OTS, 'content-type': 'application/x-www-form-urlencoded' }, signal: AbortSignal.timeout(10_000) });
    if (!r.ok) throw new Error(`calendar ${r.status}`);
    return readTimestamp(await answer(r), digest);
  }));
  const ok = got.filter((g) => g.status === 'fulfilled').map((g) => g.value);
  return ok.length ? writeOts({ digest, root: ok.reduce((a, b) => merge(a, b)) }) : null;
}

/** Asks the calendars whether the proof reached a block, then compares that block with a public explorer. */
export async function upgrade(otsBytes, fetchFn = fetch) {
  const o = readOts(otsBytes);
  if (!bitcoinClaims(o.root).length) {
    await Promise.allSettled(attestations(o.root).filter((a) => a.kind === 'pending' && a.msg && CALENDARS.includes(a.uri)).map(async (a) => {
      const r = await fetchFn(`${a.uri}/timestamp/${toHex(a.msg)}`, { headers: { accept: OTS }, signal: AbortSignal.timeout(10_000) });
      if (r.ok) merge(a.node, readTimestamp(await answer(r), a.msg));
    }));
  }
  for (const c of bitcoinClaims(o.root).sort((x, y) => x.height - y.height)) {
    const h = await fetchFn(`${EXPLORER}/api/block-height/${c.height}`, { signal: AbortSignal.timeout(10_000) });
    const hash = h.ok ? (await h.text()).trim() : '';
    if (!/^[0-9a-f]{64}$/.test(hash)) continue;
    const b = await fetchFn(`${EXPLORER}/api/block/${hash}`, { signal: AbortSignal.timeout(10_000) });
    const block = b.ok ? await b.json() : null;
    if (block?.merkle_root === c.merkleRoot) return { ots: writeOts(o), block: { height: c.height, time: new Date(block.timestamp * 1000).toISOString() } };
  }
  return { ots: writeOts(o), block: null };
}

export async function runTick({ store, now = () => new Date(), fetchFn = fetch }) {
  const [last] = await store.list(1), out = { sealed: 0, confirmed: 0 };
  if (!last || now() - new Date(last.created_at) >= DAY_MS) {
    const entries = await store.entries((last?.to_seq ?? 0) + 1), s = seal(entries, last?.root ?? FIRST_ROOT);
    if (s && await store.insert({ n: (last?.n ?? 0) + 1, from_seq: entries[0].seq, to_seq: entries.at(-1).seq, count: s.count, prev_root: s.prev, top: s.top, root: s.root, state: 'new', ots: null, block_height: null, block_time: null, created_at: now().toISOString() })) out.sealed = s.count;
  }
  for (const a of await store.open()) {
    try {
      if (a.state === 'new') {
        const ots = await stamp(a.root, fetchFn);
        if (ots) await store.update(a.n, { state: 'waiting', ots: b64(ots), tried_at: now().toISOString() });
      } else {
        const u = await upgrade(unb64(a.ots), fetchFn);
        await store.update(a.n, { ots: b64(u.ots), tried_at: now().toISOString(), ...(u.block ? { state: 'bitcoin', block_height: u.block.height, block_time: u.block.time } : {}) });
        if (u.block) out.confirmed += 1;
      }
    } catch { /* a calendar or the explorer did not answer: the next round tries again */ }
  }
  return out;
}

const pub = (a) => a && ({ n: a.n, count: a.count, from: a.from_seq, to: a.to_seq, prev: a.prev_root, top: a.top, root: a.root, state: a.state, at: a.created_at, height: a.block_height ?? null, blockTime: a.block_time ?? null, blockUrl: a.block_height ? `${EXPLORER}/block-height/${a.block_height}` : null });

let dev = null;
export function makeAnchorHandler({ env = process.env, store: storeIn, accountOf = accountReader(env), now = () => new Date(), fetchFn = fetch } = {}) {
  const live = !missingAccountsConfig(env).length, hosted = isHostedRuntime(env);
  const getStore = () => storeIn ?? (live ? sqlAnchorStore(sqlClient(env.DATABASE_URL)) : hosted ? null : (dev ??= memoryAnchorStore(devAuditLog)));
  return async function handler(req, res) {
    setSecurityHeaders(res);
    res.setHeader('Cache-Control', 'no-store');
    if (req.method !== 'GET') { res.setHeader('Allow', 'GET'); return sendErr(res, 405, 'Method not allowed.'); }
    const store = getStore();
    if (!store) return res.status(200).json({ live: false, anchors: [], waiting: 0 });
    try {
      if (req.query?.op === 'tick') {
        if (!(await store.claimTick(now().getTime(), TICK_MIN * 60e3))) return res.status(200).json({ live: true, skipped: true });
        return res.status(200).json({ live: true, ...(await runTick({ store, now, fetchFn })) });
      }
      if (req.query?.n) {
        const a = await store.get(Math.trunc(Number(req.query.n)) || 0);
        if (!a) return sendErr(res, 404, 'No such seal.', 'এমন সিল নেই।');
        return res.status(200).json({ seal: pub(a), text: `agros-root|${a.count}|${a.prev_root}|${a.top}`, ots: a.ots });
      }
      if (req.query?.mine) {
        const me = await readLiveSession(req, sessionSecret(env), accountOf);
        if (!me) return sendErr(res, 401, 'Not signed in.', 'সাইন ইন করা নেই।');
        const entries = await store.mine(me.id), seals = await store.list(200), out = [], batches = new Map();
        for (const e of entries) {
          const a = seals.find((x) => e.seq >= x.from_seq && e.seq <= x.to_seq);
          if (a && !batches.has(a.n)) batches.set(a.n, await store.entries(a.from_seq, a.to_seq));
          out.push({ ...e, seal: pub(a) ?? null, path: a ? proofFor(batches.get(a.n), e.seq) : null });
        }
        return res.status(200).json({ entries: out });
      }
      const anchors = await store.list(10);
      return res.status(200).json({ live: true, anchors: anchors.map(pub), waiting: await store.waiting((anchors[0]?.to_seq ?? 0) + 1) });
    } catch { return sendErr(res, 503, 'The log cannot be read right now.', 'লগ এখন পড়া যাচ্ছে না।'); }
  };
}
export default makeAnchorHandler();
