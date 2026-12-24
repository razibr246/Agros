// "Which one looks like yours?" When a photo model is not sure enough to name a disease, the farmer is shown the few
// problems it could be, side by side: a real photo of each and the signs to look for, and taps the one that matches.
// (The idea of comparing with example photos is common to crop apps such as Plantix; the code, words and photos are ours.)
// The tap is the farmer's own observation. It is never a diagnosis: it opens the cause and the farming steps, never a spray
// or a dose, and it travels to the officer beside the model's guesses.
// What is offered: the model's three closest guesses, then problems it is known to mix them up with (LOOK_ALIKES).
import { CROP_CLASS_NAMES, MODEL_FOR } from './cropModels.js';
import { isHealthyClass } from './doctorModel.js';
import { signsOf } from '../data/knowledge/disease_signs.js';

export const MAX_OPTIONS = 4;

// Mix-ups seen when the shipped models read web photos whose problem is known (scripts/eval/doctor_web_score.mjs). The first of
// each pair is what the model said, the second what it was. Measured with `--compare` (24 Dec 2026, 9 crops): the real problem
// was the first guess on 80 of the 123 'held' photos, in the model's three guesses on 106 and among the options shown on 119.
// The pairs were written after the totals of both halves had been seen, so read 119 as a little generous. After a model changes,
// measure again and update the sentence in components/doctor/CompareCard.jsx.
export const LOOK_ALIKES = {
  // the tomato model almost never says leaf mould: all ten misses of the 24 'tune' photos were leaf mould (24 Dec 2026)
  tomato: { late_blight: ['leaf_mold'], bacterial_spot: ['leaf_mold'], septoria_leaf_spot: ['leaf_mold'], mosaic_virus: ['leaf_mold'] },
  mango: { gall_midge: ['anthracnose', 'powdery_mildew'], anthracnose: ['gall_midge', 'powdery_mildew'], bacterial_canker: ['gall_midge'], die_back: ['anthracnose'], cutting_weevil: ['gall_midge'] },
  wheat: { brown_rust: ['yellow_rust', 'black_rust'], black_rust: ['brown_rust', 'yellow_rust'], tan_spot: ['septoria'], blast: ['fusarium_head_blight'] },
  banana: { panama_wilt: ['sigatoka'], pestalotiopsis: ['sigatoka'] },
  rice: { brown_spot: ['blast'], narrow_brown_spot: ['blast'] },
  maize: { leaf_blight: ['gray_leaf_spot'], gray_leaf_spot: ['leaf_blight'] },
  mustard: { aphid: ['flea_beetle'] },
};

/**
 * The problems to show side by side for one phone answer, or [] when there is nothing to compare (the model may name the
 * disease itself, its guesses are withheld, or fewer than two problems are left). Each: { id, bn, en, prob, signs, photo, from }.
 */
export function compareOptions(farmCrop, phone, { max = MAX_OPTIONS } = {}) {
  if (!phone || phone.sure || phone.withheld) return [];
  const model = MODEL_FOR[farmCrop] ?? farmCrop, names = CROP_CLASS_NAMES[model] ?? {};
  const out = [];
  const add = (id, prob, from) => {
    if (!id || isHealthyClass(id) || out.some((o) => o.id === id)) return;
    const n = names[id] ?? {}, s = signsOf(model, id);
    out.push({ id, bn: n.bn ?? id.replace(/_/g, ' '), en: n.en ?? id.replace(/_/g, ' '), prob, from, signs: s?.signs ?? null, photo: s?.photo ?? null });
  };
  const ranked = phone.ranked ?? [];
  ranked.slice(0, 3).forEach((r) => add(r.id, r.prob, 'model'));
  // an example the farmer can look at is worth more than the model's third guess, so a look-alike may take its place
  const alike = ranked.slice(0, 3).flatMap((r) => LOOK_ALIKES[model]?.[r.id] ?? []);
  const guesses = out.splice(0);
  guesses.slice(0, 2).forEach((g) => out.push(g));
  alike.forEach((id) => { if (out.length < max) add(id, ranked.find((r) => r.id === id)?.prob ?? null, 'look-alike'); });
  guesses.slice(2).forEach((g) => { if (out.length < max && !out.some((o) => o.id === g.id)) out.push(g); });
  // what can be compared comes first (a photo, then written signs), otherwise in the order above
  const worth = (o) => (o.photo ? 0 : o.signs ? 1 : 2);
  return out.length >= 2 && out.some((o) => worth(o) < 2) ? out.slice(0, max).sort((a, b) => worth(a) - worth(b)) : [];
}

/** What the farmer picked, as a record for the officer's request. 'none' = none of them looks like it. */
export function farmerMatch(options, id) {
  const o = options.find((x) => x.id === id);
  if (!o && id !== 'none') return null;
  return o ? { id: o.id, bn: o.bn, en: o.en, shown: options.map((x) => x.id), by: 'farmer' }
    : { id: 'none', bn: 'কোনোটাই মেলে না', en: 'None of them matches', shown: options.map((x) => x.id), by: 'farmer' };
}
