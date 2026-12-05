// The farmer home, worked out in one place (redesign step 4): risk lights from the field's hazard list, the two most
// urgent actions as three-part cards, the next 16 days as a calendar, and the logs behind the impact page. Pure.
//
//   riskLights(hz)                 → one light per hazard the app knows: high | medium | clear | unchecked
//   topActions({ hz, plan, crop, stage, today }) → at most `n` (2) action cards, most urgent first. Each card keeps its
//                                    three parts apart: `calc` (numbers the engine worked out), `cites` (ids of
//                                    published passages in data/knowledge/passages.js) and `ai` (null: no AI wrote it)
//   forecastCalendar({ wx, today, crop, plantT, hz, plan }) → the forecast days ahead: stage, rain, heat, watering
//   noteHazards(log, hz, { farmerId, todayISO })  → the app's own warning log, one entry per hazard and date, first
//                                    seen when; unchanged log (same array) when nothing is new
//   warnedAhead(log, { farmerId, todayISO })     → warnings given at least a day before the hazard's date
//   logAction(log, entry) / undoAction(log, key) → "I did this", as the farmer reported it, once per action and day
//   impactSummary({ plan, areaDec, crop, awd, actions, warned }) → the impact page, each number with its kind:
//                                    model estimate, projection, measured (from the app's own log) or farmer-reported
//
// Numbers that are not the engine's own (the pump cost, the methane factors, the AWD and N2O shares) name their
// source next to them. Nothing here sets a dose or diagnoses a disease.
import { parseISO, daysBetween, bnDigits, iso, addDays } from './dates.js';
import { cropStage } from './water.js';
import { BMD, COLD_CROPS } from './weatherRisk.js';
import { CH4 } from './soilfuture.js';

export const LIGHT_IDS = ['heat', 'cold', 'rain', 'flood', 'water', 'salinity', 'late'];
export const HAZARD_NAMES = {
  heat: { bn: 'গরম', en: 'Heat' }, cold: { bn: 'শৈত্য', en: 'Cold' }, rain: { bn: 'ভারী বৃষ্টি', en: 'Heavy rain' },
  flood: { bn: 'নদীর বন্যা', en: 'River flood' }, haor_flash_flood: { bn: 'হাওর আগাম বন্যা', en: 'Haor flash flood' },
  water: { bn: 'পানির টান', en: 'Water shortage' },
  salinity: { bn: 'লবণাক্ততা', en: 'Salinity' }, late: { bn: 'দেরিতে লাগানো', en: 'Late planting' },
};

// Published passages that speak to each hazard (ids in data/knowledge/passages.js). Heat, cold, rain and late planting
// have none in the library yet, so their cards say so instead of borrowing a passage that does not fit.
export function citesFor(id, crop) {
  if (id === 'water') return crop?.id === 'boro' ? ['fao56-raw', 'brri2022-t27-awd'] : ['fao56-raw', 'fao56-ks'];
  if (id === 'salinity') return ['brri2022-t19-saline-k'];
  if (id === 'flood') return crop?.id === 'aman' ? ['brri2022-t10-flashflood', 'brri2022-t7-submergence-k'] : [];
  return [];
}

export function riskLights(hz) {
  const found = new Map((hz?.hazards ?? []).map((h) => [h.id, h]));
  const clear = new Set(hz?.clear ?? []);
  return LIGHT_IDS.map((id) => {
    const h = found.get(id);
    return { id, name: HAZARD_NAMES[id], state: h ? h.severity : clear.has(id) ? 'clear' : 'unchecked', hazard: h ?? null };
  });
}

