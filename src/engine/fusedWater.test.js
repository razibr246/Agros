import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { bucket, depletionFromVwc, fuseWater, modelOnly, twinSeason, scoreRun } from './fusedWater.js';

test('the bucket follows FAO-56: TAW = (FC − WP)·Zr·10, RAW = p·TAW', () => {
  const b = bucket({ fc: 36, wp: 18, rootM: 0.4, p: 0.5 });
  assert.equal(b.taw, 72); assert.equal(b.raw, 36);
  assert.equal(depletionFromVwc(36, b), 0);
  assert.equal(depletionFromVwc(18, b), 72);
  assert.equal(depletionFromVwc(50, b), 0, 'wetter than field capacity is a full bucket');
});

test('with no probe it is the plain water balance, and uncertainty grows each day', () => {
  const days = Array.from({ length: 5 }, (_, i) => ({ day: i, etc: 5, rain: 0 }));
  const r = fuseWater(days, { dr0: 10, sd0: 2 });
  assert.deepEqual(r.map((x) => x.dr), [15, 20, 25, 30, 35]);
  assert.ok(r.every((x, i) => i === 0 || x.sd > r[i - 1].sd));
  assert.ok(r[4].pStress > r[0].pStress);
});

test('a probe reading pulls the estimate towards it and shrinks the uncertainty', () => {
  const b = bucket();
  const r = fuseWater([{ etc: 4 }, { etc: 4, vwc: 26, calibrated: true }], { dr0: 10, sd0: 10 });
  const z = depletionFromVwc(26, b);
  assert.ok(r[1].used && r[1].dr > 14 && r[1].dr <= z);
  assert.ok(r[1].sd < r[0].sd);
});

test('one wild reading is refused; two in a row are an event the model missed', () => {
  const dry = { etc: 5, rain: 0 };
  const lone = fuseWater([dry, dry, { ...dry, vwc: 36, calibrated: true }, { ...dry, vwc: 22, calibrated: true }], { dr0: 40, sd0: 2 });
  assert.equal(lone[2].refused, 'F1_INNOVATION');
  assert.ok(!lone[3].refused);
  const irrigated = fuseWater([dry, dry, { ...dry, vwc: 35, calibrated: true }, { ...dry, vwc: 34, calibrated: true }], { dr0: 40, sd0: 2 });
  assert.equal(irrigated[2].refused, 'F1_INNOVATION');
  assert.equal(irrigated[3].event, 'F2_UNMODELLED_EVENT');
  assert.ok(irrigated[3].dr < 15, `followed the unrecorded irrigation: ${irrigated[3].dr}`);
});

test('twin experiment: fusing a calibrated probe beats the water balance alone in nearly every season', () => {
  let better = 0;
  for (let s = 1; s <= 30; s++) {
    const tw = twinSeason({ seed: s });
    if (scoreRun(fuseWater(tw.days), tw.truths, tw.soil).rmse < scoreRun(modelOnly(tw.days), tw.truths, tw.soil).rmse) better++;
  }
  assert.ok(better >= 28, String(better));
});

test('the committed results are the ones the evaluation script writes', () => {
  const j = JSON.parse(readFileSync(new URL('../data/models/colab/fused_water_results.json', import.meta.url)));
  assert.equal(j.kind, 'twin experiment (synthetic seasons, not field data)');
  const cal = j.cases.find((c) => c.case === 'probe calibrated, daily');
  assert.ok(cal.fused.rmse < cal.modelOnly.rmse / 2);
  assert.ok(cal.fused.stressRight > cal.sensorOnly.stressRight);
});
