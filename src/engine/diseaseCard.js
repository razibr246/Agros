// The Crop Doctor's answer card for a disease a photo model named: what it is, what causes it, the weather it likes,
// and what to do. Every line comes from a page that was fetched and kept with its URL:
//   - what to do: the DAE's own text (BAMIS, Bangladesh) through controlFor(), shown as quoted;
//   - the cause, the weather and other good practice: TNAU Agritech Portal (src/data/knowledge/tnau_diseases.json,
//     `node scripts/fetch/tnau_diseases.mjs`), Tamil Nadu, India.
// TNAU's sprays, doses and variety names are Indian recommendations, so no such line is ever shown here: the card says
// a spray is for the officer to name. A class with no matching page gets no cause (never guessed) and goes to the officer.
import TNAU from '../data/knowledge/tnau_diseases.json' with { type: 'json' };
import { controlFor } from './diseaseControl.js';
import { MODEL_FOR } from './cropModels.js';
import { problemName } from './problems.js';
import { isHealthyClass } from './doctorModel.js';
import { solutionFor } from './cropSolution.js';

// model class -> the TNAU page for that same disease (by its title). Only classes that mean one disease are listed:
// a broad class (potato "fungal", chili "leaf_spot", eggplant "wilt", which may be bacterial or fungal) has no single page.
const TNAU_FOR = {
  rice: { blast: /^Blast$/, brown_spot: /^Brown Spot/, bacterial_leaf_blight: /^Bacterial leaf blight/, tungro: /tungro/i,
          sheath_blight: /^Sheath Blight/, bacterial_leaf_streak: /Leaf Streak/i },
  wheat: { brown_rust: /^Leaf Rust/, black_rust: /^Stem Rust/, yellow_rust: /Stripe Rust/, smut: /Loose Smut/, mildew: /Powdery/ },
  maize: { leaf_blight: /^Leaf Blight/, common_rust: /^Common Rust/ },
  potato: { late_blight: /^Late blight/ },
  tomato: { early_blight: /^Early Blight/, late_blight: /^Late blight/, leaf_curl: /^Leaf curl/,
            septoria_leaf_spot: /^Septoria/, bacterial_spot: /^Bacterial leaf spot/, mosaic_virus: /^Mosaic/ }, // wilt may be Fusarium or bacterial
  eggplant: { leaf_spot: /^Cercospora Leaf Spot/ },
  mango: { anthracnose: /^Anthracnose/, powdery_mildew: /^Powdery/, sooty_mould: /^Sooty/ },
  banana: { sigatoka: /sigatoka/i, panama_wilt: /^Panama/, bract_mosaic_virus: /Bract/ },
};
// classes that are a pest, not a disease: the cause is the animal itself
const PESTS = new Set(['aphid', 'fruit_shoot_borer', 'mite', 'stem_fly', 'hispa', 'leaf_folder', 'dead_heart', 'flea_beetle', 'cutting_weevil', 'gall_midge',
  'insect_pest', 'whitefly', 'pest']);

export const KIND_NAMES = {
  fungus: { bn: 'ছত্রাক', en: 'a fungus' }, oomycete: { bn: 'ছত্রাকের মতো জীবাণু', en: 'a fungus-like organism (water mould)' }, bacterium: { bn: 'ব্যাকটেরিয়া', en: 'a bacterium' }, virus: { bn: 'ভাইরাস', en: 'a virus' },
  phytoplasma: { bn: 'ফাইটোপ্লাজমা', en: 'a phytoplasma' }, alga: { bn: 'শৈবাল', en: 'an alga' },
  pest: { bn: 'পোকা বা মাকড়', en: 'an insect or mite pest' }, nematode: { bn: 'কৃমি', en: 'a nematode (a tiny worm)' },
  soil: { bn: 'পুষ্টি, পানি বা আবহাওয়ার সমস্যা', en: 'a feeding, water or weather problem, not a germ' },
};

// The sort of cause a problem's own name states: a rust is a fungus and a mosaic a virus by definition. A name that states none gives none.
const NAME_SAYS = [['alga', /alga|red_rust/], ['nematode', /nematode|root_knot/], ['virus', /virus|viral|mosaic|crinkle/], ['bacterium', /bacteri|moko/], ['oomycete', /down(e)?y.?mildew|white_rust/],
  ['pest', /mite|spider|(^|_)bug|beetle|insect|caterpillar|holed|weevil|diabrotica|helopeltis|aphid|scale_insect|pest(?!alo)/],
  ['fungus', /rust|mildew|smut|ant(h)?racnose|septoria|alternaria|cercospora|phyllosticta|sigatoka|cordana|pestalotiopsis|fusarium|stemphylium|ascochyta|fung|leaf_mold|gr[ae]y_mold|target_spot|tan_spot|purple_blotch/], ['soil', /deficiency|herbicide/]];
