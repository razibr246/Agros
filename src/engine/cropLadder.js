// The Crop Doctor's answer in steps, from what a photo can show best to what it shows worst:
//   1. does the plant look sick?   2. what sort of problem: fungus, bacterium, virus or pest?   3. which one?   4. what to do
// A model that mixes up two rusts still knows the leaf is sick and that it is a fungus, so steps 1 and 2 add up its
// probabilities over all classes. Each step is shown with its own measured record, and none is a diagnosis. Pure.
import { MODEL_FOR } from './cropModels.js';
import { isHealthyClass } from './doctorModel.js';
import { diseaseCard } from './diseaseCard.js';
import { sharedSteps, solutionFor } from './cropSolution.js';

// Measured 23 Dec 2026 with the shipped models. sick and kind: the 'held' half of the web photos whose problem is known
// (scripts/eval/doctor_web_score.mjs --fast --ladder). healthy: healthy leaves in the models' own field checks (photos from
// sources they never trained on, 10 sets, 7 crops). All web photos show a problem, so only `healthy` tells of false alarms.
// `kind` is generous: mango was left out (KIND_UNFIT) after its photos had been seen, and mustard's model knows only pests.
export const RECORD = { sick: { right: 122, n: 123 }, healthy: { right: 3514, n: 4074 }, kind: { right: 93, n: 93, of: 123 } };
export const SICK_FROM = 0.7, KIND_FROM = 0.6;
// a crop whose model gets the sort of problem wrong too often to say it (gall midge galls read as anthracnose)
export const KIND_UNFIT = new Set(['mango']);

export const KINDS = {
  fungus: { bn: 'ছত্রাক', en: 'a fungus' }, bacterium: { bn: 'ব্যাকটেরিয়া', en: 'bacteria' },
  virus: { bn: 'ভাইরাস', en: 'a virus' }, pest: { bn: 'পোকা বা মাকড়', en: 'an insect or mite' },
};
// the sort of organism a disease's own name states (a rust, a mildew and a smut are fungi by definition)
const BY_NAME = [['virus', /virus|mosaic|leaf_curl|lethal_necrosis|tungro/], ['bacterium', /bacterial|canker|moko|black_rot/],
  ['pest', /aphid|mite|beetle|weevil|midge|insect|mealybug|whitefly|jassid|miner|borer|caterpillar|hole|pest/],
  ['fungus', /rust|mildew|smut|anthracnose|septoria|alternaria|cercospora|phyllosticta|sigatoka|cordana|pestalotiopsis|fusarium|blast|scab|tan_spot|gray_leaf|sheath_blight|brown_spot|leaf_scald|mould|mold|fungal|ascochyta|panama|die_?back|leaf_blight|early_blight|late_blight/]];
export function kindOfClass(crop, id) {
  const k = diseaseCard(crop, id)?.kind;
  if (k) return k === 'oomycete' ? 'fungus' : KINDS[k] ? k : null; // water moulds are managed like fungi and said together
  return BY_NAME.find(([, re]) => re.test(String(id).toLowerCase()))?.[0] ?? null;
}

/**
 * { sick: { verdict: 'sick'|'healthy'|'unsure', prob }, kind: { id, prob } | null, steps } for a phone answer
 * (doctorModel.readOut through cropModels.gatedAnswer), or null when the model has nothing it may say.
 */
export function ladder(farmCrop, phone) {
  if (!phone?.probs || phone.withheld) return null;
  const model = MODEL_FOR[farmCrop] ?? farmCrop, all = Object.entries(phone.probs);
  const well = all.filter(([id]) => isHealthyClass(id)).reduce((a, [, p]) => a + p, 0);
  if (!all.some(([id]) => isHealthyClass(id))) return null; // never taught a healthy leaf: it cannot answer step 1
  const verdict = 1 - well >= SICK_FROM ? 'sick' : well >= SICK_FROM ? 'healthy' : 'unsure';
  const sick = { verdict, prob: verdict === 'healthy' ? well : 1 - well };
  if (verdict !== 'sick') return { sick, kind: null, steps: [] };
  const sum = {};
  for (const [id, p] of all) if (!isHealthyClass(id)) { const k = kindOfClass(farmCrop, id) ?? 'other'; sum[k] = (sum[k] ?? 0) + p / (1 - well); }
  const [id, prob] = Object.entries(sum).sort((a, b) => b[1] - a[1])[0];
  const kind = id !== 'other' && prob >= KIND_FROM && !KIND_UNFIT.has(model) ? { id, prob } : null;
  const ids = all.filter(([c]) => !isHealthyClass(c)).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([c]) => c);
  return { sick, kind, steps: sharedSteps(farmCrop, ids) };
}

/**
 * What Chakra is told about a photo besides its evidence record: `looks` (steps 1 and 2) and either `solution` (only for
 * a problem the record allows to be named) or `safe_steps` (shared by the candidates, when it is not known which it is).
 */
export function photoSolution(crop, visual, phone = null) {
  const l = ladder(crop, phone), named = visual?.mayAdviseControl && visual.named ? solutionFor(crop, visual.named.id ?? visual.named.key) : null;
  const ids = (visual?.candidates ?? []).map((c) => c.id ?? c.key);
  const steps = named ? [] : l?.steps.length ? l.steps : ['likely', 'possible'].includes(visual?.level) ? sharedSteps(crop, ids) : [];
  const brief = (xs) => xs.map(({ bn, en }) => ({ bn, en }));
  return {
    ...(l ? { looks: { sick: l.sick.verdict, sort: l.kind?.id ?? null } } : {}),
    ...(named ? { solution: { problem: named.name, now: brief(named.now), next_season: brief(named.next), source: named.source.page, url: named.source.url } } : {}),
    ...(steps.length ? { safe_steps: brief(steps) } : {}),
  };
}
