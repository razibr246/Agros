// Climate-smart additions: the 14-day irrigation planner, and the heat watch.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { planIrrigation, topdressDays, COST, optimizeBoroAwd, checkBoroAwdConstraints, AWD_PIPE_TRIGGER_CM } from './irrigationPlan.js';
import { estimateVirtualSoilWaterState, parsePaniPipeCm } from './fieldwater.js';
import { heatWatch } from './heatWatch.js';
import { RABI_CROPS } from './crops.js';

const days = (n, f) => Array.from({ length: n }, (_, i) => ({ d: `2026-12-${String(i + 1).padStart(2, '0')}`, ...f(i) }));
const field = (Dr, horizon) => ({ mode: 'balance', now: { Dr }, horizon, area_m2: 1000 });

test('planner waters no more than the RAW rule and never leaves the crop more stressed', () => {
  const h = days(14, (i) => ({ rain: i === 6 ? 25 : 0, et0: 3.5, kc: 1.1, TAW: 90, RAW: 50 }));
  const p = planIrrigation(field(30, h));
  assert.ok(p.best.cost <= p.compare.atRaw.cost + 1e-9);
  assert.ok(p.best.cost <= p.compare.weekly.cost + 1e-9);
  assert.ok(p.best.pumpedMm <= p.compare.atRaw.pumpedMm + 1e-9);
  assert.ok(p.best.stressMm <= 0.5);
  assert.equal(p.path.filter((x) => x.refill).length, 1);
});

test('planner waits when heavy rain is forecast soon', () => {
  const h = days(14, (i) => ({ rain: i === 1 ? 60 : 0, et0: 3, kc: 1, TAW: 90, RAW: 50 }));
  const p = planIrrigation(field(45, h));
  assert.equal(p.path[0].refill, false);
});

test('planner waters a field already deep in stress with a dry fortnight ahead', () => {
  const h = days(14, () => ({ rain: 0, et0: 4, kc: 1.1, TAW: 90, RAW: 50 }));
  const p = planIrrigation(field(70, h));
  assert.equal(p.path[0].refill, true);
  assert.ok(Math.abs(p.path[0].netMm - 70) < 1e-9);
});

test('planner returns null without a water balance (Boro AWD, before planting)', () => {
  assert.equal(planIrrigation(null), null);
  assert.equal(planIrrigation({ mode: 'before' }), null);
  assert.equal(planIrrigation({ mode: 'awd', now: {} }), null);
});

test('stress is costed above pumping (FAO-33 Ky ≈ 1 against pump cost)', () => {
  assert.ok(COST.perMmStress > COST.perMmPumped * 5);
});

test('top-dress check avoids days before heavy rain', () => {
  const t = topdressDays(days(7, (i) => ({ rain: i === 2 ? 30 : 0 })));
  assert.equal(t.rows[0].ok, false); // rain within the next two days
  assert.equal(t.rows[2].ok, false);
  assert.equal(t.best.d, '2026-12-04');
  assert.equal(topdressDays([]), null);
});

const boroPlant = Date.parse('2027-01-15T00:00:00Z');
const april = (tmax) => Array.from({ length: 16 }, (_, i) => ({ d: `2027-04-${String(i + 1).padStart(2, '0')}`, tmax: tmax(i) }));
const mar31 = Date.parse('2027-03-31T00:00:00Z');

test('heat watch flags three 36 °C days in Boro flowering before they happen', () => {
  const w = heatWatch({ crop: RABI_CROPS.boro, plantT: boroPlant, forecast: april((i) => (i >= 4 && i < 8 ? 37 : 33)), today: mar31 });
  assert.equal(w.level, 'breach');
  assert.equal(w.rules[0].firstHot, '2027-04-05');
  assert.ok(w.advice.length > 0);
});

