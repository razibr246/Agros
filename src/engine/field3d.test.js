import { test } from 'node:test';
import assert from 'node:assert/strict';
import { stageName, monthlyRainNormal, rainIntensity, STUBBLE_DAYS, fieldInMetres, pointInRing, plantingLayout, yearBands, yearWindow, stageAt, plantLook, PLANT_KINDS, MAX_DRAWN } from './field3d.js';
import { parseISO, addDays, DAY } from './dates.js';
import { readFileSync } from 'node:fs';
import { PASSAGES } from '../data/knowledge/passages.js';
import { measure } from './landgeom.js';

// a 40 m × 25 m rectangle near Godagari, as GeoJSON [lon, lat]
const lat = 24.5, lon = 88.33, dLat = 25 / 111_000, dLon = 40 / (111_000 * Math.cos((lat * Math.PI) / 180));
const rect = { type: 'Polygon', coordinates: [[[lon, lat], [lon + dLon, lat], [lon + dLon, lat + dLat], [lon, lat + dLat], [lon, lat]]] };

test('fieldInMetres: the boundary in metres, centred, counter-clockwise, with its true area', () => {
  const f = fieldInMetres(rect);
  assert.ok(Math.abs(f.areaM2 - 1000) < 15, `area ${f.areaM2}`);
  assert.ok(Math.abs(f.perimeterM - 130) < 2);
  assert.equal(f.ring.length, 4);
  assert.ok(pointInRing(0, 0, f.ring));
  assert.equal(fieldInMetres(null), null);
});

test('fieldInMetres agrees with landgeom.measure on every sample field', () => {
  const samples = JSON.parse(readFileSync(new URL('../data/fields/sample_shapes.json', import.meta.url))).fields;
  const ok = Object.entries(samples).filter(([, v]) => v.ok);
  assert.ok(ok.length > 3);
  for (const [id, v] of ok) {
    const f = fieldInMetres(v.geometry);
    const m = measure(v.geometry);
    assert.ok(f && Math.abs(f.areaM2 - m.areaM2) / m.areaM2 < 0.02 + (f.parts > 1 ? 1 : 0), id);
  }
});

test('plantingLayout: count is net area over spacing; drawing is thinned and stays inside the bund', () => {
  const f = fieldInMetres(rect);
  const r = plantingLayout(f, { rowCm: 25, plantCm: 15, bundM: 0.3 });
  const net = f.areaM2 - f.perimeterM * 0.3 + Math.PI * 0.09;
  assert.equal(r.count, Math.floor(net / (0.25 * 0.15)));
  assert.ok(r.positions.length > 100 && r.positions.length <= MAX_DRAWN * 1.6 + 1);
  assert.ok(r.stride > 1);
  assert.ok(r.positions.every(([x, y]) => pointInRing(x, y, f.ring)));
  const half = plantingLayout(f, { rowCm: 25, plantCm: 15, bundM: 0.3, usablePct: 50 });
  assert.ok(Math.abs(half.count - r.count / 2) <= 1);
  assert.equal(plantingLayout(f, { rowCm: 0, plantCm: 15 }), null);
});

test('only rice carries a spacing source, and it is a real cited passage', () => {
  const ids = new Set(PASSAGES.map((p) => p.id));
  for (const [k, v] of Object.entries(PLANT_KINDS)) assert.ok(v.cite === null || ids.has(v.cite), k);
  assert.equal(PLANT_KINDS.rice.cite, 'brri2022-t9-drought');
});

const T0 = parseISO('2026-12-01');
const chosen = { crop: { id: 'mustard', name: { en: 'Mustard' } }, t0: T0, hw: { start: addDays(T0, 80), end: addDays(T0, 90) } };
const rotation = { best: { crop: { id: 'mungbean', name: { en: 'Mungbean' } }, sowT: addDays(T0, 100), endT: addDays(T0, 165) }, amanT: addDays(T0, 220), amanMeasured: true };

