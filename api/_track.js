// The live map of an agreed truck trip, between two phones (rules: src/engine/liveTrip.js).
//   GET  /api/track?id=cr-...&since=ISO      my side, the phase, the two places, the other phone's last fix, the truck's trail
//   POST /api/track { op: 'fix', id, fixes: [{ at, lat, lon, accuracyM }] }   my phone's positions (up to 30 at once)
//   POST /api/track { op: 'pin', id, which: 'pickup'|'drop', lat, lon }        the customer marks a place
//   POST /api/track { op: 'phase', id, phase }                                the driver moves the trip on, one step
//   POST /api/track { op: 'stop', id }                                        delete my phone's positions now
// Who is asking comes only from the signed session cookie, checked against the account on every call. A trip belongs to the
// two accounts on the request: anyone else gets "no such trip", the same words as for one that does not exist. Positions
// are never logged, never sent to the office or an AI, and are deleted when the trip ends or after 24 hours.
import { parseBody } from './_body.js';
import { isHostedRuntime } from './_runtime.js';
import { sqlClient, setSecurityHeaders, sendErr } from './_platform.js';
import { readLiveSession, sessionSecret, missingAccountsConfig, dbRateLimit, devAccountGet } from './_accounts.js';
import { devRequestGet } from './_connect.js';
import { LIVE, PHASES, roleIn, isLive, readPlace, readFixes, mayDo, nextPhase } from '../src/engine/liveTrip.js';

const ID = /^cr-[A-Za-z0-9_-]{16}$/;
const iso = (v) => (v instanceof Date ? v.toISOString() : v);
const obj = (v) => (typeof v === 'string' ? JSON.parse(v) : v ?? {});
const toFix = (f) => ({ at: iso(f.at), lat: Number(f.lat), lon: Number(f.lon), accuracyM: Number(f.accuracy_m) });

export function memoryTrackStore({ account = async () => null, request = async () => null } = {}) {
  const trips = new Map(), fixes = new Map(), key = (id, side) => `${id}/${side}`, of = (id, side) => fixes.get(key(id, side)) ?? [];
  return {
    kind: 'dev-memory', account, request,
    async trip(id) { return trips.get(id) ?? { phase: 'agreed', pins: {} }; },
    async pin(id, which, place) { const t = await this.trip(id); trips.set(id, { ...t, pins: { ...t.pins, [which]: place } }); },
    async phase(id, to, was) { const t = await this.trip(id); if (t.phase !== was) return false; trips.set(id, { ...t, phase: to }); return true; },
    async last(id, side) { return of(id, side).at(-1) ?? null; },
    async trail(id, side, since) { return of(id, side).filter((f) => !since || f.at > since).slice(-LIVE.TRAIL); },
    async add(id, side, list, cut) { fixes.set(key(id, side), [...of(id, side), ...list.map((f) => ({ at: f.at, lat: f.lat, lon: f.lon, accuracy_m: f.accuracyM }))].filter((f) => f.at > cut)); },
    async forget(id, side) { for (const s of side ? [side] : ['customer', 'driver']) fixes.delete(key(id, s)); if (!side) trips.delete(id); },
  };
}
export function sqlTrackStore(sql) {
  const one = async (q, p) => (await sql(q, p))[0] ?? null;
  return {
    kind: 'live',
    account: (id) => one('SELECT * FROM agros_accounts WHERE id = $1', [id]),
    request: (id) => one('SELECT id, kind, status, from_id, to_id FROM agros_requests WHERE id = $1', [id]),
    async trip(id) { const t = await one('SELECT phase, pins FROM agros_trips WHERE request_id = $1', [id]); return t ? { phase: t.phase, pins: obj(t.pins) } : { phase: 'agreed', pins: {} }; },
    pin: (id, which, place) => sql('INSERT INTO agros_trips (request_id, pins) VALUES ($1, jsonb_build_object($2::text, $3::jsonb)) ON CONFLICT (request_id) DO UPDATE SET pins = agros_trips.pins || excluded.pins, updated_at = now()', [id, which, JSON.stringify(place)]),
    // Saved only if the phase is still the one the driver saw, so a double tap never skips a step.
    async phase(id, to, was) { await sql('INSERT INTO agros_trips (request_id) VALUES ($1) ON CONFLICT (request_id) DO NOTHING', [id]); return !!(await one('UPDATE agros_trips SET phase = $2, updated_at = now() WHERE request_id = $1 AND phase = $3 RETURNING request_id', [id, to, was])); },
    last: (id, side) => one('SELECT at, lat, lon, accuracy_m FROM agros_trip_fixes WHERE request_id = $1 AND side = $2 ORDER BY at DESC LIMIT 1', [id, side]),
    trail: async (id, side, since) => (await sql(`SELECT at, lat, lon, accuracy_m FROM agros_trip_fixes WHERE request_id = $1 AND side = $2 AND ($3::timestamptz IS NULL OR at > $3) ORDER BY at DESC LIMIT ${LIVE.TRAIL}`, [id, side, since])).reverse(),
    async add(id, side, list, cut) {
      await sql(`INSERT INTO agros_trip_fixes (request_id, side, at, lat, lon, accuracy_m) SELECT $1, $2, x.at, x.lat, x.lon, x."accuracyM" FROM jsonb_to_recordset($3::jsonb) AS x(at timestamptz, lat double precision, lon double precision, "accuracyM" integer) ON CONFLICT DO NOTHING`, [id, side, JSON.stringify(list)]);
      await sql('DELETE FROM agros_trip_fixes WHERE at < $1', [cut]); // everyone's old positions, not only this trip's
    },
    async forget(id, side) { await sql('DELETE FROM agros_trip_fixes WHERE request_id = $1 AND ($2::text IS NULL OR side = $2)', [id, side ?? null]); if (!side) await sql('DELETE FROM agros_trips WHERE request_id = $1', [id]); },
  };
}

