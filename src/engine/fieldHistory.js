// The long memory Chakra has of a field: how green each winter was since 2001 (MODIS) and a generation ago (Landsat), 25 years of
// weather at the upazila, the fertiliser of a crop on this field with its days, and what may follow. Pure, tested
// (fieldHistory.test.js); components/chakra/fieldBook.js and officeSource.js bring the data, api/agent.js sends it.
//
// What nobody recorded is said to be unknown: no satellite record of 2001 names the crop that stood there, so a past winter is
// "green" or "thin", never "Boro". The only crops named are the office register's last one and those the satellite reads now.
import { fieldGreen, landsatThenNow } from './landsat.js';
import { calculateBarcFrg2024, BARC_FRG_2024_NORMS } from './barcFrg2024.js';
import { addDays, iso, num } from './dates.js';

const both = (bn, en) => ({ bn, en });
const r2 = (v) => (v == null ? null : Math.round(v * 100) / 100), r1 = (v) => (v == null ? null : Math.round(v * 10) / 10);
const mean = (v) => (v.length ? v.reduce((a, b) => a + b, 0) / v.length : null);

/** A question about the past of the land, the weather or the crop, or about long years. */
export const PAST_Q = /ইতিহাস|অতীত|আগের বছর|গত বছর|গতবছর|(?:[০-৯\d]+|এক|দুই|তিন|চার|পাঁচ|দশ|বিশ|পঁচিশ|কত)\s*(?:বছর|সাল)|বছরের|(?:২০|20)[০-৯\d]{2}|\b(?:history|past|last year|years? ago|ago|\d+ years?|record|used to)\b/i;
export const askedYears = (text, thisYear) => {
  const t = String(text ?? '').replace(/[০-৯]/g, (d) => '০১২৩৪৫৬৭৮৯'.indexOf(d)), out = new Set();
  for (const m of t.matchAll(/(?<!\d)((?:19|20)\d{2})(?!\d)/g)) out.add(+m[1]);
  const W = { এক: 1, দুই: 2, তিন: 3, চার: 4, পাঁচ: 5, দশ: 10, one: 1, two: 2, three: 3, five: 5, ten: 10 };
  for (const m of t.matchAll(/(\d{1,2}|এক|দুই|তিন|চার|পাঁচ|দশ|\bone|\btwo|\bthree|\bfive|\bten)\s*(?:বছর|years?)\s*(?:আগে|আগের|ago)/gi)) out.add(thisYear - (W[m[1].toLowerCase()] ?? +m[1]));
  if (/গত ?বছর|last year/i.test(t)) out.add(thisYear - 1);
  const span = t.match(/((?:19|20)\d\d)\s*(?:সাল)?\s*(?:থেকে|হতে|to|-|–)\s*((?:19|20)\d\d)/i); // from one year to another: every year between
  if (span) for (let y = +span[1]; y <= Math.min(+span[2], thisYear); y++) out.add(y);
  return [...out].filter((y) => y >= 1984 && y <= thisYear).sort();
};

const word = (z) => (z <= -1 ? 'much thinner than usual' : z <= -0.4 ? 'a little thinner than usual' : z < 0.4 ? 'as usual' : z < 1 ? 'a little greener than usual' : 'much greener than usual');
/** The field's winters since 2001; `years` are always given in full, the rest in short unless `full`. null when there is no record. */
export function greenYears(fieldId, upazilaId, { full = false, years = [] } = {}) {
  const g = fieldGreen(fieldId, upazilaId), old = landsatThenNow(fieldId, upazilaId);
  if (!g && !old) return null;
  const out = { what: 'how green the field was in January–February, 0 (bare) to 1 (full crop); it shows whether a crop stood there, never which crop or its yield' };
  if (g) {
    const last = g.rabi.at(-1).y, keep = new Set(years.length ? years : [last, last - 1, last - 2]);
    const rows = g.rabi.filter((r) => full || keep.has(r.y)).map((r) => ({ year: r.y, green: r2(r.v), against_its_own_trend: word(r.z) }));
    const by = [...g.rabi].sort((a, b) => a.v - b.v);
    Object.assign(out, { source: 'NASA MODIS, 250 m, one pixel over the field', from: g.years[0], to: g.years[1], winters: rows, weakest_winters: g.stressYears, greenest_winter: by.at(-1).y, thinnest_winter: by[0].y,
      change_in_ten_years: r2(g.rabi.perDecade), against_the_upazila_since_2016: g.vsArea == null ? null : r2(g.vsArea) });
  }
  if (old) out.a_generation_ago = { source: 'NASA/USGS Landsat, 30 m', winters: old.then.map((e) => ({ years: e.label.replace('–', ' to '), green: r2(e.ndvi) })), now_compared: old.direction };
  return out;
}

