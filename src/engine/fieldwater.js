// Today's water for one field: the FAO-56 daily root-zone water balance (Allen et al. 1998, FAO Irrigation and
// Drainage Paper 56, ch. 8). [REAL in, RULE]
//   Weather: Open-Meteo daily rain and FAO-56 Penman–Monteith ET₀ at the field, the last 92 days and 7 ahead.
//   Soil: the field's own SoilGrids sand, clay and organic matter → field capacity and wilting point by the
//     Saxton & Rawls (2006) equations → total available water (TAW) in the root zone.
//   Crop: Kc by growth stage (FAO-56 Table 12, cropwater.js); rooting depth growing from 0.15 m to its full depth
//     by the end of the development stage, and the share of TAW the crop can use before it suffers, p (Table 22).
// Each day: depletion Dr = previous Dr − rain + Kc·ET₀ (held between 0 = field capacity and TAW). The balance starts at
// field capacity on the planting day (seed goes in on "জো" or after a pre-sowing irrigation), or on the day the
// farmer last irrigated or said the soil was wet. Boro is grown ponded, so it gets the BRRI alternate wetting and
// drying (AWD) rule instead of a soil-water balance.
import { FAO56, kcOn } from './cropwater.js';
import { DAY, parseISO, daysBetween, bnDigits, iso, addDays } from './dates.js';
import { bnIn } from './text.js';

export const AWD_PIPE_THRESHOLD_CM = 15; // BRRI safe AWD: irrigate when pipe water drops 15 cm below soil surface
export const AWD_REFILL_STANDING_CM = 5; // refill to 5 cm standing water above soil surface
export const PADDY_SEEPAGE_MM_DAY = 3; // ponded floodplain seepage + percolation (mm/day)
export const PADDY_DRAINABLE_POROSITY = 0.25; // drainable porosity of puddled rice topsoil (m³/m³)

// FAO-56 Table 22: maximum effective rooting depth (m) for smallholder fields, and p.
export const ROOTS = {
  tomato: { zr: 0.7, p: 0.4 }, wheat: { zr: 1.0, p: 0.55 }, lentil: { zr: 0.7, p: 0.5 }, mustard: { zr: 1.0, p: 0.6 },
  mungbean: { zr: 0.7, p: 0.45 }, sesame: { zr: 1.0, p: 0.6 },
};
const ZR0 = 0.15; // effective rooting depth at sowing (FAO-56: 0.15–0.20 m)
export const FIELD_EFF = 0.6; // share of the water pumped that reaches the roots in furrow / basin irrigation (FAO)
const DEC_M2 = 40.4686;

// Saxton & Rawls (2006), eqs. 1–2: soil water at −1500 kPa (wilting point) and −33 kPa (field capacity), m³/m³.
export function soilWaterLimits(soil) {
  if (soil?.sand == null || soil?.clay == null) return null;
  const S = soil.sand / 100, C = soil.clay / 100, OM = Math.min(8, soil.om_pct ?? 2); // the equations hold to 8% OM
  const w1500t = -0.024 * S + 0.487 * C + 0.006 * OM + 0.005 * S * OM - 0.013 * C * OM + 0.068 * S * C + 0.031;
  const w33t = -0.251 * S + 0.195 * C + 0.011 * OM + 0.006 * S * OM - 0.027 * C * OM + 0.452 * S * C + 0.299;
  const wp = w1500t + (0.14 * w1500t - 0.02);
  const fc = w33t + (1.283 * w33t * w33t - 0.374 * w33t - 0.015);
  return { fc, wp, awc: Math.max(0.05, fc - wp) }; // awc: m³ of usable water per m³ of soil
}

