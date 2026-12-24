// The daily farm report and the warnings Agros Bot sends to a farmer's phone (scripts/bot/telegram_bot.mjs). Pure.
//
//   farmReport({ farmer, parcel, today, wx, forecast, river, riverCell, series, soil, told }) → { text, hazards }
//     Every line comes from a reading that was given: a source that did not answer is named as missing, never guessed.
//     told: { crop, planted } as the farmer wrote it to the bot. Without it the satellite's guess is shown as a guess,
//     and the checks that need a crop and a planting date (heat at flowering, soil water) are not run.
//   alertText({ farmer, hazard })                 → one warning
//   newAlerts(hazards, sent, now)                 → the hazards not sent in the last REPEAT_DAYS (or now more severe)
//   readMessage(text)                             → what the farmer wants: stop | start | report | help | crop | problem
//   phoneKey(raw)                                 → 8801XXXXXXXXX, or null
//
// Fixed wording only: no AI writes these messages, and none gives a dose, names a pesticide or diagnoses a disease.
// They go out in the app's name, never the agriculture office's (that needs an officer's approval, AGENTS.md).
// Ideas (consent, stop word, no repeated message, quiet hours) from the EndowWhatsAppChatBot repo; no code from it.
import { parseISO, daysBetween, fmtDate, bnDigits, iso, DAY } from './dates.js';
import { RABI_CROPS } from './crops.js';
import { fieldHazards } from './hazards.js';
import { fieldWater } from './fieldwater.js';
import { readField } from './fieldwatch.js';
import { sprayPlan } from './spray.js';
import { HAZARD_NAMES } from './farmerHome.js';
import { COLD_CROPS } from './weatherRisk.js';

export const REPEAT_DAYS = 3; // the same warning is not sent again within this many days unless it gets worse
export const QUIET = { from: 21, to: 6 }; // no unasked message between these hours, Dhaka time
const STALE_DAYS = 20; // a satellite pass older than this is called old

const d = (n) => bnDigits(Math.round(n));
const day = (s) => fmtDate(typeof s === 'string' ? parseISO(s) : s, 'bn');
// With no crop known, only the checks that do not depend on one (heavy rain, river flood) run.
const NO_CROP = { id: 'unknown', rules: [] };

export function phoneKey(raw) {
  let s = String(raw ?? '').replace(/[০-৯]/g, (c) => '০১২৩৪৫৬৭৮৯'.indexOf(c)).replace(/\D/g, '');
  if (s.startsWith('00')) s = s.slice(2);
  if (/^01[3-9]\d{8}$/.test(s)) s = `88${s}`;
  return /^8801[3-9]\d{8}$/.test(s) ? s : null;
}

export const isQuiet = (hour) => hour >= QUIET.from || hour < QUIET.to;

const CROP_WORDS = [['mustard', /সরিষা|সরিসা|mustard/i], ['boro', /বোরো|boro/i], ['wheat', /গম|wheat/i], ['lentil', /মসুর|lentil/i], ['tomato', /টমেটো|tomato/i]];

export function readMessage(raw, today) {
  const text = String(raw ?? '').trim();
  const low = text.toLowerCase();
  if (/^\/?(stop|বন্ধ|থামাও|থামান)([\s।!.]|$)/.test(low)) return { kind: 'stop' };
  if (/^\/?(start|চালু)([\s।!.]|$)/.test(low)) return { kind: 'start' };
  if (/^\/?(report|রিপোর্ট)([\s।!?.]|$)/.test(low)) return { kind: 'report' };
  if (/^\/?(help|সাহায্য)([\s।!?.]|$)/.test(low)) return { kind: 'help' };
  if (/^\/?(crop|ফসল)\s/.test(low)) {
    const crop = CROP_WORDS.find(([, re]) => re.test(low))?.[0] ?? null;
    const m = low.replace(/[০-৯]/g, (c) => '০১২৩৪৫৬৭৮৯'.indexOf(c)).match(/(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})/);
    const planted = m ? `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}` : null;
    const t = planted ? parseISO(planted) : NaN;
    const real = Number.isFinite(t) && iso(t) === planted;
    const age = real && today != null ? daysBetween(t, today) : null;
    if (!crop || !real || age == null || age < 0 || age > 200) return { kind: 'crop', ok: false };
    return { kind: 'crop', ok: true, crop, planted };
  }
  return text ? { kind: 'problem', text: text.slice(0, 1000) } : { kind: 'empty' };
}

function fieldLines(series, today, told) {
  const rf = readField({ series }, { today });
  if (!rf.last) return ['🛰️ জমির কোনো পরিষ্কার উপগ্রহ ছবি পাওয়া যায়নি।'];
  const out = [`🛰️ জমির সবুজ (উপগ্রহ, ${day(rf.last.d)}): ${d(rf.last.ndvi * 100)}/১০০`];
  // against the clear pass nearest ten days earlier, not the one a day or two before
  const before = rf.series.filter((o) => { const n = daysBetween(parseISO(o.d), parseISO(rf.last.d)); return n >= 5 && n <= 20; })
    .sort((a, b) => Math.abs(10 - daysBetween(parseISO(a.d), parseISO(rf.last.d))) - Math.abs(10 - daysBetween(parseISO(b.d), parseISO(rf.last.d))))[0];
  if (before) {
    const diff = rf.last.ndvi - before.ndvi;
    out.push(`${Math.abs(diff) < 0.05 ? '➡️ প্রায় আগের মতোই' : diff > 0 ? '📈 সবুজ বেড়েছে' : '📉 সবুজ কমেছে'}: ${day(before.d)} ছিল ${d(before.ndvi * 100)}`);
  }
  if (!told?.crop && rf.top?.pattern.crops.length) out.push(`ছবি দেখে অনুমান: ${rf.top.pattern.name.bn} (নিশ্চিত নয়)`);
  // The comparison with a typical crop needs the right crop, so it is shown only while it is the satellite's own guess.
  for (const f of rf.findings.filter((x) => x.tone !== 'ok' && (!told?.crop || !['vigour', 'drop'].includes(x.kind)))) out.push(`⚠️ ${f.bn}`);
  if (rf.ageDays > STALE_DAYS) out.push(`(ছবিটি ${d(rf.ageDays)} দিনের পুরোনো)`);
  return out;
}

