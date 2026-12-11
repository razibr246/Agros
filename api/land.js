// SmartLand land applications, server side. Live only when every production piece is configured; otherwise it answers
// { mode: 'demo' } to the health probe and 503 to everything else, and the app keeps its in-browser demo.
//
//   GET  /api/land?health=1                     → { mode: 'live' | 'demo', missing: [...] }   (no auth)
//   GET  /api/land                              → { me, apps }   farmer: own applications; officer: own upazila's
//   POST /api/land { op: 'account', account }   → { me }         farmer self-registration
//   POST /api/land { op: 'submit', form }       → { app }        checked again here with engine/landApplication.js
//   POST /api/land { op: 'act', id, action, reason } → { app }   role and jurisdiction from the database, not the body
//
// Who someone is comes only from a verified Auth0 access token (RS256, issuer and audience checked). Officers are rows
// in land_officers added by an administrator; nobody can make themselves an officer. Every write is rate limited per
// IP (api/rateLimit.js, Upstash), and the audit log is append-only with a SHA-256 chain.
// Required env: AUTH0_DOMAIN, AUTH0_AUDIENCE, DATABASE_URL (Postgres reachable over Neon's HTTP /sql endpoint),
// KV_REST_API_URL + KV_REST_API_TOKEN (or UPSTASH_*). Schema: db/postgres/land.sql.
import { createHash } from 'node:crypto';
import { createRemoteJWKSet, jwtVerify } from 'jose';
import { parseBody } from './_body.js';
import { consumeRateLimit } from './_rateLimit.js';
import { validateAccount, validateApplication, buildApplication, applyAction, applicationId, addWitness } from '../src/engine/landApplication.js';
import { UPAZILAS } from '../src/data/upazilas.js';
import { UNIONS } from '../src/data/demo.js';

export function missingConfig(env = process.env) {
  const need = { AUTH0_DOMAIN: env.AUTH0_DOMAIN, AUTH0_AUDIENCE: env.AUTH0_AUDIENCE, DATABASE_URL: env.DATABASE_URL, RATE_LIMIT_STORE: env.KV_REST_API_URL || env.UPSTASH_REDIS_REST_URL };
  return Object.entries(need).filter(([, v]) => !v).map(([k]) => k);
}

