// Shared production platform layer for Agros (1M-10M user scale):
//   - Auth0 RS256 JWT verification via jose (per-domain JWKS cache, never trusts request body for identity)
//   - Neon Serverless Postgres parameterized /sql HTTP client with transient retry + exponential backoff
//   - Upstash Redis read-through cache with O(1) namespace versioning
//   - Tamper-evident SHA-256 hash-chained append-only audit log + timing-safe comparisons
//   - Double-entry escrow ledger & transactional outbox helpers
import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import { createRemoteJWKSet, jwtVerify } from 'jose';

export const sha256Hex = (value) =>
  createHash('sha256').update(typeof value === 'string' ? value : JSON.stringify(value)).digest('hex');

export function safeEqualHex(a, b) {
  const bufA = Buffer.from(String(a ?? '').trim().toLowerCase(), 'utf8');
  const bufB = Buffer.from(String(b ?? '').trim().toLowerCase(), 'utf8');
  if (bufA.length === 0 || bufA.length !== bufB.length) return false;
  return timingSafeEqual(bufA, bufB);
}

export function newEntityId(prefix, bytes = 4) {
  return `${prefix}-${Date.now().toString(36).toUpperCase()}-${randomBytes(bytes).toString('hex').toUpperCase()}`;
}

export const sendErr = (res, status, en, bn = en) => res.status(status).json({ error: { en, bn } });

export function attachRequestId(req, res) {
  const incoming = String(req?.headers?.['x-request-id'] ?? '').replace(/[^a-zA-Z0-9._-]/g, '').slice(0, 64);
  const id = incoming || `req-${randomBytes(8).toString('hex')}`;
  if (typeof res?.setHeader === 'function') res.setHeader('X-Request-Id', id);
  return id;
}

export function setSecurityHeaders(res) {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('X-DNS-Prefetch-Control', 'off');
  res.setHeader('Strict-Transport-Security', 'max-age=63072000; includeSubDomains; preload');
  res.setHeader('Permissions-Policy', 'camera=(self), microphone=(self), geolocation=(self)');
}

export function encodeCursor(a, b) {
  if (a === undefined || a === null || a === '' || b === undefined || b === null || b === '') return null;
  return Buffer.from(JSON.stringify([String(a), String(b)]), 'utf8').toString('base64url');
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

const HOSTNAME_RE = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)+$/i;
const jwksByDomain = new Map();

export function isValidBareHostname(domain) {
  return typeof domain === 'string' && domain.length <= 253 && HOSTNAME_RE.test(domain);
}