export function hazardsFor({ parcel, today, wx, river, riverCell, soil, told }) {
  const crop = told?.crop ? RABI_CROPS[told.crop] : null;
  const plantT = crop && told.planted ? parseISO(told.planted) : null;
  const fw = crop && plantT != null && wx ? fieldWater({ crop, plantT, soil, area_dec: parcel.area_dec, wx, today }) : null;
  const hz = fieldHazards({ crop: crop ?? NO_CROP, plantT, today, wx, fw, field: parcel, river, riverCell });
  // hazards.js passes a crop with no cold limit as clear; here it was not judged, so it is not called clear.
  return { ...hz, clear: hz.clear.filter((id) => id !== 'cold' || COLD_CROPS.includes(crop?.id)), crop, plantT };
}

const hazardLine = (h) => `${h.severity === 'high' ? '🔴' : '🟠'} ${HAZARD_NAMES[h.id]?.bn ?? h.id}${h.date ? ` (${day(h.date)})` : ''}: ${h.advice[0]?.bn ?? h.rule.bn}`;

export function farmReport({ farmer, parcel, today, wx = null, forecast = null, river = null, riverCell = null, series = [], soil = null, told = null }) {
  const hz = hazardsFor({ parcel, today, wx, river, riverCell, soil, told });
  const L = [`🌾 ${farmer.name.bn}, আজকের জমির রিপোর্ট`, `📅 ${day(today)}`, `📍 ${parcel.name.bn}, ${parcel.place.bn} (${d(parcel.area_dec)} শতাংশ)`];
  if (hz.crop) L.push(`🌱 ${hz.crop.name.bn}${hz.plantT != null ? `, বয়স ${d(daysBetween(hz.plantT, today))} দিন (আপনার দেওয়া তথ্য)` : ''}`);

  L.push('', ...fieldLines(series, today, told), '');

  const w = wx?.days?.[wx.today];
  if (w && w.d === iso(today)) {
    L.push(`🌤️ আজ সর্বোচ্চ ${d(w.tmax)}°, সর্বনিম্ন ${d(w.tmin)}°`);
    const sum = (n) => wx.days.slice(wx.today + 1, wx.today + 1 + n).reduce((a, x) => a + (x.rain ?? 0), 0);
    L.push(`🌧️ বৃষ্টি: গত ৭ দিনে ${d(wx.rain7)} মিমি, আগামী ৭ দিনে ${d(sum(7))} মিমি`);
  } else L.push('🌤️ আবহাওয়ার পূর্বাভাস এখন পাওয়া যায়নি।');
  const best = forecast ? sprayPlan(forecast.hours, { fromTime: forecast.current?.time?.slice(0, 13) }).best : null;
  if (best) L.push(`🍃 স্প্রে করতে হলে ভালো সময়: ${day(best.date)}, ${d(best.from)}টা থেকে ${d(best.to)}টা (২৪ ঘণ্টার ঘড়ি)`);

  L.push('');
  if (hz.hazards.length) L.push('সতর্কতা:', ...hz.hazards.map(hazardLine));
  else if (hz.clear.length) L.push(`✅ যা দেখা হয়েছে, তাতে ঝুঁকি নেই: ${hz.clear.map((id) => HAZARD_NAMES[id]?.bn ?? id).join(', ')}`);
  const missed = [!wx && 'আবহাওয়া', !river && riverCell?.applies && 'নদী'].filter(Boolean);
  if (missed.length) L.push(`❔ আজ দেখা যায়নি: ${missed.join(', ')}`);

  if (!hz.crop) L.push('', 'আপনার ফসল জানালে রিপোর্ট আরও ভালো হবে। এভাবে লিখুন:', 'ফসল সরিষা ১৫-১১-২০২৬');
  L.push('', 'তথ্য: Sentinel-2 উপগ্রহ, Open-Meteo, GloFAS। এগুলো হিসাব ও পূর্বাভাস; জমি নিজে দেখে সিদ্ধান্ত নিন।', 'বন্ধ করতে লিখুন: বন্ধ');
  return { text: L.join('\n'), hazards: hz.hazards };
}

export const alertText = ({ farmer, parcel, hazard: h }) => [
  `${h.severity === 'high' ? '🔴 জরুরি সতর্কতা' : '🟠 সতর্কতা'}: ${HAZARD_NAMES[h.id]?.bn ?? h.id}`,
  `${farmer.name.bn}, ${parcel.name.bn}${h.date ? `, ${day(h.date)}` : ''}`,
  h.rule.bn, '', 'কী করবেন:', ...h.advice.map((a) => `• ${a.bn}`), '', 'এটি পূর্বাভাসের হিসাব, নিশ্চিত নয়। বন্ধ করতে লিখুন: বন্ধ',
].join('\n');

const RANK = { medium: 1, high: 2 };
export const newAlerts = (hazards, sent = {}, now = Date.now()) => hazards.filter((h) => {
  const s = sent[h.id];
  return !s || now - s.at >= REPEAT_DAYS * DAY || RANK[h.severity] > RANK[s.severity];
});
