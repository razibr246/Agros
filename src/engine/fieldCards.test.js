import { test } from 'node:test';
import assert from 'node:assert/strict';
import watch from '../data/fields/field_watch.json' with { type: 'json' };
import parcels from '../data/fields/parcels.json' with { type: 'json' };
import { fieldCards, cropInGround } from './fieldCards.js';

const today = new Date(Date.UTC(2026, 11, 14));
// the field's passes as they stood on a day
const until = (id, d) => watch.parcels[id].series.filter((o) => o.d <= d);
const parcelOf = (id) => (Array.isArray(parcels) ? parcels : parcels.parcels).find((p) => p.id === id);

test('the cards read the field’s own satellite passes: crop, stage, NDVI, date', () => {
  const series = until('DHM-JD-0093', '2026-11-06');
  const c = fieldCards({ series, parcel: parcelOf('DHM-JD-0093'), today });
  assert.equal(c.stage.pattern, 'aman');
  assert.equal(c.stage.en, 'Ripening');
  assert.ok(c.stage.step >= 1 && c.stage.step <= c.stage.of);
  assert.equal(c.date, series.at(-1).d);
  assert.equal(c.ndvi.value, series.at(-1).ndvi);
  assert.ok(c.ndvi.spark.length > 0 && c.ndvi.spark.length <= 12);
});

test('a field with no passes gets nulls, never a stand-in number', () => {
  const c = fieldCards({ series: [], parcel: { id: 'x', area_dec: 33 }, today });
  assert.equal(c.stage, null);
  assert.equal(c.ndvi, null);
  assert.equal(c.dose, null);
});

test('the dose is the BARC FRG-2024 norm for the crop now, else the next crop, worked out for the field’s area', () => {
  const ripening = fieldCards({ series: until('DHM-JD-0093', '2026-11-06'), parcel: parcelOf('DHM-JD-0093'), nextCrop: 'wheat', today });
  assert.equal(ripening.dose.cropId, 'aman');
  assert.equal(ripening.dose.now, true);
  assert.equal(ripening.dose.perHa.N, 90);
  const harvested = fieldCards({ series: until('DHM-JD-0093', '2026-11-30'), parcel: parcelOf('DHM-JD-0093'), nextCrop: 'boro', today });
  assert.equal(harvested.dose.cropId, 'boro');
  assert.equal(harvested.dose.now, false);
  assert.ok(harvested.dose.field.ureaKg > 0);
});

test('work comes from the forecast and the satellite, each with its source; rain holds the urea', () => {
  const weather = { rainNext3: 24, today: 0, days: [{ d: '2026-12-14', tmax: 26, tmin: 14, et0: 2.4, rain: 0 }] };
  const c = fieldCards({ series: watch.parcels['GDG-DP-0311'].series, parcel: parcelOf('GDG-DP-0311'), weather, today });
  assert.ok(c.work.length >= 1 && c.work.length <= 3);
  assert.ok(c.work.some((w) => w.tag === 'MODEL' && /24 mm/.test(w.en)));
  assert.deepEqual(c.weather, { tmax: 26, tmin: 14, et0: 2.4, rain: 0, rainNext3: 24, saved: false });
  assert.equal(fieldCards({ series: watch.parcels['GDG-DP-0311'].series, weather: { unavailable: true }, today }).weather, null);
});

test('mustard then Boro: mustard to January, Boro from February', () => {
  assert.equal(cropInGround('mustard_boro', Date.UTC(2026, 11, 20)), 'mustard');
  assert.equal(cropInGround('mustard_boro', Date.UTC(2027, 2, 1)), 'boro');
  assert.equal(cropInGround('late_rabi', Date.UTC(2026, 10, 20)), 'aman');
  assert.equal(cropInGround('late_rabi', Date.UTC(2026, 11, 24)), null);
  assert.equal(cropInGround('rabi_fallow', Date.UTC(2027, 0, 1)), null);
});
