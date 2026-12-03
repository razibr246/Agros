// The farmer home (redesign step 4): risk lights keep "not checked" apart from "clear", the two most urgent actions
// come first with their three parts apart, the calendar marks the right days, the logs count each thing once, and the
// impact numbers trace to their sources. The forecasts here are made-up test weather.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { riskLights, topActions, forecastCalendar, noteHazards, warnedAhead, logAction, undoAction, actionKey, doneToday, impactSummary, citesFor, LIGHT_IDS, PUMP_TK_PER_HA_MM, AWD_CH4_CUT, N2O_OFFSET } from './farmerHome.js';
import { fieldHazards } from './hazards.js';
import { RABI_CROPS } from './crops.js';
import { CH4 } from './soilfuture.js';
import { PASSAGES } from '../data/knowledge/passages.js';
import { ymd, addDays, iso } from './dates.js';

const boro = RABI_CROPS.boro, wheat = RABI_CROPS.wheat;
const today = ymd(2027, 3, 20), todayISO = iso(today);
const forecast = (over = {}, base = { tmax: 30, tmin: 18, rain: 0, et0: 4 }) => ({
  days: Array.from({ length: 16 }, (_, i) => ({ d: iso(addDays(today, i + 1)), ...base, ...(over[i + 1] ?? {}) })),
});
const ids = new Set(PASSAGES.map((p) => p.id));

test('risk lights: found, clear and not checked stay apart', () => {
  const plantT = addDays(today, -78);
  const hz = fieldHazards({ crop: boro, plantT, today, wx: forecast({ 2: { tmax: 36 }, 3: { tmax: 37 }, 4: { tmax: 37 }, 6: { rain: 50 } }) });
  const lights = Object.fromEntries(riskLights(hz).map((l) => [l.id, l.state]));
  assert.deepEqual(Object.keys(lights), LIGHT_IDS);
  assert.equal(lights.heat, 'high');
  assert.equal(lights.rain, 'medium');
  assert.equal(lights.cold, 'clear'); // Boro is a cold crop and the forecast was read
  assert.equal(lights.salinity, 'unchecked'); // no soil test: not "not saline"
  assert.equal(lights.flood, 'unchecked'); // no river forecast given
  assert.ok(riskLights(null).every((l) => l.state === 'unchecked'));
});

test('top actions: the two most urgent, with calculated numbers, citations that exist, and no AI', () => {
  const plantT = addDays(today, -78);
  const hz = fieldHazards({ crop: boro, plantT, today, wx: forecast({ 2: { tmax: 36 }, 3: { tmax: 37 }, 4: { tmax: 37 }, 6: { rain: 95 }, 9: { tmin: 9 } }) });
  const acts = topActions({ hz, crop: boro, today });
  assert.equal(acts.length, 2);
  assert.deepEqual(acts.map((a) => a.hazardId), ['heat', 'rain']); // both high; heat is sooner
  for (const a of acts) {
    assert.equal(a.ai, null);
    assert.ok(a.calc.length >= 1 && a.calc.every((c) => c.label.bn && c.label.en && c.value.bn && c.value.en));
    assert.ok(a.cites.every((id) => ids.has(id)));
  }
  assert.match(acts[0].calc[0].value.en, /^3 at ≥ 36 °C \(limit 3\)$/);
  assert.match(acts[0].calc[0].value.bn, /^৩টি/);
});

test('every hazard cites only passages that are in the library', () => {
  for (const id of LIGHT_IDS) for (const crop of [boro, wheat, { id: 'aman' }]) for (const c of citesFor(id, crop)) assert.ok(ids.has(c), `${id} → ${c}`);
});

test('with no hazard, the watering day of the plan and the AWD tube fill the two places', () => {
  const plan = { first: { d: iso(addDays(today, 3)), grossMm: 52.4 }, m3PerMm: 1.2, path: [] };
  const hz = { hazards: [], clear: ['heat'], awd: { ok: true } };
  const acts = topActions({ hz, plan, crop: boro, stage: { id: 'veg' }, today });
  assert.deepEqual(acts.map((a) => a.id), ['water-plan', 'awd-tube']);
  assert.equal(acts[0].daysAhead, 3);
  assert.match(acts[0].calc[1].value.en, /about 52 mm \(63 m³\)/);
  assert.deepEqual(acts[1].cites, ['ccafs2014-safe-awd', 'ccafs2014-tube']);
  // A saline field is never told to dry: no AWD card
  assert.deepEqual(topActions({ hz: { ...hz, awd: { ok: false } }, plan, crop: boro, stage: { id: 'veg' }, today }).map((a) => a.id), ['water-plan']);
});

