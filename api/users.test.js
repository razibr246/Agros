import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { makeUsersHandler, validateUserInput } from './_users.js';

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

describe('api/users', () => {
  it('returns demo mode on health probe when env is missing and 503 otherwise', async () => {
    const h = makeUsersHandler({ env: {} });
    const r1 = mockRes();
    await h({ method: 'GET', query: { health: '1' } }, r1);
    assert.equal(r1.out.statusCode, 200);
    assert.equal(r1.out.body.mode, 'demo');

    const r2 = mockRes();
    await h({ method: 'GET', query: { op: 'profiles' } }, r2);
    assert.equal(r2.out.statusCode, 503);
  });

  it('prevents officer self-registration in validateUserInput', () => {
    const bad = validateUserInput({ role: 'officer', nameEn: 'Evil', upazilaId: 'godagari' });
    assert.equal(bad.ok, false);
    assert.ok(bad.errors.role);

    const good = validateUserInput({ role: 'farmer', nameEn: 'Rahim Uddin', upazilaId: 'godagari', phone: '01712345678' });
    assert.equal(good.ok, true);
    assert.equal(good.value.districtId, 'rajshahi');
  });

  it('serves cached keyset-paginated farmer profiles', async () => {
    const h = makeUsersHandler({
      env: LIVE_ENV,
      rateLimit: async () => ({ ok: true }),
      cacheGet: async () => ({ profiles: [{ sub: 'auth0|1', name_en: 'Rahim' }], nextCursor: null }),
    });
    const r = mockRes();
    await h({ method: 'GET', query: { op: 'profiles', district: 'rajshahi' } }, r);
    assert.equal(r.out.statusCode, 200);
    assert.equal(r.out.body.profiles.length, 1);
  });

  it('rejects unauthenticated writes with 401 and toggles call availability with audit log', async () => {
    const queries = [];
    const h = makeUsersHandler({
      env: LIVE_ENV,
      rateLimit: async () => ({ ok: true }),
      verify: async (req) => (req.headers?.authorization === 'Bearer ok' ? 'auth0|farmer1' : null),
      bumpVer: async () => 2,
      sql: async (q, params) => {
        queries.push({ q, params });
        if (q.includes('UPDATE agros_users SET call_available')) return [{ sub: 'auth0|farmer1', call_available: false, version: 2 }];
        if (q.includes('FROM agros_audit_log')) return [];
        return [];
      },
    });

    const unauth = mockRes();
    await h({ method: 'POST', headers: {}, body: { op: 'toggle_call' } }, unauth);
    assert.equal(unauth.out.statusCode, 401);

    const ok = mockRes();
    await h({ method: 'POST', headers: { authorization: 'Bearer ok' }, body: { op: 'toggle_call' } }, ok);
    assert.equal(ok.out.statusCode, 200);
    assert.equal(ok.out.body.user.call_available, false);
    assert.equal(ok.out.headers['X-Content-Type-Options'], 'nosniff');
    assert.equal(ok.out.headers['X-Frame-Options'], 'DENY');
    assert.ok(ok.out.headers['X-Request-Id']);
    assert.ok(queries.some((x) => x.q.includes('INSERT INTO agros_audit_log')));
  });

  it('uses composite (rating, sub) keyset pagination instead of skipping rows', async () => {
    const { encodeCursor } = await import('./_platform.js');
    let capturedSql = '';
    let capturedParams = [];
    const h = makeUsersHandler({
      env: LIVE_ENV,
      rateLimit: async () => ({ ok: true }),
      cacheGet: async () => null,
      cacheSet: async () => true,
      sql: async (q, params) => {
        capturedSql = q;
        capturedParams = params;
        return [{ sub: 'auth0|u2', rating: '4.50' }];
      },
    });
    const r = mockRes();
    await h({ method: 'GET', query: { op: 'profiles', cursor: encodeCursor('4.80', 'auth0|u1'), limit: '10' } }, r);
    assert.equal(r.out.statusCode, 200);
    assert.ok(capturedSql.includes('(rating < $1 OR (rating = $1 AND sub > $2))'));
    assert.equal(capturedParams[0], 4.8);
    assert.equal(capturedParams[1], 'auth0|u1');
  });
});
