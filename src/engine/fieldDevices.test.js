import test from 'node:test';
import assert from 'node:assert/strict';
import { parseMessage, toValues } from './sensors.js';
import { decideValve, assessGrainStore, FIELD_DEVICES, MAX_VALVE_MINUTES } from './fieldDevices.js';

test('parseMessage and toValues accept bounded GPS lat/lon for handheld soil tester', () => {
  const ok = parseMessage({ d: 'AGR-H01', n: 1, t: 1796350000, r: { vwc: 28.4, soil_t: 25.1, lat: 23.9301, lon: 90.1402 } });
  assert.equal(ok.ok, true);
  assert.deepEqual(toValues(ok.msg), { vwc: 28.4, soil_t: 25.1, lat: 23.9301, lon: 90.1402 });

  assert.equal(parseMessage({ d: 'AGR-H01', n: 2, t: 1796350000, r: { lat: 95 } }).error, 'bad lat');
  assert.equal(parseMessage({ d: 'AGR-H01', n: 3, t: 1796350000, r: { lon: -190 } }).error, 'bad lon');
});

test('decideValve fails closed on missing order, bad sig, timeout, full water, lost link, and obeys manual handle', () => {
  const t0 = 1_000_000;
  const goodOrder = { verified: true, issuedAt: t0, expiresAt: t0 + 30 * 60_000 };

  assert.equal(decideValve({ order: null, now: t0 }).reason, 'VALVE_NO_ORDER');
  assert.equal(decideValve({ order: { ...goodOrder, verified: false }, now: t0 }).reason, 'VALVE_BAD_SIG');
  assert.equal(decideValve({ order: goodOrder, now: t0 + 1000, waterCm: 2, targetCm: 5, lastLinkAt: t0 }).open, true);
  assert.equal(decideValve({ order: goodOrder, now: t0 + 30 * 60_000, waterCm: 2, targetCm: 5, lastLinkAt: t0 + 30 * 60_000 }).reason, 'VALVE_EXPIRED');
  assert.equal(decideValve({ order: { verified: true, issuedAt: t0, expiresAt: t0 + (MAX_VALVE_MINUTES + 10) * 60_000 }, now: t0 + MAX_VALVE_MINUTES * 60_000, waterCm: 2, targetCm: 5, lastLinkAt: t0 + MAX_VALVE_MINUTES * 60_000 }).reason, 'VALVE_MAX_LIMIT');
  assert.equal(decideValve({ order: goodOrder, now: t0 + 1000, waterCm: 5.1, targetCm: 5, lastLinkAt: t0 }).reason, 'VALVE_FULL');
  assert.equal(decideValve({ order: goodOrder, now: t0 + 200_000, waterCm: 2, targetCm: 5, lastLinkAt: t0 }).reason, 'VALVE_LINK_LOST');

  // Manual handle overrides software orders
  assert.equal(decideValve({ order: goodOrder, now: t0 + 1000, manualOverride: 'closed', lastLinkAt: t0 }).reason, 'VALVE_MANUAL_CLOSED');
  assert.equal(decideValve({ order: null, now: t0, manualOverride: 'open' }).reason, 'VALVE_MANUAL_OPEN');
});

test('assessGrainStore checks opened FSA-1074 rice EMC table and flags >90% RH', () => {
  const dry = assessGrainStore({ tempC: 25, rh: 50, horizon: 'longTerm' });
  assert.equal(dry.status, 'within_table');
  assert.ok(dry.emc <= 12);

  const damp = assessGrainStore({ tempC: 25, rh: 80, horizon: 'longTerm' });
  assert.equal(damp.status, 'alert');
  assert.equal(damp.reason, 'GRAIN_EMC_HIGH');

  const humid = assessGrainStore({ tempC: 28, rh: 95 });
  assert.equal(humid.status, 'alert');
  assert.equal(humid.reason, 'GRAIN_ABOVE_90_RH');

  assert.equal(assessGrainStore({ tempC: null, rh: 50 }).status, 'unknown');
  assert.equal(FIELD_DEVICES.length, 8);
});
