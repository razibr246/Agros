// ChakraLLM, neural path: an on-device language model (src/ai/localLLM.js, WebGPU; MLX on a Mac for the eval) writes
// the answer from the same app data and retrieved passages the cloud agent gets, and every answer goes through the
// same checks (replyCheck.js). A failed check is asked for once more with the problems named, then repaired; if it
// still fails, the rule engine (chakraLLM.js via the voice brain) answers instead and the reply says so.
// Pure: the model is passed in as llm(messages) -> Promise<string>, so this runs in Node tests with a stub.
import { searchRAG } from './chakraLLM.js';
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
  if (t?.weather) out.push(L(`গত ৭ দিনের বৃষ্টি ${t.weather.rain7} মিমি, আগামী ৩ দিনে ${t.weather.rainNext3} মিমি, সর্বোচ্চ তাপমাত্রা ${t.weather.tmax}°সে`, `Rain past 7 days ${t.weather.rain7} mm, next 3 days ${t.weather.rainNext3} mm, top temperature ${t.weather.tmax}°C`));
  if (so?.ph != null) out.push(L(`মাটি: pH ${so.ph}, জৈব পদার্থ ${so.om}%`, `Soil: pH ${so.ph}, organic matter ${so.om}%`) + (so.notes?.length ? ` (${so.notes.map((n) => pick(n, lang)).join('; ')})` : '') + (so.sample ? L(' — নমুনা তথ্য', ' — sample data') : ''));
  if (ro?.best?.crop) out.push(L(`পরের ফসলের জন্য ভালো: ${pick(ro.best.crop, 'bn')}`, `Best next crop: ${pick(ro.best.crop, 'en')}`) + (ro.best.why?.[0] ? ` (${pick(ro.best.why[0], lang)})` : ''));
  if (f?.areaBigha) out.push(L(`জমি: ${f.areaBigha} বিঘা, সেচের উৎস ${pick(f.irrigation, 'bn') ?? '?'}`, `Land: ${f.areaBigha} bigha, irrigation from ${pick(f.irrigation, 'en') ?? '?'}`));
  return out.map((x) => `- ${lang === 'en' ? x : bnDigits(x)}`).join('\n');
}
export function factsFor(data, maxChars = 2500, lang = 'bn') {
  const head = keyFacts(data, lang);
  const out = [];
  for (const k of SECTIONS) if (data?.[k] != null) out.push(`${k}: ${JSON.stringify(data[k])}`);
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
export function relevantPassages(question, passages, data) {
  const want = topicsOf(question);
  const crops = [data?.plan?.crop, data?.rotation?.best?.crop].flatMap((c) => (c == null ? [] : typeof c === 'object' ? [c.en, c.bn] : [c]))
    .filter(Boolean).map((c) => String(c).toLowerCase().replace(/\s*\(.*$/, '').trim()).filter((c) => c.length > 1);
  return passages.filter((p) => {
    const text = `${p.title ?? ''} ${p.en ?? ''} ${p.bn ?? ''}`;
    if (CROP_SPECIFIC.test(p.title ?? '') && !crops.some((c) => text.toLowerCase().includes(c))) return false;
    if (!want.size) return true;
    const has = topicsOf(text);
    return [...want].some((k) => has.has(k));
  });
}
export function passagesFor(question, data) {
  const given = data?.rag_context ?? searchRAG(question, { topK: 3 }).map((h) => ({ id: h.id, title: h.title, bn: h.bn, en: h.en, ...(h.metadata?.cite ? { cite: h.metadata.cite } : {}) }));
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

// Thinking text and internal markers ([chunk_24], [soil]) are never shown to the farmer; only [cite:<id>] stays.
const clean = (t) => String(t ?? '').replace(/<think>[\s\S]*?<\/think>/g, '').replace(/\s*\[(?!cite:)[a-z_]+(?:_\d+)?\]/gi, '').trim();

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
  if (repaired && again.problems.every((p) => p.level !== 'fix')) return { reply: repaired, source: 'neural-repaired', attempts: 2, problems: again.problems };
  const fallback = rules ? rules(question) : null;
  return { reply: fallback ?? '', source: 'rules', attempts: 2, problems: last.check.problems, rejected: stripCitations(last.reply) };
}
