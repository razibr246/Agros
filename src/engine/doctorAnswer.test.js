import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { doctorAnswer, stepsFor, ALWAYS } from './doctorAnswer.js';
import { TNAU_STEPS } from '../data/knowledge/tnau_steps.js';
import { CROP_CLASS_NAMES } from './cropModels.js';

const r = (crop, id, prob) => ({ id, prob, ...CROP_CLASS_NAMES[crop][id] });
const phone = (crop, list, more = {}) => ({ ranked: list.map(([id, p]) => r(crop, id, p)), top: r(crop, ...list[0]), probs: Object.fromEntries(list), sure: false, gated: false, healthy: false, ...more });
const seen = { ok: true, checked: true, seen: 'maize' };

test('one answer: crop, problem, cause and steps, from the phone alone', () => {
  const a = doctorAnswer('maize', { phone: phone('maize', [['common_rust', 0.97], ['maize_streak_virus', 0.02]], { gated: true }), gate: seen });
  assert.equal(a.state, 'named'); assert.equal(a.problem.id, 'common_rust'); assert.equal(a.sure, 'possible'); assert.equal(a.by, 'phone');
  assert.equal(a.crop.how, 'seen'); assert.equal(a.crop.name.en, 'maize');
  assert.ok(a.steps.now.length > 0 && a.steps.now.every((x) => x.bn && x.en), 'a rust in maize has a step to take now');
  assert.equal(a.card.kind, 'fungus');
});

test('the online look joins the same answer: agreement, a different name, another crop, nothing', () => {
  const out = { phone: phone('maize', [['common_rust', 0.6], ['gray_leaf_spot', 0.3]], { gated: true }), gate: { ok: true, checked: true, unsure: true, seen: 'maize' } };
  const yes = doctorAnswer('maize', out, { pick: 'common_rust', clear: true, crop_ok: true, crop_seen: 'maize' });
  assert.equal(yes.sure, 'both'); assert.equal(yes.by, 'both'); assert.ok(yes.record.n > 0); assert.equal(yes.crop.how, 'seen');
  const other = doctorAnswer('maize', out, { pick: 'gray_leaf_spot', clear: true, crop_ok: true, crop_seen: 'maize' });
  assert.equal(other.problem.id, 'gray_leaf_spot'); assert.equal(other.sure, 'possible'); assert.equal(other.note.maybe.id, 'common_rust', 'the phone’s different name is said');
  const crop = doctorAnswer('maize', out, { pick: 'common_rust', clear: true, crop_ok: false, crop_seen: 'rice' });
  assert.equal(crop.state, 'other_crop'); assert.equal(crop.problem, null); assert.equal(crop.crop.switchTo, 'rice');
  const none = doctorAnswer('maize', { phone: phone('maize', [['common_rust', 0.4], ['gray_leaf_spot', 0.35]]), gate: seen }, { pick: 'none', clear: false, crop_ok: true, crop_seen: 'maize' });
  assert.equal(none.state, 'unsure'); assert.equal(none.problem, null);
});

test('a refused, blurred or healthy photo names no disease', () => {
  assert.equal(doctorAnswer('maize', { phone: null, gate: { ok: false, checked: true, seen: 'tomato' } }).state, 'other_crop');
  assert.equal(doctorAnswer('maize', { quality: { verdict: 'retake', reasons: [] } }).state, 'retake');
  const well = doctorAnswer('maize', { phone: phone('maize', [[Object.keys(CROP_CLASS_NAMES.maize).find((k) => /healthy/.test(k)), 0.98]], { sure: true, healthy: true }), gate: seen });
  assert.equal(well.state, 'healthy'); assert.equal(well.problem, null);
  const held = doctorAnswer('maize', { phone: phone('maize', [['common_rust', 0.9]], { withheld: true }), gate: seen });
  assert.equal(held.state, 'unsure'); assert.deepEqual(held.bars, [], 'a withheld model shows no guesses');
});

test('TNAU steps are on their page, and no step anywhere names a spray or a dose', () => {
  const T = JSON.parse(readFileSync(new URL('../data/knowledge/tnau_diseases.json', import.meta.url))).entries;
  const bad = /স্প্রে|ছত্রাকনাশক|কীটনাশক|ml|গ্রাম|spray|fungicide|insecticide|\d+\s*(g|kg|l)\b/i;
  for (const [crop, g] of Object.entries(TNAU_STEPS)) for (const [id, x] of Object.entries(g)) {
    assert.ok(CROP_CLASS_NAMES[crop][id], `${crop}.${id} is a class`);
    const e = x.tnau ? T.find((y) => y.id === x.tnau) : T.find((y) => y.crop === crop && y.name.includes(x.name));
    assert.ok(e && e.crop === crop, `${crop}.${id} has its page`);
    for (const st of [...x.now, ...x.next]) { assert.ok(e.management.replace(/\s+/g, ' ').includes(st.quote), `${crop}.${id}: ${st.quote}`); assert.ok(!bad.test(`${st.bn} ${st.en}`)); }
  }
  assert.ok(JSON.stringify(T.find((y) => y.id === 'tnau-maize-4')).includes('Oxalis'), 'the weed named for maize rust is on its page');
  for (const id of Object.keys(TNAU_STEPS.wheat)) assert.ok(stepsFor('wheat', id).now.length, id);
  assert.ok(ALWAYS.length >= 2);
});

test('two strong opinions name neither, and the cause never comes from the other name', () => {
  // the rice sample of 23 December 2026: the phone said bacterial leaf blight (95%, right), the online look leaf scald
  const probs = { bacterial_leaf_blight: 0.95, blast: 0.02 }, ids = Object.keys(CROP_CLASS_NAMES.rice), healthy = ids.find((k) => /healthy|normal/.test(k));
  const out = (p) => ({ phone: { ...phone('rice', [['bacterial_leaf_blight', p], ['blast', 0.02]], { gated: true }), probs: { ...probs, bacterial_leaf_blight: p, [healthy]: 0.01 } }, gate: { ok: true, checked: true, seen: 'rice' } });
  const vote = { pick: 'leaf_scald', clear: true, crop_ok: true, crop_seen: 'rice' };
  const a = doctorAnswer('rice', out(0.95), vote);
  assert.equal(a.state, 'unsure'); assert.equal(a.problem, null);
  assert.deepEqual([a.note.rival.id, a.note.maybe.id], ['bacterial_leaf_blight', 'leaf_scald']);
  assert.equal(a.kind, null, 'one is a bacterium, the other a fungus: no cause is said');
  const b = doctorAnswer('rice', out(0.55), vote);
  assert.equal(b.state, 'named'); assert.equal(b.problem.id, 'leaf_scald'); assert.equal(b.kind, null);
  assert.equal(b.shared, false, 'the phone’s bacterial steps are not shown under a fungus');
});

test('on a crop that is only a guess the phone alone names nothing and advises nothing drastic; the online look may agree', () => {
  const out = { phone: phone('maize', [['common_rust', 0.97], ['maize_streak_virus', 0.02]], { gated: true, sure: true }), gate: seen };
  const a = doctorAnswer('maize', out, null, { guessed: true });
  assert.equal(a.state, 'unsure'); assert.equal(a.problem, null); assert.ok(!a.steps.now.some((s) => ['pull_plants', 'drain_week'].includes(s.id)));
  assert.equal(doctorAnswer('maize', out, { pick: 'common_rust', clear: true, crop_ok: true, crop_seen: 'maize' }, { guessed: true }).by, 'both');
});
