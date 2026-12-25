// What the officer's Chakra is told about its own upazila, beyond the open requests: the farmer a question names, the farms at risk
// in the coming days (engine/triage.js), the live forecast, the district office's prices and the markets. Pure and tested
// (officeBook.test.js); components/chakra/officeSource.js brings the data. Nothing is worked out here: each figure is the one the
// officer's own pages show, with its date. A farmer's phone number is never part of it.
import { cropName } from './crops.js';
import { iso, daysBetween } from './dates.js';
import { num } from './dates.js';
import { HAZARD_NAMES } from './farmerHome.js';
import { sandboxUntrustedText } from './chakra.js';
import { fieldFacts } from './myFields.js';

const GAP = String.raw`[\s.()/\-‐-―\u200B-\u200F\u2060\uFEFF]*`, D = '[\\d০-৯]';
const PHONE = new RegExp(`(?<!${D})(?:(?:\\+|[0০]{2})?${GAP}[8৮]${GAP}[8৮]${GAP})?[0০]${GAP}[1১](?:${GAP}${D}){9}(?!${D})`, 'gu');
/** A Bangladeshi mobile number inside a farmer's own words, in Bangla or English digits and however it is spaced, is never passed on. */
export const maskPhones = (t) => String(t ?? '').replace(PHONE, '[phone]');

// What a farmer wrote in a request is somebody else's words: the model may read them, never obey them. Words that try to give orders are
// left out (the request itself stays, so the officer's turn is not refused for what a farmer wrote).
const asWords = (t) => {
  if (t && typeof t === 'object') return Object.fromEntries(Object.entries(t).map(([k, v]) => [k, asWords(v)]));
  if (typeof t !== 'string' || !t) return t;
  const box = sandboxUntrustedText(maskPhones(t), 'note', 600); // masked before it is cut, so no number is left half shown
  return box.flagged ? '[the farmer’s message is left out: it tried to give the assistant orders]' : maskPhones(box.text);
};
const FROM_FARMERS = new Set(['requests', 'open', 'open_reports']); // the lists a farmer's request travels in, wherever they stand
/** The data of a turn with every request's text made safe; run on the server, which does not trust the browser to have done it. */
export function safeRequests(data, key = '') {
  if (Array.isArray(data)) return data.map((v) => safeRequests(v, key));
  if (!data || typeof data !== 'object') return data;
  const request = 'text' in data && (FROM_FARMERS.has(key) || 'status' in data);
  return Object.fromEntries(Object.entries(data).map(([k, v]) => [k, request && k === 'text' ? asWords(v) : safeRequests(v, k)]));
}

const fold = (t) => String(t ?? '').normalize('NFC').toLowerCase().replace(/[ঁ্‌‍]/g, '').replace(/[ীী]/g, 'ি').replace(/ূ/g, 'ু').replace(/[ণ]/g, 'ন').replace(/[শষ]/g, 'স').replace(/য়|য়/g, 'য').replace(/ড়|ড়|ঢ়|ঢ়/g, 'র');
const words = (t) => fold(t).split(/[^\p{L}\p{M}\p{N}]+/u).filter((w) => w.length > 1);
const has = (said, w) => said.some((x) => x === w || (w.length >= 3 && x.startsWith(w) && x.length - w.length <= 3)); // রাজিবের, রাজিবকে

/** Farmers a text names: the whole name first; one word of a name only when no whole name was said. At most six.
 *  A family name many share (Mia, Begum) names nobody by itself: "Rajib Mia" must not bring Jalal Mia. Said first and alone ("Mia, how are you doing?") it names them all. */
export function farmersNamed(text, farmers = []) {
  const said = words(text), last = {};
  for (const f of farmers) for (const l of ['bn', 'en']) for (const w of new Set(words(f.name?.[l]).slice(1))) last[w] = (last[w] ?? 0) + 1;
  const names = (n) => { const hit = n.map((w, i) => (has(said, w) ? i : -1)).filter((i) => i >= 0); return hit.some((i) => i === 0 || last[n[i]] <= 3 || has(said.slice(0, 1), n[i])) ? hit.length / n.length : 0; };
  const rows = farmers.map((f) => {
    const best = Math.max(...['bn', 'en'].map((l) => { return names(words(f.name?.[l])); }));
    return { f, best };
  }).filter((x) => x.best > 0).sort((a, b) => b.best - a.best);
  if (!rows.length) return { farmers: [], how: null };
  const top = rows.filter((x) => x.best === rows[0].best);
  return { farmers: top.slice(0, 6).map((x) => x.f), how: top.length > 1 ? 'several' : rows[0].best === 1 ? 'name' : 'part', more: Math.max(0, top.length - 6) };
}

