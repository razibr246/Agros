// Thermal phenology (Growing Degree Days) and stage-split fertilizer planning. [MODEL + RULE]
// Inspired by PhenoRice (doi:10.1016/j.rse.2017.03.029), Khamari-DAP (BARC/SRDI), and IRRI Rice Crop Manager.
// Pure functions only — no React or network calls.
//
// Cardinal GDD cutoffs & thermal sums below are starting agronomic literature rules [RULE];
// exact dates depend on cultivar duration and transplanting age, so every figure is marked MODEL / RULE.
import { DAY, addDays, daysBetween, iso, parseISO, bnDigits } from './dates.js';
import { RABI_CROPS } from './crops.js';

// Base (°C, synced with crops.js), upper ceiling (°C), nominal thermal sum to maturity (GDD °C·d),
// and normalized cumulative stage fractions matching engine/water.js cropStage().
export const CROP_GDD = {
  boro:    { tBase: 10, tUpper: 34, gddTotal: 1550, stages: { establish: 0.16, veg: 0.48, flower: 0.80 } },
  tomato:  { tBase: 10, tUpper: 32, gddTotal: 1180, stages: { establish: 0.18, veg: 0.45, flower: 0.82 } },
  wheat:   { tBase: 0,  tUpper: 30, gddTotal: 1950, stages: { establish: 0.18, veg: 0.50, flower: 0.82 } },
  lentil:  { tBase: 0,  tUpper: 30, gddTotal: 1750, stages: { establish: 0.18, veg: 0.50, flower: 0.82 } },
  mustard: { tBase: 0,  tUpper: 29, gddTotal: 1450, stages: { establish: 0.20, veg: 0.46, flower: 0.80 } },
};

const STAGE_META = {
  before:    { id: 'before',    sens: 0,   bn: 'এখনো লাগানো হয়নি',          en: 'Not planted yet' },
  establish: { id: 'establish', sens: 1.5, bn: 'চারা ও শিকড় ধরার পর্যায়',  en: 'Establishment (thermal)' },
  veg:       { id: 'veg',       sens: 1,   bn: 'বাড়ন্ত ও কুশি পর্যায়',     en: 'Vegetative (thermal)' },
  flower:    { id: 'flower',    sens: 2,   bn: 'ফুল ও দানা বাঁধার পর্যায়',  en: 'Flowering / grain fill (thermal)' },
  mature:    { id: 'mature',    sens: 1,   bn: 'পাকার পর্যায়, তোলার সময়',  en: 'Maturity / harvest ready' },
};

// Daily Growing Degree Days with upper cutoff capping high-temperature enzyme plateau.
export function dailyGdd(tmax, tmin, { tBase = 10, tUpper = 34 } = {}) {
  if (!Number.isFinite(tmax) || !Number.isFinite(tmin)) return null;
  const hi = Math.min(tmax, tUpper);
  const lo = Math.max(tmin, tBase);
  const mean = (hi + lo) / 2;
  return Math.max(0, mean - tBase);
}

// Compute 25-year climatological mean temperature pair (tmax, tmin) for a calendar month/day from NASA POWER `clim`.
function climMeanOn(clim, t, lookbackYears = 15) {
  if (!clim?.val) return null;
  const d = new Date(t);
  const m = d.getUTCMonth();
  const dom = d.getUTCDate();
  const baseYear = d.getUTCFullYear();
  let sMax = 0, sMin = 0, n = 0;
  for (let y = 2010; y <= 2025; y++) {
    if (Math.abs(y - baseYear) > lookbackYears && y > 2025) continue;
    const sample = Date.UTC(y, m, Math.min(dom, m === 1 ? 28 : 30));
    const tx = clim.val('tmax', sample);
    const tn = clim.val('tmin', sample);
    if (Number.isFinite(tx) && Number.isFinite(tn)) {
      sMax += tx;
      sMin += tn;
      n++;
    }
  }
  return n ? { tmax: sMax / n, tmin: sMin / n } : null;
}

export function thermalStageFor(pct) {
  if (pct == null || pct < 0) return STAGE_META.before;
  if (pct < 0.18) return STAGE_META.establish;
  if (pct < 0.48) return STAGE_META.veg;
  if (pct < 0.82) return STAGE_META.flower;
  return STAGE_META.mature;
}

