import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { request } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createApp, clientIp } from './server.mjs';

let dir, server, base;
before(async () => {
  dir = mkdtempSync(join(tmpdir(), 'agros-dist-'));
  mkdirSync(join(dir, 'd', 'assets'), { recursive: true });
  writeFileSync(join(dir, 'd', 'index.html'), '<!doctype html>home');
  writeFileSync(join(dir, 'd', 'assets', 'a.js'), 'x'.repeat(5000));
  writeFileSync(join(dir, 'secret.txt'), 'secret');
  server = createApp({ dist: join(dir, 'd') });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  base = `http://127.0.0.1:${server.address().port}`;
});
after(() => { server.close(); server.closeAllConnections(); rmSync(dir, { recursive: true }); });
const raw = (path) => new Promise((r) => request(`${base}/`, { path }, (res) => { let b = ''; res.on('data', (c) => { b += c; }).on('end', () => r({ status: res.statusCode, b })); }).end());

test('pages carry the same security and cache headers as on Vercel', async () => {
  const home = await fetch(base);
  assert.equal(await home.text(), '<!doctype html>home');
  assert.equal(home.headers.get('x-frame-options'), 'DENY');
  assert.match(home.headers.get('content-security-policy'), /frame-ancestors 'none'/);
  const js = await fetch(`${base}/assets/a.js`);
  assert.match(js.headers.get('cache-control'), /immutable/);
  assert.equal((await js.text()).length, 5000);
  const part = await fetch(`${base}/assets/a.js`, { headers: { range: 'bytes=0-9' } });
  assert.equal(part.status, 206); assert.equal((await part.text()).length, 10);
  assert.equal((await fetch(base, { headers: { 'if-none-match': home.headers.get('etag') } })).status, 304);
});

test('nothing outside dist is served', async () => {
  for (const p of ['/../secret.txt', '/%2e%2e/secret.txt', '/..%2fsecret.txt', '/assets/..%2f..%2fsecret.txt', '/%2e%2e%2fsecret.txt']) {
    const r = await raw(p);
    assert.notEqual(r.b, 'secret', p); assert.ok(r.status >= 400, p);
  }
  assert.equal((await raw('/%zz')).status, 400);
});

test('functions answer through the vercel.json rewrites; private modules do not', async () => {
  const h = await (await fetch(`${base}/api/health`)).json();
  assert.equal(h.service, 'agros-api');
  const mcp = await (await fetch(`${base}/api/mcp`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{"jsonrpc":"2.0","id":1,"method":"tools/list"}' })).json();
  assert.ok(mcp.result.tools.length >= 5);
  for (const p of ['_n8n', 'nope', 'agent.test', '../package']) assert.equal((await fetch(`${base}/api/${p}`)).status, 404, p);
});

test('a visitor cannot choose their own address for the rate limit', () => {
  const req = { headers: { 'x-forwarded-for': '1.1.1.1, 2.2.2.2', 'x-real-ip': '3.3.3.3' }, socket: { remoteAddress: '9.9.9.9' } };
  assert.equal(clientIp(req, false), '9.9.9.9');
  assert.equal(clientIp(req, true), '2.2.2.2'); // the last hop is the one our own proxy added
});
