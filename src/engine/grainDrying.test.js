import { test } from 'node:test';
import assert from 'node:assert/strict';
import { riceEmc, dryingDays, dryingWindow, dryingPlan, DRY } from './grainDrying.js';
import { safeHarvestDay, harvestStatus, sealPassport, verifyPassport, passportText } from './safeHarvest.js';

const fToC = (f) => ((f - 32) * 5) / 9;

test('EMC matches the FSA-1074 Table D cells exactly at grid points', () => {
  assert.equal(riceEmc(fToC(75), 75).emc, 15.2); // the sheet's own worked example: 75 °F, 75 % -> 15.2 %
  assert.equal(riceEmc(fToC(35), 25).emc, 9.2);
  assert.equal(riceEmc(fToC(100), 90).emc, 17.4);
  assert.equal(riceEmc(fToC(80), 50).emc, 11.3);
});

test('EMC interpolates between cells and clamps temperature', () => {
  const mid = riceEmc(fToC(77.5), 52.5).emc; // between 75/80 °F and 50/55 %
  assert.ok(mid > 11.3 && mid < 12.2, String(mid));
  assert.equal(riceEmc(45, 50).emc, riceEmc(fToC(100), 50).emc); // 113 °F uses the 100 °F row
});

test('humidity above the table is reported, never guessed', () => {
  const r = riceEmc(28, 95);
  assert.equal(r.emc, null);
  assert.equal(r.humid, true);
  assert.equal(riceEmc(NaN, 50).emc, null);
});

const day = (date, rh, pop = 0, temp = 30) =>
  Array.from({ length: 24 }, (_, hour) => ({ time: `${date}T${String(hour).padStart(2, '0')}:00`, date, hour, temp, rh, pop }));

test('a dry sunny day is good, a humid day poor, a rainy day poor', () => {
  const days = dryingDays([...day('2026-12-15', 45), ...day('2026-12-16', 85), ...day('2026-12-17', 45, 70)]);
  assert.deepEqual(days.map((d) => d.level), ['good', 'poor', 'poor']);
  assert.equal(days[0].dryHours, DRY.toHour - DRY.fromHour + 1);
  assert.equal(days[1].dryHours, 0);
});

test('the window is the first run of two usable days', () => {
  const hrs = [...day('2026-12-15', 85), ...day('2026-12-16', 45), ...day('2026-12-17', 50), ...day('2026-12-18', 45), ...day('2026-12-19', 90)];
  const w = dryingWindow(dryingDays(hrs));
  assert.equal(w.start, '2026-12-16');
  assert.equal(w.end, '2026-12-18');
  assert.equal(w.waitDays, 1);
  assert.equal(dryingWindow(dryingDays(day('2026-12-15', 88))), null);
  const p = dryingPlan([...day('2026-12-15', 45, 80), ...day('2026-12-16', 45)]);
  assert.deepEqual(p.wetSoon, ['2026-12-15']);
});

test('safe harvest day is the latest spray date plus its label PHI', () => {
  const r = safeHarvestDay([
    { product: 'A', date: '2026-12-01', phi: 7 },
    { product: 'B', date: '2026-12-05', phi: 14 },
  ]);
  assert.equal(r.ok, true);
  assert.equal(r.safeFrom, '2026-12-19');
  assert.deepEqual(harvestStatus(r.safeFrom, '2026-12-14'), { status: 'wait', daysLeft: 5 });
  assert.deepEqual(harvestStatus(r.safeFrom, '2026-12-20'), { status: 'safe', daysLeft: 0 });
});

test('bad entries are refused and the app never invents a PHI', () => {
  const r = safeHarvestDay([{ product: '', date: '2026-13-01', phi: 400 }]);
  assert.equal(r.ok, false);
  assert.deepEqual(r.errors.map((e) => e.k).sort(), ['date', 'phi', 'product']);
  assert.equal(safeHarvestDay([{ product: 'X', date: '2026-12-01' }]).ok, false); // no PHI given
  assert.equal(safeHarvestDay([]).ok, false);
});

test('the passport seal changes when any spray changes', async () => {
  const base = { crop: 'Tomato', field: 'F1', sprays: [{ product: 'A', date: '2026-12-01', phi: 7 }], safeFrom: '2026-12-08' };
  const a = await sealPassport(base);
  assert.equal(await verifyPassport(a.text, a.seal), true);
  const b = await sealPassport({ ...base, sprays: [{ product: 'A', date: '2026-12-01', phi: 3 }] });
  assert.notEqual(a.seal, b.seal);
  assert.equal(await verifyPassport(passportText({ ...base, safeFrom: '2026-12-01' }), a.seal), false);
});