// How fast water soaks in: saturated hydraulic conductivity, Saxton & Rawls (2006) eqs. 3–5 and 16, in mm/h, from
// sand, clay and organic matter. More organic matter opens the soil (more pores at saturation), so a rotation that
// builds organic matter lets more of a heavy shower in instead of running off or standing. It does not see the
// plough pan that puddling for rice packs down, which slows water further below 15 cm.
export function ksatOf(soil, omPct = soil?.om_pct) {
  const lim = soilWaterLimits({ ...soil, om_pct: omPct });
  if (!lim) return null;
  const S = soil.sand / 100, C = soil.clay / 100, OM = Math.min(8, omPct ?? 2);
  const ws33t = 0.278 * S + 0.034 * C + 0.022 * OM - 0.018 * S * OM - 0.027 * C * OM - 0.584 * S * C + 0.078;
  const ws33 = ws33t + (0.636 * ws33t - 0.107);
  const sat = lim.fc + ws33 - 0.097 * S + 0.043; // water content at saturation, m³/m³
  const B = (Math.log(1500) - Math.log(33)) / (Math.log(lim.fc) - Math.log(lim.wp));
  return 1930 * Math.max(0, sat - lim.fc) ** (3 - 1 / B);
}
// The change in infiltration over a rotation's ten years, from its change in soil carbon (organic matter moves with
// carbon): { now, then, pct } in mm/h and percent.
export function infiltrationChange(soil, dSocPct) {
  const om0 = soil?.om_pct;
  if (om0 == null) return null;
  const now = ksatOf(soil, om0), then = ksatOf(soil, om0 * (1 + dSocPct / 100));
  if (now == null || then == null || now <= 0) return null;
  return { now, then, pct: ((then - now) / now) * 100 };
}

// Root depth on day d of a crop whose stage shares are in FAO56[cropId].stages.
function rootDepth(cropId, d, days) {
  const r = ROOTS[cropId], f = FAO56[cropId];
  if (!r || !f) return null;
  const grow = (f.stages[0] + f.stages[1]) * days;
  return ZR0 + (r.zr - ZR0) * Math.min(1, Math.max(0, d / grow));
}

// FAO-56 stage names for the screen.
export function faoStage(cropId, d, days) {
  const f = FAO56[cropId];
  if (!f || d < 0) return null;
  const [a, b, c] = f.stages.map((x) => x * days);
  if (d < a) return { id: 'ini', bn: 'শুরুর সময় (চারা ছোট)', en: 'Initial stage (small plants)' };
  if (d < a + b) return { id: 'dev', bn: 'গাছ দ্রুত বাড়ছে', en: 'Development stage (growing fast)' };
  if (d < a + b + c) return { id: 'mid', bn: 'ফুল-ফল ধরার মূল সময়', en: 'Mid-season (flowering and fruiting)' };
  if (d <= days) return { id: 'late', bn: 'পাকার সময়', en: 'Late season (ripening)' };
  return { id: 'done', bn: 'মৌসুম শেষ', en: 'Season over' };
}