// NASA POWER's heat steps in 2017 (its source changed), so hot days and cold nights are compared only with years on the same side.
const STEP = 2017;
/** 25 years of weather from the app's own daily record: satellite rain (IMERG, steady over the years) and POWER's heat and cold. */
export function weatherYears(record, { years = [], full = false } = {}) {
  const clim = record?.raw ?? record; // the app's climate object keeps the file's own series under `raw`
  if (!clim?.tmax || !clim.start) return null;
  const t0 = Date.parse(`${clim.start}T00:00:00Z`), rainOf = clim.prec_imerg ?? clim.prec, by = new Map();
  for (let i = 0; i < clim.tmax.length; i++) {
    const d = new Date(t0 + i * 864e5), y = d.getUTCFullYear(), m = d.getUTCMonth() + 1;
    const o = by.get(y) ?? by.set(y, { year: y, n: 0, wet: 0, rain: 0, monsoon: 0, hot: 0, cold: 0 }).get(y);
    const p = rainOf[i];
    if (p != null) { o.wet++; o.rain += p; if (m >= 6 && m <= 9) o.monsoon += p; }
    if (clim.tmax[i] == null || clim.tmin[i] == null) continue;
    o.n++; if (clim.tmax[i] >= 36) o.hot++; if (clim.tmin[i] <= 10) o.cold++;
  }
  const rows = [...by.values()].filter((o) => o.n >= 360 && o.wet >= 360);
  if (rows.length < 5) return null;
  const era = (y) => rows.filter((o) => (o.year >= STEP) === (y >= STEP)), usualRain = mean(rows.map((o) => o.rain));
  const hotGap = (o) => o.hot - mean(era(o.year).map((x) => x.hot)), coldGap = (o) => o.cold - mean(era(o.year).map((x) => x.cold));
  const top = (f) => rows.reduce((a, o) => (f(o) > f(a) ? o : a)), last = rows.at(-1).year, keep = new Set(years.length ? years : [last, last - 1, last - 2]);
  const row = (o) => ({ year: o.year, rain_mm: Math.round(o.rain), rain_against_usual_pct: Math.round((o.rain / usualRain) * 100), june_to_september_rain_mm: Math.round(o.monsoon), days_36c_or_more: o.hot, usual_hot_days_then: Math.round(mean(era(o.year).map((x) => x.hot))), nights_10c_or_less: o.cold, usual_cold_nights_then: Math.round(mean(era(o.year).map((x) => x.cold))) });
  const dry = row(top((o) => -o.rain)), wet = row(top((o) => o.rain)), hot = row(top(hotGap)), Y = (y) => String(y).replace(/\d/g, (d) => '০১২৩৪৫৬৭৮৯'[d]);
  return { in_words: both(`${Y(rows[0].year)} থেকে ${Y(last)} সালের উপগ্রহের বৃষ্টির হিসাবে সবচেয়ে শুকনো বছর ছিল ${Y(dry.year)}, বৃষ্টি ${num(dry.rain_mm, 'bn')} মিলিমিটার; সবচেয়ে বেশি বৃষ্টি হয়েছে ${Y(wet.year)} সালে, ${num(wet.rain_mm, 'bn')} মিলিমিটার। বছরে গড়ে হয় ${num(Math.round(usualRain), 'bn')} মিলিমিটার।`, `In the satellite rain record of ${rows[0].year} to ${last} the driest year was ${dry.year}, with ${num(dry.rain_mm, 'en')} mm of rain; the wettest was ${wet.year}, with ${num(wet.rain_mm, 'en')} mm. The usual is ${num(Math.round(usualRain), 'en')} mm a year.`),
    source: 'the upazila’s daily record, not a gauge in the field: rain from the NASA/JAXA GPM IMERG satellites, heat and cold from the NASA POWER model', from: rows[0].year, to: last,
    compare: 'the heat record changed its source in 2017: compare hot days only with usual_hot_days_then, never a year before 2017 with one after it', usual_rain_mm: Math.round(usualRain),
    wettest: wet, driest: dry, hottest_for_its_time: hot, coldest_for_its_time: row(top(coldGap)), years: rows.filter((o) => full || keep.has(o.year)).map(row) };
}

