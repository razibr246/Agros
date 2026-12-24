import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { compareOptions, farmerMatch, LOOK_ALIKES, MAX_OPTIONS } from './doctorCompare.js';
import { CROP_CLASS_NAMES } from './cropModels.js';
import { SIGNS, signsOf } from '../data/knowledge/disease_signs.js';
import { officerRequest } from './doctorRouting.js';

const read = (p) => JSON.parse(readFileSync(new URL(p, import.meta.url)));
const TNAU = read('../data/knowledge/tnau_diseases.json').entries, PHOTOS = read('../data/media/doctor_examples.json').photos;
const guess = (...ids) => ({ sure: false, ranked: ids.map((id, i) => ({ id, prob: 0.5 - i / 10 })) });
const plain = (t) => t.replace(/\s+/g, ' ').toLowerCase();

test('an unsure answer offers the guesses and the known mix-ups, never healthy, never twice, at most four', () => {
  const o = compareOptions('mango', guess('anthracnose', 'healthy', 'die_back'));
  assert.deepEqual(o.map((x) => x.id), ['anthracnose', 'gall_midge', 'powdery_mildew', 'die_back']);
  for (const crop of ['boro', 'wheat', 'maize', 'mustard', 'banana']) {
    const all = Object.keys(CROP_CLASS_NAMES[crop === 'boro' ? 'rice' : crop]).slice(0, 3), got = compareOptions(crop, guess(...all));
    assert.ok(got.length <= MAX_OPTIONS); assert.equal(new Set(got.map((x) => x.id)).size, got.length);
    assert.ok(got.every((x) => x.bn && x.en && !/healthy/.test(x.id)));
  }
});

test('an unsure tomato answer offers leaf mould, which its model almost never says, with signs or a photo for each option', () => {
  const o = compareOptions('tomato', guess('late_blight', 'bacterial_spot', 'early_blight'));
  assert.ok(o.some((x) => x.id === 'leaf_mold')); assert.equal(o.length, 4); assert.ok(o.every((x) => x.photo || x.signs));
  assert.deepEqual(compareOptions('tomato', guess('leaf_curl', 'mosaic_virus')).map((x) => x.id).sort(), ['leaf_curl', 'leaf_mold', 'mosaic_virus']);
});

test('nothing to compare when the model may name it, its guesses are withheld, or one problem is left', () => {
  assert.deepEqual(compareOptions('mango', { ...guess('anthracnose', 'die_back'), sure: true }), []);
  assert.deepEqual(compareOptions('eggplant', { sure: false, withheld: true, ranked: [] }), []);
  assert.deepEqual(compareOptions('lentil', guess('rust', 'healthy')), []);
  assert.deepEqual(compareOptions('mango', null), []);
});

test('every sign is backed by words that are on the cited page, and no sign names a chemical or a dose', () => {
  for (const [crop, set] of Object.entries(SIGNS)) for (const [id, s] of Object.entries(set)) {
    const e = TNAU.find((x) => x.id === s.tnau);
    assert.ok(e && e.crop === crop, `${crop} ${id}: page`);
    assert.ok(CROP_CLASS_NAMES[crop][id], `${crop} ${id}: class`);
    assert.ok(s.quote.length);
    for (const q of s.quote) assert.ok(plain(e.symptoms).includes(plain(q)), `${crop} ${id}: "${q}"`);
    assert.doesNotMatch(`${s.bn} ${s.en}`, /spray|dose|ml|kg|স্প্রে|মাত্রা|কীটনাশক|ছত্রাকনাশক/i);
    assert.equal(s.reviewedBy, null);
  }
});

test('every example photo exists, may be used, and links to its page', () => {
  for (const [k, p] of Object.entries(PHOTOS)) {
    assert.ok(existsSync(new URL(`../../public/${p.src ?? `doctor/${k}.webp`}`, import.meta.url)), k);
    assert.match(p.licence, /^(CC0|CC BY(-SA)? \d|Public domain)/); assert.match(p.page, /^https:\/\//);
    if (/^CC BY/.test(p.licence)) assert.ok(p.author, `${k}: author`);
    const i = k.indexOf('-'); assert.ok(CROP_CLASS_NAMES[k.slice(0, i)][k.slice(i + 1)], k);
  }
  for (const [crop, m] of Object.entries(LOOK_ALIKES)) for (const [a, bs] of Object.entries(m)) for (const id of [a, ...bs]) assert.ok(CROP_CLASS_NAMES[crop][id], `${crop} ${id}`);
  assert.equal(signsOf('mango', 'no_such'), null);
});

test('the farmer’s pick goes to the officer as the farmer’s own words, never as a diagnosis', () => {
  const o = compareOptions('mango', guess('anthracnose', 'die_back')), m = farmerMatch(o, 'gall_midge');
  assert.equal(m.by, 'farmer'); assert.deepEqual(m.shown, o.map((x) => x.id));
  assert.equal(farmerMatch(o, 'rust'), null); assert.equal(farmerMatch(o, 'none').id, 'none');
  const req = officerRequest({ farmer: { id: 'f' }, crop: 'mango', visual: { level: 'possible', candidates: [] }, card: null, route: { why: null, priority: 'High' }, today: 0, id: 'x', match: m });
  assert.match(req.text.en, /farmer compared example photos and picked/); assert.match(req.text.bn, /কৃষক ছবি দেখে মিলিয়েছেন/);
  assert.equal(req.symptom, 'question'); // the pick does not become the case's disease
});
