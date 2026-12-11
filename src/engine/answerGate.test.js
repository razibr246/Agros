import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { gateOf, decide, TARGET, STRICT } from './answerGate.js';

const json = (f) => JSON.parse(readFileSync(new URL(`../data/models/colab/${f}`, import.meta.url)));

test('a model answers on its own only when measured at 95% or more on what it answers', () => {
  assert.equal(TARGET, 0.95);
  const good = gateOf({ accuracy: 0.98, cutoffs: [0.8, 0.88], ci: [0.966, 0.989], share: 0.84 });
  assert.equal(good.mayAnswer, true);
  assert.equal(good.cutoff, 0.88, 'the strictest fold cut-off');
  assert.equal(decide(good, 0.9).route, 'model');
  assert.equal(decide(good, 0.85).route, 'officer', 'below the cut-off goes to the officer');
  const short = gateOf({ accuracy: 0.944, cutoffs: [0.9] });
  assert.equal(short.mayAnswer, false);
  assert.equal(decide(short, 0.999).route, 'officer', 'a model below 95% never answers, however sure');
  assert.equal(gateOf(null).mayAnswer, false);
  assert.equal(gateOf({ accuracy: 0.99 }).mayAnswer, false, 'no cut-off, no answer');
  // exact counts decide; a rounded 0.95 alone does not
  assert.equal(gateOf({ accuracy: 0.95, answered: 1971, correct: 1872, cutoffs: [0.8] }).mayAnswer, false, '1872/1971 = 94.98%');
  assert.equal(gateOf({ accuracy: 0.95, answered: 1971, correct: 1873, cutoffs: [0.8] }).mayAnswer, true, '1873/1971 = 95.03%');
  assert.equal(gateOf({ accuracy: 0.95, cutoffs: [0.8] }).mayAnswer, false, 'rounded to the bar, no counts');
  assert.equal(gateOf({ accuracy: 0.951, cutoffs: [0.8] }).mayAnswer, true, 'rounded above the bar is above it');
});

test('the measured models are held to the bar as measured', () => {
  const leaf = json('leaf_selective_results.json');
  const hd = leaf.healthyVsDiseased.answeredWhenSure;
  assert.equal(gateOf({ ...hd, thresholds: leaf.healthyVsDiseased.thresholds }).mayAnswer, hd.accuracy >= TARGET);
  assert.equal(gateOf(null).mayAnswer, false, 'tomato eight diseases: no cut-off reached 95%');
  if (existsSync(new URL('../data/models/colab/rice_results.json', import.meta.url))) {
    const rice = json('rice_results.json');
    assert.equal(gateOf(rice.pooledCv.whenSure).mayAnswer, rice.pooledCv.whenSure.accuracy >= TARGET);
    assert.equal(gateOf(rice.newPlaceAndYear.whenSure).mayAnswer, false, 'new fields: far below 95%');
  }
});

test('every scored crop answers on its own only if it measured 95% or more when sure', () => {
  const f = new URL('../data/models/colab/crop_disease_results.json', import.meta.url);
  if (!existsSync(f)) return;
  const { crops } = json('crop_disease_results.json');
  for (const [key, c] of Object.entries(crops)) {
    if (c.error) { assert.equal(gateOf(null).mayAnswer, false, key); continue; }
    const g = gateOf(c.whenSure);
    const exact = c.whenSure.correct != null ? c.whenSure.correct / c.whenSure.answered : null;
    assert.equal(g.mayAnswer, exact != null ? exact >= TARGET : c.whenSure.accuracy >= TARGET + 0.0005, key);
    if (!g.mayAnswer) assert.equal(decide(g, 0.999).route, 'officer', `${key}: below 95% goes to the officer`);
  }
});