// The window of each split as days after planting or sowing, read from the guide's own words ("১৫–২০ দিন", "15–20 DAT").
const daysIn = (en) => { const m = en.match(/(\d+)\s*[–-]\s*(\d+)\s*DA[ST]/); return m ? [+m[1], +m[2]] : null; };
const whole = (v, l) => num(v < 3 ? Math.round(v * 10) / 10 : Math.round(v), l, v < 3 ? { dp: 1 } : {});
function fertWords(c, k, areaDec) {
  const list = [['ইউরিয়া', 'urea', k.urea], ['ডিএপি', 'DAP', k.dap], ['এমওপি', 'MoP', k.mop], ['জিপসাম', 'gypsum', k.gypsum], ['দস্তা সার', 'zinc sulphate', k.znso4_mono], ['বরিক এসিড', 'boric acid', k.boric_acid]].filter((x) => x[2] > 0);
  const tops = c.nitrogenSplits.filter((s) => s.ureaKg > 0).map((s) => [daysIn(s.window.en), s.ureaKg]);
  const T = (l) => tops.map(([d, kg]) => (d ? (l === 'bn' ? `${num(d[0], l)}–${num(d[1], l)} দিনে ${whole(kg, l)} কেজি` : `${whole(kg, l)} kg at ${d[0]}–${d[1]} days`) : l === 'bn' ? `শেষ চাষে ${whole(kg, l)} কেজি` : `${whole(kg, l)} kg at the last ploughing`)).join(', ');
  return both(`বিএআরসির নির্দেশিকা অনুযায়ী এই ${num(Math.round(areaDec), 'bn')} শতক জমিতে ${c.cropName.bn}-এ পুরো মৌসুমে লাগে ${list.map((x) => `${x[0]} ${whole(x[2], 'bn')} কেজি`).join(', ')}। ইউরিয়া ছাড়া বাকি সব শেষ চাষে, আর ইউরিয়া ভাগ করে: ${T('bn')}।`,
    `By the BARC guide this ${Math.round(areaDec)} decimal field takes, for ${c.cropName.en} over the season, ${list.map((x) => `${whole(x[2], 'en')} kg ${x[1]}`).join(', ')}. All but the urea goes in at the last ploughing; the urea is split: ${T('en')}.`);
}
/**
 * The BARC guide's fertiliser for a crop on this field with the days of each split. `plant` (ms) gives dates.
 * null when the guide has no norm for the crop.
 */
export function fertiliserPlan({ crop, areaDec, plant = null, tested = false }) {
  if (!BARC_FRG_2024_NORMS[crop] || !(areaDec > 0)) return null;
  const c = calculateBarcFrg2024({ cropId: crop, area: areaDec, unit: 'decimal' }), k = c.fertilizersKg;
  const kg = Object.fromEntries([['urea', k.urea], ['DAP', k.dap], ['MoP (potash)', k.mop], ['gypsum', k.gypsum], ['zinc sulphate', k.znso4_mono], ['boric acid', k.boric_acid]].filter(([, v]) => v > 0).map(([n, v]) => [n, r1(v)]));
  return { source: 'BARC Fertilizer Recommendation Guide 2024, for medium fertility land', whose: `a guide amount for the whole field (${r1(areaDec)} decimals), not worked out from a soil test${tested ? '; the farmer has a soil test, so the office can make it exact' : ''}`,
    crop: both(c.cropName.bn, c.cropName.en), whole_season_kg: kg, at_last_ploughing: 'all the DAP, potash, gypsum, zinc and boron',
    urea_top_dressing: c.nitrogenSplits.filter((s) => s.ureaKg > 0).map((s) => { const d = daysIn(s.window.en); return { kg: r1(s.ureaKg), when: s.window, ...(d ? { days_after_planting: `${d[0]} to ${d[1]}` } : {}), ...(d && Number.isFinite(plant) ? { from: iso(addDays(plant, d[0])), to: iso(addDays(plant, d[1])) } : {}) }; }),
    core_cost_taka: c.costTk.totalCore, in_words: fertWords(c, k, areaDec) };
}

