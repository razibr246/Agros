// What the Department of Agricultural Extension says to do about a crop disease or pest: the BAMIS রোগ তথ্য and বালাই
// তথ্য pages (src/data/knowledge/bamis_diseases.json and bamis_pests.json, `node scripts/fetch/bamis.mjs`). The crop doctor's photo models name a
// disease in English; this maps that name to the DAE entry and returns the page's own words with its URL. Nothing here
// writes advice: if there is no DAE entry, the answer is null and the caller says so. Doses and trade names are DAE's
// text, shown as quoted, and `reviewedBy` stays empty until a person checks the entry against its page.
import DISEASES from '../data/knowledge/bamis_diseases.json' with { type: 'json' };
import PESTS from '../data/knowledge/bamis_pests.json' with { type: 'json' };

const ALL = [...DISEASES.entries.map((e) => ({ ...e, kind: 'disease' })), ...PESTS.entries.map((e) => ({ ...e, kind: 'pest' }))];
const IMAGE_ONLY = [...DISEASES.imageOnly, ...PESTS.imageOnly];

// photo-model label (lowercase, spaces/underscores folded) -> the DAE disease name on that crop's page. Only names that
// mean the same disease are listed; a broad class such as potato "virus" or "fungi" has no single DAE entry.
const ALIASES = {
  rice: {
    bph: 'বাদামী গাছফড়িং', brown_planthopper: 'বাদামী গাছফড়িং', white_backed_planthopper: 'সাদা-পিঠ গাছফড়িং', stem_borer: 'হলুদ মাজরা পোকা', yellow_stem_borer: 'হলুদ মাজরা পোকা', rice_bug: 'গান্ধি পোকা', leaf_folder: 'পাতামোড়ানো পোকা', hispa: 'পামরী পোকা', gall_midge: 'নলিমাছি বা গলমাছি', case_worm: 'চুঙ্গি পোকা', grasshopper: 'ঘাসফড়িং', mealybug: 'ছাতরা পোকা', ear_cutting_caterpillar: 'শীষ কাটা লেদা পোকা', rodent: 'ইদুর', rat: 'ইদুর',
    bacterial_leaf_blight: 'ব্যাকটেরিয়াজনিত পোড়া', brown_spot: 'বাদামী দাগ', leaf_blast: 'ব্লাস্ট', blast: 'ব্লাস্ট',
    neck_blast: 'ব্লাস্ট', sheath_blight: 'খোল পোড়া', sheath_rot: 'খোল পচা', bacterial_blight: 'ব্যাকটেরিয়াজনিত পোড়া', tungro: 'টুংরো', false_smut: 'লক্ষীর গু',
    foot_rot: 'গোড়া পচা', bakanae: 'বাকানি',
    // the insect model's IP102 names for the same pests
    whitebacked_planthopper: 'সাদা-পিঠ গাছফড়িং', rice_gall_midge: 'নলিমাছি বা গলমাছি', rice_leaf_roller: 'পাতামোড়ানো পোকা',
    green_leafhopper: 'সবুজ ঘাস ফড়িং',
  },
  wheat: {
    aphid: 'এফিড বা জাব পোকা', rodent: 'ইদুর', rat: 'ইদুর', stem_borer: 'মাজরা পোকা',
    blast: 'ব্লাস্ট', wheat_blast: 'ব্লাস্ট', leaf_rust: 'পাতার মরিচা দাগ', brown_rust: 'পাতার মরিচা দাগ', rust: 'পাতার মরিচা দাগ',
    leaf_blight: 'পাতা ঝলসানো', spot_blotch: 'পাতা ঝলসানো', brown_spot: 'বাদামী দাগ', powdery_mildew: 'পাউডারী মিলডিউ',
    loose_smut: 'আলগা ঝুল', mildew: 'পাউডারী মিলডিউ', root_rot: 'গোড়া পচা', foot_rot: 'গোড়া পচা',
  },
  maize: {
    fall_armyworm: 'ফল আর্মি ওয়ার্ম', cutworm: 'কালো কাটুই পোকা', jassid: 'জেসিড', leafhopper: 'পাতা ফড়িং', leaf_blight: 'পাতা ঝলসানো', northern_leaf_blight: 'পাতা ঝলসানো', stalk_rot: 'কান্ড পচা', stem_rot: 'কান্ড পচা' },
  jute: {
    hairy_caterpillar: 'বিছা পোকা', yellow_mite: 'পাটের হলুদ মাকড়', semilooper: 'পাটের ঘোড়া পোকা', cricket: 'উড়চূংগা', dieback: 'আগা মরা', mosaic: 'পাতায় মোজাইক', stem_soft_rot: 'কান্ড পচাঁ', stem_rot: 'কান্ড পচাঁ', black_band: 'কালো পট্টি' },
  sugarcane: {
    termite: 'উইপোকা', top_shoot_borer: 'ডগা মাজরা পোকা', stem_borer: 'আখের মাজরা পোকা', red_rot: 'লাল পচাঁ', smut: 'স্মার্ট', wilt: 'ঢলে পড়া রোগ' },
  groundnut: {
    termite: 'উইপোকা', jassid: 'জ্যাসিড/পাতা শোষক পোকা', thrips: 'থ্রিপস্', hairy_caterpillar: 'বিছা পোকা', rust: 'পাতায় রাস্ট বা মরিচা রোগ', leaf_spot: 'পাতায় দাগ/.টিক্কা রোগ', tikka: 'পাতায় দাগ/.টিক্কা রোগ' },
  mustard: {
    aphid: 'জাব পোকা', cutworm: 'কাটুই পোকা', alternaria: 'অল্টারনারিয়া লিফ ব্লাইট', alternaria_blight: 'অল্টারনারিয়া লিফ ব্লাইট', alternaria_leaf_blight: 'অল্টারনারিয়া লিফ ব্লাইট', stem_rot: 'কান্ড পচাঁ' },
  potato: {
    cutworm: 'কাটুই পোকা', tuber_moth: 'আলুর সুতলী পোকা', termite: 'উইপোকা',
    late_blight: 'আলুর মড়ক বা নাবি ধ্বসা', phytopthora: 'আলুর মড়ক বা নাবি ধ্বসা', phytophthora: 'আলুর মড়ক বা নাবি ধ্বসা',
    bacterial_wilt: 'ব্যাকটেরিয়া জনিত ঢলে পড়া রোগ', leaf_roll: 'আলুর পাতা মোড়ানো ভাইরাস', fusarium_wilt: 'ফিউজেরিয়াম উইল্ট',
  },
  mungbean: {
    aphid: 'জাব পোকা', thrips: 'থ্রিপস', pod_borer: 'ফল ছিদ্রকারী পোকা', hairy_caterpillar: 'বিছা পোকা', flea_beetle: 'ফ্লি বিটল', powdery_mildew: 'পাউডারি মিলডিউ রোগ', yellow_mosaic: 'হলুদ মোজাইক ভাইরাস', cercospora_leaf_spot: 'সারকোস্পরা পাতার দাগ রোগ' },
  lentil: {
    aphid: 'মশুরের জাব পোকা', pod_borer: 'ফল ছিদ্রকারী পোকা', lentil_rust: 'মরিচা রোগ', rust: 'মরিচা রোগ', stemphylium: 'স্টেমফাইলিয়াম ব্লাইট', stemphylium_blight: 'স্টেমফাইলিয়াম ব্লাইট', wilt: 'ঢলে পড়া রোগ', root_rot: 'গোড়া পচা রোগ' },
};
// crops whose photo model shares a DAE page under another name
const SAME_PAGE = { blackgram: 'mungbean' };
const RICE_SEASONS = new Set(['aus', 'aman', 'boro']);

