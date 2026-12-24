// Requests and messages between two accounts (rules: src/engine/connect.js).
//   GET  /api/connect                         my requests, both directions, newest first, with an unread count
//   GET  /api/connect?op=find&role=driver&q=  active accounts of one kind, my own upazila first (no phone numbers)
//   GET  /api/connect?op=count&since=ISO      how many of my requests have news, and what waits for me on the bazar board
//   GET  /api/connect?op=thread&id=cr-...     one request with its messages; opening it marks them read
//   POST /api/connect { op: 'send', toId, kind, details }
//   POST /api/connect { op: 'answer', id, action, priceBdt, seenPrice }
//   POST /api/connect { op: 'write', id, text }
// Who is asking comes only from the signed session cookie, and that account's row is read again on every call. A
// request belongs to exactly two accounts: anyone else gets "no such request". Phone numbers leave the server only
// after both sides agreed. Another account is named by its random `public_id`, never by its AC- id: that one is a plain hash of
// role + phone, so trying every number would give the phone away. An agreement goes into the audit log that is sealed on Bitcoin (api/_anchor.js).
import { randomBytes } from 'node:crypto';
import { parseBody } from './_body.js';
import { isHostedRuntime } from './_runtime.js';
import { sqlClient, setSecurityHeaders, sendErr, appendAuditLog } from './_platform.js';
import { readLiveSession, sessionSecret, missingAccountsConfig, dbRateLimit, devAccountGet, devAccounts } from './_accounts.js';
import { KINDS, LIMITS, OPEN, receivers, validateRequest, answer, actionsFor, sideOf, canWrite, readMessage, phoneFor } from '../src/engine/connect.js';

const ID = /^cr-[A-Za-z0-9_-]{16}$/;
const HANDLE = /^p-[0-9a-f]{32}$/;
const rid = () => `cr-${randomBytes(12).toString('base64url')}`;
const iso = (v) => (v instanceof Date ? v.toISOString() : v);
const district = (upz) => String(upz ?? '').split('-')[0];
const todayDhaka = (d) => new Date(d.getTime() + 6 * 3600e3).toISOString().slice(0, 10);
const toReq = (r) => r && ({ id: r.id, kind: r.kind, status: r.status, fromId: r.from_id, toId: r.to_id, details: typeof r.details === 'string' ? JSON.parse(r.details) : r.details, priceBdt: r.price_bdt == null ? null : Number(r.price_bdt), createdAt: iso(r.created_at), updatedAt: iso(r.updated_at) });

