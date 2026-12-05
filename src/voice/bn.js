// Small, dependency-free helpers for the voice brain. Pure functions, no browser APIs, so the same file
// runs in the app, in Node tests, and (copied by `npm run sync:voice`) inside services/voice-agent.

const BN = '০১২৩৪৫৬৭৮৯';
export const bnDigits = (s) => String(s).replace(/[0-9]/g, (d) => BN[d]);
export const enDigits = (s) => String(s).replace(/[০-৯]/g, (d) => String(BN.indexOf(d)));

export const DIALECTS = ['dhaka', 'sylheti', 'rangpuri', 'barishal', 'chittagonian'];

export const DIALECT_META = {
  dhaka: { bn: 'প্রমিত / ঢাকা', en: 'Standard Dhaka' },
  sylheti: { bn: 'সিলেটি', en: 'Sylheti' },
  rangpuri: { bn: 'রংপুরী', en: 'Rangpuri' },
  barishal: { bn: 'বরিশালী', en: 'Barishal' },
  chittagonian: { bn: 'চাটগাঁইয়া', en: 'Chittagonian' },
};

// Regional dialect lexicon maps (NFC Bangla) to standard Bangla stems for intent, symptom, and RAG matching.
// Ordered from longer/specific phrases to shorter tokens so regional morphology resolves cleanly.
export const DIALECT_REPLACEMENTS = [
  // Sylheti (সিলেটি)
  ['পানি দেওন লাগবো', 'পানি দেওয়া লাগবে'],
  ['ফানি দেওন লাগবো', 'পানি দেওয়া লাগবে'],
  ['হানি দেওন লাগবো', 'পানি দেওয়া লাগবে'],
  ['খিতা করমু', 'কী করব'],
  ['কিতা করমু', 'কী করব'],
  ['খিতা লাগামু', 'কী লাগাব'],
  ['কিতা লাগামু', 'কী লাগাব'],
  ['আইজকু', 'আজ'],
  ['খাইলকু', 'কাল'],
  ['হকল', 'সব'],
  ['আফনে', 'আপনি'],
  ['বেমার', 'রোগ'],
  ['বিমার', 'রোগ'],
  ['ফানি', 'পানি'],
  ['হানি', 'পানি'],
  ['ফোকা', 'পোকা'],
  ['খত', 'কত'],
  ['খবে', 'কবে'],
  ['বালা', 'ভালো'],
  ['ভালা', 'ভালো'],
  ['হুকা', 'শুকনো'],
  ['শুকনা', 'শুকনো'],
  ['চাউল', 'চাল'],
  ['ক্ষেত', 'জমি'],
  ['খেত', 'জমি'],
  ['খিতা', 'কী'],
  ['কিতা', 'কী'],
  ['খরমু', 'করব'],
  ['অইব', 'হবে'],
  ['ধানর', 'ধানের'],

  // Rangpuri (রংপুরী)
  ['ক্যাংকা', 'কেমন'],
  ['কেংকা', 'কীভাবে'],
  ['হামার', 'আমার'],
  ['হামরা', 'আমরা'],
  ['কোনঠে', 'কোথায়'],
  ['কোনটে', 'কোথায়'],
  ['নাগবে', 'লাগবে'],
  ['নাইগবে', 'লাগবে'],
  ['খররা', 'খরা'],
  ['বিস্টি', 'বৃষ্টি'],
  ['বিষ্টি', 'বৃষ্টি'],
  ['কিবা', 'কী'],
  ['কীবা', 'কী'],
  ['করিম', 'করব'],
  ['দিম', 'দেব'],
  ['খাম', 'খাব'],
  ['নিম', 'নেব'],
  ['যাম', 'যাব'],
  ['আবাদ', 'চাষ'],
  ['মইরা', 'মরে'],

  // Barishal (বরিশালী)
  ['আইজগা', 'আজ'],
  ['কাইলগা', 'কাল'],
  ['মোগো', 'আমার'],
  ['তোগো', 'তোমার'],
  ['হুইন্না', 'শুনে'],
  ['শুইনা', 'শুনে'],
  ['গেসে', 'গেছে'],
  ['আইসে', 'এসেছে'],
  ['কিয়া', 'কী'],
  ['কিয়া', 'কী'],
  ['কেমুন', 'কেমন'],
  ['তলাইছে', 'বন্যা'],
  ['হুদাইয়া', 'শুকিয়ে'],
  ['হুদাইয়া', 'শুকিয়ে'],
  ['শুকাইয়া', 'শুকিয়ে'],
  ['শুকাইয়া', 'শুকিয়ে'],
  ['নাইলে', 'না হলে'],
  ['মোরা', 'আমরা'],
  ['মোর', 'আমার'],
  ['পোকে', 'পোকা'],
  ['পোকায়', 'পোকা'],
  ['পোকায়', 'পোকা'],

  // Chittagonian (চাটগাঁইয়া)
  ['আইজ্জা', 'আজ'],
  ['হাইল্লা', 'কাল'],
  ['কাইল্লা', 'কাল'],
  ['অঁনে', 'আপনি'],
  ['অনে', 'আপনি'],
  ['আঁর', 'আমার'],
  ['আঁই', 'আমি'],
  ['গইজ্জুম', 'করব'],
  ['দিম্মু', 'দেব'],
  ['লইজ্জুম', 'নেব'],
  ['কইদ্দে', 'করেছে'],
  ['গইজ্জে', 'করেছে'],
  ['হদ্দে', 'বলেছে'],
  ['হইয়্যু', 'হয়েছে'],
  ['হইয়্যু', 'হয়েছে'],
  ['জমিনত', 'জমিতে'],
  ['ক্ষেতত', 'জমিতে'],
  ['মাটিত', 'মাটিতে'],
  ['বইন্যা', 'বন্যা'],
  ['হোইন', 'কোন'],
  ['হোন', 'কোন'],
  ['হতা', 'কথা'],
  ['হতো', 'কত'],
  ['কিঅ', 'কী'],
  ['কিয়ো', 'কী'],
  ['কিয়ো', 'কী'],
  ['কেঁঅ', 'কেন'],
  ['অইবো', 'হবে'],
  ['পোঅ', 'পোকা'],
  ['পোআ', 'পোকা'],

  // Standard Dhaka / Central & common colloquial Bangla
  ['আইজকা', 'আজ'],
  ['আইজ', 'আজ'],
  ['কাইলকা', 'কাল'],
  ['কাইল', 'কাল'],
  ['আমাগো', 'আমার'],
  ['তোমাগো', 'তোমার'],
  ['কইরা', 'করে'],
  ['দিয়া', 'দিয়ে'],
  ['দিয়া', 'দিয়ে'],
  ['নিয়া', 'নিয়ে'],
  ['নিয়া', 'নিয়ে'],
  ['হইয়া', 'হয়ে'],
  ['হইয়া', 'হয়ে'],
  ['যাইয়া', 'গিয়ে'],
  ['যাইয়া', 'গিয়ে'],
  ['হইব', 'হবে'],
  ['হইবো', 'হবে'],
  ['হবনি', 'হবে'],
  ['ক্যান', 'কেন'],
  ['কেনে', 'কেন'],
  ['কোনডা', 'কোনটা'],
  ['দিমু', 'দেব'],
  ['করুম', 'করব'],
  ['করমু', 'করব'],
  ['যামু', 'যাব'],
  ['খামু', 'খাব'],
  ['লাগামু', 'লাগাব'],
  ['বুনমু', 'বুনব'],
  ['কাটমু', 'কাটব'],
  ['বেচমু', 'বেচব'],
  ['বেচুম', 'বেচব'],
  ['চালামু', 'চালাব'],
  ['আইছে', 'এসেছে'],
  ['দেওন', 'দেওয়া'],
  ['লাগবো', 'লাগবে'],
];

