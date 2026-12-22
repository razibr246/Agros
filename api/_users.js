// Production User & Farmer Profile Directory API (1M-10M scale):
//   GET  /api/users?health=1                                 -> { mode, missing }
//   GET  /api/users?op=profiles&district=...&cursor=...      -> Keyset-paginated District/Upazila farmer profiles (Redis cached)
//   GET  /api/users                                          -> Authenticated user's own profile & role
//   POST /api/users { op: 'register' | 'update' | 'toggle_call' | 'update_note' }
import { parseBody } from './_body.js';
import { consumeRateLimit } from './_rateLimit.js';
import {
  missingPlatformConfig,
  verifyPlatformToken,
  sqlClient,
  redisCacheGet,
  redisCacheSet,
  getCacheVersion,
  bumpCacheVersion,
  setSecurityHeaders,
  attachRequestId,
  encodeCursor,
  decodeCursor,
  appendAuditLog,
  sendErr,
  cleanText,
} from './_platform.js';
import { UPAZILAS } from '../src/data/upazilas.js';

const UPZ_KEYS = Object.keys(UPAZILAS);
const VALID_ROLES = ['farmer', 'buyer'];

export function validateUserInput(input = {}) {
  const errors = {};
  const role = VALID_ROLES.includes(input.role) ? input.role : null;
  if (!role) errors.role = 'Role must be farmer or buyer.';
  const nameEn = cleanText(input.nameEn || input.name, 80);
  const nameBn = cleanText(input.nameBn || nameEn, 80);
  if (nameEn.length < 2) errors.name = 'Name must be at least 2 characters.';
  const upazilaId = cleanText(input.upazilaId, 40).toLowerCase();
  if (!UPZ_KEYS.includes(upazilaId)) errors.upazilaId = 'Invalid upazila.';
  const phone = cleanText(input.phone, 20).replace(/[\s-]/g, '');
  if (phone && !/^(?:\+?880|0)?1[3-9]\d{8}$/.test(phone)) errors.phone = 'Invalid Bangladesh mobile number.';
  const u = UPAZILAS[upazilaId];
  return {
    ok: Object.keys(errors).length === 0,
    errors,
    value: {
      role: role || 'farmer',
      nameEn,
      nameBn,
      phone: phone || null,
      upazilaId,
      upazilaEn: u?.name.en || upazilaId,
      upazilaBn: u?.name.bn || upazilaId,
      districtId: u ? u.district.en.toLowerCase() : cleanText(input.districtId, 40).toLowerCase(),
      districtEn: u?.district.en || cleanText(input.districtEn, 60),
      districtBn: u?.district.bn || cleanText(input.districtBn, 60),
      unionEn: cleanText(input.unionEn, 60) || u?.defaultUnion || '',
      unionBn: cleanText(input.unionBn, 60) || u?.defaultUnion || '',
      farmSizeDec: Math.max(0, Math.min(50000, Number(input.farmSizeDec) || 0)),
      bioEn: cleanText(input.bioEn, 300),
      bioBn: cleanText(input.bioBn, 300),
    },
  };
}

