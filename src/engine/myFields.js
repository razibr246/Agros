// Which of the farmer's own fields a question is about, and what Agros knows of each one. Chakra used to be told about one
// field only, so "how is the field on the south side?" got the season plan's field, or a general briefing. Pure and tested
// (myFields.test.js); components/chakra/fieldBook.js gathers the readings, useChakra.js and voice/useVoiceAgent.js use it.
//
// Nothing new is worked out here: the words are the field story's (fieldStory.js, from Sentinel-2) and the soil is the
// field's own SoilGrids estimate or soil test. A name that fits no field is said so, with the names there are; when two
// fit alike, it asks which.
import { num } from './dates.js';

const both = (bn, en) => ({ bn, en });
export const FIELD_WORD = /জমি|জমিন|ক্ষেত|খেত|মাঠ|প্লট|\b(?:fields?|plots?|lands?|jomi|jomir|khet)\b/i;
// "how is it": asks for the state of a field, not for help with a problem the farmer already sees
const STATE = /অবস্থা|কেমন|খবর|হাল|কী আছে|কি আছে|কতটা সবুজ|কোন ফসল|\b(?:how(?:'s| is| are)|condition|state|status|doing|obostha|kemon|what(?:'s| is) (?:on|growing))\b/i;
const EVERY = /সব(?:গুলো|গুলি|কটা|কয়টা)?\s*(?:জমি|ক্ষেত|খেত)|জমিগুলো|জমিগুলি|প্রতিটা জমি|প্রতিটি জমি|\b(?:all|each|every)\b.*\bfields?\b|\bmy fields\b/i;
const THAT = /ওই|ওটা|ওইটা|ঐ|সেই|সেটা|সেখান|এই জমি|এটার|ওখান|\b(?:that|this|same|there|it)\b/i;

