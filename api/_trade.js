// FosolSetu desk records: a signed-in account's own co-op lots, cold stores, truck trips, escrows and sale lots.
//   GET  /api/trade                       -> { records: [...] } the caller's own records (all kinds)
//   GET  /api/trade?kind=pool             -> the caller's own records of one kind
//   POST /api/trade { op: 'save', kind, id?, data }   create or update one of the caller's records
//   POST /api/trade { op: 'delete', id }               delete one of the caller's records
// The owner always comes from the verified session cookie (api/_accounts.js readSession), never from the body; a
// record can be read, changed or deleted only by the account that made it. The account must be active (checked by its
// upazila office), its role must be allowed that kind (engine/deskRecords.js KIND_ROLES), and the data must pass the
// engine's shape check. Hosted without a database or a session secret: 503 (fail closed), as for accounts.
import { parseBody } from './_body.js';
import { isHostedRuntime } from './_runtime.js';
import { sqlClient, setSecurityHeaders, sendErr } from './_platform.js';
import { readSession, sessionSecret, missingAccountsConfig, devAccountStatus } from './_accounts.js';
import { validateRecord, canKeep, newRecordId, RECORD_ID, KINDS, LIMITS } from '../src/engine/deskRecords.js';

// statusOf(accountId) -> the account's status; in dev it reads the accounts handler's memory store.
export function memoryTradeStore(statusOf = async () => null) {
  const rows = new Map();
  return {
    kind: 'dev-memory',
    async accountStatus(id) { return statusOf(id); },
    async list(owner, kind) { return [...rows.values()].filter((r) => r.owner_id === owner && (!kind || r.kind === kind)).sort((a, b) => String(b.updated_at).localeCompare(String(a.updated_at))); },
    async get(id) { return rows.get(id) ?? null; },
    async count(owner, kind) { return [...rows.values()].filter((r) => r.owner_id === owner && r.kind === kind).length; },
    async upsert(r) { rows.set(r.id, { ...rows.get(r.id), ...r }); return rows.get(r.id); },
    async remove(id, owner) { const r = rows.get(id); if (!r || r.owner_id !== owner) return false; rows.delete(id); return true; },
  };
}

export function sqlTradeStore(sql) {
  const row = (r) => (r ? { ...r, data: typeof r.data === 'string' ? JSON.parse(r.data) : r.data } : null);
  return {
    kind: 'live',
    async accountStatus(id) { const [r] = await sql('SELECT status FROM agros_accounts WHERE id = $1', [id]); return r?.status ?? null; },
    async list(owner, kind) {
      const rs = kind
        ? await sql('SELECT * FROM agros_desk_records WHERE owner_id = $1 AND kind = $2 ORDER BY updated_at DESC LIMIT 500', [owner, kind])
        : await sql('SELECT * FROM agros_desk_records WHERE owner_id = $1 ORDER BY updated_at DESC LIMIT 500', [owner]);
      return rs.map(row);
    },
    async get(id) { const [r] = await sql('SELECT * FROM agros_desk_records WHERE id = $1', [id]); return row(r); },
    async count(owner, kind) { const [r] = await sql('SELECT count(*)::int AS n FROM agros_desk_records WHERE owner_id = $1 AND kind = $2', [owner, kind]); return Number(r?.n ?? 0); },
    async upsert(r) {
      // The WHERE on the update keeps another account's row untouched even if an id were guessed.
      const [out] = await sql(
        `INSERT INTO agros_desk_records (id, owner_id, kind, data, created_at, updated_at) VALUES ($1,$2,$3,$4::jsonb,$5,$5)
         ON CONFLICT (id) DO UPDATE SET data = EXCLUDED.data, updated_at = EXCLUDED.updated_at
         WHERE agros_desk_records.owner_id = EXCLUDED.owner_id AND agros_desk_records.kind = EXCLUDED.kind RETURNING *`,
        [r.id, r.owner_id, r.kind, JSON.stringify(r.data), r.updated_at],
      );
      return row(out);
    },
    async remove(id, owner) { const rs = await sql('DELETE FROM agros_desk_records WHERE id = $1 AND owner_id = $2 RETURNING id', [id, owner]); return rs.length === 1; },
  };
}

const pub = (r) => ({ id: r.id, kind: r.kind, data: r.data, createdAt: r.created_at, updatedAt: r.updated_at });
let devStore = null;

