import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { enqueueAction, flushQueue } from './offlineQueue.js';

describe('offlineQueue', () => {
  it('enqueues actions with idempotency keys and flushes when online', async () => {
    let q = enqueueAction([], { endpoint: '/api/market', op: 'publish_lot', payload: { cropId: 'maize', quantityKg: 500 } });
    q = enqueueAction(q, { endpoint: '/api/users', op: 'toggle_call', payload: {} });
    assert.equal(q.length, 2);
    assert.ok(q[0].idempotencyKey.startsWith('idem-'));

    const res = await flushQueue(q, async (item) => ({ ok: item.op === 'publish_lot' }));
    assert.equal(res.flushed, 1);
    assert.equal(res.failed, 1);
    assert.equal(res.remaining.length, 1);
    assert.equal(res.remaining[0].op, 'toggle_call');
    assert.equal(res.remaining[0].attempts, 1);
  });
});