// wx: { days: [{ d: 'YYYY-MM-DD', rain, et0, tmax, tmin }], today: index of today }
// reset: 'YYYY-MM-DD' of the last irrigation (or "soil is wet"), if any.
// keepFlooded ({ bn, en } reason, from engine/hazards.js awdAllowed): a saline or haor Boro field is never told to let
// the water drop; it keeps 2–5 cm standing all season, and the reason is shown first.
export function fieldWater({ crop, plantT, soil, area_dec, wx, today, reset = null, fieldCheck = null, keepFlooded = null }) {
  const days = crop.days;
  const dToday = daysBetween(plantT, today);
  if (!wx) return null;
  if (dToday < 0) return { mode: 'before', dToday, plantT };
  if (dToday > days + 7) return { mode: 'after', dToday };
  if (crop.id === 'boro') return awd({ crop, plantT, wx, today, dToday, reset, keepFlooded });
  const lim = soilWaterLimits(soil);
  if (!lim || !FAO56[crop.id] || !ROOTS[crop.id]) return null;
  const { p } = ROOTS[crop.id];
  const iso = wx.days.map((x) => x.d);
  const startT = Math.max(plantT, reset ? parseISO(reset) : -Infinity, parseISO(iso[0]));
  const assumed = startT === plantT ? 'planting' : reset && startT === parseISO(reset) ? 'reset' : 'window';
  let Dr = 0;
  const trace = [];
  const step = (x, t) => {
    const d = daysBetween(plantT, t);
    const zr = rootDepth(crop.id, d, days), TAW = 1000 * lim.awc * zr, RAW = p * TAW;
    const kc = kcOn(crop.id, Math.max(0, d), days), etc0 = kc * (x.et0 ?? 0);
    const ks = Dr > RAW ? Math.max(0, (TAW - Dr) / (TAW - RAW)) : 1; // FAO-56 eq. 84: less use once stressed
    Dr = Math.min(TAW, Math.max(0, Dr - (x.rain ?? 0) + ks * etc0));
    trace.push({ d: x.d, t, rain: x.rain ?? 0, et0: x.et0 ?? 0, kc, etc: ks * etc0, Dr, TAW, RAW, zr });
  };
  let iToday = -1;
  wx.days.forEach((x, i) => {
    const t = parseISO(x.d);
    if (t < startT) return;
    if (t === today) iToday = i;
    if (t > today) return;
    step(x, t);
  });
  if (iToday < 0 || !trace.length) return null;
  // Ground truth beats the model: wet soil means field capacity now; dry soil means at least the stress point.
  const now = trace[trace.length - 1];
  if (fieldCheck === 'wet') { Dr = 0; now.Dr = 0; }
  if (fieldCheck === 'dry' && Dr < now.RAW) { Dr = now.RAW; now.Dr = Dr; }
  // Project every forecast day (up to 16); the advice below reads the next 7, the irrigation planner all of them.
  const horizon = [];
  for (let i = iToday + 1; i < wx.days.length; i++) {
    const x = wx.days[i]; const before = trace.length;
    step(x, parseISO(x.d));
    horizon.push(trace[before]);
  }
  trace.length -= horizon.length;
  const ahead = horizon.slice(0, 7);
  const hitIn = ahead.findIndex((a) => a.Dr >= a.RAW); // days until the crop starts to suffer
  const rainNext3 = ahead.slice(0, 3).reduce((a, x) => a + x.rain, 0);
  const share = now.Dr / now.RAW; // 1 = the crop starts to suffer today
  let color;
  if (now.Dr >= now.RAW + 0.5 * (now.TAW - now.RAW)) color = 'RED';
  else if (now.Dr >= now.RAW) color = rainNext3 >= now.Dr ? 'YELLOW' : 'ORANGE';
  else if (hitIn >= 0 && hitIn <= 1 && rainNext3 < now.Dr) color = 'YELLOW';
  else color = 'GREEN';
  const net = now.Dr; // mm to bring the root zone back to field capacity
  const area = area_dec * DEC_M2;
  return {
    mode: 'balance', color, dToday, stage: faoStage(crop.id, dToday, days), now, ahead, horizon, hitIn, rainNext3, share, assumed, startT,
    lim, p, net, gross: net / FIELD_EFF, m3: (net / FIELD_EFF) * area / 1000, area_m2: area,
    rain7: trace.slice(-7).reduce((a, x) => a + x.rain, 0), et7: trace.slice(-7).reduce((a, x) => a + x.etc, 0),
    reasons: reasonsOf({ crop, color, now, hitIn, rainNext3, net, fieldCheck, trace }),
  };
}

function reasonsOf({ crop, color, now, hitIn, rainNext3, net, fieldCheck, trace }) {
  const r = [];
  const pct = Math.round((1 - now.Dr / now.TAW) * 100);
  const last7rain = trace.slice(-7).reduce((a, x) => a + x.rain, 0), last7et = trace.slice(-7).reduce((a, x) => a + x.etc, 0);
  r.push({ bn: bnDigits(`শিকড়ের নাগালে মাটির পানি এখন প্রায় ${pct}% (পুরো ভেজা = ১০০%)`), en: `Water within reach of the roots is about ${pct}% (fully wet = 100%)` });
  r.push({ bn: bnDigits(`গত ৭ দিনে বৃষ্টি ${Math.round(last7rain)} মিমি, ফসল আর মাটি থেকে উবে গেছে প্রায় ${Math.round(last7et)} মিমি`), en: `Last 7 days: ${Math.round(last7rain)} mm of rain, about ${Math.round(last7et)} mm used by the crop and soil` });
  if (fieldCheck === 'wet') r.push({ bn: 'আপনি বলেছেন মাটি ভেজা, তাই হিসাব আজ থেকে নতুন করে শুরু', en: 'You said the soil is wet, so the count restarts today' });
  if (fieldCheck === 'dry') r.push({ bn: 'আপনি বলেছেন মাটি শুকনো', en: 'You said the soil is dry' });
  if (color === 'GREEN' && hitIn < 0) r.push({ bn: 'পূর্বাভাস ধরে আগামী ৭ দিনেও পানির টান পড়বে না', en: 'On the forecast, no water stress in the next 7 days either' });
  else if (color === 'GREEN' || color === 'YELLOW') r.push({ bn: bnDigits(`পূর্বাভাস ধরে ${hitIn + 1} দিন পর ${bnIn(crop.name.bn)} পানির টান শুরু হবে`), en: `On the forecast, the ${crop.name.en.toLowerCase()} starts to run short in ${hitIn + 1} days` });
  if (color === 'ORANGE' || color === 'RED') r.push({ bn: bnDigits(`ফসল যতটা পানি সহজে নিতে পারে তা ফুরিয়েছে; মাটিকে পুরো ভেজাতে প্রায় ${Math.round(net)} মিমি পানি লাগবে`), en: `The easily usable water is gone; about ${Math.round(net)} mm brings the soil back to fully wet` });
  if (rainNext3 >= 5) r.push({ bn: bnDigits(`আগামী ৩ দিনে ${Math.round(rainNext3)} মিমি বৃষ্টির পূর্বাভাস${rainNext3 >= net && net > 0 ? ', যা ঘাটতি পূরণ করতে পারে' : ''}`), en: `${Math.round(rainNext3)} mm of rain forecast in the next 3 days${rainNext3 >= net && net > 0 ? ', enough to make up the shortfall' : ''}` });
  return r;
}

