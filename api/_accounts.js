// Accounts API: sign up with a mobile number and a password, sign in, and the upazila office's approval queue.
//   GET  /api/accounts?session=1             -> { account: null } with 200 when nobody is signed in
//   GET  /api/accounts?health=1              -> { mode: 'live' | 'dev-memory' | 'off', missing }
//   GET  /api/accounts                        -> the signed-in account (public fields only)
//   GET  /api/accounts?op=queue               -> accounts and land entries waiting in the reviewer's upazila (officer / admin)
//   GET  /api/accounts?op=national            -> counts for every upazila, no names or numbers (admin only)
//   GET  /api/accounts?channels=1             -> how this server can send a one-time code (api/_otp.js)
//   POST /api/accounts { op: 'signup' | 'login' | 'logout' | 'review' | 'land' | 'field' | 'otp_start' | 'otp_check' | 'reset' }
//   POST /api/accounts { op: 'appoint' }      -> an admin opens an officer's account; the officer sets the password with a code
//   POST /api/accounts { op: 'otp_telegram' } -> only from Agros's own Telegram bot (shared secret in a header)
//
// Security, in short:
// - Passwords: scrypt (N=2^15, r=8, p=1, 16-byte salt, 64-byte key), parameters stored with the hash so they can be
//   raised later; compared in constant time. A sign-in for an unknown number still runs scrypt, so timing does not say
//   which numbers have accounts, and the error never says which part was wrong.
// - Lockout: 5 wrong passwords lock that account for 15 minutes (kept on the account row), on top of a per-IP limit.
// - Sessions: an HS256 JWT (jose) signed with AGROS_SESSION_SECRET (32+ characters), 12 hours, in an HttpOnly,
//   SameSite=Strict cookie (Secure when hosted). Identity always comes from the verified cookie, never from the body.
// - Officers and admins cannot sign up here (engine/accounts.js): an admin appoints an officer, and only the database
//   owner creates an admin (scripts/db/appoint_officer.mjs).
// - Hosted without a database or a session secret: every call answers 503 (fail closed). Local development without
//   them keeps accounts in memory, labelled dev-memory, and they vanish on restart.
//   A session names the password it was opened with (a short hash), so a changed password ends every older session, and
//   an officer's row is read again before each review: a suspended officer's cookie approves nothing.
// - A mobile number is "confirmed" only by a signed one-time-code proof (api/_otp.js); what the browser says about it is
//   ignored. When this server can send SMS, sign-up requires that proof.
// - The sign-up agent (engine/signupAgent.js) checks each account here, on the server, against the others on record.
// - Every sign-up and every review goes into the hash-chained audit log; no password, hash, phone or NID goes in it.
//   The log's hashes are sealed into Bitcoin once a day (api/_anchor.js).
import { scrypt as scryptCb, randomBytes, timingSafeEqual } from 'node:crypto';
import { memoryOtpStore, sqlOtpStore, makeOtp, otpChannels } from './_otp.js';
import { SignJWT, jwtVerify } from 'jose';
import { parseBody } from './_body.js';
import { consumeRateLimit, clientIp } from './_rateLimit.js';
import { isHostedRuntime } from './_runtime.js';
import { sqlClient, appendAuditLog, setSecurityHeaders, sendErr, sha256Hex, safeEqualHex } from './_platform.js';
import { validateSignup, validateLand, accountId, ROLES, canReview, decideReview, needsOffice, newMemberCode, publicAccount, reviewAccount, passwordCheck, normalisePhone } from '../src/engine/accounts.js';
import { agentCheck, similarIn } from '../src/engine/signupAgent.js';
import { canonicalUpazila, knownUpazila } from '../src/engine/upazilaIds.js';
import { changeOwnField } from '../src/engine/ownField.js';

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
const JSONB = new Set(['details', 'payout']);
export function memoryStore() {
  const rows = new Map(), log = [];
  return {
    kind: 'dev-memory', log, otp: memoryOtpStore(),
    async get(id) { return rows.get(id) ?? null; },
    async insert(row) { if (rows.has(row.id)) return false; rows.set(row.id, { public_id: `p-${randomBytes(16).toString('hex')}`, ...row }); return true; },
    async update(id, patch) { const r = rows.get(id); if (!r) return null; const n = { ...r, ...patch }; rows.set(id, n); return n; },
    async takeTry(id, at, lockUntil, max) {
      const r = rows.get(id);
      if (!r || (r.locked_until && new Date(r.locked_until) > new Date(at))) return false;
      const n = Number(r.failed_count ?? 0) + 1;
      rows.set(id, { ...r, failed_count: n >= max ? 0 : n, locked_until: n >= max ? lockUntil : null });
      return true;
    },
    async all() { return [...rows.values()]; },
    async codes(upazila, role) { return [...rows.values()].filter((r) => r.upazila === upazila && r.role === role).map((r) => r.details?.memberCode); },
    async pending(upazila) { return [...rows.values()].filter((r) => needsOffice({ status: r.status, land: r.details?.land }) && (!upazila || r.upazila === upazila)).sort((a, b) => String(a.created_at).localeCompare(String(b.created_at))); },
    async national() {
      const g = {};
      for (const r of rows.values()) {
        if (!r.upazila) continue;
        const x = (g[r.upazila] ??= { upazila: r.upazila, accounts: 0, active: 0, farmers: 0, officers: 0, waiting: 0, oldest: null });
        if (r.role === 'officer') { if (r.status === 'active' && !r.details?.sample) x.officers++; continue; }
        x.accounts++; if (r.status === 'active') x.active++; if (r.role === 'farmer') x.farmers++;
        if (needsOffice({ status: r.status, land: r.details?.land })) { x.waiting++; const t = String(r.created_at); if (!x.oldest || t < x.oldest) x.oldest = t; }
      }
      return Object.values(g);
    },
    async similar(a) { return similarIn(Object.fromEntries([...rows].map(([id, r]) => [id, toAccount(r)])), a); },
    // the same chain as agros_audit_log keeps (api/_platform.js appendAuditLog)
    async audit({ entityType, entityId, actorSub, actorRole, action, payload }) {
      const prev = log.findLast((e) => e.entity_type === entityType && e.entity_id === entityId)?.chain_sha256 ?? '0'.repeat(64), payloadSha = sha256Hex(payload ?? {});
      log.push({ seq: log.length + 1, entity_type: entityType, entity_id: entityId, action, created_at: new Date().toISOString(), chain_sha256: sha256Hex(`${prev}|${entityType}|${entityId}|${actorSub}|${actorRole}|${action}|${payloadSha}`) });
    },
  };
}

