// Reading the government fertiliser price from the two official pages that state it (pure, tested), for the daily
// refresh in scripts/fetch/fert-prices.mjs. A price is taken only from the page's own words, never guessed and never
// written by an AI model; the newest page wins; a jump too large to be a price notice waits for a person.
const latin = (t) => String(t ?? '').replace(/[০-৯]/g, (d) => '০১২৩৪৫৬৭৮৯'.indexOf(d)).normalize('NFC');
const NAME = { urea: 'ইউরিয়া(?:র)?', tsp: 'টিএসপি(?:র)?', dap: 'ডিএপি(?:র)?', mop: 'এমওপি(?:র)?' };
export const FERT_IDS = Object.keys(NAME);
const MONTH = ['জানুয়ারি', 'ফেব্রুয়ারি', 'মার্চ', 'এপ্রিল', 'মে', 'জুন', 'জুলাই', 'আগস্ট', 'সেপ্টেম্বর', 'অক্টোবর', 'নভেম্বর', 'ডিসেম্বর'].map(latin);
const iso = (y, m, d) => (m >= 1 && m <= 12 && d >= 1 && d <= 31 ? `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}` : null);

/** The day a national-portal page was published or last updated, as yyyy-mm-dd, or null. */
export function pageDate(text) {
  const t = latin(text);
  const p = t.match(/প্রকাশের তারিখ:?\s*(\d{1,2})-(\d{1,2})-(\d{4})/);
  if (p) return iso(p[3], +p[2], +p[1]);
  const u = t.match(/কনটেন্টটি শেষ হাল-নাগাদ করা হয়েছে:[^,]*,\s*(\d{1,2})\s+(\S+?),?\s+(\d{4})/);
  return u ? iso(u[3], MONTH.indexOf(u[2]) + 1, +u[1]) : null;
}
/** BADC's table "সারের বিক্রয়মূল্য": name, dealer price, farmer price. Returns { tsp: 27, ... } of farmer prices. */
export function readBadcTable(text) {
  const t = latin(text), at = t.search(/কৃষক পর্যায়ে বিক্রয়মূল্য \(টাকা\)/), out = {};
  if (at < 0) return out;
  const table = t.slice(at, at + 400);
  for (const id of FERT_IDS) {
    const m = table.match(new RegExp(`\\d+\\.\\s*${NAME[id]}\\s+(\\d{1,3}(?:\\.\\d+)?)\\s+(\\d{1,3}(?:\\.\\d+)?)(?=\\s|$)`));
    if (m && +m[2] >= +m[1]) out[id] = +m[2];
  }
  return out;
}
/** A ministry notice: "কৃষক পর্যায়ে ... ইউরিয়ার বর্তমান দাম ২২ টাকার পরিবর্তে ২৭ টাকা, ...". Only the farmer sentence counts. */
export function readNotice(text) {
  const t = latin(text), out = {};
  const s = t.split('।').find((x) => /কৃষক পর্যায়ে/.test(x) && /টাকার পরিবর্তে/.test(x));
  if (!s) return out;
  const part = s.slice(s.search(/কৃষক পর্যায়ে/)).split(/ডিলার পর্যায়ে/)[0];
  for (const id of FERT_IDS) { const m = part.match(new RegExp(`${NAME[id]}\\s+(?:সারের\\s+)?(?:বর্তমান\\s+)?(?:দাম\\s+)?\\d+(?:\\.\\d+)?\\s*টাকার পরিবর্তে\\s*(\\d+(?:\\.\\d+)?)\\s*টাকা`)); if (m) out[id] = +m[1]; }
  return out;
}
/** Is this headline a notice that the fertiliser price itself changed? */
export const isPriceHeadline = (title) => { const t = latin(title).replace(/-/g, ' '); return /সারের? .*(দাম|মূল্য)/.test(t) && /(বাড়|বৃদ্ধি|কম|হ্রাস|পুনঃ?\s?নির্ধারণ|পুনর্নির্ধারণ|নির্ধারণ)/.test(t); };

/**
 * Join what the pages say with what is stored. `reads`: [{ src, date, prices }]. The newest dated page that names a
 * fertiliser decides its price. Returns { prices, changed: [{ id, from, to, src, date }], review: [text] }.
 */
export function mergePrices(old, reads) {
  const prices = { ...old }, changed = [], review = [];
  for (const id of FERT_IDS) {
    const said = reads.filter((r) => r.prices[id] != null && r.date).sort((a, b) => b.date.localeCompare(a.date));
    if (!said.length) continue;
    const to = said[0].prices[id], from = old[id];
    if (said.some((r) => r.date === said[0].date && r.prices[id] !== to)) { review.push(`${id}: two pages of ${said[0].date} disagree`); continue; }
    if (to === from) continue;
    if (!(to >= 5 && to <= 150) || Math.abs(to - from) / from > 0.6) { review.push(`${id}: ${from} to ${to} on ${said[0].src} is too large a change`); continue; }
    prices[id] = to; changed.push({ id, from, to, src: said[0].src, date: said[0].date });
  }
  return { prices, changed, review };
}
/** How old the last successful check is, in whole days, and whether the page should say so. */
export const priceCheckAge = (checked, today) => { const d = Math.round((Date.parse(today) - Date.parse(checked)) / 864e5); return { days: Math.max(0, d), stale: d > 7 }; };

/** A link on the ministry's news list, only when it really is a news page of the ministry itself; anything else is null and never read. */
export function moaNewsUrl(href, base = 'https://moa.gov.bd/pages/news') {
  try {
    const u = new URL(href, base);
    return u.origin === 'https://moa.gov.bd' && !u.username && !u.password && u.pathname.startsWith('/pages/news/') ? u.href : null;
  } catch { return null; }
}
