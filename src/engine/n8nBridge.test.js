import test from 'node:test';
import assert from 'node:assert/strict';
import { dispatchN8nEvent, N8N_EVENTS, NOTICES, tellOffice } from './n8nBridge.js';

test('dispatchN8nEvent enforces human approval and valid event types', async () => {
  const bad = await dispatchN8nEvent({ event: 'bogus', approvedByHuman: true });
  assert.equal(bad.ok, false);
  assert.equal(bad.status, 400);

  const unapproved = await dispatchN8nEvent({ event: 'cold_storage_alert', approvedByHuman: false });
  assert.equal(unapproved.ok, false);
  assert.equal(unapproved.status, 403);
});

test('dispatchN8nEvent strips image blobs and handles live and offline queue paths', async () => {
  assert.ok(N8N_EVENTS.buyer_order_escrow);
  assert.ok(N8N_EVENTS.cold_storage_alert);

  let sent = null;
  const okRes = await dispatchN8nEvent({
    event: 'cold_storage_alert',
    lang: 'bn',
    upazila: 'godagari',
    approvedByHuman: true,
    payload: { receiptId: 'CSR-1', image: 'drop-me' },
    fetchImpl: async (_url, init) => {
      sent = JSON.parse(init.body);
      return new Response('{"ok":true}', { status: 200 });
    },
  });
  assert.equal(okRes.ok, true);
  assert.equal(okRes.mode, 'live');
  assert.equal(sent.payload.image, undefined);
  assert.equal(sent.upazila, 'godagari');

  const offRes = await dispatchN8nEvent({
    event: 'buyer_order_escrow',
    lang: 'en',
    approvedByHuman: true,
    payload: { orderId: 'ORD-55' },
    fetchImpl: async () => new Response('unconfigured', { status: 503 }),
  });
  assert.equal(offRes.ok, false);
  assert.equal(offRes.mode, 'queued-offline');
});

test('every role is covered, and a notice never carries a name, phone, paper or code', async () => {
  const rec = { id: 'X-1', name: 'NAME', farmer: { id: 'F', name: 'NAME', phone: '01712345678' }, customer: { id: 'F', role: 'farmer', name: 'NAME', phone: '01712345678' }, phone: '01712345678', nid: '19900000000000000', note: 'NAME', codeHash: 'HASH', pinHash: 'HASH', receiptNo: 'RNO', role: 'driver', type: 'pest', crop: 'rice', kg: 500, km: 12, fareBdt: 900, amountBdt: 1000, state: 'paid', from: { loc: [1, 2], upazila: 'dhamrai', name: 'NAME' }, to: ['F1'], upazila: 'dhamrai' };
  for (const [kind, f] of Object.entries(NOTICES)) {
    const n = f(rec);
    assert.ok(N8N_EVENTS[n.event], kind); assert.ok(n.summary.length > 5, kind);
    assert.doesNotMatch(JSON.stringify(n), /NAME|0171|1990|HASH|RNO|undefined/, kind);
  }
  const sent = [];
  await tellOffice('booking', rec, { send: async (x) => { sent.push(x); return { status: 200 }; } });
  assert.equal(sent[0].event, 'truck_booking'); assert.equal(sent[0].approvedByHuman, true);
  assert.equal(await tellOffice('booking', rec, { send: async () => { throw new Error('down'); } }), null);
  await tellOffice('loan', rec, { send: async () => ({ status: 503 }) });
  assert.equal(await tellOffice('loan', rec, { send: async () => { throw new Error('must not be called'); } }), null);
});
