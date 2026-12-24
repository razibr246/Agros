// SmartLand land applications, server side. Live only when every production piece is configured; otherwise it answers
// { mode: 'demo' } to the health probe and 503 to everything else, and the app keeps its in-browser demo.
//
//   GET  /api/land?health=1                     → { mode: 'live' | 'demo', missing: [...] }   (no auth)
//   GET  /api/land                              → { me, apps }   farmer: own applications; officer: own upazila's
//   POST /api/land { op: 'account', account }   → { me }         farmer self-registration
//   POST /api/land { op: 'submit', form }       → { app }        checked again here with engine/landApplication.js
//   POST /api/land { op: 'act', id, action, reason } → { app }   role and jurisdiction from the database, not the body
//
// Who someone is comes from their Agros account's session cookie (api/_accounts.js readLiveSession: the row is read again
// on every call), or from a verified Auth0 access token where that is set up. An account's farmer files under their own id
// and the officer of an account sees their own upazila. With Auth0, officers are rows in land_officers added by an
// administrator. Nobody can make themselves an officer. Every application is checked by the land agent as it arrives. Every write is rate limited per
// IP (api/rateLimit.js, Upstash), and the audit log is append-only with a SHA-256 chain.
// Required env: DATABASE_URL (Postgres over Neon's HTTP /sql endpoint) and one way to sign in: AGROS_SESSION_SECRET, or
// AUTH0_DOMAIN + AUTH0_AUDIENCE. Rate limits use Upstash when set, else the database. Schema: db/postgres/land.sql.
import { parseBody } from './_body.js';
import { consumeRateLimit } from './_rateLimit.js';
import { sqlClient, setSecurityHeaders, attachRequestId, verifyPlatformToken, sha256Hex } from './_platform.js';
import { validateAccount, validateApplication, buildApplication, applyAction, applicationId, addWitness } from '../src/engine/landApplication.js';
import { UPAZILAS } from '../src/data/upazilas.js';
import { UNIONS } from '../src/data/demo.js';
import { cleanGeometry, polygonsOf } from '../src/engine/landgeom.js';
import { withAgentCheck, farmerView } from '../src/engine/landCase.js';
import { appUpazila } from '../src/engine/upazilaIds.js';
import { readLiveSession, sessionSecret } from './_accounts.js';
import { landPlace } from './_landPlaces.js';

export function missingConfig(env = process.env) {
  const need = { DATABASE_URL: env.DATABASE_URL, SIGN_IN: (env.AGROS_SESSION_SECRET ?? '').length >= 32 || (env.AUTH0_DOMAIN && env.AUTH0_AUDIENCE) };
  return Object.entries(need).filter(([, v]) => !v).map(([k]) => k);
}

// Re-export the hardened shared Neon HTTP client (retry + backoff + timeout + protocol validation)
// and per-domain JWKS RS256 token verifier from api/_platform.js.
export { sqlClient };
export async function verifyToken(req, env = process.env, opts = {}) {
  return verifyPlatformToken(req, env, opts);
}

const sha = (s) => sha256Hex(s);
const err = (res, status, en, bn = en) => res.status(status).json({ error: { en, bn } });
const UPZ = Object.keys(UPAZILAS);
// A field needs far fewer corners than this, even walked with a phone; more would only make the overlap check slow for everyone.
export const MAX_CORNERS = 1000;
/**
 * The one reading of a sent boundary: a Polygon or MultiPolygon (or a Feature holding one) of plain [lon, lat] numbers, and
 * nothing else. What comes back is what is checked, compared and stored, so no two steps can read the same request differently.
 */
