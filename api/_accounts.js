// Accounts API: sign up with a mobile number and a password, sign in, and the upazila office's approval queue.
//   GET  /api/accounts?health=1              -> { mode: 'live' | 'dev-memory' | 'off', missing }
//   GET  /api/accounts                        -> the signed-in account (public fields only)
//   GET  /api/accounts?op=queue               -> accounts waiting in the reviewer's upazila (officer / admin)
//   POST /api/accounts { op: 'signup' | 'login' | 'logout' | 'review' }
//
// Security, in short:
// - Passwords: scrypt (N=2^15, r=8, p=1, 16-byte salt, 64-byte key), parameters stored with the hash so they can be
//   raised later; compared in constant time. A sign-in for an unknown number still runs scrypt, so timing does not say
//   which numbers have accounts, and the error never says which part was wrong.
// - Lockout: 5 wrong passwords lock that account for 15 minutes (kept on the account row), on top of a per-IP limit.
// - Sessions: an HS256 JWT (jose) signed with AGROS_SESSION_SECRET (32+ characters), 12 hours, in an HttpOnly,
//   SameSite=Strict cookie (Secure when hosted). Identity always comes from the verified cookie, never from the body.
// - Officers and admins cannot sign up here (engine/accounts.js); they are created by the database owner.
// - Hosted without a database or a session secret: every call answers 503 (fail closed). Local development without
//   them keeps accounts in memory, labelled dev-memory, and they vanish on restart.
// - Every sign-up and every review goes into the hash-chained audit log; no password, hash, phone or NID goes in it.
import { scrypt as scryptCb, randomBytes, timingSafeEqual } from 'node:crypto';
import { SignJWT, jwtVerify } from 'jose';
import { parseBody } from './_body.js';
import { consumeRateLimit, clientIp } from './_rateLimit.js';
import { isHostedRuntime } from './_runtime.js';
import { sqlClient, appendAuditLog, setSecurityHeaders, sendErr, sha256Hex } from './_platform.js';
import { validateSignup, accountId, ROLES, canReview, publicAccount, reviewAccount, passwordCheck, normalisePhone } from '../src/engine/accounts.js';
import { memberCode, nextSerial } from '../src/engine/memberCode.js';
import { canonicalUpazila, knownUpazila } from '../src/engine/upazilaIds.js';

const SCRYPT = { N: 2 ** 15, r: 8, p: 1, keyLen: 64, maxmem: 64 * 1024 * 1024 };
const SESSION_H = 12;
const LOCK_AFTER = 5;
const LOCK_MIN = 15;
const COOKIE = 'agros_session';

const scrypt = (pw, salt, { N, r, p, keyLen }) => new Promise((ok, no) => scryptCb(pw, salt, keyLen, { N, r, p, maxmem: SCRYPT.maxmem }, (e, k) => (e ? no(e) : ok(k))));

export async function hashPassword(pw) {
  const salt = randomBytes(16);
  const key = await scrypt(String(pw).normalize('NFKC'), salt, SCRYPT);
  return `scrypt$${SCRYPT.N}$${SCRYPT.r}$${SCRYPT.p}$${salt.toString('base64')}$${key.toString('base64')}`;
}
const DUMMY_HASH = `scrypt$${SCRYPT.N}$8$1$${Buffer.alloc(16).toString('base64')}$${Buffer.alloc(64).toString('base64')}`;
export async function verifyPassword(pw, stored) {
  const parts = String(stored ?? '').split('$');
  if (parts.length !== 6 || parts[0] !== 'scrypt') return false;
  const [, N, r, p, saltB64, keyB64] = parts;
  const want = Buffer.from(keyB64, 'base64');
  const got = await scrypt(String(pw).normalize('NFKC'), Buffer.from(saltB64, 'base64'), { N: Number(N), r: Number(r), p: Number(p), keyLen: want.length });
  return got.length === want.length && timingSafeEqual(got, want);
}

export function missingAccountsConfig(env = process.env) {
  const missing = [];
  if (!env.DATABASE_URL) missing.push('DATABASE_URL');
  if (!env.AGROS_SESSION_SECRET || env.AGROS_SESSION_SECRET.length < 32) missing.push('AGROS_SESSION_SECRET (32+ characters)');
  return missing;
}

