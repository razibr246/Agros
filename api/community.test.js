import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { makeCommunityHandler } from './_community.js';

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

describe('api/community', () => {
  it('returns demo mode when env missing and supports atomic truck pool join when live', async () => {
    const demoH = makeCommunityHandler({ env: {} });
    const r0 = mockRes();
    await demoH({ method: 'GET', query: { health: '1' } }, r0);
    assert.equal(r0.out.body.mode, 'demo');

    const h = makeCommunityHandler({
      env: LIVE_ENV,
      rateLimit: async () => ({ ok: true }),
      verify: async () => 'auth0|f1',
      bumpVer: async () => 2,
      sql: async (q) => {
        if (q.includes('FROM agros_users')) return [{ sub: 'auth0|f1', role: 'farmer', name_en: 'Rahim' }];
        if (q.includes('UPDATE agros_community_posts SET pool_current_kg')) return [{ id: 'POST-1', pool_current_kg: 1200 }];
        return [];
      },
    });
    const r1 = mockRes();
    await h({ method: 'POST', body: { op: 'join_pool', postId: 'POST-1', addKg: 200 } }, r1);
    assert.equal(r1.out.statusCode, 200);
    assert.equal(r1.out.body.post.pool_current_kg, 1200);

    // Composite (created_at, id) keyset pagination
    const { encodeCursor } = await import('./_platform.js');
    let capturedSql = '';
    const hRead = makeCommunityHandler({
      env: LIVE_ENV,
      rateLimit: async () => ({ ok: true }),
      cacheGet: async () => null,
      cacheSet: async () => true,
      sql: async (q) => {
        capturedSql = q;
        return [{ id: 'POST-2', created_at: '2026-12-10T00:00:00Z' }];
      },
    });
    const r2 = mockRes();
    await hRead({ method: 'GET', query: { cursor: encodeCursor('2026-12-11T00:00:00Z', 'POST-1') } }, r2);
    assert.equal(r2.out.statusCode, 200);
    assert.ok(capturedSql.includes('(created_at < $1::timestamptz OR (created_at = $1::timestamptz AND id > $2))'));
  });
});