export function readBoundary(b) {
  const g = b?.type === 'Feature' ? b.geometry : b;
  const polys = g?.type === 'Polygon' ? [g.coordinates] : g?.type === 'MultiPolygon' ? g.coordinates : null;
  if (!Array.isArray(polys) || !polys.length) return { ok: false };
  let left = MAX_CORNERS;
  const out = [];
  for (const poly of polys) {
    if (!Array.isArray(poly) || !poly.length) return { ok: false };
    const rings = [];
    for (const ring of poly) {
      if (!Array.isArray(ring) || ring.length < 3) return { ok: false };
      if ((left -= ring.length) < 0) return { ok: false, tooMany: true };
      if (!ring.every((p) => Array.isArray(p) && p.length >= 2 && p.length <= 4 && Number.isFinite(p[0]) && Number.isFinite(p[1]) && Math.abs(p[0]) <= 180 && Math.abs(p[1]) <= 90)) return { ok: false };
      rings.push(ring.map((p) => [p[0], p[1]]));
    }
    out.push(rings);
  }
  return { ok: true, geometry: cleanGeometry({ type: 'MultiPolygon', coordinates: out }) };
}
/** The box round a boundary, read by the same parser as the overlap check; null when it cannot be read. */
function boxOf(g) {
  try {
    const b = [Infinity, Infinity, -Infinity, -Infinity];
    for (const [x, y] of polygonsOf(g).flat(2)) { b[0] = Math.min(b[0], x); b[1] = Math.min(b[1], y); b[2] = Math.max(b[2], x); b[3] = Math.max(b[3], y); }
    return b.every(Number.isFinite) ? b : null;
  } catch { return null; }
}
// A box that cannot be read keeps the application in the comparison: a clash must never be skipped by odd data.
const touch = (a, b) => !a || !b || (a[0] <= b[2] && b[0] <= a[2] && a[1] <= b[3] && b[1] <= a[3]);
/** Only applications that can clash are compared corner by corner: boxes that touch, or the same dag written in the claim. */
export function mayClash(app, others) {
  const box = boxOf(app.boundary), dag = String(app.claim?.dag ?? '').trim();
  return others.filter((o) => (dag && String(o.claim?.dag ?? '').trim() === dag) || (o.boundary && touch(box, boxOf(o.boundary))));
}
const seenBy = (me, app) => (me.role === 'officer' ? app : farmerView(app));
const docOf = (row) => (typeof row.doc === 'string' ? JSON.parse(row.doc) : row.doc);

async function whoAmI(sql, sub) {
  const [off] = await sql('select upazila from land_officers where sub = $1 and active', [sub]);
  if (off) return { id: sub, role: 'officer', upazila: off.upazila };
  const [acc] = await sql('select sub, name, email, phone, upazila, union_id from land_accounts where sub = $1', [sub]);
  return acc ? { id: sub, role: 'farmer', name: acc.name, email: acc.email, phone: acc.phone, upazila: acc.upazila, union: acc.union_id } : null;
}

// The person behind an Agros account session: an active farmer or officer, with what the office may see of them.
async function accountPerson(req, env, sql) {
  const secret = (env.AGROS_SESSION_SECRET ?? '').length >= 32 ? sessionSecret(env) : null;
  const me = secret && await readLiveSession(req, secret, async (id) => (await sql('select id, role, name, phone, upazila, status, password_hash, details from agros_accounts where id = $1', [id]))[0] ?? null);
  if (!me || me.status !== 'active' || !['farmer', 'officer'].includes(me.role)) return null;
  const d = typeof me.row.details === 'string' ? JSON.parse(me.row.details) : me.row.details ?? {}, upazila = appUpazila(me.upazila);
  if (me.role === 'officer') return { id: me.id, role: 'officer', name: me.row.name, upazila };
  const said = String(d.profile?.union ?? '').trim(), u = UNIONS.find((x) => x.upazila === upazila && [x.id, x.bn, x.en].some((n) => n && n.toLowerCase() === said.toLowerCase()));
  const l = d.land, land = l ? { mouza: l.mouza ?? null, dag: l.dag ?? null, khatian: l.khatian ?? null, jl: l.jl ?? null, survey: l.survey ?? null, areaDec: l.areaDec ?? null, state: l.state ?? null } : null;
  return { id: me.id, role: 'farmer', name: me.row.name, phone: me.row.phone, upazila, union: u?.id ?? said, linked: true, land, link: { memberCode: d.memberCode ?? null, phoneConfirmed: Boolean(d.verified?.phone), land } };
}
const agentCheck = async (sql, app, at) => {
  const near = await sql('select doc from land_applications where office_upazila = $1 order by updated_at desc limit 500', [app.officeUpazila]);
  return withAgentCheck(app, landPlace(app, mayClash(app, near.map(docOf))), at);
};

