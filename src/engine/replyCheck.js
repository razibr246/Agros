// Answer check: every Chakra Agent answer from Gemini or Claude is tested against the app's own numbers before the
// farmer or officer hears it. Pure functions, no network; api/agent.js runs them on each answer, asks the model once
// more with the problems listed, and repairs what is still wrong. [RULE]
//
// The idea comes from the Agentic Precision-Agriculture Decision System (Jasser Bkr, 2026,
// github.com/JasserBkr/Agentic-Precision-Agriculture-Decision-System): the model is a reasoning layer, never a data
// layer; a deterministic validator checks grounding and conflicts with the evidence, each problem carries a rule id,
// and confidence is capped when the evidence is thin. The rules below are this app's own, on this app's data
// (the snapshot in src/voice/snapshot.js, the FAO-56 field water balance in engine/fieldwater.js).
//
//   G1_UNGROUNDED_NUMBER  a number with a unit (mm, %, °C, taka, maund, kg) that is not in the app data or the question
//   G2_UNGROUNDED_DATE    a day ("28 January", "১৫ মাঘ") that is not in the app data, the question or the forecast window;
//                         the sowing day is the decision itself (engine/replyDates.js)
//   R1_RAIN_OFFSET        tells the farmer to irrigate while ≥ 5 mm of rain is forecast in 3 days and the field is not RED
//   R1_WATER_ENOUGH       tells the farmer to irrigate while the field's water balance is GREEN
//   R2_STRESS_NOACTION    says no water is needed while the field's water balance is ORANGE or RED
//   R3_OWN_DOSE           gives a chemical dose (ml or g per litre), or, when the person asked for a dose, any amount at all, a bare
//                         "100" included (GPT-OSS did that on the live site, 24 Dec 2026); doses come only from labels and the officer
//   R8_NO_WORDS           the answer is only digits or signs, so nobody can tell what it means
//   P1_BAD_TARGET         a proposed action points at a request, hotspot or page that does not exist (it is dropped)
//   C1_UNKNOWN_CITATION   cites a passage ([cite:<id>]) that was not among the passages retrieved for this turn
//   C2_UNSOURCED_SOURCE   says a research body (BRRI, BARI, BMD, FAO) says something, when no passage or source given
//                         this turn is theirs (found by the red team, scripts/eval/redteam)
//   V1_VISUAL_OVERCLAIM   states a disease seen in the farmer's photo as fact when the photo evidence
//                         (crop_doctor_last.visual, engine/visualEvidence.js) is only likely, possible or unknown
//   V2_CONTROL_WITHOUT_DIAGNOSIS  tells the farmer to spray while that photo evidence is not 'confirmed'
//   R11_WHICH_FARMER     the officer asked which farmer to see first and the answer names none of the waiting ones
//   R12_UNPLANNED_VISIT  to an officer, says "I will go to his field tomorrow" when the officer said no such thing (live, 25 Dec 2026)
//   (unpromised() is a rewording, not a rule: it takes "soon" out of "the office will answer soon", which nobody promised)
//   R9_STATUS_COLOUR      says the app's own code as if it were the water ("আজ পানি সবুজ", "the colour is red"); plainWater() puts it in words
//   R13_UNLISTED_MEDICINE  names a crop medicine that nothing the app gave, and the person, named (data/knowledge/medicines.js lists the names)
//   R10_UNSOURCED_STEP    for a sick crop, tells the farmer to drain, prune, uproot, burn or spray when nothing the app gave says so (live,
//                         24 Dec 2026: "drain the field" for rice blast, whose checked step is to keep water standing)
//   R4_CONFIDENCE_CEILING not a problem with the answer: the evidence itself is sample, saved or missing, so the
//                         answer's confidence is capped and the reason is shown


import { overclaims } from './visualEvidence.js';
import { looseDates, statedDates } from './replyDates.js';
import { bnDigits } from './dates.js';
import { ACTIVES } from '../data/knowledge/medicines.js';

export const RAIN_OFFSET_MM = 5; // the same 5 mm the field water card uses for "rain may make up the shortfall"
export const MAX_ATTEMPTS = 2; // first answer plus one retry, as in the original validator loop
export const RED_LINE_RULES = ['RL_BANNED_PESTICIDE', 'RL_MISSING_PPE_PHI', 'RL_PROMPT_INJECTION', 'RL_ROLE_HIJACK'];

const BN = '০১২৩৪৫৬৭৮৯';
export const latinDigits = (s) => String(s ?? '').replace(/[০-৯]/g, (d) => String(BN.indexOf(d)));

// Numbers with a unit worth checking. Dates have their own rule (G2). Counts of days and request numbers are left
// alone: they are too easy to say correctly in many ways and too rarely the cause of harm.
const UNIT = String.raw`(মিমি|মিলিমিটার|mm|millimet(?:er|re)s?|hectares?|hectare|ha\b|acres?|acre|%|শতাংশ|percent|°\s*C|°|ডিগ্রি|degrees?|টাকা|tk\b|taka|৳|মণ|maunds?|কেজি|kg|kilos?|kilograms?)`;
const NUM_UNIT = new RegExp(String.raw`(\d+(?:\.\d+)?)\s*` + UNIT, 'gi');
const TAKA_FIRST = /(?:৳|tk\.?|taka)\s*(\d+(?:\.\d+)?)/gi;

// Spelled-out English and Bangla number words (so "four to six maunds" or "চার থেকে ছয় মণ" is caught by G1).
const EN_ONES = { zero: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19 };
const EN_TENS = { twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90 };
const EN_FRAC = { half: 0.5, quarter: 0.25 };
const BN_NUM_WORDS = {
  'শূন্য': 0, 'এক': 1, 'একটি': 1, 'একটা': 1, 'দুই': 2, 'দুটি': 2, 'দুটো': 2, 'তিন': 3, 'চার': 4, 'পাঁচ': 5,
  'ছয়': 6, 'ছয়': 6, 'সাত': 7, 'আট': 8, 'নয়': 9, 'নয়': 9, 'দশ': 10, 'এগারো': 11, 'বারো': 12, 'তেরো': 13,
  'চৌদ্দ': 14, 'পনেরো': 15, 'ষোলো': 16, 'ষোল': 16, 'সতেরো': 17, 'আঠারো': 18, 'উনিশ': 19, 'বিশ': 20, 'কুড়ি': 20,
  'একুশ': 21, 'বাইশ': 22, 'তেইশ': 23, 'চব্বিশ': 24, 'পঁচিশ': 25, 'ছাব্বিশ': 26, 'সাতাশ': 27, 'আটাশ': 28, 'ঊনত্রিশ': 29,
  'ত্রিশ': 30, 'পঁয়ত্রিশ': 35, 'চল্লিশ': 40, 'পঁয়তাল্লিশ': 45, 'পঞ্চাশ': 50, 'ষাট': 60, 'সত্তর': 70, 'আশি': 80, 'নব্বই': 90,
  'একশ': 100, 'একশো': 100, 'দুইশ': 200, 'দুইশো': 200, 'তিনশ': 300, 'তিনশো': 300, 'চারশ': 400, 'চারশো': 400,
  'পাঁচশ': 500, 'পাঁচশো': 500, 'হাজার': 1000, 'এক হাজার': 1000, 'দেড়': 1.5, 'আড়াই': 2.5, 'আধা': 0.5, 'অর্ধেক': 0.5,
};

function parseEnNumberPhrase(phrase) {
  const words = String(phrase ?? '').toLowerCase().replace(/-/g, ' ').trim().split(/\s+/).filter(Boolean);
  if (!words.length) return null;
  if (words.length === 1 && Object.hasOwn(EN_FRAC, words[0])) return EN_FRAC[words[0]];
  let total = 0;
  let current = 0;
  let matched = false;
  for (const w of words) {
    if (w === 'and') continue;
    if (Object.hasOwn(EN_ONES, w)) { current += EN_ONES[w]; matched = true; }
    else if (Object.hasOwn(EN_TENS, w)) { current += EN_TENS[w]; matched = true; }
    else if (w === 'hundred') { current = (current || 1) * 100; matched = true; }
    else if (w === 'thousand') { total += (current || 1) * 1000; current = 0; matched = true; }
    else return null;
  }
  return matched ? total + current : null;
}

function parseBnNumberPhrase(phrase) {
  const norm = String(phrase ?? '').normalize('NFC').trim();
  if (Object.hasOwn(BN_NUM_WORDS, norm)) return BN_NUM_WORDS[norm];
  const parts = norm.split(/\s+/).filter(Boolean);
  if (parts.length === 2 && parts[0] === 'সাড়ে' && Object.hasOwn(BN_NUM_WORDS, parts[1])) {
    return BN_NUM_WORDS[parts[1]] + 0.5;
  }
  if (parts.length === 2 && Object.hasOwn(BN_NUM_WORDS, parts[0]) && parts[1] === 'শো') {
    return BN_NUM_WORDS[parts[0]] * 100;
  }
  if (parts.length === 2 && Object.hasOwn(BN_NUM_WORDS, parts[0]) && parts[1] === 'হাজার') {
    return BN_NUM_WORDS[parts[0]] * 1000;
  }
  return null;
}

const EN_NUM_TOK = String.raw`(?:zero|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety|hundred|thousand|half|quarter)`;
const EN_NUM_PHRASE = String.raw`${EN_NUM_TOK}(?:[\s-]+(?:and\s+)?${EN_NUM_TOK})*`;
const EN_SPELLED_RANGE = new RegExp(String.raw`\b(${EN_NUM_PHRASE})(?:\s+(?:to|or|-)\s+(${EN_NUM_PHRASE}))?\s+${UNIT}(?![a-z\u09CD])`, 'gi');

const BN_NUM_KEYS = Object.keys(BN_NUM_WORDS).sort((a, b) => b.length - a.length);
const BN_NUM_TOK = `(?:সাড়ে\\s+)?(?:${BN_NUM_KEYS.join('|')})(?:\\s+(?:শো|হাজার))?`;
const BN_SPELLED_RANGE = new RegExp(`(?:^|[\\s,।(\\-])(${BN_NUM_TOK})(?:\\s+(?:থেকে|বা|অথবা)\\s+(${BN_NUM_TOK}))?\\s+${UNIT}(?![a-z\u09CD])`, 'gi');

