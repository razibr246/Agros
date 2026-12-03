// Farmer's Update (খামারির হালনাগাদ): a farmer's own short field report, kept as a dated timeline per field and read
// against the live forecast and the field's own 25-season NASA POWER record. Pure functions, no React.
//
// The plan this follows is docs/FARMER_UPDATE.md (from "FieldShift360 · Farmer's Update", 2 Dec 2026; FieldShift360 is
// this app). Rules kept from it:
//   - a farmer's report is "farmer-reported" and is never turned into a measurement or a diagnosis;
//   - observed time and submitted time stay separate (a report can be backdated);
//   - the same report sent twice (an offline retry) is stored once (its sync key);
//   - every insight names its evidence, freshness, confidence, limitations and rule version;
//   - no fertiliser or pesticide dose, ever; a reported pest or disease goes to the upazila office;
//   - a stale or missing forecast can never raise a warning on its own;
//   - the office sees a union only when at least MIN_CELL different farms reported there (small-cell suppression).

import { parseISO, addDays, iso, DAY } from './dates.js';

export const RULE_VERSION = 'FU-1.0 (3 Dec 2026)';
export const MAX_UPDATES = 600; // kept on the phone; older reports drop off first
export const MAX_NOTE = 500;
export const MAX_BACKDATE_DAYS = 30;
export const MIN_CELL = 5; // regional view: fewer farms than this in a union and its numbers are not shown
export const HEAVY_RAIN_DAY = 44; // mm in a day, BMD heavy-rain class (docs/THRESHOLDS.md)
export const UREA_WASH_3D = 20; // mm over the day and the next two (docs/THRESHOLDS.md, urea top-dress rule)
export const DRY_NEXT3 = 5; // mm over the next three days counted as "no real rain coming" (assumption, docs/THRESHOLDS.md)

// The quick update's answers (plan §6.1). `score` orders them, worst = lowest.
export const CROP_STATUS = [
  { id: 'very_good', score: 5, bn: 'খুব ভালো', en: 'Very good' },
  { id: 'good', score: 4, bn: 'ভালো', en: 'Good' },
  { id: 'normal', score: 3, bn: 'স্বাভাবিক', en: 'Normal' },
  { id: 'slow', score: 2, bn: 'ধীর', en: 'Slow' },
  { id: 'poor', score: 1, bn: 'খারাপ', en: 'Poor' },
];
export const SOIL_STATUS = [
  { id: 'dry', bn: 'শুকনো', en: 'Dry' },
  { id: 'normal', bn: 'স্বাভাবিক', en: 'Normal' },
  { id: 'moist', bn: 'ভেজা', en: 'Moist' },
  { id: 'waterlogged', bn: 'পানি জমে আছে', en: 'Waterlogged' },
  { id: 'unknown', bn: 'জানা নেই', en: 'Not sure' },
];
export const ACTIVITIES = [
  { id: 'irrigation', bn: 'সেচ', en: 'Watering' },
  { id: 'fertilizer', bn: 'সার', en: 'Fertiliser' },
  { id: 'weeding', bn: 'আগাছা', en: 'Weeding' },
  { id: 'pest_control', bn: 'রোগ-পোকা দমন', en: 'Pest or disease control' },
  { id: 'care', bn: 'পরিচর্যা', en: 'Field care' },
  { id: 'harvest', bn: 'ফসল তোলা', en: 'Harvesting' },
  { id: 'none', bn: 'কিছু না', en: 'Nothing today' },
  { id: 'other', bn: 'অন্য কাজ', en: 'Other' },
];
export const PROBLEMS = [
  { id: 'none', bn: 'না', en: 'No' },
  { id: 'pest', bn: 'পোকা', en: 'Insects' },
  { id: 'disease', bn: 'রোগের লক্ষণ', en: 'Disease signs' },
  { id: 'water', bn: 'পানির সমস্যা', en: 'Water problem' },
  { id: 'weather', bn: 'ঝড়-বৃষ্টি-শিলা', en: 'Storm, rain or hail' },
  { id: 'other', bn: 'অন্য', en: 'Something else' },
];
const byId = (list) => Object.fromEntries(list.map((x) => [x.id, x]));
export const CROP = byId(CROP_STATUS), SOIL = byId(SOIL_STATUS), ACT = byId(ACTIVITIES), PROB = byId(PROBLEMS);

