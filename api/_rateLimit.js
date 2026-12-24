import { createHash } from 'node:crypto';
import { isHostedRuntime } from './_runtime.js';
import { sqlClient } from './_platform.js';

const unavailable = () => ({ ok: false, status: 503, error: 'rate limiter unavailable' });

export function clientIp(req, env) {
  const headers = req.headers ?? {};
  const value = headers['x-vercel-forwarded-for'] ?? headers['x-real-ip'] ?? headers['x-forwarded-for'];
  const ip = String(value ?? '').split(',')[0].trim();
  if (ip && ip.length <= 100) return ip;
  // Non-production runs are local/test tooling. Vercel production must supply its trusted IP header.
  return isHostedRuntime(env) ? null : 'non-production';
}

// The durable store: Upstash Redis when it is set; otherwise, with a Postgres database (DATABASE_URL, Neon over
// HTTP), a counter table in it (agros_rate_limits, db/postgres/accounts.sql), so a hosted deploy without Upstash still
// limits the AI endpoints instead of refusing them all. With neither, a hosted deploy fails closed.
export function rateStoreKind(env = process.env) {
  const url = env.KV_REST_API_URL || env.UPSTASH_REDIS_REST_URL;
  const token = env.KV_REST_API_TOKEN || env.UPSTASH_REDIS_REST_TOKEN;
  if (url && token) return 'upstash';
  if (env.DATABASE_URL || env.POSTGRES_URL) return 'postgres';
  return null;
}

let tableReady = null; // once per warm instance: make sure the counter table exists
async function consumePostgres(sql, key, limit, windowSeconds) {
  tableReady ??= sql('CREATE TABLE IF NOT EXISTS agros_rate_limits (key text PRIMARY KEY CHECK (char_length(key) <= 80), count integer NOT NULL, window_end timestamptz NOT NULL)')
    .catch((e) => { tableReady = null; throw e; });
  await tableReady;
  const [r] = await sql(
    `INSERT INTO agros_rate_limits (key, count, window_end) VALUES ($1, 1, now() + make_interval(secs => $2))
     ON CONFLICT (key) DO UPDATE SET
       count = CASE WHEN agros_rate_limits.window_end < now() THEN 1 ELSE agros_rate_limits.count + 1 END,
       window_end = CASE WHEN agros_rate_limits.window_end < now() THEN now() + make_interval(secs => $2) ELSE agros_rate_limits.window_end END
     RETURNING count, GREATEST(1, CEIL(EXTRACT(EPOCH FROM (window_end - now()))))::int AS ttl`,
    [key, windowSeconds],
  );
  return [r?.count, r?.ttl];
}

// `who`: the signed-in account a limit belongs to. Without it the limit is counted for the internet address, which in
// Bangladesh a whole phone cell, office or hall can share, so a signed-in person must never be held to it.
export async function consumeRateLimit(req, { scope, limit, windowSeconds, who }, env = process.env, deps = {}) {
  const url = env.KV_REST_API_URL || env.UPSTASH_REDIS_REST_URL;
  const token = env.KV_REST_API_TOKEN || env.UPSTASH_REDIS_REST_TOKEN;
  if (!/^[a-z0-9_-]{1,32}$/.test(scope ?? '') || !Number.isInteger(limit) || limit < 1 || !Number.isInteger(windowSeconds) || windowSeconds < 1) return unavailable();
  const kind = rateStoreKind(env);
  if (!kind) return isHostedRuntime(env) ? unavailable() : { ok: true, remaining: limit };

  const ip = who ? `account:${who}` : clientIp(req, env);
  if (!ip) return unavailable();
  const digest = createHash('sha256').update(ip).digest('hex').slice(0, 32);
  const key = `fs360:rate:${scope}:${digest}`;

  try {
    if (kind === 'postgres') {
      const sql = deps.sql ?? sqlClient(env.DATABASE_URL || env.POSTGRES_URL);
      const [rawCount, rawTtl] = await consumePostgres(sql, `rl:${scope}:${digest}`, limit, windowSeconds);
      const count = Number(rawCount);
      if (!Number.isFinite(count) || count < 1) return unavailable();
      if (count <= limit) return { ok: true, remaining: limit - count };
      const ttl = Number(rawTtl);
      return { ok: false, status: 429, retryAfter: Number.isFinite(ttl) && ttl > 0 ? ttl : windowSeconds, error: 'request limit reached' };
    }
    const command = async (...parts) => {
      const response = await fetch(url, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify(parts),
        signal: AbortSignal.timeout(4000),
      });
      const data = await response.json();
      if (!response.ok || data.error) throw new Error('rate store unavailable');
      return data.result;
    };

    const [rawCount, rawTtl] = await command(
      'EVAL',
      "local n = redis.call('INCR', KEYS[1]); if n == 1 then redis.call('EXPIRE', KEYS[1], ARGV[1]); end; return {n, redis.call('TTL', KEYS[1])}",
      1,
      key,
      windowSeconds,
    );
    const count = Number(rawCount);
    if (!Number.isFinite(count) || count < 1) return unavailable();
    if (count <= limit) return { ok: true, remaining: limit - count };
    const ttl = Number(rawTtl);
    return { ok: false, status: 429, retryAfter: Number.isFinite(ttl) && ttl > 0 ? ttl : windowSeconds, error: 'request limit reached' };
  } catch {
    // Fail closed: provider keys must not be used when abuse protection is unavailable.
    return unavailable();
  }
}

export async function rateLimitResponse(req, res, options) {
  const result = await consumeRateLimit(req, options);
  if (result.ok) return null;
  if (result.retryAfter) res.setHeader('Retry-After', String(result.retryAfter));
  return res.status(result.status).json({ error: result.error, ...(result.retryAfter ? { retry_after_seconds: result.retryAfter } : {}) });
}
