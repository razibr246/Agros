import { readFileSync } from 'node:fs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readOut, isHealthyClass } from './doctorModel.js';
import { NEW_CROP_LIST, NEW_CROP_CLASS_NAMES } from './newCropNames.js';
import { GATE_NAMES, gateVerdict, treatmentFor, namesFor, prettyClass, heldOutRecord, phoneModels, CROP_MODEL_LIMITS, MODEL_FOR, HARVEST, baseCrop, isHarvest, harvestAnswer, CROP_CLASS_NAMES } from './cropModels.js';
import { problemsFor } from './secondLook.js';
import { solutionFor } from './cropSolution.js';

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
  assert.deepEqual(gateVerdict('mustard', r('insect')), { ok: true, checked: true, unsure: true, seen: 'insect' }); // its model names aphids
  assert.equal(gateVerdict('mustard', r('rice')).ok, false);
  assert.deepEqual(gateVerdict('wheat', r('rice', false)), { ok: true, checked: true, unsure: true, seen: 'rice' });
  assert.equal(gateVerdict('pest', r('wheat')).ok, true);       // insects sit on every crop
  assert.equal(gateVerdict('pest', r('not_plant')).ok, false);
  assert.equal(gateVerdict('rice', null).checked, false);       // no crop check installed: nothing stopped
  const weak = { sure: true, ranked: [{ id: 'rice', prob: 0.6 }] };
  assert.deepEqual(gateVerdict('wheat', weak), { ok: true, checked: true, unsure: true, seen: 'rice' });   // below GATE_STOP: warn, don't stop
  // a newer crop: recognised when seen, never turned away; every class of the shipped check has a name in both languages
  assert.deepEqual(gateVerdict('jute', r('jute')), { ok: true, checked: true, seen: 'jute', insect: false });
  assert.deepEqual(gateVerdict('jute', r('tea')), { ok: true, checked: true, unsure: true, seen: 'tea' });
  assert.equal(gateVerdict('wheat', r('jute')).ok, false);
  const shipped = JSON.parse(readFileSync(new URL('../../public/models/doctor/gate_labels.json', import.meta.url), 'utf8')).classes;
  for (const c of shipped) assert.ok(GATE_NAMES[c]?.bn && GATE_NAMES[c]?.en, c);
});

test('the record carries the field check, photos from another source only', () => {
  const r = heldOutRecord({ crop: 'rice', best: 'M', cut_from_validation: 0.5, results: { M: { test: { n: 10, accuracy: 0.9, at_cut: { answered: 9, right: 9 } } } },
    field_check: [{ source: 'BD 2023', own_classes: 257, accuracy: 0.825, sure: 231, sure_right: 201 }, { source: 'x', error: 'not found' }] });
  assert.deepEqual(r.field, [{ source: 'BD 2023', n: 257, accuracy: 0.825, sure: 231, sureRight: 201, unknown: 0, falseAlarms: 0 }]);
});

import { classGate, gatedAnswer, wilson, fieldRecord } from './cropModels.js';

// a field set from other farms whose sure answers passed (97 of 100)
const FIELD_OK = [{ source: 'other farms', own_classes: 140, accuracy: 0.8, sure: 100, sure_right: 97 }];

const perClass = (over = {}) => results({
  classes: ['blast', 'healthy', 'rare'],
  results: { 'MobileNetV3-Large': { test: { n: 200, accuracy: 0.9, at_cut: { cut: 0.8, answered: 150, right: 144, coverage: 0.75 },
    at_cut_per_class: { blast: { named: 80, right: 78, n: 90 }, healthy: { named: 60, right: 55, n: 70 }, rare: { named: 10, right: 10, n: 40 } } } } },
  ...over,
});

test('classGate: a class is named on its own only at 95%+ on enough sure answers', () => {
  const g = classGate(perClass({ field_check: FIELD_OK }));
  assert.equal(g.perClass, true);
  assert.deepEqual(g.auto, ['blast']);                      // 78/80 = 97.5%
  assert.equal(g.classes.healthy.status, 'possible');       // 55/60 = 91.7%
  assert.equal(g.classes.rare.status, 'possible');          // 10/10 but only 10 sure answers
  assert.ok(g.classes.blast.ci95[0] > 0.9 && g.classes.blast.ci95[1] <= 1);
});

test('classGate: no cut-off means nothing is named; old files fall back to the overall score and say so', () => {
  assert.deepEqual(classGate(perClass({ cut_from_validation: null })).auto, []);
  const old = classGate(results({ field_check: FIELD_OK }));  // 144/150 = 96%, no per-class record
  assert.equal(old.perClass, false);
  assert.deepEqual(old.auto, ['blast', 'healthy', 'odd_thing']);
  assert.equal(classGate({}), null);
});

