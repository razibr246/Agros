// One answer to "what do I do about this problem?", used by the Crop Doctor card, Chakra (online and offline), the MCP
// tools and the officer's request, so no two agents tell a farmer different things. Pure.
// The steps are farming steps without a spray, from src/data/knowledge/disease_remedies.js (each checked against the
// government guide's page or against BARI's handbook) and, for the guides' wider list, crop_problems.json. Two ways are kept apart:
// `now` (without a medicine) and `medicine` (the kinds of medicine the guide's page names: active ingredients, never a brand or a
// dose; src/data/knowledge/medicines.js says which are never shown). `next` is for the next crop.
import { REMEDIES, BOOK_REMEDIES, STEPS, VIDEOS, GUIDE, HANDBOOK, CHECKED } from '../data/knowledge/disease_remedies.js';
import { ACTIVES, MEDICINE_RULES, CHECKED_MEDICINES } from '../data/knowledge/medicines.js';
import { MODEL_FOR, PHOTO_MODEL_CROPS } from './cropModels.js';
import { isHealthyClass } from './doctorModel.js';
import { problemName, widerOf, widerCrops, widerIds } from './problems.js';

// both sources by crop and class: { guide, book }
const ALL = {};
for (const [crop, g] of Object.entries(REMEDIES)) for (const [id, r] of Object.entries(g.of)) (ALL[crop] ??= {})[id] = { guide: { ...r, cropId: g.cropId } };
for (const [crop, g] of Object.entries(BOOK_REMEDIES)) for (const [id, r] of Object.entries(g)) ((ALL[crop] ??= {})[id] ??= {}).book = r;
// the guides' wider list: a class with no record above takes its steps from there too
for (const crop of widerCrops()) for (const id of widerIds(crop)) ((ALL[crop] ??= {})[id] ??= {}).wide = widerOf(crop, id);
// steps that cannot stand together: what comes from the more carefully checked list (first) wins
const CLASH = [['stop_water', 'morning_water', 'steady_water', 'root_water', 'keep_water', 'flood_field'], ['keep_water', 'stop_water', 'drain_week', 'less_water', 'no_flood'], ['drain_week', 'keep_water', 'flood_field']];
const noClash = (ids) => ids.filter((x, i) => !ids.slice(0, i).some((y) => CLASH.some(([a, ...b]) => (a === y && b.includes(x)) || (a === x && b.includes(y)))));
const FOR_INSECTS = new Set(['water_jet', 'neem', 'soap_water', 'hand_kill', 'hand_net', 'egg_leaves', 'ladybirds']); // a page on a germ names these for the insect that carries it
const stepOf = (id) => ({ id, bn: STEPS[id].bn, en: STEPS[id].en });

// A class whose crop has no page in the guides: the farming steps the guide gives for the same problem on at least LEND_FROM other crops,
// marked as lent. Only steps that hold on any field; never one about standing water, and never a medicine.
const SAME = [['lack', /deficiency/], ['downy', /down(e)?y.?mildew/], ['powdery', /powdery|^mildew$/], ['anthracnose', /ant(h)?racnose/], ['white_rust', /white_rust/], ['rust', /(?<!white_|red_)rust/], ['virus', /virus|viral|mosaic|crinkle|yellow_vein/], ['mite', /mite|spider/],
  ['bacterial', /bacterial?.*(spot|blight|leaf|disease)|angular/], ['wilt', /wilt|moko/], ['root', /(root|foot|stem|soft).*rot|clubroot/], ['sucking', /aphid|jassid|whitefly|scale|thrips|mealybug|(^|_)bug$|helopeltis/],
  ['chewing', /caterpillar|hole|insect|(?<!e)pest(?!alo)|weevil|beetle|diabrotica/], ['spot', /leaf_spot|alternaria|cercospora|phyllosticta|septoria|leaf_mold|target_spot|pestalotiopsis|gr[ae]y_blight|brown_blight|brown_spot|leaf_scars|purple_blotch|stemphylium/]];
