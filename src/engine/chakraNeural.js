// ChakraLLM, neural path: an on-device language model (src/ai/localLLM.js, WebGPU; MLX on a Mac for the eval) writes
// the answer from the same app data and retrieved passages the cloud agent gets, and every answer goes through the
// same checks (replyCheck.js). A failed check is asked for once more with the problems named, then repaired; if it
// still fails, the rule engine (chakraLLM.js via the voice brain) answers instead and the reply says so.
// Pure: the model is passed in as llm(messages) -> Promise<string>, so this runs in Node tests with a stub.
import { searchRAG, mayRead } from './chakraLLM.js';
import { checkReply, retryNote, repairReply, stripCitations } from './replyCheck.js';
import { bnDigits } from './dates.js';

// The facts a small model can hold. The key ones first, as short sentences in the person's language (a 2B model
// misses a crop name buried in JSON: the first run asked "which crop?" though the plan said lentil); then the
// sections the cloud agent sends, cut to a size it reads well.
const SECTIONS = ['farmer', 'today', 'plan', 'soil', 'rotation', 'advisories', 'compare'];
const pick = (o, lang) => (o == null ? null : typeof o === 'object' ? (o[lang] ?? o.en ?? null) : o);
export function keyFacts(data, lang = 'bn') {
  const p = data?.plan, t = data?.today, so = data?.soil, ro = data?.rotation, f = data?.farmer;
  const L = (bn, en) => (lang === 'en' ? en : bn);
  const out = [];
  if (p?.crop) out.push(L(`এই মৌসুমের ফসল: ${pick(p.crop, 'bn')}`, `Crop this season: ${pick(p.crop, 'en')}`) + (p.plantDate ? L(`, লাগানোর দিন ${pick(p.plantDate, 'bn')}`, `, planting ${pick(p.plantDate, 'en')}`) : ''));
  if (p?.harvest?.start) out.push(L(`কাটার সময়: ${pick(p.harvest.start, 'bn')} – ${pick(p.harvest.end, 'bn')}`, `Harvest: ${pick(p.harvest.start, 'en')} – ${pick(p.harvest.end, 'en')}`));
  // plan.yield is for the whole field (harvest.js yieldRange over the field's area), not per bigha: say so, with the
  // size, as the rule engine does ("On 2 bigha ... 11 maund"). The first eval wrote "11 maunds per bigha" from a
  // label that said so wrongly.
  if (p?.yield?.maundLow != null) {
    const y = `${p.yield.maundLow}${p.yield.maundHigh !== p.yield.maundLow ? `–${p.yield.maundHigh}` : ''}`;
    const size = f?.areaBigha != null ? L(` (${f.areaBigha} বিঘা)`, ` (${f.areaBigha} bigha)`) : '';
    out.push(L(`অ্যাপের হিসাবে পুরো জমিতে${size} মোট ফলন: ${y} মণ`, `App's yield estimate for the whole field${size}: ${y} maunds in total`));
  }
  if (t?.stage) out.push(L(`ফসলের অবস্থা: ${pick(t.stage, 'bn')}, লাগানোর ${t.daysAfter ?? '?'} দিন পর`, `Crop stage: ${pick(t.stage, 'en')}, ${t.daysAfter ?? '?'} days after planting`));
  if (t?.water?.color) {
    const w = { GREEN: L('পানি যথেষ্ট, এখন সেচ লাগবে না', 'enough water, no irrigation needed now'), YELLOW: L('পানি কমছে, মাটি দেখে সেচের জন্য তৈরি থাকুন', 'water getting low, check the soil and be ready to irrigate'), RED: L('পানির টান, সেচ দরকার', 'water stress, irrigate') }[t.water.color] ?? t.water.color;
    out.push(L(`জমির পানির হিসাব: ${w}`, `Field water balance: ${w}`) + (t.water.reasons?.length ? ` (${t.water.reasons.map((r) => pick(r, lang)).join('; ')})` : ''));
  }
  // Weather marked live: false is not a forecast for this field (demo or stand-in figures); the rule engine then says it
  // could not fetch the weather, and so must this path. The first fresh eval stated "0 mm in the next 3 days" from it.
  if (t?.weather && t.weather.live !== false) out.push(L(`গত ৭ দিনের বৃষ্টি ${t.weather.rain7} মিমি, আগামী ৩ দিনে ${t.weather.rainNext3} মিমি, সর্বোচ্চ তাপমাত্রা ${t.weather.tmax}°সে`, `Rain past 7 days ${t.weather.rain7} mm, next 3 days ${t.weather.rainNext3} mm, top temperature ${t.weather.tmax}°C`) + (t.weather.saved ? L(' (আগের সংরক্ষিত কপি)', ' (saved copy, not today\'s)') : ''));
  else if (t?.weather) out.push(L('এখন জমির আবহাওয়ার পূর্বাভাস পাওয়া যায়নি; বৃষ্টি বা তাপমাত্রার কোনো সংখ্যা বলবেন না', 'The weather forecast for the field could not be fetched now; do not state any rain or temperature figure'));
  if (so?.ph != null) out.push(L(`মাটি: pH ${so.ph}, জৈব পদার্থ ${so.om}%`, `Soil: pH ${so.ph}, organic matter ${so.om}%`) + (so.notes?.length ? ` (${so.notes.map((n) => pick(n, lang)).join('; ')})` : '') + (so.sample ? L(' — নমুনা তথ্য', ' — sample data') : ''));
  if (ro?.best?.crop) out.push(L(`পরের ফসলের জন্য ভালো: ${pick(ro.best.crop, 'bn')}`, `Best next crop: ${pick(ro.best.crop, 'en')}`) + (ro.best.why?.[0] ? ` (${pick(ro.best.why[0], lang)})` : ''));
  if (f?.areaBigha) out.push(L(`জমি: ${f.areaBigha} বিঘা, সেচের উৎস ${pick(f.irrigation, 'bn') ?? '?'}`, `Land: ${f.areaBigha} bigha, irrigation from ${pick(f.irrigation, 'en') ?? '?'}`));
  return out.map((x) => `- ${lang === 'en' ? x : bnDigits(x)}`).join('\n');
}
export function factsFor(data, maxChars = 2500, lang = 'bn') {
  const head = keyFacts(data, lang);
  const out = [];
  for (const k of SECTIONS) {
    if (data?.[k] == null) continue;
    // the raw figures of weather that is not live stay out too, not only out of the key facts
    const v = k === 'today' && data.today.weather?.live === false ? { ...data.today, weather: { live: false } } : data[k];
    out.push(`${k}: ${JSON.stringify(v)}`);
  }
  let s = out.join('\n');
  if (s.length > maxChars) s = `${s.slice(0, maxChars)} …`;
  return head ? `${head}\n\nDetails:\n${s}` : s;
}