// Boro: BRRI alternate wetting and drying. Keep 2–5 cm of water for the first two weeks and around flowering; at
// other times let the water drop to 15 cm below the soil surface (seen in a perforated field pipe), then flood again.
function awd({ crop, plantT, wx, today, dToday, reset, keepFlooded = null }) {
  const f = FAO56.boro, days = crop.days;
  const [a, b] = f.stages.map((x) => x * days);
  const keepWet = !!keepFlooded || dToday <= 15 || (dToday >= a + b && dToday <= a + b + 25);
  const iT = wx.days.findIndex((x) => parseISO(x.d) === today);
  const past = wx.days.slice(Math.max(0, iT - 6), iT + 1), next = wx.days.slice(iT + 1, iT + 4);
  const etc = past.reduce((s, x) => s + kcOn('boro', Math.max(0, dToday), days) * (x.et0 ?? 0), 0);
  const rain7 = past.reduce((s, x) => s + (x.rain ?? 0), 0), rainNext3 = next.reduce((s, x) => s + (x.rain ?? 0), 0);
  // Water a 5 cm flood loses each day: crop use plus 3 mm/day seepage and percolation for heavy floodplain soils.
  const loss = etc / Math.max(1, past.length) + 3;
  const sinceReset = reset ? daysBetween(parseISO(reset), today) : null;
  const daysPerFlood = Math.max(3, Math.round(50 / loss));
  // The model cannot see the water in the field pipe, so without a logged irrigation the answer is "go and look".
  const color = keepWet ? (sinceReset != null && sinceReset < 2 ? 'GREEN' : 'YELLOW') : sinceReset == null ? 'YELLOW' : sinceReset >= daysPerFlood + 3 ? 'ORANGE' : 'GREEN';
  const reasons = [
    keepFlooded
      ? keepFlooded
      : keepWet
      ? { bn: 'এখন জমিতে ২–৫ সেমি পানি ধরে রাখার সময় (রোপণের পর প্রথম দুই সপ্তাহ বা ফুল আসার সময়)', en: 'Now is the time to keep 2–5 cm of water standing (first two weeks after transplanting, or flowering)' }
      : { bn: 'এখন পর্যায়ক্রমে ভেজানো ও শুকানো (AWD): পাইপে পানি মাটির ১৫ সেমি নিচে নামলে তবেই আবার সেচ দিন', en: 'Now alternate wetting and drying (AWD): irrigate again only when the water in the pipe is 15 cm below the soil surface' },
    { bn: bnDigits(`৫ সেমি পানি এই আবহাওয়ায় প্রায় ${daysPerFlood} দিন টেকে (দিনে প্রায় ${Math.round(loss)} মিমি কমে)`), en: `A 5 cm flood lasts about ${daysPerFlood} days in this weather (about ${Math.round(loss)} mm a day)` },
    { bn: bnDigits(`গত ৭ দিনে বৃষ্টি ${Math.round(rain7)} মিমি; আগামী ৩ দিনে ${Math.round(rainNext3)} মিমি পূর্বাভাস`), en: `Rain: ${Math.round(rain7)} mm in the last 7 days, ${Math.round(rainNext3)} mm forecast for the next 3` },
  ];
  return { mode: 'awd', color, dToday, stage: faoStage('boro', dToday, days), keepWet, awdOff: !!keepFlooded, daysPerFlood, loss, rain7, rainNext3, reasons };
}

