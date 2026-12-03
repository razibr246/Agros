// Officer triage and the public demo places (redesign step 5): farms ranked worst first, "not checked" never counted
// as safe, clusters only where farms share a hazard, SMS drafts inside the phone's part limits, the flood outlook
// against the cell's own levels, and the simulated April heat marking every number it changes.
// The forecasts and river flows here are made-up test data.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { triageFarms, filterTriage, triageCounts, hazardClusters, smsDraft, smsInfo, floodOutlook } from './triage.js';
import { DEMO_PLACES, seasonPlantT, placeBrief, simulateFloweringHeat } from './demoPlaces.js';
import { RABI_CROPS } from './crops.js';
import { fieldHazards } from './hazards.js';
import { ymd, addDays, iso } from './dates.js';
import { LIGHT_IDS } from './farmerHome.js';

const today = ymd(2027, 3, 20);
const forecast = (over = {}, base = { tmax: 30, tmin: 18, rain: 0, et0: 4 }) => ({
  days: Array.from({ length: 16 }, (_, i) => ({ d: iso(addDays(today, i + 1)), ...base, ...(over[i + 1] ?? {}) })),
});
const farm = (id, union, lat = 24.4, lon = 88.5) => ({ id, union, lat, lon, name: { bn: id, en: id } });

test('triage ranks high before medium before none, and a farm with no plan is unchecked, not safe', () => {
  const farms = [farm('A', 'u1'), farm('B', 'u1'), farm('C', 'u2'), farm('D', 'u2'), farm('E', 'u2')];
  const plans = [
    { plot_id: 'A', crop: 'wheat', date: addDays(today, -60) },
    { plot_id: 'B', crop: 'tomato', date: addDays(today, -60) },
    { plot_id: 'C', crop: 'wheat', date: addDays(today, -60) },
    { plot_id: 'D', crop: 'tomato', date: addDays(today, -60) },
  ];
  const wxByUnion = { u1: forecast({ 4: { rain: 95 } }), u2: forecast({ 6: { tmin: 9 } }) };
  const rows = triageFarms({ farms, plans, wxByUnion, today });
  assert.deepEqual(rows.map((r) => `${r.id}:${r.worst}`), ['A:high', 'B:high', 'D:medium', 'C:null', 'E:null']);
  assert.equal(rows.find((r) => r.id === 'E').checked, false); // no plan
  assert.equal(rows.find((r) => r.id === 'C').checked, true); // checked and clear
  assert.ok(!rows.find((r) => r.id === 'A').clear.includes('water')); // the water balance is not run in triage
  const c = triageCounts(rows);
  assert.deepEqual([c.farms, c.checked, c.atRisk, c.high], [5, 4, 3, 2]);
  assert.deepEqual(c.by.rain, { high: 2, medium: 0 });
  assert.deepEqual(filterTriage(rows, { union: 'u2', hazard: 'cold' }).map((r) => r.id), ['D']);
});

test('triage uses the farm\'s soil test and haor field like the farmer\'s own list', () => {
  const farms = [farm('S', 'u1'), farm('H', 'u1')];
  const plans = [{ plot_id: 'S', crop: 'boro', date: addDays(today, -30) }, { plot_id: 'H', crop: 'boro', date: addDays(today, -30) }];
  const rows = triageFarms({ farms, plans, wxByUnion: { u1: forecast({ 5: { rain: 50 } }) }, today, soilEc: { S: 9 }, landform: { H: 'haor' } });
  const own = fieldHazards({ crop: RABI_CROPS.boro, plantT: addDays(today, -30), today, wx: forecast({ 5: { rain: 50 } }), field: { landform: 'haor' } });
  assert.deepEqual(rows.find((r) => r.id === 'H').hazards.map((h) => h.id + h.severity), own.hazards.map((h) => h.id + h.severity));
  assert.ok(rows.find((r) => r.id === 'S').hazards.some((h) => h.id === 'salinity' && h.severity === 'high'));
});

test('clusters: farms sharing a hazard in one union, at their centre; a lone farm is not a cluster', () => {
  const rows = [
    { id: 'A', union: 'u1', lat: 24, lon: 88, hazards: [{ id: 'rain', severity: 'medium', date: '2027-03-25' }] },
    { id: 'B', union: 'u1', lat: 26, lon: 90, hazards: [{ id: 'rain', severity: 'high', date: '2027-03-24' }] },
    { id: 'C', union: 'u2', lat: 25, lon: 89, hazards: [{ id: 'rain', severity: 'high', date: '2027-03-24' }] },
  ];
  const cl = hazardClusters(rows);
  assert.equal(cl.length, 1);
  assert.deepEqual([cl[0].union, cl[0].hazardId, cl[0].severity, cl[0].n, cl[0].lat, cl[0].lon, cl[0].date], ['u1', 'rain', 'high', 2, 25, 89, '2027-03-24']);
  assert.equal(hazardClusters(rows, { min: 1 }).length, 2);
});

