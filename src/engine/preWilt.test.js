import test from 'node:test';
import assert from 'node:assert/strict';
import {
  assessPreWilting,
  computeLeafRollingIndex,
  computeVpdKpa,
  LRI_ELEVATED_PCT,
  VPD_PREWILT_KPA,
} from './preWilt.js';

test('computeLeafRollingIndex computes exact ((lwMm - lnMm)/lwMm)*100', () => {
  const r = computeLeafRollingIndex({ lwMm: 20, lnMm: 16 });
  assert.equal(r.valid, true);
  assert.equal(r.lri, 20);
  assert.equal(r.rawLri, 20);

  const flat = computeLeafRollingIndex({ lwMm: 18, lnMm: 19 });
  assert.equal(flat.valid, true);
  assert.equal(flat.lri, 0);

  const invalid = computeLeafRollingIndex({ lwMm: 0, lnMm: 5 });
  assert.equal(invalid.valid, false);
  assert.equal(invalid.lri, null);
});

test('assessPreWilting triggers early reversible alert when LRI elevated, VPD >= 1.5 kPa, and daytime heat holds', () => {
  const res = assessPreWilting({
    lwMm: 20,
    lnMm: 16, // LRI = 20% >= 15%
    vpdKpa: 1.85,
    daytimeTempC: 33,
    isDay: true,
  });

  assert.equal(res.valid, true);
  assert.equal(res.lri, 20);
  assert.equal(res.alert, true);
  assert.equal(res.reversible, true);
  assert.equal(res.earlyReversible, true);
  assert.equal(res.severity, 'early');
  assert.deepEqual(res.gates, { lriElevated: true, vpdHigh: true, daytimeHeatCue: true });
  assert.ok(res.actions_now.length >= 2);
  assert.match(res.summary.bn, /প্রাথমিক/);
  assert.match(res.summary.en, /Early reversible pre-wilting/);
});

test('assessPreWilting suppresses alert when VPD < 1.5 kPa, at night, or when temperature is cool', () => {
  const lowVpd = assessPreWilting({ lwMm: 20, lnMm: 15, vpdKpa: 1.2, daytimeTempC: 32, isDay: true });
  assert.equal(lowVpd.lri, 25);
  assert.equal(lowVpd.gates.lriElevated, true);
  assert.equal(lowVpd.gates.vpdHigh, false);
  assert.equal(lowVpd.alert, false);

  const night = assessPreWilting({ lwMm: 20, lnMm: 15, vpdKpa: 1.9, daytimeTempC: 32, isDay: false });
  assert.equal(night.gates.daytimeHeatCue, false);
  assert.equal(night.alert, false);

  const cool = assessPreWilting({ lwMm: 20, lnMm: 15, vpdKpa: 1.6, daytimeTempC: 24, isDay: true });
  assert.equal(cool.gates.daytimeHeatCue, false);
  assert.equal(cool.alert, false);
});

test('assessPreWilting derives VPD deterministically from tempC and rhPct when vpdKpa is omitted', () => {
  const vpd = computeVpdKpa(34, 45);
  assert.ok(vpd >= VPD_PREWILT_KPA);
  const res = assessPreWilting({ lwMm: 16, lnMm: 12, tempC: 34, rhPct: 45, isDay: true });
  assert.equal(res.lri, 25);
  assert.ok(res.vpdKpa >= VPD_PREWILT_KPA);
  assert.equal(res.alert, true);
  assert.equal(res.severity, 'medium');
  assert.equal(LRI_ELEVATED_PCT, 15);
});