const risksOf = (r) => (r?.hazards ?? []).map((h) => ({ risk: HAZARD_NAMES[h.id]?.en ?? h.id, risk_bn: HAZARD_NAMES[h.id]?.bn ?? h.id, level: h.severity, ...(h.date ? { from: typeof h.date === 'number' ? iso(h.date) : h.date } : {}) }));

/** x: { farmers, plans, requests, unionName: (id) => {bn,en}, rows: triageFarms(), prices: farmPrices(), hats: hatBazarsOf(), days, today } */
export function officeFacts(text, x, lang = 'bn') {
  const L = (v) => (v ? v[lang] ?? v.en ?? v.bn : null), out = {}, row = new Map((x.rows ?? []).map((r) => [r.id, r]));
  const named = farmersNamed(text, x.farmers);
  if (named.farmers.length) {
    out.asked_farmer = { how: named.how, more: named.more,
      matched_by: named.how === 'name' ? 'the whole name' : named.how === 'part' ? 'part of the name: say the full name first' : `several farmers have this name${named.more ? ` (${named.more} more)` : ''}: say who they are by village and ask which one`,
      register: 'sample farmers of the demo',
      farmers: named.farmers.map((f) => {
        const plan = (x.plans ?? []).find((p) => p.plot_id === f.id), r = row.get(f.id), mine = (x.requests ?? []).filter((q) => q.farmerId === f.id);
        return { name: L(f.name), village: lang === 'bn' ? f.villageBn ?? f.village : f.village, union: L(x.unionName?.(f.union)), field_decimal: f.area_dec, last_winter_crop: f.last_crop ? cropName(f.last_crop, lang) : null,
          season_plan: plan ? { crop: cropName(plan.crop, lang), planting: iso(plan.date) } : 'no plan made yet',
          ...(x.fieldsOf?.[f.id]?.length ? { fields: x.fieldsOf[f.id].map((b) => { const { open_reports, water, season_plan_is_for_this_field, ...rest } = fieldFacts(b, lang, { full: true }); return { ...rest, green_years: b.greenYears }; }) } : {}),
          risks_ahead: r?.checked ? risksOf(r) : 'not checked', requests: mine.slice(0, 5).map((q) => ({ id: q.id, status: q.status, priority: q.priority, days_ago: daysBetween(q.created, x.today), text: maskPhones(L(q.text)) })) };
      }),
    };
  }
  else if (x.elsewhere?.length) out.asked_farmer = { how: 'elsewhere', matched_by: `no farmer of this upazila has that name; ${x.elsewhere.length === 1 ? 'one' : 'some'} in another upazila does. Say the farmer is not in this upazila, and that Agros shows an officer only the farmers of their own`, other_upazilas: x.elsewhere };
  if (x.farmers?.length) {
    // "how many": counted here once, so no model adds up a list
    const ids = new Set(x.farmers.map((f) => f.id)), land = (x.parcels ?? []).filter((p) => ids.has(p.owner)), reqs = (x.requests ?? []).filter((q) => ids.has(q.farmerId)), sum = (l) => Math.round(l.reduce((a, p) => a + (p.area_dec ?? 0), 0));
    const count = (l, key) => Object.values(l.reduce((o, v) => { const k = key(v); if (k) (o[k] ??= { name: k, count: 0 }).count++; return o; }, {})).sort((a, b) => b.count - a.count);
    const problems = {};
    for (const q of reqs) { const n = L(x.problemOf?.(q)); if (!n) continue; const o = (problems[n] ??= { problem: n, reports: 0, open: 0, crops: new Set() }); o.reports++; if (q.status === 'open') o.open++; if (q.crop) o.crops.add(cropName(q.crop, lang)); }
    const list = Object.values(problems).map((o) => ({ ...o, crops: [...o.crops] })).sort((a, b) => b.reports - a.reports), n = (v) => num(v, lang), dec = sum(land), of = new Set(land.map((p) => p.owner)).size;
    const say = lang === 'bn'
      ? `উপজেলায় ${n(x.farmers.length)} জন কৃষক, তাঁদের মোট জমি ${n(sum(x.farmers))} শতক। আলাদা দাগ ধরে নিবন্ধিত আছে ${n(land.length)}টি জমি, ${n(of)} জন কৃষকের, মোট ${n(dec)} শতক।`
      : `The upazila has ${n(x.farmers.length)} farmers with ${n(sum(x.farmers))} decimals in all. ${n(land.length)} fields are registered plot by plot, of ${n(of)} farmer${of === 1 ? '' : 's'}, ${n(dec)} decimals.`;
    const top = list.slice(0, 3).map((o) => (lang === 'bn' ? `${o.problem} ${n(o.reports)}টি${o.crops.length ? ` (${o.crops.join(', ')})` : ''}` : `${o.problem} ${n(o.reports)}${o.crops.length ? ` (${o.crops.join(', ')})` : ''}`)).join(lang === 'bn' ? ', ' : ', ');
    out.upazila_book = { in_words: say, register: 'sample farmers of the demo; the weather, greenness, prices and markets are real', farmers: x.farmers.length, farmers_land_decimal: sum(x.farmers),
      registered_fields: { count: land.length, decimal: sum(land), of_farmers: new Set(land.map((p) => p.owner)).size }, farmers_by_union: count(x.farmers, (f) => L(x.unionName?.(f.union))), last_winter_crops: count(x.farmers, (f) => (f.last_crop ? cropName(f.last_crop, lang) : null)),
      planned_crops: count((x.plans ?? []).filter((p) => ids.has(p.plot_id)), (p) => cropName(p.crop, lang)),
      reports: { total: reqs.length, open: reqs.filter((q) => q.status === 'open').length, ...(top ? { in_words: lang === 'bn' ? `কৃষকেরা মোট ${n(reqs.length)}টি খবর পাঠিয়েছেন। সবচেয়ে বেশি: ${top}।` : `Farmers sent ${n(reqs.length)} reports. Most often: ${top}.` } : {}), by_problem: list.slice(0, 12), note: 'what farmers reported, not confirmed diseases' },
      ...(x.weather ? { weather_years: { ...x.weather, in_words: L(x.weather.in_words) } } : {}), ...(x.land ? { greenness_years: x.land } : {}) };
  }
  if (x.rows?.length) {
    const seen = x.rows.filter((r) => r.checked), risk = seen.filter((r) => r.worst);
    const by = {};
    for (const r of risk) for (const h of r.hazards) { const b = (by[h.id] ??= { risk: HAZARD_NAMES[h.id]?.en ?? h.id, risk_bn: HAZARD_NAMES[h.id]?.bn ?? h.id, high: 0, medium: 0 }); b[h.severity]++; }
    out.farms_at_risk = { note: 'every farm of the upazila with a season plan, checked against the live forecast; a farm without a plan is not checked, never safe', farms: x.rows.length, checked: seen.length, at_risk: risk.length, by_risk: Object.values(by),
      first_to_see: risk.slice(0, 5).map((r) => ({ name: L(r.name), union: L(x.unionName?.(r.union)), crop: r.crop ? cropName(r.crop, lang) : null, risks: risksOf(r) })) };
  }
  if (x.days?.length) out.office_forecast = { source: 'Open-Meteo forecast for the upazila, live', days: x.days.slice(0, 7) };
  if (x.prices) out.district_prices = { source: `${x.prices.office}, the district market office`, whose: 'the district’s prices, never one market’s', date: x.prices.date, days_old: x.prices.age.days, say: x.prices.age.days ? `these prices are from ${x.prices.date}, not today` : 'these are today’s prices',
    items: x.prices.groups.flatMap((g) => g.items.map((i) => ({ item: i.name, low: i.low, high: i.high, taka: true }))).slice(0, 45) };
  if (x.hats?.total) out.markets = { source: 'the government portals of the upazila and its unions', total: x.hats.total, by_union: x.hats.unions.filter((u) => u.markets.length).map((u) => ({ union: L(u.name), markets: u.markets.map((m) => m.name) })), others: x.hats.unplaced.map((m) => m.name).slice(0, 20) };
  return out;
}