/**
 * Parse a numeric pani-pipe reading or log entry into consistent depth-below-surface (cm) and standing-water (cm).
 * Positive `depthCm` / `depthBelowCm` / `paniPipeCm` means cm below the soil surface (e.g. 15 = 15 cm down);
 * `levelCm` follows elevation convention (+5 = 5 cm standing above surface, -15 = 15 cm below surface).
 */
export function parsePaniPipeCm(input) {
  if (input == null) return null;
  if (typeof input === 'number' && Number.isFinite(input)) {
    return { d: null, depthBelowCm: input, standingCm: -input };
  }
  if (typeof input === 'object') {
    const d = input.d ?? input.date ?? null;
    if (Number.isFinite(input.depthBelowCm)) {
      return { d, depthBelowCm: input.depthBelowCm, standingCm: -input.depthBelowCm };
    }
    if (Number.isFinite(input.depthCm)) {
      return { d, depthBelowCm: input.depthCm, standingCm: -input.depthCm };
    }
    if (Number.isFinite(input.cm)) {
      return { d, depthBelowCm: input.cm, standingCm: -input.cm };
    }
    if (Number.isFinite(input.standingCm)) {
      return { d, depthBelowCm: -input.standingCm, standingCm: input.standingCm };
    }
    if (Number.isFinite(input.levelCm)) {
      return { d, depthBelowCm: -input.levelCm, standingCm: input.levelCm };
    }
  }
  return null;
}

function latestPipeLog(paniPipeLogs, paniPipeCm, today) {
  const entries = (Array.isArray(paniPipeLogs) ? paniPipeLogs : [])
    .map(parsePaniPipeCm)
    .filter((e) => e != null && (e.d == null || today == null || parseISO(e.d) <= today))
    .sort((a, b) => (a.d && b.d ? parseISO(a.d) - parseISO(b.d) : 0));
  if (entries.length) return entries[entries.length - 1];
  return parsePaniPipeCm(paniPipeCm);
}

/**
 * Virtual Soil-Water State Estimator: fuses FAO-56 ET, SWI / soil moisture, Sentinel water signals,
 * 16-day Open-Meteo forecast, and numeric pani-pipe cm logs into a unified current state and 16-day trajectory.
 * [MODEL + SAT + RECORD + RULE]
 */
