import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createFieldIotNode,
  ingestIotPacket,
  stepLiveTelemetry,
  deriveFieldPatchFromIot,
  summarizeAreaIot,
  iotWaterAgreement,
} from './iotFieldSync.js';

test('createFieldIotNode pins an IoT gateway to a specific farmer field with checked history', () => {
  const now = Date.now();
  const node = createFieldIotNode({
    fieldId: 'P-GOD-01',
    farmerId: 'RAHIM',
    farmerName: 'Rahim',
    upazilaId: 'godagari',
    union: 'Deopara',
    lat: 24.46,
    lon: 88.33,
    now,
  });
  assert.ok(node.deviceId.startsWith('AGR-GOD-'));
  assert.equal(node.fieldId, 'P-GOD-01');
  assert.equal(node.farmerId, 'RAHIM');
  assert.ok(node.rawHistory.length >= 10);
  assert.ok(node.snap.values.vwc.v > 0);
});

test('ingestIotPacket validates readings, updates snapshot, and flags out-of-range S1_RANGE', () => {
  const now = Date.now();
  const node = createFieldIotNode({ fieldId: 'F1', farmerId: 'F1', upazilaId: 'dacope', coastal: true, now });

  const targetVwc = Math.round((node.snap.values.vwc.v + 1.2) * 10) / 10;
  const good = ingestIotPacket({
    node,
    sourceMode: 'manual',
    now: now + 5000,
    packet: { vwcPct: targetVwc, soil_t: 27.2, air_t: 31.1, rh: 78, ec: 4.8, ph: 7.4, waterCm: 6 },
  });
  assert.equal(good.sourceMode, 'manual');
  assert.ok(Math.abs(good.snap.values.vwc.v - targetVwc) < 0.3);
  assert.equal(good.snap.values.ec.v, 4.8);
  assert.equal(good.snap.values.water_cm.v, 6);
  assert.equal(good.ph, 7.4);

  const bad = ingestIotPacket({
    node: good,
    sourceMode: 'manual',
    now: now + 10000,
    packet: { vwcPct: 33.5, ec: 99 }, // > 25 dS/m triggers S1_RANGE
  });
  assert.ok(bad.snap.problems.some((p) => p.startsWith('S1_RANGE:ec')));
});

test('stepLiveTelemetry evolves readings smoothly and deriveFieldPatchFromIot produces soil/field sync', () => {
  const now = Date.now();
  let node = createFieldIotNode({ fieldId: 'F2', farmerId: 'RAHIM', upazilaId: 'godagari', paddy: true, now });
  node = stepLiveTelemetry({ node, rainMm: 8, now: now + 5000 });
  assert.equal(node.sourceMode, 'stream');

  const patch = deriveFieldPatchFromIot({ node, todayIso: '2026-12-15' });
  assert.equal(patch.fieldPatch.iotDeviceId, node.deviceId);
  assert.ok(patch.fieldPatch.iotVwcPct > 0);
  assert.equal(patch.soilTestPatch.fromIot, true);
  assert.equal(patch.soilTestPatch.date, '2026-12-15');

  const area = summarizeAreaIot({ F2: node }, 'godagari');
  assert.equal(area.count, 1);
  assert.ok(area.meanVwcPct > 0);

  const cmp = iotWaterAgreement(node, { color: 'GREEN' });
  assert.ok(cmp && typeof cmp.agree === 'boolean');
});