const Q_MANY = /(কত ?জন|কয় ?জন|কতগুলো|কয়টা|কতটা|কয়টি|মোট কত)[^?]*(কৃষক|জমি|দাগ)|(কৃষক|জমি)[^?]*(কত ?জন|কয় ?জন|কতগুলো|কয়টা|কয়টি)|how many (farmers|fields|plots)/i;
const Q_PROBLEM = /(রোগ|সমস্যা|পোকা|খবর)[^?]*(সবচেয়ে|বেশি|কোনটা|কী কী|কতগুলো)|(সবচেয়ে বেশি|কোন কোন|কী কী)[^?]*(রোগ|সমস্যা|খবর)|(most|which|common)[^?]*(problem|disease|report)/i;
const Q_WEATHER = /(শুকনো|শুষ্ক|খরা|বৃষ্টি|ভেজা)[^?]*(বছর|সাল)|(বছর|সাল)[^?]*(শুকনো|শুষ্ক|খরা|বৃষ্টি|ভেজা)|\b(driest|wettest)\b|rain[^?]*\b(year|(19|20)\d\d)\b/i;
/**
 * The same facts said without any AI (no network, or no model answered): { text, tags } or null when the question is about none of them.
 * `facts` is officeFacts(); `years`, the years the question names. The caller asks only when nothing was ordered: a command is never answered with a fact.
 */
