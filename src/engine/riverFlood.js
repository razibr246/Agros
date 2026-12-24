// River flood from GloFAS: the forecast river flow at the upazila's own river cell, compared with that cell's own past.
// [MODEL] GloFAS v4 (Copernicus EMS) through the Open-Meteo flood API, about 5 km cells, daily from 1997 (the API's docs say 1984; it returns nothing earlier here).
//
// River discharge is a flow in m³/s, not a water level: it is never compared with the river's danger marks in metres.
// The levels come from the cell's own simulated history, so the model is compared only with itself:
//   high flow  = the cell's 90th percentile of daily flow (a day this high comes about one day in ten)
//   flood flow = the median of the yearly highest flows, the GloFAS-style 2-year return level (reached about every
//                other year)
// BWDB's Flood Forecasting and Warning Centre (FFWC) gives the official warning; this check only points people there.
//
//   dischargeLevels({ start, values })           → { p50, p90, p99, ret2, years, n } or null
//   riverForecastUrl(lat, lon) / fetchRiverForecast(lat, lon) → { days: [{ d, q, qMax }], cell, url }
//   riverFloodCheck({ river, levels, today })    → null (not checked), { found: false } or { found: true, ... }
import { parseISO, daysBetween, addDays, iso, yearOf } from './dates.js';

const pct = (sorted, p) => sorted[Math.min(sorted.length - 1, Math.max(0, Math.floor(p * (sorted.length - 1))))];

// `values[i]` is the flow on start + i days; nulls (no data) are skipped. Only whole years count for the yearly
// highest flow, and at least ten of them are needed for the 2-year level.
export function dischargeLevels({ start, values }) {
  const t0 = parseISO(start);
  const all = [], byYear = new Map();
  values.forEach((q, i) => {
    if (q == null || !Number.isFinite(q)) return;
    all.push(q);
    const y = yearOf(addDays(t0, i));
    const b = byYear.get(y) ?? { max: -Infinity, n: 0 };
    b.max = Math.max(b.max, q); b.n += 1; byYear.set(y, b);
  });
  if (all.length < 365 * 10) return null;
  all.sort((a, b) => a - b);
  const yearMax = [...byYear.values()].filter((b) => b.n >= 360).map((b) => b.max).sort((a, b) => a - b);
  if (yearMax.length < 10) return null;
  const r = (x) => Math.round(x * 10) / 10;
  return { p50: r(pct(all, 0.5)), p90: r(pct(all, 0.9)), p99: r(pct(all, 0.99)), ret2: r(pct(yearMax, 0.5)), years: yearMax.length, n: all.length };
}

export const riverForecastUrl = (lat, lon) =>
  `https://flood-api.open-meteo.com/v1/flood?latitude=${lat}&longitude=${lon}&daily=river_discharge,river_discharge_max&forecast_days=30&cell_selection=nearest`;

// Live 30-day river forecast at the saved cell (browser, no key). Returns null when the API is down or has no data.
export async function fetchRiverForecast(lat, lon, { timeout = 15000 } = {}) {
  const url = riverForecastUrl(lat, lon);
  const ctl = new AbortController();
  const to = setTimeout(() => ctl.abort(), timeout);
  try {
    const r = await fetch(url, { signal: ctl.signal });
    if (!r.ok) return null;
    const j = await r.json();
    const d = j.daily;
    if (!d?.time?.length) return null;
    const days = d.time.map((t, i) => ({ d: t, q: d.river_discharge[i], qMax: d.river_discharge_max?.[i] ?? null })).filter((x) => x.q != null);
    return days.length ? { days, cell: [j.latitude, j.longitude], url } : null;
  } catch {
    return null;
  } finally {
    clearTimeout(to);
  }
}