// Writes every log entry after the first `from` ones, each chained to the one before.
async function writeAudit(sql, app, from, prevSha) {
  for (const e of app.audit.slice(from)) prevSha = await writeEntry(sql, app, e, prevSha);
}
async function writeEntry(sql, app, e, prevSha) {
  const digest = sha(`${prevSha}|${app.id}|${e.seq}|${e.at}|${e.by}|${e.role}|${e.action}|${e.from ?? ''}|${e.to}|${e.reason ?? ''}`);
  await sql('insert into land_audit (app_id, seq, at, by_sub, role, action, from_st, to_st, reason, sha256) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)',
    [app.id, e.seq, e.at, e.by, e.role, e.action, e.from, e.to, e.reason, digest]);
  return digest;
}

export function makeHandler({ env = process.env, sql: sqlIn, verify = verifyToken, rateLimit = consumeRateLimit } = {}) {
  return async function handler(req, res) {
    setSecurityHeaders(res);
    attachRequestId(req, res);
    res.setHeader('Cache-Control', 'no-store');
    const missing = missingConfig(env);
    if (req.method === 'GET' && req.query?.health) return res.status(200).json({ mode: missing.length ? 'demo' : 'live', missing });
    if (missing.length) return err(res, 503, 'Land applications are not live on this server yet.', 'এই সার্ভারে জমির আবেদন এখনো চালু হয়নি।');
    if (!['GET', 'POST'].includes(req.method)) return err(res, 405, 'Method not allowed.');

    const limit = await rateLimit(req, req.method === 'GET' ? { scope: 'land_read', limit: 120, windowSeconds: 60 } : { scope: 'land_write', limit: 20, windowSeconds: 60 }, env);
    if (!limit.ok) return err(res, limit.status ?? 429, 'Too many requests; try again in a minute.', 'অনেক বেশি অনুরোধ; এক মিনিট পরে চেষ্টা করুন।');

    const sql = sqlIn ?? sqlClient(env.DATABASE_URL);
    try {
      const person = await accountPerson(req, env, sql), sub = person?.id ?? await verify(req, env);
      if (!sub) return err(res, 401, 'Sign in first.', 'আগে সাইন ইন করুন।');
      const me = person ?? await whoAmI(sql, sub);
      if (req.method === 'GET') {
        if (!me) return res.status(200).json({ me: null, apps: [] });
        const rows = me.role === 'officer'
          ? await sql('select doc from land_applications where office_upazila = $1 order by updated_at desc limit 500', [me.upazila])
          : await sql('select doc from land_applications where applicant_sub = $1 order by updated_at desc limit 100', [sub]);
        return res.status(200).json({ me, apps: rows.map((r) => seenBy(me, docOf(r))) });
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
        const drawn = body.value.form?.boundary == null ? null : readBoundary(body.value.form.boundary); // before anything works on it
        if (drawn?.tooMany) return err(res, 413, `The boundary has too many corners (at most ${MAX_CORNERS}).`, `সীমানায় কোণ অনেক বেশি (সর্বোচ্চ ${MAX_CORNERS}টি)।`);
        if (drawn && !drawn.ok) return err(res, 400, 'The boundary is not valid; draw it again.', 'সীমানাটি ঠিক নয়; আবার আঁকুন।');
        const v = validateApplication({ ...body.value.form, boundary: drawn?.geometry ?? null });
        if (!v.ok) return res.status(400).json({ error: Object.values(v.errors)[0], errors: v.errors });
        const upz = appUpazila(v.value.upazila) ?? (UPZ.includes(v.value.upazila) ? v.value.upazila : null);
        if (!upz) return err(res, 400, 'Unknown upazila.');
        v.value.upazila = upz;
        // an account's farmer gets their row here, from the account itself, never from the request
        if (person) await sql('insert into land_accounts (sub, name, email, phone, role, upazila, union_id) values ($1,$2,$3,$4,$5,$6,$7) on conflict (sub) do nothing', [sub, me.name, '', me.phone, 'farmer', me.upazila, me.union]);
        const [{ n }] = await sql("select count(*)::int as n from land_applications where applicant_sub = $1 and created_at > now() - interval '1 day'", [sub]);
        if (n >= 10) return err(res, 429, 'At most 10 applications a day.', 'দিনে সর্বোচ্চ ১০টি আবেদন।');
        const [{ seq }] = await sql("select nextval('land_app_seq')::int as seq");
        const at = new Date().toISOString();
        const app = await agentCheck(sql, buildApplication({ id: sub, name: me.name, phone: me.phone, link: me.link }, v.value, { id: applicationId(new Date().getUTCFullYear(), seq % 100000), at }), at);
        await sql('insert into land_applications (id, applicant_sub, office_upazila, status, doc) values ($1,$2,$3,$4,$5)', [app.id, sub, app.officeUpazila, app.status, JSON.stringify(app)]);
        await writeAudit(sql, app, 0, '0');
        return res.status(201).json({ app: seenBy(me, app) });
      }

      if (op === 'act') {
        const [row] = await sql('select doc from land_applications where id = $1', [String(body.value.id ?? '')]);
        if (!row) return err(res, 404, 'Application not found.', 'আবেদন পাওয়া যায়নি।');
        const app = docOf(row);
        const r = applyAction(app, { action: String(body.value.action ?? ''), actor: me, reason: body.value.reason, at: new Date().toISOString() });
        if (!r.ok) return res.status(403).json({ error: r.error });
        if (body.value.action === 'reply') r.app = await agentCheck(sql, r.app, r.app.updatedAt);
        // Optimistic lock: the update only lands if nobody changed the status in between.
        const done = await sql('update land_applications set status = $1, doc = $2, updated_at = now() where id = $3 and status = $4 returning id', [r.app.status, JSON.stringify(r.app), app.id, app.status]);
        if (!done.length) return err(res, 409, 'Someone else changed this application; reload it.', 'অন্য কেউ আবেদনটি বদলেছেন; আবার খুলুন।');
        const [prev] = await sql('select sha256 from land_audit where app_id = $1 order by seq desc limit 1', [app.id]);
        await writeAudit(sql, r.app, app.audit.length, prev?.sha256 ?? '0');
        return res.status(200).json({ app: seenBy(me, r.app) });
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
        r.app = await agentCheck(sql, r.app, r.app.updatedAt);
        const done = await sql("update land_applications set doc = $1, updated_at = now() where id = $2 and doc->>'updatedAt' = $3 returning id", [JSON.stringify(r.app), app.id, app.updatedAt]);
        if (!done.length) return err(res, 409, 'Someone else changed this application; reload it.', 'অন্য কেউ আবেদনটি বদলেছেন; আবার খুলুন।');
        const [prev] = await sql('select sha256 from land_audit where app_id = $1 order by seq desc limit 1', [app.id]);
        await writeAudit(sql, r.app, app.audit.length, prev?.sha256 ?? '0');
        return res.status(200).json({ app: r.app });
      }
      return err(res, 400, 'Unknown operation.');
    } catch {
      return err(res, 503, 'The land service is unavailable; try again.', 'সেবাটি এখন পাওয়া যাচ্ছে না; আবার চেষ্টা করুন।');
    }
  };
}

export default makeHandler();