// Track thermal progress from `plantT` to `today` (plus optional 14-day forecast outlook) against climatology.
export function thermalProgress({ crop, plantT, today, wx = null, clim = null } = {}) {
  if (!crop || plantT == null || today == null) return null;
  const spec = CROP_GDD[crop.id] ?? { tBase: crop.gddBase ?? 10, tUpper: 34, gddTotal: (crop.days ?? 100) * 14 };
  const daysAfter = daysBetween(plantT, today);
  if (daysAfter < 0) {
    return {
      cropId: crop.id, spec, daysAfter, status: 'before',
      stage: STAGE_META.before, pct: 0, gddActual: 0, gddNormal: 0,
      shiftDays: 0, source: 'rule', forecastGain: 0,
    };
  }

  const wxByDate = new Map();
  for (const d of wx?.days ?? []) {
    if (d?.d && Number.isFinite(d.tmax) && Number.isFinite(d.tmin)) wxByDate.set(d.d, d);
  }

  let gddActual = 0;
  let gddNormal = 0;
  let liveDays = 0;
  let climDays = 0;
  const capDays = Math.min(daysAfter, crop.days + 40);

  for (let k = 0; k <= capDays; k++) {
    const t = addDays(plantT, k);
    const key = iso(t);
    const obs = wxByDate.get(key);
    const norm = climMeanOn(clim, t);

    let g = null;
    if (obs) {
      g = dailyGdd(obs.tmax, obs.tmin, spec);
      if (g != null) liveDays++;
    } else if (norm) {
      g = dailyGdd(norm.tmax, norm.tmin, spec);
      if (g != null) climDays++;
    } else if (clim?.val) {
      const tx = clim.val('tmax', t);
      const tn = clim.val('tmin', t);
      g = dailyGdd(tx, tn, spec);
      if (g != null) climDays++;
    }

    if (g != null) gddActual += g;
    if (norm) {
      const gn = dailyGdd(norm.tmax, norm.tmin, spec);
      if (gn != null) gddNormal += gn;
    } else {
      gddNormal += spec.gddTotal / Math.max(1, crop.days ?? 100);
    }
  }

  // Upcoming 7-day thermal accumulation from Open-Meteo forecast if available.
  let forecastGain = 0;
  if (wx?.days?.length && wx.today != null) {
    for (const d of wx.days.slice(wx.today + 1, wx.today + 8)) {
      const g = dailyGdd(d.tmax, d.tmin, spec);
      if (g != null) forecastGain += g;
    }
  }

  const avgDailyGdd = (capDays + 1 > 0 && gddNormal > 0)
    ? gddNormal / (capDays + 1)
    : spec.gddTotal / Math.max(1, crop.days ?? 100);
  const diffGdd = gddActual - gddNormal;
  const shiftDays = avgDailyGdd > 0 ? Math.round(diffGdd / avgDailyGdd) : 0;
  const pct = Math.max(0, Math.min(1, gddActual / spec.gddTotal));
  const stage = thermalStageFor(pct);
  const calPct = Math.max(0, Math.min(1, daysAfter / Math.max(1, crop.days ?? 100)));
  const source = liveDays > 0 && climDays > 0 ? 'live+clim' : liveDays > 0 ? 'live' : 'clim-baseline';

  return {
    cropId: crop.id,
    spec,
    daysAfter,
    status: pct >= 1 ? 'complete' : 'growing',
    stage,
    pct,
    calPct,
    gddActual: Math.round(gddActual),
    gddNormal: Math.round(gddNormal),
    gddTotal: spec.gddTotal,
    shiftDays: Math.max(-21, Math.min(21, shiftDays)),
    forecastGain: Math.round(forecastGain),
    liveDays,
    climDays,
    source,
    summary: shiftDays >= 3
      ? {
          bn: `গরমে ফসল সাধারণ সময়ের চেয়ে প্রায় ${bnDigits(shiftDays)} দিন এগিয়ে আছে (GDD ${bnDigits(Math.round(pct * 100))}%)। ফুল ও সার দেওয়ার সময় এগিয়ে নিন।`,
          en: `Warmer weather has put thermal progress about ${shiftDays} days ahead of calendar (${Math.round(pct * 100)}% GDD). Watch flowering & split doses earlier.`,
        }
      : shiftDays <= -3
        ? {
            bn: `ঠান্ডায় ফসল সাধারণ সময়ের চেয়ে প্রায় ${bnDigits(Math.abs(shiftDays))} দিন পিছিয়ে আছে (GDD ${bnDigits(Math.round(pct * 100))}%)। সার প্রয়োগ সামান্য পিছিয়ে দিন।`,
            en: `Cooler weather has slowed thermal growth by ~${Math.abs(shiftDays)} days (${Math.round(pct * 100)}% GDD). Hold top-dressing until active growth.`,
          }
        : {
            bn: `তাপমাত্রা অনুযায়ী ফসল স্বাভাবিক গতিতে এগোচ্ছে (GDD ${bnDigits(Math.round(pct * 100))}%)।`,
            en: `Crop growth is tracking near the thermal normal (${Math.round(pct * 100)}% GDD).`,
          },
  };
}