export async function verifyPlatformToken(req, env = process.env, { keySet } = {}) {
  const h = String(req.headers?.authorization ?? '');
  const m = /^Bearer ([\w-]+\.[\w-]+\.[\w-]+)$/.exec(h);
  if (!m) return null;
  const domain = String(env.AUTH0_DOMAIN || '').replace(/^https?:\/\//, '').replace(/\/$/, '').trim();
  const audience = String(env.AUTH0_AUDIENCE || '').trim();
  if ((!domain || !isValidBareHostname(domain)) && !keySet) return null;
  if (!audience) return null; // fail closed: never skip JWT aud claim verification
  let resolvedKeySet = keySet;
  if (!resolvedKeySet) {
    resolvedKeySet = jwksByDomain.get(domain);
    if (!resolvedKeySet) {
      resolvedKeySet = createRemoteJWKSet(new URL(`https://${domain}/.well-known/jwks.json`));
      jwksByDomain.set(domain, resolvedKeySet);
    }
  }
  try {
    const { payload } = await jwtVerify(m[1], resolvedKeySet, {
      issuer: `https://${domain}/`,
      audience,
      algorithms: ['RS256'],
    });
    return typeof payload.sub === 'string' && payload.sub ? payload.sub : null;
  } catch {
    return null;
  }
}

export function isRetryableSqlStatus(status, pgCode = '') {
  if ([429, 502, 503, 504].includes(status)) return true;
  // PostgreSQL serialization_failure (40001) and deadlock_detected (40P01)
  return pgCode === '40001' || pgCode === '40P01';
}

const defaultSleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

export function sqlClient(url, fetchFn = fetch, { maxRetries = 2, timeoutMs = 8000, sleep = defaultSleep } = {}) {
  const parsed = new URL(url);
  if (!['postgres:', 'postgresql:'].includes(parsed.protocol)) {
    throw new Error('Invalid PostgreSQL connection URL protocol');
  }
  const host = parsed.host;
  if (!host) throw new Error('Missing database host');

  const exec = async (query, params = []) => {
    if (typeof query !== 'string' || !query.trim()) throw new Error('Query must be a non-empty string');
    if (!Array.isArray(params)) throw new Error('Query params must be an array');

    let attempt = 0;
    while (true) {
      try {
        const r = await fetchFn(`https://${host}/sql`, {
          method: 'POST',
          headers: { 'Neon-Connection-String': url, 'Content-Type': 'application/json' },
          body: JSON.stringify({ query, params }),
          signal: AbortSignal.timeout(timeoutMs),
        });
        const j = await r.json().catch(() => ({}));
        if (!r.ok) {
          const pgCode = String(j?.code ?? '');
          if (attempt < maxRetries && isRetryableSqlStatus(r.status, pgCode)) {
            attempt += 1;
            await sleep(40 * (2 ** (attempt - 1)) + Math.floor(Math.random() * 25));
            continue;
          }
          const err = new Error(`db ${r.status}${pgCode ? ` (${pgCode})` : ''}`);
          err.status = r.status;
          err.pgCode = pgCode;
          throw err;
        }
        const rows = j.rows ?? [];
        if (rows.length && Array.isArray(rows[0])) {
          return rows.map((row) => Object.fromEntries((j.fields ?? []).map((f, i) => [f.name, row[i]])));
        }
        return rows;
      } catch (err) {
        const isTransient = !err?.status && (err?.name === 'AbortError' || err?.name === 'TimeoutError' || err?.name === 'TypeError');
        if (attempt < maxRetries && isTransient) {
          attempt += 1;
          await sleep(40 * (2 ** (attempt - 1)) + Math.floor(Math.random() * 25));
          continue;
        }
        throw err;
      }
    }
  };

  return exec;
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
    const r = await fetchFn(creds.url, {
      method: 'POST',
      headers: { Authorization: `Bearer ${creds.token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(['SET', key, JSON.stringify(value), 'EX', String(Math.max(1, Math.round(ttlSeconds)))]),
      signal: AbortSignal.timeout(2000),
    });
    return r.ok;
  } catch {
    return false;
  }
}

export async function redisCacheDel(key, env = process.env, fetchFn = fetch) {
  const creds = redisCreds(env);
  if (!creds) return false;
  try {
    const r = await fetchFn(creds.url, {
      method: 'POST',
      headers: { Authorization: `Bearer ${creds.token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(['DEL', key]),
      signal: AbortSignal.timeout(2000),
    });
    return r.ok;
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
    if (!safeEqualHex(row.chain_sha256, expectedChain)) return { ok: false, brokenAtSeq: row.seq };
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

export async function recordLedgerEntry(sql, {
  txId,
  orderId = null,
  debitAccount,
  creditAccount,
  amountTk,
  entryKind,
  idempotencyKey,
  meta = {},
}) {
  const amt = Number(amountTk);
  if (!Number.isFinite(amt) || amt <= 0) throw new Error('Ledger amount must be > 0');
  if (!debitAccount || !creditAccount || debitAccount === creditAccount) {
    throw new Error('Ledger debit and credit accounts must be distinct');
  }
  const [row] = await sql(
    `INSERT INTO agros_ledger_entries (tx_id, order_id, debit_account, credit_account, amount_tk, entry_kind, idempotency_key, meta)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8::jsonb)
     ON CONFLICT (idempotency_key) DO NOTHING
     RETURNING seq, tx_id, idempotency_key`,
    [txId, orderId, debitAccount, creditAccount, amt, entryKind, idempotencyKey, JSON.stringify(meta)],
  );
  return row ?? null;
}

export async function enqueueOutboxEvent(sql, {
  eventType,
  aggregateType,
  aggregateId,
  dedupeKey = null,
  payload = {},
}) {
  const [row] = await sql(
    `INSERT INTO agros_outbox_events (event_type, aggregate_type, aggregate_id, dedupe_key, payload)
     VALUES ($1,$2,$3,$4,$5::jsonb)
     ON CONFLICT (dedupe_key) DO NOTHING
     RETURNING id, status`,
    [eventType, aggregateType, aggregateId, dedupeKey, JSON.stringify(payload)],
  );
  return row ?? null;
}

export function cleanText(v, max = 160) {
  return String(v ?? '')
    .replace(/[\u0000-\u001F\u007F]/g, '')
    .trim()
    .slice(0, max);
}