// ---- Stores ---------------------------------------------------------------------------------------------------------
// Both stores keep the same row shape: { id, role, name, phone, upazila, nid, details, status, password_hash,
// failed_count, locked_until, created_at, reviewed_by, review_note, reviewed_at }.
export function memoryStore() {
  const rows = new Map();
  return {
    kind: 'dev-memory',
    async get(id) { return rows.get(id) ?? null; },
    async insert(row) { if (rows.has(row.id)) return false; rows.set(row.id, { ...row }); return true; },
    async update(id, patch) { const r = rows.get(id); if (!r) return null; const n = { ...r, ...patch }; rows.set(id, n); return n; },
    async codes(upazila, role) { return [...rows.values()].filter((r) => r.upazila === upazila && r.role === role).map((r) => r.details?.memberCode); },
    async pending(upazila) { return [...rows.values()].filter((r) => r.status === 'pending' && (!upazila || r.upazila === upazila)).sort((a, b) => String(a.created_at).localeCompare(String(b.created_at))); },
    async audit() {},
  };
}

export function sqlStore(sql) {
  const json = (v, d) => (typeof v === 'string' ? JSON.parse(v) : v ?? d);
  const row = (r) => (r ? { ...r, details: json(r.details, {}), payout: json(r.payout, null) } : null);
  return {
    kind: 'live',
    async get(id) { const [r] = await sql('SELECT * FROM agros_accounts WHERE id = $1', [id]); return row(r); },
    async insert(r) {
      const out = await sql(
        `INSERT INTO agros_accounts (id, role, name, phone, upazila, nid, details, payout, status, password_hash, failed_count, locked_until, created_at)
         VALUES ($1,$2,$3,$4,$5,$6,$7::jsonb,$8::jsonb,$9,$10,0,NULL,$11) ON CONFLICT (id) DO NOTHING RETURNING id`,
        [r.id, r.role, r.name, r.phone, r.upazila, r.nid, JSON.stringify(r.details ?? {}), r.payout ? JSON.stringify(r.payout) : null, r.status, r.password_hash, r.created_at],
      );
      return out.length === 1;
    },
    async update(id, p) {
      const cols = Object.keys(p);
      const sets = cols.map((c, i) => `${c} = $${i + 2}`).join(', ');
      const [r] = await sql(`UPDATE agros_accounts SET ${sets} WHERE id = $1 RETURNING *`, [id, ...cols.map((c) => p[c])]);
      return row(r);
    },
    async codes(upazila, role) {
      const rs = await sql("SELECT details->>'memberCode' AS code FROM agros_accounts WHERE upazila = $1 AND role = $2", [upazila, role]);
      return rs.map((r) => r.code);
    },
    async pending(upazila) {
      const rs = upazila
        ? await sql("SELECT * FROM agros_accounts WHERE status = 'pending' AND upazila = $1 ORDER BY created_at LIMIT 200", [upazila])
        : await sql("SELECT * FROM agros_accounts WHERE status = 'pending' ORDER BY created_at LIMIT 200");
      return rs.map(row);
    },
    async audit(entry) { await appendAuditLog(sql, entry); },
  };
}

// Only these columns may ever be updated by the handler (the SQL store builds its SET list from the patch keys).
const UPDATABLE = new Set(['status', 'failed_count', 'locked_until', 'reviewed_by', 'review_note', 'reviewed_at', 'password_hash']);
const safePatch = (p) => Object.fromEntries(Object.entries(p).filter(([k]) => UPDATABLE.has(k)));

// Profile, verification flags and the member code live inside the details jsonb (no schema change needed).
const toAccount = (r) => r && ({ id: r.id, role: r.role, name: r.name, phone: r.phone, upazila: r.upazila, nid: r.nid, details: Object.fromEntries(Object.entries(r.details ?? {}).filter(([k]) => !['profile', 'verified', 'memberCode'].includes(k))), profile: r.details?.profile ?? null, verified: r.details?.verified ?? null, memberCode: r.details?.memberCode ?? null, payout: r.payout ?? null, status: r.status, createdAt: r.created_at, reviewedBy: r.reviewed_by ?? null, reviewNote: r.review_note ?? null });

function cookieOf(req) {
  const raw = String(req.headers?.cookie ?? '');
  for (const part of raw.split(';')) {
    const [k, ...v] = part.trim().split('=');
    if (k === COOKIE) return decodeURIComponent(v.join('='));
  }
  return null;
}

