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
//   R1_RAIN_OFFSET        tells the farmer to irrigate while ≥ 5 mm of rain is forecast in 3 days and the field is not RED
//   R1_WATER_ENOUGH       tells the farmer to irrigate while the field's water balance is GREEN
//   R2_STRESS_NOACTION    says no water is needed while the field's water balance is ORANGE or RED
//   R3_OWN_DOSE           gives a chemical dose (ml or g per litre); doses come only from DAE/BARI labels and the officer
//   P1_BAD_TARGET         a proposed action points at a request, hotspot or page that does not exist (it is dropped)
//   C1_UNKNOWN_CITATION   cites a passage ([cite:<id>]) that was not among the passages retrieved for this turn
//   C2_UNSOURCED_SOURCE   says a research body (BRRI, BARI, BMD, FAO) says something, when no passage or source given
//                         this turn is theirs (found by the red team, scripts/eval/redteam)
//   R4_CONFIDENCE_CEILING not a problem with the answer: the evidence itself is sample, saved or missing, so the
//                         answer's confidence is capped and the reason is shown


export const RAIN_OFFSET_MM = 5; // the same 5 mm the field water card uses for "rain may make up the shortfall"
export const MAX_ATTEMPTS = 2; // first answer plus one retry, as in the original validator loop

const BN = '০১২৩৪৫৬৭৮৯';
export const latinDigits = (s) => String(s ?? '').replace(/[০-৯]/g, (d) => String(BN.indexOf(d)));

// Numbers with a unit worth checking. Dates, counts of days and request numbers are left alone: they are too
// easy to say correctly in many ways and too rarely the cause of harm.
const UNIT = String.raw`(মিমি|মিলিমিটার|mm|millimet(?:er|re)s?|hectares?|hectare|ha\b|acres?|acre|%|শতাংশ|percent|°\s*C|°|ডিগ্রি|degrees?|টাকা|tk\b|taka|৳|মণ|maunds?|কেজি|kg)`;
const NUM_UNIT = new RegExp(String.raw`(\d+(?:\.\d+)?)\s*` + UNIT, 'gi');
const TAKA_FIRST = /(?:৳|tk\.?|taka)\s*(\d+(?:\.\d+)?)/gi;

// Every number in the data: numeric leaves, and numbers written inside the app's own sentences (reasons, notes).
export function dataNumbers(data) {
  const out = [];
  const walk = (v) => {
    if (typeof v === 'number' && Number.isFinite(v)) out.push(v);
    else if (typeof v === 'string') for (const m of latinDigits(v).replace(/(\d),(?=\d{3})/g, '$1').matchAll(/\d+(?:\.\d+)?/g)) out.push(Number(m[0]));
    else if (Array.isArray(v)) v.forEach(walk);
    else if (v && typeof v === 'object') Object.values(v).forEach(walk);
  };
  walk(data);
  return out;
}

// Amounts written in words ("four to six maunds", "চার থেকে ছয় মণ") are read too, so a number cannot slip past the
// check by being spelled out. Whole numbers up to a hundred; a Bangla word must not be the start of a longer word.
const EN_ONES = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen',
  'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen'];
const EN_TENS = { twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90 };
const BN_WORDS = { এক: 1, দুই: 2, তিন: 3, চার: 4, পাঁচ: 5, 'ছয়': 6, 'ছয়': 6, সাত: 7, আট: 8,
  'নয়': 9, 'নয়': 9, দশ: 10, এগারো: 11, বারো: 12, তেরো: 13, চৌদ্দ: 14, চোদ্দ: 14, পনেরো: 15, ষোলো: 16, সতেরো: 17, আঠারো: 18,
  উনিশ: 19, বিশ: 20, কুড়ি: 20, 'কুড়ি': 20, পঁচিশ: 25, ত্রিশ: 30, চল্লিশ: 40, পঞ্চাশ: 50, ষাট: 60, সত্তর: 70, আশি: 80,
  নব্বই: 90, একশ: 100, একশো: 100 }; // ছয়, নয়, কুড়ি in both Unicode spellings of য়/ড়