export function estimateVirtualSoilWaterState({
  crop,
  plantT,
  soil = null,
  wx = null,
  today,
  reset = null,
  fieldCheck = null,
  keepFlooded = null,
  swi = null,
  soilMoisture = null,
  sentinel = null,
  paniPipeCm = null,
  paniPipeLogs = null,
  area_dec = 33,
} = {}) {
  if (!crop || today == null) return null;
  const days = crop.days ?? 115;
  const dToday = plantT != null ? daysBetween(plantT, today) : 30;
  const isBoro = crop.id === 'boro';
  const salineBlocked = soil?.ec_dsm != null && soil.ec_dsm >= 4;
  const inEstablishment = dToday >= 0 && dToday <= 15;
  const f = FAO56.boro;
  const flowStart = Math.round((f.stages[0] + f.stages[1]) * days);
  const inFlowering = isBoro && dToday >= Math.max(65, flowStart) && dToday <= Math.min(days, 98);
  const awdDisabled = !!keepFlooded || salineBlocked || inEstablishment || inFlowering;

  const sourcesFused = [];
  const tags = new Set(['RULE']);

  const wxDays = wx?.days ?? [];
  if (wxDays.length) {
    sourcesFused.push('et_forecast');
    tags.add('MODEL');
  }

  const iToday = wx?.today != null
    ? wx.today
    : wxDays.findIndex((x) => parseISO(x.d) === today);
  const pastWx = iToday >= 0 ? wxDays.slice(Math.max(0, iToday - 6), iToday + 1) : wxDays.slice(0, 7);
  const futureWx = iToday >= 0 ? wxDays.slice(iToday + 1, iToday + 17) : wxDays.slice(0, 16);

  // Normalize SWI (0..1) from either swi (0..1 or 0..100) or volumetric soilMoisture (m³/m³)
  const lim = soilWaterLimits(soil);
  let swiNorm = null;
  if (Number.isFinite(swi)) {
    swiNorm = swi > 1 ? Math.max(0, Math.min(1, swi / 100)) : Math.max(0, Math.min(1, swi));
  } else if (Number.isFinite(soilMoisture) && lim) {
    swiNorm = Math.max(0, Math.min(1, (soilMoisture - lim.wp) / lim.awc));
  }
  if (swiNorm != null) {
    sourcesFused.push('swi_moisture');
    tags.add('MODEL');
  }

  // Sentinel-1/2 water signal (supports optical NDWI/NDMI/water and sentinel.js S1 SAR fallback fields)
  let satWetScore = null; // -1 (dry) .. +1 (ponded water)
  if (sentinel && typeof sentinel === 'object') {
    const sarFlooded = sentinel.sarWater === true
      || sentinel.flooded === true
      || (Number.isFinite(sentinel.sarDb) && sentinel.sarDb <= -16)
      || (Number.isFinite(sentinel.vhDb) && sentinel.vhDb <= -18)
      || (Number.isFinite(sentinel.vvDb) && sentinel.vvDb <= -14.5)
      || (Number.isFinite(sentinel.latest?.vhDb) && sentinel.latest.vhDb <= -18)
      || (Number.isFinite(sentinel.latest?.vvDb) && sentinel.latest.vvDb <= -14.5);
    if (sarFlooded || (Number.isFinite(sentinel.water) && sentinel.water >= 0.4) || (Number.isFinite(sentinel.ndwi) && sentinel.ndwi >= 0.1)) {
      satWetScore = 1;
    } else if (sentinel.regime === 'CF' && Number.isFinite(sentinel.floodedShare)) {
      satWetScore = Math.max(-1, Math.min(1, sentinel.floodedShare * 2 - 1));
    } else if (Number.isFinite(sentinel.ndmi)) {
      satWetScore = Math.max(-1, Math.min(1, sentinel.ndmi * 2));
    }
    if (satWetScore != null) {
      sourcesFused.push('sentinel_water');
      tags.add('SAT');
    }
  }

  const pipeLog = latestPipeLog(paniPipeLogs, paniPipeCm, today);
  if (pipeLog != null) {
    sourcesFused.push('pani_pipe_log');
    tags.add('RECORD');
  }

  const rainNext3 = futureWx.slice(0, 3).reduce((s, x) => s + (x.rain ?? 0), 0);
  const rainNext16 = futureWx.reduce((s, x) => s + (x.rain ?? 0), 0);
  const etNext16 = futureWx.reduce((s, x) => s + kcOn(crop.id, Math.max(0, dToday), days) * (x.et0 ?? 3.5), 0);

  if (isBoro) {
    // Estimate current pani-pipe water depth below soil surface (cm; negative = standing water cm)
    let depthCm = -3; // default 3 cm standing when freshly wet
    if (reset) {
      const sinceReset = Math.max(0, daysBetween(parseISO(reset), today));
      const meanEtc = pastWx.length
        ? pastWx.reduce((s, x) => s + kcOn('boro', Math.max(0, dToday), days) * (x.et0 ?? 3.5), 0) / pastWx.length
        : 4.2;
      const rainSince = pastWx.slice(-Math.min(7, sinceReset)).reduce((s, x) => s + (x.rain ?? 0), 0);
      const netLossMm = Math.max(0, sinceReset * (meanEtc + PADDY_SEEPAGE_MM_DAY) - rainSince);
      // First 50 mm is 5 cm ponded water (10 mm = 1 cm); below soil surface 1 mm drops pipe by 1 / (10 * porosity) cm
      if (netLossMm <= 50) {
        depthCm = -5 + netLossMm / 10;
      } else {
        depthCm = (netLossMm - 50) / (10 * PADDY_DRAINABLE_POROSITY);
      }
    } else if (swiNorm != null) {
      depthCm = (1 - swiNorm) * 18 - 3;
    }

    if (satWetScore != null && pipeLog == null) {
      const satDepth = satWetScore > 0.5 ? -3 : satWetScore < -0.2 ? 10 : 2;
      depthCm = 0.65 * depthCm + 0.35 * satDepth;
    }
    if (swiNorm != null && pipeLog == null) {
      const swiDepth = (1 - swiNorm) * 18 - 3;
      depthCm = 0.7 * depthCm + 0.3 * swiDepth;
    }

    // Ground-truth pani-pipe cm log propagates forward to `today`
    if (pipeLog != null) {
      depthCm = pipeLog.depthBelowCm;
      if (pipeLog.d && parseISO(pipeLog.d) < today && wxDays.length) {
        const logT = parseISO(pipeLog.d);
        for (const x of wxDays) {
          const t = parseISO(x.d);
          if (t <= logT || t > today) continue;
          const dAt = plantT != null ? Math.max(0, daysBetween(plantT, t)) : dToday;
          const etc = kcOn('boro', dAt, days) * (x.et0 ?? 3.5);
          const seep = depthCm < 0 ? PADDY_SEEPAGE_MM_DAY : 1.0;
          const netMm = etc + seep - (x.rain ?? 0);
          if (depthCm < 0 && netMm > 0) {
            const standingMm = -depthCm * 10;
            if (netMm <= standingMm) depthCm += netMm / 10;
            else depthCm = (netMm - standingMm) / (10 * PADDY_DRAINABLE_POROSITY);
          } else if (depthCm >= 0 && netMm > 0) {
            depthCm += netMm / (10 * PADDY_DRAINABLE_POROSITY);
          } else {
            // Net rainfall gain refills pipe / standing water
            const gainMm = -netMm;
            if (depthCm > 0) {
              const poreMm = depthCm * 10 * PADDY_DRAINABLE_POROSITY;
              if (gainMm <= poreMm) depthCm -= gainMm / (10 * PADDY_DRAINABLE_POROSITY);
              else depthCm = -(gainMm - poreMm) / 10;
            } else {
              depthCm = Math.max(-10, depthCm - gainMm / 10);
            }
          }
        }
      }
    }

    depthCm = Math.max(-12, Math.min(25, Math.round(depthCm * 10) / 10));
    const standingWaterCm = Math.max(0, Math.round(-depthCm * 10) / 10);

    // Project 16-day trajectory without additional irrigation
    let projDepth = depthCm;
    const horizon16 = futureWx.map((x, idx) => {
      const dAt = dToday + idx + 1;
      const etc = kcOn('boro', Math.max(0, dAt), days) * (x.et0 ?? 3.5);
      const seep = projDepth < 0 ? PADDY_SEEPAGE_MM_DAY : 1.0;
      const netMm = etc + seep - (x.rain ?? 0);
      if (projDepth < 0 && netMm > 0) {
        const stMm = -projDepth * 10;
        projDepth = netMm <= stMm ? projDepth + netMm / 10 : (netMm - stMm) / (10 * PADDY_DRAINABLE_POROSITY);
      } else if (projDepth >= 0 && netMm > 0) {
        projDepth += netMm / (10 * PADDY_DRAINABLE_POROSITY);
      } else {
        const gainMm = -netMm;
        const poreMm = Math.max(0, projDepth) * 10 * PADDY_DRAINABLE_POROSITY;
        projDepth = gainMm <= poreMm
          ? projDepth - gainMm / (10 * PADDY_DRAINABLE_POROSITY)
          : Math.max(-10, -(gainMm - poreMm) / 10);
      }
      projDepth = Math.max(-12, Math.min(25, Math.round(projDepth * 10) / 10));
      return {
        d: x.d,
        rain: x.rain ?? 0,
        et0: x.et0 ?? 3.5,
        pipeDepthCm: projDepth,
        triggerAwd: !awdDisabled && projDepth >= AWD_PIPE_THRESHOLD_CM,
      };
    });

    const triggerIrrigate = awdDisabled
      ? depthCm > -2 // CF keeps >= 2 cm standing water
      : depthCm >= AWD_PIPE_THRESHOLD_CM;

    const state = triggerIrrigate
      ? 'irrigate_now'
      : depthCm <= 0
        ? 'ponded'
        : depthCm < AWD_PIPE_THRESHOLD_CM
          ? 'awd_dry_safe'
          : 'irrigate_now';

    const confidence = Math.min(0.95, 0.55 + (pipeLog ? 0.25 : 0) + (wxDays.length ? 0.1 : 0) + (satWetScore != null ? 0.05 : 0) + (swiNorm != null ? 0.05 : 0));

    return {
      mode: 'boro_awd',
      state,
      virtualPipeDepthCm: depthCm,
      standingWaterCm,
      depletionMm: Math.max(0, Math.round(depthCm * 10 * PADDY_DRAINABLE_POROSITY)),
      TAW: null,
      RAW: null,
      moisturePct: Math.max(0, Math.min(100, Math.round((1 - Math.max(0, depthCm) / 25) * 100))),
      inFlowering,
      inEstablishment,
      salineBlocked,
      haorBlocked: Boolean(keepFlooded && !salineBlocked),
      awdActive: !awdDisabled,
      triggerIrrigate,
      rainNext3: Math.round(rainNext3 * 10) / 10,
      rainNext16: Math.round(rainNext16 * 10) / 10,
      etNext16: Math.round(etNext16 * 10) / 10,
      horizon16,
      sourcesFused,
      confidence: Math.round(confidence * 100) / 100,
      tags: [...tags],
    };
  }

  // Upland crops: fuse FAO-56 fieldWater with SWI & Sentinel moisture signals
  const baseFw = wx ? fieldWater({ crop, plantT, soil, area_dec, wx, today, reset, fieldCheck, keepFlooded }) : null;
  let TAW = baseFw?.now?.TAW ?? (lim ? 1000 * lim.awc * (ROOTS[crop.id]?.zr ?? 0.7) : 90);
  let RAW = baseFw?.now?.RAW ?? TAW * (ROOTS[crop.id]?.p ?? 0.5);
  let Dr = baseFw?.now?.Dr ?? (swiNorm != null ? (1 - swiNorm) * TAW : TAW * 0.35);

  if (fieldCheck == null) {
    if (swiNorm != null && baseFw?.now) {
      const swiDr = (1 - swiNorm) * TAW;
      Dr = 0.65 * Dr + 0.35 * swiDr;
    }
    if (satWetScore != null) {
      Dr = Math.max(0, Math.min(TAW, Dr - satWetScore * 0.15 * TAW));
    }
  }
  Dr = Math.max(0, Math.min(TAW, Math.round(Dr * 10) / 10));

  const horizon16 = (baseFw?.horizon ?? futureWx).map((x, idx) => ({
    d: x.d ?? iso(addDays(today, idx + 1)),
    rain: x.rain ?? 0,
    et0: x.et0 ?? 3.5,
    depletionMm: x.Dr ?? Dr,
    RAW: x.RAW ?? RAW,
    TAW: x.TAW ?? TAW,
  }));

  const state = Dr >= RAW ? 'stress' : Dr >= RAW * 0.75 ? 'moist' : 'ponded';
  const confidence = Math.min(0.95, 0.55 + (baseFw?.now ? 0.2 : 0) + (swiNorm != null ? 0.1 : 0) + (satWetScore != null ? 0.1 : 0));

  return {
    mode: 'balance',
    state: Dr >= RAW ? 'irrigate_now' : state,
    virtualPipeDepthCm: null,
    standingWaterCm: 0,
    depletionMm: Dr,
    TAW: Math.round(TAW * 10) / 10,
    RAW: Math.round(RAW * 10) / 10,
    moisturePct: Math.max(0, Math.min(100, Math.round((1 - Dr / TAW) * 100))),
    inFlowering: false,
    inEstablishment: false,
    salineBlocked,
    haorBlocked: false,
    awdActive: false,
    triggerIrrigate: Dr >= RAW,
    rainNext3: Math.round(rainNext3 * 10) / 10,
    rainNext16: Math.round(rainNext16 * 10) / 10,
    etNext16: Math.round(etNext16 * 10) / 10,
    horizon16,
    sourcesFused,
    confidence: Math.round(confidence * 100) / 100,
    tags: [...tags],
  };
}