// Shared with the other signed-in endpoints (api/_trade.js): the session secret and the verified session.
export function sessionSecret(env = process.env) {
  const raw = env.AGROS_SESSION_SECRET && env.AGROS_SESSION_SECRET.length >= 32 ? env.AGROS_SESSION_SECRET : (!isHostedRuntime(env) ? 'dev-only-session-secret-not-for-production-use' : null);
  return raw ? new TextEncoder().encode(raw) : null;
}
export async function readSession(req, secret) {
  const tok = cookieOf(req) ?? (String(req.headers?.authorization ?? '').startsWith('Bearer ') ? req.headers.authorization.slice(7) : null);
  if (!tok || !secret) return null;
  try {
    const { payload } = await jwtVerify(tok, secret, { issuer: 'agros', audience: 'agros-accounts', algorithms: ['HS256'] });
    return { id: payload.sub, role: payload.role, upazila: payload.upz };
  } catch { return null; }
}

// Rate limits: Upstash when it is set; otherwise, with a database, a counter table in it (agros_rate_limits), so a
// hosted deploy without Upstash still limits sign-ins instead of refusing them all. The key is a hash of the IP.
export function dbRateLimit(sqlFor) {
  return async function limit(req, { scope, limit: max, windowSeconds }, env = process.env) {
    if (env.KV_REST_API_URL || env.UPSTASH_REDIS_REST_URL || !env.DATABASE_URL) return consumeRateLimit(req, { scope, limit: max, windowSeconds }, env);
    const ip = clientIp(req, env);
    if (!ip) return { ok: false, status: 503 };
    const key = `${scope}:${sha256Hex(ip).slice(0, 32)}`;
    try {
      const [r] = await sqlFor(env)(
        `INSERT INTO agros_rate_limits (key, count, window_end) VALUES ($1, 1, now() + make_interval(secs => $2))
         ON CONFLICT (key) DO UPDATE SET
           count = CASE WHEN agros_rate_limits.window_end < now() THEN 1 ELSE agros_rate_limits.count + 1 END,
           window_end = CASE WHEN agros_rate_limits.window_end < now() THEN now() + make_interval(secs => $2) ELSE agros_rate_limits.window_end END
         RETURNING count, GREATEST(1, CEIL(EXTRACT(EPOCH FROM (window_end - now()))))::int AS ttl`,
        [key, windowSeconds],
      );
      const n = Number(r?.count);
      if (!Number.isFinite(n)) return { ok: false, status: 503 };
      return n <= max ? { ok: true, remaining: max - n } : { ok: false, status: 429, retryAfter: Number(r.ttl) || windowSeconds };
    } catch { return { ok: false, status: 503 }; }
  };
}
const defaultRateLimit = dbRateLimit((env) => sqlClient(env.DATABASE_URL));

let devStore = null;
// Dev only: the trade endpoint reads account status from the same in-memory store.
export const devAccountStatus = async (id) => (devStore ? (await devStore.get(id))?.status ?? null : null);
export const devAccountGet = async (id) => (devStore ? devStore.get(id) : null);

