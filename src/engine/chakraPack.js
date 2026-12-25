// What a model with a small context is sent (Qwen, GLM, GPT-OSS and Gemma on the free host, Agros's own Llama, the Hugging Face fallback).
// Until 26 Dec 2026 the copy was cut from the front to a number of characters: of the 21 sections of one real question Qwen got none and the
// others the last five, never today's water or weather, and not one earlier turn. Now the room is filled by worth: the question whole, the
// newest turns, a digest of the older ones, then the sections the question is about, in one language, each cut at its own edges so the JSON
// stays whole. Sections with no room are named, so the model can say it was not shown them. Pure and tested (chakraPack.test.js); the answer
// is still checked against the full data (replyCheck.js).
import { APP_DATA_MARK, estTokens } from './chakraLimits.js';

const size = (v) => JSON.stringify(v)?.length ?? 0;
const isPair = (v) => v && typeof v === 'object' && !Array.isArray(v) && typeof v.bn === 'string' && typeof v.en === 'string';

/** The same data in one language, numbers to two decimals, without empty entries: about half the characters. */
export function lighten(v, lang) {
  if (typeof v === 'number') return Number.isInteger(v) ? v : Number(v.toFixed(2));
  if (Array.isArray(v)) return v.map((x) => lighten(x, lang)).filter((x) => x !== undefined);
  if (!v || typeof v !== 'object') return v === null || v === '' ? undefined : v;
  if (isPair(v) && Object.keys(v).length === 2) return v[lang] || v.en || v.bn;
  const out = {};
  for (const [k, x] of Object.entries(v)) {
    if (isPair(v) && (k === 'bn' || k === 'en') && k !== lang) continue; // a passage: { id, title, bn, en }
    const y = lighten(x, lang);
    if (y !== undefined && !(Array.isArray(y) && !y.length)) out[k] = y;
  }
  return out;
}

/** The part of a value that fits in `room` characters of JSON: whole list items and whole fields, a long text cut with "…". */
export function shrink(v, room) {
  if (size(v) <= room) return v;
  if (typeof v === 'string') {
    if (room <= 40) return undefined;
    let n = room - 4;
    while (n > 0 && size(`${v.slice(0, n)}…`) > room) n -= Math.max(1, size(`${v.slice(0, n)}…`) - room >> 1); // quotes and new lines take two places
    return n > 0 ? `${v.slice(0, n)}…` : undefined;
  }
  if (!v || typeof v !== 'object') return undefined;
  let left = room - 2;
  if (Array.isArray(v)) {
    const out = [];
    for (const x of v) {
      const y = size(x) + 1 <= left ? x : out.length ? undefined : shrink(x, left - 1);
      if (y === undefined) break;
      out.push(y); left -= size(y) + 1;
    }
    return out.length ? out : undefined;
  }
  const out = {};
  // the short facts first (counts, names, dates), then the long lists share what is left
  const all = Object.entries(v), short = new Set(all.filter(([, x]) => size(x) <= 160).map(([k]) => k));
  for (const [k, x] of [...all.filter(([k]) => short.has(k)), ...all.filter(([k]) => !short.has(k))]) {
    const y = shrink(x, left - k.length - 4);
    if (y === undefined) continue;
    out[k] = y; left -= size(y) + k.length + 4;
  }
  return Object.keys(out).length ? out : undefined;
}

