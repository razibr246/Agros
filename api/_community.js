// Production Krishi Chatal Community API (1M-10M scale):
//   GET  /api/community?health=1
//   GET  /api/community?upazila=...&category=...&cursor=...
//   POST /api/community { op: 'post' | 'reply' | 'join_pool' | 'like' }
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
  newEntityId,
  appendAuditLog,
  sendErr,
  cleanText,
} from './_platform.js';

export function makeCommunityHandler({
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
      return sendErr(res, 503, 'Community API is not live on this server yet.');
    }
    if (!['GET', 'POST'].includes(req.method)) {
      res.setHeader('Cache-Control', 'no-store');
      return sendErr(res, 405, 'Method not allowed.');
    }

    const limit = await rateLimit(
      req,
      req.method === 'GET'
        ? { scope: 'comm_read', limit: 180, windowSeconds: 60 }
        : { scope: 'comm_write', limit: 30, windowSeconds: 60 },
      env,
    );
    if (!limit.ok) {
      res.setHeader('Cache-Control', 'no-store');
      return sendErr(res, limit.status ?? 429, 'Too many requests; try again shortly.');
    }

    const sql = sqlIn ?? sqlClient(env.DATABASE_URL);

    try {
      if (req.method === 'GET') {
        const upazila = cleanText(req.query?.upazila || 'all', 40).toLowerCase();
        const category = cleanText(req.query?.category || 'all', 20).toLowerCase();
        const cursor = cleanText(req.query?.cursor || '', 80);
        const limitN = Math.max(1, Math.min(40, Number(req.query?.limit) || 20));
        const ver = await getVer('comm', env);
        const cacheKey = `agros:comm:v${ver}:${upazila}:${category}:${cursor}:${limitN}`;
        const cached = await cacheGet(cacheKey, env);
        if (cached) {
          res.setHeader('Cache-Control', 'public, s-maxage=15, stale-while-revalidate=60');
          return res.status(200).json(cached);
        }

        const params = [];
        const where = ['1=1'];
        if (upazila !== 'all') {
          params.push(upazila);
          where.push(`upazila_id = $${params.length}`);
        }
        if (category !== 'all') {
          params.push(category);
          where.push(`category = $${params.length}`);
        }
        if (cursor) {
          const cur = decodeCursor(cursor);
          if (cur) {
            params.push(cur.ts, cur.id);
            where.push(`(created_at < $${params.length - 1}::timestamptz OR (created_at = $${params.length - 1}::timestamptz AND id > $${params.length}))`);
          } else {
            params.push(cursor);
            where.push(`id > $${params.length}`);
          }
        }
        params.push(limitN);

        const posts = await sql(
          `SELECT * FROM agros_community_posts WHERE ${where.join(' AND ')} ORDER BY created_at DESC, id ASC LIMIT $${params.length}`,
          params,
        );
        const last = posts[posts.length - 1];
        const payload = { posts, nextCursor: posts.length === limitN && last ? encodeCursor(last.created_at, last.id) : null };
        await cacheSet(cacheKey, payload, 20, env);
        res.setHeader('Cache-Control', 'public, s-maxage=15, stale-while-revalidate=60');
        return res.status(200).json(payload);
      }

      res.setHeader('Cache-Control', 'no-store');
      const sub = await verify(req, env);
      if (!sub) return sendErr(res, 401, 'Sign in first.');

      const [me] = await sql('SELECT sub, role, name_en, name_bn, upazila_id, upazila_bn, upazila_en FROM agros_users WHERE sub = $1', [sub]);
      if (!me) return sendErr(res, 403, 'Create your user account first.');

      const body = parseBody(req.body);
      if (!body.ok) return sendErr(res, 400, 'Malformed JSON.');
      const { op } = body.value;

      if (op === 'post') {
        const category = ['help', 'truck-pool', 'price-pest', 'success'].includes(body.value.category) ? body.value.category : 'help';
        const title = cleanText(body.value.title, 160);
        const text = cleanText(body.value.body, 1200);
        if (!title || !text) return sendErr(res, 400, 'Title and body are required.');
        const id = newEntityId('POST');
        const poolTarget = category === 'truck-pool' ? Math.max(500, Math.min(20000, Number(body.value.poolTargetKg) || 5000)) : null;
        const [post] = await sql(
          `INSERT INTO agros_community_posts (
            id, author_sub, author_name_bn, author_name_en, author_role, upazila_id, upazila_bn, upazila_en,
            category, title_bn, title_en, body_bn, body_en, pool_target_kg, pool_current_kg
          ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15) RETURNING *`,
          [id, sub, me.name_bn, me.name_en, 'farmer', me.upazila_id, me.upazila_bn, me.upazila_en, category, title, title, text, text, poolTarget, poolTarget ? 250 : 0],
        );
        await appendAuditLog(sql, { entityType: 'community_post', entityId: id, actorSub: sub, actorRole: me.role, action: 'post', payload: { category } });
        await bumpVer('comm', env);
        return res.status(201).json({ post });
      }

      if (op === 'reply') {
        const postId = cleanText(body.value.postId, 60);
        const text = cleanText(body.value.text, 900);
        if (!postId || !text) return sendErr(res, 400, 'postId and text are required.');
        const id = newEntityId('rep');
        const [reply] = await sql(
          'INSERT INTO agros_community_replies (id, post_id, author_sub, author_name, author_role, body) VALUES ($1,$2,$3,$4,$5,$6) RETURNING *',
          [id, postId, sub, me.name_en, 'farmer', text],
        );
        return res.status(201).json({ reply });
      }

      if (op === 'join_pool') {
        const postId = cleanText(body.value.postId, 60);
        const addKg = Math.max(50, Math.min(2000, Math.round(Number(body.value.addKg) || 200)));
        const [updated] = await sql(
          'UPDATE agros_community_posts SET pool_current_kg = LEAST(COALESCE(pool_target_kg, 5000), COALESCE(pool_current_kg, 0) + $2) WHERE id = $1 AND pool_target_kg IS NOT NULL RETURNING *',
          [postId, addKg],
        );
        if (!updated) return sendErr(res, 404, 'Truck pool post not found.');
        await bumpVer('comm', env);
        return res.status(200).json({ post: updated });
      }

      if (op === 'like') {
        const postId = cleanText(body.value.postId, 60);
        const [updated] = await sql('UPDATE agros_community_posts SET likes = likes + 1 WHERE id = $1 RETURNING id, likes', [postId]);
        if (!updated) return sendErr(res, 404, 'Post not found.');
        return res.status(200).json({ post: updated });
      }

      return sendErr(res, 400, 'Unknown operation.');
    } catch {
      res.setHeader('Cache-Control', 'no-store');
      return sendErr(res, 500, 'Server error; try again.');
    }
  };
}

export default makeCommunityHandler();
