import test from 'node:test';
import assert from 'node:assert/strict';
import { photoReply } from './photoReply.js';
import { doctorAnswer } from './doctorAnswer.js';

const say = (crop, out, vote, x) => photoReply(doctorAnswer(crop, out, vote), x);
const top = { id: 'late_blight', bn: 'নাবি ধসা', en: 'Late blight', prob: 0.97 };
const phone = { top, ranked: [top], sure: true, healthy: false, gated: false };

test('a photo is answered in order: crop, problem, how sure, what to do, and no spray', () => {
  const r = say('potato', { phone, gate: null, quality: null }, null);
  assert.equal(r.card.state, 'named');
  assert.ok(r.say.bn.indexOf('আলু') < r.say.bn.indexOf('নাবি ধসা'));
  assert.match(r.say.bn, /এখন যা করবেন/);
  assert.match(r.say.bn, /কৃষি কর্মকর্তাকে দেখান/);
  assert.doesNotMatch(r.say.bn + r.say.en, /undefined|null|\d+\s*(?:g|ml|গ্রাম|মিলি)/);
});
test('a poor photo, another crop and an unsure answer never name a problem as certain', () => {
  assert.equal(say('potato', { phone: null, gate: null, quality: { verdict: 'retake', reasons: [] } }, null).card.state, 'retake');
  const other = say('potato', { phone: null, gate: { ok: false, checked: true, seen: 'tomato' }, quality: null }, null);
  assert.equal(other.card.state, 'other_crop'); assert.equal(other.card.problem, null);
  const unsure = say('potato', { phone: { ...phone, sure: false, top: { ...top, prob: 0.4 }, ranked: [{ ...top, prob: 0.4 }] }, gate: null, quality: null }, null);
  assert.equal(unsure.card.state, 'unsure'); assert.match(unsure.say.en, /could not be certain/);
});
