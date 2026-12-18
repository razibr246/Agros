import test from 'node:test';
import assert from 'node:assert/strict';
import { analyzeFairPrice, FAIR_PRICE_CROPS } from './fairPriceGuard.js';

test('analyzeFairPrice rejects invalid prices cleanly', () => {
  assert.equal(analyzeFairPrice({ cropId: 'potato', offeredPrice: 0 }).valid, false);
  assert.equal(analyzeFairPrice({ cropId: 'potato', offeredPrice: -10 }).valid, false);
  assert.equal(analyzeFairPrice({ cropId: 'potato', offeredPrice: 'abc' }).valid, false);
});

test('analyzeFairPrice detects fair, undercut, and severe undercut offers', () => {
  const fair = analyzeFairPrice({ cropId: 'potato', offeredPrice: 31 });
  assert.equal(fair.valid, true);
  assert.equal(fair.status, 'fair');
  assert.equal(fair.isUndercut, false);
  assert.equal(fair.undercutPct, 0);
  assert.equal(fair.isReferenceDemo, true);

  const low = analyzeFairPrice({ cropId: 'potato', offeredPrice: 26 });
  assert.equal(low.status, 'undercut');
  assert.equal(low.isUndercut, true);
  assert.ok(low.undercutPct > 10);

  const severe = analyzeFairPrice({ cropId: 'potato', offeredPrice: 19 });
  assert.equal(severe.status, 'severe_undercut');
  assert.equal(severe.isOutlierLow, true);
  assert.ok(severe.zScore < -2);
});

test('analyzeFairPrice uses custom live samples when provided and handles zero variance', () => {
  const res = analyzeFairPrice({
    cropId: 'rice',
    offeredPrice: 30,
    samples: [35, 35, 35, 35],
    benchmark: 35,
  });
  assert.equal(res.isReferenceDemo, false);
  assert.equal(res.isUndercut, true);
  assert.ok(Number.isFinite(res.zScore));
  assert.ok(FAIR_PRICE_CROPS.length >= 8);
});
