import test from 'node:test';
import assert from 'node:assert/strict';
import { checkPesticideCompliance } from './pesticideCompliance.js';

test('checkPesticideCompliance flags banned pesticides in English and Bangla', () => {
  const ddt = checkPesticideCompliance('DDT');
  assert.equal(ddt.status, 'banned');
  assert.equal(ddt.matchedKey, 'ddt');

  const mono = checkPesticideCompliance('মনোক্রোটোফস');
  assert.equal(mono.status, 'banned');
  assert.equal(mono.matchedKey, 'monocrotophos');

  const furadan = checkPesticideCompliance('Furadan');
  assert.equal(furadan.status, 'restricted');
});

test('checkPesticideCompliance recognizes low-risk IPM inputs', () => {
  const neem = checkPesticideCompliance('নিম তেল');
  assert.equal(neem.status, 'low_risk');
});

test('checkPesticideCompliance never falsely approves unknown names', () => {
  const unknown = checkPesticideCompliance('RandomBrandX');
  assert.equal(unknown.status, 'verify_label');
  assert.match(unknown.reason.en, /NOT mean it is approved/i);
});
