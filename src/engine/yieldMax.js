// YieldMax: yield across seasons, three ways, each scored honestly. Pure (no React), so Node tests run it.
//
// 1. yieldForecast  - next year's national yield of a crop from the FAOSTAT record (1961–2024), by time-series models
//                     scored walk-forward: every year from 2001 is predicted only from the years before it. The range
//                     is built from the model's own past misses (split-conformal style) and its hit rate is counted the
//                     same way. [RECORD in, MODEL out]. National and yearly: it says nothing about one field.
// 2. sowingScenarios - each crop and sowing day (-14 … +14 days) replayed through 25 seasons of this place's NASA POWER
//                     weather against the crop's own limits (crops.js, docs/THRESHOLDS.md). [MODEL weather, RULE]
// 3. hindcastAdvice  - "would the advice have helped?": for each past season the sowing day is chosen only from the
//                     seasons before it, then checked against that season's real weather, next to the usual day.
//                     A backtest on real past weather, not a field trial; a crossed limit is a warning sign, not a
//                     measured yield loss, so no tonnes or taka are claimed.

import { backtest, SEASONS, NOW } from './climate.js';

// The app's crops and their FAOSTAT series (Boro, Aus and Aman are one national rice series).
export const RECORD_OF = { boro: 'rice', aus: 'rice', aman: 'rice', wheat: 'wheat', potato: 'potato', tomato: 'tomato', lentil: 'lentil', mustard: 'mustard', sesame: 'sesame', jute: 'jute' };
export const FIRST_TEST_YEAR = 2001;
export const SHIFTS = [-14, -7, 0, 7, 14];

// ---- 1. time series ----
const mean = (a) => a.reduce((s, x) => s + x, 0) / a.length;

/** Ordinary least squares line through (x, y); returns the value at x = at. */
function olsAt(xs, ys, at) {
  const mx = mean(xs), my = mean(ys);
  let num = 0, den = 0;
  for (let i = 0; i < xs.length; i++) { num += (xs[i] - mx) * (ys[i] - my); den += (xs[i] - mx) ** 2; }
  const b = den ? num / den : 0;
  return my + b * (at - mx);
}

/** Holt's linear exponential smoothing, one step ahead, and its one-step errors over the series. */
function holt(ys, a, b) {
  let level = ys[0], trend = ys[1] - ys[0], sse = 0;
  for (let i = 1; i < ys.length; i++) {
    const f = level + trend;
    sse += (ys[i] - f) ** 2;
    const prev = level;
    level = a * ys[i] + (1 - a) * (level + trend);
    trend = b * (level - prev) + (1 - b) * trend;
  }
  return { next: level + trend, sse };
}
const GRID = [0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9];
/** Holt with smoothing weights fitted on the history given (and nothing after it). */
function holtFitted(ys) {
  let best = null;
  for (const a of GRID) for (const b of GRID) { const r = holt(ys, a, b); if (!best || r.sse < best.sse) best = { ...r, a, b }; }
  return best;
}

/** The models. Each takes the yields of the years before the target (oldest first) and returns a one-year forecast. */
export const MODELS = {
  persistence: { bn: 'গত বছরের মতোই', en: 'Same as last year', f: (ys) => ys.at(-1) },
  trend: { bn: 'গত ১৫ বছরের সরল রেখা', en: '15-year straight-line trend', f: (ys) => { const w = ys.slice(-15); return olsAt(w.map((_, i) => i), w, w.length); } },
  holt: { bn: 'হোল্ট এক্সপোনেনশিয়াল স্মুদিং', en: 'Holt exponential smoothing', f: (ys) => holtFitted(ys.slice(-25)).next },
};

const quantile = (arr, q) => { const s = [...arr].sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.ceil(q * (s.length + 1)) - 1)]; };

/**
 * series: [{ year, yieldTHa }] (FAOSTAT records of one crop). Returns each model's walk-forward scores, the best model
 * (lowest mean absolute % error), its forecast for the year after the record with a `level` range from its own past
 * misses, and how often such a range held the real yield when built only from earlier misses.
 */
