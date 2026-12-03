import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  makeUpdate, addUpdate, correctUpdate, timelineOf, streak, freshness, rainBaseline, compareToRecord, analyzeUpdate,
  addInsightFeedback, regionalSummary, MAX_UPDATES, MIN_CELL,
} from './farmerUpdate.js';
import { parseISO, addDays, DAY } from './dates.js';

const NOW = parseISO('2026-12-03') + 10 * 3600e3;
const base = (o = {}) => ({ farmerId: 'f1', parcelId: 'p1', cropStatus: 'normal', soilStatus: 'normal', activities: ['none'], problem: 'none', observedAt: NOW - 3600e3, submittedAt: NOW, syncKey: 'k1', union: 'u1', ...o });

// a climate stub: `perDay(t)` mm of rain for every day
const clim = (perDay) => ({ val: (v, t) => (v === 'prec' ? perDay(t) : null) });
// a forecast stub in the shape of engine/water.js fetchLiveWeather
const wx = ({ rain7 = 10, next = [0, 0, 0, 0, 0, 0, 0, 0], fetched = NOW - 3600e3, saved = null } = {}) => ({
  rain7, rainNext3: next.slice(1, 4).reduce((a, b) => a + b, 0), today: 0, days: next.map((rain) => ({ rain })), fetched, ...(saved ? { saved } : {}),
});

test('makeUpdate: a plain check-in is stored as farmer-reported with both times kept apart', () => {
  const r = makeUpdate(base({ observedAt: NOW - 2 * DAY }));
  assert.equal(r.ok, true);
  assert.equal(r.update.source, 'farmer');
  assert.equal(r.update.type, 'DAILY_CHECK_IN');
  assert.equal(r.update.observedAt, NOW - 2 * DAY);
  assert.equal(r.update.submittedAt, NOW);
});

test('makeUpdate: type follows what was reported', () => {
  assert.equal(makeUpdate(base({ activities: ['irrigation'] })).update.type, 'FIELD_ACTIVITY');
  assert.equal(makeUpdate(base({ problem: 'pest' })).update.type, 'PROBLEM_REPORT');
});

test('makeUpdate: refuses what cannot be true or saved', () => {
  const errs = (o) => makeUpdate(base(o)).errors ?? [];
  assert.ok(errs({ cropStatus: 'great' }).includes('cropStatus'));
  assert.ok(errs({ activities: [] }).includes('activities'));
  assert.ok(errs({ activities: ['none', 'irrigation'] }).includes('activities'));
  assert.ok(errs({ observedAt: NOW + DAY }).includes('future'));
  assert.ok(errs({ observedAt: NOW - 40 * DAY }).includes('tooOld'));
  assert.ok(errs({ note: 'x'.repeat(501) }).includes('note'));
  assert.ok(errs({ problem: 'other', note: '' }).includes('noteNeeded'));
  assert.ok(errs({ farmerId: '' }).includes('farmer'));
});

test('addUpdate: an offline retry with the same sync key is stored once, newest observation first, capped', () => {
  const a = makeUpdate(base({ syncKey: 'a', observedAt: NOW - 2 * DAY })).update;
  const b = makeUpdate(base({ syncKey: 'b', observedAt: NOW - DAY })).update;
  let list = addUpdate([], a);
  list = addUpdate(list, b);
  list = addUpdate(list, { ...a, note: 'retry' });
  assert.deepEqual(list.map((u) => u.syncKey), ['b', 'a']);
  assert.equal(list[1].note, '');
  let big = [];
  for (let i = 0; i < MAX_UPDATES + 20; i++) big = addUpdate(big, { ...a, syncKey: `s${i}`, observedAt: NOW - i * 1000 });
  assert.equal(big.length, MAX_UPDATES);
});

test('correctUpdate keeps the key, times and source; timelineOf keeps one farm and field', () => {
  const a = makeUpdate(base()).update;
  const c = correctUpdate([a], 'k1', { soilStatus: 'dry', source: 'officer', observedAt: 0 }, NOW)[0];
  assert.equal(c.soilStatus, 'dry');
  assert.equal(c.source, 'farmer');
  assert.equal(c.observedAt, a.observedAt);
  assert.equal(c.editedAt, NOW);
  const other = makeUpdate(base({ farmerId: 'f2', syncKey: 'k2' })).update;
  assert.deepEqual(timelineOf([a, other], { farmerId: 'f1', parcelId: 'p1' }).map((u) => u.syncKey), ['k1']);
});

test('streak counts days in a row with a report', () => {
  const today = parseISO('2026-12-03');
  const list = [0, 1, 2, 4].map((d, i) => ({ observedAt: addDays(today, -d) + 4 * 3600e3, syncKey: `x${i}` }));
  assert.equal(streak(list, today), 3);
  assert.equal(streak([], today), 0);
});

test('freshness: fresh, delayed, stale, unavailable', () => {
  assert.equal(freshness(wx({ fetched: NOW - 2 * 3600e3 }), NOW).status, 'fresh');
  assert.equal(freshness(wx({ fetched: NOW - 10 * 3600e3 }), NOW).status, 'delayed');
  assert.equal(freshness(wx({ fetched: NOW - 30 * 3600e3 }), NOW).status, 'stale');
  assert.equal(freshness(wx({ saved: { at: NOW - 3600e3 } }), NOW).status, 'delayed');
  assert.equal(freshness(null, NOW).status, 'unavailable');
});

