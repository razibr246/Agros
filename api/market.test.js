import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { makeMarketHandler } from './_market.js';
import { sha256Hex, encodeCursor, decodeCursor, verifyAuditChain } from './_platform.js';

const LIVE_ENV = {
  AUTH0_DOMAIN: 'example.auth0.com',
  AUTH0_AUDIENCE: 'https://agros.example/api',
  DATABASE_URL: 'postgresql://user:pass@ep-cool.neon.tech/neondb',
  KV_REST_API_URL: 'https://redis.example.upstash.io',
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

describe('api/market', () => {
  it('enforces farmer-only lot publishing and optimistic locking on orders', async () => {
    const h = makeMarketHandler({
      env: LIVE_ENV,
      rateLimit: async () => ({ ok: true }),
      verify: async () => 'auth0|buyer1',
      bumpVer: async () => 2,
      sql: async (q) => {
        if (q.includes('FROM agros_users')) {
          return [{ sub: 'auth0|buyer1', role: 'buyer', name_en: 'Nadia', upazila_en: 'Dhaka', district_id: 'dhaka' }];
        }
        if (q.includes('SELECT * FROM agros_harvest_lots')) {
          return [{ id: 'LOT-1', farmer_sub: 'auth0|f1', quantity_kg: 500, farm_gate_price_tk: 31, bulk_discount_pct: 5, version: 1 }];
        }
        // Simulate concurrent buyer winning the optimistic lock
        if (q.includes('UPDATE agros_harvest_lots SET quantity_kg')) {
          return [];
        }
        return [];
      },
    });

    const forbidden = mockRes();
    await h({ method: 'POST', body: { op: 'publish_lot', cropId: 'maize', cropEn: 'Maize', quantityKg: 100, farmGatePriceTk: 30 } }, forbidden);
    assert.equal(forbidden.out.statusCode, 403);

    const conflict = mockRes();
    await h({ method: 'POST', body: { op: 'place_order', lotId: 'LOT-1', quantityKg: 100 } }, conflict);
    assert.equal(conflict.out.statusCode, 409);
  });

  it('verifies SHA-256 OTP hash before releasing escrow on confirm_delivery', async () => {
    const otpHash = sha256Hex('4321');
    const h = makeMarketHandler({
      env: LIVE_ENV,
      rateLimit: async () => ({ ok: true }),
      verify: async () => 'auth0|buyer1',
      sql: async (q) => {
        if (q.includes('FROM agros_users')) return [{ sub: 'auth0|buyer1', role: 'buyer', name_en: 'Nadia' }];
        if (q.includes('SELECT * FROM agros_orders')) return [{ id: 'ORD-1', buyer_sub: 'auth0|buyer1', escrow_status: 'held-bkash', otp_hash: otpHash, version: 1 }];
        if (q.includes('UPDATE agros_orders SET escrow_status')) return [{ id: 'ORD-1', escrow_status: 'released', pipeline_step: 4 }];
        if (q.includes('FROM agros_audit_log')) return [];
        return [];
      },
    });

    const badOtp = mockRes();
    await h({ method: 'POST', body: { op: 'confirm_delivery', orderId: 'ORD-1', otpCode: '0000' } }, badOtp);
    assert.equal(badOtp.out.statusCode, 403);

    const goodOtp = mockRes();
    await h({ method: 'POST', body: { op: 'confirm_delivery', orderId: 'ORD-1', otpCode: '4321' } }, goodOtp);
    assert.equal(goodOtp.out.statusCode, 200);
    assert.equal(goodOtp.out.body.order.escrow_status, 'released');
  });

  it('prevents duplicate escrow orders using Idempotency-Key and validates audit chains', async () => {
    const cur = encodeCursor('2026-12-09T10:00:00Z', 'LOT-1');
    assert.deepEqual(decodeCursor(cur), { ts: '2026-12-09T10:00:00Z', id: 'LOT-1' });
    assert.equal(decodeCursor('bad-cursor'), null);

    const cachedOrder = { order: { id: 'ORD-IDEM-1', total_tk: 1550 } };
    const h = makeMarketHandler({
      env: LIVE_ENV,
      rateLimit: async () => ({ ok: true }),
      verify: async () => 'auth0|buyer1',
      sql: async (q) => {
        if (q.includes('FROM agros_users')) return [{ sub: 'auth0|buyer1', role: 'buyer', name_en: 'Nadia' }];
        if (q.includes('FROM agros_idempotency')) return [{ status_code: 201, response: cachedOrder }];
        if (q.includes('FROM agros_officers')) return [];
        return [];
      },
    });

    const idemRes = mockRes();
    await h({ method: 'POST', headers: { 'idempotency-key': 'idem-123' }, body: { op: 'place_order', lotId: 'LOT-1', quantityKg: 50 } }, idemRes);
    assert.equal(idemRes.out.statusCode, 201);
    assert.equal(idemRes.out.body.order.id, 'ORD-IDEM-1');

    const auditForbidden = mockRes();
    await h({ method: 'GET', query: { op: 'audit', entityType: 'order', entityId: 'ORD-1' } }, auditForbidden);
    assert.equal(auditForbidden.out.statusCode, 403);

    const prev0 = '0'.repeat(64);
    const pSha = sha256Hex({ a: 1 });
    const cSha = sha256Hex(`${prev0}|order|ORD-1|auth0|b|buyer|place_order|${pSha}`);
    const validRow = { seq: 1, entity_type: 'order', entity_id: 'ORD-1', actor_sub: 'auth0|b', actor_role: 'buyer', action: 'place_order', payload_sha256: pSha, prev_sha256: prev0, chain_sha256: cSha };
    assert.equal(verifyAuditChain([validRow]).ok, true);
    assert.equal(verifyAuditChain([{ ...validRow, chain_sha256: 'tampered' }]).ok, false);
  });

  it('prevents self-orders, rolls back stock on insert failure, locks OTP after 5 misses, and blocks duplicate reviews', async () => {
    const queries = [];
    const hRollback = makeMarketHandler({
      env: LIVE_ENV,
      rateLimit: async () => ({ ok: true }),
      verify: async () => 'auth0|buyer1',
      sql: async (q, p) => {
        queries.push({ q, p });
        if (q.includes('FROM agros_users')) return [{ sub: 'auth0|buyer1', role: 'buyer', name_en: 'Nadia', upazila_en: 'Dhaka' }];
        if (q.includes('SELECT * FROM agros_harvest_lots')) return [{ id: 'LOT-1', farmer_sub: 'auth0|farmer2', quantity_kg: 500, farm_gate_price_tk: 30, bulk_discount_pct: 5, version: 1 }];
        if (q.includes('quantity_kg = quantity_kg - $2')) return [{ id: 'LOT-1' }];
        if (q.includes('INSERT INTO agros_orders')) throw new Error('simulated db blip');
        return [];
      },
    });
    const failedOrder = mockRes();
    await hRollback({ method: 'POST', body: { op: 'place_order', lotId: 'LOT-1', quantityKg: 100 } }, failedOrder);
    assert.equal(failedOrder.out.statusCode, 500);
    assert.ok(queries.some((x) => x.q.includes('quantity_kg = quantity_kg + $2')));

    const hGuards = makeMarketHandler({
      env: LIVE_ENV,
      rateLimit: async () => ({ ok: true }),
      verify: async () => 'auth0|u1',
      sql: async (q) => {
        if (q.includes('FROM agros_users')) return [{ sub: 'auth0|u1', role: 'farmer', name_en: 'Rahim', upazila_en: 'Godagari' }];
        if (q.includes('SELECT * FROM agros_harvest_lots')) return [{ id: 'LOT-OWN', farmer_sub: 'auth0|u1', quantity_kg: 200, version: 1 }];
        if (q.includes('SELECT * FROM agros_orders') && q.includes("escrow_status = 'released'")) return [{ id: 'ORD-REV', buyer_sub: 'auth0|u1', buyer_rating: 5 }];
        if (q.includes('SELECT * FROM agros_orders')) return [{ id: 'ORD-LOCK', buyer_sub: 'auth0|u1', escrow_status: 'held-bkash', otp_hash: sha256Hex('9999'), otp_attempts: 5, otp_locked_until: new Date(Date.now() + 600_000).toISOString(), version: 1 }];
        return [];
      },
    });
    const selfBuy = mockRes();
    await hGuards({ method: 'POST', body: { op: 'place_order', lotId: 'LOT-OWN', quantityKg: 10 } }, selfBuy);
    assert.equal(selfBuy.out.statusCode, 403);

    const lockedOtp = mockRes();
    await hGuards({ method: 'POST', body: { op: 'confirm_delivery', orderId: 'ORD-LOCK', otpCode: '9999' } }, lockedOtp);
    assert.equal(lockedOtp.out.statusCode, 429);

    const dupReview = mockRes();
    await hGuards({ method: 'POST', body: { op: 'submit_review', orderId: 'ORD-REV', rating: 1 } }, dupReview);
    assert.equal(dupReview.out.statusCode, 409);
  });
});
