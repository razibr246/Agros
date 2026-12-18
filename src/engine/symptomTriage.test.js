import test from 'node:test';
import assert from 'node:assert/strict';
import { BD_CROP_DICTIONARY, triageSymptomText } from './symptomTriage.js';

test('BD_CROP_DICTIONARY covers 28 Bangladeshi crops', () => {
  assert.equal(BD_CROP_DICTIONARY.length, 28);
});

test('triageSymptomText blocks chemical guessing on Banglish "alu patai daag"', () => {
  const res = triageSymptomText('alu patai daag');
  assert.equal(res.crop?.id, 'potato');
  assert.equal(res.part?.id, 'leaf');
  assert.equal(res.hasVisualSymptom, true);
  assert.equal(res.needsPhotoScan, true);
  assert.equal(res.allowChemicalGuess, false);
  assert.equal(res.ctaRoute, '/farmer/doctor');
  assert.ok(res.clarifyChips.length >= 3);
});

test('triageSymptomText detects Bangla rice blast text cleanly', () => {
  const res = triageSymptomText('ধানের পাতায় দাগ পড়ছে');
  assert.equal(res.crop?.id, 'rice');
  assert.equal(res.part?.id, 'leaf');
  assert.equal(res.allowChemicalGuess, false);
  assert.ok(res.advisory?.bn.includes('ক্রপ ডক্টরে'));
});

test('triageSymptomText leaves non-symptom queries open', () => {
  const res = triageSymptomText('আজকে সেচ দেওয়া লাগবে কি');
  assert.equal(res.hasVisualSymptom, false);
  assert.equal(res.needsPhotoScan, false);
  assert.equal(res.allowChemicalGuess, true);
});