test('SMS drafts for every hazard stay inside the part limits, in Bangla (Unicode, 67 a part) and English (160)', () => {
  const sign = { bn: 'উপজেলা কৃষি অফিস, গোদাগাড়ী', en: 'Upazila agriculture office, Godagari' };
  const wx = forecast({ 2: { tmax: 37 }, 3: { tmax: 37 }, 4: { tmax: 37 }, 5: { rain: 95 }, 6: { tmin: 7 } });
  const hz = fieldHazards({ crop: RABI_CROPS.boro, plantT: addDays(today, -78), today, wx, soil: { ec_dsm: 9 } });
  assert.ok(hz.hazards.length >= 4);
  for (const h of hz.hazards) for (const lang of ['bn', 'en']) {
    const d = smsDraft({ hazardId: h.id, date: h.date, advice: h.advice?.[0], sign: sign[lang], lang });
    assert.ok(d.fits, `${h.id} ${lang}: ${d.parts.map((p) => p.length)}`);
    assert.equal(d.unicode, lang === 'bn');
    assert.ok(d.parts.length <= 4, `${h.id} ${lang} has ${d.parts.length} parts`);
    assert.ok(d.text.includes(lang === 'bn' ? 'সতর্কতা' : 'Warning'));
  }
  const en = smsInfo('Short English text.');
  assert.deepEqual([en.parts.length, en.unicode, en.perPart, en.fits], [1, false, 160, true]);
});

test('flood outlook compares flow with the cell\'s own levels, never a water level', () => {
  const levels = { p50: 200, p90: 586, ret2: 747 };
  const river = { days: Array.from({ length: 10 }, (_, i) => ({ d: iso(addDays(today, i)), q: [100, 300, 500, 600, 700, 800, 650, 400, 300, 200][i] })) };
  const o = floodOutlook({ river, levels, today });
  assert.equal(o.days.length, 9); // today itself is not ahead
  assert.equal(o.level, 'high');
  assert.equal(o.first.d, iso(addDays(today, 3)));
  assert.equal(o.peak.q, 800);
  assert.equal(floodOutlook({ river: { days: [{ d: iso(addDays(today, 1)), q: 300 }] }, levels, today }).level, 'clear');
  assert.equal(floodOutlook({ river: null, levels, today }), null);
});

test('demo places: three places with a sample farmer each; the brief is the farmer\'s own hazard list', () => {
  assert.deepEqual(DEMO_PLACES.map((p) => p.id), ['godagari', 'gowainghat', 'dacope']);
  const boro = RABI_CROPS.boro;
  const dec = ymd(2026, 12, 3);
  assert.equal(iso(seasonPlantT(boro, dec)), '2027-01-15');
  assert.equal(iso(seasonPlantT(RABI_CROPS.tomato, dec)), '2026-11-15');
  const wx = { days: Array.from({ length: 16 }, (_, i) => ({ d: iso(addDays(dec, i + 1)), tmax: 26, tmin: 12, rain: i === 2 ? 50 : 0 })) };
  const b = placeBrief({ wx, today: dec, crop: boro, plantT: seasonPlantT(boro, dec), field: { landform: 'haor' } });
  assert.equal(b.heavyDays, 1);
  assert.equal(b.rain16, 50);
  assert.equal(b.hz.hazards.find((h) => h.id === 'rain').severity, 'high'); // haor lifts heavy rain to high
  assert.ok(LIGHT_IDS.includes('rain'));
});

test('simulated April heat: today moves to just before flowering, heat turns high, and every changed number is listed', () => {
  const boro = RABI_CROPS.boro;
  const dec = ymd(2026, 12, 3);
  const plantT = seasonPlantT(boro, dec);
  const wx = { today: 0, days: Array.from({ length: 17 }, (_, i) => ({ d: iso(addDays(dec, i)), tmax: 26, tmin: 12, rain: 0 })) };
  const sim = simulateFloweringHeat({ wx, crop: boro, plantT });
  assert.equal(iso(sim.today), '2027-03-28'); // day 72 after 15 Jan; the window opens on day 75 (31 Mar)
  const hz = fieldHazards({ crop: boro, plantT, today: sim.today, wx: sim.wx });
  const heat = hz.hazards.find((h) => h.id === 'heat');
  assert.equal(heat.severity, 'high');
  assert.equal(heat.trigger.hotDays, 3);
  assert.deepEqual(sim.wx.days.filter((x) => x.tmax >= 36).map((x) => x.d), ['2027-04-01', '2027-04-02', '2027-04-03']); // April heat
  assert.equal(sim.changed[0].field, 'today');
  assert.equal(sim.changed.filter((c) => c.field === 'tmax').length, 16);
  assert.ok(sim.wx.simulated);
  assert.equal(simulateFloweringHeat({ wx, crop: RABI_CROPS.wheat ?? null, plantT: null }), null);
});
