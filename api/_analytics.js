// Production Officer/Admin Live Analytics & Activity Feed API:
//   GET /api/analytics?health=1  -> { mode: 'live' | 'demo', missing }
//   GET /api/analytics           -> Officer-only summary of users (farmers, buyers, officers),
//                                   district/upazila activity, orders, and SHA-256 audit feed.
import { consumeRateLimit } from './_rateLimit.js';
import {
  missingPlatformConfig,
  verifyPlatformToken,
  sqlClient,
  redisCacheGet,
  redisCacheSet,
  setSecurityHeaders,
  attachRequestId,
  sendErr,
} from './_platform.js';

export function makeAnalyticsHandler({
  env = process.env,
  sql: sqlIn,
  verify = verifyPlatformToken,
  rateLimit = consumeRateLimit,
  cacheGet = redisCacheGet,
  cacheSet = redisCacheSet,
} = {}) {
  return async function handler(req, res) {
    setSecurityHeaders(res);
    attachRequestId(req, res);
    res.setHeader('Cache-Control', 'no-store');
    const missing = missingPlatformConfig(env);
    if (req.method === 'GET' && req.query?.health) {
      return res.status(200).json({ mode: missing.length ? 'demo' : 'live', missing });
    }
    if (missing.length) {
      return sendErr(res, 503, 'Analytics API is not live on this server yet.');
    }
    if (req.method !== 'GET') return sendErr(res, 405, 'Method not allowed.');

    const limit = await rateLimit(req, { scope: 'analytics_read', limit: 60, windowSeconds: 60 }, env);
    if (!limit.ok) return sendErr(res, limit.status ?? 429, 'Too many requests.');

    const sub = await verify(req, env);
    if (!sub) return sendErr(res, 401, 'Sign in first.');

    const sql = sqlIn ?? sqlClient(env.DATABASE_URL);
    try {
      const [off] = await sql('SELECT upazila_id, district_id, designation FROM agros_officers WHERE sub = $1 AND active = TRUE', [sub]);
      if (!off) return sendErr(res, 403, 'Only verified agriculture officers can view platform analytics.');

      const cacheKey = `agros:analytics:${off.upazila_id}`;
      const cached = await cacheGet(cacheKey, env);
      if (cached) return res.status(200).json(cached);

      const [
        userCountRows,
        officerCountRows,
        marketCountRows,
        orderCountRows,
        districtBreakdown,
        recentUsers,
        recentActivity,
      ] = await Promise.all([
        sql(
          `SELECT
             COUNT(*) FILTER (WHERE role = 'farmer')::int AS farmers,
             COUNT(*) FILTER (WHERE role = 'buyer')::int AS buyers,
             COUNT(*)::int AS total_users
           FROM agros_users`,
        ),
        sql('SELECT COUNT(*)::int AS officers FROM agros_officers WHERE active = TRUE'),
        sql(
          `SELECT
             COUNT(*) FILTER (WHERE quantity_kg > 0)::int AS active_lots,
             COALESCE(SUM(quantity_kg) FILTER (WHERE quantity_kg > 0), 0)::int AS total_kg
           FROM agros_harvest_lots`,
        ),
        sql(
          `SELECT
             COUNT(*)::int AS total_orders,
             COALESCE(SUM(total_tk), 0)::int AS total_volume_tk,
             COALESCE(SUM(total_tk) FILTER (WHERE escrow_status IN ('held-bkash', 'held-nagad')), 0)::int AS escrow_held_tk,
             COUNT(*) FILTER (WHERE escrow_status = 'disputed')::int AS disputed_orders
           FROM agros_orders`,
        ),
        sql(
          `SELECT district_id, district_bn, district_en,
                  COUNT(*) FILTER (WHERE role = 'farmer')::int AS farmers,
                  COUNT(*) FILTER (WHERE role = 'buyer')::int AS buyers
           FROM agros_users
           GROUP BY district_id, district_bn, district_en
           ORDER BY farmers DESC`,
        ),
        sql(
          'SELECT sub, role, name_bn, name_en, district_en, upazila_en, call_available, created_at FROM agros_users ORDER BY created_at DESC LIMIT 20',
        ),
        sql(
          'SELECT seq, entity_type, entity_id, actor_sub, actor_role, action, chain_sha256, created_at FROM agros_audit_log ORDER BY seq DESC LIMIT 30',
        ),
      ]);
      const userCounts = userCountRows[0];
      const officerCounts = officerCountRows[0];
      const marketCounts = marketCountRows[0];
      const orderCounts = orderCountRows[0];

      const payload = {
        mode: 'live',
        officer: off,
        counts: {
          farmers: userCounts?.farmers ?? 0,
          buyers: userCounts?.buyers ?? 0,
          officers: officerCounts?.officers ?? 0,
          totalUsers: userCounts?.total_users ?? 0,
          activeLots: marketCounts?.active_lots ?? 0,
          totalKg: marketCounts?.total_kg ?? 0,
          totalOrders: orderCounts?.total_orders ?? 0,
          totalVolumeTk: orderCounts?.total_volume_tk ?? 0,
          escrowHeldTk: orderCounts?.escrow_held_tk ?? 0,
          disputedOrders: orderCounts?.disputed_orders ?? 0,
        },
        districtBreakdown,
        recentUsers,
        recentActivity,
      };
      await cacheSet(cacheKey, payload, 15, env);
      return res.status(200).json(payload);
    } catch {
      return sendErr(res, 500, 'Analytics query failed.');
    }
  };
}

export default makeAnalyticsHandler();
