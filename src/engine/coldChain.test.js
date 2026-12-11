import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  q10ShelfLife,
  spotVsStorageCircuitBreaker,
  rankBuyerHubBids,
  underwriteWarehouseCredit,
  signColdStorageReceipt,
} from './coldChain.js';

test('q10ShelfLife computes longer shelf life at cold temperature and flags risky trips', () => {
  const cold = q10ShelfLife({ cropId: 'tomato', grade: 'A', tempC: 4, rhPct: 90, tripHours: 8 });
  const hot = q10ShelfLife({ cropId: 'tomato', grade: 'A', tempC: 35, rhPct: 90, tripHours: 8 });
  assert.ok(cold.remainingHours > hot.remainingHours * 4);
  assert.equal(cold.safeToArrive, true);
  assert.equal(hot.safeToArrive, true);
});

test('spotVsStorageCircuitBreaker blocks below-cost spot offers and computes deltaPi', () => {
  const res = spotVsStorageCircuitBreaker({ quantityKg: 1000, costFloorTk: 18, spotOfferTk: 14, pooledNetTk: 38 });
  assert.equal(res.spotBlocked, true);
  assert.equal(res.spotTotalTk, 14000);
  assert.equal(res.pooledTotalTk, 38000);
  assert.ok(res.deltaPiVsSpotTk > 0);
});

test('rankBuyerHubBids ranks buyer hubs descending by netTkPerKg', () => {
  const bids = rankBuyerHubBids({ cropId: 'tomato', quantityKg: 500, grade: 'A', basePriceTk: 38 });
  assert.equal(bids.length, 4);
  assert.ok(bids[0].netTkPerKg >= bids[1].netTkPerKg);
  assert.ok(bids[1].netTkPerKg >= bids[2].netTkPerKg);
});

test('underwriteWarehouseCredit and signColdStorageReceipt produce valid bounded terms', () => {
  const credit = underwriteWarehouseCredit({ grade: 'A', collateralValueTk: 28000 });
  assert.ok(credit.creditScore >= 700 && credit.creditScore <= 850);
  assert.equal(credit.ltvPct, 50);
  assert.equal(credit.maxLoanTk, 14000);

  const rec = signColdStorageReceipt({ upazilaId: 'godagari', groupId: 'GRP-1', tons: 10, farmersCount: 10 });
  assert.match(rec.receiptId, /^AGROS-WR-/);
  assert.equal(rec.bags50Kg, 200);
  assert.equal(rec.totalChargeTk, 85000);
  assert.equal(rec.perFarmerTk, 8500);
});
