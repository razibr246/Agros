import test from 'node:test';
import assert from 'node:assert/strict';
import { findCrop, cropNameOf } from './cropFinder.js';

const phone = (id, prob, sure = prob >= 0.85) => ({ sure, ranked: [{ id, prob }, { id: 'potato', prob: 0.12 }] });
const online = (crops, sure = true) => ({ crops, sure });

test('a crop is named when both see it, or one is sure and the other says nothing else', () => {
  assert.deepEqual([findCrop(phone('tomato', 0.4), online(['tomato'], false))].map((x) => [x.state, x.crop, x.how]), [['found', 'tomato', 'both']]);
  assert.equal(findCrop(phone('tomato', 0.3), online(['eggplant'])).how, 'online');
  assert.equal(findCrop(phone('tomato', 0.95), null).how, 'phone');
  assert.equal(findCrop(null, online(['jute'])).crop, 'jute');
});

test('two different sure answers, or an unsure one, are a guess with the others beside it', () => {
  const x = findCrop(phone('tomato', 0.95), online(['eggplant', 'chili']));
  assert.deepEqual([x.state, x.crop, x.how], ['found', 'eggplant', 'guess']); assert.deepEqual(x.choices, ['eggplant', 'chili', 'tomato', 'potato']);
  assert.equal(findCrop(null, online(['bean', 'soybean'], false)).how, 'guess');
  assert.equal(findCrop(phone('tomato', 0.5), null).how, 'guess');
});

test('no plant, an insect and no answer never become a crop', () => {
  assert.equal(findCrop(phone('not_plant', 0.99), online(['not_plant'])).state, 'no_plant');
  assert.equal(findCrop(phone('not_plant', 0.99), null).state, 'no_plant');
  assert.deepEqual(findCrop({ sure: true, ranked: [{ id: 'insect', prob: 0.99 }] }, online(['other_plant'])), { state: 'choose', choices: [] });
  assert.equal(findCrop(null, null).state, 'nobody');
  assert.ok(cropNameOf('jute').bn);
});
