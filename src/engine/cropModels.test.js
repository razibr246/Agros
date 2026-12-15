import test from 'node:test';
import assert from 'node:assert/strict';
import { readOut } from './doctorModel.js';
import { gateVerdict, treatmentFor, namesFor, prettyClass, heldOutRecord, phoneModels, CROP_MODEL_LIMITS, MODEL_FOR } from './cropModels.js';

const results = (over = {}) => ({
  crop: 'wheat', best: 'MobileNetV3-Large', target: 0.95, cut_from_validation: 0.8, classes: ['blast', 'healthy', 'odd_thing'],
  data: { sources: [{ source: 'https://www.kaggle.com/datasets/x/y', licence: 'CC0-1.0' }] },
  results: { 'MobileNetV3-Large': { test: { n: 200, accuracy: 0.9, ci95: [0.85, 0.94], at_cut: { cut: 0.8, answered: 150, right: 144, coverage: 0.75 } } } },
  ...over,
});

test('class names: known ones carry the app key, unknown ones fall back to the folder name', () => {
  const n = namesFor('wheat', ['blast', 'odd_thing']);
  assert.equal(n.blast.key, 'wheat_blast');
  assert.equal(n.odd_thing.en, 'Odd thing');
  assert.equal(prettyClass('brown_rust'), 'Brown rust');
});

test('readOut names a wheat class with its key, and flags healthy for any crop', () => {
  const classes = ['blast', 'healthy'];
  const r = readOut([6, 0], classes, { cut: 0.8, names: namesFor('wheat', classes) });
  assert.equal(r.sure, true);
  assert.equal(r.top.key, 'wheat_blast');
  assert.equal(readOut([0, 6], classes, { cut: 0.8, names: namesFor('wheat', classes) }).healthy, true);
});

test('held-out record reads the test at the validation cut-off, and none when no cut-off was found', () => {
  const r = heldOutRecord(results());
  assert.deepEqual([r.n, r.cut, r.answered, r.right], [200, 0.8, 150, 144]);
  const none = heldOutRecord(results({ cut_from_validation: null }));
  assert.equal(none.cut, null);
  assert.equal(none.answered, 0);
  assert.equal(heldOutRecord({}), null);
});

test('phoneModels keys records by crop and skips malformed files', () => {
  const m = phoneModels({ '../x/doctor_wheat_results.json': { default: results() }, '../x/doctor_bad_results.json': { default: {} } });
  assert.deepEqual(Object.keys(m), ['wheat']);
});

test('the mustard model says its aphid photos are not from mustard', () => {
  assert.match(CROP_MODEL_LIMITS.mustard.en, /other host plants/i);
});

test('every rice season uses the rice model, and pest names carry app keys', () => {
  assert.equal(MODEL_FOR.boro, 'rice'); assert.equal(MODEL_FOR.aman, 'rice');
  assert.equal(namesFor('pest', ['brown_planthopper']).brown_planthopper.key, 'bph');
});

test('a dataset split folder takes its base class name', () => {
  const n = namesFor('wheat', ['blast_test', 'aphid_train1']);
  assert.equal(n.blast_test.en, 'Wheat blast');
  assert.equal(n.blast_test.key, 'wheat_blast');
});

test('a named problem gets DAE treatment text quoted with its page, or null', () => {
  const rust = treatmentFor('wheat', { id: 'brown_rust', key: 'leaf_rust' });
  assert.equal(rust.source, 'DAE BAMIS');
  assert.ok(rust.control.length > 0 && /^https?:/.test(rust.url));
  assert.equal(treatmentFor('wheat', { id: 'mildew' }).name, 'পাউডারী মিলডিউ');
  assert.ok(treatmentFor('boro', { id: 'blast' }));                      // rice season page
  assert.equal(treatmentFor('mustard', { id: 'aphid' }).name, 'জাব পোকা'); // insect model, looked up on the farmer's crop
  assert.equal(treatmentFor('wheat', { id: 'aphid' }).name, 'এফিড বা জাব পোকা');
  assert.equal(treatmentFor('wheat', { id: 'healthy' }), null);
  assert.equal(treatmentFor('wheat', { id: 'yellow_rust' }), null);       // DAE's rust entry is leaf rust, not stripe rust
  assert.equal(treatmentFor('lentil', { id: 'ascochyta_blight' }), null);
});

test('the crop check stops a crop model on a photo of something else, never when it is unsure', () => {
  const r = (id, sure = true) => ({ sure, ranked: [{ id, prob: 0.9 }] });
  assert.equal(gateVerdict('wheat', r('wheat')).ok, true);
  assert.equal(gateVerdict('wheat', r('rice')).ok, false);
  assert.equal(gateVerdict('wheat', r('not_plant')).ok, false);
  assert.equal(gateVerdict('wheat', r('insect')).insect, true);
  assert.deepEqual(gateVerdict('wheat', r('rice', false)), { ok: true, checked: true, unsure: true, seen: 'rice' });
  assert.equal(gateVerdict('pest', r('wheat')).ok, true);       // insects sit on every crop
  assert.equal(gateVerdict('pest', r('not_plant')).ok, false);
  assert.equal(gateVerdict('rice', null).checked, false);       // no crop check installed: nothing stopped
  const weak = { sure: true, ranked: [{ id: 'rice', prob: 0.6 }] };
  assert.deepEqual(gateVerdict('wheat', weak), { ok: true, checked: true, unsure: true, seen: 'rice' });   // below GATE_STOP: warn, don't stop
});

test('the record carries the field check, photos from another source only', () => {
  const r = heldOutRecord({ crop: 'rice', best: 'M', cut_from_validation: 0.5, results: { M: { test: { n: 10, accuracy: 0.9, at_cut: { answered: 9, right: 9 } } } },
    field_check: [{ source: 'BD 2023', own_classes: 257, accuracy: 0.825, sure: 231, sure_right: 201 }, { source: 'x', error: 'not found' }] });
  assert.deepEqual(r.field, [{ source: 'BD 2023', n: 257, accuracy: 0.825, sure: 231, sureRight: 201, unknown: 0, falseAlarms: 0 }]);
});