// A key the phone makes once per report, so a retry after a lost connection is not a second report.
export const newSyncKey = (rand = Math.random) => `fu-${Date.now().toString(36)}-${Math.floor(rand() * 1e9).toString(36)}`;

/**
 * Check a quick update and return it as a stored record, or the reasons it cannot be saved.
 * `observedAt` / `submittedAt` are epoch ms. Nothing here is a measurement: the record says `source: 'farmer'`.
 */
export function makeUpdate(input) {
  const errors = [];
  const { farmerId, parcelId = null, cropId = null, cropStatus, soilStatus, activities = [], problem = 'none', note = '', observedAt, submittedAt, syncKey, union = null } = input ?? {};
  if (!farmerId) errors.push('farmer');
  if (!syncKey) errors.push('syncKey');
  if (!CROP[cropStatus]) errors.push('cropStatus');
  if (!SOIL[soilStatus]) errors.push('soilStatus');
  if (!PROB[problem]) errors.push('problem');
  const acts = [...new Set(activities)];
  if (!acts.length || acts.some((a) => !ACT[a])) errors.push('activities');
  if (acts.includes('none') && acts.length > 1) errors.push('activities');
  if (!Number.isFinite(observedAt) || !Number.isFinite(submittedAt)) errors.push('time');
  else {
    if (observedAt > submittedAt + 5 * 60e3) errors.push('future'); // a few minutes of clock drift allowed
    if (submittedAt - observedAt > MAX_BACKDATE_DAYS * DAY) errors.push('tooOld');
  }
  const text = String(note ?? '').trim();
  if (text.length > MAX_NOTE) errors.push('note');
  if (problem !== 'none' && problem === 'other' && !text) errors.push('noteNeeded'); // "something else" needs a word
  if (errors.length) return { ok: false, errors: [...new Set(errors)] };
  return {
    ok: true,
    update: {
      id: syncKey, syncKey, farmerId, parcelId, cropId, union,
      type: problem !== 'none' ? 'PROBLEM_REPORT' : acts.includes('none') ? 'DAILY_CHECK_IN' : 'FIELD_ACTIVITY',
      cropStatus, soilStatus, activities: acts, problem, note: text,
      observedAt, submittedAt, source: 'farmer', sync: 'saved',
    },
  };
}

/** Add an update once: the same sync key twice keeps the first (an offline retry), the list stays newest first. */
export function addUpdate(list, update) {
  const cur = Array.isArray(list) ? list : [];
  if (!update?.syncKey || cur.some((u) => u.syncKey === update.syncKey)) return cur;
  return [update, ...cur].sort((a, b) => b.observedAt - a.observedAt).slice(0, MAX_UPDATES);
}

/** Change what a saved report says (the farmer's own correction); the sync key, times and source stay. */
export function correctUpdate(list, syncKey, patch, editedAt) {
  return (list ?? []).map((u) => (u.syncKey === syncKey
    ? { ...u, ...pick(patch, ['cropStatus', 'soilStatus', 'activities', 'problem', 'note']), editedAt }
    : u));
}
const pick = (o, keys) => Object.fromEntries(keys.filter((k) => o && k in o).map((k) => [k, o[k]]));

/** One field's timeline, newest observation first. Reports without a parcel belong to the farmer's main field. */
export function timelineOf(list, { farmerId, parcelId = null }) {
  return (list ?? []).filter((u) => u.farmerId === farmerId && (parcelId ? u.parcelId === parcelId || !u.parcelId : true))
    .sort((a, b) => b.observedAt - a.observedAt);
}