// ---- auth
let jwks = null;
export async function verifyToken(req, env = process.env, { keySet } = {}) {
  const h = String(req.headers?.authorization ?? '');
  const m = /^Bearer ([\w-]+\.[\w-]+\.[\w-]+)$/.exec(h);
  if (!m) return null;
  const domain = env.AUTH0_DOMAIN.replace(/^https?:\/\//, '').replace(/\/$/, '');
  jwks ??= createRemoteJWKSet(new URL(`https://${domain}/.well-known/jwks.json`));
  try {
    const { payload } = await jwtVerify(m[1], keySet ?? jwks, { issuer: `https://${domain}/`, audience: env.AUTH0_AUDIENCE, algorithms: ['RS256'] });
    return typeof payload.sub === 'string' && payload.sub ? payload.sub : null;
  } catch { return null; }
}

// ---- database: Postgres over Neon's HTTP endpoint (POST https://<host>/sql), one statement per call, no driver.
export function sqlClient(url, fetchFn = fetch) {
  const host = new URL(url).host;
  return async (query, params = []) => {
    const r = await fetchFn(`https://${host}/sql`, { method: 'POST', headers: { 'Neon-Connection-String': url, 'Content-Type': 'application/json' }, body: JSON.stringify({ query, params }) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(`db ${r.status}`);
    const rows = j.rows ?? [];
    if (rows.length && Array.isArray(rows[0])) return rows.map((row) => Object.fromEntries((j.fields ?? []).map((f, i) => [f.name, row[i]])));
    return rows;
  };
}

const sha = (s) => createHash('sha256').update(s).digest('hex');
const err = (res, status, en, bn = en) => res.status(status).json({ error: { en, bn } });
const UPZ = Object.keys(UPAZILAS);
const docOf = (row) => (typeof row.doc === 'string' ? JSON.parse(row.doc) : row.doc);

async function whoAmI(sql, sub) {
  const [off] = await sql('select upazila from land_officers where sub = $1 and active', [sub]);
  if (off) return { id: sub, role: 'officer', upazila: off.upazila };
  const [acc] = await sql('select sub, name, email, phone, upazila, union_id from land_accounts where sub = $1', [sub]);
  return acc ? { id: sub, role: 'farmer', name: acc.name, email: acc.email, phone: acc.phone, upazila: acc.upazila, union: acc.union_id } : null;
}

async function writeAudit(sql, app, prevSha) {
  const e = app.audit.at(-1);
  const digest = sha(`${prevSha}|${app.id}|${e.seq}|${e.at}|${e.by}|${e.role}|${e.action}|${e.from ?? ''}|${e.to}|${e.reason ?? ''}`);
  await sql('insert into land_audit (app_id, seq, at, by_sub, role, action, from_st, to_st, reason, sha256) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)',
    [app.id, e.seq, e.at, e.by, e.role, e.action, e.from, e.to, e.reason, digest]);
}

export function makeHandler({ env = process.env, sql: sqlIn, verify = verifyToken, rateLimit = consumeRateLimit } = {}) {
  return async function handler(req, res) {
    res.setHeader('Cache-Control', 'no-store');
    const missing = missingConfig(env);
    if (req.method === 'GET' && req.query?.health) return res.status(200).json({ mode: missing.length ? 'demo' : 'live', missing });
    if (missing.length) return err(res, 503, 'Land applications are not live on this server yet.', 'এই সার্ভারে জমির আবেদন এখনো চালু হয়নি।');
    if (!['GET', 'POST'].includes(req.method)) return err(res, 405, 'Method not allowed.');

    const limit = await rateLimit(req, req.method === 'GET' ? { scope: 'land_read', limit: 120, windowSeconds: 60 } : { scope: 'land_write', limit: 20, windowSeconds: 60 }, env);
    if (!limit.ok) return err(res, limit.status ?? 429, 'Too many requests; try again in a minute.', 'অনেক বেশি অনুরোধ; এক মিনিট পরে চেষ্টা করুন।');

    const sub = await verify(req, env);
    if (!sub) return err(res, 401, 'Sign in first.', 'আগে সাইন ইন করুন।');
    const sql = sqlIn ?? sqlClient(env.DATABASE_URL);
    try {
      const me = await whoAmI(sql, sub);
      if (req.method === 'GET') {
        if (!me) return res.status(200).json({ me: null, apps: [] });
        const rows = me.role === 'officer'
          ? await sql('select doc from land_applications where office_upazila = $1 order by updated_at desc limit 500', [me.upazila])
          : await sql('select doc from land_applications where applicant_sub = $1 order by updated_at desc limit 100', [sub]);
        return res.status(200).json({ me, apps: rows.map(docOf) });
      }
      const body = parseBody(req.body);
      if (!body.ok) return err(res, 400, 'Malformed JSON.');
      const { op } = body.value;

      if (op === 'account') {
        if (me) return res.status(200).json({ me });
        const v = validateAccount({ ...body.value.account, role: 'farmer' }, { upazilas: UPZ, unions: UNIONS });
        if (!v.ok) return res.status(400).json({ error: Object.values(v.errors)[0], errors: v.errors });
        await sql('insert into land_accounts (sub, name, email, phone, role, upazila, union_id) values ($1,$2,$3,$4,$5,$6,$7) on conflict (sub) do nothing',
          [sub, v.value.name, v.value.email, v.value.phone, 'farmer', v.value.upazila, v.value.union]);
        return res.status(201).json({ me: await whoAmI(sql, sub) });
      }
      if (!me) return err(res, 403, 'Create your account first.', 'আগে অ্যাকাউন্ট খুলুন।');

      if (op === 'submit') {
        if (me.role !== 'farmer') return err(res, 403, 'Only farmers file applications.', 'শুধু কৃষক আবেদন করেন।');
        const v = validateApplication(body.value.form);
        if (!v.ok) return res.status(400).json({ error: Object.values(v.errors)[0], errors: v.errors });
        if (!UPZ.includes(v.value.upazila)) return err(res, 400, 'Unknown upazila.');
        if (JSON.stringify(v.value.boundary).length > 200000) return err(res, 413, 'Boundary too large.');
        const [{ n }] = await sql("select count(*)::int as n from land_applications where applicant_sub = $1 and created_at > now() - interval '1 day'", [sub]);
        if (n >= 10) return err(res, 429, 'At most 10 applications a day.', 'দিনে সর্বোচ্চ ১০টি আবেদন।');
        const [{ seq }] = await sql("select nextval('land_app_seq')::int as seq");
        const at = new Date().toISOString();
        const app = buildApplication({ id: sub, name: me.name, phone: me.phone }, v.value, { id: applicationId(new Date().getUTCFullYear(), seq % 100000), at });
        await sql('insert into land_applications (id, applicant_sub, office_upazila, status, doc) values ($1,$2,$3,$4,$5)', [app.id, sub, app.officeUpazila, app.status, JSON.stringify(app)]);
        await writeAudit(sql, app, '0');
        return res.status(201).json({ app });
      }

      if (op === 'act') {
        const [row] = await sql('select doc from land_applications where id = $1', [String(body.value.id ?? '')]);
        if (!row) return err(res, 404, 'Application not found.', 'আবেদন পাওয়া যায়নি।');
        const app = docOf(row);
        const r = applyAction(app, { action: String(body.value.action ?? ''), actor: me, reason: body.value.reason, at: new Date().toISOString() });
        if (!r.ok) return res.status(403).json({ error: r.error });
        // Optimistic lock: the update only lands if nobody changed the status in between.
        const done = await sql('update land_applications set status = $1, doc = $2, updated_at = now() where id = $3 and status = $4 returning id', [r.app.status, JSON.stringify(r.app), app.id, app.status]);
        if (!done.length) return err(res, 409, 'Someone else changed this application; reload it.', 'অন্য কেউ আবেদনটি বদলেছেন; আবার খুলুন।');
        const [prev] = await sql('select sha256 from land_audit where app_id = $1 order by seq desc limit 1', [app.id]);
        await writeAudit(sql, r.app, prev?.sha256 ?? '0');
        return res.status(200).json({ app: r.app });
      }
      // A neighbour's word on one side of the four boundaries, recorded by the office after a call or a visit. (Neighbours
      // answering from their own accounts need a way to find the field first; until then only the office records it.)
      if (op === 'witness') {
        if (me.role !== 'officer') return err(res, 403, 'Only the office records a neighbour\'s answer here.', 'এখানে শুধু অফিস প্রতিবেশীর উত্তর লেখে।');
        const [row] = await sql('select doc from land_applications where id = $1', [String(body.value.id ?? '')]);
        if (!row) return err(res, 404, 'Application not found.', 'আবেদন পাওয়া যায়নি।');
        const app = docOf(row);
        const w = body.value.witness ?? {};
        const r = addWitness(app, { side: String(w.side ?? ''), says: String(w.says ?? ''), via: w.via === 'in_person' ? 'in_person' : 'officer_call', name: w.name, note: w.note, actor: me, at: new Date().toISOString() });
        if (!r.ok) return res.status(403).json({ error: r.error });
        const done = await sql("update land_applications set doc = $1, updated_at = now() where id = $2 and doc->>'updatedAt' = $3 returning id", [JSON.stringify(r.app), app.id, app.updatedAt]);
        if (!done.length) return err(res, 409, 'Someone else changed this application; reload it.', 'অন্য কেউ আবেদনটি বদলেছেন; আবার খুলুন।');
        const [prev] = await sql('select sha256 from land_audit where app_id = $1 order by seq desc limit 1', [app.id]);
        await writeAudit(sql, r.app, prev?.sha256 ?? '0');
        return res.status(200).json({ app: r.app });
      }
      return err(res, 400, 'Unknown operation.');
    } catch {
      return err(res, 503, 'The land service is unavailable; try again.', 'সেবাটি এখন পাওয়া যাচ্ছে না; আবার চেষ্টা করুন।');
    }
  };
}

export default makeHandler();