const DIALECT_MARKERS = {
  sylheti: ['খিতা', 'কিতা', 'আফনে', 'হানি', 'ফানি', 'ফোকা', 'আইজকু', 'খাইলকু', 'হকল', 'বালা', 'বেমার', 'খত', 'খবে', 'খরমু'],
  rangpuri: ['ক্যাংকা', 'কেংকা', 'হামার', 'হামরা', 'কোনঠে', 'কোনটে', 'নাগবে', 'নাইগবে', 'কিবা', 'কীবা', 'খররা', 'করিম', 'দিম'],
  barishal: ['মোগো', 'তোগো', 'আইজগা', 'কাইলগা', 'হুইন্না', 'গেসে', 'আইসে', 'কিয়া', 'কিয়া', 'কেমুন', 'তলাইছে', 'হুদাইয়া', 'মোর'],
  chittagonian: ['আইজ্জা', 'হাইল্লা', 'অঁনে', 'আঁর', 'আঁই', 'গইজ্জুম', 'দিম্মু', 'লইজ্জুম', 'জমিনত', 'মাটিত', 'বইন্যা', 'হোইন', 'হতো', 'কিঅ', 'কেঁঅ', 'পোঅ', 'পোআ'],
  dhaka: ['আইজকা', 'কাইলকা', 'আমাগো', 'দিমু', 'করুম', 'লাগামু', 'কইরা', 'কোনডা', 'হইব', 'আইছে'],
};