const n0 = (v) => Math.round(v);
const both = (en) => ({ bn: bnDigits(en), en });
// The numbers behind one hazard, as short label/value pairs in both languages (Bangla digits for Bangla).
function calcOf(h) {
  const t = h.trigger ?? {};
  switch (h.id) {
    case 'heat': return [
      { label: { bn: 'গরম দিন', en: 'Hot days' }, value: { bn: `${bnDigits(t.hotDays)}টি ≥ ${bnDigits(t.thr)}° (সীমা ${bnDigits(t.need)}টি)`, en: `${t.hotDays} at ≥ ${t.thr} °C (limit ${t.need})` } },
      ...(t.peak != null ? [{ label: { bn: 'সর্বোচ্চ', en: 'Peak' }, value: both(`${n0(t.peak)} °C`) }] : []),
    ];
    case 'cold': return [{ label: { bn: 'সবচেয়ে কম', en: 'Lowest' }, value: { bn: `${bnDigits(t.minTmin)}° (${bnDigits(t.days)} দিন ≤ ${bnDigits(t.thr)}°)`, en: `${t.minTmin} °C (${t.days} day${t.days === 1 ? '' : 's'} ≤ ${t.thr} °C)` } }];
    case 'rain': return [{ label: { bn: 'সবচেয়ে বেশি বৃষ্টি', en: 'Most rain' }, value: { bn: `${bnDigits(n0(t.maxRain))} মিমি (${bnDigits(t.days)} দিন ≥ ${bnDigits(t.thr)} মিমি)`, en: `${n0(t.maxRain)} mm (${t.days} day${t.days === 1 ? '' : 's'} ≥ ${t.thr} mm)` } }];
    case 'flood': return [{ label: { bn: 'নদীর প্রবাহ', en: 'River flow' }, value: { bn: `${bnDigits(n0(t.peakQ))} ঘমি/সে (১০ দিনে ১ দিনের মাত্রা ${bnDigits(n0(t.p90))})`, en: `${n0(t.peakQ)} m³/s (1-in-10-days level ${n0(t.p90)})` } }];
    case 'haor_flash_flood': return [
      ...(t.barakRainMm36h != null ? [{ label: { bn: 'বরাক ৩৬ঘণ্টা বৃষ্টি', en: 'Barak 36h rain' }, value: { bn: `${bnDigits(n0(t.barakRainMm36h))} মিমি`, en: `${n0(t.barakRainMm36h)} mm` } }] : []),
      ...(t.sarSaturation != null ? [{ label: { bn: 'রাডার আর্দ্রতা', en: 'SAR saturation' }, value: both(`${n0(t.sarSaturation * 100)}%`) }] : []),
    ];
    case 'water': return [{ label: { bn: 'মাটির পানির ঘাটতি', en: 'Soil water used' }, value: { bn: `${bnDigits(t.deficitMm)} মিমি (সহজলভ্য ${bnDigits(t.rawMm)} মিমি)`, en: `${t.deficitMm} mm (easily available ${t.rawMm} mm)` } }];
    case 'salinity': return [{ label: { bn: 'মাটির ইসি', en: 'Soil EC' }, value: { bn: `${bnDigits(t.ec)} ডিএস/মি (লবণাক্ত ≥ ${bnDigits(t.thr)})`, en: `${t.ec} dS/m (saline ≥ ${t.thr})` } }];
    case 'late': return [{ label: { bn: 'দেরি', en: 'Late by' }, value: { bn: `${bnDigits(t.lateBy)} দিন (সীমা ${bnDigits(t.thr)})`, en: `${t.lateBy} days (limit ${t.thr})` } }];
    default: return [];
  }
}

// The watering numbers of the 14-day plan (irrigationPlan.js), as calc lines.
function planCalc(plan) {
  if (!plan?.first) return [];
  const mm = n0(plan.first.grossMm), m3 = n0(plan.first.grossMm * plan.m3PerMm);
  return [
    { label: { bn: 'সেচের দিন', en: 'Watering day' }, value: { bn: plan.first.d, en: plan.first.d }, date: plan.first.d },
    { label: { bn: 'পরিমাণ', en: 'Amount' }, value: { bn: `প্রায় ${bnDigits(mm)} মিমি (${bnDigits(m3)} ঘনমিটার)`, en: `about ${mm} mm (${m3} m³)` } },
  ];
}