// The forecast days after today, against the cell's levels. A haor field is one level higher, as for heavy rain.
export function riverFloodCheck({ river, levels, today, haor = false }) {
  if (!levels || !river?.days?.length || today == null) return null;
  const ahead = river.days.filter((x) => x.q != null && parseISO(x.d) > today);
  if (!ahead.length) return null;
  const high = ahead.filter((x) => x.q >= levels.p90);
  if (!high.length) return { found: false };
  const peak = high.reduce((a, x) => (x.q > a.q ? x : a));
  const flood = peak.q >= levels.ret2;
  return {
    found: true, severity: flood || haor ? 'high' : 'medium',
    first: high[0].d, daysAhead: daysBetween(today, parseISO(high[0].d)), days: high.length,
    peak: { d: peak.d, q: Math.round(peak.q), qMax: peak.qMax != null ? Math.round(peak.qMax) : null },
    p90: levels.p90, ret2: levels.ret2, flood, haor,
  };
}

// For tests and the history check: turn a slice of the saved history into a "forecast" as seen on the day before.
export function historyAsForecast({ start, values }, from, days) {
  const t0 = parseISO(start), f = parseISO(from);
  const i0 = daysBetween(t0, f);
  return { days: Array.from({ length: days }, (_, k) => ({ d: iso(addDays(f, k)), q: values[i0 + k] ?? null, qMax: null })) };
}

export const HAOR_EARLY_HARVEST_MATURITY_PCT = 80;
export const BARAK_36H_RAIN_MEDIUM_MM = 60;
export const BARAK_36H_RAIN_HIGH_MM = 120;

/**
 * Haor flash-flood alert with cloud-proof Sentinel-1 SAR saturation + Barak basin ~36h rainfall fallback
 * when BWDB FFWC gauge telemetry is offline (`ffwcOnline === false` or gauge missing).
 * Emits an early-harvest alert whenever flash-flood risk is active and `maturityPct >= 80`.
 */