// Detect likely regional Bangladeshi Bangla dialect from raw Bangla text.
export function detectDialect(text = '') {
  const s = String(text ?? '').normalize('NFC').trim();
  if (!s) return { dialect: 'dhaka', confidence: 0, markers: [] };
  const words = s.split(/[\s।,.!?;:"'“”‘’()\[\]{}\-–—_/\\]+/).filter(Boolean);
  const scores = {};
  const matched = {};
  for (const d of DIALECTS) {
    const hits = DIALECT_MARKERS[d].filter((m) => words.some((w) => w === m || w.startsWith(m)));
    scores[d] = hits.length;
    matched[d] = hits;
  }
  // Specific regional dialects (Sylheti, Rangpuri, Barishal, Chittagonian) take precedence over generic Dhaka markers.
  const regionalOrder = ['sylheti', 'rangpuri', 'barishal', 'chittagonian'];
  let best = 'dhaka';
  let bestScore = 0;
  for (const d of regionalOrder) {
    if (scores[d] > bestScore) { best = d; bestScore = scores[d]; }
  }
  if (bestScore === 0 && scores.dhaka > 0) {
    best = 'dhaka';
    bestScore = scores.dhaka;
  }
  return {
    dialect: best,
    confidence: bestScore === 0 ? 0.5 : Math.min(1, 0.55 + bestScore * 0.15),
    markers: matched[best] ?? [],
  };
}

// Normalize regional Bangladeshi Bangla forms (Dhaka, Sylheti, Rangpuri, Barishal, Chittagonian) into standard Bangla.
// Preserves digits and keeps non-dialect words untouched so fold() and existing exact matches remain compatible.
export function normalizeDialect(text = '', dialectHint = null) {
  let s = String(text ?? '').normalize('NFC');
  if (!s.trim()) return s;
  for (const [src, dst] of DIALECT_REPLACEMENTS) {
    if (s.includes(src)) {
      s = s.split(src).join(dst);
    }
  }
  return dialectHint && DIALECTS.includes(dialectHint) ? s : s;
}

// Speech recognisers return Bangla in more than one Unicode spelling (য় as one letter or two, ZWJ/ZWNJ noise,
// punctuation, Bangla vs. Western digits). `fold` makes a transcript and a keyword comparable.
export const fold = (s) =>
  enDigits(String(s ?? ''))
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u200c\u200d]/g, '')
    .replace(/[।,.!?;:"'“”‘’()\[\]{}\-–—_/\\]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

export const foldAll = (list) => list.map(fold);

// Longest keyword found in `text` (already folded); 0 when none matches.
// Very short keywords (3 characters or fewer, e.g. "দাম", "গম", "সার") must start a word, otherwise "বাদামি" would
// match "দাম" (price) and "আগমন" would match "গম" (wheat). Longer keywords match anywhere, so suffixes still work
// ("টমেটোর", "সেচের").
const startsWord = (text, k) => text.startsWith(k) || text.includes(` ${k}`);
export function bestHit(text, folded) {
  let best = 0;
  for (const k of folded) {
    if (!k || k.length <= best) continue;
    if (k.length <= 3 ? startsWord(text, k) : text.includes(k)) best = k.length;
  }
  return best;
}
export const hasAny = (text, folded) => bestHit(text, folded) > 0;
export const tokens = (text) => text.split(' ').filter(Boolean);

// Pick the language of a reply. `T(bn, en)` is the same idea as the app's own T().
export const makeT = (lang) => (bn, en) => (lang === 'bn' ? bn : en);

// "১, ২ ও ৩" / "1, 2 and 3"
export function joinList(items, lang) {
  const a = items.filter(Boolean);
  if (a.length <= 1) return a.join('');
  const last = a[a.length - 1];
  return `${a.slice(0, -1).join(', ')} ${lang === 'bn' ? 'ও' : 'and'} ${last}`;
}

export const num = (n, lang, dp = 0) => {
  if (n === null || n === undefined || Number.isNaN(n)) return '–';
  const s = Number(n).toLocaleString('en-US', { maximumFractionDigits: dp, minimumFractionDigits: 0 });
  return lang === 'bn' ? bnDigits(s) : s;
};

// A spoken line must never carry markdown, bullets or stray symbols into a text-to-speech engine.
export const speakable = (s) =>
  String(s ?? '')
    .replace(/[*_#`>|~]/g, '')
    .replace(/^\s*[-•·]\s+/gm, '')
    .replace(/\s*\n+\s*/g, '। ')
    .replace(/।\s*।/g, '।')
    .replace(/\s{2,}/g, ' ')
    .trim();
