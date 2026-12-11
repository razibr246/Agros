import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { makeAnalyticsHandler } from './_analytics.js';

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

describe('api/analytics', () => {
  it('enforces officer-only RBAC and returns live user & activity counts', async () => {
    const hNonOfficer = makeAnalyticsHandler({
      env: LIVE_ENV,
      rateLimit: async () => ({ ok: true }),
      verify: async () => 'auth0|farmer1',
      sql: async () => [],
    });
    const r403 = mockRes();
    await hNonOfficer({ method: 'GET', query: {} }, r403);
    assert.equal(r403.out.statusCode, 403);

    const hOfficer = makeAnalyticsHandler({
      env: LIVE_ENV,
      rateLimit: async () => ({ ok: true }),
      verify: async () => 'auth0|off1',
      cacheGet: async () => null,
      cacheSet: async () => true,
      sql: async (q) => {
        if (q.includes('FROM agros_officers WHERE sub')) return [{ upazila_id: 'godagari', district_id: 'rajshahi', designation: 'UAO' }];
        if (q.includes('total_users')) return [{ farmers: 1200, buyers: 350, total_users: 1550 }];
        if (q.includes('AS officers')) return [{ officers: 14 }];
        if (q.includes('AS active_lots')) return [{ active_lots: 85, total_kg: 42000 }];
        if (q.includes('AS total_orders')) return [{ total_orders: 410, total_volume_tk: 1850000 }];
        if (q.includes('GROUP BY district_id')) return [{ district_id: 'rajshahi', district_en: 'Rajshahi', farmers: 600, buyers: 120 }];
        if (q.includes('FROM agros_users ORDER BY')) return [{ sub: 'auth0|f1', role: 'farmer', name_en: 'Rahim', district_en: 'Rajshahi', upazila_en: 'Godagari' }];
        if (q.includes('FROM agros_audit_log')) return [{ seq: 1, entity_type: 'order', entity_id: 'ORD-1', action: 'place_order', chain_sha256: 'abc' }];
        return [];
      },
    });
    const r200 = mockRes();
    await hOfficer({ method: 'GET', query: {} }, r200);
    assert.equal(r200.out.statusCode, 200);
    assert.equal(r200.out.body.counts.farmers, 1200);
    assert.equal(r200.out.body.counts.buyers, 350);
    assert.equal(r200.out.body.recentActivity.length, 1);
  });
});