export function haorFlashFloodAlert({
  sarSaturation = 0,
  sarBaselineSaturation = null,
  sarAnomaly = null,
  barakRainMm36h = 0,
  ffwcGauge = null,
  ffwcOnline = true,
  maturityPct = null,
} = {}) {
  const satRaw = sarSaturation != null && Number.isFinite(sarSaturation) ? sarSaturation : 0;
  const sat = satRaw > 1 ? Math.min(1, satRaw / 100) : Math.max(0, satRaw);
  const baseRaw = sarBaselineSaturation != null && Number.isFinite(sarBaselineSaturation) ? sarBaselineSaturation : null;
  const baseSat = baseRaw == null ? null : (baseRaw > 1 ? Math.min(1, baseRaw / 100) : Math.max(0, baseRaw));
  const anomRaw = sarAnomaly != null && Number.isFinite(sarAnomaly) ? sarAnomaly : null;
  const deseasonalizedAnomaly = anomRaw != null
    ? (anomRaw > 1 ? Math.min(1, anomRaw / 100) : Math.max(0, anomRaw))
    : baseSat != null
      ? Math.max(0, Math.round((sat - baseSat) * 1000) / 1000)
      : null;
  const satForTrigger = deseasonalizedAnomaly != null ? deseasonalizedAnomaly : sat;

  const rain = barakRainMm36h != null && Number.isFinite(barakRainMm36h) ? Math.max(0, barakRainMm36h) : 0;
  const matureVal = maturityPct != null && Number.isFinite(maturityPct) ? maturityPct : null;

  let useFfwc = ffwcOnline === true && ffwcGauge != null;
  if (useFfwc) {
    if (typeof ffwcGauge === 'object') {
      const levelM = ffwcGauge.levelM ?? ffwcGauge.level ?? null;
      const dangerM = ffwcGauge.dangerM ?? ffwcGauge.danger ?? null;
      const hasLevels = levelM != null && dangerM != null && Number.isFinite(levelM) && Number.isFinite(dangerM);
      const hasFlags = typeof ffwcGauge.aboveDanger === 'boolean' || typeof ffwcGauge.alert === 'boolean';
      const offlineFlag = ffwcGauge.status === 'offline' || ffwcGauge.online === false;
      if (offlineFlag || (!hasLevels && !hasFlags)) useFfwc = false;
    } else if (typeof ffwcGauge !== 'number' || !Number.isFinite(ffwcGauge)) {
      useFfwc = false;
    }
  }

  let severity = 'none';

  if (useFfwc) {
    if (typeof ffwcGauge === 'object') {
      const levelM = ffwcGauge.levelM ?? ffwcGauge.level ?? null;
      const dangerM = ffwcGauge.dangerM ?? ffwcGauge.danger ?? null;
      if (levelM != null && dangerM != null && Number.isFinite(levelM) && Number.isFinite(dangerM)) {
        const diff = levelM - dangerM;
        severity = diff >= 0 ? 'high' : diff >= -0.5 ? 'medium' : 'none';
      } else if (ffwcGauge.aboveDanger === true || ffwcGauge.alert === true) {
        severity = 'high';
      }
    } else if (typeof ffwcGauge === 'number' && Number.isFinite(ffwcGauge)) {
      severity = ffwcGauge >= 1 ? 'high' : ffwcGauge >= 0.85 ? 'medium' : 'none';
    }
  } else {
    // Cloud-proof deseasonalized S1 SAR saturation + Barak/Silchar ~36h upstream rain fallback (72-hr flash-flood window)
    if ((rain >= BARAK_36H_RAIN_HIGH_MM && satForTrigger >= 0.35) || rain >= 180 || satForTrigger >= 0.75 || (rain >= 80 && satForTrigger >= 0.6)) {
      severity = 'high';
    } else if (rain >= BARAK_36H_RAIN_MEDIUM_MM || satForTrigger >= 0.4) {
      severity = 'medium';
    }
  }

  const alert = severity !== 'none';
  const fallbackUsed = !useFfwc;
  const earlyHarvestAlert = alert && matureVal != null && matureVal >= HAOR_EARLY_HARVEST_MATURITY_PCT;

  const advice = [];
  if (earlyHarvestAlert) {
    advice.push({
      bn: `ধান ${Math.round(matureVal)}% পেকেছে (≥৮০%) এবং ৭২ ঘণ্টার আগাম ঢলের ঝুঁকি আছে—এখনই ধান কেটে উঁচু জায়গায় তুলুন।`,
      en: `Crop is ${Math.round(matureVal)}% mature (>= 80%) under active 72-hr flash-flood risk—harvest immediately and move grain to high ground.`,
    });
  } else if (alert) {
    advice.push({
      bn: 'হাওরে ৭২ ঘণ্টার আগাম ঢলের ঝুঁকি দেখা যাচ্ছে (বরাক/শিলচর ঢল ~৩৬ ঘণ্টায় নামে)। আইল মজবুত রাখুন এবং ৮০% পাকলেই কাটার প্রস্তুতি নিন।',
      en: '72-hr haor flash-flood risk is elevated (Barak/Silchar upstream flow ~36h travel time). Reinforce bunds and prepare to harvest at 80% maturity.',
    });
  }
  if (fallbackUsed && alert) {
    advice.push({
      bn: 'FFWC গেজ অকার্যকর/অফলাইন থাকায় মৌসুমি স্বাভাবিকের তুলনায় Sentinel-1 রাডার আর্দ্রতা ও বরাক অববাহিকার ৩৬ ঘণ্টার বৃষ্টি থেকে সতর্কতা দেওয়া হয়েছে।',
      en: 'FFWC gauge unavailable/offline; alert derived from deseasonalized Sentinel-1 SAR saturation and 36h Barak/Silchar upstream rainfall fallback.',
    });
  }

  return {
    alert,
    severity,
    mode: fallbackUsed ? 'S1_SAR_BARAK_36H' : 'FFWC_GAUGE',
    fallbackUsed,
    ffwcOnline: Boolean(ffwcOnline) && (!ffwcGauge || (ffwcGauge.status !== 'offline' && ffwcGauge.online !== false)),
    earlyHarvestAlert,
    maturityPct: matureVal,
    leadHours: 72,
    barakTravelHours: 36,
    deseasonalizedAnomaly,
    metrics: { sarSaturation: sat, sarBaselineSaturation: baseSat, deseasonalizedAnomaly, barakRainMm36h: rain, ffwcGauge },
    headline: earlyHarvestAlert
      ? { bn: 'জরুরি: ৮০%+ পাকা হাওর ধান এখনই কাটুন (৭২ ঘণ্টা আগাম ঢল সতর্কতা)', en: 'Urgent: Harvest >= 80% mature haor Boro now (72-hr flash-flood alert)' }
      : alert
        ? { bn: '৭২ ঘণ্টার হাওর আগাম বন্যার সতর্কতা', en: '72-hr haor flash-flood watch' }
        : { bn: 'হাওরে ৭২ ঘণ্টায় আগাম ঢলের তাৎক্ষণিক ঝুঁকি নেই', en: 'No immediate 72-hr haor flash-flood alert' },
    advice,
    tags: fallbackUsed ? ['SAT', 'MODEL', 'RULE'] : ['STATION', 'RULE'],
  };
}

