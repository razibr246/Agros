import test from 'node:test';
import assert from 'node:assert/strict';
import { computeBreakEven } from './breakEven.js';

test('computeBreakEven calculates net proceeds, loss kg, and break-even price', () => {
  const r = computeBreakEven({
    qtyKg: 500,
    salePricePerKg: 35,
    cultivationCost: 9000,
    transportCost: 1000,
    sellingFees: 500,
    storageCost: 500,
    lossPct: 10,
  });
  assert.equal(r.sellableKg, 450);
  assert.equal(r.lossKg, 50);
  assert.equal(r.totalCost, 11000);
  assert.equal(r.breakEvenPerKg, 24.44);
  assert.equal(r.grossRevenue, 15750);
  assert.equal(r.netProceeds, 4750);
  assert.equal(r.profitable, true);
});

test('computeBreakEven handles unprofitable scenario cleanly', () => {
  const r = computeBreakEven({ qtyKg: 100, salePricePerKg: 10, cultivationCost: 2000, lossPct: 20 });
  assert.equal(r.sellableKg, 80);
  assert.equal(r.grossRevenue, 800);
  assert.equal(r.netProceeds, -1200);
  assert.equal(r.profitable, false);
});