export function memoryConnectStore({ account = async () => null, accounts = async () => [] } = {}) {
  const reqs = new Map(), msgs = [];
  return {
    kind: 'dev-memory', account,
    async byHandle(h) { return (await accounts()).find((a) => a.public_id === h) ?? null; },
    async find(role, upz, { q = '', own = false } = {}) { return (await accounts()).filter((a) => a.role === role && a.status === 'active' && (!own || a.upazila === upz) && a.name.toLowerCase().includes(q.toLowerCase())); },
    async count(id) { return { requests: [...reqs.values()].filter((r) => (r.from_id === id && r.updated_at > r.from_read) || (r.to_id === id && r.updated_at > r.to_read)).length, offers: 0, answers: 0 }; },
    async mine(id) { return [...reqs.values()].filter((r) => r.from_id === id || r.to_id === id).sort((a, b) => String(b.updated_at).localeCompare(String(a.updated_at))).map((r) => ({ ...r, unread: msgs.filter((m) => m.request_id === r.id && m.by_id !== id && m.at > (r.from_id === id ? r.from_read : r.to_read)).length })); },
    async get(id) { return reqs.get(id) ?? null; },
    async openOut(from, to) { return [...reqs.values()].filter((r) => r.from_id === from && (!to || r.to_id === to) && OPEN.has(r.status)).length; },
    async insert(r) { reqs.set(r.id, { ...r, from_read: r.created_at, to_read: '' }); return reqs.get(r.id); },
    async update(id, p, was) { const r = reqs.get(id); if (!r || r.status !== was.status || (r.price_bdt ?? null) !== (was.price_bdt ?? null)) return null; reqs.set(id, { ...r, ...p }); return reqs.get(id); },
    async read(id, side, at) { reqs.get(id)[`${side}_read`] = at; },
    async messages(id) { return msgs.filter((m) => m.request_id === id).slice(-LIMITS.messages); },
    async write(m) { msgs.push({ ...m }); reqs.get(m.request_id).updated_at = m.at; },
    async audit() {},
  };
}
export function sqlConnectStore(sql) {
  const one = async (q, p) => (await sql(q, p))[0] ?? null;
  return {
    kind: 'live',
    account: (id) => one('SELECT * FROM agros_accounts WHERE id = $1', [id]),
    byHandle: (h) => one('SELECT * FROM agros_accounts WHERE public_id = $1', [h]),
    find: (role, upz, { q = '', own = false } = {}) => sql("SELECT id, public_id, name, role, upazila, details FROM agros_accounts WHERE role = $1 AND status = 'active' AND (NOT $4::boolean OR upazila = $2) AND position(lower($5) in lower(name || ' ' || coalesce(details->>'orgName', '') || ' ' || coalesce(details->>'businessName', ''))) > 0 ORDER BY (upazila = $2) DESC, (split_part(upazila, '-', 1) = $3) DESC, created_at LIMIT 40", [role, upz, district(upz), own, q]),
    // News = changed since this side last opened it; its own changes count as seen. The board: offers waiting for me, answers since I looked.
    count: (id, since) => one(`SELECT
      (SELECT count(*)::int FROM agros_requests WHERE (from_id = $1 AND updated_at > from_read) OR (to_id = $1 AND updated_at > to_read)) AS requests,
      (SELECT count(*)::int FROM agros_bazar_offers o JOIN agros_bazar_posts p ON p.id = o.post_id WHERE p.owner_id = $1 AND p.status = 'open' AND o.status = 'pending') AS offers,
      (SELECT count(*)::int FROM agros_bazar_offers WHERE buyer_id = $1 AND status IN ('accepted','declined') AND answered_at > $2) AS answers`, [id, since]),
    mine: (id) => sql(`SELECT r.*, (SELECT count(*)::int FROM agros_request_messages m WHERE m.request_id = r.id AND m.by_id <> $1 AND m.at > CASE WHEN r.from_id = $1 THEN r.from_read ELSE r.to_read END) AS unread
      FROM agros_requests r WHERE r.from_id = $1 OR r.to_id = $1 ORDER BY r.updated_at DESC LIMIT 100`, [id]),
    get: (id) => one('SELECT * FROM agros_requests WHERE id = $1', [id]),
    async openOut(from, to) { return Number((await one("SELECT count(*)::int n FROM agros_requests WHERE from_id = $1 AND ($2::text IS NULL OR to_id = $2) AND status IN ('sent','offered','accepted')", [from, to ?? null]))?.n ?? 0); },
    insert: (r) => one('INSERT INTO agros_requests (id, kind, status, from_id, to_id, details, created_at, updated_at, from_read) VALUES ($1,$2,$3,$4,$5,$6::jsonb,$7,$7,$7) RETURNING *', [r.id, r.kind, r.status, r.from_id, r.to_id, JSON.stringify(r.details), r.created_at]),
    // Saved only if nobody changed the request since it was read, so two taps can never both win.
    update: (id, p, was) => one('UPDATE agros_requests SET status = $2, price_bdt = $3, updated_at = $4 WHERE id = $1 AND status = $5 AND price_bdt IS NOT DISTINCT FROM $6 RETURNING *', [id, p.status, p.price_bdt ?? null, p.updated_at, was.status, was.price_bdt ?? null]),
    read: (id, side, at) => sql(`UPDATE agros_requests SET ${side === 'from' ? 'from_read' : 'to_read'} = $2 WHERE id = $1`, [id, at]),
    messages: async (id) => (await sql(`SELECT by_id, text, at FROM agros_request_messages WHERE request_id = $1 ORDER BY at DESC LIMIT ${LIMITS.messages}`, [id])).reverse(),
    async write(m) { await sql('INSERT INTO agros_request_messages (request_id, by_id, text, at) VALUES ($1,$2,$3,$4)', [m.request_id, m.by_id, m.text, m.at]); await sql('UPDATE agros_requests SET updated_at = $2 WHERE id = $1', [m.request_id, m.at]); },
    audit: (e) => appendAuditLog(sql, e),
  };
}

let devStore = null;
export const devRequestGet = async (id) => (devStore ? devStore.get(id) : null); // the live trip map (api/_track.js) reads the same rows in dev
const defaultLimit = dbRateLimit((env) => sqlClient(env.DATABASE_URL));
const SAY = {
  E_STATE: ['This request has changed. Open it again.', 'অনুরোধটি এর মধ্যে বদলে গেছে। আবার খুলে দেখুন।'], E_PRICE: ['Give the price in whole taka.', 'পুরো টাকায় দাম দিন।'],
  E_PRICE_CHANGED: ['The price has changed. Look at the new one first.', 'দর বদলে গেছে। আগে নতুন দর দেখুন।'],
};

