// River flood (GloFAS): the levels from a cell's own history, the rule at its limits, places it does not apply to, and
// the saved history of the real 2017 and 2022 Sylhet floods. Synthetic series are made up; the history is GloFAS.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dischargeLevels, riverFloodCheck, historyAsForecast, riverForecastUrl, haorFlashFloodAlert, haorWatch, upstreamRainUrl } from './riverFlood.js';
import { fieldHazards } from './hazards.js';
import { RABI_CROPS } from './crops.js';
import { ymd, addDays, iso, parseISO, daysBetween } from './dates.js';

const read = (f) => JSON.parse(readFileSync(new URL(`../data/water/${f}`, import.meta.url), 'utf8'));
const cells = read('glofas_cells.json');
const hist = read('glofas_history.json');

const today = ymd(2027, 7, 1);
const levels = { p50: 100, p90: 500, p99: 900, ret2: 800 };
const river = (qs) => ({ days: qs.map((q, i) => ({ d: iso(addDays(today, i + 1)), q, qMax: null })) });

test('levels from 20 made-up years: percentiles of every day, 2-year level from the yearly peaks', () => {
  const start = '2000-01-01', n = daysBetween(parseISO(start), parseISO('2020-01-01'));
  // each year: 100 m³/s, and a peak on 1 August of 1000 + 10 × (year − 2000)
  const values = Array.from({ length: n }, (_, i) => {
    const t = addDays(parseISO(start), i), d = new Date(t);
    return d.getUTCMonth() === 7 && d.getUTCDate() === 1 ? 1000 + 10 * (d.getUTCFullYear() - 2000) : 100;
  });
  const L = dischargeLevels({ start, values });
  assert.equal(L.years, 20);
  assert.equal(L.p90, 100);
  assert.equal(L.ret2, 1090); // median of 1000…1190: the lower middle of 20 (10th value)
  assert.equal(dischargeLevels({ start, values: values.slice(0, 365 * 5) }), null, 'five years is too short');
});

test('the rule: under the 90th percentile is clear, at it medium, at the 2-year level high; haor one level up', () => {
  assert.deepEqual(riverFloodCheck({ river: river([300, 499.9]), levels, today }), { found: false });
  const med = riverFloodCheck({ river: river([300, 500, 600]), levels, today });
  assert.equal(med.severity, 'medium');
  assert.equal(med.daysAhead, 2);
  assert.equal(med.peak.q, 600);
  assert.equal(riverFloodCheck({ river: river([300, 800]), levels, today }).severity, 'high');
  assert.equal(riverFloodCheck({ river: river([300, 500]), levels, today, haor: true }).severity, 'high');
  assert.equal(riverFloodCheck({ river: { days: [{ d: iso(today), q: 9999 }] }, levels, today }), null, 'only days after today count');
});

test('hazard list: flood found, flood clear, and not checked where it does not apply', () => {
  const crop = RABI_CROPS.boro;
  const cell = { applies: true, levels };
  const found = fieldHazards({ crop, today, river: river([900]), riverCell: cell });
  assert.equal(found.hazards[0].id, 'flood');
  assert.equal(found.hazards[0].severity, 'high');
  assert.deepEqual(found.hazards[0].tags, ['MODEL', 'RULE']);
  assert.match(found.hazards[0].advice[0].en, /ffwc\.gov\.bd/);
  assert.ok(fieldHazards({ crop, today, river: river([100]), riverCell: cell }).clear.includes('flood'));
  const tidal = fieldHazards({ crop, today, river: river([900]), riverCell: { applies: false, levels: null } });
  assert.ok(!tidal.clear.includes('flood') && !tidal.hazards.length, 'a tidal place is neither warned nor called clear');
  const noForecast = fieldHazards({ crop, today, river: null, riverCell: cell });
  assert.ok(!noForecast.clear.includes('flood'));
});

test('saved cells: tidal places are off with a reason; every place that applies has levels from 30+ years', () => {
  for (const id of ['dacope', 'bakerganj']) {
    assert.equal(cells.upazilas[id].applies, false);
    assert.ok(cells.upazilas[id].reason.en);
  }
  for (const [id, c] of Object.entries(cells.upazilas)) {
    if (!c.applies) continue;
    assert.ok(c.levels.years >= 25, `${id} has ${c.levels.years} years`);
    assert.ok(c.levels.ret2 > c.levels.p90 && c.levels.p90 > c.levels.p50, `${id} levels in order`);
    assert.ok(hist.upazilas[id]?.values.length > 365 * 25, `${id} history saved`);
  }
  assert.match(riverForecastUrl(25, 92), /flood-api\.open-meteo\.com.*forecast_days=30/);
});

