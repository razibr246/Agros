import test from 'node:test';
import assert from 'node:assert/strict';
import { toAsciiDigits, parseSoilCardOcrText } from './soilCardOcr.js';

test('parseSoilCardOcrText extracts bilingual Bangla & English SRDI soil card values', () => {
  assert.equal(toAsciiDigits('৫.৮'), '5.8');
  const parsed = parseSoilCardOcrText('মৃত্তিকা স্বাস্থ্য কার্ড: পিএইচ: ৫.৮, জৈব পদার্থ: ১.৯%, N: 0.12, P: 14.5, K: 0.22');
  assert.equal(parsed.tested, true);
  assert.equal(parsed.ph, 5.8);
  assert.equal(parsed.omPct, 1.9);
  assert.equal(parsed.nPct, 0.12);
  assert.equal(parsed.pPpm, 14.5);
  assert.equal(parsed.kMeq, 0.22);
});
