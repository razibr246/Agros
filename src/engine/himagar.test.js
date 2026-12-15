import test from 'node:test';
import assert from 'node:assert/strict';
import { walkIn, takeOut, stockByCrop, stockByFarmer, staleness, areaSummary, shortages, farmerHoldings, licenceState, confirmToday } from './himagar.js';
import { receiptIntact } from './coldStore.js';

const AT = '2026-12-14T04:00:00Z';
const base = (id, union, capacityKg, extra = {}) => ({ id, name: { bn: id, en: id }, owner: { bn: `o-${id}`, en: `o-${id}` }, upazila: 'godagari', union, capacityKg, rentBdtPerKgSeason: 3, bookings: [], ...extra });

test('a walk-in is weighed, gets a sealed receipt, and counts by crop and by farmer', () => {
  let s = base('S1', 'Deopara', 100000);
  s = walkIn(s, { id: 'b1', by: 'Karim', farmerId: 'F001', crop: 'potato', kg: 3000, sacks: 60, at: AT });
  s = walkIn(s, { id: 'b2', by: 'Karim', farmerId: 'F001', crop: 'paddy', kg: 1200, at: AT });
  s = walkIn(s, { id: 'b3', by: 'Selina', farmerId: 'F002', crop: 'potato', kg: 5000, at: AT });
  assert.deepEqual(stockByCrop(s), { potato: 8000, paddy: 1200 });
  const f = stockByFarmer(s);
  assert.equal(f[0].farmerId, 'F002');
  assert.equal(f[1].kg, 4200);
  assert.deepEqual(f[1].crops, { potato: 3000, paddy: 1200 });
  const r = s.bookings.find((b) => b.id === 'b1').receipt;
  assert.equal(receiptIntact(r), true);
  assert.equal(r.rentBdt, 9000);
  assert.equal(s.updatedAt, AT);
  assert.throws(() => walkIn(s, { id: 'b4', by: 'X', crop: 'stones', kg: 1, at: AT }), /unknown crop/);
  assert.throws(() => walkIn(s, { id: 'b5', by: 'X', crop: 'potato', kg: 200000, at: AT }), /space/);
});

test('taking part of a lot out leaves the rest in store', () => {
  let s = walkIn(base('S1', 'Deopara', 10000), { id: 'b1', by: 'Karim', farmerId: 'F001', crop: 'potato', kg: 3000, at: AT });
  s = takeOut(s, 'b1', { kg: 1000, at: AT });
  assert.equal(stockByCrop(s).potato, 2000);
  s = takeOut(s, s.bookings.find((b) => b.state === 'in').id, { at: AT });
  assert.deepEqual(stockByCrop(s), {});
  assert.throws(() => takeOut(s, 'b1', { at: AT }), /nothing checked in/);
});

test('a store not updated for more than a day is stale', () => {
  const s = confirmToday(base('S1', 'Deopara', 1), '2026-12-13T00:00:00Z');
  assert.equal(staleness(s, '2026-12-13T20:00:00Z').stale, false);
  assert.equal(staleness(s, '2026-12-14T06:00:00Z').stale, true);
  assert.equal(staleness(base('S2', 'x', 1), AT).stale, true);
});

test('licence state follows the expiry date', () => {
  assert.equal(licenceState(base('S', 'u', 1), AT), 'missing');
  assert.equal(licenceState(base('S', 'u', 1, { licence: { no: 'L', expiresOn: '2027-06-30' } }), AT), 'valid');
  assert.equal(licenceState(base('S', 'u', 1, { licence: { no: 'L', expiresOn: '2026-12-31' } }), AT), 'expiring');
  assert.equal(licenceState(base('S', 'u', 1, { licence: { no: 'L', expiresOn: '2026-01-01' } }), AT), 'expired');
});

test('area summary adds up stores, space and crops; shortages find the gaps', () => {
  let a = walkIn(base('A', 'Deopara', 10000), { id: 'a1', by: 'Karim', farmerId: 'F001', crop: 'potato', kg: 9500, at: AT });
  let b = walkIn(base('B', 'Rishikul', 20000), { id: 'b1', by: 'Karim', farmerId: 'F001', crop: 'maize', kg: 4000, at: AT });
  const c = base('C', 'Rishikul', 5000, { upazila: 'dhamrai' });
  const sum = areaSummary([a, b, c], { upazila: 'godagari' }, AT);
  assert.equal(sum.stores, 2);
  assert.equal(sum.capacityKg, 30000);
  assert.equal(sum.usedKg, 13500);
  assert.equal(sum.freeKg, 16500);
  assert.deepEqual(sum.byCrop, { potato: 9500, maize: 4000 });
  assert.equal(sum.nearlyFull, 1);
  assert.equal(sum.farmers, 1);
  assert.equal(areaSummary([a, b, c], { upazila: 'godagari', union: 'Rishikul' }, AT).stores, 1);
  const sh = shortages([a, b, c], { upazila: 'godagari', demandKgByUnion: { Deopara: 2000, Rishikul: 3000 }, minStockKg: { wheat: 1000, potato: 5000 } }, AT);
  assert.deepEqual(sh.space, [{ union: 'Deopara', needKg: 2000, freeKg: 500, shortKg: 1500 }]);
  assert.deepEqual(sh.stock, [{ crop: 'wheat', floorKg: 1000, haveKg: 0, shortKg: 1000 }]);
  assert.deepEqual(sh.full.map((x) => x.id), ['A']);
  const h = farmerHoldings([a, b], { upazila: 'godagari' });
  assert.equal(h[0].kg, 13500);
  assert.equal(h[0].stores.length, 2);
});
