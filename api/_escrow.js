// Production bKash / Nagad Escrow Payment Webhook & Verification Endpoint:
//   GET  /api/escrow?health=1  -> { mode: 'live' | 'demo', missing }
//   POST /api/escrow           -> Verifies HMAC-SHA256 X-Agros-Signature + Idempotency-Key,
//                                 locks/confirms escrow on agros_orders, and writes SHA-256 audit log.
import { createHmac, timingSafeEqual } from 'node:crypto';
import { parseBody } from './_body.js';
import { consumeRateLimit } from './_rateLimit.js';
import { sqlClient, appendAuditLog, setSecurityHeaders, attachRequestId, sendErr, cleanText } from './_platform.js';

export const WEBHOOK_MAX_SKEW_SECONDS = 300;

export function missingEscrowConfig(env = process.env) {
  const need = {
    ESCROW_WEBHOOK_SECRET: env.ESCROW_WEBHOOK_SECRET,
    DATABASE_URL: env.DATABASE_URL,
  };
  return Object.entries(need).filter(([, v]) => !v).map(([k]) => k);
}

export function verifyWebhookSignature(rawPayload, signatureHex, secret, { timestamp = null, nowMs = Date.now(), maxSkewSeconds = WEBHOOK_MAX_SKEW_SECONDS } = {}) {
  if (!rawPayload || !signatureHex || !secret) return false;
  if (timestamp !== null && timestamp !== undefined && String(timestamp).trim() !== '') {
    const tsSec = Number(timestamp);
    if (!Number.isFinite(tsSec) || Math.abs(nowMs / 1000 - tsSec) > maxSkewSeconds) {
      return false;
    }
  }
  const bodyStr = typeof rawPayload === 'string' ? rawPayload : JSON.stringify(rawPayload);
  const signedInput = timestamp ? `${String(timestamp).trim()}.${bodyStr}` : bodyStr;
  const expected = createHmac('sha256', secret).update(signedInput).digest('hex');
  const a = Buffer.from(String(signatureHex).replace(/^sha256=/i, '').trim().toLowerCase(), 'utf8');
  const b = Buffer.from(expected.toLowerCase(), 'utf8');
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

export function makeEscrowHandler({
  env = process.env,
  sql: sqlIn,
  rateLimit = consumeRateLimit,
} = {}) {
  return async function handler(req, res) {
    setSecurityHeaders(res);
    attachRequestId(req, res);
    res.setHeader('Cache-Control', 'no-store');
    const missing = missingEscrowConfig(env);
    if (req.method === 'GET' && req.query?.health) {
      return res.status(200).json({ mode: missing.length ? 'demo' : 'live', missing });
    }
    if (missing.length) {
      return sendErr(res, 503, 'Escrow webhook is not live on this server yet.');
    }
    if (req.method !== 'POST') return sendErr(res, 405, 'Method not allowed.');

    const limit = await rateLimit(req, { scope: 'escrow_hook', limit: 120, windowSeconds: 60 }, env);
    if (!limit.ok) return sendErr(res, limit.status ?? 429, 'Too many requests.');

    const body = parseBody(req.body);
    if (!body.ok || !body.value || typeof body.value !== 'object' || Array.isArray(body.value)) {
      return sendErr(res, 400, 'Malformed JSON.');
    }

    const sig = String(req.headers?.['x-agros-signature'] ?? '');
    const tsHeader = req.headers?.['x-agros-timestamp'];
    const rawForSig = typeof req.rawBody === 'string' ? req.rawBody : body.value;
    if (!verifyWebhookSignature(rawForSig, sig, env.ESCROW_WEBHOOK_SECRET, { timestamp: tsHeader })) {
      return sendErr(res, 401, 'Invalid or expired webhook signature.');
    }

    const orderId = cleanText(body.value.orderId, 60);
    const provider = ['bkash', 'nagad'].includes(body.value.provider) ? body.value.provider : null;
    const trxId = cleanText(body.value.trxId, 80);
    const amountTk = Math.round(Number(body.value.amountTk) || 0);
    if (!orderId || !provider || !trxId || amountTk < 1) {
      return sendErr(res, 400, 'orderId, provider (bkash|nagad), trxId, and amountTk are required.');
    }

    const sql = sqlIn ?? sqlClient(env.DATABASE_URL);
    try {
      const [existing] = await sql('SELECT status_code, response FROM agros_idempotency WHERE key = $1', [`escrow:${trxId}`]);
      if (existing) {
        return res.status(existing.status_code).json(typeof existing.response === 'string' ? JSON.parse(existing.response) : existing.response);
      }

      const [ord] = await sql('SELECT id, total_tk, escrow_status, version FROM agros_orders WHERE id = $1', [orderId]);
      if (!ord) return sendErr(res, 404, 'Order not found.');
      if (ord.escrow_status === 'released' || ord.escrow_status === 'refunded') {
        return sendErr(res, 409, `Order escrow is already finalized (${ord.escrow_status}).`);
      }
      if (ord.total_tk !== amountTk) return sendErr(res, 400, 'Escrow amount mismatch.');

      const targetStatus = provider === 'bkash' ? 'held-bkash' : 'held-nagad';
      const [updated] = await sql(
        "UPDATE agros_orders SET escrow_status = $2, version = version + 1, updated_at = now() WHERE id = $1 AND version = $3 AND escrow_status NOT IN ('released', 'refunded') RETURNING id, escrow_status, version",
        [orderId, targetStatus, ord.version],
      );
      if (!updated) return sendErr(res, 409, 'Concurrent order update.');

      await appendAuditLog(sql, {
        entityType: 'order',
        entityId: orderId,
        actorSub: `webhook:${provider}`,
        actorRole: 'system',
        action: 'escrow_funded',
        payload: { trxId, amountTk, targetStatus },
      });

      const resp = { ok: true, order: updated, trxId };
      await sql(
        'INSERT INTO agros_idempotency (key, actor_sub, op, status_code, response) VALUES ($1,$2,$3,$4,$5::jsonb) ON CONFLICT (key) DO NOTHING',
        [`escrow:${trxId}`, `webhook:${provider}`, 'escrow_funded', 200, JSON.stringify(resp)],
      );
      return res.status(200).json(resp);
    } catch {
      return sendErr(res, 500, 'Escrow webhook error.');
    }
  };
}

export default makeEscrowHandler();