export function makeConnectHandler({ env = process.env, store: storeIn, rateLimit = defaultLimit, now = () => new Date() } = {}) {
  const secret = sessionSecret(env), missing = missingAccountsConfig(env);
  const mode = storeIn ? storeIn.kind : !missing.length ? 'live' : isHostedRuntime(env) ? 'off' : 'dev-memory';
  const getStore = () => storeIn ?? (mode === 'live' ? sqlConnectStore(sqlClient(env.DATABASE_URL)) : mode === 'dev-memory' ? (devStore ??= memoryConnectStore({ account: devAccountGet, accounts: devAccounts })) : null);
  const det = (a) => (typeof a?.details === 'string' ? JSON.parse(a.details) : a?.details ?? {});
  // What one account may see of another: who they are and where, never a number.
  const card = (a) => { const d = det(a); return a && { id: a.public_id, role: a.role, name: a.name, business: d.businessName ?? d.orgName ?? null, upazila: a.upazila, union: a.role === 'farmer' ? null : d.profile?.union ?? null, capacityT: d.capacityT ?? null, sells: d.sells ?? null, memberCode: d.memberCode ?? null, ...(d.sample ? { sample: true } : {}) }; };

  return async function handler(req, res) {
    setSecurityHeaders(res);
    res.setHeader('Cache-Control', 'no-store');
    const store = getStore();
    if (!store || !secret) return sendErr(res, 503, 'This is not live on this server yet.', 'এই সার্ভারে এটি এখনো চালু নয়।');
    const me = (await readLiveSession(req, secret, store.account))?.row;
    if (!me) return sendErr(res, 401, 'Sign in first.', 'আগে সাইন ইন করুন।');
    if (me.status !== 'active') return sendErr(res, 403, 'This opens once the office has opened your account.', 'অফিস অ্যাকাউন্ট চালু করলে এটি খুলবে।');
    const limited = async (scope, limit, windowSeconds) => {
      const r = await rateLimit(req, { scope, limit, windowSeconds, who: me.id }, env);
      if (r.ok) return false;
      if (r.retryAfter) res.setHeader('Retry-After', String(r.retryAfter));
      sendErr(res, r.status ?? 503, 'Too many tries. Wait a little and try again.', 'অনেকবার চেষ্টা হয়েছে। একটু পরে আবার চেষ্টা করুন।');
      return true;
    };
    const show = async (row) => {
      const r = toReq(row), side = sideOf(r, me.id), other = await store.account(side === 'from' ? r.toId : r.fromId);
      return { ...r, fromId: undefined, toId: undefined, side, other: card(other), otherPhone: phoneFor(r, other?.phone), actions: actionsFor(r, side), canWrite: canWrite(r), unread: Number(row.unread ?? 0), fresh: new Date(row.updated_at) > new Date((side === 'from' ? row.from_read : row.to_read) || 0) };
    };
    const own = async (id) => { const row = ID.test(String(id ?? '')) ? await store.get(id) : null; return row && sideOf(toReq(row), me.id) ? row : null; };
    const gone = () => sendErr(res, 404, 'No such request.', 'এমন অনুরোধ নেই।');
    const at = now().toISOString();

    if (req.method === 'GET') {
      const q = req.query ?? {};
      if (q.op === 'find') {
        const role = String(q.role ?? '');
        const kinds = Object.keys(KINDS).filter((k) => receivers(k).includes(role) && KINDS[k].from.includes(me.role));
        if (!kinds.length) return sendErr(res, 400, 'Unknown kind.', 'এই ধরনটি নেই।');
        const rows = (await store.find(role, me.upazila, { q: String(q.q ?? '').trim().slice(0, 60), own: kinds.every((k) => KINDS[k].sameUpazila) })).filter((a) => a.id !== me.id);
        const near = (a) => (a.upazila === me.upazila ? 0 : district(a.upazila) === district(me.upazila) ? 1 : 2);
        return res.status(200).json({ people: rows.map(card).sort((a, b) => near(a) - near(b)) });
      }
      if (q.op === 'count') {
        const t = Date.parse(String(q.since ?? ''));
        const c = await store.count(me.id, new Date(Number.isFinite(t) ? t : 0).toISOString());
        return res.status(200).json({ requests: Number(c?.requests ?? 0), offers: Number(c?.offers ?? 0), answers: Number(c?.answers ?? 0) });
      }
      if (q.op === 'thread') {
        const row = await own(q.id);
        if (!row) return gone();
        const side = sideOf(toReq(row), me.id);
        const messages = (await store.messages(row.id)).map((m) => ({ mine: m.by_id === me.id, text: m.text, at: iso(m.at) }));
        await store.read(row.id, side, at);
        return res.status(200).json({ request: await show(row), messages });
      }
      const rows = await store.mine(me.id);
      return res.status(200).json({ requests: await Promise.all(rows.map(show)) });
    }
    if (req.method !== 'POST') { res.setHeader('Allow', 'GET, POST'); return sendErr(res, 405, 'Method not allowed.'); }
    const parsed = parseBody(req.body), body = parsed.value;
    if (!parsed.ok || !body || typeof body !== 'object' || Array.isArray(body) || JSON.stringify(body).length > 8192) return sendErr(res, 400, 'Bad request.');

    if (body.op === 'send') {
      if (await limited('connect-send', me.role === 'officer' ? 200 : 30, 3600)) return undefined;
      const v = validateRequest(body, { fromRole: me.role, today: todayDhaka(now()) });
      if (!v.ok) return res.status(422).json({ error: { en: 'Some details need fixing.', bn: 'কিছু তথ্য ঠিক করতে হবে।' }, fields: v.errors });
      const to = HANDLE.test(String(body.toId ?? '')) ? await store.byHandle(body.toId) : null;
      if (!to || to.id === me.id || to.status !== 'active' || !receivers(v.value.kind).includes(to.role) || (KINDS[v.value.kind].sameUpazila && to.upazila !== me.upazila)) return sendErr(res, 404, 'That account cannot take this request.', 'এই অ্যাকাউন্টে অনুরোধ পাঠানো যাবে না।');
      if (await store.openOut(me.id) >= (me.role === 'officer' ? LIMITS.openOutOffice : LIMITS.openOut) || await store.openOut(me.id, to.id) >= LIMITS.sameReceiver) return sendErr(res, 409, 'You have many open requests. Finish or cancel some first.', 'অনেক অনুরোধ খোলা আছে। আগে কয়েকটি শেষ বা বাতিল করুন।');
      const row = await store.insert({ id: rid(), kind: v.value.kind, status: 'sent', from_id: me.id, to_id: to.id, details: v.value.details, price_bdt: null, created_at: at, updated_at: at });
      if (!row) return sendErr(res, 503, 'It was not saved. Try again.', 'সেভ হয়নি। আবার চেষ্টা করুন।');
      return res.status(201).json({ request: await show(row) });
    }
    if (body.op === 'answer') {
      if (await limited('connect-answer', 120, 3600)) return undefined;
      const row = await own(body.id);
      if (!row) return gone();
      const r = toReq(row), side = sideOf(r, me.id), a = answer(r, side, String(body.action ?? ''), body);
      const saved = a.error ? null : await store.update(r.id, { status: a.patch.status, price_bdt: a.patch.priceBdt ?? row.price_bdt ?? null, updated_at: at }, row);
      if (!saved) { const [en, bn] = SAY[a.error ?? 'E_STATE']; return sendErr(res, a.error === 'E_PRICE' ? 422 : 409, en, bn); }
      await store.read(r.id, side, at); // my own answer is not news to me
      saved[`${side}_read`] = at;
      if (['accepted', 'done'].includes(saved.status)) await store.audit({ entityType: 'request', entityId: r.id, actorSub: me.id, actorRole: me.role, action: saved.status === 'done' ? 'request_done' : 'request_agreed', payload: { kind: r.kind, details: r.details, priceBdt: r.priceBdt, at } });
      return res.status(200).json({ request: await show(saved) });
    }
    if (body.op === 'write') {
      if (await limited('connect-write', 200, 3600)) return undefined;
      const row = await own(body.id), text = readMessage(body.text);
      if (!row) return gone();
      if (!text) return sendErr(res, 422, 'Write something first.', 'আগে কিছু লিখুন।');
      if (!canWrite(toReq(row))) return sendErr(res, 409, 'This request is closed.', 'এই অনুরোধ বন্ধ হয়ে গেছে।');
      await store.write({ request_id: row.id, by_id: me.id, text, at });
      await store.read(row.id, sideOf(toReq(row), me.id), at);
      return res.status(201).json({ ok: true, at });
    }
    return sendErr(res, 400, 'Unknown operation.');
  };
}
export default makeConnectHandler();
