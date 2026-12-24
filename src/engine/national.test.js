import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { nationalRows, summary, thenAndLater, weatherOf, byDivision, filterRows, PROBLEMS, byDistrict, mapPoint } from './national.js';

const read = (f) => JSON.parse(readFileSync(new URL(`../data/region/${f}.json`, import.meta.url)));
const units = read('upazilas_bd').upazilas, offices = read('agri_offices').offices, crops = read('national_crops');
const rows = nationalRows({ units, offices, crops });

test('every upazila and city has weather and rice history; the counts add up from the files', () => {
  assert.equal(rows.length, 507);
  assert.ok(rows.every((x) => x.weather.rainPct > 0 && x.yields.rice_major.series.length === 36));
  const s = summary(rows);
  assert.equal(s.named, offices.filter((o) => o.officer?.name).length);
  assert.equal(s.waiting, 0, 'no live counts without the server');
  assert.equal(rows.find((x) => x.id === 'dhaka-dhamrai').weatherCell, crops.places['dhaka-dhamrai'][0]);
});
test('then and later, and this year against the place’s own normal', () => {
  assert.deepEqual(thenAndLater([...Array(10).fill(2), ...Array(5).fill(9), ...Array(10).fill(3)]), { then: 2, later: 3, change: 50 });
  assert.equal(thenAndLater([1, 2]), null);
  assert.deepEqual(weatherOf({ rain: [100, 100, 70], heat: [40, 40, 42] }, 2024), { rain: 70, rainNormal: 100, rainPct: 70, heat: 42, heatNormal: 40, heatDiff: 2 });
});
test('years before the 2017 step in the NASA series are left out of the normal', () => {
  assert.equal(weatherOf({ rain: [10, 10, 100, 100, 90], heat: [50, 50, 40, 40, 40] }, 2015).rainPct, 90);
});
test('problems follow the rules, live queues included', () => {
  const [u] = units, c = { weatherYears: [2024, 2026], crops: ['rice_major'], places: { [u.id]: [0, 'a*'] }, weather: { 0: { rain: [100, 100, 70], heat: [40, 40, 42] } }, yields: { rice_major: { a: [...Array(15).fill(2), ...Array(15).fill(2.2)] } } };
  const [x] = nationalRows({ units: [u], offices: [], crops: c, live: { [u.id]: { waiting: 2, accounts: 5, oldestDays: 4 } } });
  assert.deepEqual(x.problems, ['dry', 'hot', 'slow', 'noOfficer', 'queue']); assert.equal(x.yields.rice_major.own, false);
  assert.ok(x.problems.every((p) => PROBLEMS[p].bn));
});
test('filters and division means', () => {
  assert.ok(filterRows(rows, { q: 'dhamrai' }).some((x) => x.id === 'dhaka-dhamrai'));
  assert.ok(filterRows(rows, { division: 'Sylhet' }).every((x) => x.division.en === 'Sylhet'));
  assert.equal(byDivision(rows, (x) => x.weather.rainPct).length, 8);
});
test('all 64 districts of the map get a value and every office lands inside it', () => {
  const map = JSON.parse(readFileSync(new URL('../data/geo/bangladesh_crops.json', import.meta.url))), v = byDistrict(rows, (x) => x.weather.rainPct);
  assert.deepEqual(map.districts.filter((d) => v[d.en] == null).map((d) => d.en), []);
  assert.ok(rows.every((x) => { const [a, b] = mapPoint(x.hq); return a > 0 && a < map.viewBox[0] && b > 0 && b < map.viewBox[1]; }));
});
