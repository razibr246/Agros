// Shared production platform layer for Agros (1M-10M user scale):
//   - Auth0 RS256 JWT verification via jose (never trusts request body for identity)
//   - Neon Serverless Postgres parameterized /sql HTTP client
//   - Upstash Redis read-through cache for hot marketplace & directory queries
//   - Tamper-evident SHA-256 hash-chained append-only audit log
import { createHash } from 'node:crypto';
import { createRemoteJWKSet, jwtVerify } from 'jose';

export const sha256Hex = (value) =>
  createHash('sha256').update(typeof value === 'string' ? value : JSON.stringify(value)).digest('hex');

export const sendErr = (res, status, en, bn = en) => res.status(status).json({ error: { en, bn } });

export function setSecurityHeaders(res) {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
}

export function encodeCursor(ts, id) {
  if (!ts || !id) return null;
  return Buffer.from(JSON.stringify([String(ts), String(id)]), 'utf8').toString('base64url');
}

export function decodeCursor(raw) {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(Buffer.from(String(raw), 'base64url').toString('utf8'));
    if (Array.isArray(parsed) && parsed.length === 2 && typeof parsed[0] === 'string' && typeof parsed[1] === 'string') {
      return { ts: parsed[0], id: parsed[1] };
    }
    return null;
  } catch {
    return null;
  }
}

export function missingPlatformConfig(env = process.env) {
  const need = {
    AUTH0_DOMAIN: env.AUTH0_DOMAIN,
    AUTH0_AUDIENCE: env.AUTH0_AUDIENCE,
    DATABASE_URL: env.DATABASE_URL,
    RATE_LIMIT_STORE: env.KV_REST_API_URL || env.UPSTASH_REDIS_REST_URL,
  };
  return Object.entries(need)
    .filter(([, v]) => !v)
    .map(([k]) => k);
}