test('the 97% re-score: a crop clears the stricter bar only on its exact counts', () => {
  const f = new URL('../data/models/colab/crop_disease_results_97.json', import.meta.url);
  if (!existsSync(f)) return;
  const r = json('crop_disease_results_97.json');
  assert.equal(r.target, STRICT);
  const pass = [];
  for (const [key, c] of Object.entries(r.crops)) {
    if (c.error) continue;
    const w = c.whenSure, g = gateOf(w, STRICT);
    assert.ok(w.correct != null, `${key}: exact counts kept`);
    if (w.answered === 0) { assert.equal(g.mayAnswer, false, `${key}: answers no photo, so never answers`); continue; }
    assert.equal(g.mayAnswer, w.correct / w.answered >= STRICT, key);
    if (g.mayAnswer) pass.push(key);
  }
  // as measured on Kaggle (5 Dec 2026; 10 Dec 2026: brinjal_fruit, groundnut2, spinach, tomato, turmeric2) and Colab
  // (9 Dec 2026: maize, okra, radish, rice_bd, sunflower); re-scoring
  // may change this list, never edit it to pass. okra and rice_bd clear it only on the few photos they answer (5%, 9%).
  // Kaggle 10 Dec 2026 (second run): banana_pfsd, citrus_fruit, plantcity, potato3, rice_2, rice_uci, soybean_br,
  // soybean_insect, taro, tomato_leaf. rice_uci clears it on only 76 photos (75 right; 95% range from 92.9%).
  // Kaggle CPU 10 Dec 2026 (batches c2, c3): blackgram2 (4007/4038), carambola (2571/2618), citrus (922/948),
  // tea_bd2 (1876/1923) clear it; cauliflower2 (497/519, 95.8%) and tomato_tuta (89/92, 96.7%) do not.
  // Batch c4: soybean_mh (828/851) clears it; citrus_hlb (305/318) and cotton2 (21/22) do not.
  // Jobs f1, f2 (fixed samples, see `sample`): potato2 (5941/5998 of a 6000-photo sample) clears it; pests_ct (920/951) does not.
  // Jobs d, e (Kaggle CPU, 10-11 Dec 2026, every photo): betel2, betel_pribel, chili_virus, crop_pest, hogplum, luffa,
  // maize2, pepper, rice_india, tea_sick clear it; papaya_bd, guava_bd and maize_pest do not; maize_n answers no photo.
  // Job c1 (every photo): banana_tz (15984/16092), bean_tz (58970/59069), guava_damage (1343/1376, 35% of photos).
  assert.deepEqual(pass.sort(), ['banana_pfsd', 'banana_tz', 'bean_tz', 'betel', 'betel2', 'betel_pribel',
    'blackgram', 'blackgram2', 'brinjal_fruit', 'carambola', 'chili', 'chili_virus', 'citrus', 'citrus_fruit',
    'cotton', 'crop_pest', 'groundnut2', 'guava_damage', 'hogplum', 'jute', 'lemon', 'luffa', 'maize', 'maize2',
    'okra', 'pepper', 'plantcity', 'potato2', 'potato3', 'radish', 'rice_2', 'rice_bd', 'rice_india', 'rice_uci',
    'soybean_br', 'soybean_insect', 'soybean_mh', 'spinach', 'sunflower', 'taro', 'tea', 'tea_bd2', 'tea_sick',
    'tomato', 'tomato_leaf', 'turmeric2']);
  const potato = { accuracy: 0.967, answered: 2012, correct: 1946, cutoffs: [0.86] };
  assert.equal(gateOf(potato, STRICT).mayAnswer, false, 'potato 96.72% is below 97%');
  assert.equal(gateOf(potato).mayAnswer, true, 'but above 95%');
});