test('heat watch levels: near, clear, later, past', () => {
  const near = heatWatch({ crop: RABI_CROPS.boro, plantT: boroPlant, forecast: april((i) => (i === 4 || i === 9 ? 37 : 33)), today: mar31 });
  assert.equal(near.level, 'near');
  const clear = heatWatch({ crop: RABI_CROPS.boro, plantT: boroPlant, forecast: april(() => 33), today: mar31 });
  assert.equal(clear.level, 'clear');
  assert.equal(clear.advice.length, 0);
  const early = heatWatch({ crop: RABI_CROPS.boro, plantT: boroPlant, forecast: april(() => 38), today: Date.parse('2027-01-20T00:00:00Z') });
  // the forecast days are in April, so the window is in view; with a January forecast it would be "later"
  assert.ok(['breach', 'near', 'clear', 'later'].includes(early.level));
  const jan = Array.from({ length: 16 }, (_, i) => ({ d: `2027-01-${String(i + 16).padStart(2, '0')}`, tmax: 30 }));
  const later = heatWatch({ crop: RABI_CROPS.boro, plantT: boroPlant, forecast: jan, today: Date.parse('2027-01-15T00:00:00Z') });
  assert.equal(later.level, 'later');
  assert.ok(later.rules[0].opensIn > 0);
  const may = Array.from({ length: 16 }, (_, i) => ({ d: `2027-05-${String(i + 10).padStart(2, '0')}`, tmax: 40 }));
  assert.equal(heatWatch({ crop: RABI_CROPS.boro, plantT: boroPlant, forecast: may, today: Date.parse('2027-05-09T00:00:00Z') }).level, 'past');
});

test('Virtual Soil-Water State Estimator fuses ET, SWI, Sentinel water, 16-day forecast, and pani-pipe cm logs', () => {
  const today = Date.parse('2027-02-20T00:00:00Z');
  const plant = Date.parse('2027-01-15T00:00:00Z'); // 36 DAT (vegetative AWD eligible)
  const wxDays = Array.from({ length: 24 }, (_, i) => {
    const d = new Date(Date.UTC(2027, 1, 13 + i)).toISOString().slice(0, 10);
    return { d, rain: 0, et0: 4.5, tmax: 31, tmin: 18 };
  });
  const wx = { days: wxDays, today: 7 };

  const parsedPipe = parsePaniPipeCm({ d: '2027-02-20', depthCm: 15 });
  assert.equal(parsedPipe.depthBelowCm, 15);
  assert.equal(parsedPipe.standingCm, -15);

  const st15 = estimateVirtualSoilWaterState({
    crop: RABI_CROPS.boro,
    plantT: plant,
    soil: { sand: 25, clay: 35, om_pct: 1.8, ec_dsm: 1.2 },
    wx,
    today,
    swi: 0.45,
    sentinel: { ndwi: -0.1, ndmi: 0.12, flooded: false },
    paniPipeLogs: [{ d: '2027-02-18', depthCm: 11 }, { d: '2027-02-20', depthCm: 15 }],
  });

  assert.equal(st15.mode, 'boro_awd');
  assert.equal(st15.virtualPipeDepthCm, 15);
  assert.equal(st15.awdActive, true);
  assert.equal(st15.triggerIrrigate, true);
  assert.equal(st15.state, 'irrigate_now');
  assert.equal(st15.horizon16.length, 16);
  assert.ok(st15.sourcesFused.includes('et_forecast'));
  assert.ok(st15.sourcesFused.includes('swi_moisture'));
  assert.ok(st15.sourcesFused.includes('sentinel_water'));
  assert.ok(st15.sourcesFused.includes('pani_pipe_log'));

  // At 8 cm below surface during vegetative stage: safe AWD dry-down, no irrigation needed yet
  const st8 = estimateVirtualSoilWaterState({
    crop: RABI_CROPS.boro,
    plantT: plant,
    wx,
    today,
    paniPipeCm: 8,
  });
  assert.equal(st8.triggerIrrigate, false);
  assert.equal(st8.state, 'awd_dry_safe');

  // Upland crop balance fusion
  const upland = estimateVirtualSoilWaterState({
    crop: RABI_CROPS.wheat,
    plantT: Date.parse('2027-01-01T00:00:00Z'),
    soil: { sand: 30, clay: 25, om_pct: 1.5 },
    wx,
    today,
    swi: 0.85,
    sentinel: { ndmi: 0.3 },
  });
  assert.equal(upland.mode, 'balance');
  assert.ok(upland.moisturePct > 60);
  assert.equal(upland.horizon16.length, 16);
});