export function sqlStore(sql) {
  const json = (v, d) => (typeof v === 'string' ? JSON.parse(v) : v ?? d);
  const row = (r) => (r ? { ...r, details: json(r.details, {}), payout: json(r.payout, null) } : null);
  return {
    kind: 'live', otp: sqlOtpStore(sql),
    async get(id) { const [r] = await sql('SELECT * FROM agros_accounts WHERE id = $1', [id]); return row(r); },
    async insert(r) {
      const out = await sql(
        `INSERT INTO agros_accounts (id, role, name, phone, upazila, nid, details, payout, status, password_hash, failed_count, locked_until, created_at)
         VALUES ($1,$2,$3,$4,$5,$6,$7::jsonb,$8::jsonb,$9,$10,0,NULL,$11) ON CONFLICT DO NOTHING RETURNING id`,
        [r.id, r.role, r.name, r.phone, r.upazila, r.nid, JSON.stringify(r.details ?? {}), r.payout ? JSON.stringify(r.payout) : null, r.status, r.password_hash, r.created_at],
      );
      return out.length === 1;
    },
    async update(id, p) {
      const cols = Object.keys(p);
      const sets = cols.map((c, i) => `${c} = $${i + 2}${JSONB.has(c) ? '::jsonb' : ''}`).join(', ');
      const [r] = await sql(`UPDATE agros_accounts SET ${sets} WHERE id = $1 RETURNING *`, [id, ...cols.map((c) => (JSONB.has(c) && p[c] != null ? JSON.stringify(p[c]) : p[c]))]);
      return row(r);
    },
    // The try is counted before the password is looked at, in one statement, so a hundred requests at once still get five tries.
    async takeTry(id, at, lockUntil, max) {
      const rs = await sql(
        `UPDATE agros_accounts SET failed_count = CASE WHEN failed_count + 1 >= $4 THEN 0 ELSE failed_count + 1 END,
                locked_until = CASE WHEN failed_count + 1 >= $4 THEN $3::timestamptz ELSE NULL END
          WHERE id = $1 AND (locked_until IS NULL OR locked_until <= $2::timestamptz) RETURNING id`, [id, at, lockUntil, max]);
      return rs.length === 1;
    },
    async codes(upazila, role) {
      const rs = await sql("SELECT details->>'memberCode' AS code FROM agros_accounts WHERE upazila = $1 AND role = $2", [upazila, role]);
      return rs.map((r) => r.code);
    },
    async pending(upazila) {
      const waits = "(status = 'pending' OR (status = 'active' AND details->'land'->>'state' = 'submitted'))";
      const rs = upazila
        ? await sql(`SELECT * FROM agros_accounts WHERE ${waits} AND upazila = $1 ORDER BY created_at LIMIT 200`, [upazila])
        : await sql(`SELECT * FROM agros_accounts WHERE ${waits} ORDER BY created_at LIMIT 200`);
      return rs.map(row);
    },
    async national() {
      const waits = "(status = 'pending' OR (status = 'active' AND details->'land'->>'state' = 'submitted'))", person = "role NOT IN ('officer','admin')";
      return sql(
        `SELECT upazila, count(*) FILTER (WHERE ${person})::int AS accounts, count(*) FILTER (WHERE ${person} AND status = 'active')::int AS active,
                count(*) FILTER (WHERE role = 'farmer')::int AS farmers,
                count(*) FILTER (WHERE role = 'officer' AND status = 'active' AND details->>'sample' IS NULL)::int AS officers,
                count(*) FILTER (WHERE ${person} AND ${waits})::int AS waiting, min(created_at) FILTER (WHERE ${person} AND ${waits}) AS oldest
           FROM agros_accounts WHERE upazila IS NOT NULL GROUP BY upazila`, []);
    },
    // How many other people's accounts share this one's NID, licence, vehicle or plot (engine/signupAgent.js similarIn).
    async similar(a) {
      const d = a.details ?? {}, l = a.land ?? {};
      const [r] = await sql(
        `SELECT count(*) FILTER (WHERE nid = $2)::int AS nid,
                count(*) FILTER (WHERE lower(details->>'licenceNo') = lower($3))::int AS "licenceNo",
                count(*) FILTER (WHERE lower(details->>'tradeLicence') = lower($4))::int AS "tradeLicence",
                count(*) FILTER (WHERE lower(details->>'vehicleReg') = lower($5))::int AS "vehicleReg",
                count(*) FILTER (WHERE upazila = $6 AND lower(details->'land'->>'mouza') = lower($7) AND details->'land'->>'khatian' = $8 AND details->'land'->>'dag' = $9)::int AS plot
           FROM agros_accounts WHERE phone <> $1`,
        [a.phone, a.nid ?? null, d.licenceNo ?? null, d.tradeLicence ?? null, d.vehicleReg ?? null, a.upazila, l.mouza || null, l.khatian || null, l.dag || null],
      );
      return Object.fromEntries(Object.entries(r ?? {}).filter(([, n]) => Number(n) > 0).map(([k, n]) => [k, Number(n)]));
    },
    async audit(entry) { await appendAuditLog(sql, entry); },
  };
}