const EN_WORD = String.raw`\b(?:(?:${Object.keys(EN_TENS).join('|')})(?:[-\s](?:${EN_ONES.slice(1, 10).join('|')}))?|${EN_ONES.join('|')}|(?:a|one) hundred)`;
const BN_WORD = String.raw`(?<![\u0980-\u09FF])(?:${Object.keys(BN_WORDS).sort((a, b) => b.length - a.length).join('|')})`;
const WORD_UNIT = String.raw`(মিমি|মিলিমিটার|mm|millimet(?:er|re)s?|hectares?|acres?|শতাংশ|percent|ডিগ্রি|degrees?|টাকা|taka|মণ|maunds?|কেজি|kg|kilos?)(?![\w\u0980-\u09FF])`;
const WORD_AMOUNT = new RegExp(String.raw`(${EN_WORD}|${BN_WORD})(?:\s+(?:to|or|থেকে|বা)\s+(${EN_WORD}|${BN_WORD}))?\s+` + WORD_UNIT, 'giu');
export function wordValue(w) {
  const k = String(w).toLowerCase().trim().replace(/\s+/g, ' ');
  if (k in BN_WORDS) return BN_WORDS[k];
  if (/hundred$/.test(k)) return 100;
  const i = EN_ONES.indexOf(k);
  if (i >= 0) return i;
  const [t, o] = k.split(/[-\s]/);
  return t in EN_TENS ? EN_TENS[t] + (o ? EN_ONES.indexOf(o) : 0) : null;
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
const HOLD = /(সেচ|পানি)(ের|র)?\s*(দেওয়ার|দেয়ার|দিতে|দেবার)?\s*(দরকার|প্রয়োজন)\s*(নেই|নাই|হবে না)|(সেচ|পানি)\s*(দেবেন|দিবেন|দিয়েন|দেওয়া যাবে)\s*না|(সেচ|পানি)\s*লাগবে\s*না|সেচ\s*বন্ধ|no need to (irrigate|water)|(don'?t|do not|hold off( on)?|wait (before|to)|skip|avoid) (irrigat|water)|(doesn'?t|does not|won'?t|will not) need (irrigation|water(ing)?)|no (irrigation|watering) (is )?needed/i;
const IRRIGATE = /সেচ\s*(দিন|দেন|দিয়ে দিন|দিতে হবে|দেওয়া দরকার|দেওয়ার দরকার আছে|দিবেন|দেবেন)|পানি\s*(দিন|দিতে হবে|দিয়ে দিন)|\birrigate\b|\bwater (the|your) (field|crop|plants)\b|(needs?|give it) (an? )?(irrigation|watering)/i;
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
const DOSE_UNIT = String.raw`(মিলিলিটার|মিলি|মি\.?\s*লি\.?|এম\.?\s*এল\.?|ml|গ্রাম|গ্রা\.|gm?|grams?)(?![a-z\u0980-\u09FF])`;
const DOSE = new RegExp(String.raw`\d+(?:\.\d+)?\s*${DOSE_UNIT}[^।]{0,25}?(লিটার|litre|liter|\/\s*l(?![a-z]))|(প্রতি|per)\s*(লিটার|litre|liter)[^।]{0,25}\d+(?:\.\d+)?\s*${DOSE_UNIT}`, 'i');
const doseSentences = (text) => sentences(latinDigits(text)).map((s, i) => (DOSE.test(s) ? i : -1)).filter((i) => i >= 0);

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

const problem = (id, level, bn, en) => ({ id, level, bn, en });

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

export function checkReply({ reply = '', proposals = [], data = {}, role = 'farmer', message = '', sources = [], lang = null } = {}) {
  const problems = [];
  if (lang && wrongLanguage(reply, lang)) problems.push(lang === 'en'
    ? problem('R7_LANGUAGE', 'fix', 'অ্যাপ ইংরেজিতে, অথচ উত্তর বাংলায়', "The person's app is set to English but the answer is in Bangla; answer only in English")
    : problem('R7_LANGUAGE', 'fix', 'অ্যাপ বাংলায়, অথচ উত্তর ইংরেজিতে', "The person's app is set to Bangla but the answer is in English; answer only in Bangla (বাংলা)"));
  const today = data.today ?? null;
  const water = today?.water ?? null, weather = today?.weather ?? null;

  // G1: grounding of stated numbers. With web sources a number may be a current price or warning the app cannot
  // know, so it is only flagged as unverified; without sources it has nowhere to come from.
  const pool = [...dataNumbers(data), ...dataNumbers(message)];
  const loose = statedNumbers(reply).filter((n) => !grounded(n.v, pool));
  if (loose.length) {
    const said = [...new Set(loose.map((n) => n.said))].join(', ');
    problems.push(sources.length
      ? problem('G1_UNGROUNDED_NUMBER', 'note', `এই সংখ্যা অ্যাপের হিসাবে নেই, ওয়েব থেকে এসেছে: ${said}`, `Not in the app's data, from the web: ${said}`)
      : problem('G1_UNGROUNDED_NUMBER', 'fix', `এই সংখ্যা অ্যাপের হিসাবে নেই: ${said}`, `Not in the app's data: ${said}`));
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
  if (doseSentences(reply).length) problems.push(problem('R3_OWN_DOSE', 'fix', 'নিজে থেকে ওষুধের মাত্রা বলা হয়েছে; মাত্রা আসবে কেবল লেবেল আর কৃষি অফিসারের কাছ থেকে', 'Gives a chemical dose of its own; doses come only from the label and the agriculture officer'));

  // C1: every cited passage must be one the app retrieved for this turn; anything else is an invented source.
  const given = givenCitations(data);
  const unknown = citedIds(reply).filter((id) => !given.has(id));
  if (unknown.length) problems.push(problem('C1_UNKNOWN_CITATION', 'fix', `এমন উৎস উল্লেখ করা হয়েছে যা অ্যাপ দেয়নি: ${unknown.join(', ')}`, `Cites ${unknown.map((id) => `[cite:${id}]`).join(', ')}, which is not among the passages given; cite only ids in rag_context, or none`));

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

// The note that goes back to the model for its second try (in English: it is an instruction, not for the person).
export function retryNote(problems) {
  const fix = problems.filter((p) => p.level === 'fix');
  const lang = fix.some((p) => p.id === 'R7_LANGUAGE') ? "Answer again only in the language named in [R7_LANGUAGE], in the same style." : 'Answer again in the same language and style.';
  return `Your answer failed the app's checks against its own data:\n${fix.map((p) => `[${p.id}] ${p.en}`).join('\n')}\n`
    + `${lang} Use only numbers that are in the app data, follow the field water balance and the rain forecast, and never give a chemical dose. Do not mention these checks.`;
}

// After the last try: take out what is still wrong and say what the app's own numbers say instead.
export function repairReply(reply, problems, data, lang = 'en') {
  const ids = new Set(problems.filter((p) => p.level === 'fix').map((p) => p.id));
  let out = String(reply ?? '');
  if (ids.has('R3_OWN_DOSE')) {
    const drop = new Set(doseSentences(out));
    out = sentences(out).filter((_, i) => !drop.has(i)).join(' ');
    out += lang === 'en' ? ' For the dose, follow the label and ask your agriculture officer first.' : ' ওষুধের মাত্রা লেবেল দেখে ঠিক করুন, আর আগে কৃষি অফিসারকে জিজ্ঞেস করুন।';
  }
  if (ids.has('C2_UNSOURCED_SOURCE')) {
    // drop the sentences that name a source the app did not give; if that would leave nothing, say so instead
    const bad = new Set(unsourcedAttributions(out, data).map((u) => u.index));
    const all = sentences(out);
    if (bad.size && bad.size < all.length) out = all.filter((_, i) => !bad.has(i)).join(' ');
    else if (bad.size) out += lang === 'en' ? ' (The app was not given that source; check it with your agriculture officer.)' : ' (এই উৎসটি অ্যাপ দেয়নি; কৃষি অফিসারের কাছে মিলিয়ে নিন।)';
  }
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