export function topActions({ hz, plan = null, crop = null, stage = null, today = null, n = 2 } = {}) {
  const out = [];
  for (const h of hz?.hazards ?? []) {
    const calc = calcOf(h);
    if (h.id === 'water') calc.push(...planCalc(plan));
    out.push({
      id: `hz-${h.id}`, kind: 'hazard', hazardId: h.id, severity: h.severity, daysAhead: h.daysAhead, date: h.date,
      name: HAZARD_NAMES[h.id], title: h.advice?.[0] ?? null, more: (h.advice ?? []).slice(1), rule: h.rule,
      calc, cites: citesFor(h.id, crop), ai: null, tags: h.tags, source: h.source, note: h.note ?? null,
    });
  }
  const has = (id) => out.some((a) => a.id === id || a.hazardId === id);
  // No water hazard but a watering day in the plan: that is the next job.
  if (plan?.first && !has('water')) {
    const lead = today != null ? daysBetween(today, parseISO(plan.first.d)) : null;
    out.push({
      id: 'water-plan', kind: 'plan', hazardId: null, severity: 'plan', daysAhead: lead, date: plan.first.d,
      name: { bn: 'সেচ', en: 'Watering' },
      title: { bn: 'পরিকল্পনামতো সেচ দিন', en: 'Water on the planned day' }, more: [], rule: { bn: 'FAO-56 মাটির পানির হিসাব আর ১৬ দিনের পূর্বাভাস থেকে দুই সপ্তাহের সেচ পরিকল্পনা', en: 'Two-week watering plan from the FAO-56 soil water balance and the 16-day forecast' },
      calc: planCalc(plan), cites: citesFor('water', crop), ai: null, tags: ['MODEL', 'RULE'], source: 'irrigationPlan.js', note: null,
    });
  }
  // Boro that may dry between waterings: read the field water tube (CCAFS/IRRI safe AWD), once the seedlings are in.
  if (crop?.id === 'boro' && hz?.awd?.ok && stage && !['before', 'establish', 'mature'].includes(stage.id) && !has('awd')) {
    out.push({
      id: 'awd-tube', kind: 'practice', hazardId: null, severity: 'practice', daysAhead: 0, date: null, name: { bn: 'এডব্লিউডি', en: 'AWD' },
      title: { bn: 'পানির নলে দেখে সেচ দিন: পানি মাটির ১৫ সেমি নিচে নামলে তবেই', en: 'Water by the field tube: only once the water is 15 cm below the soil' },
      more: [{ bn: 'ফুল আসার সময় জমিতে পানি রাখুন', en: 'Keep water in the field while the rice flowers' }],
      rule: { bn: 'নিরাপদ এডব্লিউডি (CCAFS/IRRI ২০১৪)', en: 'Safe AWD (CCAFS/IRRI 2014)' },
      calc: [], cites: ['ccafs2014-safe-awd', 'ccafs2014-tube'], ai: null, tags: ['RULE'], source: 'hazards.js awdAllowed', note: null,
    });
  }
  return out.slice(0, n);
}

export function forecastCalendar({ wx, today, crop = null, plantT = null, hz = null, plan = null, days = 16 } = {}) {
  if (!wx?.days?.length || today == null) return [];
  const ahead = wx.days.filter((x) => parseISO(x.d) > today).slice(0, days);
  const water = new Map((plan?.path ?? []).filter((p) => p.refill).map((p) => [p.d, p.grossMm]));
  const heat = hz?.hazards?.find((h) => h.id === 'heat')?.trigger ?? null;
  const dated = new Map();
  for (const h of hz?.hazards ?? []) {
    for (const d of [h.date, h.trigger?.peakDate]) if (d) dated.set(d, [...(dated.get(d) ?? []), h.id]);
  }
  let prev = plantT != null && crop ? cropStage(crop, daysBetween(plantT, today)).id : null;
  return ahead.map((x) => {
    const t = parseISO(x.d);
    const dap = plantT != null ? daysBetween(plantT, t) : null;
    const st = crop && dap != null ? cropStage(crop, dap) : null;
    const marks = new Set(dated.get(x.d) ?? []);
    if ((x.rain ?? 0) >= BMD.heavyRain) marks.add('rain');
    if (crop && COLD_CROPS.includes(crop.id) && x.tmin != null && x.tmin <= BMD.coldMild) marks.add('cold');
    if (heat && dap != null && dap >= heat.window[0] && dap <= heat.window[1] && x.tmax != null && x.tmax >= heat.thr) marks.add('heat');
    const stageStart = st && prev != null && st.id !== prev;
    if (st) prev = st.id;
    return { d: x.d, dap, stage: st, stageStart: !!stageStart, rain: x.rain ?? null, tmax: x.tmax ?? null, tmin: x.tmin ?? null, waterMm: water.has(x.d) ? n0(water.get(x.d)) : 0, marks: [...marks] };
  });
}

// ---- the app's own logs ----
const LOG_CAP = 400;
const hazKey = (e) => `${e.farmerId}|${e.id}|${e.date ?? 'now'}`;
const RANK = { medium: 1, high: 2 };

export function noteHazards(log = [], hz, { farmerId, todayISO }) {
  if (!hz?.hazards?.length || !farmerId || !todayISO) return log;
  const byKey = new Map(log.map((e) => [hazKey(e), e]));
  let changed = false;
  const next = [...log];
  for (const h of hz.hazards) {
    const e = { farmerId, id: h.id, date: h.date ?? null, severity: h.severity, firstSeen: todayISO, lead: h.date ? daysBetween(parseISO(todayISO), parseISO(h.date)) : 0 };
    const old = byKey.get(hazKey(e));
    if (!old) { next.push(e); byKey.set(hazKey(e), e); changed = true; continue; }
    if (RANK[h.severity] > RANK[old.severity]) { next[next.indexOf(old)] = { ...old, severity: h.severity }; changed = true; }
  }
  return changed ? next.slice(-LOG_CAP) : log;
}

const median = (a) => { if (!a.length) return null; const s = [...a].sort((x, y) => x - y), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };

export function warnedAhead(log = [], { farmerId, todayISO }) {
  const today = parseISO(todayISO);
  const mine = log.filter((e) => e.farmerId === farmerId && e.date && e.lead >= 1);
  const due = mine.filter((e) => parseISO(e.date) <= today); // the hazard's day has come: the warning was ahead of it
  const upcoming = mine.filter((e) => parseISO(e.date) > today);
  return { count: due.length, upcoming: upcoming.length, medianLead: median(due.map((e) => e.lead)), items: due, logged: log.filter((e) => e.farmerId === farmerId).length };
}

export const actionKey = (e) => `${e.farmerId}|${e.actionId}|${e.d}`;
export function logAction(log = [], entry) {
  if (!entry?.farmerId || !entry.actionId || !entry.d) return log;
  if (log.some((e) => actionKey(e) === actionKey(entry))) return log;
  return [...log, { reported: 'farmer', at: Date.now(), ...entry }].slice(-LOG_CAP);
}
export const undoAction = (log = [], key) => log.filter((e) => actionKey(e) !== key);
export const doneToday = (log = [], { farmerId, actionId, todayISO }) => log.some((e) => e.farmerId === farmerId && e.actionId === actionId && e.d === todayISO);

// ---- impact ----
// Pump cost: about Tk 30 per hectare per mm from a shallow tube well (assumption, docs/THRESHOLDS.md, irrigationPlan.js).
export const PUMP_TK_PER_HA_MM = 30;
// AWD against continuous flooding: IPCC 2019 Tier 1 scales methane by 0.55 for multiple drainage (soilfuture.js CH4),
// a 45% cut; the CCAFS/IRRI brief quotes the 2006 IPCC method's 48% [cite:ccafs2014-awd-methane]. The same brief says
// 15–20% of that gain is offset by more nitrous oxide [cite:ccafs2014-n2o].
export const AWD_CH4_CUT = { low: 1 - CH4.sfw.awd, high: 0.48 };
export const N2O_OFFSET = { low: 0.15, high: 0.20 };
const HA_PER_DEC = 40.4686 / 10000;

export function impactSummary({ plan = null, areaDec = null, crop = null, awd = null, actions = [], warned = null, farmerId = null } = {}) {
  const ha = areaDec != null ? areaDec * HA_PER_DEC : null;
  // Water: the plan's pumped water against watering every 7 days, over the plan's days (model estimate).
  let water = null;
  if (plan?.best && plan.compare?.weekly) {
    const savedMm = plan.compare.weekly.pumpedMm - plan.best.pumpedMm;
    const stressDiff = plan.compare.weekly.stressDays - plan.best.stressDays;
    water = { kind: 'model', days: plan.days, savedMm: n0(savedMm), savedM3: n0(savedMm * plan.m3PerMm), pumpTk: ha != null ? n0(savedMm * PUMP_TK_PER_HA_MM * ha) : null, stressDaysFewer: Math.round(stressDiff * 10) / 10, saves: savedMm > 0.5 };
  }
  // Methane: Boro only, and only where AWD is allowed (not saline, not haor). Projection over one season.
  let methane = { kind: 'projection', applies: false, reason: crop?.id === 'boro' ? awd?.reason ?? null : { bn: 'মিথেনের হিসাব শুধু সেচের বোরো ধানে', en: 'The methane estimate is for irrigated Boro only' } };
  if (crop?.id === 'boro' && awd?.ok && ha != null) {
    const floodedKg = CH4.ef * crop.days * ha; // kg CH4 a season, continuously flooded, no straw ploughed in (SFo = 1)
    const net = (cut, off) => floodedKg * cut * (1 - off);
    const lowKg = net(AWD_CH4_CUT.low, N2O_OFFSET.high), highKg = net(AWD_CH4_CUT.high, N2O_OFFSET.low);
    const co2e = (kg) => Math.round((kg * CH4.gwp) / 10) / 100; // t CO2e, two decimals
    methane = { kind: 'projection', applies: true, days: crop.days, floodedKg: n0(floodedKg), kg: [n0(lowKg), n0(highKg)], tCO2e: [co2e(lowKg), co2e(highKg)], cites: ['ccafs2014-awd-methane', 'ccafs2014-n2o'] };
  }
  const mine = actions.filter((e) => !farmerId || e.farmerId === farmerId);
  return {
    water, methane,
    warned: warned ? { kind: 'measured', ...warned } : null,
    actions: { kind: 'farmer', count: mine.length, items: mine.slice(-10).reverse() },
  };
}

// The date `n` days from an ISO date, as ISO (for the calendar header).
export const isoPlus = (d, n) => iso(addDays(parseISO(d), n));