// ── The haor watch, from live forecasts only ──────────────────────────────────────────────────────────────────────
// Flash floods reach the Sylhet haors from rain on the Khasi–Jaintia hills of Meghalaya, just north of Gowainghat.
// These are two forecast points there, not gauges: the plateau edge near Cherrapunji and the foothills near Dawki.
export const UPSTREAM_POINTS = [
  { id: 'cherrapunji', name: { bn: 'চেরাপুঞ্জি', en: 'Cherrapunji' }, lat: 25.28, lon: 91.72 },
  { id: 'dawki', name: { bn: 'ডাউকি', en: 'Dawki' }, lat: 25.18, lon: 92.02 },
];
export const upstreamRainUrl = (pts = UPSTREAM_POINTS) =>
  `https://api.open-meteo.com/v1/forecast?latitude=${pts.map((p) => p.lat).join(',')}&longitude=${pts.map((p) => p.lon).join(',')}&daily=precipitation_sum&forecast_days=4&timezone=Asia%2FDhaka`;

// → { points: [{ id, days: [{ d, rain }] }], url } or null when the forecast cannot be had.
export async function fetchUpstreamRain({ timeout = 15000 } = {}) {
  const url = upstreamRainUrl();
  const ctl = new AbortController();
  const to = setTimeout(() => ctl.abort(), timeout);
  try {
    const r = await fetch(url, { signal: ctl.signal });
    if (!r.ok) return null;
    const j = await r.json();
    const points = UPSTREAM_POINTS.map((p, i) => ({ id: p.id, days: (j[i]?.daily?.time ?? []).map((d, k) => ({ d, rain: j[i].daily.precipitation_sum?.[k] ?? null })) }));
    return points.some((p) => p.days.some((x) => x.rain != null)) ? { points, url } : null;
  } catch {
    return null;
  } finally {
    clearTimeout(to);
  }
}

// The wettest two days in a row upstream, and the river against its own past. A part that could not be fetched is
// "not checked", never "safe": level is null when neither is known, and `partial` is set when one is missing.
// Rain steps (60 and 120 mm in two days) are the app's own assumption; no gauge or radar is read here.
export function haorWatch({ rain = null, river = null, levels = null, today }) {
  let up = null;
  for (const p of rain?.points ?? []) {
    const ds = p.days.filter((x) => x.rain != null && parseISO(x.d) >= today);
    for (let i = 0; i + 1 < ds.length; i++) {
      if (daysBetween(parseISO(ds[i].d), parseISO(ds[i + 1].d)) !== 1) continue;
      const mm = Math.round(ds[i].rain + ds[i + 1].rain);
      if (!up || mm > up.mm) up = { mm, from: ds[i].d, to: ds[i + 1].d, point: p.id };
    }
  }
  const flow = riverFloodCheck({ river, levels, today, haor: true });
  if (!up && !flow) return { level: null, partial: true, rain: null, flow: null };
  const byRain = !up ? 0 : up.mm >= BARAK_36H_RAIN_HIGH_MM ? 2 : up.mm >= BARAK_36H_RAIN_MEDIUM_MM ? 1 : 0;
  const byFlow = flow?.found ? 2 : 0;
  return { level: ['none', 'medium', 'high'][Math.max(byRain, byFlow)], partial: !up || !flow, rain: up, flow };
}