test('classGate: a held-back pass is not enough; field photos from other farms must agree', () => {
  // no field set run: nothing named on its own, and the reason says why
  const none = classGate(perClass());
  assert.deepEqual(none.auto, []);
  assert.deepEqual(none.heldOutPass, ['blast']);
  assert.equal(none.classes.blast.reason, 'no-field-check');
  // mango, Dec 2026: 100% held back, 785 of 1,784 sure field answers right
  const mango = classGate(perClass({ field_check: [{ source: 'mango test folder', own_classes: 2051, accuracy: 0.41, sure: 1784, sure_right: 785 }] }));
  assert.deepEqual(mango.auto, []);
  assert.equal(mango.classes.blast.reason, 'field-unfit');            // 44%: more often wrong than right
  // chili, round 2: 283 of 384 sure field answers right (73.7%): shown, but only as possible
  const chili = classGate(perClass({ field_check: [{ source: 'Ponorogo', own_classes: 394, accuracy: 0.73, sure: 384, sure_right: 283 }] }));
  assert.deepEqual([chili.auto, chili.field.unfit, chili.classes.blast.reason], [[], false, 'field-below-target']);
  // a field set with too few sure answers to judge neither passes nor fails the model
  assert.equal(fieldRecord({ field_check: [{ source: 's', sure: 5, sure_right: 1 }] }).reason, 'no-field-check');
  assert.equal(fieldRecord({ field_check: [...FIELD_OK, { source: 's', sure: 5, sure_right: 1 }] }).ok, true);
});

test('gatedAnswer turns a sure answer on an unvalidated class into a possibility', () => {
  const g = classGate(perClass({ field_check: FIELD_OK }));
  const sure = (id) => ({ sure: true, top: { id } });
  assert.equal(gatedAnswer(sure('blast'), g).sure, true);
  const h = gatedAnswer(sure('healthy'), g);
  assert.equal(h.sure, false);
  assert.equal(h.gated, true);
  assert.equal(h.gateReason, 'class-not-validated');
  assert.equal(gatedAnswer(sure('blast'), classGate(perClass())).gateReason, 'no-field-check');
  assert.deepEqual(gatedAnswer({ sure: false, top: { id: 'x' } }, g), { sure: false, top: { id: 'x' } });
});

test('wilson interval matches the training script (k=95, n=100)', () => {
  const [lo, hi] = wilson(95, 100);
  assert.ok(Math.abs(lo - 0.8882) < 0.001 && Math.abs(hi - 0.9785) < 0.001);
  assert.deepEqual(wilson(0, 0), [null, null]);
});

test('a model more often wrong than right on field photos shows no guesses at all', () => {
  // maize, Dec 2026: 97% held back, 13 of 1,984 sure answers right on healthy field maize from India
  const g = classGate(perClass({ field_check: [{ source: 'India field maize', own_classes: 1990, accuracy: 0.007, sure: 1984, sure_right: 13 }] }));
  assert.equal(g.field.unfit, true);
  assert.equal(g.classes.blast.reason, 'field-unfit');
  const out = gatedAnswer({ sure: true, top: { id: 'blast', prob: 0.9 }, ranked: [{ id: 'blast', prob: 0.9 }] }, g);
  assert.deepEqual([out.withheld, out.sure, out.top, out.ranked], [true, false, null, []]);
  assert.deepEqual(out.fieldMiss, { source: 'India field maize', right: 13, sure: 1984 });
  // an unsure answer is withheld too: its closest guesses would mislead just the same
  assert.equal(gatedAnswer({ sure: false, top: { id: 'blast' }, ranked: [{ id: 'blast' }] }, g).withheld, true);
  // half right is not "unfit" (mango 44% would be; 50% is the line)
  assert.equal(fieldRecord({ field_check: [{ source: 's', sure: 100, sure_right: 50 }] }).unfit, false);
  // pooled: rice's 7 of 52 (India) and 201 of 231 (Bangladesh) make 208 of 283, below target but not unfit
  const rice = fieldRecord({ field_check: [{ source: 'UCI', sure: 52, sure_right: 7 }, { source: 'BD', sure: 231, sure_right: 201 }] });
  assert.deepEqual([rice.unfit, rice.reason, rice.pooled.right, rice.pooled.sure], [false, 'field-below-target', 208, 283]);
});

