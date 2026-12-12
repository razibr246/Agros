import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import handler from './platform.js';

function mockRes() {
  const out = { statusCode: 200, headers: {}, body: null };
  return {
    out,
    setHeader(k, v) { out.headers[k] = v; },
    status(c) { out.statusCode = c; return this; },
    json(b) { out.body = b; return this; },
  };
}

describe('api/platform router', () => {
  it('rejects unsupported methods with 405 and unknown domains with 404', async () => {
    const r405 = mockRes();
    await handler({ method: 'DELETE', query: { domain: 'users' } }, r405);
    assert.equal(r405.out.statusCode, 405);

    const r404 = mockRes();
    await handler({ method: 'GET', query: { domain: 'unknown' } }, r404);
    assert.equal(r404.out.statusCode, 404);
  });

  it('routes /api/platform?domain=market&health=1 cleanly', async () => {
    const r = mockRes();
    await handler({ method: 'GET', query: { domain: 'market', health: '1' } }, r);
    assert.equal(r.out.statusCode, 200);
    assert.equal(r.out.body.mode, 'demo');
  });
});

it('keeps the deployment within the Hobby plan’s 12 Serverless Functions', async () => {
  const { readdirSync } = await import('node:fs');
  const fns = readdirSync(new URL('.', import.meta.url)).filter((f) => f.endsWith('.js') && !f.endsWith('.test.js') && !f.startsWith('_'));
  assert.ok(fns.length <= 12, `api/ has ${fns.length} functions (${fns.join(', ')}); route light ones through platform.js`);
});
