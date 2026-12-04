// Next-year national yield (t/ha) for a crop, from its own FAOSTAT record (src/data/harvest/harvest_records.json).
// The method and its limits were chosen and measured by notebooks/local/run_yield.py (results in
// src/data/models/colab/yield_forecast_results.json), walk-forward with no peeking:
//   - damped Holt smoothing (alpha 0.7, beta 0.3, phi 0.8), chosen on 2001-2012 out of 13 methods;
//   - on 2013-2024 it was within ±10% of the real yield for 85.9% of 312 forecasts (not the 95% asked for);
//   - its 95% range (forecast ± the 95th percentile of its own past errors) held the real yield 95.2% of the time;
//   - a single number is given only when the crop's last 12 forecasts were all within ±10%; on 2013-2024 that was
//     27% of forecasts, and 95.2% of those were within ±10%. Otherwise the range is the answer.
// National yields, not one field's: a farmer's own harvest can differ a lot. Pure, no React.

export const HOLT = { alpha: 0.7, beta: 0.3, phi: 0.8 };
export const BAND = 0.10;

const sorted = (records) => (records ?? []).filter((r) => r && Number.isFinite(r.yieldTHa) && r.yieldTHa > 0)
  .map((r) => ({ year: r.year, y: r.yieldTHa })).sort((a, b) => a.year - b.year);

/** Damped Holt forecast for the year after the last record given. */
export function holtForecast(values, { alpha, beta, phi } = HOLT) {
  if (!values.length) return null;
  let l = values[0], b = values.length > 1 ? values[1] - values[0] : 0;
  for (const t of values.slice(1)) { const l2 = alpha * t + (1 - alpha) * (l + phi * b); b = beta * (l2 - l) + (1 - beta) * phi * b; l = l2; }
  return l + phi * b;
}

/** Walk-forward relative errors of the method on this crop: forecast of year Y from years before Y only. */
export function pastErrors(records, { from = 1975 } = {}) {
  const s = sorted(records), out = [];
  for (let i = 5; i < s.length; i++) {
    if (s[i].year < from) continue;
    const f = holtForecast(s.slice(0, i).map((r) => r.y));
    out.push({ year: s[i].year, err: (f - s[i].y) / s[i].y });
  }
  return out;
}

const quantile = (xs, q) => { const a = [...xs].sort((p, r) => p - r); if (!a.length) return null; const i = (a.length - 1) * q; const lo = Math.floor(i); return a[lo] + (a[Math.ceil(i)] - a[lo]) * (i - lo); };

/**
 * Forecast for the year after the crop's last record.
 * `poolHalfWidth`: the 95% half-width measured over all crops (yield_forecast_results.json range95.test_halfwidth_median
 * is a fair default); the crop's own past errors widen it when they are larger.
 * Returns { year, forecast, low, high, halfWidth, sure, ownHitRate, tags } or null when the record is too short.
 */
export function forecastYield(records, { poolHalfWidth = 0.23, window = 12 } = {}) {
  const s = sorted(records);
  if (s.length < 6) return null;
  const forecast = holtForecast(s.map((r) => r.y));
  const errs = pastErrors(records);
  const last20 = errs.slice(-20).map((e) => Math.abs(e.err));
  const own = last20.length >= 8 ? quantile(last20, 0.95) : 0;
  const halfWidth = Math.max(poolHalfWidth, own);
  const recent = errs.slice(-window);
  const ownHitRate = recent.length >= 6 ? recent.filter((e) => Math.abs(e.err) <= BAND).length / recent.length : 0;
  const r3 = (x) => Math.round(x * 1000) / 1000;
  return {
    year: s[s.length - 1].year + 1, forecast: r3(forecast), low: r3(forecast * (1 - halfWidth)), high: r3(forecast * (1 + halfWidth)),
    halfWidth: r3(halfWidth), ownHitRate: r3(ownHitRate), sure: ownHitRate >= 1, tags: ['RECORD', 'MODEL'],
  };
}