/** Days in a row, up to `today`, with at least one report (a gentle habit count, not a score). */
export function streak(list, todayT) {
  const days = new Set((list ?? []).map((u) => iso(u.observedAt + 6 * 3600e3))); // Dhaka date
  let n = 0;
  for (let t = todayT; days.has(iso(t)); t = addDays(t, -1)) n++;
  return n;
}

/**
 * How fresh the weather behind an insight is (plan §8.2). Forecasts: fresh within 6 h, delayed within 24 h, stale after.
 * A saved offline copy is at best "delayed". No data at all is "unavailable".
 */
export function freshness(wx, now, { freshH = 6, staleH = 24 } = {}) {
  if (!wx || !Number.isFinite(wx.fetched ?? wx.saved?.at)) return { status: 'unavailable', at: null, ageH: null };
  const at = wx.saved?.at ?? wx.fetched;
  const ageH = Math.max(0, (now - at) / 3600e3);
  const status = ageH > staleH ? 'stale' : wx.saved || ageH > freshH ? 'delayed' : 'fresh';
  return { status, at, ageH };
}
export const FRESH_LABEL = {
  fresh: { bn: 'হালনাগাদ', en: 'Fresh' },
  delayed: { bn: 'কিছুটা পুরোনো', en: 'Delayed' },
  stale: { bn: 'পুরোনো', en: 'Stale' },
  unavailable: { bn: 'পাওয়া যায়নি', en: 'Unavailable' },
};

const quantile = (sorted, q) => {
  if (!sorted.length) return null;
  const i = (sorted.length - 1) * q, lo = Math.floor(i), hi = Math.ceil(i);
  return sorted[lo] + (sorted[hi] - sorted[lo]) * (i - lo);
};

/**
 * The field's own record for the same days of the year: total rain over `days` days ending yesterday (`dir: 'past'`)
 * or starting tomorrow (`dir: 'next'`), in every season of the NASA POWER record. Returns the quartiles and how many
 * seasons were usable. `clim` is engine/climate.js makeClimate output (variable 'prec', mm/day).
 */
export function rainBaseline(clim, todayT, { days = 7, dir = 'past', firstYear = 2001, lastYear = 2025 } = {}) {
  if (!clim?.val) return null;
  const d = new Date(todayT);
  const mm = String(d.getUTCMonth() + 1).padStart(2, '0'), dd = String(d.getUTCDate()).padStart(2, '0');
  if (mm === '02' && dd === '29') return rainBaseline(clim, addDays(todayT, -1), { days, dir, firstYear, lastYear });
  const sums = [];
  for (let y = firstYear; y <= lastYear; y++) {
    const t = parseISO(`${y}-${mm}-${dd}`);
    let s = 0, ok = true;
    for (let k = 0; k < days; k++) {
      const v = clim.val('prec', addDays(t, dir === 'past' ? -1 - k : 1 + k));
      if (v === undefined || v === null) { ok = false; break; }
      s += v;
    }
    if (ok) sums.push(s);
  }
  sums.sort((a, b) => a - b);
  if (sums.length < 10) return { n: sums.length, p25: null, median: null, p75: null };
  return { n: sums.length, p25: quantile(sums, 0.25), median: quantile(sums, 0.5), p75: quantile(sums, 0.75), sums };
}

/** Where a value falls in the record: 'below' the lower quarter, 'above' the upper quarter, else 'usual'. */
export function compareToRecord(value, base) {
  if (!Number.isFinite(value) || !base || base.p25 === null) return null;
  // A week with no rain in a season that is almost always dry is usual, not "below".
  if (value <= base.p25 && !(base.p75 !== null && base.p75 < 1)) return value < base.p25 ? 'below' : 'usual';
  if (value > base.p75) return 'above';
  return 'usual';
}

const SEV_RANK = { info: 0, watch: 1, warning: 2 };
const fmt = (x) => (Math.round(x * 10) / 10).toString();

/**
 * The insight for one update (plan §10–11): farmer report + live forecast + the field's record, through fixed rules.
 * Returns { severity, code, title, why, next, evidence[], confidence, limitations[], refer, rule, at }.
 * `wx` is engine/water.js fetchLiveWeather output (rain7 = last 7 days, rainNext3 = next 3, days[], today index).
 */