test('calendar: 16 days with heavy rain, heat in the window and watering days marked', () => {
  const plantT = addDays(today, -78);
  const wx = forecast({ 2: { tmax: 36 }, 3: { tmax: 37 }, 4: { tmax: 37 }, 6: { rain: 50 }, 12: { tmax: 38 } });
  const hz = fieldHazards({ crop: boro, plantT, today, wx });
  const plan = { path: [{ d: iso(addDays(today, 5)), refill: true, grossMm: 40.2 }] };
  const cal = forecastCalendar({ wx, today, crop: boro, plantT, hz, plan });
  assert.equal(cal.length, 16);
  assert.ok(cal[1].marks.includes('heat') && cal[3].marks.includes('heat'));
  assert.ok(cal[5].marks.includes('rain'));
  assert.ok(cal[11].marks.includes('heat')); // day 90 after planting: still inside 75–95
  assert.equal(cal[4].waterMm, 40);
  assert.equal(cal[0].waterMm, 0);
  assert.equal(cal[0].dap, 79);
  // Boro stage passes from flowering to ripening at 85% of 115 days
  const late = forecastCalendar({ wx, today, crop: boro, plantT: addDays(today, -90) });
  assert.equal(late.find((x) => x.stageStart)?.dap, 98);
  assert.equal(late.find((x) => x.stageStart).stage.id, 'mature');
  assert.ok(!cal.some((x) => x.stageStart)); // days 79–94 stay in flowering
  assert.deepEqual(forecastCalendar({ wx: null, today }), []);
});

test('hazard log: one entry per hazard and date, severity only goes up, warned-ahead counts only real lead time', () => {
  const hzA = { hazards: [{ id: 'rain', severity: 'medium', date: iso(addDays(today, 4)) }, { id: 'salinity', severity: 'medium', date: null }] };
  let log = noteHazards([], hzA, { farmerId: 'f1', todayISO });
  assert.equal(log.length, 2);
  assert.equal(noteHazards(log, hzA, { farmerId: 'f1', todayISO }), log); // unchanged: same array
  const tomorrow = iso(addDays(today, 1));
  log = noteHazards(log, { hazards: [{ id: 'rain', severity: 'high', date: iso(addDays(today, 4)) }] }, { farmerId: 'f1', todayISO: tomorrow });
  assert.equal(log.length, 2);
  assert.equal(log[0].severity, 'high');
  assert.equal(log[0].firstSeen, todayISO); // first seen stays the first day
  assert.equal(log[0].lead, 4);
  const before = warnedAhead(log, { farmerId: 'f1', todayISO });
  assert.equal(before.count, 0); // the day has not come yet
  assert.equal(before.upcoming, 1);
  const after = warnedAhead(log, { farmerId: 'f1', todayISO: iso(addDays(today, 5)) });
  assert.equal(after.count, 1);
  assert.equal(after.medianLead, 4);
  assert.equal(warnedAhead(log, { farmerId: 'f2', todayISO }).logged, 0);
});

test('"I did this": logged once a day per action as farmer-reported, and can be undone', () => {
  const e = { farmerId: 'f1', actionId: 'hz-rain', hazardId: 'rain', d: todayISO };
  let log = logAction([], e);
  assert.equal(log.length, 1);
  assert.equal(log[0].reported, 'farmer');
  assert.equal(logAction(log, e), log);
  assert.ok(doneToday(log, { farmerId: 'f1', actionId: 'hz-rain', todayISO }));
  log = undoAction(log, actionKey(e));
  assert.equal(log.length, 0);
  assert.deepEqual(logAction([], { farmerId: 'f1' }), []);
});

test('impact: water and pump cost from the plan, methane range from IPCC and the CCAFS brief, kinds kept apart', () => {
  const plan = { days: 14, best: { pumpedMm: 60, stressDays: 0.4 }, compare: { weekly: { pumpedMm: 100, stressDays: 1.4 } }, m3PerMm: 1 };
  const r = impactSummary({ plan, areaDec: 100, crop: boro, awd: { ok: true }, actions: [{ farmerId: 'f1', actionId: 'x', d: todayISO }], warned: { count: 2 }, farmerId: 'f1' });
  assert.equal(r.water.kind, 'model');
  assert.equal(r.water.savedMm, 40);
  assert.equal(r.water.savedM3, 40);
  assert.equal(r.water.pumpTk, Math.round(40 * PUMP_TK_PER_HA_MM * 100 * 0.00404686)); // 100 decimal ≈ 0.405 ha
  assert.equal(r.water.stressDaysFewer, 1);
  // 1 mm over 1 ha is 10 m³ (the FAO-56 unit check of the redesign plan)
  assert.equal(impactSummary({ plan: { ...plan, m3PerMm: 10 }, areaDec: 247.105 }).water.savedM3, 400);
  const m = r.methane;
  assert.equal(m.kind, 'projection');
  assert.ok(m.applies);
  const flooded = CH4.ef * boro.days * 100 * 0.00404686;
  assert.equal(m.floodedKg, Math.round(flooded));
  assert.deepEqual(m.kg, [Math.round(flooded * AWD_CH4_CUT.low * (1 - N2O_OFFSET.high)), Math.round(flooded * AWD_CH4_CUT.high * (1 - N2O_OFFSET.low))]);
  assert.ok(m.kg[0] < m.kg[1]);
  assert.ok(m.cites.every((id) => ids.has(id)));
  assert.equal(r.warned.kind, 'measured');
  assert.equal(r.actions.kind, 'farmer');
  assert.equal(r.actions.count, 1);
  // No AWD on a saline field, and no methane figure for a dry-land crop
  assert.equal(impactSummary({ crop: boro, awd: { ok: false, reason: { bn: 'x', en: 'saline' } }, areaDec: 50 }).methane.applies, false);
  assert.equal(impactSummary({ crop: wheat, areaDec: 50 }).methane.applies, false);
  assert.equal(impactSummary({}).water, null);
});