test('new crops: every class of a trained set has a name in both languages, and "not healthy" is never read as healthy', () => {
  for (const { id } of NEW_CROP_LIST) {
    const names = NEW_CROP_CLASS_NAMES[id];
    assert.ok(names && MODEL_FOR[id] === id && CROP_MODEL_LIMITS[id], id);
    for (const [k, n] of Object.entries(names)) assert.ok(/[\u0980-\u09ff]/.test(n.bn) && n.en, `${id}:${k}`);
    assert.ok(Object.keys(names).some(isHealthyClass), `${id}: no healthy class`);
  }
  for (const k of ['healthy', 'healthy_leaves', 'rhizome_healthy_root']) assert.equal(isHealthyClass(k), true, k);
  for (const k of ['not_healthy', 'unhealthy_fruits', 'rust', undefined]) assert.equal(isHealthyClass(k), false, String(k));
  const hog = readOut([0, 5], ['healthy', 'not_healthy'], { cut: 0.5, names: namesFor('hogplum', ['healthy', 'not_healthy']) });
  assert.deepEqual([hog.sure, hog.healthy, hog.top.id], [true, false, 'not_healthy']);
});

test('new crops: the crop check never learned them, so it does not turn their photos away', () => {
  assert.deepEqual(gateVerdict('lemon', { sure: true, ranked: [{ id: 'mango', prob: 0.99 }] }), { ok: true, checked: true, unsure: true, seen: 'mango' });
  assert.equal(gateVerdict('wheat', { sure: true, ranked: [{ id: 'mango', prob: 0.99 }] }).ok, false);
  // chili: the check calls real field chili "mango", so it may not turn a chili photo away
  assert.deepEqual(gateVerdict('chili', { sure: true, ranked: [{ id: 'mango', prob: 0.99 }] }), { ok: true, checked: true, unsure: true, seen: 'mango' });
  assert.equal(gateVerdict('chili', { sure: true, ranked: [{ id: 'chili', prob: 0.99 }] }).unsure, undefined);
});

test('a model shared by many crops is read at this crop\'s own places only', () => {
  const r = perClass({ shared: { file: 'many', at: [4, 5, 6] } });
  r.shared.at = r.classes.map((_, i) => i + 4);
  assert.deepEqual(heldOutRecord(r).shared, { file: 'many', at: r.shared.at });
  assert.equal(heldOutRecord({ ...r, shared: { file: 'many', at: [1] } }).shared, null); // a list that does not fit the classes
  assert.equal(heldOutRecord({ ...r, shared: { ...r.shared, file: '../../x' } }).shared, null); // only a known name becomes a path
});

test('a model file has one version for its address, shared by every crop on it, and a new run changes it', async () => {
  const { fileVersion } = await import('./cropModels.js');
  const m = { wheat: { version: '2026-12-23T10:08:10Z' }, tea: { version: '2026-12-23T06:58:31Z', shared: { file: 'many' } }, jute: { version: '2026-12-23T06:58:31Z', shared: { file: 'many' } } };
  assert.equal(fileVersion(m, 'wheat'), '20261223T100810Z');
  assert.equal(fileVersion(m, 'many'), '20261223T065831Z');
  assert.equal(fileVersion(m, 'nothing'), '');
});

test('a fruit or tuber has classes of its own, belongs to its crop, and a photo of something else gets no name', () => {
  for (const [crop, h] of Object.entries(HARVEST)) {
    assert.equal(baseCrop(h.model), crop);
    assert.ok(isHarvest(h.model) && !isHarvest(crop) && CROP_MODEL_LIMITS[h.model]);
    assert.ok(problemsFor(h.model).length && !problemsFor(h.model).some((p) => ['healthy', 'other'].includes(p.key)));
  }
  assert.equal(baseCrop('rice'), 'rice');
  const classes = ['catface', 'healthy', 'other'], read = (x) => readOut(x, classes, { cut: 0.5, names: namesFor('tomatofruit', classes) });
  assert.deepEqual(harvestAnswer(read([0, 0, 6])), { notThis: true, res: null });
  const { notThis, res } = harvestAnswer(read([6, 0, 1]));
  assert.ok(!notThis && res.top.id === 'catface' && !res.ranked.some((r) => r.id === 'other') && !('other' in res.probs));
  assert.equal(harvestAnswer(null).res, null);
  assert.ok(Object.keys(CROP_CLASS_NAMES.tomatofruit).includes('blossom_end_rot') && solutionFor('tomatofruit', 'blossom_end_rot').now.length);
  assert.ok(solutionFor('potatotuber', 'dry_rot').now.length);
});
