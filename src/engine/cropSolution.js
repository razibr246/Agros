// One answer to "what do I do about this problem?", used by the Crop Doctor card, Chakra (online and offline), the MCP
// tools and the officer's request, so no two agents tell a farmer different things. Pure.
// The steps are farming steps without a spray, from src/data/knowledge/disease_remedies.js (each checked against the
// government guide's page or against BARI's handbook). A spray is never named here: `sprayWithOfficer` only says the guide has one.
import { REMEDIES, BOOK_REMEDIES, STEPS, VIDEOS, GUIDE, HANDBOOK, CHECKED } from '../data/knowledge/disease_remedies.js';
import { CROP_CLASS_NAMES, MODEL_FOR, PHOTO_MODEL_CROPS } from './cropModels.js';

// both sources by crop and class: { guide, book }
const ALL = {};
for (const [crop, g] of Object.entries(REMEDIES)) for (const [id, r] of Object.entries(g.of)) (ALL[crop] ??= {})[id] = { guide: { ...r, cropId: g.cropId } };
for (const [crop, g] of Object.entries(BOOK_REMEDIES)) for (const [id, r] of Object.entries(g)) ((ALL[crop] ??= {})[id] ??= {}).book = r;
const stepOf = (id) => ({ id, bn: STEPS[id].bn, en: STEPS[id].en });

/** { crop, id, name, kind, now, next, sprayWithOfficer, video, source } for a class, or null when no checked page has it. */
export function solutionFor(crop, id) {
  const model = MODEL_FOR[crop] ?? crop, r = ALL[model]?.[id];
  if (!r) return null;
  const { guide, book } = r, n = CROP_CLASS_NAMES[model]?.[id], v = VIDEOS[model]?.[id];
  const now = [...new Set([...(book?.now ?? []), ...(guide?.now ?? [])])];
  const next = [...new Set([...(guide?.next ?? []), ...(book?.next ?? [])])].filter((x) => !now.includes(x));
  const sources = [
    guide && { name: GUIDE, page: guide.page, url: `${GUIDE.url}/crop/${guide.cropId}/list`, checked: CHECKED, tag: 'RECORD' },
    book && { name: HANDBOOK, page: `${book.title}, পৃষ্ঠা ${book.page}`, url: HANDBOOK.url, checked: CHECKED, tag: 'RECORD' },
  ].filter(Boolean);
  return {
    crop: model, id, name: { bn: n?.bn ?? guide?.page ?? book.title, en: n?.en ?? id.replace(/_/g, ' ') }, kind: guide?.kind ?? book?.kind ?? null,
    now: now.map(stepOf), next: next.map(stepOf), sprayWithOfficer: guide?.spray ?? true, // every handbook entry above also names one
    video: v ? { title: v.title, by: v.by, seconds: v.seconds, url: `https://www.youtube.com/watch?v=${v.id}` } : null,
    source: sources[0], sources,
  };
}

/**
 * What is safe to do now while it is not known which of several problems it is: the steps that at least two of them share
 * (all of them when there are only one or two). Steps only, no spray.
 */
export function sharedSteps(crop, ids) {
  const all = [...new Set(ids)].map((id) => solutionFor(crop, id)).filter((s) => s?.now.length);
  if (all.length < 2) return [];
  const count = new Map();
  for (const s of all) for (const st of s.now) count.set(st.id, (count.get(st.id) ?? 0) + 1);
  return [...count].filter(([, n]) => n >= 2).sort((a, b) => b[1] - a[1]).slice(0, 4).map(([id]) => stepOf(id));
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
    const n = CROP_CLASS_NAMES[model]?.[id];
    const page = fold(r.guide?.page ?? r.book.title).replace(/^\S+\s+/, '').replace(/\s*(রোগ|পোকা)$/, ''); // "ধানের ব্লাস্ট রোগ" -> "ব্লাস্ট"
    const names = [page, fold(n?.bn).replace(/\s*(রোগ|পোকা)$/, ''), fold(n?.en), id.replace(/_/g, ' '), ...(ALSO[model]?.[id] ?? []).map(fold)].map(tight).filter((x) => x.length > 2);
    return { id, len: Math.max(0, ...names.filter((x) => q.includes(x)).map((x) => x.length)) };
  }).filter((h) => h.len).sort((a, b) => b.len - a.len);
  return hits.length && hits[0].len !== hits[1]?.len ? solutionFor(crop, hits[0].id) : null;
}

/** Two or three spoken sentences: the steps, then the officer. Never a spray. */
export function saySolution(s, lang = 'bn') {
  if (!s) return '';
  const lead = s.now.length ? '' : lang === 'bn' ? 'এখন ওষুধ ছাড়া করার মতো ধাপ উৎসে নেই। পরের ফসলের জন্য: ' : 'The sources give no spray-free step for now. For the next crop: ';
  const steps = lead + (s.now.length ? s.now : s.next).slice(0, 3).map((x) => x[lang]).join(' ');
  return lang === 'bn'
    ? `${s.name.bn}: ${steps}${s.sprayWithOfficer ? ' ওষুধ লাগবে কি না, কোনটা ও কতটুকু, তা কৃষি কর্মকর্তা রোগ দেখে বলবেন।' : ' না কমলে কৃষি কর্মকর্তাকে দেখান।'}`
    : `${s.name.en}: ${steps}${s.sprayWithOfficer ? ' Whether a spray is needed, which and how much is for your agriculture officer to say after seeing it.' : ' If it does not improve, show your agriculture officer.'}`;
}

/** What Chakra is handed when a question names a problem: the checked steps, or null. `crop` is the person's own crop. */
export function solutionForChat(text, crop) {
  const s = solutionInText(text, solvedCropIn(text) ?? crop);
  const brief = (xs) => xs.map(({ bn, en }) => ({ bn, en }));
  return s && { crop: s.crop, problem: s.name, now: brief(s.now), next_season: brief(s.next), spray: s.sprayWithOfficer ? 'only the agriculture officer names one' : null, source: s.source.page, url: s.source.url,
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