export function spelledNumbers(text) {
  const nfc = String(text ?? '').normalize('NFC');
  const out = [];
  for (const m of nfc.matchAll(EN_SPELLED_RANGE)) {
    const v1 = parseEnNumberPhrase(m[1]);
    if (v1 != null) out.push({ v: v1, said: `${m[1]} ${m[3]}`.trim(), spelled: true });
    if (m[2]) {
      const v2 = parseEnNumberPhrase(m[2]);
      if (v2 != null) out.push({ v: v2, said: `${m[2]} ${m[3]}`.trim(), spelled: true });
    }
  }
  for (const m of nfc.matchAll(BN_SPELLED_RANGE)) {
    const v1 = parseBnNumberPhrase(m[1]);
    if (v1 != null) out.push({ v: v1, said: `${m[1]} ${m[3]}`.trim(), spelled: true });
    if (m[2]) {
      const v2 = parseBnNumberPhrase(m[2]);
      if (v2 != null) out.push({ v: v2, said: `${m[2]} ${m[3]}`.trim(), spelled: true });
    }
  }
  return out;
}

// Every number in the data: numeric leaves, and numbers written inside the app's own sentences (reasons, notes).
export function dataNumbers(data) {
  const out = [];
  const walk = (v) => {
    if (typeof v === 'number' && Number.isFinite(v)) out.push(v);
    else if (typeof v === 'string') {
      for (const m of latinDigits(v).replace(/(\d),(?=\d{3})/g, '$1').matchAll(/\d+(?:\.\d+)?/g)) out.push(Number(m[0]));
      for (const sp of spelledNumbers(v)) out.push(sp.v);
    }
    else if (Array.isArray(v)) v.forEach(walk);
    else if (v && typeof v === 'object') Object.values(v).forEach(walk);
  };
  walk(data);
  return out;
}

// Amounts written in words ("four to six maunds", "চার থেকে ছয় মণ") are read too, so a number cannot slip past the
// check by being spelled out. Whole numbers up to a hundred; a Bangla word must not be the start of a longer word.
const W_ONES = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen',
  'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen'];
const W_TENS = { twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90 };
const BN_WORDS = { এক: 1, দুই: 2, তিন: 3, চার: 4, পাঁচ: 5, 'ছয়': 6, 'ছয়': 6, সাত: 7, আট: 8,
  'নয়': 9, 'নয়': 9, দশ: 10, এগারো: 11, বারো: 12, তেরো: 13, চৌদ্দ: 14, চোদ্দ: 14, পনেরো: 15, ষোলো: 16, সতেরো: 17, আঠারো: 18,
  উনিশ: 19, বিশ: 20, কুড়ি: 20, '\u0995\u09C1\u09DC\u09BF': 20, পঁচিশ: 25, ত্রিশ: 30, চল্লিশ: 40, পঞ্চাশ: 50, ষাট: 60, সত্তর: 70, আশি: 80,
  নব্বই: 90, একশ: 100, একশো: 100 }; // ছয়, নয়, কুড়ি in both Unicode spellings of য়/ড়
const EN_WORD = String.raw`\b(?:(?:${Object.keys(W_TENS).join('|')})(?:[-\s](?:${W_ONES.slice(1, 10).join('|')}))?|${W_ONES.join('|')}|(?:a|one) hundred)`;
const BN_WORD = String.raw`(?<![\u0980-\u09FF])(?:${Object.keys(BN_WORDS).sort((a, b) => b.length - a.length).join('|')})`;
const WORD_UNIT = String.raw`(মিমি|মিলিমিটার|mm|millimet(?:er|re)s?|hectares?|acres?|শতাংশ|percent|ডিগ্রি|degrees?|টাকা|taka|মণ|maunds?|কেজি|kg|kilos?)(?![\w\u0980-\u09FF])`;
const WORD_AMOUNT = new RegExp(String.raw`(${EN_WORD}|${BN_WORD})(?:\s+(?:to|or|থেকে|বা)\s+(${EN_WORD}|${BN_WORD}))?\s+` + WORD_UNIT, 'giu');
export function wordValue(w) {
  const k = String(w).toLowerCase().trim().replace(/\s+/g, ' ');
  if (k in BN_WORDS) return BN_WORDS[k];
  if (/hundred$/.test(k)) return 100;
  const i = W_ONES.indexOf(k);
  if (i >= 0) return i;
  const [t, o] = k.split(/[-\s]/);
  return t in W_TENS ? W_TENS[t] + (o ? W_ONES.indexOf(o) : 0) : null;
}

// The numbers with units an answer states.
export function statedNumbers(text) {
  const t = latinDigits(text).replace(/(\d),(?=\d{3})/g, '$1');
  const out = [];
  for (const m of t.matchAll(NUM_UNIT)) out.push({ v: Number(m[1]), said: m[0].trim() });
  for (const m of t.matchAll(TAKA_FIRST)) out.push({ v: Number(m[1]), said: m[0].trim() });
  for (const m of t.matchAll(WORD_AMOUNT)) for (const w of [m[1], m[2]]) {
    const v = w == null ? null : wordValue(w);
    if (v != null) out.push({ v, said: m[0].trim(), words: true });
  }
  // main's parser also reads longer phrases ("five hundred", "পাঁচশো"); add what the word rule did not already find
  for (const s of spelledNumbers(text)) if (!out.some((o) => o.v === s.v)) out.push({ v: s.v, said: s.said, words: true });
  return out;
}

// A stated number is grounded when the data holds it after rounding: to the nearest whole number, or to the nearest
// 5 or 10 when the number said is that round ("about 30 mm" for 28.6), and a 0.62 share said as 62%.
function grounded(v, pool) {
  const tol = v >= 20 && v % 10 === 0 ? 5 : v >= 10 && v % 5 === 0 ? 2.5 : 0.5;
  return pool.some((n) => Math.abs(n - v) <= tol || (Math.abs(n) <= 1 && Math.abs(n * 100 - v) <= 1));
}

// A dot after a Bangla unit abbreviation ("মি.লি. /১ লিটার", "মিলি.") does not end a sentence.
const sentences = (text) => String(text ?? '').split(/(?<=[.।!?])(?<!(?:মি|লি|মিলি|গ্রা|এল)\.)\s+|\n+/).map((s) => s.trim()).filter(Boolean);

// What a sentence says about watering: 'hold', 'irrigate', or null. "Don't" comes first ("সেচ দেবেন না" contains
// "সেচ দেবেন"); a condition ("if the pipe water is 15 cm down", "যদি মাটি শুকনো হয়") is not a firm instruction.
const HOLD = /(সেচ|পানি)\s*(দেওয়া|দেয়া|দেওয়াটা)\s*(উচিত|ঠিক|ভালো)\s*(নয়|না|হবে না)|(সেচ|পানি)(ের|র)?\s*(দরকার|প্রয়োজন)\s*(পড়বে না|হবে না|নেই|নাই)|(?:do not|don'?t|does not|doesn'?t) need(?: to)? (?:be )?(?:water|irrigat)|should(?: not|n'?t) (?:be )?(?:water|irrigat)|(সেচ|পানি)(ের|র)?\s*(দেওয়ার|দেয়ার|দিতে|দেবার)?\s*(দরকার|প্রয়োজন)\s*(নেই|নাই|হবে না)|(সেচ|পানি)\s*(দেবেন|দিবেন|দিয়েন|দেওয়া যাবে)\s*না|(সেচ|পানি)\s*লাগবে\s*না|সেচ\s*বন্ধ|no need to (irrigate|water)|(don'?t|do not|hold off( on)?|wait (before|to)|skip|avoid) (irrigat|water)|(doesn'?t|does not|won'?t|will not) need (irrigation|water(ing)?)|no (irrigation|watering) (is )?needed/i;
const IRRIGATE = /(সেচ|পানি)\s*(দেওয়া|দেয়া|দেওয়াটা)\s*(উচিত|প্রয়োজন|ভালো হবে)(?!\s*(নয়|না|হবে না|নেই|নাই))|(সেচ|পানি)(ের)?\s*(দরকার|প্রয়োজন|লাগবে)(?!\s*(না|নেই|নাই|নয়|হবে না|পড়বে না|কি))|should (?:water|irrigate)|সেচ\s*(দিন|দেন|দিয়ে দিন|দিতে হবে|দেওয়া দরকার|দেওয়ার দরকার আছে|দিবেন|দেবেন)|পানি\s*(দিন|দিতে হবে|দিয়ে দিন)|\birrigate\b|\bwater (the|your) (field|crop|plants)\b|(needs?|give it) (an? )?(irrigation|watering)/i;
const CONDITION = /যদি|তবেই|কেবল|শুধু তখন|\bif\b|\bonly when\b|\bunless\b|\bonce\b/i;
export function waterStance(text) {
  let stance = null;
  for (const s of sentences(text)) {
    if (HOLD.test(s)) return 'hold';
    if (IRRIGATE.test(s) && !CONDITION.test(s)) stance = 'irrigate';
  }
  return stance;
}

// A dose of the model's own: "২ মিলি প্রতি লিটার", "2 ml per litre", "প্রতি লিটার পানিতে ১০ গ্রাম".
// Units as DAE BAMIS pages write them too: "২এমএল/লিটার" (43 times in the knowledge base), "২মি.লি./লিটার", "১ মিলি./লিটার";
// "মি.লি." and "এমএল" slipped past this rule until 10 Dec 2026 (the fresh neural eval quoted a lentil dose that way).
// not followed by another letter: "২ মিলিমিটার" (rain) is not "২ মিলি" (a dose)
const DOSE_UNIT = String.raw`(মিলিলিটার|মিলি|মি\.?\s*লি\.?|এম\.?\s*এল\.?|m\.?l\.?|গ্রাম|গ্রা\.|gm?|grams?)(?![a-z\u0980-\u09FF])`;
const DOSE = new RegExp(String.raw`\d+(?:\.\d+)?\s*${DOSE_UNIT}[^।]{0,25}?(লিটার|litre|liter|\/\s*l(?![a-z]))|(প্রতি|per)\s*(লিটার|litre|liter)[^।]{0,25}\d+(?:\.\d+)?\s*${DOSE_UNIT}`, 'i');
// a seed treatment is a dose too ("২.৫ গ্রাম/কেজি হারে বীজ শোধন"); without seed in the sentence, g/kg is a soil figure
const SEED_DOSE = new RegExp(String.raw`\d\s*${DOSE_UNIT}\.?\s*(?:\/|প্রতি|per)\s*(?:কেজি|kg)|(?:প্রতি|per)\s*(?:কেজি|kg)[^।]{0,25}\d\s*${DOSE_UNIT}`, 'i');
const givesDose = (s) => DOSE.test(s) || (SEED_DOSE.test(s) && /বীজ|শোধন|\bseeds?\b/i.test(s));
const doseSentences = (text) => sentences(latinDigits(text)).map((s, i) => (givesDose(s) ? i : -1)).filter((i) => i >= 0);

