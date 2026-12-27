import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import handler from './platform.js';
import {
  attachRequestId,
  encodeCursor,
  enqueueOutboxEvent,
  isRetryableSqlStatus,
  isValidBareHostname,
  newEntityId,
  recordLedgerEntry,
  safeEqualHex,
  sqlClient,
  verifyPlatformToken,
} from './_platform.js';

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
    assert.ok(r.out.headers['X-Request-Id']);
    assert.ok(r.out.headers['Strict-Transport-Security']);
  });

  it('retries transient Neon SQL errors and rejects invalid protocols', async () => {
    assert.throws(() => sqlClient('http://insecure.example.com/sql'), /Invalid PostgreSQL/);
    assert.equal(isRetryableSqlStatus(503), true);
    assert.equal(isRetryableSqlStatus(400, '40001'), true);
    assert.equal(isRetryableSqlStatus(400, '23505'), false);

    let calls = 0;
    const sql = sqlClient(
      'postgresql://u:p@ep-test.neon.tech/neondb',
      async () => {
        calls += 1;
        if (calls === 1) return { ok: false, status: 503, json: async () => ({ message: 'cold start' }) };
        return { ok: true, status: 200, json: async () => ({ rows: [[42]], fields: [{ name: 'n' }] }) };
      },
      { maxRetries: 2, sleep: async () => {} },
    );
    const rows = await sql('SELECT 42 AS n');
    assert.equal(calls, 2);
    assert.deepEqual(rows, [{ n: 42 }]);
  });

  it('provides timing-safe hex comparison, valid host checks, unique ids, ledger and outbox helpers', async () => {
    assert.equal(safeEqualHex('abcd', 'ABCD'), true);
    assert.equal(safeEqualHex('abcd', 'abce'), false);
    assert.equal(safeEqualHex('', ''), false);
    assert.equal(isValidBareHostname('tenant.us.auth0.com'), true);
    assert.equal(isValidBareHostname('https://tenant.auth0.com/'), false);
    assert.notEqual(newEntityId('ORD'), newEntityId('ORD'));
    assert.ok(encodeCursor(4.8, 'sub1'));
    assert.equal(attachRequestId({ headers: { 'x-request-id': 'trace-123' } }, mockRes()), 'trace-123');

    const ledgerCalls = [];
    await recordLedgerEntry(async (q, p) => { ledgerCalls.push({ q, p }); return [{ seq: 1, tx_id: 'tx-1' }]; }, {
      txId: 'tx-1',
      orderId: 'ORD-1',
      debitAccount: 'escrow:bkash',
      creditAccount: 'farmer:f1',
      amountTk: 1200,
      entryKind: 'escrow_release',
      idempotencyKey: 'led-1',
    });
    assert.ok(ledgerCalls[0].q.includes('agros_ledger_entries'));
    await assert.rejects(() => recordLedgerEntry(async () => [], {
      txId: 'tx-2',
      debitAccount: 'same',
      creditAccount: 'same',
      amountTk: 100,
      entryKind: 'escrow_fund',
      idempotencyKey: 'led-2',
    }));

    const outboxCalls = [];
    await enqueueOutboxEvent(async (q, p) => { outboxCalls.push({ q, p }); return [{ id: 1, status: 'pending' }]; }, {
      eventType: 'order.escrow_funded',
      aggregateType: 'order',
      aggregateId: 'ORD-1',
      dedupeKey: 'evt-1',
      payload: { totalTk: 1200 },
    });
    assert.ok(outboxCalls[0].q.includes('agros_outbox_events'));
  });

  it('verifyPlatformToken fails closed when AUTH0_AUDIENCE is empty', async () => {
    const req = { headers: { authorization: 'Bearer aaa.bbb.ccc' } };
    let verified = false;
    const sub = await verifyPlatformToken(
      req,
      { AUTH0_DOMAIN: 'tenant.us.auth0.com', AUTH0_AUDIENCE: '' },
      { keySet: async () => { verified = true; } },
    );
    assert.equal(sub, null);
    assert.equal(verified, false);
  });
});

it('keeps the deployment within the Hobby plan’s 12 Serverless Functions', async () => {
  const { readdirSync } = await import('node:fs');
  const fns = readdirSync(new URL('.', import.meta.url)).filter((f) => f.endsWith('.js') && !f.endsWith('.test.js') && !f.startsWith('_'));
  assert.ok(fns.length <= 12, `api/ has ${fns.length} functions (${fns.join(', ')}); route light ones through platform.js`);
});