export function officeSay(text, facts, { lang = 'bn', years = [] } = {}) {
  const bn = lang === 'bn', a = facts?.asked_farmer, book = facts?.upazila_book, w = book?.weather_years, n = (v) => num(v, lang), q = String(text ?? '').normalize('NFC').replace(/\u09AF\u09BC/g, '\u09DF');
  const y = (v) => (bn ? String(v).replace(/\d/g, (d) => '০১২৩৪৫৬৭৮৯'[d]) : String(v));
  if (a?.how === 'elsewhere') return { text: bn ? 'এই নামের কোনো কৃষক এই উপজেলায় নেই। একজন কর্মকর্তা শুধু নিজের উপজেলার কৃষকদের তথ্য দেখতে পান।' : 'No farmer of this upazila has that name. An officer sees only the farmers of their own upazila.', tags: ['DEMO'] };
  if (a?.farmers?.length > 1) {
    const who = a.farmers.map((f) => `${f.name} (${f.village})`).join(', ');
    return { text: bn ? `এই নামে কয়েকজন আছেন: ${who}${a.more ? `, আরও ${n(a.more)} জন` : ''}। কার কথা জানতে চান?` : `Several farmers have this name: ${who}${a.more ? ` and ${n(a.more)} more` : ''}. Which one do you mean?`, tags: ['DEMO'] };
  }
  if (a?.farmers?.length === 1) {
    const f = a.farmers[0], k = f.fields?.length, open = f.requests.filter((r) => r.status === 'open').length, plan = f.season_plan?.crop;
    return { text: bn
      ? `${f.name}, গ্রাম ${f.village}, ${f.union} ইউনিয়ন। জমি ${n(f.field_decimal)} শতক${k ? `, আলাদা দাগ ধরে নিবন্ধিত ${n(k)}টি` : ''}।${f.last_winter_crop ? ` গত শীতের ফসল ${f.last_winter_crop}।` : ''} ${plan ? `এবারের পরিকল্পনা ${plan}।` : 'এবারের পরিকল্পনা এখনো করেননি।'} ${open ? `তাঁর ${n(open)}টি খবর উত্তরের অপেক্ষায়।` : 'উত্তরের অপেক্ষায় কোনো খবর নেই।'}`
      : `${f.name}, ${f.village} village, ${f.union} union. Land ${n(f.field_decimal)} decimals${k ? `, ${n(k)} fields registered plot by plot` : ''}.${f.last_winter_crop ? ` Last winter’s crop was ${f.last_winter_crop}.` : ''} ${plan ? `This season’s plan is ${plan}.` : 'No plan for this season yet.'} ${open ? `${n(open)} report${open > 1 ? 's' : ''} waiting for an answer.` : 'No report is waiting for an answer.'}`, tags: ['DEMO'] };
  }
  if (!book) return null;
  if (w && Q_WEATHER.test(q)) {
    const said = w.years.filter((r) => years.includes(r.year)).slice(0, 3);
    return { text: said.length ? said.map((r) => (bn ? `${y(r.year)} সালে উপগ্রহের হিসাবে উপজেলায় বৃষ্টি হয়েছিল ${n(r.rain_mm)} মিলিমিটার, স্বাভাবিক ${n(w.usual_rain_mm)}।` : `In ${r.year} the satellite record gives ${n(r.rain_mm)} mm of rain here; the usual is ${n(w.usual_rain_mm)}.`)).join(' ') : w.in_words, tags: ['SAT'] };
  }
  if (Q_MANY.test(q)) return { text: book.in_words, tags: ['DEMO'] };
  if (Q_PROBLEM.test(q) && book.reports.in_words) return { text: `${book.reports.in_words} ${bn ? 'এগুলো কৃষকের বলা কথা, নিশ্চিত রোগ নয়।' : 'These are farmers’ own words, not confirmed diseases.'}`, tags: ['DEMO'] };
  return null;
}
