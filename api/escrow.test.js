import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { makeEscrowHandler, verifyWebhookSignature } from './_escrow.js';

const SECRET = 'test-webhook-secret-32chars';
const LIVE_ENV = {
  ESCROW_WEBHOOK_SECRET: SECRET,
  DATABASE_URL: 'postgresql://user:pass@ep-cool.neon.tech/neondb',
};

function mockRes() {
  const out = { statusCode: 200, headers: {}, body: null };
  return {
    out,
    setHeader(k, v) { out.headers[k] = v; },
    status(c) { out.statusCode = c; return this; },
    json(b) { out.body = b; return this; },
  };
}

describe('api/escrow', () => {
  it('verifies HMAC-SHA256 signatures and rejects tampered payloads', async () => {
    const payload = { orderId: 'ORD-1', provider: 'bkash', trxId: 'TRX-99', amountTk: 1900 };
    const sig = createHmac('sha256', SECRET).update(JSON.stringify(payload)).digest('hex');
    assert.equal(verifyWebhookSignature(payload, sig, SECRET), true);
    assert.equal(verifyWebhookSignature(payload, 'bad-sig', SECRET), false);

    const h = makeEscrowHandler({
      env: LIVE_ENV,
      rateLimit: async () => ({ ok: true }),
      sql: async (q) => {
        if (q.includes('FROM agros_idempotency')) return [];
        if (q.includes('SELECT id, total_tk')) return [{ id: 'ORD-1', total_tk: 1900, escrow_status: 'held-bkash', version: 1 }];
        if (q.includes('UPDATE agros_orders')) return [{ id: 'ORD-1', escrow_status: 'held-bkash', version: 2 }];
        if (q.includes('FROM agros_audit_log')) return [];
        return [];
      },
    });

    const bad = mockRes();
    await h({ method: 'POST', headers: { 'x-agros-signature': 'deadbeef' }, body: payload }, bad);
    assert.equal(bad.out.statusCode, 401);

    const good = mockRes();
    await h({ method: 'POST', headers: { 'x-agros-signature': sig }, body: payload }, good);
    assert.equal(good.out.statusCode, 200);
    assert.equal(good.out.body.ok, true);
    assert.equal(good.out.body.trxId, 'TRX-99');

    // Timestamped replay guard rejects stale webhooks
    const nowSec = Math.floor(Date.now() / 1000);
    const staleSec = String(nowSec - 900);
    const staleSig = createHmac('sha256', SECRET).update(`${staleSec}.${JSON.stringify(payload)}`).digest('hex');
    assert.equal(verifyWebhookSignature(payload, staleSig, SECRET, { timestamp: staleSec }), false);
    const freshSec = String(nowSec);
    const freshSig = createHmac('sha256', SECRET).update(`${freshSec}.${JSON.stringify(payload)}`).digest('hex');
    assert.equal(verifyWebhookSignature(payload, freshSig, SECRET, { timestamp: freshSec }), true);

    // Released orders cannot be reverted by delayed/replayed webhooks
    const hReleased = makeEscrowHandler({
      env: LIVE_ENV,
      rateLimit: async () => ({ ok: true }),
      sql: async (q) => {
        if (q.includes('FROM agros_idempotency')) return [];
        if (q.includes('SELECT id, total_tk')) return [{ id: 'ORD-REL', total_tk: 1900, escrow_status: 'released', version: 4 }];
        return [];
      },
    });
    const relRes = mockRes();
    await hReleased({ method: 'POST', headers: { 'x-agros-signature': freshSig, 'x-agros-timestamp': freshSec }, body: payload }, relRes);
    assert.equal(relRes.out.statusCode, 409);
  });
});
