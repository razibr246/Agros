import test from 'node:test';
import assert from 'node:assert/strict';
import { classifySeverity, buildAgronomicReasoning } from './agronomicReasoning.js';

test('classifySeverity maps lesion percentages accurately', () => {
  assert.equal(classifySeverity(0).id, 'healthy');
  assert.equal(classifySeverity(8).id, 'mild');
  assert.equal(classifySeverity(22).id, 'moderate');
  assert.equal(classifySeverity(40).id, 'severe');
  assert.equal(classifySeverity(65).id, 'critical');
});

test('buildAgronomicReasoning aborts spray on rain <= 6h or wind > 15 km/h', () => {
  const rainRes = buildAgronomicReasoning({
    cropName: { bn: 'আলু', en: 'Potato' },
    pathogenName: { bn: 'নাবি ধসা', en: 'Late Blight' },
    damagePct: 35,
    weather: { temperature: 16, humidity: 90, rainInHours: 3, windKmh: 8 },
  });
  assert.equal(rainRes.sprayStatus, 'abort');
  assert.equal(rainRes.needsOfficer, true);
  assert.equal(rainRes.severity.id, 'severe');
  assert.match(rainRes.rootCause.en, /90%/);

  const windRes = buildAgronomicReasoning({
    damagePct: 10,
    weather: { temperature: 22, humidity: 65, rainInHours: 24, windKmh: 20 },
  });
  assert.equal(windRes.sprayStatus, 'abort');
  assert.equal(windRes.needsOfficer, false);
});

test('buildAgronomicReasoning never embeds chemical g/L or ml/L doses', () => {
  const res = buildAgronomicReasoning({
    cropName: 'Potato',
    pathogenName: 'Late Blight',
    damagePct: 20,
    weather: { temperature: 18, humidity: 70, rainInHours: 18, windKmh: 7 },
  });
  assert.equal(res.sprayStatus, 'safe');
  const joined = [res.rootCause.en, res.spraySafety.en, res.chemicalPolicy.en, ...res.culturalControl.map((c) => c.en)].join(' ');
  assert.doesNotMatch(joined, /\b\d+\s*(g|ml)\s*(per|\/)\s*(l|litre|liter)/i);
});