export function analyzeUpdate({ update, wx = null, now, past = null, next = null, cropName = null }) {
  const fr = freshness(wx, now);
  const usable = fr.status === 'fresh' || fr.status === 'delayed';
  const ev = [];
  const lim = [];
  const add = (kind, bn, en, extra = {}) => ev.push({ kind, bn, en, ...extra });

  add('farmer', `আপনি জানিয়েছেন: ফসল ${CROP[update.cropStatus].bn}, মাটি ${SOIL[update.soilStatus].bn}`,
    `You reported: crop ${CROP[update.cropStatus].en.toLowerCase()}, soil ${SOIL[update.soilStatus].en.toLowerCase()}`, { tag: 'DEMO', at: update.observedAt });

  let rain7 = null, next3 = null, maxDay = null, next7 = null;
  if (usable) {
    rain7 = wx.rain7; next3 = wx.rainNext3;
    const fut = (wx.days ?? []).slice(wx.today + 1, wx.today + 8).map((d) => d.rain ?? 0);
    next7 = fut.reduce((a, b) => a + b, 0);
    maxDay = Math.max(0, ...(wx.days ?? []).slice(wx.today, wx.today + 4).map((d) => d.rain ?? 0));
    add('forecast', `গত ৭ দিনে বৃষ্টি ${fmt(rain7)} মিমি, আগামী ৩ দিনে ${fmt(next3)} মিমি (পূর্বাভাস)`,
      `Rain: ${fmt(rain7)} mm in the last 7 days, ${fmt(next3)} mm forecast for the next 3`, { tag: 'MODEL', at: fr.at });
  } else {
    lim.push({ bn: 'আবহাওয়ার তথ্য নেই বা পুরোনো, তাই শুধু আপনার কথা আর মৌসুমের রেকর্ড দেখা হয়েছে', en: 'The weather is missing or out of date, so only your report and the season record were used' });
  }
  const pastCmp = usable ? compareToRecord(rain7, past) : null;
  const nextCmp = usable ? compareToRecord(next7, next) : null;
  if (past?.median != null) {
    add('record', `২৫ মৌসুমের রেকর্ডে এই সপ্তাহে সাধারণত ${fmt(past.p25)}–${fmt(past.p75)} মিমি বৃষ্টি হয় (মাঝামাঝি ${fmt(past.median)})`,
      `In ${past.n} seasons of record this week usually had ${fmt(past.p25)}–${fmt(past.p75)} mm of rain (middle ${fmt(past.median)})`, { tag: 'MODEL' });
  } else {
    lim.push({ bn: 'এই জায়গার মৌসুমের রেকর্ড এখনো লোড হয়নি', en: 'The season record for this place has not loaded' });
  }

  const dry = update.soilStatus === 'dry';
  const wet = update.soilStatus === 'waterlogged';
  const weak = CROP[update.cropStatus].score <= 2;
  const acts = new Set(update.activities);
  const out = [];
  const push = (o) => out.push(o);

  if (update.problem === 'pest' || update.problem === 'disease') {
    push({ severity: weak ? 'warning' : 'watch', code: 'FU_PROBLEM_REFER', refer: true,
      title: { bn: 'লক্ষণটি উপজেলা কৃষি অফিসকে দেখান', en: 'Show the signs to the upazila agriculture office' },
      why: { bn: 'আপনার জানানো লক্ষণ একটি পর্যবেক্ষণ, রোগ নির্ণয় নয়। ভুল ওষুধে টাকা ও ফসল দুটোই যায়।', en: 'The signs you reported are an observation, not a diagnosis. The wrong spray costs money and can harm the crop.' },
      next: { bn: 'আক্রান্ত পাতার কাছ থেকে ছবি তুলে অফিসে পাঠান, ফসলের ডাক্তার দিয়েও দেখতে পারেন। নিজে থেকে কীটনাশক দেবেন না।', en: 'Take a close photo of an affected leaf and send it to the office; the crop doctor can give a first look. Do not spray on your own.' } });
  }
  if (update.problem === 'weather') {
    push({ severity: 'watch', code: 'FU_STORM_DAMAGE', refer: true,
      title: { bn: 'ঝড়-বৃষ্টির ক্ষতি অফিসকে জানান', en: 'Report the storm damage to the office' },
      why: { bn: 'ক্ষতির খবর অফিসে গেলে এলাকার সতর্কতা ও সহায়তার তালিকায় আসে।', en: 'Damage reported to the office counts towards area alerts and support lists.' },
      next: { bn: 'ক্ষতির জায়গার ছবি আর আনুমানিক কতটুকু জমি, তা লিখে পাঠান।', en: 'Send a photo and roughly how much of the field was hit.' } });
  }
  if ((dry || weak) && usable && pastCmp === 'below' && next3 < DRY_NEXT3) {
    push({ severity: dry && weak ? 'warning' : 'watch', code: 'FU_WATER_STRESS',
      title: { bn: 'পানির টান হতে পারে: সেচের আগে মাটি হাতে নিয়ে দেখুন', en: 'Possible water stress: feel the soil before watering' },
      why: { bn: 'আপনি মাটি শুকনো বা ফসল দুর্বল বলেছেন, গত সপ্তাহে বৃষ্টি এই সময়ের রেকর্ডের নিচের দিকে, আর আগামী ৩ দিনে বৃষ্টি প্রায় নেই।', en: 'You reported dry soil or a weak crop, last week’s rain was in the lowest quarter for this time of year, and almost no rain is forecast for the next 3 days.' },
      next: { bn: 'শিকড়ের গভীরতায় (৫–১০ সেমি) মাটি চেপে দেখুন; গুঁড়ো হলে আজকালের মধ্যে সেচ দিন। সেচের দিন আজকের পাতায় আছে।', en: 'Squeeze the soil at root depth (5–10 cm); if it crumbles, water within a day or two. The watering days are on Today.' } });
  } else if (dry && usable && next3 >= DRY_NEXT3) {
    push({ severity: 'info', code: 'FU_DRY_RAIN_COMING',
      title: { bn: 'মাটি শুকনো, তবে বৃষ্টি আসছে', en: 'Dry soil, but rain is on the way' },
      why: { bn: `আগামী ৩ দিনে ${fmt(next3)} মিমি বৃষ্টির পূর্বাভাস আছে।`, en: `${fmt(next3)} mm of rain is forecast over the next 3 days.` },
      next: { bn: 'বৃষ্টির পরে মাটি দেখে সেচের সিদ্ধান্ত নিন।', en: 'Check the soil after the rain before deciding to water.' } });
  }
  if (wet && usable && maxDay >= HEAVY_RAIN_DAY) {
    push({ severity: 'warning', code: 'FU_WATERLOG_HEAVY_RAIN',
      title: { bn: 'জমিতে পানি জমে আছে, আর ভারী বৃষ্টি আসছে', en: 'Water is standing, and heavy rain is coming' },
      why: { bn: `পূর্বাভাসে একদিনে ${fmt(maxDay)} মিমি বৃষ্টি, যা আবহাওয়া অধিদপ্তরের ভারী বৃষ্টির সীমার (৪৪ মিমি) ওপরে।`, en: `One forecast day has ${fmt(maxDay)} mm, above the BMD heavy-rain line of 44 mm.` },
      next: { bn: 'নালা খুলে পানি বের হওয়ার পথ রাখুন; আইল মেরামত করুন।', en: 'Open the drains so water can leave, and mend the bunds.' } });
  } else if (wet) {
    push({ severity: 'watch', code: 'FU_WATERLOGGED',
      title: { bn: 'জমিতে পানি জমে আছে', en: 'Water is standing in the field' },
      why: { bn: 'ধান ছাড়া বেশিরভাগ রবি ফসল জমা পানিতে শিকড় পচে নষ্ট হয়।', en: 'Most Rabi crops other than rice lose roots in standing water.' },
      next: { bn: 'নালা কেটে পানি বের করুন; দুদিনেও না নামলে অফিসকে জানান।', en: 'Cut a drain to let it out; tell the office if it has not gone in two days.' } });
  }
  if (acts.has('fertilizer') && usable && next3 + (wx.days?.[wx.today]?.rain ?? 0) >= UREA_WASH_3D) {
    push({ severity: 'watch', code: 'FU_FERT_BEFORE_RAIN',
      title: { bn: 'সার দেওয়ার পরপরই বৃষ্টি আসছে', en: 'Rain is due right after the fertiliser' },
      why: { bn: 'আজ আর পরের দুদিনে ২০ মিমি বা বেশি বৃষ্টিতে ওপরে ছিটানো ইউরিয়া ধুয়ে যেতে পারে।', en: '20 mm or more today and over the next two days can wash surface urea away.' },
      next: { bn: 'বাকি সার থাকলে বৃষ্টির পরে দিন। কতটুকু দেবেন, তা অফিস বা সার সুপারিশ নির্দেশিকা থেকে নিন।', en: 'If you still have some to apply, wait until after the rain. Take the amount from the office or the fertiliser guide, not from this app.' } });
  }
  if (acts.has('irrigation') && usable && next3 >= HEAVY_RAIN_DAY) {
    push({ severity: 'info', code: 'FU_WATERED_RAIN_COMING',
      title: { bn: 'সেচ দিয়েছেন; সামনে ভালো বৃষ্টি', en: 'You watered; good rain is coming' },
      why: { bn: `আগামী ৩ দিনে ${fmt(next3)} মিমি বৃষ্টির পূর্বাভাস।`, en: `${fmt(next3)} mm of rain is forecast over the next 3 days.` },
      next: { bn: 'পরের সেচ বৃষ্টির পরে মাটি দেখে ঠিক করুন; পাম্পের খরচ বাঁচবে।', en: 'Decide the next watering after the rain; it saves pump fuel.' } });
  }
  if (weak && !out.some((o) => o.severity !== 'info')) {
    push({ severity: 'watch', code: 'FU_WEAK_CROP',
      title: { bn: 'ফসল দুর্বল: কারণ খুঁজতে অফিসের সাহায্য নিন', en: 'Weak crop: ask the office to help find why' },
      why: { bn: 'আবহাওয়া বা মাটির পানিতে এখন স্পষ্ট কারণ দেখা যাচ্ছে না।', en: 'Neither the weather nor the soil water shows a clear cause right now.' },
      next: { bn: 'গাছ ও পাতার একটি ছবি দিয়ে অফিসে জানান; মাটি পরীক্ষা করা থাকলে সেটাও দেখান।', en: 'Send a photo of the plants and leaves to the office, with your soil test if you have one.' }, refer: true });
  }
  if (!out.length) {
    push({ severity: 'info', code: 'FU_RECORDED',
      title: { bn: 'হালনাগাদ রাখা হলো; অস্বাভাবিক কিছু দেখা যায়নি', en: 'Update saved; nothing unusual found' },
      why: { bn: 'আপনার জানানো অবস্থা আর আবহাওয়ায় সতর্ক হওয়ার মতো কিছু নেই।', en: 'Nothing in your report or the weather calls for care.' },
      next: { bn: 'কাল আবার ৩০ সেকেন্ডে জানালে জমির ইতিহাস পূর্ণ হবে।', en: 'Another 30-second update tomorrow keeps the field’s history complete.' } });
  }
  if (nextCmp === 'below' || nextCmp === 'above') {
    add('record', nextCmp === 'below' ? 'আগামী সপ্তাহের পূর্বাভাসে বৃষ্টি এই সময়ের রেকর্ডের চেয়ে কম' : 'আগামী সপ্তাহের পূর্বাভাসে বৃষ্টি এই সময়ের রেকর্ডের চেয়ে বেশি',
      nextCmp === 'below' ? 'Next week’s forecast rain is below the record for this time of year' : 'Next week’s forecast rain is above the record for this time of year', { tag: 'RULE' });
  }

  // A forecast that is stale or missing never raises a warning by itself (plan §11.4).
  out.sort((a, b) => SEV_RANK[b.severity] - SEV_RANK[a.severity]);
  const top = { ...out[0] };
  if (!usable && top.severity === 'warning' && !top.refer) top.severity = 'watch';

  // Confidence (no made-up probability): how many independent sources agree and how fresh they are.
  const sources = 1 + (usable ? 1 : 0) + (past?.median != null ? 1 : 0);
  const level = sources === 3 && fr.status === 'fresh' ? 'high' : sources >= 2 ? 'medium' : 'low';
  const confidence = {
    level,
    bn: level === 'high' ? 'বেশি: আপনার কথা, হালনাগাদ পূর্বাভাস আর ২৫ মৌসুমের রেকর্ড মিলিয়ে' : level === 'medium' ? 'মাঝারি: তিনটি সূত্রের দুটি পাওয়া গেছে বা পূর্বাভাস কিছুটা পুরোনো' : 'কম: শুধু আপনার জানানো অবস্থা',
    en: level === 'high' ? 'High: your report, a fresh forecast and 25 seasons of record' : level === 'medium' ? 'Medium: two of the three sources, or a delayed forecast' : 'Low: your report only',
  };
  lim.push({ bn: 'মাটির পানি মাপা হয়নি; আপনার হাতে দেখা আর আবহাওয়ার হিসাবই ভরসা', en: 'Soil moisture is not measured: your hand check and the weather are what this rests on' });
  lim.push({ bn: 'পূর্বাভাস ও রেকর্ড প্রায় ১০ কিমি ঘরের গড় (মডেল), আপনার জমির নিজস্ব মাপ নয়', en: 'Forecast and record are ~10 km grid averages (model), not your field’s own measurement' });

  return {
    ...top, others: out.slice(1).map((o) => ({ code: o.code, severity: o.severity, title: o.title })),
    evidence: ev, confidence, limitations: lim, freshness: fr, rule: RULE_VERSION, at: now,
    updateKey: update.syncKey, crop: cropName,
  };
}

