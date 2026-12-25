import test from 'node:test';
import assert from 'node:assert/strict';
import { firstUseful, earlyVote, cropGuessed } from './firstUseful.js';

const in_ = (ms, v) => new Promise((r) => { setTimeout(r, ms, v); });
const W = { waitA: 30, waitB: 30 };
test('both when they come together', async () => {
  assert.deepEqual(await firstUseful(in_(5, 'phone'), in_(10, 'online'), W), { a: 'phone', b: 'online', late: null });
});
test('the first useful one after the wait, and both later', async () => {
  const t0 = Date.now(), r = await firstUseful(in_(250, 'phone'), in_(5, 'online'), W);
  assert.ok(Date.now() - t0 < 200);
  assert.deepEqual([r.a, r.b], [null, 'online']);
  assert.deepEqual(await r.late, { a: 'phone', b: 'online' });
});
test('the wait can depend on the answer in hand', async () => {
  const t0 = Date.now(), r = await firstUseful(in_(400, 'phone'), in_(5, { crop_ok: false }), { waitA: (v) => (v.crop_ok === false ? 0 : 300), waitB: 30 });
  assert.ok(Date.now() - t0 < 200);
  assert.equal(r.a, null);
});
test('one that failed is not an answer: the other is waited for; and a late nothing changes nothing', async () => {
  assert.deepEqual(await firstUseful(in_(120, 'phone'), in_(5, null), W), { a: 'phone', b: null, late: null });
  assert.equal(await (await firstUseful(in_(120, null), in_(5, 'online'), W)).late, null);
});
test('an online look on an unconfirmed crop hints, it never names; a crop it refuses stays refused', async () => {
  const { doctorAnswer } = await import('./doctorAnswer.js');
  const vote = { crop_seen: 'rice', crop_ok: true, pick: 'blast', clear: true };
  assert.equal(doctorAnswer('boro', null, vote).state, 'named');
  const a = doctorAnswer('boro', null, earlyVote(vote));
  assert.deepEqual([a.state, a.problem, a.crop.how], ['unsure', null, 'chosen']);
  assert.equal(earlyVote({ ...vote, crop_ok: false }).crop_ok, false);
  assert.equal(earlyVote(null), null);
  assert.equal(cropGuessed(true, 'boro', null), true);
  assert.equal(cropGuessed(true, 'boro', { gate: { checked: true, ok: true, unsure: true } }), true);
  assert.equal(cropGuessed(true, 'boro', { gate: { checked: true, ok: true } }), false);
  assert.equal(cropGuessed(true, 'potato', null, 'potato'), false);
  assert.equal(cropGuessed(false, 'boro', null), false);
});
