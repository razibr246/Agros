import test from 'node:test';
import assert from 'node:assert/strict';
import { routeIndex, pointAt, snap, emptyTrack, addPing, addPings, trackStatus, simulatedKm, simulatedPings, mayShare, TRACK } from './truckTracking.js';
import { TRUCK_KMH } from './exchange.js';

// An L-shaped road near Dhaka: ~11 km north, then ~10 km east.
const PATH = [[23.70, 90.30], [23.80, 90.30], [23.80, 90.40]];
const idx = routeIndex(PATH);
const T0 = Date.parse('2026-12-14T04:00:00Z');
const at = (min) => new Date(T0 + min * 60e3).toISOString();
const ping = (min, p, extra = {}) => ({ at: at(min), lat: p[0], lon: p[1], accuracyM: 10, source: 'gps', ...extra });
const kmAt = (km) => pointAt(idx, km);

test('a route knows its length and the point at any km', () => {
  assert.ok(Math.abs(idx.total - (11.12 + 10.19)) < 0.1);
  assert.deepEqual(pointAt(idx, 0), PATH[0]);
  assert.deepEqual(pointAt(idx, 999), PATH[2]);
  const mid = pointAt(idx, idx.cum[1]);
  assert.ok(Math.abs(mid[0] - 23.8) < 1e-9 && Math.abs(mid[1] - 90.3) < 1e-9);
  assert.throws(() => routeIndex([[23, 90]]), /two points/);
});

test('a fix snaps to the nearest point on the road and says how far off it is', () => {
  const s = snap(idx, [23.75, 90.305]); // ~0.5 km east of the first leg, half way up it
  assert.ok(Math.abs(s.km - idx.cum[1] / 2) < 0.05);
  assert.ok(s.offKm > 0.45 && s.offKm < 0.6);
  const s2 = snap(idx, [23.81, 90.35]); // just north of the second leg
  assert.ok(s2.km > idx.cum[1] && s2.seg === 1);
});

test('bad fixes are kept out and counted: outside Bangladesh, poor accuracy, older, impossible jump', () => {
  let tr = emptyTrack();
  const r1 = addPing(tr, idx, ping(0, kmAt(0)));
  assert.ok(r1.ok); tr = r1.track;
  assert.equal(addPing(tr, idx, ping(1, [51.5, -0.1])).why, 'place');
  assert.equal(addPing(tr, idx, ping(1, kmAt(0.3), { accuracyM: 900 })).why, 'accuracy');
  assert.equal(addPing(tr, idx, ping(0, kmAt(0.1))).why, 'old');
  assert.equal(addPing(tr, idx, ping(1, kmAt(15))).why, 'jump'); // 15 km in a minute
  const r = addPing(tr, idx, ping(1, [23.75, 90.3], { at: 'not a time' }));
  assert.equal(r.why, 'time');
  assert.equal(r.track.rejected, 1);
});

test('progress does not slide back on GPS jitter but follows a real reversal', () => {
  let tr = addPings(emptyTrack(), idx, [ping(0, kmAt(0)), ping(5, kmAt(2))]);
  tr = addPing(tr, idx, ping(6, kmAt(1.85))).track; // 150 m back: jitter
  assert.ok(Math.abs(tr.km - 2) < 0.02);
  tr = addPing(tr, idx, ping(8, kmAt(1.2))).track;  // 800 m back: real
  assert.ok(Math.abs(tr.km - 1.2) < 0.02);
});

test('speed is smoothed from route km per hour, and ETA blends it with the cited 19 km/h', () => {
  // 30 km/h steady: 0.5 km a minute
  const pings = Array.from({ length: 31 }, (_, m) => ping(m, kmAt(m * 0.5)));
  const tr = addPings(emptyTrack(), idx, pings);
  const st = trackStatus(tr, idx, at(30));
  assert.equal(st.mode, 'live');
  assert.ok(Math.abs(st.speedKmh - 30) < 0.5);
  assert.ok(Math.abs(st.km - 15) < 0.05);
  // 15 km covered < BLEND_KM: weight 0.75 on own speed
  const blend = 30 * 0.75 + TRUCK_KMH * 0.25;
  assert.ok(Math.abs(st.etaHours - st.kmLeft / blend) < 0.02);
  assert.ok(Date.parse(st.etaRange[0]) < Date.parse(st.eta) && Date.parse(st.eta) < Date.parse(st.etaRange[1]));
});