const fold = (s) => String(s ?? '').toLowerCase().trim().replace(/[\s-]+/g, '_');

/** The DAE entries (diseases and pests) for a crop; rice takes the season's page when one is given (aus, aman, boro). */
export function entriesFor(crop, { season } = {}) {
  const c = SAME_PAGE[crop] ?? crop;
  const key = c === 'rice' && RICE_SEASONS.has(season) ? `rice_${season}` : c;
  const list = ALL.filter((e) => e.crop === key);
  return list.length || key === c ? list : ALL.filter((e) => e.crop === c);
}

/**
 * The DAE control advice for a disease the photo model named, or null when DAE has no text entry for it.
 * `label` is the model's class name (any case, spaces or underscores) or the Bangla disease name itself.
 */
export function controlFor(crop, label, { season } = {}) {
  const c = SAME_PAGE[crop] ?? crop;
  const name = ALIASES[c]?.[fold(label)] ?? String(label ?? '').trim().normalize('NFC');
  // the season's page first; a pest only the general rice page lists (rats, mealybug) is found there
  const e = entriesFor(c, { season }).find((x) => x.name === name) ?? ALL.find((x) => x.crop === c && x.name === name);
  if (!e) return null;
  return {
    id: e.id, kind: e.kind, crop: e.crop, name: e.name, weather: e.weather || null, stage: e.stage || null,
    control: e.control.map((x) => ({ ...x })), url: e.url, reviewedBy: e.reviewedBy ?? null,
    source: 'DAE BAMIS', quoted: true, tags: ['RECORD'],
  };
}

/** The English names the app's models and symptom list use for a DAE entry (for search), e.g. ['bph', 'brown_planthopper']. */
export function englishNames(crop, bn) {
  const c = String(crop).replace(/_(aus|aman|boro|kharif1)$/, '');
  return Object.entries(ALIASES[c] ?? {}).filter(([, v]) => v === bn).map(([k]) => k);
}

/** Every DAE entry with text, diseases then pests. */
export const allEntries = () => ALL.map((e) => ({ ...e }));

/** Diseases whose page gives only a picture (the advice is in the image), so no text can be quoted. */
export const imageOnly = (crop) => IMAGE_ONLY.filter((x) => x.crop === crop).map((x) => ({ ...x }));

export const BAMIS_FETCHED = DISEASES.fetched;
