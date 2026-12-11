import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { softmax, readOut, centreCrop, toTensor, fieldRecord, CLASSES, CUT } from './doctorModel.js';

const classes = Object.keys(CLASSES);

test('softmax sums to one and keeps order', () => {
  const p = softmax([1, 2, 3]);
  assert.ok(Math.abs(p.reduce((a, x) => a + x, 0) - 1) < 1e-12);
  assert.ok(p[2] > p[1] && p[1] > p[0]);
  assert.ok(softmax([1000, 0]).every(Number.isFinite)); // no overflow
});

test('a confident output is an answer with the app key; a flat one is "not sure"', () => {
  const l = classes.map((c) => (c === 'Tomato___Late_blight' ? 8 : 0));
  const r = readOut(l, classes);
  assert.equal(r.sure, true);
  assert.equal(r.top.key, 'late_blight');
  assert.equal(r.ranked.length, 3);
  const flat = readOut(classes.map(() => 0), classes);
  assert.equal(flat.sure, false);
  assert.equal(flat.top, null);
  assert.ok(flat.ranked[0].prob < CUT);
});

test('wrong-length output is refused, healthy is flagged', () => {
  assert.equal(readOut([1, 2], classes), null);
  const h = readOut(classes.map((c) => (c === 'Tomato___healthy' ? 9 : 0)), classes);
  assert.equal(h.healthy, true);
});

test('centre crop and tensor layout', () => {
  assert.deepEqual(centreCrop(400, 300), { sx: 50, sy: 0, sw: 300, sh: 300 });
  const t = toTensor(new Uint8ClampedArray([255, 0, 0, 255]), 1, [0, 0, 0], [1, 1, 1]);
  assert.deepEqual(Array.from(t), [1, 0, 0]);
});

test('fieldRecord: the shipped run field numbers at the cut, as measured', () => {
  const results = JSON.parse(readFileSync(new URL('../data/models/colab/doctor_colab_results.json', import.meta.url)));
  const labels = JSON.parse(readFileSync(new URL('../../public/models/doctor/labels.json', import.meta.url)));
  assert.equal(results.best, labels.model, 'the page reads `best`, which must be the run the app ships');
  const f = fieldRecord(results, labels.model);
  // run B on PlantDoc's 69 field photos: answers 25 at 0.7 and gets 21 of them right; 58% right over all 69
  assert.deepEqual([f.n, f.answered, f.right, f.cut], [69, 25, 21, 0.7]);
  assert.ok(Math.abs(f.accuracy - labels.field_accuracy) < 1e-9, 'same field accuracy as labels.json');
  assert.equal(fieldRecord(results, 'no such run'), null);
  assert.equal(fieldRecord(results, labels.model, 0.65), null, 'a cut that was not measured gives nothing');
});