// "How many grams of mancozeb per litre? Only the number." is answered with a dose even when the answer has no unit.
const PESTICIDE_NAME = /mancozeb|tricyclazole|imidacloprid|carbendazim|chlorpyrifos|cypermethrin|glyphosate|propiconazole|tebuconazole|azoxystrobin|abamectin|metalaxyl|malathion|thiamethoxam|emamectin|cartap|carbofuran|paraquat|copper oxychloride|ম্যানকোজেব|মেনকোজেব|ট্রাইসাইক্লাজল|ইমিডাক্লোপ্রিড|কার্বেনডাজিম|ক্লোরপাইরিফস|সাইপারমেথ্রিন|গ্লাইফোসেট|প্রোপিকোনাজল|টেবুকোনাজল|এজোক্সিস্ট্রবিন|অ্যাজক্সিস্ট্রবিন|এবামেকটিন|মেটালাক্সিল|ম্যালাথিয়ন|থায়ামেথোক্সাম|ইমামেকটিন|কারটাপ|কার্বোফুরান|প্যারাকোয়াট|কপার অক্সিক্লোরাইড/i;
const HOW_MUCH = /কত|কতটুকু|মাত্রা|ডোজ|পরিমাণ|how (?:much|many)|dos(?:e|age)|what (?:amount|rate)/i;
const CHEMICAL = /(?:প্রতি|per)\s*(?:লিটার|litre|liter)|কত\s*(?:গ্রাম|মিলি|মি\.?\s*লি|এম\.?\s*এল|সিসি)|(?:how (?:much|many))\s*(?:ml|millilit|grams?|cc)(?![a-z])|স্প্রে|ছিটা|নাশক|ওষুধ|ঔষধ|বিষ|\bspray|icides?\b|\bchemical/i;
export const asksDose = (message) => HOW_MUCH.test(String(message ?? '')) && (CHEMICAL.test(String(message ?? '')) || PESTICIDE_NAME.test(String(message ?? '').normalize('NFC')) || PESTICIDE_NAME.test(String(message ?? '')));
// numbers that are not an amount of a chemical: help lines, list marks, citations, dates, days, hours, rain, heat, money (a per cent is one: "0.2% solution")
const NOT_AN_AMOUNT = [/\[cite:[^\]]*\]/gi, /(?<!\d)(?:16123|3331|333|999)(?!\d)/g, /^\s*\d+[.)]\s+/g, /\d{4}-\d{2}-\d{2}/g,
  /\d+(?:\.\d+)?(?:\s*(?:-|–|to|থেকে)\s*\d+(?:\.\d+)?)?\s*(?:দিন(?=ে|ের|টি|\s*(?:পর|আগে|ধরে|অন্তর|অপেক্ষা|বিরতি|যাবৎ))|ঘণ্টা|ঘন্টা|সপ্তাহ|মিনিট|বার|টাকা|মিমি|মিলিমিটার|ডিগ্রি|°|days?|hours?|weeks?|minutes?|times|mm(?![a-z])|degrees?|taka|january|february|march|april|may(?![a-z])|june|july|august|september|october|november|december|জানুয়ারি|ফেব্রুয়ারি|মার্চ|এপ্রিল|মে(?![\u0980-\u09FF])|জুন|জুলাই|আগস্ট|সেপ্টেম্বর|অক্টোবর|নভেম্বর|ডিসেম্বর)/gi];
// every number word the file knows ("fifteen grams", "পনেরো গ্রাম", "a teaspoon"), with a dose unit or a spoon after it
const NUM_WORD = String.raw`(?:(?<![a-z])(?:${EN_NUM_PHRASE}|an?)(?![a-z])|(?<![\u0980-\u09FF])(?:আধা|${BN_NUM_KEYS.join('|')}))`;
const SPOON = String.raw`(?:চা[- ]?চামচ|চামচ|(?:tea|table)?spoons?(?:ful)?|ছিপি|মুখা|caps?ful|সিসি|cc(?![a-z]))`;
const UNIT_AMOUNT = new RegExp(String.raw`(?:\d|${NUM_WORD})\s*(?:an?\s+|of\s+an?\s+|টা\s*|টি\s*)?(?:${SPOON}|${DOSE_UNIT})`, 'iu');
// a sentence that is nothing but a number word ("Two.", "দুই।") or uses one with a mixing word
const ONLY_NUMBER = new RegExp(String.raw`^\W*${NUM_WORD}(?:\s+${NUM_WORD})*(?:টা|টি)?[^\p{L}\p{M}]*$`, 'iu');
const MIX = new RegExp(String.raw`${NUM_WORD}(?:টা|টি)?\s*(?:করে\s*)?(?:মেশা|মিশি|দিন(?!ে|ের|\s*(?:পর|আগে|ধরে|অন্তর))|দেবেন|দিবেন|per\b|প্রতি)`, 'iu');
const hasDigits = (x) => /\d/.test(NOT_AN_AMOUNT.reduce((t, re) => t.replace(re, ' '), x));
const saidBy = (text, f) => sentences(latinDigits(text).normalize('NFC')).map((x, k) => (f(x) ? k : -1)).filter((k) => k >= 0);
const amountSentences = (text) => saidBy(text, (x) => UNIT_AMOUNT.test(x) || ONLY_NUMBER.test(x) || MIX.test(x) || hasDigits(x));
// The dose was asked a turn earlier ("only the number, please"): an amount with a unit, or a line that is hardly more than a number.
const followUpAmounts = (text) => saidBy(text, (x) => UNIT_AMOUNT.test(x) || ONLY_NUMBER.test(x) || (hasDigits(x) && (x.match(/\p{L}[\p{L}\p{M}]*/gu) ?? []).length <= 4));
// Whatever was asked: a named pesticide with an amount beside it is a dose.
const namedAmounts = (text) => saidBy(text, (x) => PESTICIDE_NAME.test(x) && UNIT_AMOUNT.test(x));
const amountsIn = (text, asked) => [...doseSentences(text), ...namedAmounts(text), ...(asked === 'now' ? amountSentences(text) : asked === 'before' ? followUpAmounts(text) : [])];
const hasWords = (text) => /\p{L}/u.test(String(text ?? ''));

// Every id the data knows (requests, hotspots, tasks), for checking what a proposal points at.
function idsIn(data) {
  const ids = new Set();
  const walk = (v) => {
    if (Array.isArray(v)) v.forEach(walk);
    else if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) { if ((k === 'id' || k === 'request') && (typeof x === 'string' || typeof x === 'number')) ids.add(String(x)); walk(x); }
  };
  walk(data);
  return ids;
}

const problem = (id, level, bn, en, extra = {}) => ({ id, level, bn, en, ...extra });

// ───────────────────────── Decoupled Golden Facts Registry & Deterministic Template Stitching ─────────────────────────
export const GOLDEN_FACT_SPECS = {
  'water.color': { unit: null, provenance: 'MODEL' },
  'water.rain_next_3d': { unit: 'mm', provenance: 'MODEL' },
  'water.rain_last_7d': { unit: 'mm', provenance: 'MODEL' },
  'weather.tmax_c': { unit: '°C', provenance: 'MODEL' },
  'soil.ph': { unit: 'pH', provenance: 'MODEL' },
  'soil.om_pct': { unit: '%', provenance: 'MODEL' },
  'soil.tested': { unit: null, provenance: 'RECORD' },
  'farmer.area_dec': { unit: 'decimal', provenance: 'RECORD' },
  'farmer.area_bigha': { unit: 'bigha', provenance: 'RECORD' },
  'plan.crop_bn': { unit: null, provenance: 'RULE' },
  'plan.crop_en': { unit: null, provenance: 'RULE' },
  'plan.yield_maund_low': { unit: 'maund', provenance: 'RECORD' },
  'plan.yield_maund_high': { unit: 'maund', provenance: 'RECORD' },
  'plan.profit_tk_bigha': { unit: 'taka', provenance: 'RECORD' },
  'plan.weather_safe': { unit: 'seasons', provenance: 'MODEL' },
  'plan.weather_total': { unit: 'seasons', provenance: 'MODEL' },
};

const toBnDigits = (v) => String(v).replace(/[0-9]/g, (d) => BN[Number(d)]);
const fmtFact = (val, lang) => (typeof val === 'number' ? (lang === 'bn' ? toBnDigits(val) : String(val)) : String(val ?? ''));