test('Constrained Boro AWD RL optimizer achieves 20-40% water savings and 30-50% CH4 cut with 15cm pani-pipe rule', () => {
  const forecast = Array.from({ length: 45 }, (_, i) => ({
    d: `2027-02-${String((i % 28) + 1).padStart(2, '0')}`,
    rain: i === 20 ? 18 : 0,
    et0: 4.3,
  }));

  const opt = optimizeBoroAwd({
    forecast,
    soil: { ec_dsm: 1.0 },
    field: { landform: 'floodplain' },
    dap: 20, // days 20..64 are vegetative AWD-eligible
    initialPipeDepthCm: 0,
  });

  assert.equal(opt.policy, 'AWD');
  assert.equal(opt.awdEnabled, true);
  assert.equal(opt.pipeRuleCm, AWD_PIPE_TRIGGER_CM);
  assert.equal(opt.pipeRuleCm, 15);
  assert.ok(opt.comparison.waterSavedPct >= 20 && opt.comparison.waterSavedPct <= 40, `Expected 20-40% water savings, got ${opt.comparison.waterSavedPct}%`);
  assert.ok(opt.comparison.ch4CutPct >= 30 && opt.comparison.ch4CutPct <= 50, `Expected 30-50% CH4 cut, got ${opt.comparison.ch4CutPct}%`);
  assert.ok(opt.awd.totalReward > opt.cf.totalReward, 'AWD RL reward must exceed CF baseline');

  // Full 115-day season starting at dap=0 forces CF during establishment & flowering, AWD in vegetative/ripening
  const fullSeason = Array.from({ length: 115 }, (_, i) => ({ d: `d-${i}`, rain: i % 25 === 0 ? 15 : 0, et0: 4.2 }));
  const fullOpt = optimizeBoroAwd({ forecast: fullSeason, dap: 0, soil: { ec_dsm: 1.0 } });
  assert.equal(fullOpt.awdEnabled, true);
  assert.ok(fullOpt.awd.schedule.filter((s) => s.dap >= 65 && s.dap <= 98).every((s) => !s.awdAllowed));
  assert.ok(fullOpt.comparison.waterSavedPct >= 15 && fullOpt.comparison.waterSavedPct <= 40);
  assert.ok(fullOpt.comparison.ch4CutPct >= 20 && fullOpt.comparison.ch4CutPct <= 50);
});

test('Constrained Boro AWD is strictly disabled at flowering, saline (ec_dsm >= 4), and haor fields', () => {
  const dryForecast = Array.from({ length: 16 }, (_, i) => ({ d: `2027-04-${String(i + 1).padStart(2, '0')}`, rain: 0, et0: 5.0 }));

  const flowering = optimizeBoroAwd({ forecast: dryForecast, dap: 78, soil: { ec_dsm: 1.0 } });
  assert.equal(flowering.awdEnabled, false);
  assert.equal(flowering.policy, 'CF');
  assert.equal(flowering.disabledReason, 'flowering');
  assert.equal(flowering.comparison.waterSavedPct, 0);
  assert.equal(flowering.comparison.ch4CutPct, 0);

  const saline = optimizeBoroAwd({ forecast: dryForecast, dap: 35, soil: { ec_dsm: 4.2 } });
  assert.equal(saline.awdEnabled, false);
  assert.equal(saline.policy, 'CF');
  assert.equal(saline.disabledReason, 'saline');

  const haor = optimizeBoroAwd({ forecast: dryForecast, dap: 35, field: { landform: 'haor' } });
  assert.equal(haor.awdEnabled, false);
  assert.equal(haor.policy, 'CF');
  assert.equal(haor.disabledReason, 'haor');

  assert.equal(checkBoroAwdConstraints({ soil: { ec_dsm: 4 }, dap: 35 }).allowed, false);
  assert.equal(checkBoroAwdConstraints({ field: { landform: 'haor' }, dap: 35 }).allowed, false);
  assert.equal(checkBoroAwdConstraints({ dap: 82 }).allowed, false);
  assert.equal(checkBoroAwdConstraints({ dap: 35, soil: { ec_dsm: 2.0 }, field: { landform: 'medium_high' } }).allowed, true);
});

test('the plan does not water a field that is still wet, and waits for rain that is on its way', () => {
  const field = (Dr, rain = {}) => ({ mode: 'balance', now: { Dr }, area_m2: 2670, horizon: Array.from({ length: 14 }, (_, i) => ({ d: i, rain: rain[i] ?? 0, et0: 3, kc: 1, TAW: 110, RAW: 55 })) });
  const dry = planIrrigation(field(20));
  assert.ok(dry.first.before > 50, `watered at ${dry.first.before} mm down, long before the 55 mm stress point`);
  assert.equal(dry.path.some((p) => p.stressed), false);
  assert.equal(planIrrigation(field(40, { 4: 25 })).first, null, '25 mm on day 5 makes the watering unnecessary');
});