let devStore = null;
const defaultLimit = dbRateLimit((env) => sqlClient(env.DATABASE_URL));

export function makeTrackHandler({ env = process.env, store: storeIn, rateLimit = defaultLimit, now = () => new Date() } = {}) {
  const secret = sessionSecret(env), missing = missingAccountsConfig(env);
  const mode = storeIn ? storeIn.kind : !missing.length ? 'live' : isHostedRuntime(env) ? 'off' : 'dev-memory';
  const getStore = () => storeIn ?? (mode === 'live' ? sqlTrackStore(sqlClient(env.DATABASE_URL)) : mode === 'dev-memory' ? (devStore ??= memoryTrackStore({ account: devAccountGet, request: devRequestGet })) : null);

  return async function handler(req, res) {
    setSecurityHeaders(res);
    res.setHeader('Cache-Control', 'no-store');
    const store = getStore();
    if (!store || !secret) return sendErr(res, 503, 'The live map is not on at this server yet.', 'এই সার্ভারে সরাসরি ম্যাপ এখনো চালু নয়।');
    if (!['GET', 'POST'].includes(req.method)) { res.setHeader('Allow', 'GET, POST'); return sendErr(res, 405, 'Method not allowed.'); }
    const me = (await readLiveSession(req, secret, store.account))?.row;
    if (!me) return sendErr(res, 401, 'Sign in first.', 'আগে সাইন ইন করুন।');
    if (me.status !== 'active') return sendErr(res, 403, 'This opens once the office has opened your account.', 'অফিস অ্যাকাউন্ট চালু করলে এটি খুলবে।');

    let body = null;
    if (req.method === 'POST') { const p = parseBody(req.body); body = p.value; if (!p.ok || !body || typeof body !== 'object' || Array.isArray(body) || JSON.stringify(body).length > 8192) return sendErr(res, 400, 'Bad request.'); }
    const id = String((body ?? req.query)?.id ?? ''), row = ID.test(id) ? await store.request(id) : null, r = row && { kind: row.kind, status: row.status, fromId: row.from_id, toId: row.to_id }, side = roleIn(r, me.id);
    if (!side) return sendErr(res, 404, 'No such trip.', 'এমন ট্রিপ নেই।');
    if (!isLive(r)) {
      if (['done', 'cancelled', 'declined'].includes(r.status)) await store.forget(id); // over: nobody's position stays
      return sendErr(res, 409, 'The live map is open only while both have agreed to the trip.', 'দুজনে রাজি থাকা অবস্থায়ই শুধু সরাসরি ম্যাপ খোলা থাকে।');
    }
    const at = now(), trip = await store.trip(id);

    if (req.method === 'GET') {
      const since = Number.isFinite(Date.parse(req.query?.since)) ? new Date(Date.parse(req.query.since)).toISOString() : null;
      const [trail, theirs] = await Promise.all([store.trail(id, 'driver', since), store.last(id, 'customer')]);
      return res.status(200).json({ side, phase: trip.phase, pins: trip.pins, truck: trail.map(toFix), customer: theirs ? toFix(theirs) : null, now: at.toISOString() });
    }
    const op = String(body.op ?? '');
    if (!['fix', 'pin', 'phase', 'stop'].includes(op)) return sendErr(res, 400, 'Unknown operation.');
    if (!mayDo(side, op, trip.phase)) return sendErr(res, 409, 'That is not yours to do now.', 'এখন এটি আপনার করার কাজ নয়।');
    if (op === 'stop') { await store.forget(id, side); return res.status(200).json({ ok: true }); }
    const lim = await rateLimit(req, { ...(op === 'fix' ? { scope: 'track-fix', limit: 1500 } : { scope: 'track-step', limit: 60 }), windowSeconds: 3600, who: me.id }, env);
    if (!lim.ok) { if (lim.retryAfter) res.setHeader('Retry-After', String(lim.retryAfter)); return sendErr(res, lim.status ?? 503, 'Too many tries. Wait a little.', 'অনেকবার চেষ্টা হয়েছে। একটু পরে।'); }
    if (op === 'fix') {
      const last = await store.last(id, side), list = readFixes(body.fixes, at.getTime(), last && iso(last.at));
      if (!list) return sendErr(res, 422, 'These positions cannot be read.', 'এই অবস্থান পড়া গেল না।');
      if (list.length) await store.add(id, side, list, new Date(at.getTime() - LIVE.KEEP_H * 3600e3).toISOString());
      return res.status(200).json({ ok: true, kept: list.length });
    }
    if (op === 'pin') {
      const place = readPlace(body), which = body.which;
      if (!place || !['pickup', 'drop'].includes(which)) return sendErr(res, 422, 'Mark a place inside Bangladesh.', 'বাংলাদেশের ভেতরে একটি জায়গা চিহ্নিত করুন।');
      await store.pin(id, which, place); return res.status(200).json({ ok: true });
    }
    if (!PHASES.includes(body.phase) || body.phase !== nextPhase(trip.phase) || !await store.phase(id, body.phase, trip.phase)) return sendErr(res, 409, 'The trip has already moved on.', 'ট্রিপ এর মধ্যে এগিয়ে গেছে।');
    return res.status(200).json({ ok: true, phase: body.phase });
  };
}
export default makeTrackHandler();