// Only these columns may ever be updated by the handler (the SQL store builds its SET list from the patch keys).
const UPDATABLE = new Set(['status', 'failed_count', 'locked_until', 'reviewed_by', 'review_note', 'reviewed_at', 'password_hash', 'details', 'name', 'nid', 'payout', 'upazila']);
const safePatch = (p) => Object.fromEntries(Object.entries(p).filter(([k]) => UPDATABLE.has(k)));

// Profile, verification flags, the member code, land and the agent's findings live inside the details jsonb (no schema change needed).
const toAccount = (r) => r && ({ id: r.id, role: r.role, name: r.name, phone: r.phone, upazila: r.upazila, nid: r.nid, details: Object.fromEntries(Object.entries(r.details ?? {}).filter(([k]) => !['profile', 'verified', 'memberCode', 'land', 'field', 'agent'].includes(k))), profile: r.details?.profile ?? null, verified: r.details?.verified ?? null, memberCode: r.details?.memberCode ?? null, land: r.details?.land ?? null, field: r.details?.field ?? null, agent: r.details?.agent ?? null, payout: r.payout ?? null, status: r.status, createdAt: r.created_at, reviewedBy: r.reviewed_by ?? null, reviewNote: r.review_note ?? null });

function cookieOf(req) {
  const raw = String(req.headers?.cookie ?? '');
  for (const part of raw.split(';')) {
    const [k, ...v] = part.trim().split('=');
    if (k === COOKIE) return decodeURIComponent(v.join('='));
  }
  return null;
}

// Shared with the other signed-in endpoints: the session secret, the signed cookie, and (below) readLiveSession, the only
// one of these that says who is signed in.
export function sessionSecret(env = process.env) {
  const raw = env.AGROS_SESSION_SECRET && env.AGROS_SESSION_SECRET.length >= 32 ? env.AGROS_SESSION_SECRET : (!isHostedRuntime(env) ? 'dev-only-session-secret-not-for-production-use' : null);
  return raw ? new TextEncoder().encode(raw) : null;
}
async function readSession(req, secret) {
  const tok = cookieOf(req) ?? (String(req.headers?.authorization ?? '').startsWith('Bearer ') ? req.headers.authorization.slice(7) : null);
  if (!tok || !secret) return null;
  try {
    const { payload } = await jwtVerify(tok, secret, { issuer: 'agros', audience: 'agros-accounts', algorithms: ['HS256'] });
    return { id: payload.sub, role: payload.role, upazila: payload.upz, pv: payload.pv ?? null };
  } catch { return null; }
}