test('yearBands: this season, the rotation crop, then Aman from the radar day; never overlapping', () => {
  const b = yearBands({ chosen, rotation });
  assert.deepEqual(b.map((x) => x.key), ['now', 'next', 'aman']);
  for (let i = 1; i < b.length; i++) assert.ok(b[i].start > b[i - 1].end);
  assert.equal(b[2].source, 'radar');
  assert.equal(Math.round((b[2].end - b[2].start) / DAY), 108);
  assert.deepEqual(yearBands({ chosen, rotation: { best: null, amanT: null } }).map((x) => x.key), ['now']);
  assert.deepEqual(yearBands({ chosen: null, rotation }), []);
  const w = yearWindow(b);
  assert.equal(w.months.length, 12);
  assert.equal(w.from, parseISO('2026-12-01'));
});

test('stageAt: grows, flowers, ripens; rice stands in water early; bare land is prepared before sowing', () => {
  const b = yearBands({ chosen, rotation });
  const early = stageAt(b, addDays(T0, 5)), mid = stageAt(b, addDays(T0, 40)), late = stageAt(b, addDays(T0, 88));
  assert.ok(early.canopy < mid.canopy && mid.canopy <= late.canopy);
  assert.ok(mid.flower > 0.5 && late.flower === 0);
  assert.equal(stageAt(b, addDays(T0, 95)).band, null);
  assert.ok(stageAt(b, addDays(T0, 95)).prep > 0);
  const aman = b[2];
  assert.equal(stageAt(b, aman.start + 10 * DAY).water, 1);
  assert.ok(stageAt(b, aman.end - DAY).water < 0.1);
  assert.equal(plantLook('boro'), 'rice');
  assert.equal(plantLook('lentil'), 'pulse');
  assert.equal(plantLook('tomato'), 'tomato');
});

test('stubble lasts about a month after a harvest, then the land is bare', () => {
  const b = yearBands({ chosen, rotation: { best: null, amanT: null } });
  assert.ok(stageAt(b, b[0].end + 5 * DAY).stubble > 0.9);
  assert.equal(stageAt(b, b[0].end + (STUBBLE_DAYS + 5) * DAY).stubble, 0);
  assert.equal(stageName(stageAt(b, b[0].end + 200 * DAY)).id, 'bare');
});

test('stageName follows the season: seedlings, growing, heading for grain, flowering otherwise, ripening, ready', () => {
  const band = { start: 0, end: 100 * DAY, crop: { id: 'boro' } };
  const at = (d) => stageName(stageAt([band], d * DAY)).id;
  assert.deepEqual([5, 30, 60, 80, 93, 97, 99.5].map(at), ['seedling', 'growing', 'heading', 'ripening', 'harvest', 'harvesting', 'harvested']);
  const mb = { ...band, crop: { id: 'mustard' } };
  assert.equal(stageName(stageAt([mb], 60 * DAY)).id, 'flowering');
});

test('monthlyRainNormal averages whole months over the record; rainIntensity scales it', () => {
  const clim = { val: (v, t) => (v === 'prec' ? (new Date(t).getUTCMonth() === 6 ? 10 : 1) : null) };
  const r = monthlyRainNormal(clim);
  assert.equal(Math.round(r[6].mm), 310);
  assert.equal(Math.round(r[0].mm), 31);
  assert.equal(r[6].n, 25);
  assert.equal(monthlyRainNormal(null), null);
  assert.equal(rainIntensity(10), 0);
  assert.equal(rainIntensity(400), 1);
});