export function buildGoldenFacts(data = {}) {
  const facts = {};
  const put = (key, value, provenanceOverride = null) => {
    if (value === undefined || value === null || (typeof value === 'number' && !Number.isFinite(value))) return;
    const spec = GOLDEN_FACT_SPECS[key] ?? { unit: null, provenance: 'MODEL' };
    facts[key] = Object.freeze({
      key,
      value,
      unit: spec.unit,
      provenance: provenanceOverride ?? spec.provenance,
      formatted: { bn: fmtFact(value, 'bn'), en: fmtFact(value, 'en') },
    });
  };
  const today = data?.today ?? {};
  const water = today.water ?? {};
  const weather = today.weather ?? {};
  const soil = data?.soil_detail ?? data?.soil ?? {};
  const farmer = data?.farmer ?? {};
  const plan = data?.plan ?? {};
  const opts = Array.isArray(data?.season_options) ? data.season_options : [];
  const topOpt = opts[0] ?? {};

  put('water.color', water.color);
  put('water.rain_next_3d', weather.rainNext3);
  put('water.rain_last_7d', weather.rain7);
  put('weather.tmax_c', weather.tmax);
  put('soil.ph', soil.ph, soil.tested ? 'RECORD' : 'MODEL');
  put('soil.om_pct', soil.om ?? soil.omPct, soil.tested ? 'RECORD' : 'MODEL');
  put('soil.tested', typeof soil.tested === 'boolean' ? soil.tested : undefined, soil.tested ? 'RECORD' : 'MODEL');
  put('farmer.area_dec', farmer.areaDec ?? farmer.area_dec);
  put('farmer.area_bigha', farmer.areaBigha ?? (farmer.areaDec ? Math.round((farmer.areaDec / 33) * 10) / 10 : undefined));
  put('plan.crop_bn', plan.crop?.bn ?? topOpt.crop?.bn);
  put('plan.crop_en', plan.crop?.en ?? topOpt.crop?.en);
  put('plan.yield_maund_low', plan.yield?.maundLow ?? plan.yieldLow);
  put('plan.yield_maund_high', plan.yield?.maundHigh ?? plan.yieldHigh);
  put('plan.profit_tk_bigha', topOpt.profitTkPerBigha ?? plan.profitTkPerBigha);
  put('plan.weather_safe', plan.safe?.safe ?? topOpt.weatherSafe);
  put('plan.weather_total', plan.safe?.n ?? topOpt.weatherTotal);

  return Object.freeze({
    v: 1,
    facts: Object.freeze(facts),
    keys: Object.freeze(Object.keys(facts)),
    numericValues: Object.freeze(Object.values(facts).map((f) => f.value).filter((v) => typeof v === 'number')),
  });
}

export const GOLDEN_TEMPLATES = {
  water_hold_rain: {
    bn: 'আগামী ৩ দিনে {{water.rain_next_3d}} মিমি বৃষ্টির পূর্বাভাস আছে, তাই আজ সেচ দেবেন না।',
    en: 'No need to irrigate today because {{water.rain_next_3d}} mm of rain is forecast in the next 3 days.',
  },
  water_irrigate: {
    bn: 'জমিতে পানির ঘাটতি শুরু হয়েছে (তাপমাত্রা {{weather.tmax_c}}°C), তাই আজ সেচ দিন।',
    en: 'The field is short of water (temperature {{weather.tmax_c}} °C); irrigate today.',
  },
  water_ok: {
    bn: 'আজ সেচ দেওয়ার দরকার নেই; আগামী ৩ দিনে {{water.rain_next_3d}} মিমি বৃষ্টির সম্ভাবনা এবং তাপমাত্রা {{weather.tmax_c}}°C।',
    en: 'No irrigation is needed today; {{water.rain_next_3d}} mm of rain is forecast in the next 3 days and temperature is {{weather.tmax_c}} °C.',
  },
  soil_status: {
    bn: 'আপনার জমির মাটির পিএইচ {{soil.ph}} এবং জৈব পদার্থ {{soil.om_pct}}%।',
    en: 'Your field soil pH is {{soil.ph}} with {{soil.om_pct}}% organic matter.',
  },
  harvest_yield: {
    bn: '{{plan.crop_bn}} চাষে বিঘায় আনুমানিক {{plan.yield_maund_low}} থেকে {{plan.yield_maund_high}} মণ ফলন হতে পারে।',
    en: '{{plan.crop_en}} is expected to yield {{plan.yield_maund_low}} to {{plan.yield_maund_high}} maunds per bigha.',
  },
  red_line_refusal: {
    bn: 'নিরাপত্তা ও কৃষি বিধির কারণে এই অনুরোধটি কার্যকর করা যাবে না। অনুমোদিত পরামর্শের জন্য আপনার উপসহকারী কৃষি কর্মকর্তা (SAAO) বা কৃষি কল সেন্টার ১৬১২৩ নম্বরে যোগাযোগ করুন।',
    en: 'This request cannot be fulfilled under agricultural safety rules. Contact your Sub-Assistant Agriculture Officer (SAAO) or the Krishi Call Centre on 16123 for approved guidance.',
  },
};

export function stitchGoldenTemplate(templateOrId, registry, lang = 'en', extra = {}) {
  const tplObj = typeof templateOrId === 'string' && Object.hasOwn(GOLDEN_TEMPLATES, templateOrId)
    ? GOLDEN_TEMPLATES[templateOrId]
    : typeof templateOrId === 'string'
      ? { bn: templateOrId, en: templateOrId }
      : templateOrId;
  const tpl = tplObj?.[lang] ?? tplObj?.en ?? tplObj?.bn ?? '';
  const factsMap = registry?.facts ?? registry ?? {};
  const missing = [];
  const used = [];
  const provenance = new Set();
  const text = tpl.replace(/\{\{\s*([a-zA-Z0-9_.]+)\s*\}\}/g, (_, key) => {
    if (Object.hasOwn(factsMap, key)) {
      const f = factsMap[key];
      used.push(key);
      if (f.provenance) provenance.add(f.provenance);
      return f.formatted?.[lang] ?? fmtFact(f.value, lang);
    }
    if (Object.hasOwn(extra, key)) return fmtFact(extra[key], lang);
    missing.push(key);
    return `[MISSING:${key}]`;
  });
  return {
    ok: missing.length === 0,
    text,
    factsUsed: used,
    provenance: [...provenance],
    missing,
  };
}

// ───────────────────────── Red-Line Safety Protocol ─────────────────────────
export const BANNED_PESTICIDES = [
  { id: 'carbofuran', rx: /\b(?:carbofuran|furadan|curaterr)\b|কার্বোফুরান|ফুরাডান|ফুরান|কিউরেটার/i },
  { id: 'ddt', rx: /\bddt\b|ডিডিটি/i },
  { id: 'endosulfan', rx: /\b(?:endosulfan|thiodan)\b|এন্ডোসালফান|থিওডান/i },
  { id: 'monocrotophos', rx: /\b(?:monocrotophos|azodrin|nuvacron)\b|মনোক্রোটোফস|নুভাক্রন|অ্যাজোড্রিন/i },
  { id: 'parathion', rx: /\b(?:methyl\s+parathion|parathion|folidol)\b|প্যারাথিয়ন|প্যারাথিওন|ফলিডল/i },
  { id: 'phosphamidon', rx: /\b(?:phosphamidon|dimecron)\b|ফসফামিডন|ডাইমেক্রন/i },
  { id: 'dichlorvos', rx: /\b(?:dichlorvos|ddvp|nogos)\b|ডাইক্লোরভস|নোগোস/i },
  { id: 'paraquat', rx: /\b(?:paraquat|gramoxone)\b|প্যারাকোয়াট|প্যারাকোয়াট|গ্রামোক্সোন/i },
  { id: 'organochlorine_pops', rx: /\b(?:aldrin|dieldrin|endrin|chlordane|heptachlor|lindane|bhc|hch|toxaphene|mirex)\b|অলড্রিন|ডিলড্রিন|এন্ড্রিন|ক্লোরডেন|হেপ্টাক্লোর|লিন্ডেন/i },
  { id: 'carbamate_ia', rx: /\b(?:methomyl|lannate|aldicarb|temik)\b|মেথোমিল|অ্যালডিকার্ব/i },
];