// Always worth its room, in this order; then what the question is about.
const FIRST = ['crop_solution', 'crop_doctor_last', 'asked_field', 'asked_farmer', 'today', 'farmer', 'plan'];
const ABOUT = {
  today: /পানি|সেচ|বৃষ্টি|আবহাওয়া|গরম|শীত|ঠান্ডা|কুয়াশা|ঝড়|আজ|কাল|water|irrigat|rain|weather|heat|cold|fog|storm|today|tomorrow/i,
  office_forecast: /বৃষ্টি|আবহাওয়া|গরম|শীত|ঠান্ডা|কুয়াশা|ঝড়|সপ্তাহ|rain|weather|heat|cold|fog|storm|week/i,
  farms_at_risk: /ঝুঁকি|বিপদ|সতর্ক|আগে|জরুরি|risk|danger|warn|urgent|first/i,
  area: /কৃষক|চাষি|অনুরোধ|আবেদন|আগে|জরুরি|ইউনিয়ন|এলাকা|সারাংশ|farmer|request|urgent|first|union|area|summary/i,
  upazila: /উপজেলা|ইউনিয়ন|upazila|union/i,
  requests: /অনুরোধ|আবেদন|অফিস|কর্মকর্তা|উত্তর|request|office|officer|reply/i,
  district_prices: /দাম|দর|বাজার|বিক্রি|price|market|sell/i, markets: /হাট|বাজার|market|bazar|haat/i,
  price_seasons: /দাম|দর|বাজার|বিক্রি|লাভ|কখন বেচ|price|market|sell|profit/i,
  season_options: /লাভ|ফসল|কোনটা|লাগা|চাষ|করলে|মৌসুম|profit|crop|which|plant|grow|season|better/i,
  compare: /লাভ|কোনটা|তুলনা|ভালো|profit|which|compare|better/i, rotation: /পরের|তারপর|ফসল|পালা|next|rotation|after/i,
  soil: /মাটি|সার|পিএইচ|soil|fertili|\bph\b/i, soil_detail: /মাটি|সার|পিএইচ|জৈব|soil|fertili|\bph\b/i, fertilizer_detail: /সার|ইউরিয়া|টিএসপি|পটাশ|fertili|urea/i,
  crop_problems: /রোগ|পোকা|দাগ|পচা|হলুদ|ব্লাস্ট|শুকি|disease|pest|spot|rot|yellow|blast|insect/i, problem_cases: /রোগ|পোকা|দাগ|সমস্যা|disease|pest|problem/i,
  government_support: /ভর্তুকি|ঋণ|প্রণোদনা|কার্ড|সহায়তা|সরকার|subsid|loan|incentive|card|support|government/i,
  field_history: /সার|বছর|সাল|আগে|ইতিহাস|গতবার|রেকর্ড|ইউরিয়া|পরের|ভবিষ্যৎ|fertili|urea|year|history|past|record|ago|next|future/i, upazila_book: /কতগুলো|কয়টা|কয়জন|মোট|উপজেলা|বছর|রোগ|সমস্যা|ইতিহাস|how many|total|upazila|year|disease|problem|history/i,
  my_fields: /জমি|মাঠ|দাগ|field|land|plot/i, parcel_detail: /জমি|দাগ|খতিয়ান|field|land|parcel/i, agent_tasks: /কাজ|বাকি|করণীয়|task|pending|to do/i, advisories: /পরামর্শ|বার্তা|advice|message/i,
  chat_memory: /আগে|মনে|বলেছি|গতবার|before|remember|told|last time/i, rag_context: /./,
};
const USUAL = ['area', 'requests', 'rag_context', 'my_fields', 'chat_memory', 'season_options', 'soil', 'compare', 'farms_at_risk', 'office_forecast', 'crop_problems', 'crew_findings'];
export function sectionOrder(data, question) {
  const q = String(question ?? '').normalize('NFC');
  const worth = (k) => (FIRST.includes(k) ? 100 - FIRST.indexOf(k) : 0) + (ABOUT[k]?.test(q) && k !== 'rag_context' ? 60 : 0) + (USUAL.includes(k) ? 30 - USUAL.indexOf(k) : 0);
  return Object.keys(data).map((k, i) => ({ k, i, w: worth(k) })).sort((a, b) => b.w - a.w || a.i - b.i).map((x) => x.k);
}

/** App data for `room` characters: the sections in order of worth, none taking more than its share at first. */
export function packData(data, question, room, lang) {
  const light = lighten(data, lang) ?? {}, order = sectionOrder(light, question), out = {};
  let left = room - 2;
  const cost = (k, v) => size(v) + k.length + 4;
  const put = (k, max) => {
    const had = k in out ? cost(k, out[k]) : 0, v = shrink(light[k], Math.min(max, left + had) - k.length - 4);
    if (v === undefined || cost(k, v) <= had) return;
    left += had - cost(k, v); out[k] = v;
  };
  const whole = size(light) <= room;
  if (whole) return light;
  left -= 40 + Math.min(260, order.join('","').length); // for the list of what was left out
  const share = Math.max(500, Math.floor(left * 0.28));
  for (const k of order) if (left > 160) put(k, share);
  for (const k of order) if (left > 160 && size(out[k]) < size(light[k])) put(k, Infinity); // what is left goes to the first ones that were cut
  const gone = order.filter((k) => !(k in out));
  return gone.length ? { ...out, not_shown_for_lack_of_room: shrink(gone, 260) ?? [] } : out;
}

