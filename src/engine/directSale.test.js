import { test } from 'node:test';
import assert from 'node:assert/strict';
import { directSale, poolSaving } from './directSale.js';

test('carrying pays when the hat price beats the gate offer by more than the costs', () => {
  const r = directSale({ offerKg: 28, hatKg: 34, kg: 1500, km: 12, shared: true });
  assert.equal(r.gate, 42000);
  assert.equal(r.direct, r.gross - r.costs);
  assert.equal(r.verdict, 'carry');
  assert.ok(r.breakEvenKg > 28 && r.breakEvenKg < 34);
});

test('a short haul of a small load at a tiny spread is not worth it', () => {
  const r = directSale({ offerKg: 33.8, hatKg: 34, kg: 200, km: 40 });
  assert.equal(r.verdict, 'gate');
  assert.ok(r.gain < 0);
});

test('no price is guessed: missing inputs give nothing', () => {
  assert.equal(directSale({ offerKg: 28, kg: 100, km: 5 }), null);
  assert.equal(directSale({ offerKg: 0, hatKg: 30, kg: 100, km: 5 }), null);
});

test('sharing a truck with neighbours lowers the cost per kg', () => {
  const p = poolSaving({ kg: 500, km: 20, neighbours: 4 });
  assert.ok(p.pooledKg < p.aloneKg);
  assert.ok(p.savedBdt > 0);
});
