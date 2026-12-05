import test from 'node:test';
import assert from 'node:assert/strict';
import { dailyGdd, thermalProgress, splitFertilizerSchedule, CROP_GDD } from './phenology.js';
import { RABI_CROPS } from './crops.js';
import { iso, addDays, ymd } from './dates.js';

test('dailyGdd caps extreme heat at Tupper and floors below Tbase', () => {
  assert.equal(dailyGdd(8, 4, { tBase: 10, tUpper: 34 }), 0);
  // Tmax clamped 40 -> 34, Tmin 20 -> mean 27 - 10 = 17
  assert.equal(dailyGdd(40, 20, { tBase: 10, tUpper: 34 }), 17);
  assert.equal(dailyGdd(null, 15, { tBase: 10, tUpper: 34 }), null);
});

test('thermalProgress detects warm-season acceleration vs 25-year baseline', () => {
  const plantT = ymd(2026, 11, 15);
  const today = addDays(plantT, 40);
  const days = [];
  for (let k = -5; k <= 55; k++) {
    days.push({ d: iso(addDays(plantT, k)), tmax: 31, tmin: 22, rain: 0 });
  }
  const wx = { days, today: 45, rainNext3: 0 };
  // Mild historical normal (~23 tmax, 13 tmin -> 18 - 10 = 8 GDD/d)
  const clim = { val: (v) => (v === 'tmax' ? 23 : 13) };

  const res = thermalProgress({ crop: RABI_CROPS.tomato, plantT, today, wx, clim });
  assert.equal(res.status, 'growing');
  assert.ok(res.shiftDays >= 5, `expected positive thermal shift >= 5, got ${res.shiftDays}`);
  assert.ok(res.pct > 0.35 && res.pct <= 1);
  assert.equal(res.source, 'live');
});

test('thermalProgress returns before-planting state prior to plantT', () => {
  const plantT = ymd(2027, 1, 15);
  const today = ymd(2026, 12, 20);
  const res = thermalProgress({ crop: RABI_CROPS.boro, plantT, today });
  assert.equal(res.status, 'before');
  assert.equal(res.stage.id, 'before');
  assert.equal(res.gddActual, 0);
});

test('splitFertilizerSchedule splits Boro urea into 3 top-dressings and flags heavy rain runoff', () => {
  const fertPlan = {
    areaDec: 33,
    physiography: 'পলি মাটি',
    cost: 1200,
    items: [
      { fertilizer: 'ইউরিয়া', kg: 30 },
      { fertilizer: 'টিএসপি', kg: 12 },
      { fertilizer: 'এমওপি', kg: 14 },
    ],
  };
  const wxWet = { rainNext3: 28, today: 0, days: [{ rain: 10 }, { rain: 18 }] };
  const sched = splitFertilizerSchedule({
    fertPlan,
    cropId: 'boro',
    thermal: { pct: 0.20, daysAfter: 20 },
    wx: wxWet,
  });
  assert.equal(sched.splits.length, 4);
  const ureaSum = sched.splits.reduce((a, s) => a + s.ureaKg, 0);
  assert.ok(Math.abs(ureaSum - 30) < 0.2);
  assert.equal(sched.runoffRisk, true);
  assert.ok(CROP_GDD.boro.gddTotal > 1000);
});