test('the 99% re-score: a crop clears 99% only on its exact counts', () => {
  const f = new URL('../data/models/colab/crop_disease_results_99.json', import.meta.url);
  if (!existsSync(f)) return;
  const r = json('crop_disease_results_99.json');
  assert.equal(r.target, 0.99);
  const pass = [];
  for (const [key, c] of Object.entries(r.crops)) {
    if (c.error) continue;
    const w = c.whenSure, g = gateOf(w, 0.99);
    assert.ok(w.correct != null, `${key}: exact counts kept`);
    if (w.answered === 0) { assert.equal(g.mayAnswer, false, `${key}: answers no photo, so never answers`); continue; }
    assert.equal(g.mayAnswer, w.correct / w.answered >= 0.99, key);
    if (g.mayAnswer) pass.push(key);
  }
  // as measured on Colab (9 Dec 2026) and Kaggle (10 Dec 2026: brinjal_fruit, turmeric2); maize answers 87% of its
  // photos at this bar, rice_bd only 4%, brinjal_fruit 36%; brinjal leaf (eggplant) reached 99% in no fold
  // second Kaggle run, 10 Dec 2026: rice_2, rice_uci (50 of 50 photos only; 95% range from 92.9%), soybean_br,
  // soybean_insect, taro, tomato_leaf
  // Kaggle CPU 10 Dec 2026 (c2, c3): blackgram2, carambola, citrus, tea_bd2, and cauliflower2 (382/384; it misses 97%
  // because each bar picks its own cut-off on training folds) and tomato_tuta on only 13 of its 4341 photos.
  // Batch c4: soybean_mh (554/559); citrus_hlb (270/275, 98.2%) and cotton2 (21/22) do not.
  // Jobs f1, f2: potato2 (5940/5993, a 6000-photo sample); pests_ct (245/248, 98.8%) does not.
  // Jobs d, e: betel2 (3408/3426), crop_pest (11268/11360), guava_bd (485/486), hogplum (3237/3267), luffa (332/335,
  // 27% of photos), maize2 (575/579), maize_pest (321/321, 25% of photos), pepper (13404/13502), rice_india (5881/5898).
  // Job c1: banana_tz, bean_tz (same counts as at 97%); guava_damage (493/500, 98.6%) does not.
  assert.deepEqual(pass.sort(), ['banana_tz', 'bean_tz', 'betel2', 'blackgram2', 'brinjal_fruit', 'carambola',
    'cauliflower2', 'citrus', 'crop_pest', 'guava_bd', 'hogplum', 'luffa', 'maize', 'maize2', 'maize_pest', 'okra',
    'pepper', 'potato2', 'radish', 'rice_2', 'rice_bd', 'rice_india', 'rice_uci', 'soybean_br', 'soybean_insect',
    'soybean_mh', 'sunflower', 'taro', 'tea_bd2', 'tomato_leaf', 'tomato_tuta', 'turmeric2']);
});

test('fine-tuned models at 97%: each model clears the bar only on its own exact counts', () => {
  const f = new URL('../data/models/colab/crop_ft_results_97.json', import.meta.url);
  if (!existsSync(f)) return;
  const r = json('crop_ft_results_97.json');
  assert.equal(r.settings.target, STRICT);
  const pass = { finetuned: [], ensemble: [] };
  for (const [key, c] of Object.entries(r.crops)) {
    if (c.error) continue;
    for (const m of ['finetuned', 'ensemble']) {
      const w = c[m].whenSure, g = gateOf(w, STRICT);
      assert.ok(w.correct != null && w.answered > 0, `${key} ${m}: exact counts kept`);
      assert.equal(g.mayAnswer, w.correct / w.answered >= STRICT, `${key} ${m}`);
      if (g.mayAnswer) pass[m].push(key);
    }
  }
  // as measured on Kaggle (9-10 Dec 2026); re-scoring may change these lists, never edit them to pass.
  // lentil 96.7%, papaya 96.5% and fine-tuned cauliflower 96.1% when sure: below the bar, so they go to the officer.
  assert.deepEqual(pass.finetuned.sort(), ['bean', 'groundnut', 'guava', 'turmeric']);
  assert.deepEqual(pass.ensemble.sort(), ['bean', 'cauliflower', 'groundnut', 'turmeric']);
});
