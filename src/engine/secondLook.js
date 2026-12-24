// The Crop Doctor's two opinions put together: the phone's own model and, with the internet and the farmer's tap, a cloud
// model that was not told what the phone said (api/_secondlook.js). Pure.
// What may be said depends on what was measured (RECORD), never on how sure a model sounds:
//   wrong_crop  the second look sees another crop: no disease is named, the farmer checks the crop
//   agree       both pick the same problem: it is named, with how often that was right
//   second      only the second look is clear: named as its opinion, with its own record
//   unsure      neither, or two opinions with the phone model strongly on its own (STRONG): the side-by-side pictures decide
// None of these is "confirmed" (engine/visualEvidence.js keeps that for 95%): the case still goes to the officer and no
// spray is spoken of. The steps shown are the checked, spray-free ones (engine/cropSolution.js).
import { CROP_CLASS_NAMES, MODEL_FOR, GATE_NAMES } from './cropModels.js';
import { NEW_CROP_LIST } from './newCropNames.js';
import { isHealthyClass } from './doctorModel.js';
import { compareOptions } from './doctorCompare.js';
import { signsOf } from '../data/knowledge/disease_signs.js';

// Measured 23 Dec 2026 (scripts/eval/second_look_eval.mjs). Problems: 75 'held' web photos of 9 crops, scored through combine()
// and optionsWith() below; `shown` is how often the real problem was among the options, `phone` the phone model's first guess.
// Crop: 110 iNaturalist photos of the 37 crops, half of them with a wrong crop chosen. Small tests on public photos the cloud
// model may have seen before, so they are a little generous; the diseases of the other 28 crops were not measured at all.
export const RECORD = { agree: { right: 31, n: 35 }, second: { right: 17, n: 27 }, shown: { right: 73, n: 75 }, phone: { right: 43, n: 75 },
  crop: { right: 98, n: 110 }, wrongCropCaught: { right: 54, n: 54 }, rightCropDoubted: { n: 56, wrong: 5 } };
// When the two name different problems and the phone model gives its own this much, the second look was right on 4 of 10 photos,
// the phone on 5 (chosen on .cache/bot_tune_eval.json; on the held photos 2 and 2 of 4); below it 9 of 11, and 12 of 15 held.
// A coin toss is not a name, so neither is named and the farmer compares both.
export const STRONG = 0.8;
export const MEASURED_CROPS = new Set(['tomato', 'potato', 'rice', 'maize', 'wheat', 'banana', 'mango', 'mustard', 'eggplant']);

/** The problems the second look may choose from: every sick class of the crop's own model. */
export function problemsFor(farmCrop) {
  const model = MODEL_FOR[farmCrop] ?? farmCrop;
  return Object.entries(CROP_CLASS_NAMES[model] ?? {}).filter(([k]) => !isHealthyClass(k)).map(([key, v]) => ({ key, en: v.en }));
}

/**
 * phone: the phone model's answer (cropModels.gatedAnswer) or null; vote: api/_secondlook.js's answer or null.
 * -> { level, named: { id, bn, en } | null, healthy, seen, record, measured }
 */
export function combine(farmCrop, phone, vote) {
  if (!vote) return null;
  const model = MODEL_FOR[farmCrop] ?? farmCrop, name = CROP_CLASS_NAMES[model]?.[vote.pick], measured = MEASURED_CROPS.has(model);
  const out = (level, more = {}) => ({ level, named: null, healthy: false, seen: vote.crop_seen ?? null, record: null, measured, ...more });
  if (vote.crop_ok === false) return out('wrong_crop');
  // a withheld model (wrong more often than right on field photos) has no vote
  const first = phone && !phone.withheld ? phone.ranked?.[0]?.id ?? null : null;
  if (vote.pick === 'healthy') return first && isHealthyClass(first) ? out('agree', { healthy: true }) : out('unsure');
  if (!name) return out('unsure');
  const named = { id: vote.pick, bn: name.bn, en: name.en };
  if (first === vote.pick) return out('agree', { named, record: RECORD.agree });
  // the phone model is sure, or nearly, of something else: two opinions, no name
  if (first && (phone.sure || phone.ranked[0].prob >= STRONG)) return out('unsure', { maybe: named, conflict: true });
  return vote.clear ? out('second', { named, record: RECORD.second }) : out('unsure', { maybe: named });
}

const PLACES = { other_plant: GATE_NAMES.other_plant, not_plant: GATE_NAMES.not_plant };
/** The name of a crop the second look saw: { id, bn, en, known } (known: a crop of the doctor's list), or null. */
export function cropSeen(id) {
  if (PLACES[id]) return { id, ...PLACES[id], known: false };
  const n = GATE_NAMES[id] ?? NEW_CROP_LIST.find((c) => c.id === id)?.name;
  return n ? { id, bn: n.bn, en: n.en, known: true } : null;
}

/** What the second look adds to the evidence record (visualEvidence's `cloud`), or null. It can never confirm a name alone. */
export function asCloud(result) {
  if (!result?.named) return null;
  const f = { key: result.named.id, bn: result.named.bn, en: result.named.en };
  return { named: f, findings: [f] };
}

/** The side-by-side options with the second look's pick first. */
export function optionsWith(farmCrop, phone, vote, max = 4) {
  const model = MODEL_FOR[farmCrop] ?? farmCrop, names = CROP_CLASS_NAMES[model] ?? {};
  let base = compareOptions(farmCrop, phone, { max });
  if (!vote || vote.crop_ok === false || !names[vote.pick] || isHealthyClass(vote.pick)) return base;
  // a crop with no example photo or written sign yet still gets the phone's guesses by name
  if (!base.length && phone && !phone.withheld) base = (phone.ranked ?? []).slice(0, 3).filter((r) => names[r.id] && !isHealthyClass(r.id)).map((r) => ({ id: r.id, bn: names[r.id].bn, en: names[r.id].en, prob: r.prob, from: 'model', signs: signsOf(model, r.id)?.signs ?? null, photo: signsOf(model, r.id)?.photo ?? null }));
  const have = base.find((o) => o.id === vote.pick), n = names[vote.pick], s = signsOf(model, vote.pick);
  const fresh = have ?? { id: vote.pick, bn: n.bn, en: n.en, prob: phone?.probs?.[vote.pick] ?? null, signs: s?.signs ?? null, photo: s?.photo ?? null };
  return [{ ...fresh, from: 'second' }, ...base.filter((o) => o.id !== vote.pick)].slice(0, max);
}