let cachedJwks = null;
export async function verifyPlatformToken(req, env = process.env, { keySet } = {}) {
  const h = String(req.headers?.authorization ?? '');
  const m = /^Bearer ([\w-]+\.[\w-]+\.[\w-]+)$/.exec(h);
  if (!m) return null;
  const domain = String(env.AUTH0_DOMAIN || '').replace(/^https?:\/\//, '').replace(/\/$/, '');
  if (!domain && !keySet) return null;
  cachedJwks ??= createRemoteJWKSet(new URL(`https://${domain}/.well-known/jwks.json`));
  try {
    const { payload } = await jwtVerify(m[1], keySet ?? cachedJwks, {
      issuer: `https://${domain}/`,
      audience: env.AUTH0_AUDIENCE,
      algorithms: ['RS256'],
    });
    return typeof payload.sub === 'string' && payload.sub ? payload.sub : null;
  } catch {
    return null;
  }
}

export function sqlClient(url, fetchFn = fetch) {
  const host = new URL(url).host;
  return async (query, params = []) => {
    const r = await fetchFn(`https://${host}/sql`, {
      method: 'POST',
      headers: { 'Neon-Connection-String': url, 'Content-Type': 'application/json' },
      body: JSON.stringify({ query, params }),
      signal: AbortSignal.timeout(8000),
    });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(`db ${r.status}`);
    const rows = j.rows ?? [];
    if (rows.length && Array.isArray(rows[0])) {
      return rows.map((row) => Object.fromEntries((j.fields ?? []).map((f, i) => [f.name, row[i]])));
    }
    return rows;
  };
}

function redisCreds(env) {
  const url = env.KV_REST_API_URL || env.UPSTASH_REDIS_REST_URL;
  const token = env.KV_REST_API_TOKEN || env.UPSTASH_REDIS_REST_TOKEN;
  return url && token ? { url, token } : null;
}

export async function redisCacheGet(key, env = process.env, fetchFn = fetch) {
  const creds = redisCreds(env);
  if (!creds) return null;
  try {
    const r = await fetchFn(creds.url, {
      method: 'POST',
      headers: { Authorization: `Bearer ${creds.token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(['GET', key]),
      signal: AbortSignal.timeout(2000),
    });
    const j = await r.json();
    if (!r.ok || !j.result) return null;
    return JSON.parse(j.result);
  } catch {
    return null;
  }
}

export async function redisCacheSet(key, value, ttlSeconds = 20, env = process.env, fetchFn = fetch) {
  const creds = redisCreds(env);
  if (!creds) return false;
  try {
    await fetchFn(creds.url, {
      method: 'POST',
      headers: { Authorization: `Bearer ${creds.token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(['SET', key, JSON.stringify(value), 'EX', String(ttlSeconds)]),
      signal: AbortSignal.timeout(2000),
    });
    return true;
  } catch {
    return false;
  }
}

export async function redisCacheDel(key, env = process.env, fetchFn = fetch) {
  const creds = redisCreds(env);
  if (!creds) return false;
  try {
    await fetchFn(creds.url, {
      method: 'POST',
      headers: { Authorization: `Bearer ${creds.token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(['DEL', key]),
      signal: AbortSignal.timeout(2000),
    });
    return true;
  } catch {
    return false;
  }
}

export async function getCacheVersion(namespace, env = process.env, fetchFn = fetch) {
  const creds = redisCreds(env);
  if (!creds) return 1;
  try {
    const r = await fetchFn(creds.url, {
      method: 'POST',
      headers: { Authorization: `Bearer ${creds.token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(['GET', `agros:ver:${namespace}`]),
      signal: AbortSignal.timeout(1500),
    });
    const j = await r.json();
    const v = Number(j.result);
    return Number.isFinite(v) && v >= 1 ? v : 1;
  } catch {
    return 1;
  }
}

export async function bumpCacheVersion(namespace, env = process.env, fetchFn = fetch) {
  const creds = redisCreds(env);
  if (!creds) return 1;
  try {
    const r = await fetchFn(creds.url, {
      method: 'POST',
      headers: { Authorization: `Bearer ${creds.token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(['INCR', `agros:ver:${namespace}`]),
      signal: AbortSignal.timeout(1500),
    });
    const j = await r.json();
    return Number(j.result) || 1;
  } catch {
    return 1;
  }
}

export function verifyAuditChain(rows = []) {
  let expectedPrev = '0'.repeat(64);
  for (const row of rows) {
    if (row.prev_sha256 !== expectedPrev) return { ok: false, brokenAtSeq: row.seq };
    const expectedChain = sha256Hex(
      `${row.prev_sha256}|${row.entity_type}|${row.entity_id}|${row.actor_sub}|${row.actor_role}|${row.action}|${row.payload_sha256}`,
    );
    if (row.chain_sha256 !== expectedChain) return { ok: false, brokenAtSeq: row.seq };
    expectedPrev = row.chain_sha256;
  }
  return { ok: true, count: rows.length };
}

export async function appendAuditLog(sql, { entityType, entityId, actorSub, actorRole, action, payload }) {
  const [prev] = await sql(
    'SELECT chain_sha256 FROM agros_audit_log WHERE entity_type = $1 AND entity_id = $2 ORDER BY seq DESC LIMIT 1',
    [entityType, entityId],
  );
  const prevSha = prev?.chain_sha256 || '0'.repeat(64);
  const payloadSha = sha256Hex(payload ?? {});
  const chainSha = sha256Hex(`${prevSha}|${entityType}|${entityId}|${actorSub}|${actorRole}|${action}|${payloadSha}`);
  await sql(
    'INSERT INTO agros_audit_log (entity_type, entity_id, actor_sub, actor_role, action, payload_sha256, prev_sha256, chain_sha256) VALUES ($1,$2,$3,$4,$5,$6,$7,$8)',
    [entityType, entityId, actorSub, actorRole, action, payloadSha, prevSha, chainSha],
  );
  return chainSha;
}

export function cleanText(v, max = 160) {
  return String(v ?? '')
    .replace(/[\u0000-\u001F\u007F]/g, '')
    .trim()
    .slice(0, max);
}
