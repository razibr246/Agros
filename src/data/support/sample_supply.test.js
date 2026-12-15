import test from 'node:test';
import assert from 'node:assert/strict';
import { buildSampleSupply } from './sample_supply.js';
import { areaSummary } from '../../engine/himagar.js';
import { canOperate } from '../../engine/verification.js';
import { ledgerEvents, ledgerSummary } from '../../engine/bankLedger.js';
import { UNIONS, buildDemo } from '../demo.js';
import { UPAZILA_IDS } from '../upazilas.js';

const NOW = '2026-12-14T06:00:00Z';
const demo = buildDemo({ today: '2026-12-14' });
const sup = buildSampleSupply({ unions: UNIONS, farmers: demo.farmers, now: NOW, upazilas: UPAZILA_IDS });

test('every sample is marked sample and named as one', () => {
  for (const x of [...sup.stores, ...sup.drivers, ...sup.branches]) {
    assert.equal(x.sample, true);
    assert.match(x.name.bn, /নমুনা/);
    assert.match(x.name.en, /sample/);
  }
  for (const s of sup.stores) assert.match(s.owner.en, /sample/);
});

test('each demo upazila has stores with stock from its own farmers, inside capacity', () => {
  for (const upz of UPAZILA_IDS) {
    const sum = areaSummary(sup.stores, { upazila: upz }, NOW);
    assert.equal(sum.stores, 3, upz);
    assert.ok(sum.usedKg > 0 && sum.usedKg <= sum.capacityKg, upz);
    assert.ok(sum.stale >= 1, `${upz} shows a store not updated`);
    for (const s of sup.stores.filter((x) => x.upazila === upz)) {
      for (const b of s.bookings) {
        if (!b.farmerId) { assert.match(b.by, /নমুনা/, 'a trader lot is a labelled sample'); continue; }
        const f = demo.farmers.find((x) => x.id === b.farmerId);
        assert.equal(f?.union, s.union);
        assert.ok(b.kg >= 1000 && b.kg <= 12000, `a smallholder's lot is 1-12 t, got ${b.kg}`);
      }
    }
  }
});

test('sample drivers can work; the ledger has trips and loans', () => {
  assert.ok(sup.drivers.every((d) => canOperate('driver', d.papers, NOW).ok));
  const sum = ledgerSummary(ledgerEvents(sup));
  assert.ok(sum.releasedBdt > 0);
  assert.ok(sum.heldBdt > 0);
  assert.ok(sum.loansOutBdt > 0);
});