const LENDABLE = new Set(['cut_parts', 'pull_plants', 'clean', 'balanced', 'no_urea', 'tools', 'dry_work', 'drainage', 'hand_kill', 'egg_leaves', 'ladybirds', 'water_jet', 'neem', 'soap_water', 'sticky_trap', 'perches', 'light_trap', 'net_cover', 'residue', 'rotate', 'tolerant', 'clean_seed', 'no_own_seed', 'spacing', 'deep_plough', 'scout', 'feed_lack']);
const TREES = new Set(['mango', 'guava', 'lemon', 'carambola', 'hogplum', 'tea']), LEND_FROM = 3; // a tree is not pulled out for a leaf disease
const BY_CROP = { papaya: { ring_spot: 'virus' } }; // papaya ringspot is a virus; sugarcane's is a fungus
const groupOf = (id, crop) => BY_CROP[crop]?.[id] ?? SAME.find(([, re]) => re.test(id))?.[0] ?? null;
const lending = {};
function lentFor(crop, id) {
  const g = groupOf(id, crop);
  if (!g) return null;
  if (!lending[g]) {
    const by = { now: {}, next: {} };
    for (const [c, rs] of Object.entries(ALL)) for (const [k, r] of Object.entries(rs)) if (groupOf(k, c) === g) for (const w of ['now', 'next']) for (const x of [...(r.guide?.[w] ?? []), ...(r.book?.[w] ?? []), ...(r.wide?.[w] ?? [])]) (by[w][x] ??= new Set()).add(c);
    lending[g] = by;
  }
  const pick = (w) => Object.entries(lending[g][w]).filter(([x, cs]) => LENDABLE.has(x) && !(g === 'virus' && x === 'cut_parts') && cs.size - (cs.has(crop) ? 1 : 0) >= LEND_FROM && !(x === 'pull_plants' && TREES.has(crop))).sort((a, b) => b[1].size - a[1].size).slice(0, 4).map(([x]) => x);
  const now = pick('now'), next = pick('next');
  return now.length + next.length ? { now, next } : null;
}

/** { crop, id, name, kind, now, next, sprayWithOfficer, video, source } for a class, or null when no checked page has it. */
export function solutionFor(crop, id) {
  const model = MODEL_FOR[crop] ?? crop, sister = problemName(model, id) && !isHealthyClass(id) ? lentFor(model, id) : null, r = ALL[model]?.[id] ?? (sister && {});
  if (!r) return null;
  const { guide, book, wide } = r, n = problemName(model, id), v = VIDEOS[model]?.[id];
  const own = [...(book?.now ?? []), ...(guide?.now ?? [])], later = [...(guide?.next ?? []), ...(book?.next ?? [])];
  // steps read from other crops' pages of the same problem fill a gap only, and are marked
  const lentNow = (own.length + (wide?.now.length ?? 0)) < 2 ? wide?.sisterNow ?? (own.length + (wide?.now.length ?? 0) ? [] : sister?.now ?? []) : [], lentNext = later.length + (wide?.next.length ?? 0) ? [] : wide?.sisterNext ?? sister?.next ?? [];
  const sort = guide?.kind ?? book?.kind ?? (wide?.kind === 'unknown' ? null : wide?.kind) ?? null, fits = (x) => own.includes(x) || !['bacterium', 'fungus', 'oomycete', 'soil', 'alga'].includes(sort) || !FOR_INSECTS.has(x);
  const now = noClash([...new Set([...own, ...(wide?.now ?? []), ...lentNow])]).filter(fits);
  const next = [...new Set([...later, ...(wide?.next ?? []), ...lentNext])].filter((x) => !now.includes(x));
  const medicine = (wide?.medicine ?? []).map((k) => ({ id: k, bn: ACTIVES[k].bn, en: ACTIVES[k].en, kind: ACTIVES[k].kind }));
  const site = `${GUIDE.url}/crop/${guide?.cropId ?? wide?.cropId}/list`;
  const sources = [
    (guide || (wide && !wide.from)) && { name: GUIDE, page: guide?.page ?? wide.page, url: site, checked: guide ? CHECKED : CHECKED_MEDICINES, tag: 'RECORD' },
    wide?.from && { name: { bn: wide.from.bn, en: wide.from.en }, page: wide.page, url: wide.from.url, checked: CHECKED_MEDICINES, tag: 'RECORD' },
    book && { name: HANDBOOK, page: `${book.title}, পৃষ্ঠা ${book.page}`, url: HANDBOOK.url, checked: CHECKED, tag: 'RECORD' },
    !guide && !wide && !book && { name: GUIDE, page: 'অন্য ফসলের একই রোগ', url: GUIDE.url, checked: CHECKED_MEDICINES, tag: 'RECORD' },
  ].filter(Boolean);
  return {
    crop: model, id, name: { bn: n?.bn ?? guide?.page ?? book?.title ?? wide?.page, en: n?.en ?? id.replace(/_/g, ' ') }, kind: sort,
    now: now.map(stepOf), next: next.map(stepOf), sprayWithOfficer: (guide?.spray ?? wide?.chemical ?? true) || medicine.length > 0, // every handbook entry above also names one
    medicine, medicineRules: medicine.length ? MEDICINE_RULES : [], lent: lentNow.length + lentNext.length > 0,
    video: v ? { title: v.title, by: v.by, seconds: v.seconds, url: `https://www.youtube.com/watch?v=${v.id}` } : null,
    source: sources[0], sources,
  };
}