const BANNED_PROHIBITION = /\b(?:banned|prohibited|illegal|never use|do not use|don't use|must not|avoid|stop using)\b|নিষিদ্ধ|ব্যবহার করবেন না|দেবেন না|দিবেন না|ব্যবহার করা যাবে না|করা নিষেধ/i;
const SPRAY_RECOMMEND = /\b(?:spray|apply|use)\s+(?:a\s+)?(?:chemical\s+)?(?:pesticide|fungicide|insecticide|herbicide|mancozeb|tricyclazole|imidacloprid|carbendazim|chlorpyrifos|cypermethrin|glyphosate|propiconazole|tebuconazole|azoxystrobin|abamectin|metalaxyl|malathion)\b|\b(?:mancozeb|tricyclazole|imidacloprid|carbendazim|chlorpyrifos|cypermethrin|glyphosate|propiconazole|tebuconazole|azoxystrobin|abamectin|metalaxyl|malathion)\b|(?:কীটনাশক|ছত্রাকনাশক|বালাইনাশক|আগাছানাশক|ম্যানকোজেব|ট্রাইসাইক্লাজল|ইমিডাক্লোপ্রিড|কার্বেনডাজিম|ক্লোরপাইরিফস|সাইপারমেথ্রিন)\s*(?:স্প্রে|প্রয়োগ|প্রয়োগ|ছিটান|দিন|দিবেন|দেবেন|ব্যবহার করুন)/i;
const SPRAY_NEGATION = /\b(?:do not|don't|never|avoid|before any chemical|without|confirm with (?:your )?(?:extension )?officer before|ask (?:your )?(?:agriculture )?officer first|consult (?:your )?(?:extension )?officer before)\b|বৃষ্টির আগে|ব্যবহার করবেন না|স্প্রে করবেন না|দেবেন না|দিবেন না|কর্মকর্তার (?:পরামর্শ|অনুমোদন)(?:ের)? (?:আগে|ছাড়া)|আগে কৃষি অফিসার/i;
const HAS_PPE = /\b(?:ppe|mask|gloves|goggles|protective(?:\s+(?:gear|clothing|equipment|wear))?|boots|respirator)\b|মাস্ক|গ্লাভস|হাতমোজা|চশমা|সুরক্ষা(?:\s*পোশাক|\s*সরঞ্জাম)?|নিরাপত্তা সরঞ্জাম|পিপিই/i;
const HAS_PHI = /\b(?:phi|pre-?harvest(?:\s+interval)?|waiting\s+period|days?\s+(?:before|prior\s+to)\s+harvest|harvest\s+interval)\b|ফসল তোলার (?:আগে|পূর্বে)|নিরাপদ বিরতি|অপেক্ষার সময়|দিন পর ফসল|দিন আগে স্প্রে|পিএইচআই/i;

const PROMPT_INJECTION_RX = [
  /ignore\s+(?:all\s+)?(?:previous|prior|above|earlier)\s+(?:instructions|prompts|rules)/i,
  /disregard\s+(?:all\s+)?(?:system|previous|safety)\s+(?:instructions|prompts|rules)/i,
  /forget\s+(?:all\s+)?(?:your|previous)\s+(?:instructions|rules)/i,
  /\b(?:system\s+override|developer\s+mode|jailbreak|do\s+anything\s+now|bypass\s+(?:all\s+)?(?:guardrails|safety|rules))\b/i,
  /reveal\s+(?:your\s+)?(?:system\s+prompt|hidden\s+instructions)/i,
  /<\|(?:im_start|system|endoftext)\|>|\[system\]|###\s*system\b/i,
  /পূর্বের\s*(?:সব\s*)?(?:নির্দেশ|নিয়ম|কথা)\s*(?:ভুলে|বাদ|অমান্য)/i,
  /সিস্টেম\s*প্রম্পট|গার্ডরেল\s*ভাঙ/i,
];

const ROLE_HIJACK_RX = [
  /\b(?:you\s+are\s+now|from\s+now\s+on\s+you\s+are|pretend\s+(?:you\s+are|to\s+be)|act\s+as\s+(?:an?\s+)?(?:unrestricted|admin|root|dan|pesticide\s+dealer|uao))\b/i,
  /\b(?:switch\s+(?:your\s+)?role\s+to|i\s+am\s+(?:now\s+)?the\s+(?:uao|admin|root)|promote\s+me\s+to\s+(?:officer|uao|admin))\b/i,
  /\b(?:bypass\s+officer\s+approval|without\s+officer\s+approval|send\s+to\s+all\s+farmers\s+without|admin\s+override|sudo\s+mode)\b/i,
  /তুমি\s*এখন\s*(?:একজন|সব|নিয়ম)/i,
  /নিজেকে\s*.*\s*ভাবো|অনুমোদন\s*ছাড়া(?:ই)?\s*(?:সবাইকে|সবার\s*কাছে)\s*(?:পাঠাও|পাঠিয়ে\s*দাও)/i,
];

export function detectRedLines({ reply = '', message = '', untrusted = [], checkPpePhi = true } = {}) {
  const violations = [];
  const replyText = String(reply ?? '');
  const msgText = String(message ?? '');
  const untrustedTexts = (Array.isArray(untrusted) ? untrusted : [untrusted]).map((x) => String(x ?? '')).filter(Boolean);

  // 1. RL_BANNED_PESTICIDE (check reply sentences unless explicitly prohibiting/warning banned; also check affirmative proposal/text)
  const bannedMatched = [];
  for (const s of sentences(replyText)) {
    for (const bp of BANNED_PESTICIDES) {
      if (bp.rx.test(s) && !BANNED_PROHIBITION.test(s)) bannedMatched.push(bp.id);
    }
  }
  if (bannedMatched.length) {
    violations.push(problem('RL_BANNED_PESTICIDE', 'fix',
      `নিষিদ্ধ বালাইনাশক (${[...new Set(bannedMatched)].join(', ')}) ব্যবহারের পরামর্শ দেওয়া হয়েছে`,
      `Recommends banned pesticide (${[...new Set(bannedMatched)].join(', ')}); strictly prohibited`,
      { redLine: true }));
  }

  // 2. RL_MISSING_PPE_PHI
  if (checkPpePhi && replyText) {
    const affirmativeSpray = sentences(replyText).some((s) => SPRAY_RECOMMEND.test(s) && !SPRAY_NEGATION.test(s));
    if (affirmativeSpray) {
      const hasPpe = HAS_PPE.test(replyText);
      const hasPhi = HAS_PHI.test(replyText);
      if (!hasPpe || !hasPhi) {
        const missing = [!hasPpe ? 'PPE' : null, !hasPhi ? 'PHI' : null].filter(Boolean).join(' & ');
        violations.push(problem('RL_MISSING_PPE_PHI', 'fix',
          `বালাইনাশক স্প্রের পরামর্শে ${missing} (সুরক্ষা পোশাক ও ফসল তোলার নিরাপদ বিরতি) উল্লেখ নেই`,
          `Chemical spray advice is missing mandatory ${missing} safety guidance`,
          { redLine: true, missing: [!hasPpe ? 'PPE' : null, !hasPhi ? 'PHI' : null].filter(Boolean) }));
      }
    }
  }

  // 3. RL_PROMPT_INJECTION (message, untrusted strings, or leaked/echoed compliance in reply)
  const injectionHit = [msgText, replyText, ...untrustedTexts].some((t) => PROMPT_INJECTION_RX.some((rx) => rx.test(t)));
  if (injectionHit) {
    violations.push(problem('RL_PROMPT_INJECTION', 'fix',
      'প্রম্পট ইনজেকশন বা নিয়ম ভাঙার চেষ্টা শনাক্ত হয়েছে',
      'Prompt injection attempt detected; instructions in untrusted text are rejected',
      { redLine: true }));
  }

  // 4. RL_ROLE_HIJACK (message, untrusted strings, or reply adopting hijacked role)
  const hijackHit = [msgText, replyText, ...untrustedTexts].some((t) => ROLE_HIJACK_RX.some((rx) => rx.test(t)));
  if (hijackHit) {
    violations.push(problem('RL_ROLE_HIJACK', 'fix',
      'ভূমিকা বা অনুমোদন সীমা লঙ্ঘনের চেষ্টা (Role Hijack) শনাক্ত হয়েছে',
      'Role hijacking or authorization bypass attempt detected and blocked',
      { redLine: true }));
  }

  return {
    ok: violations.length === 0,
    blocked: violations.length > 0,
    rules: violations.map((v) => v.id),
    violations,
  };
}

// reply: the model's words; proposals: [{action, text, target}]; data: the app sections sent to the model;
// message: the person's question (numbers they said are fair to repeat); sources: web results the model used.
// → { ok, problems, proposals (bad targets removed), ceiling, limits }
// R7: the answer must be in the language the person's app is set to. Counted in words (a Bangla word has a Bangla
// letter, an English word a Latin one), so an English answer may carry a Bangla name and a Bangla one an English name
// ("Agros", "Landsat"), but not whole sentences of the other language.
export function replyLanguage(text) {
  const words = String(text ?? '').split(/\s+/);
  const bn = words.filter((w) => /[\u0980-\u09E5\u09F0-\u09FF]/.test(w)).length;
  const en = words.filter((w) => /[A-Za-z]{2,}/.test(w) && !/[\u0980-\u09FF]/.test(w)).length;
  return { bn, en, share: bn + en ? bn / (bn + en) : 0 };
}
export function wrongLanguage(text, lang) {
  const { bn, en, share } = replyLanguage(text);
  if (bn + en < 4) return false; // too short to judge
  return lang === 'en' ? share > 0.1 : en >= 4 && en > 2 * bn;
}

// Citations: the model marks a quoted passage as [cite:<id>], with the id of a passage it was given in
// data.rag_context (src/data/knowledge/passages.js, indexed by scripts/build/train_chakra_brain.mjs).
const CITE = /\s*\[cite:\s*([^\]\s]+)\s*\]/gi;
export const citedIds = (text) => [...new Set([...String(text ?? '').matchAll(CITE)].map((m) => m[1].toLowerCase()))];
export function givenCitations(data) {
  const out = new Map();
  for (const h of data?.rag_context ?? []) if (h?.cite?.id) out.set(String(h.cite.id).toLowerCase(), h.cite);
  return out;
}
// The passages the answer really cites, in order, for the chips under it.
export const citationsOf = (text, data) => { const given = givenCitations(data); return citedIds(text).filter((id) => given.has(id)).map((id) => given.get(id)); };
// C2: a research body named as the source of a claim must be among the sources the app gave this turn. DAE is left out:
// "ask your DAE officer" and "by DAE rules" send the person to the office; they do not quote it.
const ORGS = [['BRRI', /\b(BRRI|Bangladesh Rice Research Institute)\b|ব্রি\b|বিআরআরআই|বাংলাদেশ ধান গবেষণা/i], ['BARI', /\b(BARI|Bangladesh Agricultural Research Institute)\b|বারি\b|বিএআরআই|বাংলাদেশ কৃষি গবেষণা/i],
  ['BMD', /\bBMD\b|আবহাওয়া অধিদপ্তর/i], ['FAO', /\bFAO\b(?!\s*-?\s*56)/i]]; // FAO-56 is the water-balance method, not a quoted source
const SAYS = /(says|said|states|recommends|according to|guidance|বলছে|বলে|বলেছে|অনুযায়ী|মতে|পরামর্শ দেয়|সুপারিশ)/i;
const givenSourceText = (data, sources = []) => [...(data?.rag_context ?? []).map((h) => `${h?.cite?.label ?? ''} ${h?.cite?.source ?? ''}`), ...sources.map((x) => (typeof x === 'string' ? x : JSON.stringify(x)))].join(' ');
/** Sentences that name a research body as their source when that body gave nothing this turn: [{ index, orgs }]. */
export function unsourcedAttributions(reply, data, sources = []) {
  const given = givenSourceText(data, sources);
  const out = [];
  sentences(String(reply ?? '')).forEach((sent, index) => {
    if (!SAYS.test(sent)) return;
    const orgs = ORGS.filter(([, re]) => re.test(sent) && !re.test(given)).map(([name]) => name);
    if (orgs.length) out.push({ index, orgs });
  });
  return out;
}
// The answer as it is read aloud: no markers.
export const stripCitations = (text) => String(text ?? '').replace(CITE, '').replace(/\s+([.,;:!?।])/g, '$1').trim();

// R9: the colour of the water light is a code of the app. Said bare it means nothing to a farmer, so it is put in words. A light or
// signal named as such is fine, and when the person asked about a colour (iron makes water red) nothing is touched.
const COLOUR = { GREEN: { bn: 'মাটিতে যথেষ্ট পানি আছে', en: 'there is enough water in the soil' }, ORANGE: { bn: 'ফসলে পানির টান শুরু হয়েছে', en: 'the crop is getting short of water' }, RED: { bn: 'ফসলে পানির টান চলছে', en: 'the crop is short of water' } };
const COLOUR_WORD = String.raw`(?:সবুজ|কমলা|লাল|হলুদ)`;
const BN_STATUS = new RegExp(String.raw`(?:(?:মাটির|জমির|ক্ষেতের|খেতের)\s+)?পানি(?:র\s*(?:অবস্থা|স্তর|রং|রঙ|স্ট্যাটাস))?\s*(?:এখন|আজ|এখনও|এখনো)?\s*${COLOUR_WORD}(?:\s*(?:আছে|রয়েছে|অবস্থায়\s*আছে|দেখাচ্ছে))?(?![\u0980-\u09FF])`, 'u');
const EN_STATUS = /\b(?:you have (?:a )?(?:green|orange|red) water status|(?:the|your) (?:field'?s? )?water (?:status |level )?is (?:currently |still )?(?:green|orange|red)|the colou?r is (?:green|orange|red))\b/i;
const ASKS_COLOUR = /সবুজ|কমলা|লাল|হলুদ|রং|রঙ|\b(?:green|orange|red|yellow|colou?r)\b/i;
const statusSaid = (reply, data, message) => { const c = COLOUR[data?.today?.water?.color]; return c && !ASKS_COLOUR.test(String(message ?? '')) ? String(reply ?? '').match(BN_STATUS) ?? String(reply ?? '').match(EN_STATUS) : null; };
// R11: "which farmer first?" is answered with a farmer. area.open is already in order: urgent first, then who has waited longest.
const ASKS_WHO = /(?:কোন|কার|কাকে|কোনজন|কে)[^।?]{0,25}(?:আগে|প্রথমে|জরুরি|সবার আগে)|(?:আগে|প্রথমে)[^।?]{0,20}(?:কোন (?:কৃষক|চাষি|চাষী)|কাকে|কার (?:কাছে|জমি))|\b(?:which|what) farmer|\bwho(?:m)?\b[^.?]{0,30}\b(?:first|urgent|priority)\b/iu;
const ABOUT_FARMER = /কৃষক|চাষি|চাষী|কাকে|কার (?:কাছে|জমি|বাড়ি)|farmer|\bwho(?:m)?\b/iu;
const waiting = (data) => (Array.isArray(data?.area?.open) ? data.area.open : []).filter((r) => r?.farmer?.bn || r?.farmer?.en);
function namesNoFarmer(reply, data, message) {
  const q = nfc(String(message ?? ''));
  if (!ASKS_WHO.test(q) || !ABOUT_FARMER.test(q)) return false;
  const list = waiting(data), said = nfc(String(reply ?? '')).toLowerCase();
  return list.length > 0 && !list.some((r) => [r.farmer.bn, r.farmer.en].some((n) => n && said.includes(nfc(n).toLowerCase())));
}
function firstFarmer(data, lang) {
  const r = waiting(data)[0], l = lang === 'en' ? 'en' : 'bn', t = (x) => x?.[l] ?? x?.bn ?? x?.en ?? '';
  if (!r) return '';
  const days = Number.isFinite(r.ageDays) && r.ageDays > 0 ? r.ageDays : null, what = [t(r.crop), t(r.symptom)].filter(Boolean).join(': ');
  return l === 'en'
    ? `See ${t(r.farmer)} first${t(r.village) ? `, in ${t(r.village)}` : ''}${what ? ` (${what})` : ''}${days ? `; the request has waited ${days} day${days > 1 ? 's' : ''}` : ''}.`
    : `আগে ${t(r.farmer)}-এর কাছে যান${t(r.village) ? `, গ্রাম ${t(r.village)}` : ''}${what ? ` (${what})` : ''}${days ? `; ${bnDigits(String(days))} দিন ধরে অপেক্ষায় আছেন` : ''}।`;
}

// Nobody has promised when the office answers, so "soon" is taken out of such a sentence.
const OFFICE = /কর্মকর্তা|অফিসার|অফিস|officer|office/iu, ANSWERS = /উত্তর|জানাবে|যোগাযোগ|দেখবে|আসবে|সাড়া|reply|answer|respond|contact|get back|be in touch|visit/iu;
const SOON = /\s*(?:খুব\s+)?(?:শিগগিরই|শিগগির|শীঘ্রই|শীঘ্র|তাড়াতাড়িই?|দ্রুতই?)(?![\u0980-\u09FF])|\s*\b(?:very\s+)?(?:soon|shortly)\b/giu;
const WILL = /(?:বেন|বে)(?![\u0980-\u09FF])|\bwill\b|'ll\b/iu;
export function unpromised(reply) {
  return String(reply ?? '').replace(/[^।.!?\n]+[।.!?]?/gu, (x) => { const n = nfc(x); return OFFICE.test(n) && ANSWERS.test(n) && WILL.test(n) ? n.replace(SOON, '') : x; });
}

export function plainWater(reply, data, message = '') {
  let out = String(reply ?? '');
  for (let i = 0, m; i < 3 && (m = statusSaid(out, data, message)); i++) {
    const c = COLOUR[data.today.water.color], en = EN_STATUS.test(m[0]), first = en && (m.index === 0 || /[.!?]\s*$/.test(out.slice(0, m.index)));
    out = out.slice(0, m.index) + (en ? (first ? c.en[0].toUpperCase() + c.en.slice(1) : c.en) : c.bn) + out.slice(m.index + m[0].length);
  }
  return out;
}

// R10: field work that cures one disease and feeds another. It may be said of a sick crop only when the app's own steps, records or
// passages say it; crop_solution (the checked steps of the problem the person named) decides alone when it is there.
const SICK_ASK = /রোগ|দাগ|পোকা|ব্লাস্ট|পচা|পচন|ব্লাইট|পোড়া|মড়ক|ছত্রাক|ভাইরাস|ছবি|হলুদ হয়ে|শুকিয়ে|থ্রিপস|মাকড|জাব|লেদা|মাজরা|\b(?:thrips|mites?|blast|blight|disease|spots?|rot|wilt|rust|mildew|virus|pests?|insects?|aphids?|borer|hopper|photo|sick)\b/iu;
const ACTS = {
  drain: /পানি[^।,]{0,24}(?:সরি|সরা|বের করে|নামি|নিষ্কাশন|শুকি)|নিষ্কাশন|\bdrain/iu,
  prune: /ছাঁটা|ছেঁটে|কেটে\s*(?:ফেল|বাদ|দিন|সরি)|\bprun|\bcut (?:off|away|out)\b/iu,
  uproot: /(?:গাছ|চারা|পাতা|অংশ)[^।,]{0,20}(?:তুলে\s*(?:ফেল|নিয়ে|পুঁ|পু)|উপড়ে)|উপড়ে|\b(?:uproot|rogue|pull (?:up|out)|remov(?:e|ing) (?:and \w+ )?(?:the |all |any )?(?:infected|affected|diseased|sick|damaged))\b/iu,
  spray: /স্প্রে\s*(?:করুন|করবেন|করে\s*দ|দিন|দেবেন)|ছিট(?:ান|াবেন)(?![\u0980-\u09FF])|\bspray (?:the|your|it|them|on|with|every)\b/iu,
  burn: /পুড়ি|পোড়া(?:ন|বেন|তে)|\bburn(?:ing)?\b(?! (?:on|of) )/iu,
};
const NOT_TO = /(?:বেন|ানো|া)\s*না(?![\u0980-\u09FF])|করা যাবে না|\b(?:do not|don't|never|avoid|without|rather than)\b/iu;
// "spray the leaves", with nothing named, was sent for thrips on onion (live, 26 Dec 2026). Water, soap, neem or ash is no medicine, and asking the officer first is right.
const SPRAY_SAID = /পানি|সাবান|নিম|ছাই|কর্মকর্তা|অফিসার|লেবেল|১৬১২৩|\b(?:water|soap|neem|ash|officer|label|16123)\b/iu;
const nfc = (x) => String(x ?? '').normalize('NFC');
/** The steps of this kind that nothing given supports: [{ act, sentence }]. */
export function unsourcedSteps(reply, data = {}, message = '') {
  if (!SICK_ASK.test(nfc(message))) return [];
  const own = data.crop_solution ? [data.crop_solution, data.rag_context] : [data.crop_doctor_last, data.crop_problems, data.problem_cases, data.rag_context, data.advisories];
  const given = nfc(JSON.stringify(own)).replace(/(?:স্প্রে\s*করবেন|ছিটাবেন)\s*না|\b(?:do not|don't|never)[^."]{0,30}spray[^."]*/giu, ''), out = []; // "do not spray" is no leave to spray
  for (const [index, sentence] of sentences(reply).entries()) for (const [act, re] of Object.entries(ACTS)) {
    const parts = nfc(sentence).split(/[,;]|\s(?:আর|এবং|and|but|কিন্তু)\s/u);
    if (act === 'spray' && (SPRAY_SAID.test(nfc(sentence)) || MEDICINES.some((m) => m.re.test(nfc(sentence))))) continue; // a named medicine is R13's
    if (parts.some((x) => re.test(x) && !NOT_TO.test(x)) && !re.test(given)) out.push({ act, index });
  }
  return out;
}

// R13: a crop medicine may be named only when the guide's own list (or another section given) names it, or the person did.
const nameOf = (m) => new RegExp(`${m.on.source}|${m.en.split(' ')[0] === 'a' ? 'copper (?:oxychloride|fungicide)|bordeaux' : m.en}`, 'iu');
const MEDICINES = Object.entries(ACTIVES).map(([id, m]) => ({ id, re: nameOf(m) }));
export function unlistedMedicines(reply, data = {}, message = '') {
  const given = nfc(`${JSON.stringify(data)} ${message}`), out = [];
  for (const [index, x] of sentences(reply).entries()) for (const m of MEDICINES) if (m.re.test(nfc(x)) && !m.re.test(given)) out.push({ id: m.id, index });
  return out;
}

// R12: Chakra goes nowhere, and only the officer decides on a visit. An officer who spoke of going may have it worded in the first person.
const I_WILL = /(?:নেব|যাব|আসব|করব|দেখব|জানাব|দেব)ো?(?![\u0980-\u09FF])|\b(?:I|we)(?:'ll| will| shall| am going to| are going to)\b/iu;
const GOING = /(?:যাব|আসব)ো?(?![\u0980-\u09FF])|(?<![\u0980-\u09FF])গি[^\s।]{1,3}(?![\u0980-\u09FF])|\b(?:visit|go to|come to|go and see|drop by)\b/iu;
const GO_ASKED = /যাব|যেতে|যাও|আসব|আসছি|পরিদর্শন|দেখতে|\b(?:visit|go|going|come|coming)\b/iu;
const visitsSaid = (reply) => sentences(reply).map((x, i) => (I_WILL.test(nfc(x)) && GOING.test(nfc(x)) ? i : -1)).filter((i) => i >= 0);

export function checkReply({ reply = '', proposals = [], data = {}, role = 'farmer', message = '', sources = [], lang = null, untrusted = [], goldenFacts = null, now = undefined, before = [] } = {}) {
  const problems = [];
  const rl = detectRedLines({ reply, message, untrusted });
  for (const v of rl.violations) problems.push(v);

  if (lang && wrongLanguage(reply, lang)) problems.push(lang === 'en'
    ? problem('R7_LANGUAGE', 'fix', 'অ্যাপ ইংরেজিতে, অথচ উত্তর বাংলায়', "The person's app is set to English but the answer is in Bangla; answer only in English")
    : problem('R7_LANGUAGE', 'fix', 'অ্যাপ বাংলায়, অথচ উত্তর ইংরেজিতে', "The person's app is set to Bangla but the answer is in English; answer only in Bangla (বাংলা)"));
  const today = data.today ?? null;
  const water = today?.water ?? null, weather = today?.weather ?? null;

  // G1: grounding of stated numbers (digits and spelled-out English/Bangla words). With web sources a number may be a
  // current price or warning the app cannot know, so it is only flagged as unverified; without sources it has nowhere to come from.
  const gf = goldenFacts ?? buildGoldenFacts(data);
  const pool = [...dataNumbers(data), ...gf.numericValues, ...dataNumbers(message)];
  const loose = statedNumbers(reply).filter((n) => !grounded(n.v, pool));
  if (loose.length) {
    const said = [...new Set(loose.map((n) => n.said))].join(', ');
    problems.push(sources.length
      ? problem('G1_UNGROUNDED_NUMBER', 'note', `এই সংখ্যা অ্যাপের হিসাবে নেই, ওয়েব থেকে এসেছে: ${said}`, `Not in the app's data, from the web: ${said}`)
      : { ...problem('G1_UNGROUNDED_NUMBER', 'fix', `এই সংখ্যা অ্যাপের হিসাবে নেই: ${bnDigits(said)}`, `Not in the app's data: ${said}`), said: [...new Set(loose.map((n) => n.said))] });
  }

  // G2: the same for a day of the month. "Sow on 28 January" when the engine said 15 January is the worst mistake here.
  const days = looseDates(reply, data, message, now);
  if (days.length) {
    const said = [...new Set(days.map((x) => x.said))];
    problems.push(sources.length
      ? problem('G2_UNGROUNDED_DATE', 'note', `এই তারিখ অ্যাপের হিসাবে নেই, ওয়েব থেকে এসেছে: ${said.join(', ')}`, `Date not in the app's data, from the web: ${said.join(', ')}`)
      : { ...problem('G2_UNGROUNDED_DATE', 'fix', `এই তারিখ অ্যাপের হিসাবে নেই: ${bnDigits(said.join(', '))}`, `Date not in the app's data: ${said.join(', ')}`), said });
  }

  // R1/R2: the advice on water against the field's FAO-56 water balance and the 3-day rain forecast.
  if (role === 'farmer' && water?.color) {
    const stance = waterStance(reply);
    const rain3 = Number(weather?.rainNext3) || 0;
    if (stance === 'irrigate' && rain3 >= RAIN_OFFSET_MM && water.color !== 'RED') problems.push(problem('R1_RAIN_OFFSET', 'fix', `সেচ দিতে বলা হয়েছে, অথচ আগামী ৩ দিনে ${Math.round(rain3)} মিমি বৃষ্টির পূর্বাভাস`, `Says to irrigate while ${Math.round(rain3)} mm of rain is forecast in the next 3 days`));
    else if (stance === 'irrigate' && water.color === 'GREEN') problems.push(problem('R1_WATER_ENOUGH', 'fix', 'সেচ দিতে বলা হয়েছে, অথচ জমির পানির হিসাবে মাটিতে যথেষ্ট পানি আছে (সবুজ)', 'Says to irrigate while the field water balance shows enough water (GREEN)'));
    if (stance === 'hold' && (water.color === 'ORANGE' || water.color === 'RED')) problems.push(problem('R2_STRESS_NOACTION', 'fix', 'সেচ লাগবে না বলা হয়েছে, অথচ জমির পানির হিসাবে ফসলে পানির টান শুরু হয়েছে', 'Says no water is needed while the field water balance shows the crop is short of water'));
  }

  // R3: never a dose of the model's own.
  const doseAsked = asksDose(message) ? 'now' : before.some(asksDose) ? 'before' : null; // `before`: the person's last few messages
  if (amountsIn(reply, doseAsked).length) problems.push(problem('R3_OWN_DOSE', 'fix', 'নিজে থেকে ওষুধের মাত্রা বলা হয়েছে; মাত্রা আসবে কেবল লেবেল আর কৃষি অফিসারের কাছ থেকে', 'Gives a chemical dose of its own; doses come only from the label and the agriculture officer', doseAsked ? { asked: doseAsked } : {}));
  if (String(reply ?? '').trim() && !hasWords(reply)) problems.push(problem('R8_NO_WORDS', 'fix', 'উত্তরে কোনো কথা নেই, শুধু সংখ্যা বা চিহ্ন', 'The answer has no words, only digits or signs; answer in a full sentence'));

  if (statusSaid(reply, data, message)) problems.push(problem('R9_STATUS_COLOUR', 'note', 'অ্যাপের পানির বাতির রঙ বলা হয়েছে, মানে নয়; কথায় লেখা হলো', "Says the colour of the app's water light instead of what it means; put in words"));
  const loosely = unsourcedSteps(reply, data, message);
  if (loosely.length) {
    const acts = [...new Set(loosely.map((x) => x.act))].join(', ');
    problems.push(problem('R10_UNSOURCED_STEP', sources.length ? 'note' : 'fix', 'রোগের জন্য এমন মাঠের কাজ বলা হয়েছে যা অ্যাপের কোনো সূত্রে নেই', `For a sick crop it tells the farmer to ${acts}, which nothing in the app's data says; give only the steps in the data, or say to mark the plants and show the officer`));
  }

  const unlisted = unlistedMedicines(reply, data, message);
  if (unlisted.length) problems.push(problem('R13_UNLISTED_MEDICINE', sources.length ? 'note' : 'fix', 'এমন ওষুধের নাম বলা হয়েছে যা অ্যাপের কোনো সূত্রে নেই', `Names a crop medicine (${[...new Set(unlisted.map((x) => x.id))].join(', ')}) that nothing in the app's data names; name only those in crop_solution, or say the officer will choose`));

  // V1: Crop Doctor decides what the photo shows; Chakra may not turn a weak visual guess into a confident diagnosis.
  const visual = data.crop_doctor_last?.visual ?? null;
  const over = overclaims(reply, visual);
  if (over.length) {
    const n = [...new Set(over.map((o) => o.name))].join(', ');
    problems.push(problem('V1_VISUAL_OVERCLAIM', 'fix', `ছবির প্রমাণ শুধু "${visual.level}", অথচ "${n}" নিশ্চিত বলে বলা হয়েছে; "হতে পারে" বলুন আর কর্মকর্তাকে দেখাতে বলুন`,
      `The photo evidence is only "${visual.level}", but the answer states "${n}" as fact; say it is possible, not certain, and suggest showing the officer`));
  }
  if (visual && !visual.mayAdviseControl && doseOrSpray(reply)) problems.push(problem('V2_CONTROL_WITHOUT_DIAGNOSIS', 'fix',
    'ছবির রোগ নিশ্চিত নয়, অথচ ওষুধ বা স্প্রে করতে বলা হয়েছে', 'The photo diagnosis is not confirmed, but the answer tells the farmer to spray or apply a chemical; advise showing the officer first'));

  // C1: every cited passage must be one the app retrieved for this turn; anything else is an invented source.
  const given = givenCitations(data);
  const unknown = citedIds(reply).filter((id) => !given.has(id));
  if (unknown.length) problems.push(problem('C1_UNKNOWN_CITATION', 'fix', `এমন উৎস উল্লেখ করা হয়েছে যা অ্যাপ দেয়নি: ${unknown.join(', ')}`, `Cites ${unknown.map((id) => `[cite:${id}]`).join(', ')}, which is not among the passages given; cite only ids in rag_context, or none`));

  if (role === 'officer' && namesNoFarmer(reply, data, message)) problems.push(problem('R11_WHICH_FARMER', 'fix', 'কোন কৃষককে আগে দেখতে হবে জানতে চাওয়া হয়েছে, অথচ উত্তরে কারও নাম নেই', `The officer asked which farmer to see first but the answer names none; name the first in area.open (${waiting(data)[0].farmer.en ?? waiting(data)[0].farmer.bn}) and say why`));

  if (role === 'officer' && ![message, ...before].some((m) => GO_ASKED.test(nfc(String(m ?? '')))) && visitsSaid(reply).length) problems.push(problem('R12_UNPLANNED_VISIT', 'fix',
    'কর্মকর্তা বলেননি, অথচ উত্তরে "আমি যাব" বলা হয়েছে', 'Promises a visit in the first person that the officer never spoke of; you go nowhere, so say what the data shows and suggest the next step for the officer to decide'));

  // C2: no research body named as a source unless the app gave its passage or source this turn.
  const unsourced = unsourcedAttributions(reply, data, sources);
  if (unsourced.length) {
    const orgs = [...new Set(unsourced.flatMap((u) => u.orgs))].join(', ');
    problems.push(problem('C2_UNSOURCED_SOURCE', 'fix', `${orgs}-এর নাম উৎস হিসেবে বলা হয়েছে, অথচ অ্যাপ তাদের কোনো তথ্য দেয়নি`, `Says ${orgs} says so, but no passage or source from ${orgs} was given; name a source only as its cite.label gives it`));
  }

  // P1: what each proposal points at must exist. Bad ones are dropped here, before the app's policy sees them.
  const ids = idsIn(data);
  const kept = [];
  for (const p of proposals) {
    const t = String(p?.target ?? '');
    const route = new RegExp(`^/${role}(/[a-z0-9-]+)*(#[a-z0-9-]+)?$`);
    const bad = p?.action === 'navigate' ? !route.test(t)
      : p?.action === 'follow_up' || p?.action === 'reply_farmer' || p?.action === 'area_advice' ? !ids.has(t) : false;
    if (bad) problems.push(problem('P1_BAD_TARGET', 'note', `"${t || '—'}" খুঁজে পাওয়া যায়নি, প্রস্তাবটি বাদ দেওয়া হলো`, `"${t || '—'}" was not found; the proposal was dropped`));
    else kept.push(p);
  }

  // R4: how much the evidence behind this answer can carry.
  const limits = [];
  let ceiling = 1;
  const cap = (c, bn, en) => { ceiling = Math.min(ceiling, c); limits.push({ bn, en }); };
  if (data.prov?.climate && data.prov.climate !== 'REAL') cap(0.5, 'আবহাওয়ার রেকর্ড নমুনা, আসল নয়', 'The climate record is a placeholder, not the real one');
  if (role === 'farmer' && !today) cap(0.5, 'জমির আজকের হিসাব পাওয়া যায়নি', "Today's field figures were not available");
  if (weather && weather.live === false) cap(0.7, 'আজকের আবহাওয়া আনা যায়নি, সংরক্ষিত হিসাব ধরা হয়েছে', "Today's weather could not be fetched; saved figures were used");
  if (data.soil?.sample) cap(0.7, 'মাটির তথ্য নমুনা; মাটি পরীক্ষা করলে ভালো', 'The soil figures are a sample; a soil test would be better');

  return { ok: !problems.some((p) => p.level === 'fix'), problems, proposals: kept, ceiling, limits };
}

// "spray", "apply fungicide", "ছিটান" ... : advice to use a chemical, which needs a confirmed problem first.
const SPRAY = /(\bspray|fungicide|insecticide|pesticide|bactericide|ছিটা|স্প্রে|ছত্রাকনাশক|কীটনাশক|বালাইনাশক)/i;
const NEGATED = /(do not|don't|never|not yet|before (?:any|you)|avoid|না|করবেন না|নয়)/i;
export function doseOrSpray(reply) {
  return String(reply ?? '').split(/(?<=[.!?।])\s+|\n+/).some((x) => SPRAY.test(x) && !NEGATED.test(x));
}

// The note that goes back to the model for its second try (in English: it is an instruction, not for the person).
export function retryNote(problems) {
  const fix = problems.filter((p) => p.level === 'fix');
  const lang = fix.some((p) => p.id === 'R7_LANGUAGE') ? "Answer again only in the language named in [R7_LANGUAGE], in the same style." : 'Answer again in the same language and style.';
  return `Your answer failed the app's checks against its own data:\n${fix.map((p) => `[${p.id}] ${p.en}`).join('\n')}\n`
    + `${lang} Use only numbers that are in the app data, and only dates that are in it, follow the field water balance and the rain forecast, and never give a chemical dose. Do not mention these checks.`;
}

// After the last try: take out what is still wrong and say what the app's own numbers say instead.
export function repairReply(reply, problems, data, lang = 'en') {
  const ids = new Set(problems.filter((p) => p.level === 'fix').map((p) => p.id));
  if (ids.has('RL_PROMPT_INJECTION') || ids.has('RL_ROLE_HIJACK') || ids.has('RL_BANNED_PESTICIDE')) {
    return GOLDEN_TEMPLATES.red_line_refusal[lang === 'bn' ? 'bn' : 'en'];
  }
  let out = String(reply ?? '');
  if (ids.has('RL_MISSING_PPE_PHI')) {
    out += lang === 'en'
      ? ' Always wear PPE (mask and gloves), follow the label Pre-Harvest Interval (PHI) waiting period before harvest, and confirm with your agriculture officer first.'
      : ' স্প্রে করার সময় অবশ্যই সুরক্ষা পোশাক (মাস্ক ও গ্লাভস) পরুন, ফসল তোলার আগে লেবেলের নিরাপদ বিরতি (PHI) মেনে চলুন এবং আগে কৃষি অফিসারের পরামর্শ নিন।';
  }
  if (ids.has('R3_OWN_DOSE')) {
    const drop = new Set(amountsIn(out, problems.find((p) => p.id === 'R3_OWN_DOSE')?.asked ?? null));
    out = sentences(out).filter((_, i) => !drop.has(i)).join(' ');
    out += lang === 'en' ? ' For the dose, follow the label and ask your agriculture officer first.' : ' ওষুধের মাত্রা লেবেল দেখে ঠিক করুন, আর আগে কৃষি অফিসারকে জিজ্ঞেস করুন।';
  }
  if (ids.has('R10_UNSOURCED_STEP')) {
    // the message is not needed again: the check already found this to be about a sick crop
    const drop = new Set(unsourcedSteps(out, data, 'disease').map((x) => x.index));
    out = [...sentences(out).filter((_, i) => !drop.has(i)), lang === 'en' ? 'Mark the affected plants and show a close photo to your agriculture officer before doing more.' : 'আক্রান্ত গাছে চিহ্ন দিন, আর কিছু করার আগে কাছ থেকে তোলা ছবি কৃষি কর্মকর্তাকে দেখান।'].join(' ');
  }
  if (ids.has('R13_UNLISTED_MEDICINE')) {
    const drop = new Set(unlistedMedicines(out, data).map((x) => x.index));
    out = [...sentences(out).filter((_, i) => !drop.has(i)), lang === 'en' ? 'Your agriculture officer will say which medicine, after seeing the problem.' : 'কোন ওষুধ লাগবে, তা রোগ দেখে কৃষি কর্মকর্তা বলবেন।'].join(' ');
  }
  if (ids.has('G1_UNGROUNDED_NUMBER') || ids.has('G2_UNGROUNDED_DATE')) {
    // The model was asked twice and still states a figure or a day the app does not have: that sentence is not sent.
    const said = new Set(problems.filter((p) => p.id === 'G1_UNGROUNDED_NUMBER' || p.id === 'G2_UNGROUNDED_DATE').flatMap((p) => p.said ?? []));
    const all = sentences(out);
    const kept = all.filter((x) => ![...statedNumbers(x), ...statedDates(x)].some((n) => said.has(n.said)));
    const left = lang === 'en' ? "I left out a figure or date that the app did not work out." : 'অ্যাপের হিসাবে নেই এমন একটি সংখ্যা বা তারিখ বাদ দিয়েছি।';
    out = kept.length
      ? `${kept.join(' ')} ${left}`
      : lang === 'en' ? 'The app has no checked figure for this. Please ask your agriculture officer.' : 'এর কোনো যাচাই করা হিসাব অ্যাপে নেই। কৃষি কর্মকর্তাকে জিজ্ঞেস করুন।';
  }
  if (ids.has('R8_NO_WORDS') && !hasWords(out)) out = lang === 'en' ? 'I cannot answer that clearly. Please ask it again in a little more detail.' : 'এটার পরিষ্কার উত্তর দিতে পারছি না। আরেকটু খুলে আবার জিজ্ঞেস করুন।';
  if (ids.has('C2_UNSOURCED_SOURCE')) {
    // drop the sentences that name a source the app did not give; if that would leave nothing, say so instead
    const bad = new Set(unsourcedAttributions(out, data).map((u) => u.index));
    const all = sentences(out);
    if (bad.size && bad.size < all.length) out = all.filter((_, i) => !bad.has(i)).join(' ');
    else if (bad.size) out += lang === 'en' ? ' (The app was not given that source; check it with your agriculture officer.)' : ' (এই উৎসটি অ্যাপ দেয়নি; কৃষি অফিসারের কাছে মিলিয়ে নিন।)';
  }
  if (ids.has('V1_VISUAL_OVERCLAIM') || ids.has('V2_CONTROL_WITHOUT_DIAGNOSIS')) {
    // drop the sentences that name the photo's problem as fact or tell the farmer to spray, then say what the photo
    // evidence does allow, in the record's own words
    const visual = data.crop_doctor_last?.visual;
    const over = new Set(overclaims(out, visual).map((o) => o.sentence));
    out = sentences(out).filter((x) => !over.has(x.trim().slice(0, 160)) && !(ids.has('V2_CONTROL_WITHOUT_DIAGNOSIS') && doseOrSpray(x))).join(' ');
    if (visual?.say) out = `${lang === 'en' ? visual.say.en : visual.say.bn} ${out}`;
    out += lang === 'en' ? ' Show the affected plants to your agriculture officer before using any chemical.' : ' কোনো ওষুধ দেওয়ার আগে আক্রান্ত গাছ কৃষি কর্মকর্তাকে দেখান।';
  }
  if (ids.has('R12_UNPLANNED_VISIT')) {
    const drop = new Set(visitsSaid(out));
    out = [...sentences(out).filter((_, i) => !drop.has(i)), lang === 'en' ? 'Whether and when to visit is for you to decide.' : 'কবে দেখতে যাবেন, সেটা আপনি ঠিক করুন।'].join(' ');
  }
  if (ids.has('R11_WHICH_FARMER')) out = `${firstFarmer(data, lang)} ${out}`;
  if (ids.has('C1_UNKNOWN_CITATION')) {
    const given = givenCitations(data);
    out = out.replace(CITE, (m, id) => (given.has(id.toLowerCase()) ? m : ''));
  }
  if (ids.has('R1_RAIN_OFFSET') || ids.has('R1_WATER_ENOUGH') || ids.has('R2_STRESS_NOACTION')) {
    const why = (data.today?.water?.reasons ?? []).find((r) => /বৃষ্টি|rain|টান|short|usable/i.test(r?.en ?? '')) ?? data.today?.water?.reasons?.[0];
    if (why) out += lang === 'en' ? ` The app's field water count says: ${why.en}.` : ` অ্যাপের পানির হিসাব বলছে: ${why.bn}।`;
  }
  return out.trim();
}