test('the sun: Dhaka at noon in June is nearly overhead, in December low in the south; days are long in June', async () => {
  const { sunPosition, atBdHour, sunDay, directionName, shadowRatio } = await import('./field3d.js');
  // Dhaka 23.81 N, 90.41 E. Solar noon there is about 12:00 BST (90° E is UTC+6 exactly), give or take the equation of time.
  const june = sunPosition(23.81, 90.41, atBdHour(Date.UTC(2026, 5, 21), 11.97));
  assert.ok(june.altitude > 88.5, `June noon altitude ${june.altitude}`);
  const dec = sunPosition(23.81, 90.41, atBdHour(Date.UTC(2026, 11, 21), 11.9));
  assert.ok(Math.abs(dec.altitude - 42.8) < 0.8, `December noon altitude ${dec.altitude}`);
  assert.ok(Math.abs(dec.azimuth - 180) < 4, `December noon azimuth ${dec.azimuth}`);
  assert.equal(directionName(dec.azimuth), 'south');
  const morning = sunPosition(23.81, 90.41, atBdHour(Date.UTC(2026, 2, 20), 8));
  assert.ok(morning.azimuth > 80 && morning.azimuth < 120, 'March morning sun is in the east');
  const dj = sunDay(23.81, 90.41, Date.UTC(2026, 5, 21)), dd = sunDay(23.81, 90.41, Date.UTC(2026, 11, 21));
  assert.ok(dj.set - dj.rise > 13.4 && dj.set - dj.rise < 13.9, `June day ${dj.set - dj.rise} h`);
  assert.ok(dd.set - dd.rise > 10.4 && dd.set - dd.rise < 10.9, `December day ${dd.set - dd.rise} h`);
  assert.ok(Math.abs(dj.rise - 5.2) < 0.25, `June sunrise ${dj.rise}`); // Dhaka: about 05:11
  assert.equal(shadowRatio(-3), null);
  assert.ok(Math.abs(shadowRatio(45) - 1) < 1e-9);
});

test('grain crops show their ears from heading on', async () => {
  const { stageAt } = await import('./field3d.js');
  const band = { start: 0, end: 100 * 864e5, crop: { id: 'boro' } };
  assert.equal(stageAt([band], 20 * 864e5).head, 0);
  assert.ok(stageAt([band], 80 * 864e5).head > 0.99);
});

test('harvest: the cut sweeps the field in the last days, row by row, and leaves sheaves or lifted land', async () => {
  const { stageAt, stageName, cutOrder, CUT_FROM, CUT_TO } = await import('./field3d.js');
  const band = { start: 0, end: 100 * 864e5, crop: { id: 'boro' } };
  assert.equal(stageAt([band], 90 * 864e5).cut, 0);
  assert.ok(Math.abs(stageAt([band], ((CUT_FROM + CUT_TO) / 2) * 100 * 864e5).cut - 0.5) < 1e-9);
  assert.equal(stageAt([band], 99.9 * 864e5).cut, 1);
  assert.equal(stageName(stageAt([band], 99.9 * 864e5)).en, 'Cut and tied in sheaves');
  assert.equal(stageName(stageAt([{ ...band, crop: { id: 'lentil' } }], 97 * 864e5)).en, 'Harvesting');
  // a 4 x 4 grid: every order in [0, 1), the first plant cut sits in a corner, each swath finishes before the next
  const pos = []; for (let v = 0; v < 4; v++) for (let u = 0; u < 4; u++) pos.push([u, v]);
  const o = cutOrder(pos, 0);
  assert.equal(o.length, 16);
  assert.ok([...o].every((x) => x >= 0 && x < 1.0001));
  assert.equal([...o].indexOf(Math.min(...o)), 0);
  assert.equal(cutOrder([], 0).length, 0);
});

test('what-if year: another ranked crop on its own dates, then Aman; no rotation crop borrowed', async () => {
  const { whatIfBands, stageAt } = await import('./field3d.js');
  const option = { crop: { id: 'wheat', name: { bn: 'গম', en: 'Wheat' } }, t0: Date.UTC(2026, 10, 20), hw: { start: Date.UTC(2027, 2, 5), end: Date.UTC(2027, 2, 20) } };
  const b = whatIfBands({ option, rotation: { best: { crop: { id: 'mungbean' }, sowT: Date.UTC(2027, 2, 25), endT: Date.UTC(2027, 5, 1) }, amanT: Date.UTC(2027, 6, 20), amanMeasured: true } });
  assert.deepEqual(b.map((x) => x.key), ['now', 'aman']);
  assert.equal(b[0].source, 'whatif');
  assert.equal(b[1].source, 'radar');
  assert.equal(stageAt(b, Date.UTC(2027, 0, 10)).look, 'grain');
});
