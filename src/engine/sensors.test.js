import test from 'node:test';
import assert from 'node:assert/strict';
import { parseMessage, toValues, vwcFromRaw, calibrateVwc, DEFAULT_VWC_CAL, checkHistory, nodeSnapshot, compareWithModel, spreadPoints, routeOrder, missionPlan, simulateNode } from './sensors.js';
import { fieldInMetres } from './field3d.js';

const NOW = Date.UTC(2026, 11, 4, 6, 0);
const dev = { id: 'AGR-0001', mountCm: 30, lat: 23.93, lon: 90.14 };
const hist = (msgs, d = dev) => msgs.map((m) => { const p = parseMessage(m); assert.ok(p.ok, p.error); return { n: p.msg.n, t: p.msg.t, values: toValues(p.msg, d) }; });

test('messages are checked for shape', () => {
  assert.equal(parseMessage('{').error, 'not JSON');
  assert.equal(parseMessage({ d: 'x', n: 1, t: 1796350000, r: {} }).error, 'bad device id');
  assert.equal(parseMessage({ d: 'AGR-1', n: -1, t: 1796350000, r: {} }).error, 'bad counter');
  assert.equal(parseMessage({ d: 'AGR-1', n: 1, t: 1796350000, r: { rh: 'wet' } }).error, 'bad rh');
  assert.ok(parseMessage({ d: 'AGR-1', n: 1, t: 1796350000, r: { rh: 70, extra: 5 } }).ok);
});

test('calibration turns the probe reading into soil moisture', () => {
  assert.equal(vwcFromRaw(DEFAULT_VWC_CAL.dryRaw), 5);
  assert.equal(vwcFromRaw(DEFAULT_VWC_CAL.wetRaw), 45);
  const own = calibrateVwc({ dryRaw: 3100, wetRaw: 1500, dryVwc: 8, wetVwc: 48 });
  assert.equal(vwcFromRaw(2300, own), 28);
  assert.throws(() => calibrateVwc({ dryRaw: 2000, wetRaw: 2000 }));
  const v = toValues({ r: { tips: 5, dist_cm: 22, vwc_raw: 2100 } }, dev);
  assert.equal(v.rain, 1);
  assert.equal(v.water_cm, 8);
  assert.equal(v.vwc, 25);
});

test('out-of-range, spikes, stuck values, replays and future times are flagged', () => {
  const base = { d: 'AGR-0001', r: {} };
  const t0 = NOW / 1000 - 40 * 3600;
  const msgs = [];
  for (let i = 0; i < 30; i++) msgs.push({ ...base, n: i, t: Math.round(t0 + i * 3600), r: { air_t: 30 + (i % 3), soil_t: 27, rh: 80 } });
  msgs.push({ ...base, n: 30, t: Math.round(t0 + 30 * 3600), r: { air_t: 75 } }); // impossible
  msgs.push({ ...base, n: 31, t: Math.round(t0 + 31 * 3600), r: { air_t: 49 } }); // 17 °C above the last good reading two hours before
  msgs.push({ ...base, n: 31, t: Math.round(t0 + 32 * 3600), r: { air_t: 31 } }); // counter did not rise
  msgs.push({ ...base, n: 40, t: Math.round(NOW / 1000 + 3600), r: { air_t: 31 } }); // from the future
  const c = checkHistory(hist(msgs), { now: NOW });
  assert.deepEqual(c[30].flags.air_t, ['S1_RANGE']);
  assert.deepEqual(c[31].flags.air_t, ['S3_SPIKE']);
  assert.ok(c[29].flags.soil_t?.includes('S2_STUCK'), 'soil temperature unchanged for 29 h');
  assert.ok(c[32].flags.msg.includes('S6_REPLAY'));
  assert.ok(c[33].flags.msg.includes('S7_CLOCK'));
  const snap = nodeSnapshot(dev, c, { now: NOW, intervalS: 3600 });
  assert.equal(snap.values.air_t.v, 32, 'the latest usable reading (message 29), not the flagged ones after it');
  assert.ok(!snap.values.soil_t, 'a stuck sensor is not shown as a reading');
});