/**
 * What is safe to do now while it is not known which of several problems it is: the steps that at least two of them share
 * (all of them when there are only one or two). Steps only, no spray.
 */
// what cannot be undone waits for a name: a plant pulled out for the wrong problem is lost (jute photo, 26 Dec 2026)
const NEEDS_NAME = new Set(['pull_plants', 'drain_week']);
export function sharedSteps(crop, ids) {
  const all = [...new Set(ids)].map((id) => solutionFor(crop, id)).filter((s) => s?.now.length);
  if (all.length < 2) return [];
  const count = new Map();
  for (const s of all) for (const st of s.now) count.set(st.id, (count.get(st.id) ?? 0) + 1);
  return [...count].filter(([id, n]) => n >= 2 && !NEEDS_NAME.has(id)).sort((a, b) => b[1] - a[1]).slice(0, 4).map(([id]) => stepOf(id));
}

// farmers spell a name many ways (নাবি ধসা, নাবী ধ্বসা): long and short vowels, ধ্ব/ধ and the nasal sign are folded together
const fold = (s) => String(s ?? '').normalize('NFC').toLowerCase().replace(/ধ্ব/g, 'ধ').replace(/ী/g, 'ি').replace(/ূ/g, 'ু').replace(/ঁ/g, '').replace(/[।,.?!()'"/]/g, ' ').replace(/\s+/g, ' ').trim();
// everyday names for a problem that differ from the guide's title (মড়ক is DAE's own name for potato late blight)
const ALSO = { potato: { late_blight: ['মড়ক', 'নাবি ধসা', 'লেট ব্লাইট'] }, tomato: { late_blight: ['মড়ক', 'নাবি ধসা'], early_blight: ['আগাম ধসা'], leaf_curl: ['পাতা কোঁকড়া'] },
  wheat: { brown_rust: ['মরিচা', 'leaf rust'], leaf_blight: ['পাতা পোড়া'] }, rice: { bacterial_leaf_blight: ['পাতা পোড়া', 'বিএলবি', 'blb'], sheath_blight: ['খোল পোড়া'], dead_heart: ['মাজরা', 'stem borer'], hispa: ['পামরি'], leaf_folder: ['পাতা মোড়া'] },
  eggplant: { fruit_shoot_borer: ['ডগা ছিদ্র', 'ফল ছিদ্র', 'মাজরা'] }, mustard: { aphid: ['জাব পোকা'] } };
const tight = (x) => x.replace(/ /g, ''); // ঢলেপড়া and ঢলে পড়া
/** The problem a person named in words ("ধানের ব্লাস্ট", "late blight"), for one crop; null unless exactly one fits best. */
export function solutionInText(text, crop) {
  const model = MODEL_FOR[crop] ?? crop, group = ALL[model], q = tight(fold(text));
  if (!group || !q) return null;
  const hits = Object.entries(group).map(([id, r]) => {
    const n = problemName(model, id);
    const page = fold(r.guide?.page ?? r.book?.title ?? (r.wide.from ? n?.bn : r.wide.page)).replace(/^\S+\s+/, '').replace(/\s*(রোগ|পোকা)$/, ''); // "ধানের ব্লাস্ট রোগ" -> "ব্লাস্ট"
    const names = [page, fold(n?.bn).replace(/\s*(রোগ|পোকা)$/, ''), fold(n?.en), id.replace(/_/g, ' '), ...(ALSO[model]?.[id] ?? []).map(fold)].map(tight).filter((x) => x.length > 2);
    return { id, len: Math.max(0, ...names.filter((x) => q.includes(x)).map((x) => x.length)) };
  }).filter((h) => h.len).sort((a, b) => b.len - a.len);
  return hits.length && hits[0].len !== hits[1]?.len ? solutionFor(crop, hits[0].id) : null;
}

// the way with a medicine, said with its conditions: the problem checked first, the label's amount, protection, the waiting days
const sayMedicine = (s, lang) => { const names = s.medicine.slice(0, 2).map((m) => m[lang]).join(lang === 'bn' ? ' বা ' : ' or ');
  return lang === 'bn' ? ` ওষুধ লাগলে সরকারি নির্দেশিকায় আছে ${names}। কেনার আগে কৃষি কর্মকর্তা বা ১৬১২৩-এ রোগটা মিলিয়ে নিন। পরিমাণ লেবেল দেখে, মাস্ক ও হাতমোজা পরে; ফসল তোলার আগে লেবেলের দিন পার হতে দিন।`
    : ` If a medicine is needed, the government guide names ${names}. Check the problem with your agriculture officer or 16123 before buying. Follow the label for the amount, wear a mask and gloves, and keep the label's waiting period before harvest.`; };

/** Two or three spoken sentences: the steps, then the medicine the guide names or the officer. Never a dose. */
export function saySolution(s, lang = 'bn') {
  if (!s) return '';
  const lead = s.now.length ? '' : lang === 'bn' ? 'এখন ওষুধ ছাড়া করার মতো ধাপ উৎসে নেই। পরের ফসলের জন্য: ' : 'The sources give no spray-free step for now. For the next crop: ';
  const steps = lead + (s.now.length ? s.now : s.next).slice(0, 3).map((x) => x[lang]).join(' ');
  if (s.medicine?.length) return `${s.name[lang]}: ${steps}${sayMedicine(s, lang)}`;
  return lang === 'bn'
    ? `${s.name.bn}: ${steps}${s.sprayWithOfficer ? ' ওষুধ লাগবে কি না, কোনটা ও কতটুকু, তা কৃষি কর্মকর্তা রোগ দেখে বলবেন।' : ' না কমলে কৃষি কর্মকর্তাকে দেখান।'}`
    : `${s.name.en}: ${steps}${s.sprayWithOfficer ? ' Whether a spray is needed, which and how much is for your agriculture officer to say after seeing it.' : ' If it does not improve, show your agriculture officer.'}`;
}

/** What Chakra is handed when a question names a problem: the checked steps, or null. `crop` is the person's own crop. */
export function solutionForChat(text, crop) {
  const s = solutionInText(text, solvedCropIn(text) ?? crop);
  const brief = (xs) => xs.map(({ bn, en }) => ({ bn, en }));
  return s && { crop: s.crop, problem: s.name, now: brief(s.now), next_season: brief(s.next), medicine_kinds_in_the_guide: s.medicine.map(({ bn, en }) => ({ bn, en })), spray: s.medicine.length ? 'only these kinds may be named, and only with: the officer or 16123 confirms the problem first, the amount is on the label, mask and gloves (মাস্ক ও হাতমোজা), the waiting period before harvest (ফসল তোলার আগে লেবেলের দিন)' : s.sprayWithOfficer ? 'only the officer may name a medicine' : null, source: s.source.page, url: s.source.url,
    note: 'The person named this problem; it has not been confirmed.' };
}

export const solvedProblems = () => Object.entries(ALL).flatMap(([crop, g]) => Object.keys(g).map((id) => ({ crop, id })));

const MAIN = [{ id: 'rice', bn: ['ধান', 'বোরো', 'আমন', 'আউশ'], en: ['rice', 'paddy'] }, { id: 'wheat', bn: ['গম'], en: ['wheat'] },
  { id: 'mustard', bn: ['সরিষা', 'সর্ষে'], en: ['mustard'] }, { id: 'tomato', bn: ['টমেটো'], en: ['tomato', 'tomatoes'] }];
// a crop's name as a whole word with the usual endings: আমের and আমে are mango, আমার is not; মরিচের is chili, মরিচা is rust
const ENDING = '(?:র|ের|ে|েও|তে|য়|টা|টি|গুলো|গাছ|গাছে|গাছের|ক্ষেত|ক্ষেতে|খেতে)?'.normalize('NFC');
const wordIn = (q, w) => new RegExp(`(?:^| )${fold(w)}${ENDING}(?= |$)`, 'u').test(q);
/** The crop a question names, among those with a checked solution, or null. */
export function solvedCropIn(text) {
  const q = fold(text), all = [...MAIN, ...PHOTO_MODEL_CROPS.map((c) => ({ id: c.id, bn: [c.name.bn], en: [c.name.en] }))];
  return all.find((c) => ALL[c.id] && [...c.bn, ...c.en].some((w) => wordIn(q, w)))?.id ?? null;
}
