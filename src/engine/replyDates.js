// Dates in an AI answer, checked against the dates the app gave it. The sowing day is the decision itself, so an answer
// that says "28 January" when the engine worked out 15 January must not reach the farmer (rule G2_UNGROUNDED_DATE in
// engine/replyCheck.js). Pure functions.
//
// A stated date is accepted when the app's data or the question holds it, when it falls inside a from–to pair the data
// gives (a harvest window), or when it lies in the days the forecast covers. A month on its own ("in January") is left
// alone: it is too loose to be wrong by a day. Days and years written in words count too ("আটাশে জানুয়ারি", "সতেরো শ
// সাতাইশ সালে": a live answer once said 1727 for 2027), and a stated year must be the year of that day.
import { DAY, banglaMonthStart, todayDhaka } from './dates.js';

export const FORECAST_DAYS = 16; // the forecast the app reads runs this far
const PAST_DAYS = 7;

const EN = ['jan(?:uary)?', 'feb(?:ruary)?', 'mar(?:ch)?', 'apr(?:il)?', 'may', 'june?', 'july?', 'aug(?:ust)?', 'sept?(?:ember)?', 'oct(?:ober)?', 'nov(?:ember)?', 'dec(?:ember)?'];
const BN = ['জানুয়ারি|জানুয়ারী', 'ফেব্রুয়ারি|ফেব্রুয়ারী', 'মার্চ', 'এপ্রিল', 'মে', 'জুন', 'জুলাই', 'আগস্ট|অগাস্ট|আগষ্ট', 'সেপ্টেম্বর', 'অক্টোবর', 'নভেম্বর', 'ডিসেম্বর'];
const CAL_EN = ['boishakh|baishakh', 'joishtho|jyoishtho', 'asharh', 'shrabon|srabon', 'bhadro', 'ashwin', 'kartik', 'agrahayan|ogrohayon', 'poush', 'magh', 'falgun|phalgun', 'chaitra|choitro'];
const CAL_BN = ['বৈশাখ', 'জ্যৈষ্ঠ', 'আষাঢ়', 'শ্রাবণ', 'ভাদ্র', 'আশ্বিন', 'কার্তিক', 'অগ্রহায়ণ', 'পৌষ', 'মাঘ', 'ফাল্গুন', 'চৈত্র'];
const nfc = (s) => String(s ?? '').normalize('NFC');
const digits = (s) => s.replace(/[০-৯]/g, (d) => '০১২৩৪৫৬৭৮৯'.indexOf(d));

// Each month as { re, m, cal }: cal is 'g' (January = 0) or 'b' (Boishakh = 0).
const MONTHS = [
  ...EN.map((p, m) => ({ p, m, cal: 'g', latin: true })), ...BN.map((p, m) => ({ p: nfc(p), m, cal: 'g' })),
  ...CAL_EN.map((p, m) => ({ p, m, cal: 'b', latin: true })), ...CAL_BN.map((p, m) => ({ p: nfc(p), m, cal: 'b' })),
];
const D = String.raw`(?<![\d.,/])(\d{1,2})(?:st|nd|rd|th|ই|লা|রা|ঠা|শে)?`;
const TO = String.raw`(?:\s*[–—-]\s*|\s+(?:to|থেকে|হতে)\s+)`;
const SUFFIX = nfc('(?:-?(?:র|ের|তে|এ|এর|ে))?');
// after "May 12" or "May 12 mm": a number with a unit is an amount, not a day
const NOT_AMOUNT = String.raw`(?![\d]|[.,]\d|\s*(?:%|°|mm|cm|kg|ml|maund|taka|tk|days?|seasons?|years?|bigha|হেক্টর|মিমি|কেজি|মণ|টাকা|দিন|মৌসুম|বছর|বিঘা))`;
const PATTERNS = MONTHS.map((x) => {
  const end = x.latin ? String.raw`(?![a-z])` : SUFFIX + String.raw`(?![\u0980-\u09FF])`;
  const day = new RegExp(`(?:${D}${TO})?${D}\\s+(?:of\\s+)?(?:${x.p})\\.?${end}`, 'giu');
  const month = x.latin ? new RegExp(`(?<![a-z])(?:${x.p})\\.?\\s+(\\d{1,2})(?:st|nd|rd|th)?(?:${TO}(\\d{1,2})(?:st|nd|rd|th)?(?!\\s*[a-z]))?${NOT_AMOUNT}`, 'giu') : null;
  // "জানুয়ারি মাসের ২৮ তারিখ", and a month with only a year after it
  const dated = x.latin ? null : new RegExp(`(?<![\\u0980-\\u09FF])(?:${x.p})${SUFFIX}\\s+(?:মাসের\\s+)?(\\d{1,2})(?:${TO}(\\d{1,2}))?(?:ই|শে)?\\s*তারিখ`, 'giu');
  const bare = new RegExp(`${x.latin ? '(?<![a-z\\d]|\\d\\s|\\d(?:st|nd|rd|th)\\s|of\\s)' : '(?<![\\u0980-\\u09FF\\d]|[\\dইেলারঠা]\\s)'}(?:${x.p})\\.?${x.latin ? '(?![a-z])' : '(?=[,\\s])'}`, 'giu');
  return { ...x, day, month, dated, bare };
});

