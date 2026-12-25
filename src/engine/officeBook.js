// What the officer's Chakra is told about its own upazila, beyond the open requests: the farmer a question names, the farms at risk
// in the coming days (engine/triage.js), the live forecast, the district office's prices and the markets. Pure and tested
// (officeBook.test.js); components/chakra/officeSource.js brings the data. Nothing is worked out here: each figure is the one the
// officer's own pages show, with its date. A farmer's phone number is never part of it.
import { cropName } from './crops.js';
import { iso, daysBetween } from './dates.js';
import { HAZARD_NAMES } from './farmerHome.js';
import { sandboxUntrustedText } from './chakra.js';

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

/** Farmers a text names: the whole name first; one word of a name only when no whole name was said. At most six. */
export function farmersNamed(text, farmers = []) {
  const said = words(text), rows = farmers.map((f) => {
    const best = Math.max(...['bn', 'en'].map((l) => { const n = words(f.name?.[l]); return n.length ? n.filter((w) => has(said, w)).length / n.length : 0; }));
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
    out.asked_farmer = {
      matched_by: named.how === 'name' ? 'the whole name' : named.how === 'part' ? 'part of the name: say the full name first' : `several farmers have this name${named.more ? ` (${named.more} more)` : ''}: say who they are by village and ask which one`,
      register: 'sample farmers of the demo',
      farmers: named.farmers.map((f) => {
        const plan = (x.plans ?? []).find((p) => p.plot_id === f.id), r = row.get(f.id), mine = (x.requests ?? []).filter((q) => q.farmerId === f.id);
        return { name: L(f.name), village: lang === 'bn' ? f.villageBn ?? f.village : f.village, union: L(x.unionName?.(f.union)), field_decimal: f.area_dec, last_winter_crop: f.last_crop ? cropName(f.last_crop, lang) : null,
          season_plan: plan ? { crop: cropName(plan.crop, lang), planting: iso(plan.date) } : 'no plan made yet',
          risks_ahead: r?.checked ? risksOf(r) : 'not checked', requests: mine.slice(0, 5).map((q) => ({ id: q.id, status: q.status, priority: q.priority, days_ago: daysBetween(q.created, x.today), text: maskPhones(L(q.text)) })) };
      }),
    };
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