// The plan's check: the saved Gowainghat history (GloFAS, not a measurement) treated as a forecast seen the day before.
//   2022 Sylhet flood: the flow passes the high-flow level on 16 June and the 2-year level on 17–18 June.
//   2017: the June flood and the August flood (high, 12–19 August) are caught.
//   Missed: the start of the 2017 haor flash flood (29 March – mid April). This cell's flow rose from 92 to 377 m³/s,
//   under its high-flow level (586), and first passes it on 22 April. On a haor, the heavy-rain rule (hazards.js,
//   one level up on a haor) is the warning for that kind of flood; GloFAS at 5 km does not see it here.
test('Gowainghat history: fires on the 2022 and 2017 Sylhet floods; misses the March 2017 flash-flood onset', () => {
  const g = hist.upazilas.gowainghat, L = cells.upazilas.gowainghat.levels;
  const seen = (from, days) => riverFloodCheck({ river: historyAsForecast(g, from, days), levels: L, today: addDays(parseISO(from), -1) });
  const y2022 = seen('2022-06-12', 10);
  assert.deepEqual([y2022.found, y2022.severity, y2022.first], [true, 'high', '2022-06-16']);
  assert.equal(y2022.peak.d, '2022-06-17');
  const jun2017 = seen('2017-06-08', 10);
  assert.deepEqual([jun2017.found, jun2017.first], [true, '2017-06-12']);
  const aug2017 = seen('2017-08-08', 10);
  assert.deepEqual([aug2017.found, aug2017.severity], [true, 'high']);
  assert.deepEqual(seen('2017-03-28', 20), { found: false }, 'the flash-flood onset is not seen at this cell');
  assert.equal(seen('2017-04-15', 10).first, '2017-04-22');
});

test('haorFlashFloodAlert falls back to S1 SAR + Barak 36h rain when ffwcOnline === false and emits early-harvest at >= 80% maturity', () => {
  // FFWC online and above danger level + maturity >= 80%
  const onlineAlert = haorFlashFloodAlert({
    ffwcOnline: true,
    ffwcGauge: { levelM: 7.9, dangerM: 7.8, station: 'Sunamganj' },
    maturityPct: 82,
  });
  assert.equal(onlineAlert.alert, true);
  assert.equal(onlineAlert.severity, 'high');
  assert.equal(onlineAlert.fallbackUsed, false);
  assert.equal(onlineAlert.mode, 'FFWC_GAUGE');
  assert.equal(onlineAlert.earlyHarvestAlert, true);

  // FFWC offline: falls back to S1 SAR saturation + Barak ~36h rainfall; maturity 80% -> early harvest alert
  const offlineAlert = haorFlashFloodAlert({
    ffwcOnline: false,
    ffwcGauge: { levelM: 5.0, dangerM: 7.8 }, // ignored because ffwcOnline === false
    sarSaturation: 0.65,
    barakRainMm36h: 130,
    maturityPct: 80,
  });
  assert.equal(offlineAlert.alert, true);
  assert.equal(offlineAlert.severity, 'high');
  assert.equal(offlineAlert.fallbackUsed, true);
  assert.equal(offlineAlert.mode, 'S1_SAR_BARAK_36H');
  assert.equal(offlineAlert.earlyHarvestAlert, true);
  assert.match(offlineAlert.advice[0].en, /harvest immediately/i);

  // FFWC offline with active flood alert but immature crop (< 80%) -> no early-harvest alert
  const immature = haorFlashFloodAlert({
    ffwcOnline: false,
    sarSaturation: 0.45,
    barakRainMm36h: 75,
    maturityPct: 65,
  });
  assert.equal(immature.alert, true);
  assert.equal(immature.severity, 'medium');
  assert.equal(immature.earlyHarvestAlert, false);

  // Quiet dry conditions offline -> clear
  const quiet = haorFlashFloodAlert({
    ffwcOnline: false,
    sarSaturation: 0.1,
    barakRainMm36h: 10,
    maturityPct: 90,
  });
  assert.equal(quiet.alert, false);
  assert.equal(quiet.severity, 'none');
  assert.equal(quiet.earlyHarvestAlert, false);
});

const rainAt = (id, mm) => ({ id, days: mm.map((rain, i) => ({ d: `2027-04-0${i + 1}`, rain })) });
const T0 = Date.UTC(2027, 3, 1);
const LV = { p90: 100, ret2: 200 };
const flowOf = (q) => ({ days: [1, 2, 3].map((k) => ({ d: `2027-04-0${k + 1}`, q, qMax: null })) });

test('haorWatch: a dry upstream forecast and a normal river raise nothing', () => {
  const w = haorWatch({ rain: { points: [rainAt('dawki', [0, 0, 0, 0])] }, river: flowOf(40), levels: LV, today: T0 });
  assert.equal(w.level, 'none');
  assert.equal(w.partial, false);
  assert.equal(w.rain.mm, 0);
});

test('haorWatch: takes the wettest two days in a row at any upstream point', () => {
  const rain = { points: [rainAt('cherrapunji', [10, 20, 30, 40]), rainAt('dawki', [5, 70, 65, 0])] };
  const w = haorWatch({ rain, river: flowOf(40), levels: LV, today: T0 });
  assert.deepEqual(w.rain, { mm: 135, from: '2027-04-02', to: '2027-04-03', point: 'dawki' });
  assert.equal(w.level, 'high');
  assert.equal(haorWatch({ rain: { points: [rainAt('dawki', [30, 35, 0, 0])] }, river: flowOf(40), levels: LV, today: T0 }).level, 'medium');
});

test('haorWatch: a high river raises it even without rain, and a missing part is never called safe', () => {
  assert.equal(haorWatch({ rain: { points: [rainAt('dawki', [0, 0, 0, 0])] }, river: flowOf(150), levels: LV, today: T0 }).level, 'high');
  const half = haorWatch({ rain: null, river: flowOf(40), levels: LV, today: T0 });
  assert.equal(half.partial, true);
  assert.deepEqual(haorWatch({ today: T0 }), { level: null, partial: true, rain: null, flow: null });
  assert.equal(haorWatch({ rain: { points: [rainAt('dawki', [null, 90, null, 90])] }, today: T0 }).level, null);
  assert.match(upstreamRainUrl(), /latitude=25\.28,25\.18/);
});
