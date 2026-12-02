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