test('status: none before a fix, live, stale, lost by age; a stale ETA counts from the last fix', () => {
  assert.equal(trackStatus(emptyTrack(), idx, at(0)).mode, 'none');
  const tr = addPings(emptyTrack(), idx, [ping(0, kmAt(0)), ping(2, kmAt(0.6))]);
  assert.equal(trackStatus(tr, idx, at(2.5)).mode, 'live');
  const stale = trackStatus(tr, idx, at(2 + 5));
  assert.equal(stale.mode, 'stale');
  assert.ok(Date.parse(stale.eta) < Date.parse(at(7)) + stale.etaHours * 3600e3);
  assert.equal(trackStatus(tr, idx, at(2 + TRACK.LOST_S / 60 + 1)).mode, 'lost');
});

test('off the route after two far fixes in a row, back on when it returns; progress holds meanwhile', () => {
  let tr = addPings(emptyTrack(), idx, [ping(0, kmAt(0)), ping(4, kmAt(2))]);
  tr = addPing(tr, idx, ping(6, [23.72, 90.33])).track; // ~2.6 km east of the road
  assert.equal(tr.offRoute, false);
  tr = addPing(tr, idx, ping(8, [23.725, 90.335])).track;
  assert.equal(tr.offRoute, true);
  assert.ok(Math.abs(tr.km - 2) < 0.02);
  tr = addPing(tr, idx, ping(14, kmAt(3))).track;
  assert.equal(tr.offRoute, false);
  assert.deepEqual(tr.events.map((e) => e.kind), ['first_fix', 'off_route', 'back_on_route']);
});

test('events: halfway, nearly there, arrived — each once', () => {
  const step = idx.total / 20;
  const pings = Array.from({ length: 21 }, (_, i) => ping(i * 3, kmAt(i * step)));
  const tr = addPings(emptyTrack(), idx, [...pings, ping(70, kmAt(idx.total))]);
  const kinds = tr.events.map((e) => e.kind);
  assert.deepEqual(kinds, ['first_fix', 'halfway', 'near', 'arrived']);
  const st = trackStatus(tr, idx, at(70));
  assert.equal(st.arrived, true);
  assert.equal(st.etaHours, 0);
});

test('a truck standing still for ten minutes is reported stopped, and its ETA uses the usual speed', () => {
  const pings = [ping(0, kmAt(0)), ping(4, kmAt(2)), ...Array.from({ length: 8 }, (_, i) => ping(6 + i * 2, kmAt(2)))];
  const st = trackStatus(addPings(emptyTrack(), idx, pings), idx, at(20));
  assert.equal(st.stopped, true);
  assert.ok(st.stoppedMin >= TRACK.STOP_MIN);
  assert.ok(Number.isFinite(st.etaHours) && st.etaHours < st.kmLeft / 5 + 1e-9);
});

test('the simulated drive is the same every time, moves forward, stops once, and ends at the drop', () => {
  const a = simulatedKm(idx, 'BK-1', 0.5), b = simulatedKm(idx, 'BK-1', 0.5);
  assert.equal(a, b);
  assert.ok(simulatedKm(idx, 'BK-1', 0.6) >= a);
  assert.equal(simulatedKm(idx, 'BK-1', 10), idx.total);
  const left = at(0);
  const all = simulatedPings(idx, { seed: 'BK-1', leftAt: left, to: at(180), everyS: 30 });
  assert.ok(all.every((p) => p.source === 'sim'));
  const part = simulatedPings(idx, { seed: 'BK-1', leftAt: left, from: at(30), to: at(40), everyS: 30 });
  assert.deepEqual(part, all.filter((p) => p.at >= at(30) && p.at <= at(40)));
  const tr = addPings(emptyTrack(), idx, all);
  assert.equal(tr.rejected, 0, 'the simulation never trips the checks');
  assert.ok(tr.events.some((e) => e.kind === 'arrived'));
});

test('a phone shares its place only while the trip is live', () => {
  for (const s of ['paid', 'at_pickup', 'loaded', 'on_road']) assert.equal(mayShare({ state: s }), true);
  for (const s of ['requested', 'countered', 'accepted', 'delivered', 'cancelled']) assert.equal(mayShare({ state: s }), false);
  assert.equal(mayShare(null), false);
});
