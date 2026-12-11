import test from 'node:test';
import assert from 'node:assert/strict';
import mcp from './mcp.js';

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
