import test from 'node:test';
import assert from 'node:assert/strict';
import { combine, optionsWith, asCloud, cropSeen, problemsFor, RECORD, shownRecord } from './secondLook.js';
import { MODEL_FOR } from './cropModels.js';
import { visualEvidence } from './visualEvidence.js';
import { officerRoute, officerRequest } from './doctorRouting.js';
import { diseaseCard } from './diseaseCard.js';
import { CROPS } from '../../api/_secondlook.js';

const phone = (...ids) => ({ sure: false, gated: true, top: { id: ids[0], bn: ids[0], en: ids[0], prob: 0.5 }, ranked: ids.map((id, i) => ({ id, bn: id, en: id, prob: 0.5 / (i + 1) })) });
const vote = (pick, more = {}) => ({ crop_seen: 'wheat', crop_ok: true, pick, clear: true, ...more });

test('another crop in the photo: no disease is named, whatever was picked', () => {
  const r = combine('wheat', phone('brown_rust'), vote('brown_rust', { crop_ok: false, crop_seen: 'rice' }));
  assert.deepEqual([r.level, r.named, r.seen], ['wrong_crop', null, 'rice']);
  assert.equal(asCloud(r), null);
});

test('two votes for one problem, one clear vote, and an unclear one carry their own measured record', () => {
  assert.deepEqual(combine('wheat', phone('brown_rust'), vote('brown_rust')).record, RECORD.agree);
  const second = combine('wheat', phone('brown_rust'), vote('yellow_rust'));
  assert.deepEqual([second.level, second.named.id, second.record], ['second', 'yellow_rust', RECORD.second]);
  const unsure = combine('wheat', phone('brown_rust'), vote('yellow_rust', { clear: false }));
  assert.deepEqual([unsure.level, unsure.named], ['unsure', null]);
});

test('a phone model that is sure of something else leaves no name; a withheld one has no vote', () => {
  const sure = { ...phone('brown_rust'), sure: true };
  assert.deepEqual([combine('wheat', sure, vote('yellow_rust')).level, combine('wheat', sure, vote('yellow_rust')).conflict], ['unsure', true]);
  assert.equal(combine('wheat', { ...phone('brown_rust'), withheld: true }, vote('brown_rust')).level, 'second');
});

test('a pick that is not a problem of this crop names nothing', () => {
  for (const pick of ['other', null, 'late_blight_of_moon']) assert.equal(combine('wheat', phone('brown_rust'), vote(pick)).named, null);
  assert.equal(combine('wheat', phone('brown_rust'), null), null);
});

test('no record is claimed to reach 95% for naming a disease, and an unmeasured crop says so', () => {
  assert.ok(RECORD.agree.right / RECORD.agree.n < 0.95 && RECORD.second.right / RECORD.second.n < 0.95);
  assert.equal(combine('jute', null, vote(problemsFor('jute')[0].key, { crop_seen: 'jute' })).measured, false);
});

test('the second look never confirms: the case is at most "likely", goes to the officer, and allows no control advice', () => {
  const r = combine('wheat', phone('brown_rust'), vote('brown_rust'));
  const visual = visualEvidence({ crop: 'wheat', phone: phone('brown_rust'), cloud: asCloud(r) });
  assert.deepEqual([visual.level, visual.mayAdviseControl], ['likely', false]);
  const route = officerRoute(visual, diseaseCard('wheat', 'brown_rust'));
  assert.equal(route.send, true);
  const req = officerRequest({ farmer: { id: 'f' }, crop: 'wheat', visual, card: null, route, id: 'x', today: 0, second: r });
  assert.match(req.text.en, /Second look \(cloud AI\)/);
  assert.deepEqual(req.second, { level: 'agree', id: 'brown_rust' });
});

test('the options start with the second look, without repeats, also for a crop with no example photos', () => {
  const o = optionsWith('wheat', phone('brown_rust', 'yellow_rust'), vote('yellow_rust'));
  assert.equal(o[0].id, 'yellow_rust');
  assert.equal(new Set(o.map((x) => x.id)).size, o.length);
  assert.deepEqual(optionsWith('tomato', phone('early_blight', 'late_blight'), vote('leaf_mold')).map((x) => x.id).slice(0, 2), ['leaf_mold', 'early_blight']);
});

test('every crop of the doctor can be asked about, has a name and has problems to choose from', () => {
  for (const c of Object.values(MODEL_FOR)) { assert.ok(CROPS.includes(c), c); assert.ok(cropSeen(c)?.bn, c); assert.ok(problemsFor(c).length, c); }
  assert.equal(CROPS.length, 37);
  assert.deepEqual([cropSeen('other_plant').known, cropSeen('cannot_tell')], [false, null]);
});

test('a wider crop shows its own record, and agreement there has no number because it was not measured', () => {
  const p = (id) => ({ ranked: [{ id, prob: 0.5 }], probs: { [id]: 0.5 } }), clear = { crop_ok: true, crop_seen: 'okra', pick: 'aphid', clear: true, others: [] };
  const second = combine('okra', null, clear);
  assert.deepEqual([second.level, second.record], ['second', RECORD.guide]);
  assert.equal(combine('okra', p('aphid'), clear).record, null);
  assert.equal(shownRecord('okra').guide, true); assert.equal(shownRecord('wheat').guide, false);
  assert.ok(RECORD.guide.right / RECORD.guide.n < 0.95);
});