export function yieldForecast(series, { level = 0.8, firstTest = FIRST_TEST_YEAR, minErrors = 8 } = {}) {
  const recs = (series ?? []).filter((r) => r.yieldTHa > 0).sort((a, b) => a.year - b.year);
  if (recs.length < 20) return null;
  const ys = recs.map((r) => r.yieldTHa), years = recs.map((r) => r.year);
  const scores = {};
  const errs = {};
  for (const [id, m] of Object.entries(MODELS)) {
    const rows = [];
    for (let i = 0; i < recs.length; i++) {
      if (years[i] < firstTest || i < 15) continue;
      const pred = m.f(ys.slice(0, i));
      rows.push({ year: years[i], actual: ys[i], pred, ape: Math.abs(pred - ys[i]) / ys[i], re: Math.abs(pred - ys[i]) / pred, err: pred - ys[i] });
    }
    errs[id] = rows;
    scores[id] = { mape: mean(rows.map((r) => r.ape)), mae: mean(rows.map((r) => Math.abs(r.err))), n: rows.length };
  }
  const best = Object.keys(scores).sort((a, b) => scores[a].mape - scores[b].mape)[0];
  const skill = 1 - scores[best].mae / scores.persistence.mae; // share of last-year's error removed
  // Ranges, as they would have been drawn at the time: from the model's misses before that year only.
  const rows = errs[best];
  let held = 0, tried = 0;
  // The range is the forecast ± q, q being the `level` quantile of past misses as a share of the forecast.
  rows.forEach((r, k) => {
    if (k < minErrors) return;
    const qk = quantile(rows.slice(0, k).map((x) => x.re), level);
    tried++; if (r.re <= qk) held++;
  });
  const q = quantile(rows.map((r) => r.re), level);
  const next = MODELS[best].f(ys);
  return {
    best, scores, skill, history: rows, lastYear: years.at(-1), lastYield: ys.at(-1),
    forecast: { year: years.at(-1) + 1, yieldTHa: next, low: next * (1 - q), high: next * (1 + q), level },
    coverage: tried ? { held, tried, rate: held / tried } : null,
  };
}

// ---- 2. scenarios ----
/** crops: crop objects with rules and plant (crops.js). Each crop × sowing shift through every season. */
export function sowingScenarios(clim, crops, shifts = SHIFTS) {
  if (!clim) return [];
  return crops.filter((c) => c?.rules?.length && c.plant).map((crop) => ({
    crop,
    rows: shifts.map((shift) => {
      const bt = backtest(clim, crop, shift);
      const seasons = bt.seasons.filter((s) => s.safe !== null);
      const fired = {};
      seasons.forEach((s) => s.fired.forEach((id) => { fired[id] = (fired[id] ?? 0) + 1; }));
      const top = Object.entries(fired).sort((a, b) => b[1] - a[1])[0] ?? null;
      return { shift, now: bt.now, all: { safe: seasons.filter((s) => s.safe).length, n: seasons.length }, topRule: top ? { id: top[0], n: top[1], rule: crop.rules.find((r) => r.id === top[0]) } : null, seasons: bt.seasons };
    }),
  }));
}

// ---- 3. hindcast ----
/**
 * For each season with at least `minPast` earlier seasons of data: pick the shift that stayed under the crop's limits
 * most often in the EARLIER seasons only (ties go to the day nearer the usual one), then see what that season's real
 * weather did to the pick and to the usual day (shift 0).
 */
export function hindcastAdvice(clim, crop, { shifts = SHIFTS, minPast = 6 } = {}) {
  if (!clim || !crop?.rules?.length) return null;
  const bt = Object.fromEntries(shifts.map((s) => [s, backtest(clim, crop, s).seasons]));
  const at = (s, y) => bt[s].find((x) => x.season === y);
  const out = [];
  for (const y of SEASONS) {
    const past = SEASONS.filter((p) => p < y && shifts.every((s) => at(s, p)?.safe != null));
    if (past.length < minPast || shifts.some((s) => at(s, y)?.safe == null)) continue;
    const score = (s) => past.filter((p) => at(s, p).safe).length;
    const pick = [...shifts].sort((a, b) => score(b) - score(a) || Math.abs(a) - Math.abs(b))[0];
    const usual = at(0, y).safe, advised = at(pick, y).safe;
    out.push({ season: y, pick, usual, advised, outcome: usual === advised ? (usual ? 'both_safe' : 'both_crossed') : advised ? 'saved' : 'cost' });
  }
  const count = (o, rows = out) => rows.filter((r) => r.outcome === o).length;
  const recent = out.filter((r) => NOW.includes(r.season));
  return {
    seasons: out,
    saved: count('saved'), cost: count('cost'), bothSafe: count('both_safe'), bothCrossed: count('both_crossed'),
    net: count('saved') - count('cost'),
    usualSafe: out.filter((r) => r.usual).length, advisedSafe: out.filter((r) => r.advised).length, n: out.length,
    recent: { n: recent.length, saved: count('saved', recent), cost: count('cost', recent) },
  };
}
