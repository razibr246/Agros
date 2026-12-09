import test from 'node:test';
import assert from 'node:assert/strict';
import mcp from './mcp.js';
import gateway from './mcp-gateway.js';

delete process.env.VERCEL; delete process.env.VERCEL_ENV; delete process.env.KV_REST_API_URL; delete process.env.UPSTASH_REDIS_REST_URL;
process.env.NODE_ENV = 'test';
const resOf = () => { const r = { code: 0, body: null, headers: {}, ended: false }; r.status = (c) => { r.code = c; return r; }; r.json = (b) => { r.body = b; return r; }; r.end = () => { r.ended = true; return r; }; r.setHeader = (k, v) => { r.headers[k] = v; }; return r; };
const hit = async (h, req, extra) => { const res = resOf(); await h({ headers: {}, ...req }, res, extra); return res; };

test('/api/mcp: POST only, one message at a time, notifications get 202, tools answer', async () => {
  assert.equal((await hit(mcp, { method: 'GET' })).code, 405);
  assert.equal((await hit(mcp, { method: 'POST', body: '{bad' })).code, 400);
  assert.equal((await hit(mcp, { method: 'POST', body: [{ jsonrpc: '2.0', id: 1, method: 'ping' }] })).code, 400);
  assert.equal((await hit(mcp, { method: 'POST', body: 'x'.repeat(40000) })).code, 413);
  const note = await hit(mcp, { method: 'POST', body: { jsonrpc: '2.0', method: 'notifications/initialized' } });
  assert.equal(note.code, 202);
  assert.ok(note.ended);
  const init = await hit(mcp, { method: 'POST', body: { jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-06-18' } } });
  assert.equal(init.body.result.serverInfo.name, 'agros');
  const list = await hit(mcp, { method: 'POST', body: JSON.stringify({ jsonrpc: '2.0', id: 2, method: 'tools/list' }) });
  assert.ok(list.body.result.tools.length >= 8);
  assert.equal(init.headers['Cache-Control'], 'no-store');
});

test('/api/mcp is rate-limited and fails closed on a hosted build with no rate store', async () => {
  process.env.VERCEL = '1';
  try { assert.equal((await hit(mcp, { method: 'POST', body: { jsonrpc: '2.0', id: 1, method: 'ping' } })).code, 503); }
  finally { delete process.env.VERCEL; }
});

test('/api/mcp-gateway: refuses off servers, unknown tools, purchases and unapproved photo checks before any network call', async () => {
  let calls = 0;
  const fetchImpl = async () => { calls++; throw new Error('should not be called'); };
  const go = (body) => hit(gateway, { method: 'POST', body }, { fetchImpl });
  assert.equal((await go({ server: 'nuasense', tool: 'market_meta' })).code, 403);
  assert.equal((await go({ server: 'brainiac', tool: 'agriculture-intelligence_crop-yield-estimate' })).code, 403);
  assert.equal((await go({ server: 'faostat', tool: 'delete_everything' })).code, 403);
  assert.equal((await go({ server: 'kindwise', tool: 'buy_prepaid_pass' })).code, 403);
  assert.equal((await go({ server: 'kindwise', tool: 'diagnose_crop', arguments: { images: ['https://x/y.jpg'] } })).code, 409);
  assert.equal((await go({ server: 'faostat', tool: 'faostat_list_domains', arguments: 'x' })).code, 400);
  assert.equal((await hit(gateway, { method: 'GET' }, { fetchImpl })).code, 405);
  assert.equal(calls, 0);
});

test('/api/mcp-gateway: an allowed read-only call returns the source, region and time, marked untrusted', async () => {
  const fetchImpl = async (url, init) => {
    const m = JSON.parse(init.body);
    const body = m.method === 'initialize' ? { jsonrpc: '2.0', id: 1, result: {} } : m.method === 'tools/call' ? { jsonrpc: '2.0', id: 2, result: { content: [{ type: 'text', text: 'domains: QCL' }] } } : null;
    return { status: body ? 200 : 202, headers: { get: () => null }, text: async () => (body ? JSON.stringify(body) : '') };
  };
  const r = await hit(gateway, { method: 'POST', body: { server: 'faostat', tool: 'faostat_list_domains' } }, { fetchImpl });
  assert.equal(r.code, 200);
  assert.equal(r.body.untrusted, true);
  assert.equal(r.body.region, 'global');
  assert.match(r.body.url, /faostat/);
  assert.equal(r.body.text, 'domains: QCL');
});

test('/api/mcp-gateway: a photo check needing approval is refused on a hosted build even when approved', async () => {
  const r = await hit(gateway, { method: 'POST', body: { server: 'kindwise', tool: 'diagnose_crop', approvedByHuman: true } }, { fetchImpl: async () => { throw new Error('no'); }, env: { VERCEL: '1' } });
  assert.equal(r.code, 403);
});
