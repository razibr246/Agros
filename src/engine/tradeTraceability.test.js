import test from 'node:test';
import assert from 'node:assert/strict';
import { computeTradeInvoice, directVsMiddlemanSavings, buildBatchTraceability } from './tradeTraceability.js';

test('computeTradeInvoice calculates subtotal, coupon, shipping, and free-ship threshold', () => {
  const inv = computeTradeInvoice({
    items: [{ name: 'Potato', qtyKg: 100, unitPrice: 30, batchId: 'B1' }],
    zoneId: 'metro',
    couponCode: 'AGROS10',
    vatRate: 5,
  });
  assert.equal(inv.subtotal, 3000);
  assert.equal(inv.discount, 300);
  assert.equal(inv.couponApplied, 'AGROS10');
  assert.equal(inv.shippingFee, 450);
  assert.equal(inv.vat, 135);
  assert.equal(inv.total, 3285);
  assert.equal(inv.freeShipRemaining, 97000);

  const free = computeTradeInvoice({
    items: [{ name: 'Rice', qtyKg: 500, unitPrice: 40 }],
    zoneId: 'metro',
    couponCode: 'FREESHIP',
  });
  assert.equal(free.shippingFee, 0);
});

test('directVsMiddlemanSavings shows transparent broker markup saved', () => {
  const s = directVsMiddlemanSavings({ qtyKg: 200, farmGatePrice: 30, middlemanMarkupPct: 20 });
  assert.equal(s.directTotal, 6000);
  assert.equal(s.brokerFee, 1200);
  assert.equal(s.traditionalBuyerTotal, 7200);
});

test('buildBatchTraceability produces deterministic batch ID and best-before date', () => {
  const t = buildBatchTraceability({ crop: 'Mango', district: 'Rajshahi', harvestDate: '2026-06-01', shelfDays: 10, organic: true });
  assert.equal(t.batchId, 'AGR-20260601-MAN-RAJ');
  assert.equal(t.bestBefore, '2026-06-11');
  assert.equal(t.standard.en, 'Organic standard');
});