// Speech recognisers and people spell one sound several ways; a place name must match through all of them.
const DIRECTIONS = [
  ['dir:south', /^(?:দক্ষিন|দখিন|দোক্ষিন|dokkhin|dakshin|dokhin|south)/], ['dir:north', /^(?:উত্তর|uttar|uttor|north)/],
  ['dir:east', /^(?:পূর্ব|পুর্ব|পূব|পুব|purba|purbo|pub|east)/], ['dir:west', /^(?:পশ্চিম|পচ্ছিম|poshchim|paschim|west)/],
];
const fold = (s) => String(s ?? '').normalize('NFC').toLowerCase().replace(/[\u200b-\u200d]/g, '').replace(/ণ/g, 'ন').replace(/[ষশ]/g, 'স').replace(/ী/g, 'ি').replace(/ূ/g, 'ু').replace(/য়|য়/g, 'য').replace(/ড়|ড়|ঢ়/g, 'র').replace(/ঁ/g, '');
const DIR = DIRECTIONS.map(([id, rx]) => [id, new RegExp(fold(rx.source).replace(/\\\//g, '/'))]);
const ENDING = /(?:গুলোর|গুলো|টাতে|টার|টির|টা|টি|তে|য়ের|যের|ের|েও|ে|র)$/;
const stem = (w) => { let x = w; for (let i = 0; i < 2 && x.length > 3; i++) { const y = x.replace(ENDING, ''); if (y.length < 2 || y === x) break; x = y; } return x; };
// words that tell no field from another
const PLAIN = new Set(['জমি', 'জমিন', 'মাঠ', 'ক্ষেত', 'খেত', 'আমার', 'আমাদের', 'ওই', 'ঐ', 'এই', 'সেই', 'পাস', 'ধার', 'মাঝ', 'ভেতর', 'ভিতর', 'দিক', 'মুল', 'চাল', 'অবস্থা', 'কেমন', 'এখন', 'আজ', 'field', 'the', 'by', 'of', 'on', 'in', 'side', 'beside', 'near', 'my', 'land', 'plot', 'house', 'main', 'is', 'how', 'among', 'inside'].map((w) => stem(fold(w))));
const PLACE_END = /(?:পারা|গ্রাম|গাও|চর|বিল|হাওর|para|gram)$/; // after folding ড় to র

/** The telling words of a text, one per idea: directions become one mark whatever the spelling. */
export function placeWords(text) {
  const out = new Set();
  for (const raw of fold(text).split(/[^\p{L}\p{M}\p{N}]+/u)) {
    if (!raw) continue;
    const dir = DIR.find(([, rx]) => rx.test(raw));
    if (dir) {
      const asksReply = dir[0] === 'dir:north' && /^উত্তর(?:টা|টি|গুলো)?$/.test(raw) && !/উত্তর\s*(?:পারা|দিক|পাস|মাঠ|জমি|ের|চর|বিল)/.test(fold(text)); // "উত্তর দাও": an answer, not the north
      if (!asksReply) out.add(dir[0]);
      continue;
    }
    const w = stem(raw);
    if (w.length >= 2 && !PLAIN.has(w)) out.add(w);
  }
  return out;
}
const near = (a, b) => a === b || (Math.min(a.length, b.length) >= 4 && (a.startsWith(b) || b.startsWith(a)));

/**
 * The field a question is about.
 * fields: [{ id, name: {bn,en}, village: {bn,en}, union: {bn,en}, crop?: {bn,en}, active }]; lastId: the field spoken of before.
 * -> { ask: 'one' | 'all' | 'which' | 'unknown' | null, field, how: 'name'|'near'|'crop'|'before'|'only'|null, among: [fields], state }
 */
export function findField(text, fields = [], { lastId = null } = {}) {
  const t = String(text ?? ''), state = STATE.test(t), about = FIELD_WORD.test(t), none = { ask: null, field: null, how: null, among: [], state };
  if (!fields.length) return none;
  const id = fields.find((f) => t.toUpperCase().includes(String(f.id).toUpperCase()));
  if (id) return { ask: 'one', field: id, how: 'name', among: [], state };
  const said = placeWords(t);
  const keys = fields.map((f) => ({ f, name: new Set([...placeWords(f.name?.bn), ...placeWords(f.name?.en)]), place: new Set([f.village?.bn, f.village?.en, f.union?.bn, f.union?.en].flatMap((x) => [...placeWords(x)])), crop: new Set([f.crop?.bn, f.crop?.en].flatMap((x) => [...placeWords(x)])) }));
  const hits = (set, w) => [...set].some((k) => near(k, w));
  const rows = keys.map((k) => {
    let score = 0, byCrop = 0;
    for (const w of said) {
      const df = (part) => Math.max(1, keys.filter((x) => hits(x[part], w)).length);
      if (hits(k.name, w)) score += 3 / df('name');
      else if (hits(k.place, w)) score += 1.5 / df('place');
      else if (hits(k.crop, w)) { score += 0.9 / df('crop'); byCrop++; }
    }
    const full = [k.f.name?.bn, k.f.name?.en].some((n) => n && fold(n).length > 4 && fold(t).includes(fold(n)));
    return { f: k.f, score: score + (full ? 20 : 0), full, byCrop };
  }).sort((a, b) => b.score - a.score);
  const top = rows[0];
  // a field is meant only when the talk is of fields, or its whole name was said, or one was being spoken of
  if (top.score > 0 && (about || top.full || (state && top.score >= 1.5 && !top.byCrop))) {
    const tie = rows.filter((r) => r.score > top.score - 0.01);
    if (tie.length > 1) return { ask: 'which', field: null, how: null, among: tie.map((r) => r.f), state };
    const words = keys.find((k) => k.f === top.f).name, met = [...said].filter((w) => hits(words, w)).length;
    return { ask: 'one', field: top.f, how: top.full || met >= 2 ? 'name' : top.byCrop && !met ? 'crop' : 'near', among: [], state };
  }
  if (EVERY.test(t)) return { ask: 'all', field: null, how: null, among: fields, state };
  // a place was named that belongs to none of the farmer's fields
  if (about && [...said].some((w) => w.startsWith('dir:') || PLACE_END.test(w))) return { ask: 'unknown', field: null, how: null, among: fields, state };
  const last = lastId && fields.find((f) => f.id === lastId);
  if (last && (THAT.test(t) || (about && !state))) return { ask: 'one', field: last, how: 'before', among: [], state };
  if (about && state) return fields.length === 1 ? { ask: 'one', field: fields[0], how: 'only', among: [], state } : { ask: 'all', field: null, how: null, among: fields, state };
  return none;
}

const pick = (v, lang) => (typeof v === 'string' ? v : v ? v[lang] ?? v.en ?? v.bn : null);
const isoDay = (t) => (Number.isFinite(t) ? new Date(t).toISOString().slice(0, 10) : t ?? null);

/** One field as Chakra's models are given it, in the language of the answer. `full` adds every line the field card shows. */
export function fieldFacts(f, lang = 'bn', { full = false } = {}) {
  const st = f.story;
  const out = {
    id: f.id, name: pick(f.name, lang), village: pick(f.village, lang), union: pick(f.union, lang), size_decimal: f.dec, size_bigha: f.dec ? Math.round((f.dec / 33) * 10) / 10 : null,
    irrigation: pick(f.irrigation, lang), season_plan_is_for_this_field: !!f.active,
    satellite: st ? { picture_date: st.day, days_ago: f.ageDays, on_the_field_now: pick(st.title, lang), crop_is: { seen: 'seen', likely: 'likely', maybe: 'a guess', unknown: 'not clear' }[st.sure] ?? st.sure, look: { ok: 'no sign of trouble', watch: 'something to check', warn: 'needs a visit' }[st.level] ?? st.level }
      : 'no satellite reading of this field on this device yet; opening My Field reads it',
  };
  if (!full) return out;
  if (st) Object.assign(out.satellite, { green_of_100: st.green, what_it_shows: st.lines.map((l) => pick(l, lang)), check_this: st.problems.map((l) => pick(l, lang)), usual_risks_now: st.risks.map((l) => pick(l, lang)), limit: 'a satellite sees green, bare soil and water; it cannot name a disease' });
  if (f.soil) out.soil = { ph: f.soil.ph ?? null, organic_matter_pct: f.soil.om_pct ?? null, texture: pick(f.soil.texture, lang) ?? null, kind: f.soil.tested ? 'the farmer’s own soil test' : f.soil.from === 'union' ? 'SoilGrids model estimate for the union, not a soil test' : 'SoilGrids model estimate, not a soil test' };
  if (f.lastCrop) out.last_winter_crop_in_register = pick(f.lastCrop, lang);
  if (f.boundary) out.boundary = f.boundary;
  if (f.requests?.length) out.open_reports = f.requests.map((r) => ({ sent: isoDay(r.created), status: r.status, text: pick(r.text, lang) }));
  out.water = f.active ? 'today.water is worked out for this field' : 'today.water was worked out for the season plan’s field, not this one: use the satellite lines, and ask the farmer to feel the soil';
  return out;
}

/** What goes to the models with a farmer's question: every field in short, and the one asked about in full. */
export function fieldsForChat(found, fields, lang = 'bn') {
  if (!fields?.length) return {};
  const out = { my_fields: fields.map((f) => fieldFacts(f, lang)) };
  if (found?.ask === 'one') out.asked_field = { matched_by: { name: 'its name', near: 'part of its name or place: say the field’s name first, so the farmer can correct you', crop: 'the crop on it', before: 'the field you were just speaking of', only: 'the farmer’s only field' }[found.how], ...fieldFacts(found.field, lang, { full: true }) };
  else if (found?.ask === 'which') out.asked_field = { matched_by: 'two or more fields fit: ask which one', could_be: found.among.map((f) => pick(f.name, lang)) };
  else if (found?.ask === 'unknown') out.asked_field = { matched_by: 'no field of this farmer has that name or place: say so, name the fields there are, and ask which one', fields: found.among.map((f) => pick(f.name, lang)) };
  return out;
}

const names = (list) => both(list.map((f) => `"${f.name.bn}"`).join(', '), list.map((f) => `“${f.name.en}”`).join(', '));
const inBn = (n) => num(n, 'bn');

/** The same answer without any AI, for a phone that is offline or a model that is busy; null when the question is not about a field. */
export function fieldSay(found) {
  if (!found?.ask) return null;
  if (found.ask === 'which') { const n = names(found.among); return both(`কোন জমিটার কথা বলছেন? ${n.bn}?`, `Which field do you mean? ${n.en}?`); }
  if (found.ask === 'unknown') { const n = names(found.among); return both(`এই নামে আপনার কোনো জমি পাইনি। আপনার জমিগুলো: ${n.bn}। কোনটার কথা জানতে চান?`, `I find no field of yours by that name. Your fields are ${n.en}. Which one would you like to hear about?`); }
  const one = (f, long) => {
    const st = f.story, dec = Math.round(f.dec);
    if (!st) return both(`"${f.name.bn}" ${inBn(dec)} শতক। এই জমির উপগ্রহের ছবি এখনো এই ফোনে নেই; "আমার জমি" পাতা খুললে দেখা হবে।`, `“${f.name.en}” is ${dec} decimals. There is no satellite reading of it on this phone yet; opening My Field reads it.`);
    const age = f.ageDays > 0 ? both(`${inBn(f.ageDays)} দিন আগের ছবিতে`, `In the picture from ${f.ageDays} days ago`) : both('আজকের ছবিতে', 'In today’s picture');
    const mark = /[.।?!]$/;
    const more = (x) => (mark.test(x) ? x : `${x}.`);
    if (!long) return both(`"${f.name.bn}": ${st.title.bn}${st.level === 'warn' ? ', গিয়ে দেখা দরকার' : st.level === 'watch' ? ', একটু খেয়াল রাখুন' : ''}।`, `“${f.name.en}”: ${st.title.en.toLowerCase()}${st.level === 'warn' ? ', needs a visit' : st.level === 'watch' ? ', keep an eye on it' : ''}.`);
    const look = st.problems[0] ?? st.lines.find((l) => l.key === 'condition') ?? null, first = st.lines.find((l) => l.key === 'crop');
    const end = st.problems.length || st.level === 'warn' ? both('আজ বা কাল সকালে জমিটা ঘুরে দেখুন, আর দাগ বা পোকা পেলে পাতার ছবি দিন।', 'Walk the field today or tomorrow morning, and send me a leaf photo if you find spots or insects.')
      : both('উপগ্রহ রোগ চিনতে পারে না, তাই পাতায় দাগ দেখলে ছবি দিন।', 'A satellite cannot see a disease, so send me a photo if a leaf has spots.');
    return both(`"${f.name.bn}" এর কথা বলছি। ${age.bn}: ${first?.bn ?? `${st.title.bn}।`} ${look ? more(look.bn).replace(/\.$/, '।') : ''} ${end.bn}`.replace(/\s+/g, ' ').trim(), `This is about “${f.name.en}”. ${age.en}: ${first?.en ?? `${st.title.en}.`} ${look ? more(look.en) : ''} ${end.en}`.replace(/\s+/g, ' ').trim());
  };
  if (found.ask === 'one') return one(found.field, true);
  const list = found.among.map((f) => one(f, false));
  return both(`আপনার ${inBn(list.length)}টি জমি। ${list.map((x) => x.bn).join(' ')} কোনটার কথা বিস্তারিত বলব?`, `You have ${list.length} fields. ${list.map((x) => x.en).join(' ')} Which one shall I tell you more about?`);
}
