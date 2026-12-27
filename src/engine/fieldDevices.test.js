import test from 'node:test';
import assert from 'node:assert/strict';
import { parseMessage, toValues } from './sensors.js';
import { decideValve, gateDrive, GATE_LEAVE_MS, guardLight, assessGrainStore, FIELD_DEVICES, MAX_VALVE_MINUTES, VALVE_REASON_LABEL, GATE_REASON_LABEL, GUARD_LIGHT_LABEL } from './fieldDevices.js';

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

  // A dead water sensor closes the valve: it must never fill blind
  assert.equal(decideValve({ order: goodOrder, now: t0 + 1000, targetCm: 5, lastLinkAt: t0 }).reason, 'VALVE_NO_WATER_READING');
  assert.equal(decideValve({ order: goodOrder, now: t0 + 1000, waterCm: NaN, targetCm: 5, lastLinkAt: t0 }).open, false);

  // Manual handle overrides software orders
  assert.equal(decideValve({ order: goodOrder, now: t0 + 1000, manualOverride: 'closed', lastLinkAt: t0 }).reason, 'VALVE_MANUAL_CLOSED');
  assert.equal(decideValve({ order: null, now: t0, manualOverride: 'open' }).reason, 'VALVE_MANUAL_OPEN');
});

test('a low battery shuts the gate before the power is gone, even over the open switch', () => {
  assert.deepEqual(decideValve({ batteryLow: true, manualOverride: 'open' }), { open: false, reason: 'VALVE_BATTERY_LOW' });
  // A gate that could not open is shut again, not left half open
  assert.deepEqual(decideValve({ openBlocked: true, manualOverride: 'open' }), { open: false, reason: 'VALVE_GATE_STUCK' });
});

test('gateDrive stops at the ends, on a push, on a cut switch wire, on a long travel and with no limit set', () => {
  const g = { limitMa: 800, currentMa: 200, movingMs: 1000 };
  assert.equal(gateDrive({ ...g, wantOpen: true }).motor, 'open');
  assert.equal(gateDrive(g).motor, 'close');
  assert.equal(gateDrive({ ...g, wantOpen: true, atOpen: true }).reason, 'GATE_THERE');
  assert.equal(gateDrive({ ...g, atClosed: true }).reason, 'GATE_THERE');
  assert.equal(gateDrive({ ...g, currentMa: 900 }).reason, 'GATE_BLOCKED');
  assert.equal(gateDrive({ ...g, currentMa: 900, tries: 2 }).reason, 'GATE_JAMMED');
  assert.equal(gateDrive({ ...g, atClosed: true, atOpen: true }).reason, 'GATE_SWITCH_FAULT');
  assert.equal(gateDrive({ ...g, wantOpen: true, atClosed: true, movingMs: GATE_LEAVE_MS + 1 }).reason, 'GATE_SWITCH_FAULT');
  assert.equal(gateDrive({ ...g, movingMs: 45001 }).reason, 'GATE_TOO_SLOW');
  assert.equal(gateDrive({ ...g, fault: 'GATE_JAMMED' }).motor, 'stop');
  assert.equal(gateDrive({ wantOpen: true }).reason, 'GATE_NO_LIMIT_SET');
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

  // Beyond the table's last row (100 °F) no moisture may be read, however dry the air looks
  assert.equal(assessGrainStore({ tempC: 50, rh: 40 }).reason, 'GRAIN_HOTTER_THAN_TABLE');
  assert.equal(assessGrainStore({ tempC: null, rh: 50 }).status, 'unknown');
  assert.equal(FIELD_DEVICES.length, 8);
});

test('the grain guard is green only when three fresh, believable depths look dry', () => {
  const dry = { tempC: 25, rh: 50, ageS: 0 };
  assert.equal(guardLight([dry, dry, dry]), 'dry');
  assert.equal(guardLight([dry, { tempC: 25, rh: 65 }, dry]), 'damp');
  assert.equal(guardLight([dry, dry, { tempC: 25, rh: 80 }]), 'wet');
  assert.equal(guardLight([dry, dry, { tempC: 25, rh: 95 }]), 'wet');
  // A dead probe reads 0 % or nothing, an old reading is no reading: never green
  for (const bad of [{ tempC: 25, rh: 0 }, { tempC: null, rh: null }, { ...dry, ageS: 9999 }]) assert.equal(guardLight([dry, bad, dry]), 'fault');
  assert.equal(guardLight([dry, dry]), 'fault');
  // Warming grain looks drier in the table: heat comes first, even with another probe dead
  assert.equal(guardLight([dry, { tempC: 50, rh: 40 }, { tempC: null, rh: null }]), 'hot');
  assert.equal(guardLight([dry, dry, { tempC: 35, rh: 40 }], { hotC: 34 }), 'hot');
});

test('simulator bilingual labels cover every valve, gate and grain-guard state', () => {
  for (const r of ['VALVE_OK', 'VALVE_BATTERY_LOW', 'VALVE_GATE_STUCK', 'VALVE_MANUAL_CLOSED', 'VALVE_MANUAL_OPEN', 'VALVE_NO_ORDER', 'VALVE_BAD_SIG', 'VALVE_BAD_WINDOW', 'VALVE_EXPIRED', 'VALVE_MAX_LIMIT', 'VALVE_NOT_STARTED', 'VALVE_LINK_LOST', 'VALVE_NO_WATER_READING', 'VALVE_FULL']) {
    assert.ok(VALVE_REASON_LABEL[r]?.bn && VALVE_REASON_LABEL[r]?.en, `Missing label for ${r}`);
  }
  for (const r of ['GATE_MOVING', 'GATE_NO_LIMIT_SET', 'GATE_SWITCH_FAULT', 'GATE_THERE', 'GATE_TOO_SLOW', 'GATE_BLOCKED', 'GATE_JAMMED']) {
    assert.ok(GATE_REASON_LABEL[r]?.bn && GATE_REASON_LABEL[r]?.en, `Missing label for ${r}`);
  }
  for (const r of ['dry', 'damp', 'wet', 'hot', 'fault']) {
    assert.ok(GUARD_LIGHT_LABEL[r]?.bn && GUARD_LIGHT_LABEL[r]?.en, `Missing label for ${r}`);
  }
  assert.ok(FIELD_DEVICES.find((d) => d.id === 'grain-guard').warning?.en.includes('stand on'));
});