export function makeUsersHandler({
  env = process.env,
  sql: sqlIn,
  verify = verifyPlatformToken,
  rateLimit = consumeRateLimit,
  cacheGet = redisCacheGet,
  cacheSet = redisCacheSet,
  getVer = getCacheVersion,
  bumpVer = bumpCacheVersion,
} = {}) {
  return async function handler(req, res) {
    setSecurityHeaders(res);
    attachRequestId(req, res);
    const missing = missingPlatformConfig(env);
    if (req.method === 'GET' && req.query?.health) {
      res.setHeader('Cache-Control', 'no-store');
      return res.status(200).json({ mode: missing.length ? 'demo' : 'live', missing });
    }
    if (missing.length) {
      res.setHeader('Cache-Control', 'no-store');
      return sendErr(res, 503, 'User directory is not live on this server yet.', 'ব্যবহারকারী সার্ভিস এখনো লাইভ নয়।');
    }
    if (!['GET', 'POST'].includes(req.method)) {
      res.setHeader('Cache-Control', 'no-store');
      return sendErr(res, 405, 'Method not allowed.');
    }

    const limit = await rateLimit(
      req,
      req.method === 'GET'
        ? { scope: 'users_read', limit: 180, windowSeconds: 60 }
        : { scope: 'users_write', limit: 30, windowSeconds: 60 },
      env,
    );
    if (!limit.ok) {
      res.setHeader('Cache-Control', 'no-store');
      return sendErr(res, limit.status ?? 429, 'Too many requests; try again shortly.', 'অনেক বেশি অনুরোধ; একটু পরে চেষ্টা করুন।');
    }

    const sql = sqlIn ?? sqlClient(env.DATABASE_URL);

    try {
      // Public keyset-paginated District & Upazila Farmer Profiles directory
      if (req.method === 'GET' && req.query?.op === 'profiles') {
        const district = cleanText(req.query.district || 'all', 40).toLowerCase();
        const upazila = cleanText(req.query.upazila || 'all', 40).toLowerCase();
        const callOnly = req.query.callOnly === '1' || req.query.callOnly === 'true';
        const cursor = cleanText(req.query.cursor || '', 80);
        const limitN = Math.max(1, Math.min(50, Number(req.query.limit) || 30));

        const ver = await getVer('profiles', env);
        const cacheKey = `agros:profiles:v${ver}:${district}:${upazila}:${callOnly ? 1 : 0}:${cursor}:${limitN}`;
        const cached = await cacheGet(cacheKey, env);
        if (cached) {
          res.setHeader('Cache-Control', 'public, s-maxage=15, stale-while-revalidate=60');
          return res.status(200).json(cached);
        }

        const params = [];
        const where = ["role = 'farmer'"];
        if (district !== 'all') {
          params.push(district);
          where.push(`district_id = $${params.length}`);
        }
        if (upazila !== 'all') {
          params.push(upazila);
          where.push(`upazila_id = $${params.length}`);
        }
        if (callOnly) where.push('call_available = TRUE');
        if (cursor) {
          const cur = decodeCursor(cursor);
          if (cur) {
            const ratingNum = Number(cur.ts);
            if (Number.isFinite(ratingNum)) {
              params.push(ratingNum, cur.id);
              where.push(`(rating < $${params.length - 1} OR (rating = $${params.length - 1} AND sub > $${params.length}))`);
            } else {
              params.push(cur.id);
              where.push(`sub > $${params.length}`);
            }
          } else {
            params.push(cursor);
            where.push(`sub > $${params.length}`);
          }
        }
        params.push(limitN);

        const rows = await sql(
          `SELECT sub, name_bn, name_en, district_id, district_bn, district_en, upazila_id, upazila_bn, upazila_en,
                  union_bn, union_en, phone, call_available, call_hours_bn, call_hours_en, whatsapp_available,
                  farm_size_dec, soil_type_bn, soil_type_en, rating, fulfillment_pct, response_minutes,
                  total_traded_tons, verified_officer, soil_tested, bio_bn, bio_en, live_note_bn, live_note_en, updated_at
           FROM agros_users
           WHERE ${where.join(' AND ')}
           ORDER BY rating DESC, sub ASC
           LIMIT $${params.length}`,
          params,
        );

        const last = rows[rows.length - 1];
        const nextCursor = rows.length === limitN && last ? encodeCursor(last.rating ?? 5, last.sub) : null;
        const payload = { profiles: rows, nextCursor };
        await cacheSet(cacheKey, payload, 20, env);
        res.setHeader('Cache-Control', 'public, s-maxage=15, stale-while-revalidate=60');
        return res.status(200).json(payload);
      }

      // Authenticated endpoints
      res.setHeader('Cache-Control', 'no-store');
      const sub = await verify(req, env);
      if (!sub) return sendErr(res, 401, 'Sign in first.', 'আগে সাইন ইন করুন।');

      if (req.method === 'GET') {
        const [off] = await sql('SELECT upazila_id, district_id, designation FROM agros_officers WHERE sub = $1 AND active = TRUE', [sub]);
        const [user] = await sql('SELECT * FROM agros_users WHERE sub = $1', [sub]);
        if (off) return res.status(200).json({ me: { sub, role: 'officer', ...off, profile: user || null } });
        return res.status(200).json({ me: user ? { ...user, role: user.role } : null });
      }

      const body = parseBody(req.body);
      if (!body.ok) return sendErr(res, 400, 'Malformed JSON.');
      const { op } = body.value;

      if (op === 'register') {
        const v = validateUserInput(body.value.user);
        if (!v.ok) return res.status(400).json({ error: Object.values(v.errors)[0], errors: v.errors });
        const d = v.value;
        await sql(
          `INSERT INTO agros_users (
            sub, role, name_bn, name_en, phone, district_id, district_bn, district_en,
            upazila_id, upazila_bn, upazila_en, union_bn, union_en, farm_size_dec, bio_bn, bio_en
          ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16)
          ON CONFLICT (sub) DO UPDATE SET
            name_bn = EXCLUDED.name_bn, name_en = EXCLUDED.name_en, phone = COALESCE(EXCLUDED.phone, agros_users.phone),
            updated_at = now(), version = agros_users.version + 1`,
          [sub, d.role, d.nameBn, d.nameEn, d.phone, d.districtId, d.districtBn, d.districtEn, d.upazilaId, d.upazilaBn, d.upazilaEn, d.unionBn, d.unionEn, d.farmSizeDec, d.bioBn, d.bioEn],
        );
        await appendAuditLog(sql, { entityType: 'user', entityId: sub, actorSub: sub, actorRole: d.role, action: 'register', payload: d });
        await bumpVer('profiles', env);
        const [me] = await sql('SELECT * FROM agros_users WHERE sub = $1', [sub]);
        return res.status(201).json({ me });
      }

      if (op === 'toggle_call') {
        const rows = await sql(
          'UPDATE agros_users SET call_available = NOT call_available, updated_at = now(), version = version + 1 WHERE sub = $1 RETURNING sub, call_available, version',
          [sub],
        );
        if (!rows.length) return sendErr(res, 404, 'Account not found.');
        await appendAuditLog(sql, { entityType: 'user', entityId: sub, actorSub: sub, actorRole: 'farmer', action: 'toggle_call', payload: rows[0] });
        await bumpVer('profiles', env);
        return res.status(200).json({ user: rows[0] });
      }

      if (op === 'update_note') {
        const note = cleanText(body.value.note, 280);
        if (!note) return sendErr(res, 400, 'Live note cannot be empty.');
        const rows = await sql(
          'UPDATE agros_users SET live_note_bn = $2, live_note_en = $2, updated_at = now(), version = version + 1 WHERE sub = $1 RETURNING sub, live_note_bn, live_note_en, version',
          [sub, note],
        );
        if (!rows.length) return sendErr(res, 404, 'Account not found.');
        await appendAuditLog(sql, { entityType: 'user', entityId: sub, actorSub: sub, actorRole: 'farmer', action: 'update_note', payload: { note } });
        await bumpVer('profiles', env);
        return res.status(200).json({ user: rows[0] });
      }

      return sendErr(res, 400, 'Unknown operation.');
    } catch {
      res.setHeader('Cache-Control', 'no-store');
      return sendErr(res, 500, 'Server error; try again.', 'সার্ভারে সমস্যা হয়েছে; আবার চেষ্টা করুন।');
    }
  };
}

export default makeUsersHandler();