export const kindByName = (id) => NAME_SAYS.find(([, re]) => re.test(String(id).toLowerCase()))?.[0] ?? null;

/** What kind of organism a TNAU page says causes the disease, read from its own words (null when it does not say). */
export function kindOf(e) {
  const all = [e.name, e.pathogen, e.pathogenNote, e.symptoms, e.spread].filter(Boolean).join(' ');
  if (/virus/i.test(`${e.name} ${e.pathogen ?? ''}`)) return 'virus';
  if (/^phyto(phth|pth)ora|^pythium/i.test(e.pathogen ?? '')) return 'oomycete'; // the genus the page names; TNAU misspells one
  if (/phytoplasma/i.test(all)) return 'phytoplasma';
  if (/bacteri/i.test(all)) return 'bacterium';
  if (/\balga/i.test(all)) return 'alga';
  if (/fung|mycel|conidi|spore/i.test(all)) return 'fungus';
  return null;
}

// a sentence that names a chemical, a dose, a variety or a seed treatment is an Indian recommendation: left out
const SPRAY = /spray|dust|drench|dip\b|treat\b|treat the|seed treatment|@|\d\s*(g|kg|ml|l|ppm|%|per cent)\b|\b(wp|ec|sc|wg)\b|mancozeb|carbendazim|copper|sulphur|zineb|metalaxyl|propiconazole|tricyclazole|thiram|captan|streptocycline|insecticide|fungicide|bactericide|pseudomonas|trichoderma|bacillus|variet|\bco\s?\d|\badt\b/i;
const sentences = (t) => String(t ?? '').replace(/\s+/g, ' ').split(/(?<=[.;])\s+|\s{2,}|(?<=[a-z])\s(?=[A-Z][a-z]+\s)/).map((s) => s.trim()).filter((s) => s.length > 12);

/** TNAU's management lines without any spray, dose or variety: the farming steps anyone may take. */
export function safeSteps(text) {
  const all = sentences(text);
  const keep = all.filter((s) => !SPRAY.test(s) && !/\b(of|or|and|with|as)$/i.test(s)).map((s) => s.replace(/^(Cultural methods?|Preventive methods?|Management)\s*:?\s*/i, ''));
  return { steps: keep.slice(0, 5), sprayLeftOut: all.some((s) => SPRAY.test(s)) };
}

/**
 * The card for one model class. `crop` is the farm crop (e.g. 'boro'), `id` the class the model named.
 * Returns null for a healthy leaf. Fields left null mean no fetched page says them (the UI says "ask your officer").
 */
export function diseaseCard(crop, id, { season } = {}) {
  if (!id || isHealthyClass(id)) return null;
  const model = MODEL_FOR[crop] ?? crop;
  const name = problemName(model, id) ?? { bn: id.replace(/_/g, ' '), en: id.replace(/_/g, ' ') };
  const dae = controlFor(model, id, { season }) ?? (name.key ? controlFor(model, name.key, { season }) : null);
  const re = TNAU_FOR[model]?.[id];
  const t = re ? TNAU.entries.find((e) => e.crop === model && re.test(e.name)) : null;
  const pest = PESTS.has(id);
  const guide = solutionFor(model, id); // the government guide's steps, in the app's words (engine/cropSolution.js)
  const sourced = (pest ? 'pest' : t ? kindOf(t) : null) ?? guide?.kind ?? null;
  const kind = sourced ?? (model === 'papaya' && id === 'ring_spot' ? 'virus' : kindByName(id));
  const { steps, sprayLeftOut } = t ? safeSteps(t.management) : { steps: [], sprayLeftOut: false };
  const sources = [
    dae && { name: 'DAE BAMIS (Bangladesh)', url: dae.url, tag: 'RECORD' },
    ...(guide?.sources ?? []).map((x) => ({ name: `${x.name.bn}: ${x.page}`, url: x.url, tag: x.tag })),
    t && { name: `TNAU Agritech Portal (India): ${t.name}`, url: t.moreUrl ?? t.url, tag: 'RECORD' },
  ].filter(Boolean);
  return {
    crop: model, id, name, kind, kindName: kind ? KIND_NAMES[kind] : null,
    agent: t?.pathogen ?? null,                     // the organism's name, as TNAU writes it
    weather: dae?.weather ?? t?.favourable ?? null, // what weather it likes: DAE's words first
    weatherSource: dae?.weather ? 'DAE' : t?.favourable ? 'TNAU' : null,
    dae,                                            // the DAE's own control text (doses as quoted), or null
    steps, sprayLeftOut,                            // TNAU farming steps; sprays and doses left for the officer
    guide,
    sources, complete: Boolean(kind && (dae || guide || steps.length)),
    // with no DAE text, the spray (if any) is the officer's to name; with no cause at all, the whole case is
    officerNeeded: !dae || !sourced, // a cause known only from the problem's name is not a page
  };
}