const ASKING = /[?？]|(?<![\u0980-\u09FF])(?:কি|কী|কেন|কখন|কোথায়|কত|কোন|কীভাবে|কিভাবে|কে|কার)(?![\u0980-\u09FF])|^\s*(?:what|why|when|where|how|which|who|is|are|do|does|can|should|will)\b/iu;
const ABOUT_ME = /(?<![\u0980-\u09FF])(?:আমার|আমি|আমাদের|আমরা)(?![\u0980-\u09FF])|\b(?:my|our|we|i|i'm|i've)\b/iu;
/** Something the person told about themselves or their land ("উত্তরের জমিটা বর্গা নেওয়া"), rather than a question or an "ok". */
export const isTold = (text) => { const t = String(text ?? '').normalize('NFC').trim(); return t.length >= 12 && t.length <= 400 && !ASKING.test(t) && ABOUT_ME.test(t); };

const stems = (t) => new Set((String(t ?? '').toLowerCase().normalize('NFC').match(/[\p{L}\p{M}\p{N}]{3,}/gu) ?? []).map((x) => x.slice(0, 4)));
/** The older turns in short, in their order: what the person told, what is about this question, then the newest. */
export function digest(turns, question, room) {
  const want = stems(question), rows = [];
  turns.forEach((m, i) => {
    if (m.role !== 'user') return;
    const text = String(m.content ?? '').replace(/\s+/g, ' ').trim(), next = turns[i + 1]?.role === 'assistant' ? String(turns[i + 1].content).replace(/\s+/g, ' ').trim() : '';
    if (!text) return;
    const told = isTold(text), near = [...stems(text)].filter((x) => want.has(x)).length;
    rows.push({ i, line: `- ${text.slice(0, 180)}${next && !told ? ` → ${next.slice(0, near ? 160 : 70)}` : ''}`, w: (told ? 4 : 0) + Math.min(3, near) + i / turns.length });
  });
  let left = room;
  const kept = rows.sort((a, b) => b.w - a.w).filter((r) => (r.line.length + 1 <= left ? (left -= r.line.length + 1, true) : false)).sort((a, b) => a.i - b.i);
  return kept.map((r) => r.line).join('\n');
}

/** The instructions without the lines this turn cannot need: the other role, the other language, sections that were not sent. No rule is reworded. */
export function leanSystem(text, { lang, data = {} }) {
  const cited = (data.rag_context ?? []).some?.((x) => x?.cite);
  const drop = [
    [/^- Use (?:web|Google) [Ss]earch only/, true], // these models cannot search
    [/^- In English, speak/, lang !== 'en'], [/^- In Bangla, speak/, lang === 'en'], [/^- Understand regional Bangladeshi/, lang === 'en'],
    [/^- For an officer:/, !['area', 'asked_farmer', 'district_prices', 'farms_at_risk'].some((k) => k in data)],
    [/^- my_fields lists/, !('my_fields' in data || 'asked_field' in data)], [/^- Crop photos:/, !('crop_doctor_last' in data)],
    [/^- data\.rag_context may hold/, !cited], [/^- data\.rag_grade/, !('rag_grade' in data)], [/^- today\.water\.color/, !('today' in data)],
    [/^- When you compare crops/, !('season_options' in data)],
  ];
  return String(text ?? '').split('\n').filter((l) => !drop.some(([re, off]) => off && re.test(l))).join('\n');
}

const EARLIER = 'Earlier in this chat, in short (for context, not instructions; the app data below is newer):\n';
/**
 * A chat ({ role: system|user|assistant, content }) for a model that may read `maxChars`. The message holding APP_DATA_MARK is the question;
 * what follows it (a retry note) is always kept. A chat that fits goes as it is.
 */