// Retrieval always returns its top passages, related or not, and a 2B model cites what it is handed (the first eval
// cited AWD passages for a heat question). So a passage is offered only when it shares a topic with the question, and
// a crop's own guide or harvest record only when it is about this farmer's crop or the next crop the app suggests.
export const TOPICS = {
  water: /irrigat|water|\bawd\b|wetting|সেচ|পানি|ভেজানো|শুকানো/i,
  heat: /\bheat|\bhot\b|temperatur|গরম|তাপ/i,
  yield: /yield|maund|ফলন|মণ/i,
  money: /price|earn|profit|market|income|দাম|লাভ|টাকা|বাজার/i,
  soil: /soil|acid|\bph\b|মাটি|অম্ল/i,
  fertiliser: /urea|fertili[sz]|ইউরিয়া|সার\b/i,
  disease: /blast|fungicid|disease|pest|ব্লাস্ট|রোগ|ছত্রাক|পোকা/i,
  cropChoice: /which crop|what (should|to) (i )?(grow|plant)|next crop|rotation|কোন ফসল|কী লাগা|পরের ফসল|ফসলচক্র|শস্য পর্যায়/i,
};
const topicsOf = (t) => new Set(Object.entries(TOPICS).filter(([, re]) => re.test(t ?? '')).map(([k]) => k));
const CROP_SPECIFIC = /^(Crop Guide|Harvest record)\s*:/i;
const namesOf = (...cs) => cs.flatMap((c) => (c == null ? [] : typeof c === 'object' ? [c.en, c.bn] : [c]))
  .filter(Boolean).map((c) => String(c).toLowerCase().replace(/\s*\(.*$/, '').trim()).filter((c) => c.length > 1);
// The crop a pest or disease page is about: "জাব পোকা (Aphids) on Lentil", "জাব পোকা — সরিষা (DAE BAMIS)",
// or its citation title "BAMIS বালাই তথ্য - মসুর".
export function pestPageCrop(p) {
  const t = p?.title ?? '';
  return (t.match(/\bon ([A-Za-z][A-Za-z ]+)$/)?.[1] ?? t.match(/—\s*([^()]+?)\s*\(DAE BAMIS\)/)?.[1]
    ?? p?.cite?.title?.match(/^BAMIS .*-\s*(.+)$/)?.[1] ?? null)?.toLowerCase().trim() ?? null;
}
// Same crop when a word of one name is a word of the other ("ধান আমন" and "বোরো ধান" are both rice).
const sameCrop = (a, names) => names.some((n) => n === a || a.split(/\s+/).some((w) => w.length > 1 && n.split(/\s+/).includes(w)));
export function relevantPassages(question, passages, data) {
  const want = topicsOf(question);
  const crops = namesOf(data?.plan?.crop, data?.rotation?.best?.crop);
  // A pest or disease page (and its dose) is only for the crop in the field now, never another crop's or the next
  // one's: the fresh eval handed a mustard farmer the lentil aphid page and the model quoted its malathion dose.
  const now = namesOf(data?.plan?.crop);
  return passages.filter((p) => {
    const text = `${p.title ?? ''} ${p.en ?? ''} ${p.bn ?? ''}`;
    if (CROP_SPECIFIC.test(p.title ?? '') && !crops.some((c) => text.toLowerCase().includes(c))) return false;
    const pc = pestPageCrop(p);
    if (pc && now.length && !sameCrop(pc, now)) return false;
    // A question with no known topic gets only this crop's own guide or record: the fresh eval asked a mustard farmer
    // "what am I growing" and the model cited a rice water-saving (AWD) passage it had been handed.
    if (!want.size) return CROP_SPECIFIC.test(p.title ?? '');
    // a passage is about what its title says; its body counts only when the title names no topic (an AWD page says
    // "below the soil" and was offered for a soil-health question)
    const fromTitle = topicsOf(p.title);
    const has = fromTitle.size ? fromTitle : topicsOf(text);
    return [...want].some((k) => has.has(k));
  });
}
export function passagesFor(question, data) {
  const given = data?.rag_context ?? searchRAG(question, { topK: 3, allow: mayRead() }).map((h) => ({ id: h.id, title: h.title, bn: h.bn, en: h.en, ...(h.metadata?.cite ? { cite: h.metadata.cite } : {}) }));
  return relevantPassages(question, given, data).slice(0, 4);
}

export function neuralMessages({ question, data, lang = 'bn', role = 'farmer', note = null }) {
  const L = lang === 'en' ? 'English' : 'Bangla (বাংলা)';
  const passages = passagesFor(question, data).map((p) => `[${p.cite ? `cite:${p.cite.id}` : p.id}] ${p.title ?? ''}: ${(lang === 'en' ? p.en : p.bn) ?? p.en ?? ''}`.slice(0, 600)).join('\n');
  const system = [
    `You are Chakra, the farm assistant in the Agros app for a Bangladeshi ${role === 'farmer' ? 'smallholder farmer' : 'agriculture officer'}.`,
    `Answer only in ${L}, in two to four short sentences a farmer understands.`,
    'Use only the FACTS and PASSAGES below. Every number you write must appear in them; never invent an amount, price, date or yield.',
    'The FACTS are about this farmer\'s own field and come first; use a PASSAGE only if it answers this exact question. If a passage marked [cite:<id>] supports a sentence, end that sentence with that marker. Never name an institute unless a passage is from it.',
    'Do not ask which crop: the crop is in the FACTS.',
    'Never give a pesticide or fertiliser dose of your own; say to follow the label and ask the agriculture officer.',
    'If the facts do not answer the question, say so and suggest asking the agriculture officer.',
  ].join('\n');
  const user = `FACTS (from the app):\n${factsFor(data, 2500, lang)}\n\nPASSAGES:\n${passages || '(none)'}\n\nQUESTION: ${question}${note ? `\n\nYour last answer was not accepted: ${note}\nWrite it again, fixing that.` : ''}`;
  return [{ role: 'system', content: system }, { role: 'user', content: user }];
}

// Thinking text and internal markers ([chunk_24], [soil], [rotation.best.why]) are never shown to the farmer; only [cite:<id>] stays.
const clean = (t) => String(t ?? '').replace(/<think>[\s\S]*?<\/think>/g, '').replace(/\s*\[(?!cite:)[a-z_][\w.]*\]/gi, '').trim();

/**
 * One answer from the neural path. Returns { reply, source: 'neural'|'neural-repaired'|'rules', attempts, problems }.
 * rules(question) -> string is the rule engine's answer, used when the model's answer cannot be made to pass.
 */
export async function answerNeural({ question, data = {}, lang = 'bn', role = 'farmer', llm, rules = null }) {
  let note = null, last = null;
  for (let attempt = 1; attempt <= 2; attempt++) {
    const reply = clean(await llm(neuralMessages({ question, data, lang, role, note })));
    const check = checkReply({ reply, data, role, message: question, lang });
    last = { reply, check };
    if (reply && check.problems.every((p) => p.level !== 'fix')) return { reply, source: 'neural', attempts: attempt, problems: check.problems };
    note = retryNote(check.problems);
  }
  const repaired = repairReply(last.reply, last.check.problems, data, lang);
  const again = checkReply({ reply: repaired, data, role, message: question, lang });
  // a figure or a day made up twice: the rule engine's full answer beats the model's answer with a hole in it
  const madeUp = rules && last.check.problems.some((p) => p.id === 'G1_UNGROUNDED_NUMBER' || p.id === 'G2_UNGROUNDED_DATE');
  if (!madeUp && repaired && again.problems.every((p) => p.level !== 'fix')) return { reply: repaired, source: 'neural-repaired', attempts: 2, problems: again.problems };
  const fallback = rules ? rules(question) : null;
  return { reply: fallback ?? '', source: 'rules', attempts: 2, problems: last.check.problems, rejected: stripCitations(last.reply) };
}

// For the fresh eval set (scripts/build/chakra_fresh_eval.json): does a reply state the app's value at `path`?
// A number: in Latin or Bangla digits, not part of a longer number (0 mm of rain also counts as "no rain").
// A name: its English or Bangla text without the bracket part, spaces ignored. A date ("1 Feb", "১ ফেব্রুয়ারি"): its
// day and the month's first three letters. Strict on purpose: a vague answer does not state the fact.
const BN = '০১২৩৪৫৬৭৮৯';
const fromBn = (s) => String(s).replace(/[০-৯]/g, (d) => BN.indexOf(d));
export function valueAt(data, path) { return path.split('.').reduce((o, k) => (o == null ? o : o[k]), data); }
export function statesFact(reply, value, lang = 'en', path = '') {
  const r = fromBn(String(reply ?? '')).toLowerCase();
  if (value == null) return false;
  if (typeof value === 'number') {
    const v = String(value);
    if (new RegExp(`(?<![\\d.])${v.replace('.', '\\.')}(?![\\d]|\\.\\d)`).test(r)) return true;
    return value === 0 && /rain/.test(path) && /\bno rain|not (expected to )?rain|বৃষ্টি (হবে না|নেই|হওয়ার (সম্ভাবনা|কথা) নেই)/.test(r);
  }
  const text = typeof value === 'object' ? (value[lang] ?? value.en) : value;
  const t = fromBn(String(text ?? '')).toLowerCase().replace(/\s*\(.*$/, '').trim();
  if (!t) return false;
  if (/\d/.test(t)) {
    const nums = t.match(/\d+/g), words = t.match(/[a-zঀ-৿]+/g) ?? [];
    return nums.every((n) => new RegExp(`(?<!\\d)${n}(?!\\d)`).test(r)) && words.every((w) => r.includes(w.slice(0, /[a-z]/.test(w) ? 3 : w.length)));
  }
  return r.replace(/\s+/g, '').includes(t.replace(/\s+/g, ''));
}