// Break SRDI urea total into stage-timed basal & top-dress splits, checking live 3-day rain forecast for leaching risk.
export function splitFertilizerSchedule({ fertPlan, cropId = 'boro', thermal = null, wx = null } = {}) {
  if (!fertPlan || fertPlan.none || !Array.isArray(fertPlan.items)) return null;
  const hasWord = (raw, word) => String(raw || '').normalize('NFD').includes(word.normalize('NFD'));
  const ureaItem = fertPlan.items.find((it) => hasWord(it.fertilizer, 'ইউরিয়া') && it.kg > 0);
  const basalOthers = fertPlan.items.filter((it) => !hasWord(it.fertilizer, 'ইউরিয়া') && it.kg > 0);

  const rainNext3 = wx?.rainNext3 ?? null;
  const maxNext3Day = wx?.days && wx.today != null
    ? Math.max(0, ...wx.days.slice(wx.today, wx.today + 4).map((d) => d.rain ?? 0))
    : 0;
  const runoffRisk = (rainNext3 != null && rainNext3 >= 20) || maxNext3Day >= 15;
  const pct = thermal?.pct ?? 0;
  const daysAfter = thermal?.daysAfter ?? -1;

  let splits = [];
  const totalUrea = ureaItem ? ureaItem.kg : 0;

  if (cropId === 'boro') {
    const s1 = +(totalUrea * 0.34).toFixed(1);
    const s2 = +(totalUrea * 0.33).toFixed(1);
    const s3 = +(totalUrea - s1 - s2).toFixed(1);
    splits = [
      {
        id: 'basal',
        bn: 'ধাপ ১ · শেষ চাষে (রোপণের সময়)',
        en: 'Split 1 · Basal (at last ploughing)',
        window: { bn: 'রোপণের ০–৭ দিন', en: 'Days 0–7' },
        ureaKg: 0,
        otherItems: basalOthers.map((i) => ({ name: i.fertilizer, kg: +i.kg.toFixed(1) })),
        status: daysAfter < 0 ? 'upcoming' : pct < 0.14 ? 'now' : 'done',
      },
      {
        id: 'tillering',
        bn: 'ধাপ ২ · প্রথম উপরি (কুশি ছাড়ার সময়)',
        en: 'Split 2 · 1st top-dress (early tillering)',
        window: { bn: 'GDD ১২–২৫% (প্রায় ১৫–২০ দিন)', en: '12–25% GDD (~15–20 d)' },
        ureaKg: s1,
        otherItems: [],
        status: pct >= 0.10 && pct < 0.28 ? 'now' : pct >= 0.28 ? 'done' : 'upcoming',
      },
      {
        id: 'active_tillering',
        bn: 'ধাপ ৩ · দ্বিতীয় উপরি (সর্বোচ্চ কুশি)',
        en: 'Split 3 · 2nd top-dress (max tillering)',
        window: { bn: 'GDD ২৮–৪২% (প্রায় ৩০–৩৫ দিন)', en: '28–42% GDD (~30–35 d)' },
        ureaKg: s2,
        otherItems: [],
        status: pct >= 0.28 && pct < 0.45 ? 'now' : pct >= 0.45 ? 'done' : 'upcoming',
      },
      {
        id: 'panicle',
        bn: 'ধাপ ৪ · শেষ উপরি (থোড় আসার আগে)',
        en: 'Split 4 · Final top-dress (panicle initiation)',
        window: { bn: 'GDD ৪৫–৫৮% (প্রায় ৫০–৫৫ দিন)', en: '45–58% GDD (~50–55 d)' },
        ureaKg: s3,
        otherItems: [],
        status: pct >= 0.45 && pct < 0.62 ? 'now' : pct >= 0.62 ? 'done' : 'upcoming',
      },
    ];
  } else if (cropId === 'lentil') {
    splits = [
      {
        id: 'basal',
        bn: 'শেষ চাষে সম্পূর্ণ সার',
        en: 'Basal application (all at final ploughing)',
        window: { bn: 'বোনার সময়', en: 'At sowing' },
        ureaKg: +(totalUrea).toFixed(1),
        otherItems: basalOthers.map((i) => ({ name: i.fertilizer, kg: +i.kg.toFixed(1) })),
        status: daysAfter < 0 ? 'upcoming' : daysAfter <= 12 ? 'now' : 'done',
      },
    ];
  } else {
    const s1 = +(totalUrea * 0.5).toFixed(1);
    const s2 = +(totalUrea - s1).toFixed(1);
    splits = [
      {
        id: 'basal',
        bn: 'ধাপ ১ · শেষ চাষে (অর্ধেক ইউরিয়া + অন্যান্য)',
        en: 'Split 1 · Basal (50% urea + P/K/S)',
        window: { bn: 'লাগানোর সময়', en: 'At planting' },
        ureaKg: s1,
        otherItems: basalOthers.map((i) => ({ name: i.fertilizer, kg: +i.kg.toFixed(1) })),
        status: daysAfter < 0 ? 'upcoming' : pct < 0.22 ? 'now' : 'done',
      },
      {
        id: 'topdress',
        bn: 'ধাপ ২ · বাকি অর্ধেক ইউরিয়া উপরি প্রয়োগ',
        en: 'Split 2 · Remaining 50% urea top-dress',
        window: { bn: 'GDD ২৫–৪৫% (ফুল/গাছ বাড়ার আগে)', en: '25–45% GDD (pre-flowering)' },
        ureaKg: s2,
        otherItems: [],
        status: pct >= 0.22 && pct < 0.50 ? 'now' : pct >= 0.50 ? 'done' : 'upcoming',
      },
    ];
  }

  return {
    cropId,
    areaDec: fertPlan.areaDec,
    physiography: fertPlan.physiography,
    totalCost: fertPlan.cost,
    totalUreaKg: +totalUrea.toFixed(1),
    runoffRisk,
    rainNext3,
    splits,
  };
}