// Rate limits: Upstash when it is set; otherwise, with a database, a counter table in it (agros_rate_limits), so a
// hosted deploy without Upstash still limits sign-ins instead of refusing them all. The key is a hash of the IP,
// or of the account (`who`) once a person is signed in.
export function dbRateLimit(sqlFor) {
  return async function limit(req, { scope, limit: max, windowSeconds, who }, env = process.env) {
    if (env.KV_REST_API_URL || env.UPSTASH_REDIS_REST_URL || !env.DATABASE_URL) return consumeRateLimit(req, { scope, limit: max, windowSeconds, who }, env);
    const ip = who ? `account:${who}` : clientIp(req, env);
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

// A short mark of the password a session was opened with; it changes when the password does.
export const passwordMark = (row) => sha256Hex(`session|${row.password_hash}`).slice(0, 16);

// Who is asking. Every endpoint that reads the cookie goes through here: the account's row is read again on each call, so a
// session opened before a password change, or one with no mark at all, is nobody's, and the role and status are today's.
export async function readLiveSession(req, secret, accountOf) {
  const s = await readSession(req, secret), row = s && await accountOf(s.id);
  return row?.password_hash && s.pv === passwordMark(row) ? { id: row.id, role: row.role, upazila: row.upazila, status: row.status, row } : null;
}
// The account reader for an endpoint with no account store of its own.
export function accountReader(env = process.env) {
  if (!missingAccountsConfig(env).length) return async (id) => (await sqlClient(env.DATABASE_URL)('SELECT id, role, upazila, status, password_hash FROM agros_accounts WHERE id = $1', [id]))[0] ?? null;
  return isHostedRuntime(env) ? async () => null : devAccountGet;
}

let devStore = null;
// Dev only: the other endpoints read accounts from the same in-memory store.
export const devAuditLog = () => (devStore ??= memoryStore()).log;
export const devAccounts = async () => (devStore ? devStore.all() : []);
export const devAccountGet = async (id) => (devStore ? devStore.get(id) : null);

export function makeAccountsHandler({ env = process.env, store: storeIn, rateLimit = defaultRateLimit, now = () => new Date(), fetchFn = fetch } = {}) {
  const hosted = isHostedRuntime(env);
  const missing = missingAccountsConfig(env);
  const secret = sessionSecret(env);
  const mode = storeIn ? storeIn.kind : !missing.length ? 'live' : hosted ? 'off' : 'dev-memory';
  // A developer's own computer: no database, or one named *_local (never the live one).
  const local = !hosted && (mode === 'dev-memory' || (mode === 'live' && /_local$/.test(new URL(env.DATABASE_URL).pathname)));
  const getStore = () => storeIn ?? (mode === 'live' ? sqlStore(sqlClient(env.DATABASE_URL)) : mode === 'dev-memory' ? (devStore ??= memoryStore()) : null);

  // Who is asking, with their row read again: a cookie from before a password change is nobody's.
  const session = (req, store) => readLiveSession(req, secret, (id) => store.get(id));
  const officeOnly = (me) => Boolean(me && ['officer', 'admin'].includes(me.role) && me.status === 'active');
  const openSession = async (res, row) => {
    const token = await new SignJWT({ role: row.role, upz: row.upazila, pv: passwordMark(row) })
      .setProtectedHeader({ alg: 'HS256' }).setSubject(row.id).setIssuer('agros').setAudience('agros-accounts')
      .setIssuedAt().setExpirationTime(`${SESSION_H}h`).sign(secret);
    setCookie(res, token, SESSION_H * 3600);
  };
  // One password try with the lockout: 'ok', 'wrong' or 'locked'.
  const tryPassword = async (store, row, pw) => {
    if (!row || (row.locked_until && new Date(row.locked_until) > now())) { await verifyPassword(pw, DUMMY_HASH); return row ? 'locked' : 'wrong'; }
    const at = now();
    if (!(await store.takeTry(row.id, at.toISOString(), new Date(at.getTime() + LOCK_MIN * 60e3).toISOString(), LOCK_AFTER))) { await verifyPassword(pw, DUMMY_HASH); return 'locked'; }
    if (!(await verifyPassword(pw, row.password_hash))) return 'wrong';
    await store.update(row.id, safePatch({ failed_count: 0, locked_until: null }));
    return 'ok';
  };
  const locked = (res) => res.status(423).json({ error: { en: `Locked after ${LOCK_AFTER} wrong passwords. Try again in ${LOCK_MIN} minutes.`, bn: `${LOCK_AFTER} বার ভুল পাসওয়ার্ডে আটকে গেছে। ${LOCK_MIN} মিনিট পরে চেষ্টা করুন।` } });
  function setCookie(res, value, maxAge) {
    res.setHeader('Set-Cookie', `${COOKIE}=${encodeURIComponent(value)}; Path=/api; HttpOnly; SameSite=Strict; Max-Age=${maxAge}${hosted ? '; Secure' : ''}`);
  }
  const limited = async (req, res, scope, limit, windowSeconds, who) => {
    const r = await rateLimit(req, { scope, limit, windowSeconds, who }, env);
    if (r.ok) return false;
    if (r.retryAfter) res.setHeader('Retry-After', String(r.retryAfter));
    sendErr(res, r.status ?? 503, r.status === 429 ? 'Too many tries. Wait a little and try again.' : 'The service is busy. Try again soon.', r.status === 429 ? 'অনেকবার চেষ্টা হয়েছে। একটু পরে আবার চেষ্টা করুন।' : 'সার্ভিস ব্যস্ত। একটু পরে চেষ্টা করুন।');
    return true;
  };

  return async function handler(req, res) {
    setSecurityHeaders(res);
    res.setHeader('Cache-Control', 'no-store');
    if (req.method === 'GET' && req.query?.health) return res.status(200).json({ mode, missing: mode === 'live' ? [] : missing, ...(local ? { local } : {}) });
    const store = getStore();
    if (req.method === 'GET' && req.query?.channels) return res.status(200).json(store && secret ? otpChannels(env) : { sms: false, telegram: false, email: false, screen: false, required: false });
    if (!store || !secret) return sendErr(res, 503, 'Accounts are not live on this server yet.', 'অ্যাকাউন্ট সার্ভিস এখনো লাইভ নয়।');

    const otp = makeOtp({ env, store: store.otp, secret, now, fetchFn });

    if (req.method === 'GET') {
      const me = await session(req, store);
      // "is anyone signed in?", asked on every page load: no is an ordinary answer, not an error
      if (!me && req.query?.session && !req.query?.op) return res.status(200).json({ account: null, mode });
      if (!me) return sendErr(res, 401, 'Not signed in.', 'সাইন ইন করা নেই।');
      if (req.query?.op === 'queue') {
        if (!officeOnly(me)) return sendErr(res, 403, 'Only the upazila office sees this.', 'শুধু উপজেলা অফিস দেখতে পারে।');
        const rows = await store.pending(me.role === 'admin' ? null : me.upazila);
        return res.status(200).json({ queue: rows.map(toAccount).filter((a) => canReview(me, a)).map((a) => reviewAccount(a, now())) });
      }
      if (req.query?.op === 'national') {
        if (me.role !== 'admin' || me.status !== 'active') return sendErr(res, 403, 'Only an admin sees this.', 'শুধু প্রশাসক দেখতে পারেন।');
        const rows = await store.national();
        return res.status(200).json({ at: now().toISOString(), upazilas: Object.fromEntries(rows.map(({ upazila, oldest, ...x }) => [upazila, { ...x, oldestDays: oldest ? Math.floor((now() - new Date(oldest)) / 864e5) : null }])) });
      }
      return res.status(200).json({ account: publicAccount(toAccount(me.row)), mode });
    }
    if (req.method !== 'POST') { res.setHeader('Allow', 'GET, POST'); return sendErr(res, 405, 'Method not allowed.'); }

    const parsed = parseBody(req.body);
    if (!parsed.ok || typeof parsed.value !== 'object' || Array.isArray(parsed.value)) return sendErr(res, 400, 'Bad request.');
    const body = parsed.value;
    if (JSON.stringify(body).length > 8 * 1024) return sendErr(res, 413, 'Request too large.');
    const op = String(body?.op ?? '');
    const at = now().toISOString();

    // The limits below are per internet address, and in Bangladesh one address is often a whole mobile network cell or an
    // office's WiFi, so they are wide. What stops guessing is per person: 5 wrong passwords lock the account, and a
    // number gets at most 3 codes in 10 minutes and 5 tries each (api/_otp.js).
    if (op === 'otp_start') {
      if (await limited(req, res, 'acct-otp', 60, 3600)) return;
      // one address (a hall, a phone cell) may not use up everybody's codes for the day
      if (await limited(req, res, 'acct-otp-day', 120, 86400)) return;
      const r = await otp.start({ kind: body.kind, value: body.value, channel: body.channel, purpose: body.purpose });
      if (!r.ok) return res.status(r.status).json({ error: r.error, why: r.why });
      return res.status(200).json(r);
    }
    if (op === 'otp_check') {
      if (await limited(req, res, 'acct-otp-check', 200, 3600)) return;
      const r = await otp.check({ id: body.id, code: body.code, kind: body.kind, value: body.value });
      return r.ok ? res.status(200).json(r) : res.status(r.status).json({ error: r.error, left: r.left });
    }
    if (op === 'otp_telegram') {
      const want = String(env.AGROS_N8N_BOT_SECRET ?? '');
      if (want.length < 32 || !safeEqualHex(sha256Hex(String(req.headers?.['x-agros-n8n-secret'] ?? '')), sha256Hex(want))) return sendErr(res, 403, 'Not allowed.');
      return res.status(200).json(await otp.forTelegram({ id: body.id, phone: body.phone }));
    }
    if (op === 'reset') {
      if (await limited(req, res, 'acct-reset', 10, 3600)) return;
      const proof = await otp.readProof(body.proof, { purpose: 'reset' });
      if (!proof?.confirmed) return res.status(401).json({ error: { en: 'Confirm your mobile number with a code first.', bn: 'আগে কোড দিয়ে মোবাইল নম্বর নিশ্চিত করুন।' } });
      const role = String(body.role ?? ''), row = ROLES[role] ? await store.get(accountId(proof.value, role)) : null;
      if (!row) return res.status(404).json({ error: { en: 'This mobile number has no account of that kind.', bn: 'এই নম্বরে এই ধরনের অ্যাকাউন্ট নেই।' } });
      const pw = passwordCheck(body.password, { phone: row.phone, name: row.name });
      if (!pw.ok) return res.status(422).json({ error: { en: 'Choose another password.', bn: 'অন্য পাসওয়ার্ড দিন।' }, fields: { password: pw.problems[0] } });
      if (!(await otp.spend(proof.id))) return res.status(401).json({ error: { en: 'That code was used already. Ask for a new one.', bn: 'কোডটি আগেই ব্যবহার হয়েছে। নতুন কোড নিন।' } });
      await store.update(row.id, safePatch({ password_hash: await hashPassword(body.password), failed_count: 0, locked_until: null }));
      await store.audit({ entityType: 'account', entityId: row.id, actorSub: row.id, actorRole: row.role, action: 'password_reset', payload: { at } });
      return res.status(200).json({ ok: true });
    }

    if (op === 'signup') {
      if (await limited(req, res, 'acct-signup', 40, 3600)) return;
      const v = validateSignup(body, { knownUpazila, canonical: canonicalUpazila, now: now() });
      const phoneProof = v.value?.phone ? await otp.readProof(body.phoneProof, { purpose: 'signup', value: v.value.phone }) : null;
      const emailProof = v.value?.profile.email ? await otp.readProof(body.emailProof, { kind: 'email', purpose: 'signup', value: v.value.profile.email }) : null;
      if (v.value?.phone && !phoneProof && otpChannels(env).required) v.errors.phone = 'otp';
      if (Object.keys(v.errors).length) return res.status(422).json({ error: { en: 'Some details need fixing.', bn: 'কিছু তথ্য ঠিক করতে হবে।' }, fields: v.errors });
      const id = accountId(v.value.phone, v.value.role), old = await store.get(id);
      const exists = () => res.status(409).json({ error: { en: 'This mobile number already has an account for that role. Sign in instead.', bn: 'এই নম্বরে এই ধরনের অ্যাকাউন্ট আগেই আছে। সাইন ইন করুন।' }, fields: { phone: 'exists' } });
      if (old) {
        // Sent back by the office: the same person, proven by the same password, may fix it and send it again.
        if (body.resubmit !== true || old.status !== 'rejected') return exists();
        const t = await tryPassword(store, old, String(body.password ?? ''));
        if (t === 'locked') return locked(res);
        if (t !== 'ok') return res.status(401).json({ error: { en: 'Use the password this account already has.', bn: 'এই অ্যাকাউন্টের আগের পাসওয়ার্ডটিই দিন।' }, fields: { password: 'same' } });
      }
      const status = ROLES[v.value.role].approval === 'none' ? 'active' : 'pending';
      const { profile, land, ...core } = v.value;
      const verified = { phone: Boolean(phoneProof?.confirmed), email: Boolean(emailProof?.confirmed) };
      const code = old && old.upazila === core.upazila ? old.details?.memberCode : newMemberCode(v.value, await store.codes(core.upazila, core.role));
      const acc = { id, ...v.value, verified, land: land && { ...land, at }, status };
      const agent = agentCheck(acc, { now: at, similar: await store.similar(acc) });
      const details = { ...core.details, profile, verified, memberCode: code, ...(acc.land ? { land: acc.land } : {}), agent };
      let row;
      if (old) row = await store.update(id, safePatch({ name: core.name, nid: core.nid, upazila: core.upazila, payout: core.payout, details, status, reviewed_by: null, review_note: null, reviewed_at: null }));
      else {
        const { verified: _, ...cols } = core;
        if (!(await store.insert({ id, ...cols, details, status, password_hash: await hashPassword(body.password), created_at: at }))) return exists();
        row = await store.get(id);
      }
      await store.audit({ entityType: 'account', entityId: id, actorSub: id, actorRole: core.role, action: old ? 'resubmit' : status === 'active' ? 'signup_active' : 'signup', payload: { role: core.role, upazila: core.upazila, phoneConfirmed: verified.phone, agent: agent.verdict, at } });
      await openSession(res, row);
      return res.status(old ? 200 : 201).json({ account: publicAccount(toAccount(row)), next: status === 'active' ? 'signin' : 'wait_for_office' });
    }

    if (op === 'land') {
      const me = await session(req, store);
      if (!me) return sendErr(res, 401, 'Not signed in.', 'সাইন ইন করা নেই।');
      if (me.role !== 'farmer' || me.status !== 'active') return sendErr(res, 403, 'Only a farmer’s account has land details.', 'শুধু কৃষকের অ্যাকাউন্টে জমির তথ্য থাকে।');
      if (await limited(req, res, 'acct-land', 20, 3600, me.id)) return;
      const l = validateLand(body.land);
      if (!l.ok) return res.status(422).json({ error: { en: 'Some details need fixing.', bn: 'কিছু তথ্য ঠিক করতে হবে।' }, fields: l.errors });
      const acc = { ...toAccount(me.row), land: { ...l.value, state: 'submitted', note: null, at } };
      const agent = agentCheck(acc, { now: at, similar: await store.similar(acc) });
      const row = await store.update(me.id, safePatch({ details: { ...me.row.details, land: acc.land, agent } }));
      await store.audit({ entityType: 'account', entityId: me.id, actorSub: me.id, actorRole: me.role, action: 'land_sent', payload: { landSha: sha256Hex(acc.land), agent: agent.verdict, at } });
      return res.status(200).json({ account: publicAccount(toAccount(row)) });
    }

    // The farmer's own field for the field pages. Its id is random, so it leads to nobody when a plan carries it.
    if (op === 'field') {
      const me = await session(req, store);
      if (!me) return sendErr(res, 401, 'Not signed in.', 'সাইন ইন করা নেই।');
      if (me.role !== 'farmer' || me.status !== 'active') return sendErr(res, 403, 'Only a farmer’s account has a field.', 'শুধু কৃষকের অ্যাকাউন্টে জমি রাখা যায়।');
      if (await limited(req, res, 'acct-field', 40, 3600, me.id)) return;
      const f = changeOwnField(me.row.details?.field ?? null, body, me.row.upazila, { newId: `OWN-${randomBytes(6).toString('hex')}`, at });
      if (!f.ok) return res.status(422).json({ error: f.errors.upazila ? { en: 'There is no climate record for your upazila yet.', bn: 'আপনার উপজেলার আবহাওয়ার রেকর্ড এখনো অ্যাপে নেই।' } : { en: 'Some details need fixing.', bn: 'কিছু তথ্য ঠিক করতে হবে।' }, fields: f.errors });
      const { field } = f;
      const row = await store.update(me.id, safePatch({ details: { ...me.row.details, field } }));
      await store.audit({ entityType: 'account', entityId: me.id, actorSub: me.id, actorRole: me.role, action: field ? 'field_saved' : 'field_removed', payload: { fieldSha: sha256Hex(field), at } });
      return res.status(200).json({ account: publicAccount(toAccount(row)) });
    }

    // Someone who signed up without a code (none could be sent, or the bot was away) proves the number later from their profile.
    if (op === 'verify_phone') {
      const me = await session(req, store);
      if (!me) return sendErr(res, 401, 'Not signed in.', 'সাইন ইন করা নেই।');
      if (await limited(req, res, 'acct-verify', 20, 3600, me.id)) return;
      const proof = await otp.readProof(body.phoneProof, { purpose: 'signup', value: me.row.phone });
      if (!proof?.confirmed) return res.status(422).json({ error: { en: 'The code was for another number. Use the number of this account.', bn: 'কোডটি অন্য নম্বরের। এই অ্যাকাউন্টের নম্বরটিই দিন।' } });
      if (!(await otp.spend(proof.id))) return res.status(401).json({ error: { en: 'That code was used already. Ask for a new one.', bn: 'কোডটি আগেই ব্যবহার হয়েছে। নতুন কোড নিন।' } });
      const row = await store.update(me.id, safePatch({ details: { ...me.row.details, verified: { ...me.row.details?.verified, phone: true } } }));
      await store.audit({ entityType: 'account', entityId: me.id, actorSub: me.id, actorRole: me.role, action: 'phone_confirmed', payload: { at } });
      return res.status(200).json({ account: publicAccount(toAccount(row)) });
    }

    if (op === 'login') {
      if (await limited(req, res, 'acct-login', 60, 900)) return;
      const phone = normalisePhone(body.phone);
      const role = String(body.role ?? '');
      const id = phone && (Object.hasOwn(ROLES, role) || ['officer', 'admin'].includes(role)) ? accountId(phone, role) : null;
      const row = id ? await store.get(id) : null;
      const t = await tryPassword(store, row, String(body.password ?? ''));
      if (t === 'locked') return locked(res);
      if (t !== 'ok') return res.status(401).json({ error: { en: 'The mobile number, role or password is not right.', bn: 'মোবাইল নম্বর, ধরন বা পাসওয়ার্ড ঠিক নয়।' } });
      if (row.status === 'rejected' || row.status === 'suspended') return res.status(403).json({ error: { en: 'This account is not active. The upazila office’s note says why.', bn: 'অ্যাকাউন্টটি চালু নেই। কারণ উপজেলা অফিসের নোটে আছে।' }, note: row.review_note ?? null, status: row.status });
      await openSession(res, row);
      return res.status(200).json({ account: publicAccount(toAccount(row)) });
    }

    if (op === 'logout') { setCookie(res, '', 0); return res.status(200).json({ ok: true }); }

    // A developer's own server has no officers; this opens a sample one so the office's side can be tried.
    if (op === 'dev_officer' && local && body.role === 'admin') {
      const id = 'AC-SAMPLE-ADMIN';
      await store.insert({ id, role: 'admin', name: 'নমুনা প্রশাসক', phone: '01300999999', upazila: null, nid: null, details: { sample: true }, status: 'active', password_hash: 'scrypt$none', created_at: at });
      await openSession(res, await store.get(id));
      return res.status(200).json({ account: publicAccount(toAccount(await store.get(id))) });
    }
    if (op === 'dev_officer' && local) {
      const upazila = canonicalUpazila(String(body.upazila ?? '')) ?? 'dhaka-dhamrai', id = `AC-SAMPLE-${upazila}`;
      await store.insert({ id, role: 'officer', name: 'নমুনা কর্মকর্তা', phone: `01300${String(parseInt(sha256Hex(upazila).slice(0, 8), 16) % 1e6).padStart(6, '0')}`, upazila, nid: null, details: { sample: true }, status: 'active', password_hash: 'scrypt$none', created_at: at });
      await openSession(res, await store.get(id));
      return res.status(200).json({ account: publicAccount(toAccount(await store.get(id))) });
    }

    // An admin opens an officer's account. Nobody gets a password here: the officer sets one with a code sent to that phone.
    if (op === 'appoint') {
      const me = await session(req, store);
      if (me?.role !== 'admin' || me.status !== 'active') return sendErr(res, 403, 'Only an admin appoints officers.', 'শুধু প্রশাসক কর্মকর্তা নিয়োগ দিতে পারেন।');
      if (await limited(req, res, 'acct-appoint', 60, 3600, me.id)) return;
      const phone = normalisePhone(body.phone), name = String(body.name ?? '').trim().slice(0, 80), orderNo = String(body.orderNo ?? '').trim().slice(0, 80), upazila = knownUpazila(String(body.upazila ?? '')) ? canonicalUpazila(String(body.upazila)) : null;
      const fields = { ...(phone ? {} : { phone: 'format' }), ...(name.length >= 2 ? {} : { name: 'required' }), ...(orderNo.length >= 3 ? {} : { orderNo: 'required' }), ...(upazila ? {} : { upazila: 'unknown' }) };
      if (Object.keys(fields).length) return res.status(422).json({ error: { en: 'Some details need fixing.', bn: 'কিছু তথ্য ঠিক করতে হবে।' }, fields });
      const id = accountId(phone, 'officer');
      const made = await store.insert({ id, role: 'officer', name, phone, upazila, nid: null, details: { orderNo }, status: 'active', password_hash: await hashPassword(randomBytes(32).toString('base64url')), created_at: at });
      if (!made) return res.status(409).json({ error: { en: 'This mobile number is an officer’s account already.', bn: 'এই নম্বরে কর্মকর্তার অ্যাকাউন্ট আগেই আছে।' }, fields: { phone: 'exists' } });
      await store.audit({ entityType: 'account', entityId: id, actorSub: me.id, actorRole: 'admin', action: 'appointed', payload: { role: 'officer', upazila, orderNo, at } });
      return res.status(201).json({ ok: true, id, upazila });
    }

    if (op === 'review') {
      const me = await session(req, store);
      if (!officeOnly(me)) return sendErr(res, 403, 'Only the upazila office may review accounts.', 'শুধু উপজেলা অফিস অ্যাকাউন্ট যাচাই করতে পারে।');
      const row = await store.get(String(body.id ?? ''));
      const acc = toAccount(row);
      if (!acc) return sendErr(res, 404, 'No such account.', 'এমন অ্যাকাউন্ট নেই।');
      if (!canReview(me, acc)) return sendErr(res, 403, 'This account belongs to another upazila.', 'এই অ্যাকাউন্ট অন্য উপজেলার।');
      const d = decideReview(acc, String(body.decision ?? ''), body.note, { landAt: body.landAt });
      if (d.error?.code === 'E_DECISION') return sendErr(res, 400, 'Unknown decision.');
      if (d.error?.code === 'E_NOTE') return res.status(422).json({ error: { en: 'Write why, so the person knows what to fix.', bn: 'কারণ লিখুন, যাতে তিনি জানেন কী ঠিক করতে হবে।' } });
      if (d.error) return res.status(409).json({ error: { en: `Something changed meanwhile: ${d.error.en}.`, bn: 'এর মধ্যে তথ্য বদলে গেছে। পাতাটি আবার খুলে দেখুন।' } });
      const updated = await store.update(acc.id, safePatch({
        ...(d.patch.status ? { status: d.patch.status, review_note: d.note } : { details: { ...row.details, land: d.patch.land } }),
        reviewed_by: me.id, reviewed_at: at,
      }));
      await store.audit({ entityType: 'account', entityId: acc.id, actorSub: me.id, actorRole: me.role, action: body.decision, payload: { from: acc.status, to: d.patch.status ?? acc.status, noteSha: d.note ? sha256Hex(d.note) : null, at } });
      return res.status(200).json({ account: publicAccount(toAccount(updated)) });
    }

    return sendErr(res, 400, 'Unknown operation.');
  };
}

// passwordCheck is exported for the sign-up page's live meter through the engine; re-exported here for tests.
export { passwordCheck };
export default makeAccountsHandler();
