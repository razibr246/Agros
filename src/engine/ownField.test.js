import test from 'node:test';
import assert from 'node:assert/strict';
import { validateOwnField, changeOwnField, keepBoundary, MAX_FIELDS, fieldUpazila, withOwnField, withoutOwnField, ownFarmer, OWN_ID } from './ownField.js';
import { UNIONS } from '../data/demo.js';

const U = UNIONS.find((u) => u.upazila === 'dhamrai');
const good = { lat: U.lat, lon: U.lon, area_dec: '৬৬', last_crop: 'mustard', irrigation: 'stw' };
const field = (over = {}) => ({ id: 'OWN-0123456789ab', at: '2026-12-24T10:00:00Z', ...validateOwnField(good, 'dhamrai').value, ...over });
const S = { farmerId: 'RAHIM', parcelEdits: {}, fields: {}, activeParcel: {}, confirmed: [], own: null };

test('the union and village come from the pin, not from what was sent', () => {
  const r = validateOwnField({ ...good, union: 'Deopara', village: '<b>x</b>' }, 'dhamrai');
  assert.equal(r.ok, true);
  assert.equal(r.value.area_dec, 66);
  assert.equal(UNIONS.find((u) => u.id === r.value.union).upazila, 'dhamrai');
  assert.ok(!r.value.village.includes('<'));
});
test('a pin outside the account’s own upazila, a wrong size, crop or water source is refused', () => {
  const g = UNIONS.find((u) => u.upazila === 'godagari');
  assert.ok(validateOwnField({ ...good, lat: g.lat, lon: g.lon }, 'dhamrai').errors.place);
  assert.ok(validateOwnField({ ...good, lat: '', lon: null }, 'dhamrai').errors.place);
  assert.ok(validateOwnField({ ...good, area_dec: 0 }, 'dhamrai').errors.area);
  assert.ok(validateOwnField({ ...good, last_crop: 'constructor' }, 'dhamrai').errors.last_crop);
  assert.ok(validateOwnField({ ...good, irrigation: 'toString' }, 'dhamrai').errors.irrigation);
  assert.equal(validateOwnField(null, 'dhamrai').ok, false);
});
test('an upazila with no climate record is told so', () => {
  assert.equal(fieldUpazila('dhamrai'), 'dhamrai');
  assert.equal(fieldUpazila('nowhere'), null);
  assert.equal(validateOwnField(good, 'nowhere').errors.upazila, 'no_record');
});
test('the record the pages use carries no real name', () => {
  assert.deepEqual(ownFarmer({ ...field(), name: 'Real Person' }).name, { bn: 'কৃষক', en: 'Farmer' });
  assert.match(field().id, OWN_ID);
});
test('opening the account shows the field, the same field again changes nothing, signing out goes back to a sample', () => {
  const a = withOwnField(S, field());
  assert.equal(a.farmerId, field().id);
  assert.equal(a.parcelEdits[a.farmerId].pending, false);
  assert.equal(a.parcelEdits[a.farmerId].source, 'farmer');
  assert.equal(withOwnField(a, field()), a);
  const out = withoutOwnField(a, 'RAHIM');
  assert.equal(out.farmerId, 'RAHIM');
  assert.equal(out.own, null);
  assert.equal(withoutOwnField(out, 'RAHIM'), out);
});
const box = (lat, lon, d = 0.0002) => ({ type: 'Polygon', coordinates: [[[lon - d, lat - d], [lon + d, lat - d], [lon + d, lat + d], [lon - d, lat + d]]], source: 'drawn', at: '2026-12-24', by: 'farmer' });
const N = (n) => `OWN-${String(n).padStart(12, '0')}`;
const run = (cur, body, n = 1) => changeOwnField(cur, body, 'dhamrai', { newId: N(n), at: `t${n}` });

