import test from 'node:test';
import assert from 'node:assert/strict';
import { softmax, readOut, centreCrop, toTensor, CLASSES, CUT } from './doctorModel.js';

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
