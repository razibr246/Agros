// Every problem the Crop Doctor can speak of for a crop: the classes of the phone model, and the wider list of the official
// guides (src/data/knowledge/crop_problems.json, written by scripts/build/crop_problems.mjs) that only the online second look can
// choose. Names and lists only; what may be said about a pick is secondLook.js, what to do is cropSolution.js. Pure.
import WIDER from '../data/knowledge/crop_problems.json' with { type: 'json' };
import { CROP_CLASS_NAMES, MODEL_FOR } from './cropModels.js';
import { isHealthyClass } from './doctorModel.js';

const modelOf = (crop) => MODEL_FOR[crop] ?? crop;
/** The guides' record of a problem ({ now, next, medicine, page ... }), or null. */
export const widerOf = (crop, id) => WIDER[modelOf(crop)]?.[id] ?? null;
/** { bn, en } of a problem, or null when neither the model nor the guides have it. */
export function problemName(crop, id) {
  const n = CROP_CLASS_NAMES[modelOf(crop)]?.[id], w = widerOf(crop, id);
  return n ?? (w?.bn ? { bn: w.bn, en: w.en } : null);
}
/** true for a problem the phone model has no class for, so only the online look can have picked it. */
export const onlyOnline = (crop, id) => !CROP_CLASS_NAMES[modelOf(crop)]?.[id] && Boolean(widerOf(crop, id));
/** [{ key, en }]: what the second look may choose from. The model's classes first, then the guides'. */
export function problemsFor(crop) {
  const own = Object.entries(CROP_CLASS_NAMES[modelOf(crop)] ?? {}).filter(([k]) => !isHealthyClass(k)).map(([key, v]) => ({ key, en: v.en }));
  return [...own, ...Object.entries(WIDER[modelOf(crop)] ?? {}).filter(([k, v]) => v.bn && !own.some((o) => o.key === k)).map(([key, v]) => ({ key, en: v.en }))];
}
export const widerCrops = () => Object.keys(WIDER);
export const widerIds = (crop) => Object.keys(WIDER[crop] ?? {});