export function makeTradeHandler({ env = process.env, store: storeIn, now = () => new Date() } = {}) {
  const hosted = isHostedRuntime(env);
  const missing = missingAccountsConfig(env);
  const secret = sessionSecret(env);
  const mode = storeIn ? storeIn.kind : !missing.length ? 'live' : hosted ? 'off' : 'dev-memory';
  const getStore = () => storeIn ?? (mode === 'live' ? sqlTradeStore(sqlClient(env.DATABASE_URL)) : mode === 'dev-memory' ? (devStore ??= memoryTradeStore(devAccountStatus)) : null);

  return async function handler(req, res) {
    setSecurityHeaders(res);
    res.setHeader('Cache-Control', 'no-store');
    const store = getStore();
    if (!store || !secret) return sendErr(res, 503, 'Desk records are not live on this server yet.', 'ডেস্কের রেকর্ড এখনো লাইভ নয়।');
    const me = await readSession(req, secret);
    if (!me) return sendErr(res, 401, 'Not signed in.', 'সাইন ইন করা নেই।');

    if (req.method === 'GET') {
      const kind = req.query?.kind ? String(req.query.kind) : null;
      if (kind && !KINDS[kind]) return sendErr(res, 400, 'Unknown kind.');
      return res.status(200).json({ records: (await store.list(me.id, kind)).map(pub) });
    }
    if (req.method !== 'POST') { res.setHeader('Allow', 'GET, POST'); return sendErr(res, 405, 'Method not allowed.'); }

    const parsed = parseBody(req.body);
    if (!parsed.ok || typeof parsed.value !== 'object' || parsed.value === null || Array.isArray(parsed.value)) return sendErr(res, 400, 'Bad request.');
    const body = parsed.value;
    if (JSON.stringify(body).length > LIMITS.bytes + 2048) return sendErr(res, 413, 'Request too large.');
    const op = String(body.op ?? '');

    // Writes need an account the office has checked; it is read from the store, so a suspension takes effect at once.
    const status = await store.accountStatus(me.id);
    if (status !== 'active') return sendErr(res, 403, 'Your account is waiting for, or was stopped by, the upazila office.', 'আপনার অ্যাকাউন্ট উপজেলা অফিসের যাচাইয়ের অপেক্ষায়, বা বন্ধ।');

    if (op === 'delete') {
      const id = String(body.id ?? '');
      if (!RECORD_ID.test(id)) return sendErr(res, 400, 'Bad record id.');
      return (await store.remove(id, me.id)) ? res.status(200).json({ ok: true }) : sendErr(res, 404, 'No such record of yours.', 'আপনার এমন রেকর্ড নেই।');
    }
    if (op !== 'save') return sendErr(res, 400, 'Unknown operation.');

    const kind = String(body.kind ?? '');
    if (!canKeep(me.role, kind)) return sendErr(res, 403, 'Your role does not keep this kind of record.', 'আপনার ধরনের অ্যাকাউন্টে এই রেকর্ড রাখা যায় না।');
    const v = validateRecord(kind, body.data);
    if (!v.ok) return res.status(422).json({ error: { en: 'Some details need fixing.', bn: 'কিছু তথ্য ঠিক করতে হবে।' }, fields: v.errors });
    const at = now().toISOString();
    let id = body.id ? String(body.id) : null;
    if (id) {
      if (!RECORD_ID.test(id) || !id.startsWith(`${kind}-`)) return sendErr(res, 400, 'Bad record id.');
      const cur = await store.get(id);
      if (cur && cur.owner_id !== me.id) return sendErr(res, 404, 'No such record of yours.', 'আপনার এমন রেকর্ড নেই।');
      if (!cur && (await store.count(me.id, kind)) >= LIMITS.perKind) return sendErr(res, 409, 'Too many records of this kind; delete old ones first.', 'এই ধরনের রেকর্ড অনেক বেশি; আগে পুরনো মুছুন।');
    } else {
      if ((await store.count(me.id, kind)) >= LIMITS.perKind) return sendErr(res, 409, 'Too many records of this kind; delete old ones first.', 'এই ধরনের রেকর্ড অনেক বেশি; আগে পুরনো মুছুন।');
      id = newRecordId(kind);
    }
    const saved = await store.upsert({ id, owner_id: me.id, kind, data: v.value, created_at: at, updated_at: at });
    if (!saved || saved.owner_id !== me.id) return sendErr(res, 404, 'No such record of yours.', 'আপনার এমন রেকর্ড নেই।');
    return res.status(200).json({ record: pub(saved) });
  };
}

export default makeTradeHandler();
