// What the Department of Agricultural Extension says to do about a crop disease: the BAMIS রোগ তথ্য pages
// (src/data/knowledge/bamis_diseases.json, `node scripts/fetch/bamis.mjs`). The crop doctor's photo models name a
// disease in English; this maps that name to the DAE entry and returns the page's own words with its URL. Nothing here
// writes advice: if there is no DAE entry, the answer is null and the caller says so. Doses and trade names are DAE's
// text, shown as quoted, and `reviewedBy` stays empty until a person checks the entry against its page.
import BAMIS from '../data/knowledge/bamis_diseases.json' with { type: 'json' };

// photo-model label (lowercase, spaces/underscores folded) -> the DAE disease name on that crop's page. Only names that
// mean the same disease are listed; a broad class such as potato "virus" or "fungi" has no single DAE entry.
const ALIASES = {
  rice: {
    bacterial_leaf_blight: 'ব্যাকটেরিয়াজনিত পোড়া', brown_spot: 'বাদামী দাগ', leaf_blast: 'ব্লাস্ট', blast: 'ব্লাস্ট',
    neck_blast: 'ব্লাস্ট', sheath_blight: 'খোল পোড়া', sheath_rot: 'খোল পচা', bacterial_blight: 'ব্যাকটেরিয়াজনিত পোড়া', tungro: 'টুংরো', false_smut: 'লক্ষীর গু',
    foot_rot: 'গোড়া পচা', bakanae: 'বাকানি',
  },
  wheat: {
    blast: 'ব্লাস্ট', wheat_blast: 'ব্লাস্ট', leaf_rust: 'পাতার মরিচা দাগ', brown_rust: 'পাতার মরিচা দাগ', rust: 'পাতার মরিচা দাগ',
    leaf_blight: 'পাতা ঝলসানো', spot_blotch: 'পাতা ঝলসানো', brown_spot: 'বাদামী দাগ', powdery_mildew: 'পাউডারী মিলডিউ',
    loose_smut: 'আলগা ঝুল', root_rot: 'গোড়া পচা', foot_rot: 'গোড়া পচা',
  },
  maize: { leaf_blight: 'পাতা ঝলসানো', northern_leaf_blight: 'পাতা ঝলসানো', stalk_rot: 'কান্ড পচা', stem_rot: 'কান্ড পচা' },
  jute: { dieback: 'আগা মরা', mosaic: 'পাতায় মোজাইক', stem_soft_rot: 'কান্ড পচাঁ', stem_rot: 'কান্ড পচাঁ', black_band: 'কালো পট্টি' },
  sugarcane: { red_rot: 'লাল পচাঁ', smut: 'স্মার্ট', wilt: 'ঢলে পড়া রোগ' },
  groundnut: { rust: 'পাতায় রাস্ট বা মরিচা রোগ', leaf_spot: 'পাতায় দাগ/.টিক্কা রোগ', tikka: 'পাতায় দাগ/.টিক্কা রোগ' },
  mustard: { alternaria: 'অল্টারনারিয়া লিফ ব্লাইট', alternaria_blight: 'অল্টারনারিয়া লিফ ব্লাইট', alternaria_leaf_blight: 'অল্টারনারিয়া লিফ ব্লাইট', stem_rot: 'কান্ড পচাঁ' },
  potato: {
    late_blight: 'আলুর মড়ক বা নাবি ধ্বসা', phytopthora: 'আলুর মড়ক বা নাবি ধ্বসা', phytophthora: 'আলুর মড়ক বা নাবি ধ্বসা',
    bacterial_wilt: 'ব্যাকটেরিয়া জনিত ঢলে পড়া রোগ', leaf_roll: 'আলুর পাতা মোড়ানো ভাইরাস', fusarium_wilt: 'ফিউজেরিয়াম উইল্ট',
  },
  mungbean: { powdery_mildew: 'পাউডারি মিলডিউ রোগ', yellow_mosaic: 'হলুদ মোজাইক ভাইরাস', cercospora_leaf_spot: 'সারকোস্পরা পাতার দাগ রোগ' },
  lentil: { lentil_rust: 'মরিচা রোগ', rust: 'মরিচা রোগ', stemphylium: 'স্টেমফাইলিয়াম ব্লাইট', stemphylium_blight: 'স্টেমফাইলিয়াম ব্লাইট', wilt: 'ঢলে পড়া রোগ', root_rot: 'গোড়া পচা রোগ' },
};
// crops whose photo model shares a DAE page under another name
const SAME_PAGE = { blackgram: 'mungbean' };
const RICE_SEASONS = new Set(['aus', 'aman', 'boro']);

const fold = (s) => String(s ?? '').toLowerCase().trim().replace(/[\s-]+/g, '_');

/** The DAE entries for a crop; rice takes the season's page when one is given (aus, aman, boro). */
export function entriesFor(crop, { season } = {}) {
  const c = SAME_PAGE[crop] ?? crop;
  const key = c === 'rice' && RICE_SEASONS.has(season) ? `rice_${season}` : c;
  const list = BAMIS.entries.filter((e) => e.crop === key);
  return list.length || key === c ? list : BAMIS.entries.filter((e) => e.crop === c);
}

/**
 * The DAE control advice for a disease the photo model named, or null when DAE has no text entry for it.
 * `label` is the model's class name (any case, spaces or underscores) or the Bangla disease name itself.
 */
export function controlFor(crop, label, { season } = {}) {
  const c = SAME_PAGE[crop] ?? crop;
  const name = ALIASES[c]?.[fold(label)] ?? String(label ?? '').trim().normalize('NFC');
  const e = entriesFor(c, { season }).find((x) => x.name === name);
  if (!e) return null;
  return {
    id: e.id, crop: e.crop, name: e.name, weather: e.weather || null, stage: e.stage || null,
    control: e.control.map((x) => ({ ...x })), url: e.url, reviewedBy: e.reviewedBy ?? null,
    source: 'DAE BAMIS', quoted: true, tags: ['RECORD'],
  };
}

/** Diseases whose page gives only a picture (the advice is in the image), so no text can be quoted. */
export const imageOnly = (crop) => BAMIS.imageOnly.filter((x) => x.crop === crop).map((x) => ({ ...x }));

export const BAMIS_FETCHED = BAMIS.fetched;