test('a node that stops sending is reported quiet (S4_STALE)', () => {
  const msgs = simulateNode({ id: 'AGR-0001', hours: 6, now: NOW - 5 * 3600 * 1000 });
  const snap = nodeSnapshot(dev, checkHistory(hist(msgs), { now: NOW }), { now: NOW });
  assert.equal(snap.quiet, true);
  assert.equal(snap.problems[0], 'S4_STALE');
});

test('the demo node gives a clean, plausible day and is labelled DEMO', () => {
  const msgs = simulateNode({ id: 'DEMO-1', seed: 3, hours: 48, now: NOW, paddy: true, coastal: true });
  const c = checkHistory(hist(msgs, { ...dev, id: 'DEMO-1' }), { now: NOW });
  const flagged = c.filter((h) => h.flags.msg.length || Object.keys(h.flags).length > 1);
  assert.equal(flagged.length, 0, JSON.stringify(flagged[0]?.flags));
  const snap = nodeSnapshot({ ...dev, id: 'DEMO-1', demo: true }, c, { now: NOW });
  assert.deepEqual(snap.tags, ['DEMO']);
  assert.equal(snap.quiet, false);
  for (const k of ['vwc', 'soil_t', 'air_t', 'rh', 'water_cm', 'ec', 'bat']) assert.ok(snap.values[k], k);
  assert.ok(snap.values.rain.v >= 0);
});

test('sensor and water balance: agreement and disagreement', () => {
  assert.equal(compareWithModel({ vwc: { v: 40 } }, { modelDry: true }).agree, false);
  assert.equal(compareWithModel({ vwc: { v: 10 } }, { modelDry: false }).agree, false);
  assert.equal(compareWithModel({ vwc: { v: 12 } }, { modelDry: true }).agree, true);
  assert.equal(compareWithModel({}, { modelDry: true }), null);
});

test('node and sample points fall inside an L-shaped field, and the drone plan is a valid QGroundControl file', () => {
  const lat0 = 23.93, lon0 = 90.14, d = 0.0004;
  const L = [[lon0, lat0], [lon0 + 2 * d, lat0], [lon0 + 2 * d, lat0 + d], [lon0 + d, lat0 + d], [lon0 + d, lat0 + 2 * d], [lon0, lat0 + 2 * d], [lon0, lat0]];
  const field = fieldInMetres({ type: 'Polygon', coordinates: [L] });
  const pts = spreadPoints(field, 6);
  assert.equal(pts.length, 6);
  for (const [x, y] of pts) {
    let c = false; const r = field.ring;
    for (let i = 0, j = r.length - 1; i < r.length; j = i++) if ((r[i][1] > y) !== (r[j][1] > y) && x < ((r[j][0] - r[i][0]) * (y - r[i][1])) / (r[j][1] - r[i][1]) + r[i][0]) c = !c;
    assert.ok(c, `${x},${y} inside`);
  }
  const { order } = routeOrder(pts);
  assert.deepEqual([...order].sort(), [0, 1, 2, 3, 4, 5]);
  const back = field.toXY(...field.toLatLon(pts[0][0], pts[0][1]));
  assert.ok(Math.hypot(back[0] - pts[0][0], back[1] - pts[0][1]) < 0.001, 'metres → lat/lon → metres within a millimetre');
  const m = missionPlan(pts, field.toLatLon, { altM: 12 });
  assert.ok(Math.abs(m.stops[0].lat - lat0) < 0.002 && Math.abs(m.stops[0].lon - lon0) < 0.002);
  assert.equal(m.plan.fileType, 'Plan');
  assert.equal(m.plan.mission.items.length, 6);
  assert.equal(m.plan.mission.items[0].command, 16);
  assert.equal(m.plan.mission.items[0].params[6], 12);
  assert.ok(m.lengthM > 0);
});
