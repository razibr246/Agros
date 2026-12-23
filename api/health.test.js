import test from 'node:test';
import assert from 'node:assert/strict';
import handler, { buildHealthReport } from './_health.js';

function response() {
  return {
    statusCode: 200,
    headers: {},
    body: null,
    setHeader(name, value) { this.headers[name] = value; },
    status(code) { this.statusCode = code; return this; },
    json(body) { this.body = body; return this; },
  };
}

test('buildHealthReport never leaks secrets and reports hosted rateLimitReady accurately', () => {
  const local = buildHealthReport({ GEMINI_API_KEY: 'secret-key-value' });
  assert.equal(local.ok, true);
  assert.equal(local.aiReady, true);
  assert.equal(local.capabilities.geminiKeysConfigured, 1);
  assert.doesNotMatch(JSON.stringify(local), /secret-key-value/);

  const prodNoRedis = buildHealthReport({ VERCEL_ENV: 'production', GEMINI_API_KEY: 'k1' });
  assert.equal(prodNoRedis.ok, false);
  assert.equal(prodNoRedis.rateLimitReady, false);

  const prodDb = buildHealthReport({ VERCEL_ENV: 'production', GEMINI_API_KEY: 'k1', DATABASE_URL: 'postgres://u:secret-pass@db.example.com/x' });
  assert.equal(prodDb.ok, true);
  assert.equal(prodDb.rateStore, 'postgres');
  assert.doesNotMatch(JSON.stringify(prodDb), /secret-pass/);

  const prodOk = buildHealthReport({
    VERCEL_ENV: 'production',
    GEMINI_API_KEY: 'k1',
    UPSTASH_REDIS_REST_URL: 'https://redis.example.com',
    UPSTASH_REDIS_REST_TOKEN: 'tok',
  });
  assert.equal(prodOk.ok, true);
  assert.equal(prodOk.capabilities.upstash, true);
});

test('api/health rejects non-GET/HEAD methods with 405 and sets no-store', async () => {
  const res405 = response();
  await handler({ method: 'POST', headers: {} }, res405);
  assert.equal(res405.statusCode, 405);
  assert.equal(res405.headers['Cache-Control'], 'no-store');

  const res200 = response();
  await handler({ method: 'GET', headers: {} }, res200);
  assert.equal(res200.statusCode, 200);
  assert.equal(res200.body.service, 'agros-api');
  assert.equal(res200.body.platformDomains, 15);
  assert.equal(res200.body.schemaVersion, '2026-12-enterprise');
  assert.equal(res200.body.security.doubleEntryLedger, true);
  assert.equal(res200.body.security.immutableAuditTriggers, true);
});