/** Record the farmer's answer to an insight (helpful or not, and what they did). One answer per update. */
export function addInsightFeedback(list, { updateKey, code, helpful, action = null, at }) {
  const rest = (list ?? []).filter((f) => f.updateKey !== updateKey);
  return [{ updateKey, code, helpful: !!helpful, action, at }, ...rest].slice(0, MAX_UPDATES);
}

/**
 * The office's view (plan §10.8): per union, how many farms reported in the last `days` days and the share of
 * dry-soil, weak-crop and problem reports. A union with fewer than `minCell` farms is shown as suppressed, with no
 * numbers, so no single farm can be picked out. Names, notes and fields never leave this function.
 */
export function regionalSummary(list, { now, days = 7, minCell = MIN_CELL } = {}) {
  const since = now - days * DAY;
  const byUnion = new Map();
  for (const u of list ?? []) {
    if (!u.union || u.observedAt < since || u.observedAt > now + 3600e3) continue;
    const g = byUnion.get(u.union) ?? new Map();
    const prev = g.get(u.farmerId);
    if (!prev || u.observedAt > prev.observedAt) g.set(u.farmerId, u); // each farm counts once, by its latest report
    byUnion.set(u.union, g);
  }
  return [...byUnion.entries()].map(([union, g]) => {
    const latest = [...g.values()];
    const farms = latest.length;
    if (farms < minCell) return { union, suppressed: true, farms: null, minCell };
    const share = (f) => Math.round((100 * latest.filter(f).length) / farms);
    return {
      union, suppressed: false, farms,
      dry: share((u) => u.soilStatus === 'dry'),
      weak: share((u) => CROP[u.cropStatus]?.score <= 2),
      problem: share((u) => u.problem && u.problem !== 'none'),
    };
  }).sort((a, b) => (a.suppressed - b.suppressed) || (b.farms ?? 0) - (a.farms ?? 0));
}