/** The past of a field in two or three sentences without any AI, for a phone that is offline and for the voice page. */
export function historySay({ name, green, weather, lastCrop, years = [] }) {
  const n = (v) => num(v, 'bn'), bn = [], en = [];
  const w = green?.winters ?? [];
  const rec = [];
  if (green?.from) {
    rec.push(`"${name.bn}" জমির ${n(green.to - green.from + 1)} বছরের উপগ্রহের রেকর্ড আছে, ${String(green.from).replace(/\d/g, (d) => '০১২৩৪৫৬৭৮৯'[d])} থেকে।`, `There are ${green.to - green.from + 1} years of satellite record for “${name.en}”, from ${green.from}.`);
    const BN = { 'much thinner than usual': 'স্বাভাবিকের চেয়ে অনেক কম সবুজ', 'a little thinner than usual': 'একটু কম সবুজ', 'as usual': 'স্বাভাবিক সবুজ', 'a little greener than usual': 'একটু বেশি সবুজ', 'much greener than usual': 'অনেক বেশি সবুজ' };
    const said = (years.length ? w.filter((x) => years.includes(x.year)) : w.slice(-2)).slice(-3), Y = (y) => String(y).replace(/\d/g, (d) => '০১২৩৪৫৬৭৮৯'[d]);
    for (const x of said) { bn.push(`${Y(x.year)} সালের শীতে "${name.bn}" জমিটা ছিল ${BN[x.against_its_own_trend]}।`); en.push(`In the winter of ${x.year} “${name.en}” was ${x.against_its_own_trend === 'as usual' ? 'as green as usual' : x.against_its_own_trend}.`); }
    if (green.weakest_winters?.length && !years.length) { bn.push(`সবচেয়ে দুর্বল গেছে ${green.weakest_winters.slice(-3).map(Y).join(', ')} সালের শীত।`); en.push(`Its weakest winters were ${green.weakest_winters.slice(-3).join(', ')}.`); }
  }
  if (years.some((y) => y < 2001) && green?.a_generation_ago) { bn.push('২০০১-এর আগের পুরোনো উপগ্রহের ছবিতে জমিটা আজকের চেয়ে ' + (green.a_generation_ago.now_compared === 'greener' ? 'কম সবুজ ছিল।' : green.a_generation_ago.now_compared === 'browner' ? 'বেশি সবুজ ছিল।' : 'খুব আলাদা ছিল না।')); en.push(`In satellite pictures from before 2001 it was ${green.a_generation_ago.now_compared === 'greener' ? 'less green than now' : green.a_generation_ago.now_compared === 'browner' ? 'greener than now' : 'much as it is now'}.`); }
  const wy = weather?.years?.filter((x) => years.includes(x.year)) ?? [];
  for (const x of wy.slice(0, 2)) { bn.push(`${String(x.year).replace(/\d/g, (d) => '০১২৩৪৫৬৭৮৯'[d])} সালে উপগ্রহের হিসাবে উপজেলায় বৃষ্টি হয়েছিল ${n(x.rain_mm)} মিলিমিটার, স্বাভাবিক ${n(weather.usual_rain_mm)}।`); en.push(`In ${x.year} the upazila had ${num(x.rain_mm, 'en')} mm of rain; the usual is ${num(weather.usual_rain_mm, 'en')}.`); }
  if (!bn.length && !rec.length) return null;
  if (rec.length) { bn.push(rec[0]); en.push(rec[1]); }
  bn.push(`${lastCrop ? `অফিসের খাতায় শেষ ফসল ${lastCrop.bn}। তার আগে ` : ''}কোন বছর কোন ফসল ছিল তা কোথাও লেখা নেই, উপগ্রহ শুধু সবুজ দেখে।`);
  en.push(`${lastCrop ? `The last crop in the office register is ${lastCrop.en.toLowerCase()}. ` : ''}Which crop stood there in earlier years was not written down; the satellite sees only green.`);
  return both(bn.join(' '), en.join(' '));
}

