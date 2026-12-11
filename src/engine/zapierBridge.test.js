import test from 'node:test';
import assert from 'node:assert/strict';
import { dispatchZapierEvent, ZAPIER_EVENTS } from './zapierBridge.js';

test('dispatchZapierEvent requires explicit human approval and valid event', async () => {
  const badEvent = await dispatchZapierEvent({ event: 'invalid_event', approvedByHuman: true });
  assert.equal(badEvent.ok, false);
  assert.equal(badEvent.status, 400);

  const noApproval = await dispatchZapierEvent({ event: 'buyer_order_escrow', approvedByHuman: false });
  assert.equal(noApproval.ok, false);
  assert.equal(noApproval.status, 403);
});

test('dispatchZapierEvent strips image blobs and handles live & queued-offline responses', async () => {
  assert.ok(ZAPIER_EVENTS.buyer_order_escrow);
  assert.ok(ZAPIER_EVENTS.exchange_transfer_dispatch);

  let sentBody = null;
  const live = await dispatchZapierEvent({
    event: 'buyer_order_escrow',
    lang: 'en',
    approvedByHuman: true,
    payload: { orderId: 'ORD-101', image: 'base64-blob', croppedImageB64: 'blob2' },
    fetchImpl: async (_url, init) => {
      sentBody = JSON.parse(init.body);
      return new Response('{"ok":true}', { status: 200 });
    },
  });
  assert.equal(live.ok, true);
  assert.equal(live.mode, 'live');
  assert.equal(sentBody.payload.image, undefined);
  assert.equal(sentBody.payload.croppedImageB64, undefined);

  const offline = await dispatchZapierEvent({
    event: 'exchange_transfer_dispatch',
    lang: 'bn',
    approvedByHuman: true,
    payload: { receiptId: 'CSR-900' },
    fetchImpl: async () => new Response('missing', { status: 404 }),
  });
  assert.equal(offline.ok, false);
  assert.equal(offline.mode, 'queued-offline');
  assert.equal(offline.entry.event, 'exchange_transfer_dispatch');
});
