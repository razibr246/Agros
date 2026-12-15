// হাট-বাজার: the markets of each upazila, union by union, and the farm-product prices the district's DAM office
// posts that day. Pure: no React, no storage.
//
// Markets come from the government portals (scripts/fetch/hat-bazars.mjs -> data/market/hat_bazars.json): a market
// sits in a union only when its source says so; the rest are listed as "union not stated". Prices come from each
// district DAM office's daily retail list (scripts/fetch/dam-district-prices.mjs -> dam_district_prices.json): they
// are the district's prices, never one hat's, and every item keeps the office's own words. A market or price an
// officer writes down is theirs (OWN): checked here, kept on their device by the page.
import HATS from '../data/market/hat_bazars.json' with { type: 'json' };
import PRICES from '../data/market/dam_district_prices.json' with { type: 'json' };
import { UPAZILAS } from '../data/upazilas.js';
import { unionsOf } from '../data/demo.js';

export const HATS_RETRIEVED = HATS.provenance.retrieved;
export const PRICES_RETRIEVED = PRICES.provenance.retrieved;

// district (upazilas.js district.en) -> key in dam_district_prices.json
export const districtKey = (upazilaId) => UPAZILAS[upazilaId]?.district.en.toLowerCase() ?? null;

// ---------- the price ticker (shared with the fetch script, so the tests check the real parser) ----------
const D = '[০-৯0-9]';
const DS = '০-৯0-9';
// a number written with Bangla digits, ASCII digits or both ("৬5", "১62", "০ . ০০")
export const numOf = (s) => {
  const t = String(s).replace(/[০-৯]/g, (d) => '০১২৩৪৫৬৭৮৯'.indexOf(d)).replace(/\s/g, '');
  return /^\d+(\.\d+)?$/.test(t) ? +t : null;
};
// the date an office writes in its heading: 13.12.2026, ১৩-১২-২০২৬, (১৩/১২/০২০২৬)
export function dateOf(s) {
  const m = String(s).match(new RegExp(`(${D}{1,2})\\s*[-./]\\s*(${D}{1,2})\\s*[-./]\\s*(${D}{4,5})`, 'u'));
  if (!m) return null;
  const [d, mo, y] = [numOf(m[1]), numOf(m[2]), numOf(m[3].slice(-4))];
  if (!d || !mo || !y || mo > 12 || d > 31) return null;
  return `${y}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}
const ITEM = new RegExp(`^(.{2,90}?)\\s*[:ঃ]?\\s*-?\\s*(${D}[${DS}\\s.]*?)\\s*[-–—]\\s*(${D}[${DS}\\s.]*?)\\s*-?\\s*(?:([▲▼≃])\\s*-?\\s*(${D}[${DS}\\s.]*)\\s*%?)?\\s*$`, 'u');
// "name (unit) : low - high ▲/▼/≃ change %" items, separated by | or ।, or by nothing at all after a price
export function parseTicker(body) {
  const marked = String(body).replace(new RegExp(`(${D}\\s*[-–—]\\s*${D}+(?:\\.${D}+)?(?:\\s*[▲▼≃]\\s*-?\\s*${D}[${DS}\\s.]*%?)?)\\s+(?=[\\u0985-\\u09B9])`, 'gu'), '$1 | ');
  const items = [];
  for (const raw of marked.split(/[|।]|(?<=%)\s*,|(?<=[▲▼≃][\s০-৯0-9.-]*)\s*,|(?<=[-–—]\s*[০-৯0-9][০-৯0-9.]*)\s*,|(?<=%)\s+(?=\S)/u)) {
    const seg = raw.replace(/\s+/g, ' ').trim();
    if (seg.length < 6) continue;
    const m = seg.match(ITEM); if (!m) continue;
    const name = m[1].replace(/[\s:ঃ-]+$/u, '').trim();
    const low = numOf(m[2]); const high = numOf(m[3]);
    if (low == null || high == null || !/[ঀ-৿]/u.test(name)) continue;
    const unit = [...name.matchAll(/\(([^()]*(প্রতি|কেজি|লিটার|পিছ|পিস|হালি|টি|টা|ডজন|গ্রাম)[^()]*)\)/gu)].pop()?.[1].replace(/\s+/g, ' ').trim() ?? null;
    items.push({ name, unit, low, high, trend: m[4] ?? null, changePct: m[5] != null ? numOf(m[5]) : null, said: seg });
  }
  return items;
}

// ---------- farm products ----------
// Groups, checked in order; "processed" (oil, flour, sugar, packet goods) is not a farmer's product and is left out.
export const GROUPS = [
  { id: 'processed', re: /(আটা|ময়দা|তৈল|তেল|সয়াবিন|পাম|চিনি|মুড়ি|চিড়া|গুঁড়া ?দুধ|গুড়া ?দুধ|প্যাকেট|বোতল|সরিষা\s*[-–]\s*খোলা|সরিষা-খোলা|পোলাও|লবণ|দারুচিনি|এলাচ|লবঙ্গ)/u },
  { id: 'veg', re: /(চালকুমড়া|চাল কুমড়া)/u },
  { id: 'rice', re: /(চাল|ধান|পাজাম|জিরাশাইল|স্বর্ণা|স্বর্না)/u },
  { id: 'pulses', re: /(মসুর|মশুর|মুগ|ছোলা|খেসারি|মটর|ডাল|মাসকলাই)/u },
  { id: 'spices', re: /(পেঁয়াজ|পিঁয়াজ|রসুন|মরিচ|আদা|হলুদ|ধনিয়া|জিরা)/u },
  { id: 'veg', re: /(সবজি|আলু|বেগুন|পেঁপে|কুমড়া|লাউ|শসা|পটল|করল্লা|করলা|ধুন্দল|কপি|মূলা|মুলা|গাজর|টমেটো|ঢেঁড়স|ঢেড়স|শিম|বরবটি|কাঁকরোল|ঝিঙ্গা|ঝিঙা|কচু|শাক|চিচিঙ্গা)/u },
  { id: 'fruit', re: /(ফল|কলা|আম|পেয়ারা|আনারস|কমলা|মাল্টা|আপেল|লেবু)/u },
  { id: 'fish', re: /(মাছ|রুই|কাতল|পাঙ্গাস|পাংগাস|তেলাপিয়া|নাইলোটিকা|ইলিশ|চিংড়ি)/u },
  { id: 'livestock', re: /(মুরগ|মোরগ|মাংস|ডিম|দুধ|হাঁস)/u },
];
export const GROUP_LABEL = {
  rice: { bn: 'চাল', en: 'Rice' }, pulses: { bn: 'ডাল', en: 'Pulses' }, spices: { bn: 'পেঁয়াজ-রসুন-মসলা', en: 'Onion, garlic, spices' },
  veg: { bn: 'সবজি ও আলু', en: 'Vegetables and potato' }, fruit: { bn: 'ফল', en: 'Fruit' }, fish: { bn: 'মাছ', en: 'Fish' },
  livestock: { bn: 'মুরগি, ডিম, মাংস, দুধ', en: 'Poultry, eggs, meat, milk' }, other: { bn: 'অন্যান্য', en: 'Other' },
};
export const groupOf = (name) => GROUPS.find((g) => g.re.test(name))?.id ?? 'other';

const DAY = 86400000;
// How old a district list is: fresh (≤ 2 days), old (3–7), stale (> 7), or undated when the office gave no date.
export function priceAge(date, now = new Date()) {
  if (!date) return { days: null, level: 'undated' };
  const days = Math.max(0, Math.floor((Date.parse(`${new Date(now).toISOString().slice(0, 10)}T00:00:00Z`) - Date.parse(`${date}T00:00:00Z`)) / DAY));
  return { days, level: days <= 2 ? 'fresh' : days <= 7 ? 'old' : 'stale' };
}

// The farm-product prices for an upazila's district, grouped, with the office's date and how old it is.
export function farmPrices(upazilaId, { now = new Date(), data = PRICES } = {}) {
  const key = districtKey(upazilaId); const d = key && data.districts[key];
  if (!d) return null;
  const groups = {};
  for (const it of d.items) {
    const g = groupOf(it.name); if (g === 'processed') continue;
    (groups[g] ??= []).push({ ...it, mid: (it.low + it.high) / 2 });
  }
  const order = ['rice', 'pulses', 'veg', 'spices', 'fruit', 'fish', 'livestock', 'other'];
  return {
    district: key, office: d.office, url: d.url, heading: d.heading, date: d.date, age: priceAge(d.date, now),
    kept: !!d.stale, groups: order.filter((g) => groups[g]).map((g) => ({ id: g, label: GROUP_LABEL[g], items: groups[g] })),
    count: Object.values(groups).reduce((s, x) => s + x.length, 0),
  };
}

// ---------- markets ----------
// An upazila's markets by union, in the union order of the app, then those whose source names no union.
export function hatBazarsOf(upazilaId, { data = HATS } = {}) {
  const u = data.upazilas[upazilaId];
  if (!u) return null;
  const unions = unionsOf(upazilaId).map((x) => ({
    id: x.id, name: { bn: x.bn, en: x.en },
    portal: u.unions[x.id]?.portal ?? null,
    status: u.unions[x.id]?.status ?? (u.markets.some((m) => m.unionId === x.id) ? 'listed' : 'no-portal'),
    markets: u.markets.filter((m) => m.unionId === x.id),
  }));
  const unplaced = u.markets.filter((m) => !m.unionId || !unions.some((x) => x.id === m.unionId));
  return {
    portal: u.portal, sources: u.sources, keptFrom: u.keptFrom ?? null, total: u.markets.length,
    unions, unplaced, placed: u.markets.length - unplaced.length,
    hats: u.markets.filter((m) => /হাট/u.test(m.name)).length,
  };
}

// Search an upazila's markets by name (Bangla as written, or with vowel signs ignored).
const fold = (s) => String(s).normalize('NFC').toLowerCase().replace(/[\s\-–.()]/g, '').replace(/[ািীুূৃেৈোৌ্ঁ]/g, '').replace(/[ড়ঢ়]/g, 'র').replace(/য়/g, 'য');
export const matchesMarket = (m, q) => !q?.trim() || fold(m.name).includes(fold(q)) || fold(m.unionText ?? '').includes(fold(q));

// ---------- what an officer writes down ----------
const clip = (s, n) => String(s ?? '').replace(/\s+/g, ' ').trim().slice(0, n);
// A market the office knows that the portal does not list. Returns { ok, market } or { ok: false, why }.
export function officeMarket({ name, unionId, days }, upazilaId, existing = []) {
  const n = clip(name, 60);
  if (n.length < 2) return { ok: false, why: 'name' };
  if (unionId && !unionsOf(upazilaId).some((u) => u.id === unionId)) return { ok: false, why: 'union' };
  const all = [...(HATS.upazilas[upazilaId]?.markets ?? []), ...existing];
  if (all.some((m) => fold(m.name) === fold(n) && (m.unionId ?? null) === (unionId || null))) return { ok: false, why: 'duplicate' };
  return { ok: true, market: { id: `own-${upazilaId}-${Date.now().toString(36)}`, name: n, unionId: unionId || null, days: clip(days, 60) || null, own: true } };
}
// A price the officer saw at a market today: item, low (and high), unit. Returns { ok, obs } or { ok: false, why }.
export function priceNote({ marketId, item, low, high, unit, date }) {
  const lo = numOf(low); const hi = high === '' || high == null ? lo : numOf(high);
  if (!marketId) return { ok: false, why: 'market' };
  if (clip(item, 60).length < 2) return { ok: false, why: 'item' };
  if (lo == null || hi == null || lo <= 0 || hi < lo || hi > 100000) return { ok: false, why: 'price' };
  return { ok: true, obs: { id: `obs-${Date.now().toString(36)}`, marketId, item: clip(item, 60), low: lo, high: hi, unit: clip(unit, 20) || 'প্রতি কেজি', date: date || new Date().toISOString().slice(0, 10), own: true } };
}