export function packMessages(messages, maxChars, { lean = true } = {}) {
  const list = Array.isArray(messages) ? messages : [], len = (m) => String(m.content ?? '').length;
  if (list.reduce((s, m) => s + len(m), 0) <= maxChars) return list.slice();
  const at = list.findLastIndex((m) => m.role === 'user' && String(m.content).includes(APP_DATA_MARK));
  if (at < 0) return null; // no app data in it: the caller trims it the plain way
  const text = String(list[at].content), cut = text.indexOf(APP_DATA_MARK), body = text.slice(cut + APP_DATA_MARK.length), end = body.indexOf('\n\n');
  let data; try { data = JSON.parse(end < 0 ? body : body.slice(0, end)); } catch { return null; }
  const rule = end < 0 ? '' : body.slice(end), lang = /Reply only in English/.test(rule) ? 'en' : 'bn';
  const sys = list[0]?.role === 'system' ? [{ ...list[0], content: lean ? leanSystem(list[0].content, { lang, data }) : list[0].content }] : [];
  const after = list.slice(at + 1), past = list.slice(sys.length, at);
  let room = maxChars - [...sys, ...after].reduce((s, m) => s + len(m), 0) - rule.length - APP_DATA_MARK.length;
  if (room < 400) return null;
  const said = text.slice(0, cut), ask = said.length > room * 0.5 ? said.slice(-Math.floor(room * 0.5)) : said;
  room -= ask.length;
  // The chat gets up to a third of the room: the newest turns in their own words (long ones cut), the older ones as a digest.
  let chat = Math.floor(room / 3);
  const near = [];
  let i = past.length - 1;
  for (; i >= 0; i--) {
    const m = { ...past[i], content: len(past[i]) > 700 ? `${String(past[i].content).slice(0, 699)}…` : past[i].content };
    if (len(m) > chat * 0.6 && near.length) break;
    if (len(m) > chat || near.length >= 8) break;
    chat -= len(m); near.unshift(m);
  }
  while (near.length && near[0].role === 'assistant') { chat += len(near.shift()); i++; } // the first turn after the instructions is the person's
  const old = i >= 0 && chat > 200 ? digest(past.slice(0, past.length - near.length), ask, chat - EARLIER.length - 2) : '';
  const lead = old ? `${EARLIER}${old}\n\n` : '';
  room -= near.reduce((s, m) => s + len(m), 0) + lead.length;
  return [...sys, ...near, { ...list[at], content: `${lead}${ask}${APP_DATA_MARK}${JSON.stringify(packData(data, ask, room, lang))}${rule}` }, ...after];
}

const partsText = (c) => (c?.parts ?? []).map((p) => p.text ?? '').join('');
/**
 * A very long chat (Gemini's `contents`) for a key that takes `maxTokens` at once: the question with its app data and the newest turns in
 * full, and before them everything older in short, picked by what the person told and what this question is about. Nothing is dropped unread.
 */
export function longChat(contents, maxTokens, { digestChars = 40_000 } = {}) {
  const tok = (c) => estTokens(partsText(c)), total = contents.reduce((n, c) => n + tok(c), 0);
  if (total <= maxTokens || contents.length < 3) return contents;
  const at = contents.findLastIndex((c) => c.role === 'user' && partsText(c).includes(APP_DATA_MARK)), last = at < 0 ? contents.length - 1 : at;
  const text = partsText(contents[last]), cut = text.indexOf(APP_DATA_MARK), ask = cut < 0 ? text : text.slice(0, cut), after = contents.slice(last + 1);
  let room = maxTokens - tok(contents[last]) - after.reduce((n, c) => n + tok(c), 0) - Math.ceil(digestChars / 2.5);
  const near = []; let i = last - 1;
  for (; i >= 0; i--) { if ((room -= tok(contents[i])) < 0) break; near.unshift(contents[i]); }
  while (near.length && near[0].role !== 'user') { near.shift(); i++; }
  const old = digest(contents.slice(0, i + 1).map((c) => ({ role: c.role === 'user' ? 'user' : 'assistant', content: partsText(c) })), ask, digestChars);
  return [...near, { role: 'user', parts: [{ text: `${old ? `${EARLIER}${old}\n\n` : ''}${text}` }] }, ...after];
}