test('rainBaseline uses the same days in every season and needs ten of them', () => {
  const b = rainBaseline(clim((t) => (new Date(t).getUTCFullYear() % 2 ? 2 : 4)), parseISO('2026-12-03'), { days: 7 });
  assert.equal(b.n, 25);
  assert.ok(b.p25 >= 14 && b.p75 <= 28);
  const thin = rainBaseline(clim((t) => (new Date(t).getUTCFullYear() < 2020 ? null : 1)), parseISO('2026-12-03'));
  assert.equal(thin.p25, null);
  assert.equal(compareToRecord(1, b), 'below');
  assert.equal(compareToRecord(40, b), 'above');
  assert.equal(compareToRecord(20, b), 'usual');
  // a week with no rain is "usual" in a season that is almost always dry
  assert.equal(compareToRecord(0, rainBaseline(clim(() => 0), parseISO('2026-12-03'))), 'usual');
});

const wet = rainBaseline(clim(() => 5), parseISO('2026-12-03')); // every season had 35 mm in this week

test('analyze: dry soil, a dry week below the record and no rain coming is a water-stress watch with evidence', () => {
  const u = makeUpdate(base({ soilStatus: 'dry' })).update;
  const r = analyzeUpdate({ update: u, wx: wx({ rain7: 2 }), now: NOW, past: wet });
  assert.equal(r.code, 'FU_WATER_STRESS');
  assert.equal(r.severity, 'watch');
  assert.equal(r.confidence.level, 'high');
  assert.ok(r.evidence.some((e) => e.kind === 'farmer') && r.evidence.some((e) => e.kind === 'forecast') && r.evidence.some((e) => e.kind === 'record'));
  assert.ok(r.rule && r.limitations.length >= 2);
});

test('analyze: dry soil and a weak crop together raise it to a warning', () => {
  const u = makeUpdate(base({ soilStatus: 'dry', cropStatus: 'poor' })).update;
  assert.equal(analyzeUpdate({ update: u, wx: wx({ rain7: 2 }), now: NOW, past: wet }).severity, 'warning');
});

test('analyze: standing water with a heavy-rain day coming is a drainage warning', () => {
  const u = makeUpdate(base({ soilStatus: 'waterlogged' })).update;
  const r = analyzeUpdate({ update: u, wx: wx({ next: [0, 50, 0, 0, 0, 0, 0, 0] }), now: NOW, past: wet });
  assert.equal(r.code, 'FU_WATERLOG_HEAVY_RAIN');
  assert.equal(r.severity, 'warning');
});

test('analyze: a reported pest is sent to the office, and no answer ever gives a dose', () => {
  const u = makeUpdate(base({ problem: 'pest' })).update;
  const r = analyzeUpdate({ update: u, wx: wx(), now: NOW, past: wet });
  assert.equal(r.code, 'FU_PROBLEM_REFER');
  assert.equal(r.refer, true);
  const all = JSON.stringify(r);
  assert.ok(!/\d+\s*(ml|g|kg)\s*(\/|per)/i.test(all), 'no dose in the answer');
});

test('analyze: urea before 20 mm of rain is a watch', () => {
  const u = makeUpdate(base({ activities: ['fertilizer'] })).update;
  const r = analyzeUpdate({ update: u, wx: wx({ next: [4, 10, 8, 0, 0, 0, 0, 0] }), now: NOW, past: wet });
  assert.ok([r.code, ...r.others.map((o) => o.code)].includes('FU_FERT_BEFORE_RAIN'));
});

test('analyze: a stale forecast never raises a warning on its own and lowers confidence', () => {
  const u = makeUpdate(base({ soilStatus: 'waterlogged' })).update;
  const r = analyzeUpdate({ update: u, wx: wx({ next: [0, 80, 0, 0, 0, 0, 0, 0], fetched: NOW - 40 * 3600e3 }), now: NOW, past: wet });
  assert.notEqual(r.severity, 'warning');
  assert.notEqual(r.confidence.level, 'high');
  assert.equal(r.freshness.status, 'stale');
  const none = analyzeUpdate({ update: makeUpdate(base()).update, wx: null, now: NOW, past: null });
  assert.equal(none.confidence.level, 'low');
  assert.equal(none.code, 'FU_RECORDED');
});

test('addInsightFeedback keeps one answer per update', () => {
  let f = addInsightFeedback([], { updateKey: 'k1', code: 'X', helpful: true, at: 1 });
  f = addInsightFeedback(f, { updateKey: 'k1', code: 'X', helpful: false, action: 'checked_soil', at: 2 });
  assert.equal(f.length, 1);
  assert.equal(f[0].helpful, false);
});

test('regionalSummary: each farm counts once, small unions are suppressed, no names or notes leave', () => {
  const list = [];
  for (let i = 0; i < MIN_CELL; i++) list.push(makeUpdate(base({ farmerId: `a${i}`, syncKey: `a${i}`, union: 'big', soilStatus: i < 2 ? 'dry' : 'normal', note: 'secret' })).update);
  list.push(makeUpdate(base({ farmerId: 'a0', syncKey: 'a0b', union: 'big', observedAt: NOW - 5 * DAY })).update); // older, same farm
  list.push(makeUpdate(base({ farmerId: 'b0', syncKey: 'b0', union: 'small' })).update);
  const r = regionalSummary(list, { now: NOW });
  const big = r.find((x) => x.union === 'big'), small = r.find((x) => x.union === 'small');
  assert.equal(big.farms, MIN_CELL);
  assert.equal(big.dry, 40);
  assert.equal(small.suppressed, true);
  assert.equal(small.farms, null);
  assert.ok(!JSON.stringify(r).includes('secret') && !JSON.stringify(r).includes('a0'));
});
