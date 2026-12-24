// The four cards under the field map, from real readings only (replaces the fixed example numbers, 14 Dec 2026):
//   stage  [SAT + AI] the crop and stage the field's own Sentinel-2 green-cover curve matches (fieldwatch.readField)
//   ndvi   [SAT]      the latest clear pass: NDVI, the typical value for that stage, last year, how uneven, a sparkline
//   dose   [RECORD]   the BARC FRG-2024 medium-fertility norm for the crop in the field (or the next one), worked out
//                     for this field's area: a guide value, never a soil test, and the page says so
//   work   [MODEL/SAT/RULE] what to do next, each item carrying the source that produced it
// Pure and tested (fieldCards.test.js). A field with no saved or live passes gets nulls, never a stand-in number.
import { readField, PATTERNS } from './fieldwatch.js';
import { calculateBarcFrg2024, BARC_FRG_2024_NORMS } from './barcFrg2024.js';
import { parseISO, todayDhaka } from './dates.js';

// Which crop of a pattern is in the ground on a day (mustard then Boro: mustard to January, Boro from February).
export function cropInGround(patternId, t) {
  const p = PATTERNS[patternId];
  if (!p || !p.crops.length) return null;
  if (patternId === 'mustard_boro') { const m = new Date(t).getUTCMonth() + 1; return m >= 2 && m <= 6 ? 'boro' : 'mustard'; }
  if (patternId === 'late_rabi') { const d = new Date(t), md = (d.getUTCMonth() + 1) * 100 + d.getUTCDate(); return md >= 1101 && md < 1210 ? 'aman' : md >= 220 && md < 601 ? 'late_rabi' : null; }
  return p.crops[0];
}

const LATE = /harvest|land preparation|fallow/i;

export function fieldCards({ series = [], parcel = null, weather = null, nextCrop = null, today = todayDhaka() } = {}) {
  const rf = readField({ series }, { today });
  const out = { stage: null, ndvi: null, dose: null, work: [], weather: null, ageDays: rf.ageDays ?? null, date: rf.last?.d ?? null };

  // ---- stage ----
  if (rf.top && rf.stage) {
    const stages = rf.top.pattern.stages ?? [];
    const idx = Math.max(0, stages.findIndex((s) => s[3] === rf.stage.en));
    out.stage = {
      pattern: rf.top.id, name: rf.top.pattern.name, confidence: Math.round((rf.top.p ?? 0) * 100),
      bn: rf.stage.bn, en: rf.stage.en, step: idx + 1, of: stages.length || 1,
      steps: stages.map((s) => ({ bn: s[2], en: s[3] })), notField: !!rf.top.pattern.notField,
    };
  }

  // ---- NDVI ----
  if (rf.last) {
    const vigour = rf.findings.find((f) => f.kind === 'vigour' || f.kind === 'drop' || f.kind === 'uneven' || f.kind === 'flood' || f.kind === 'dry' || f.kind === 'pin');
    out.ndvi = {
      value: rf.last.ndvi, expected: rf.expected, vsLastYear: rf.vsLastYear, sd: rf.last.sd, ndmi: rf.last.ndmi,
      level: rf.level, note: vigour ? { bn: vigour.bn, en: vigour.en, tone: vigour.tone } : null,
      spark: rf.series.slice(-12).map((o) => ({ d: o.d, v: o.ndvi })),
    };
  }

  // ---- dose: the crop growing now, else the next crop ----
  const growing = out.stage && !LATE.test(out.stage.en) ? cropInGround(out.stage.pattern, rf.last ? parseISO(rf.last.d) : today) : null;
  const cropId = [growing, nextCrop, parcel?.last_crop].find((c) => c && BARC_FRG_2024_NORMS[c]) ?? null;
  if (cropId) {
    const n = BARC_FRG_2024_NORMS[cropId];
    const area = Number(parcel?.area_dec) > 0 ? Number(parcel.area_dec) : null;
    const calc = area ? calculateBarcFrg2024({ cropId, area, unit: 'decimal' }) : null;
    out.dose = {
      cropId, crop: { bn: n.bn, en: n.en }, now: cropId === growing,
      perHa: { N: n.N, P: n.P, K: n.K, S: n.S },
      field: calc ? { areaDec: area, ureaKg: calc.fertilizersKg?.urea ?? null, dapKg: calc.fertilizersKg?.dap ?? null, mopKg: calc.fertilizersKg?.mop ?? null } : null,
    };
  }

  // ---- weather today (the live 16-day forecast) ----
  const w = weather && !weather.unavailable && weather.days ? weather.days[weather.today] : null;
  if (w) out.weather = { tmax: w.tmax, tmin: w.tmin, et0: w.et0, rain: w.rain, rainNext3: weather.rainNext3, saved: !!weather.saved };

  // ---- work: at most three, most urgent first ----
  const work = [];
  const add = (tone, tag, bn, en) => work.push({ tone, tag, bn, en });
  const r3 = weather && !weather.unavailable && weather.rainNext3 != null ? Number(weather.rainNext3) : null;
  for (const f of rf.findings.filter((x) => x.tone === 'warn')) add('warn', 'SAT', f.bn, f.en);
  if (r3 != null && r3 >= 10) add('watch', 'MODEL', `আগামী ৩ দিনে প্রায় ${Math.round(r3)} মিমি বৃষ্টি: সেচ, ইউরিয়া উপরি প্রয়োগ ও স্প্রে বৃষ্টির পরে করুন।`, `About ${Math.round(r3)} mm of rain in the next 3 days: water, top-dress urea and spray after it.`);
  else if (r3 != null && r3 < 2 && growing) add('ok', 'MODEL', 'আগামী ৩ দিন বৃষ্টি প্রায় নেই: জমির পানি দেখে সেচ দিন।', 'Almost no rain in the next 3 days: check the field’s water and irrigate if needed.');
  for (const f of rf.findings.filter((x) => x.tone === 'watch')) add('watch', 'SAT', f.bn, f.en);
  if (out.stage && /ripening/i.test(out.stage.en)) add('ok', 'RULE', 'ধান পাকছে: কাটার দিন ঠিক করুন, শুকনো দিনের পূর্বাভাস দেখে নিন।', 'The rice is ripening: set a harvest day and look for dry days in the forecast.');
  if (out.stage && /harvest/i.test(out.stage.en)) add('ok', 'RULE', `কাটা শেষ হলে পরের ফসলের জন্য জমি তৈরি করুন${out.dose && !out.dose.now ? ` (${out.dose.crop.bn})` : ''}।`, `Once harvested, prepare the land for the next crop${out.dose && !out.dose.now ? ` (${out.dose.crop.en})` : ''}.`);
  if (out.ageDays != null && out.ageDays > 20) add('watch', 'SAT', `শেষ পরিষ্কার উপগ্রহ ছবি ${out.ageDays} দিন আগের; নতুন ছবির অপেক্ষা, ততদিন জমি ঘুরে দেখুন।`, `The last clear satellite picture is ${out.ageDays} days old; until a new one, walk the field.`);
  const rank = { warn: 0, watch: 1, ok: 2 };
  out.work = work.sort((a, b) => rank[a.tone] - rank[b.tone]).slice(0, 3);
  return out;
}