// ── days and years in words, turned into figures only where they stand beside a month, "তারিখ" or "সাল" ──
const BN_LOW = ['', 'এক|পহেলা|পয়লা', 'দুই|দোসরা', 'তিন|তেসরা', 'চার|চৌঠা', 'পাঁচ', 'ছয়', 'সাত', 'আট', 'নয়', 'দশ', 'এগারো|এগার', 'বারো|বার', 'তেরো|তের', 'চৌদ্দ|চোদ্দ', 'পনেরো|পনের',
  'ষোলো|ষোল', 'সতেরো|সতের', 'আঠারো|আঠার|আঠেরো', 'উনিশ|ঊনিশ', 'বিশ|কুড়ি', 'একুশ', 'বাইশ', 'তেইশ', 'চব্বিশ', 'পঁচিশ|পচিশ', 'ছাব্বিশ', 'সাতাশ|সাতাইশ', 'আটাশ|আঠাশ|আটাইশ', 'ঊনত্রিশ|উনত্রিশ', 'ত্রিশ|তিরিশ', 'একত্রিশ', 'বত্রিশ'].map(nfc);
const EN_CARD = ['', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen', 'twenty'];
const EN_ORD = ['', 'first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh', 'eighth', 'ninth', 'tenth', 'eleventh', 'twelfth', 'thirteenth', 'fourteenth', 'fifteenth', 'sixteenth', 'seventeenth', 'eighteenth', 'nineteenth', 'twentieth'];
const WORD_VALUE = new Map(BN_LOW.flatMap((p, v) => (p ? p.split('|').map((w) => [w, v]) : [])));
for (let v = 1; v <= 40; v++) for (const L of [EN_CARD, EN_ORD]) {
  const tens = v > 30 ? 'thirty' : 'twenty', w = v <= 20 ? L[v] : v === 30 ? (L === EN_ORD ? 'thirtieth' : 'thirty') : v === 40 ? null : `${tens} ${L[v % 10]}`;
  if (w) WORD_VALUE.set(w, v);
}
const longFirst = (xs) => xs.sort((a, b) => b.length - a.length).map((w) => w.replace(' ', '[-\\s]')).join('|');
const bnWords = longFirst([...WORD_VALUE.keys()].filter((w) => /[\u0980-\u09FF]/.test(w))), enWords = longFirst([...WORD_VALUE.keys()].filter((w) => /[a-z]/.test(w)));
const wordOf = (w) => WORD_VALUE.get(w.toLowerCase().replace(/-|\s+/g, ' '));
const BN_MONTH = nfc([...BN, ...CAL_BN].join('|')), EN_MONTH = [...EN, ...CAL_EN].join('|');
const B0 = String.raw`(?<![\u0980-\u09FF])`, B1 = String.raw`(?![\u0980-\u09FF])`, BN_DAY = `${B0}(${bnWords})(?:ই|ে|শে)?`, EN_DAY = `(?<![a-z-])(${enWords})`;
const BN_YEAR = `${B0}(?:(?:দুই|দু)\\s*হাজার|(${nfc('উনিশ|বিশ|সতেরো|সতের|আঠারো|আঠার|ষোলো|একুশ')})\\s*(?:শো|শত|শ))(?:\\s+(${bnWords}))?`;
const EN_YEAR = `(?<![a-z-])(?:two\\s+thousand(?:\\s+and)?|(twenty|nineteen|eighteen|seventeen))(?:\\s+(${enWords}))(?![a-z-])`;
const yearOf = (_, cent, low) => String((cent ? wordOf(cent) * 100 : 2000) + (low ? wordOf(low) : 0));
const day1 = (hit, w) => String(wordOf(w)), re = (x) => new RegExp(x, 'giu');
const IN_WORDS = [
  [re(`${BN_YEAR}(?=\\s*(?:সাল|সন))`), yearOf],
  [re(`(?<=(?:${BN_MONTH})[\\u0980-\\u09FF]*,?\\s+)${BN_YEAR}(?=\\s*(?:[।,.!?]|$))`), yearOf],
  [re(`(?<=(?:${EN_MONTH}),?\\s+)${EN_YEAR}`), yearOf],
  [re(`${BN_DAY}(?=\\s+(?:${BN_MONTH}))`), day1], [re(`${BN_DAY}(?=\\s+তারিখ)`), day1],
  [re(`${BN_DAY}(?=${TO}\\d{1,2}(?:ই|শে)?\\s+(?:${BN_MONTH}|তারিখ))`), day1],
  [re(`${EN_DAY}(?=\\s+(?:of\\s+)?(?:${EN_MONTH})(?![a-z]))`), day1],
  [re(`${EN_DAY}(?=${TO}\\d{1,2}\\s+(?:of\\s+)?(?:${EN_MONTH})(?![a-z]))`), day1],
  [re(`(?<=(?<![a-z])(?:${EN_MONTH})\\s+)(?:the\\s+)?(${longFirst(EN_ORD.slice(1).concat(['thirtieth', 'thirty first', ...EN_ORD.slice(1, 10).map((w) => `twenty ${w}`)]))})(?![a-z-])`), day1],
];
const figures = (text) => IN_WORDS.reduce((t, [r, to]) => t.replace(r, to), digits(nfc(text)));

const YEAR_AFTER = /^(?:,?\s+|,)(\d{4})(?![\d]|[.,]\d|\s*(?:%|mm|cm|kg|ml|maund|taka|tk|মিমি|কেজি|মণ|টাকা))/iu, YEAR_BEFORE = /(\d{4})\s*(?:সালের|সনের)\s*$/u;

/** The dates a text states, in order, as [{ m, d, y, cal, said }]; "11 to 24 May" gives both ends, "May 2027" has d null. */
export function statedDates(text) {
  const t = figures(text), out = [];
  const add = (at, said, m, d, cal, y = null) => out.push({ at, m, d, y, cal, said: said.trim().replace(/[.,]$/, '') });
  for (const x of PATTERNS) for (const re of [x.day, x.month, x.dated, x.bare]) {
    if (!re) continue;
    for (const hit of t.matchAll(re)) {
      // "5 may need water": the month of May is written with a capital
      if (x.cal === 'g' && x.m === 4 && x.latin && !/M(?:ay|AY)/.test(hit[0])) continue;
      const after = t.slice(hit.index + hit[0].length).match(YEAR_AFTER), before = after ? null : t.slice(0, hit.index).match(YEAR_BEFORE);
      const y = after ? +after[1] : before ? +before[1] : null, said = `${before ? before[0] : ''}${hit[0]}${after ? after[0] : ''}`;
      if (re === x.bare) { if (y != null) add(hit.index, said, x.m, null, x.cal, y); continue; }
      for (const v of [hit[1], hit[2]]) if (v != null && +v >= 1 && +v <= 32) add(hit.index, said, x.m, +v, x.cal, y);
    }
  }
  for (const h of t.matchAll(/(?<![\d-])(\d{4})-(\d{2})-(\d{2})(?!\d)/g)) if (+h[2] >= 1 && +h[2] <= 12 && +h[3] >= 1 && +h[3] <= 31) add(h.index, h[0], +h[2] - 1, +h[3], 'g', +h[1]);
  for (const h of t.matchAll(/(?<![\d/.-])(\d{1,2})([/.-])(\d{1,2})\2(\d{4})(?!\d)/g)) if (+h[3] >= 1 && +h[3] <= 12 && +h[1] >= 1 && +h[1] <= 31) add(h.index, h[0], +h[3] - 1, +h[1], 'g', +h[4]);
  return out.sort((a, b) => a.at - b.at).map(({ at, ...x }) => x);
}

// Day of a fixed non-leap year (0–364), so dates can be compared without knowing the year.
const Y = 2027;
const doy = (t) => { const x = new Date(t); return Math.round((Date.UTC(Y, x.getUTCMonth(), Math.min(x.getUTCDate(), x.getUTCMonth() === 1 ? 28 : 31)) - Date.UTC(Y, 0, 1)) / DAY); };
const doyOf = ({ m, d, cal }) => doy(cal === 'g' ? Date.UTC(Y, m, d) : banglaMonthStart(Y, m) + (d - 1) * DAY);
const gap = (a, b) => { const x = Math.abs(a - b); return Math.min(x, 365 - x); };
const inside = (x, [a, b]) => (a <= b ? x >= a && x <= b : x >= a || x <= b);

/** Every date in the data (ISO strings and dates written in sentences), the years they carry, and every from–to pair. */
export function dataDates(data) {
  const days = new Map(), spans = [], years = new Set(); // days: day of the year -> the years the data gives it
  const read = (s) => statedDates(s).filter((x) => x.d != null).map((x) => ({ at: doyOf(x), y: x.cal === 'g' ? x.y : null }));
  const first = (v) => (typeof v === 'string' ? read(v)[0]?.at : v && typeof v === 'object' ? read(String(v.en ?? v.bn ?? ''))[0]?.at : undefined);
  const walk = (v) => {
    if (typeof v === 'string') {
      const got = read(v);
      for (const { at, y } of got) { if (!days.has(at)) days.set(at, new Set()); if (y) days.get(at).add(y); }
      for (const m of digits(v).matchAll(/(?<!\d)(1[89]\d\d|20\d\d|2100)(?!\d)/g)) years.add(+m[1]);
      if (got.length === 2 && /[–—]|\bto\b|থেকে/.test(v) && v.length < 60) spans.push(got.map((x) => x.at));
    } else if (typeof v === 'number') { if (Number.isInteger(v) && v >= 1800 && v <= 2100) years.add(v); } else if (Array.isArray(v)) v.forEach(walk);
    else if (v && typeof v === 'object') {
      for (const [a, b] of [['start', 'end'], ['from', 'to']]) {
        const x = first(v[a]), y = first(v[b]);
        if (x != null && y != null) spans.push([x, y]);
      }
      Object.values(v).forEach(walk);
    }
  };
  walk(data);
  return { days, spans, years };
}

/** The dates an answer states that nothing it was given holds: a wrong day, or the right day in a wrong year. */
export function looseDates(reply, data, message = '', now = todayDhaka()) {
  const stated = statedDates(reply);
  if (!stated.length) return [];
  const { days, spans, years } = dataDates([data, String(message)]), N = new Date(now).getUTCFullYear();
  const from = now - PAST_DAYS * DAY, to = now + FORECAST_DAYS * DAY, near = [doy(from), doy(to)];
  const wrongYear = (x, at) => {
    if (x.y == null) return false;
    if (x.cal === 'b') return !(x.y >= N - 594 && x.y <= N - 592) && x.y !== N && x.y !== N + 1; // 2026–27 is 1433 in the Bangla calendar
    if (x.d == null) return x.y > N + 1 ? !years.has(x.y) : x.y < 1950 && !years.has(x.y); // "June 2013" may be the weather record
    const known = [...days].filter(([d, ys]) => d === at && ys.size).flatMap(([, ys]) => [...ys]);
    if (known.length) return !known.includes(x.y);
    if (inside(at, near)) { const t = Date.UTC(x.y, x.m, x.d); return t < from - DAY || t > to; }
    // the coming one, or one gone by in the last half year; "15 January 2026", said in December 2026, is neither
    const ago = (now - Date.UTC(x.y, x.m, x.d)) / DAY;
    if (x.y >= N) return ago > 183 || ago < -366;
    return !years.has(x.y);
  };
  return stated.filter((x) => {
    if (x.d == null) return wrongYear(x, null);
    const at = doyOf(x), slack = x.cal === 'b' ? 1 : 0; // a Bangla month can start a day apart between calendars
    const held = inside(at, near) || [...days.keys()].some((d) => gap(d, at) <= slack) || spans.some((s) => inside(at, s));
    return !held || wrongYear(x, at);
  });
}