export function makeAccountsHandler({ env = process.env, store: storeIn, rateLimit = defaultRateLimit, now = () => new Date() } = {}) {
  const hosted = isHostedRuntime(env);
  const missing = missingAccountsConfig(env);
  const secret = sessionSecret(env);
  const mode = storeIn ? storeIn.kind : !missing.length ? 'live' : hosted ? 'off' : 'dev-memory';
  const getStore = () => storeIn ?? (mode === 'live' ? sqlStore(sqlClient(env.DATABASE_URL)) : mode === 'dev-memory' ? (devStore ??= memoryStore()) : null);

  const session = (req) => readSession(req, secret);
  function setCookie(res, value, maxAge) {
    res.setHeader('Set-Cookie', `${COOKIE}=${encodeURIComponent(value)}; Path=/api; HttpOnly; SameSite=Strict; Max-Age=${maxAge}${hosted ? '; Secure' : ''}`);
  }
  const limited = async (req, res, scope, limit, windowSeconds) => {
    const r = await rateLimit(req, { scope, limit, windowSeconds }, env);
    if (r.ok) return false;
    if (r.retryAfter) res.setHeader('Retry-After', String(r.retryAfter));
    sendErr(res, r.status ?? 503, r.status === 429 ? 'Too many tries. Wait a little and try again.' : 'The service is busy. Try again soon.', r.status === 429 ? 'অনেকবার চেষ্টা হয়েছে। একটু পরে আবার চেষ্টা করুন।' : 'সার্ভিস ব্যস্ত। একটু পরে চেষ্টা করুন।');
    return true;
  };

  return async function handler(req, res) {
    setSecurityHeaders(res);
    res.setHeader('Cache-Control', 'no-store');
    if (req.method === 'GET' && req.query?.health) return res.status(200).json({ mode, missing: mode === 'live' ? [] : missing });
    const store = getStore();
    if (!store || !secret) return sendErr(res, 503, 'Accounts are not live on this server yet.', 'অ্যাকাউন্ট সার্ভিস এখনো লাইভ নয়।');

    if (req.method === 'GET') {
      const me = await session(req);
      if (!me) return sendErr(res, 401, 'Not signed in.', 'সাইন ইন করা নেই।');
      if (req.query?.op === 'queue') {
        if (!['officer', 'admin'].includes(me.role)) return sendErr(res, 403, 'Only the upazila office sees this.', 'শুধু উপজেলা অফিস দেখতে পারে।');
        const rows = await store.pending(me.role === 'admin' ? null : me.upazila);
        return res.status(200).json({ queue: rows.map(toAccount).filter((a) => canReview(me, a)).map((a) => reviewAccount(a, now())) });
      }
      const acc = toAccount(await store.get(me.id));
      if (!acc) return sendErr(res, 401, 'Not signed in.', 'সাইন ইন করা নেই।');
      return res.status(200).json({ account: publicAccount(acc), mode });
    }
    if (req.method !== 'POST') { res.setHeader('Allow', 'GET, POST'); return sendErr(res, 405, 'Method not allowed.'); }

    const parsed = parseBody(req.body);
    if (!parsed.ok || typeof parsed.value !== 'object' || Array.isArray(parsed.value)) return sendErr(res, 400, 'Bad request.');
    const body = parsed.value;
    if (JSON.stringify(body).length > 8 * 1024) return sendErr(res, 413, 'Request too large.');
    const op = String(body?.op ?? '');
    const at = now().toISOString();

    if (op === 'signup') {
      if (await limited(req, res, 'acct-signup', 5, 3600)) return;
      const v = validateSignup(body, { knownUpazila, canonical: canonicalUpazila });
      if (!v.ok) return res.status(422).json({ error: { en: 'Some details need fixing.', bn: 'কিছু তথ্য ঠিক করতে হবে।' }, fields: v.errors });
      const id = accountId(v.value.phone, v.value.role);
      const status = ROLES[v.value.role].approval === 'none' ? 'active' : 'pending';
      const { profile, verified, ...core } = v.value;
      const serial = nextSerial(await store.codes(v.value.upazila, v.value.role), v.value.role, v.value.upazila);
      const code = memberCode({ role: v.value.role, upazila: v.value.upazila, name: core.details.orgName || core.details.businessName || profile.nameEn, serial });
      const ok = await store.insert({ id, ...core, details: { ...core.details, profile, verified, memberCode: code }, status, password_hash: await hashPassword(body.password), created_at: at });
      if (!ok) return res.status(409).json({ error: { en: 'This mobile number already has an account for that role. Sign in instead.', bn: 'এই নম্বরে এই ধরনের অ্যাকাউন্ট আগেই আছে। সাইন ইন করুন।' } });
      await store.audit({ entityType: 'account', entityId: id, actorSub: id, actorRole: v.value.role, action: status === 'active' ? 'signup_active' : 'signup', payload: { role: v.value.role, upazila: v.value.upazila, at } });
      return res.status(201).json({ account: publicAccount(toAccount(await store.get(id))), next: status === 'active' ? 'signin' : 'wait_for_office' });
    }

    if (op === 'login') {
      if (await limited(req, res, 'acct-login', 20, 900)) return;
      const phone = normalisePhone(body.phone);
      const role = String(body.role ?? '');
      const id = phone && (ROLES[role] || ['officer', 'admin'].includes(role)) ? accountId(phone, role) : null;
      const row = id ? await store.get(id) : null;
      const generic = () => res.status(401).json({ error: { en: 'The mobile number, role or password is not right.', bn: 'মোবাইল নম্বর, ধরন বা পাসওয়ার্ড ঠিক নয়।' } });
      if (!row) { await verifyPassword(String(body.password ?? ''), DUMMY_HASH); return generic(); }
      if (row.locked_until && new Date(row.locked_until) > now()) {
        await verifyPassword(String(body.password ?? ''), DUMMY_HASH);
        return res.status(423).json({ error: { en: `Locked after ${LOCK_AFTER} wrong passwords. Try again in ${LOCK_MIN} minutes.`, bn: `${LOCK_AFTER} বার ভুল পাসওয়ার্ডে আটকে গেছে। ${LOCK_MIN} মিনিট পরে চেষ্টা করুন।` } });
      }
      if (!(await verifyPassword(String(body.password ?? ''), row.password_hash))) {
        const n = Number(row.failed_count ?? 0) + 1;
        await store.update(id, safePatch(n >= LOCK_AFTER ? { failed_count: 0, locked_until: new Date(now().getTime() + LOCK_MIN * 60e3).toISOString() } : { failed_count: n }));
        return generic();
      }
      if (row.failed_count || row.locked_until) await store.update(id, safePatch({ failed_count: 0, locked_until: null }));
      if (row.status === 'rejected' || row.status === 'suspended') return res.status(403).json({ error: { en: 'This account is not active. The upazila office’s note says why.', bn: 'অ্যাকাউন্টটি চালু নেই। কারণ উপজেলা অফিসের নোটে আছে।' }, note: row.review_note ?? null, status: row.status });
      const token = await new SignJWT({ role: row.role, upz: row.upazila })
        .setProtectedHeader({ alg: 'HS256' }).setSubject(id).setIssuer('agros').setAudience('agros-accounts')
        .setIssuedAt().setExpirationTime(`${SESSION_H}h`).sign(secret);
      setCookie(res, token, SESSION_H * 3600);
      return res.status(200).json({ account: publicAccount(toAccount(row)) });
    }

    if (op === 'logout') { setCookie(res, '', 0); return res.status(200).json({ ok: true }); }

    if (op === 'review') {
      const me = await session(req);
      if (!me || !['officer', 'admin'].includes(me.role)) return sendErr(res, 403, 'Only the upazila office may review accounts.', 'শুধু উপজেলা অফিস অ্যাকাউন্ট যাচাই করতে পারে।');
      const row = await store.get(String(body.id ?? ''));
      const acc = toAccount(row);
      if (!acc) return sendErr(res, 404, 'No such account.', 'এমন অ্যাকাউন্ট নেই।');
      if (!canReview(me, acc)) return sendErr(res, 403, 'This account belongs to another upazila.', 'এই অ্যাকাউন্ট অন্য উপজেলার।');
      const flow = { approve: ['pending', 'active'], reject: ['pending', 'rejected'], suspend: ['active', 'suspended'], reinstate: ['suspended', 'active'] }[body.decision];
      if (!flow) return sendErr(res, 400, 'Unknown decision.');
      if (acc.status !== flow[0]) return res.status(409).json({ error: { en: `The account is ${acc.status}.`, bn: 'অ্যাকাউন্টের অবস্থা বদলে গেছে।' } });
      const note = String(body.note ?? '').replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, 300);
      if (body.decision !== 'approve' && note.length < 5) return res.status(422).json({ error: { en: 'Write why, so the person knows what to fix.', bn: 'কারণ লিখুন, যাতে তিনি জানেন কী ঠিক করতে হবে।' } });
      const updated = await store.update(acc.id, safePatch({ status: flow[1], reviewed_by: me.id, review_note: note || null, reviewed_at: at }));
      await store.audit({ entityType: 'account', entityId: acc.id, actorSub: me.id, actorRole: me.role, action: body.decision, payload: { from: flow[0], to: flow[1], noteSha: note ? sha256Hex(note) : null, at } });
      return res.status(200).json({ account: publicAccount(toAccount(updated)) });
    }

    return sendErr(res, 400, 'Unknown operation.');
  };
}

// passwordCheck is exported for the sign-up page's live meter through the engine; re-exported here for tests.
export { passwordCheck };
export default makeAccountsHandler();