const CROP_WORDS = [['boro', /বোরো|\bboro\b/i], ['aman', /আমন|\baman\b/i], ['aus', /আউশ|\baus\b/i], ['wheat', /গম|\bwheat\b/i], ['mustard', /সরিষা|সরষে|\bmustard\b/i], ['lentil', /মসুর|\blentils?\b/i], ['tomato', /টমেটো|\btomato/i], ['mungbean', /মুগ|\bmung/i], ['sesame', /তিল(?!ে)|\bsesame\b/i], ['jute', /পাট(?!া|ি)|\bjute\b/i], ['maize', /ভুট্টা|\bmaize\b|\bcorn\b/i], ['potato', /আলু|\bpotato/i]];
export const cropsSaid = (text) => CROP_WORDS.filter(([, re]) => re.test(String(text ?? ''))).map(([id]) => id);

/**
 * Everything long-lasting about the field a question is about: { field, last_crop, green_years, weather_years, fertiliser, next_crops, not_known }.
 * f: { id, name, dec, tested, lastCrop }; plan: { crop, plant } for the season plan's field; now: the crop the satellite reads there now.
 */
export function fieldMemory(text, { f, upazilaId, clim, plan = null, now = null, next = null, thisYear, lang = 'bn' }) {
  if (!f) return null;
  const full = PAST_Q.test(String(text ?? '')), years = askedYears(text, thisYear), pick = (v) => (v ? v[lang] ?? v.en : null);
  const crops = [...new Set([...cropsSaid(text), now, plan?.crop].filter(Boolean))].slice(0, 3);
  const fert = crops.map((crop) => fertiliserPlan({ crop, areaDec: f.dec, plant: plan?.crop === crop ? plan.plant : null, tested: f.tested })).filter(Boolean)
    .map((x) => ({ ...x, in_words: pick(x.in_words), crop: pick(x.crop), urea_top_dressing: x.urea_top_dressing.map((u) => ({ ...u, when: pick(u.when) })) }));
  // A named year gets that year alone: from the list of 25 a model once took 2022's rain for 2024, and the reply check cannot see that
  const all = full && !years.length, green = greenYears(f.id, upazilaId, { full: all, years }), weather = weatherYears(clim, { full: all, years });
  return { field: pick(f.name), ...(full ? { past_in_words: pick(historySay({ name: f.name, green, weather, lastCrop: f.lastCrop, years })) } : {}), last_winter_crop_in_the_office_register: pick(f.lastCrop), green_years: green, weather_years: weather && { ...weather, in_words: pick(weather.in_words) },
    fertiliser: fert, ...(next ? { next_crops_here: next } : {}),
    not_known: 'which crop stood here in earlier years, what it yielded and what fertiliser it got were never written down: say so, and tell what the satellite and the weather record show. Never name a past crop from greenness.' };
}

const FERT_Q = /(সার(?:ের)?(?![\u0980-\u09FF])|ইউরিয়া|ইউরিয়া|ডিএপি|এমওপি|পটাশ|টিএসপি)[^?]*(কত|কখন|কবে|লাগবে|দেব|মাত্রা)|(কত|কখন|কবে)[^?]*(সার(?![\u0980-\u09FF])|ইউরিয়া|ইউরিয়া)|\b(how much|when|what)\b[^?]*\b(fertili[sz]er|urea|dap|mop)\b/i;
/** "How much fertiliser, and when" said without any AI from fieldMemory(); null when it is not asked or the guide has no figure for the crop. */
export function fertiliserSay(text, memory, lang = 'bn') {
  const x = FERT_Q.test(String(text ?? '').normalize('NFC')) ? memory?.fertiliser?.[0] : null;
  return x ? `${memory.field}: ${x.in_words} ${lang === 'bn' ? 'এটা নির্দেশিকার হিসাব, মাটি পরীক্ষা নয়; কৃষি কর্মকর্তা মাটি দেখে ঠিক মাত্রা বলে দেবেন।' : 'This is the guide’s figure, not a soil test; the agriculture officer can make it exact.'}` : null;
}