test('several fields: add, change one, set its boundary, remove it; the main one keeps its id', () => {
  let f = run(null, { field: good }).field;
  f = run(f, { add: true, field: { ...good, area_dec: 20 } }, 2).field;
  assert.equal(f.id, N(1)); assert.equal(f.more[0].id, N(2)); assert.equal(f.more[0].area_dec, 20);
  f = run(f, { id: N(2), boundary: box(U.lat, U.lon) }, 3).field;
  assert.equal(f.more[0].boundary.source, 'drawn'); assert.equal(f.boundary, undefined);
  f = run(f, { id: N(1), field: { ...good, area_dec: 90 } }, 4).field;
  assert.equal(f.area_dec, 90); assert.equal(f.more.length, 1, 'changing the main one keeps the rest');
  assert.equal(run(f, { id: N(1), remove: true }).errors.id, 'main');
  assert.equal(run(f, { id: 'OWN-ffffffffffff', field: good }).errors.id, 'unknown');
  f = run(f, { id: N(2), remove: true }, 5).field;
  assert.equal(f.more.length, 0);
  assert.equal(run(f, { id: N(1), remove: true }, 6).field, null);
  let many = run(null, { field: good }).field;
  for (let i = 2; i <= MAX_FIELDS; i++) many = run(many, { add: true, field: good }, i).field;
  assert.ok(run(many, { add: true, field: good }, 99).errors.count);
});
test('a boundary is kept only when it is a real shape near the pin, and never as checked', () => {
  const pin = { lat: U.lat, lon: U.lon };
  const b = keepBoundary({ ...box(U.lat, U.lon), checked: { by: 'office' }, note: '<script>x', extra: 1 }, pin);
  assert.equal(b.checked, null); assert.equal(b.note, 'scriptx'); assert.equal(b.extra, undefined);
  assert.equal(keepBoundary({ ...box(U.lat, U.lon), source: 'sample' }, pin), null);
  assert.equal(keepBoundary(box(U.lat + 0.1, U.lon), pin), null, 'another place');
  assert.equal(keepBoundary({ type: 'Polygon', source: 'drawn', coordinates: [[1, 2], 'x'] }, pin), null);
  assert.equal(keepBoundary({ type: 'Polygon', source: 'gps', coordinates: [Array.from({ length: 500 }, (_, i) => [U.lon + 0.0003 * Math.cos(i / 80), U.lat + 0.0003 * Math.sin(i / 80)])] }, pin), null, 'too many corners');
  const f = run(null, { field: good }).field, drawn = run(f, { boundary: box(U.lat, U.lon) }).field;
  assert.ok(run(drawn, { field: { ...good, area_dec: 70 } }).field.boundary);
  assert.equal(run(drawn, { field: { ...good, lat: U.lat + 0.002 } }).field.boundary, undefined, 'the pin moved away');
});
test('the store follows the account: a newer save wins, a removed field goes, the planned field stays', () => {
  const one = run(null, { field: good }).field, two = run(one, { add: true, field: { ...good, area_dec: 20 } }, 2).field;
  const a = withOwnField({ ...S, confirmed: [{ plot_id: N(1), area_dec: 66 }] }, two);
  assert.deepEqual(Object.keys(a.parcelEdits), [N(1), N(2)]);
  assert.ok(Object.values(a.parcelEdits).every((p) => p.owner === N(1)));
  const planning = { ...a, activeParcel: { [N(1)]: N(2) } };
  const b = withOwnField(planning, run(two, { id: N(2), field: { ...good, area_dec: 25 } }, 3).field);
  assert.equal(b.activeParcel[N(1)], N(2)); assert.equal(b.fields[N(1)].area_dec, 25); assert.equal(b.confirmed[0].area_dec, 25);
  const c = withOwnField(b, run(two, { id: N(2), remove: true }, 4).field);
  assert.deepEqual(Object.keys(c.parcelEdits), [N(1)]); assert.equal(c.activeParcel[N(1)], N(1)); assert.equal(c.fields[N(1)], undefined); assert.equal(c.confirmed[0].area_dec, 66);
});
