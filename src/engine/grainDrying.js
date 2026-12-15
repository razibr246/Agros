// "Will my paddy dry this week?" Each forecast hour's temperature and humidity are read against the published rough
// rice EMC table (src/data/harvest/rice_emc.js): sun-drying can only bring grain down to the EMC of the air around it,
// so an hour helps reach the safe storage moisture only when its EMC is at or below that target. Days are then judged
// on their daylight drying hours and their chance of rain, and the first run of usable days is named as the window to
// cut, thresh and dry. Weights and limits: docs/THRESHOLDS.md ("Grain drying"). Pure; no React, no fetch.
import { TEMPS_F, RHS, RICE_EMC, SAFE_MC } from '../data/harvest/rice_emc.js';

export const DRY = {
  target: SAFE_MC.shortWarm, // % wet basis: rough rice kept 30-60 days in warm weather (FSA-1074 Table 1)
  fromHour: 9, toHour: 16, // sun-drying hours on the threshing floor: 09:00 to 16:59
  rainPop: 30, // % chance of rain at or above which an hour is not a drying hour (paddy must be covered)
  goodHours: 5, okHours: 3, // drying hours a day needs to be "good" / "fair"
  dayRainPop: 60, // a day whose daylight chance of rain reaches this is "poor" whatever its drying hours
};

const toF = (c) => (c * 9) / 5 + 32;
const clampIdx = (arr, v) => {
  if (v <= arr[0]) return [0, 0, 0];
  if (v >= arr[arr.length - 1]) return [arr.length - 1, arr.length - 1, 0];
  let i = 0;
  while (arr[i + 1] < v) i++;
  return [i, i + 1, (v - arr[i]) / (arr[i + 1] - arr[i])];
};

// EMC (% wet basis) for air at tempC and rh %, by bilinear interpolation in the table. Temperatures outside 35-100 °F use
// the nearest row. Humidity above 90 % is beyond the table: the answer is then { emc: null, humid: true } (paddy only
// takes up water in such air). Below 25 % the 25 % column is used.
export function riceEmc(tempC, rh) {
  if (!Number.isFinite(tempC) || !Number.isFinite(rh)) return { emc: null };
  if (rh > RHS[RHS.length - 1]) return { emc: null, humid: true, floor: emcAt(tempC, RHS[RHS.length - 1]) };
  return { emc: emcAt(tempC, Math.max(rh, RHS[0])) };
}

function emcAt(tempC, rh) {
  const [t0, t1, ft] = clampIdx(TEMPS_F, toF(tempC));
  const [r0, r1, fr] = clampIdx(RHS, rh);
  const a = RICE_EMC[t0][r0] + (RICE_EMC[t0][r1] - RICE_EMC[t0][r0]) * fr;
  const b = RICE_EMC[t1][r0] + (RICE_EMC[t1][r1] - RICE_EMC[t1][r0]) * fr;
  return Math.round((a + (b - a) * ft) * 10) / 10;
}

// hours: engine/forecast.js fetchForecast().hours ({ time, date, hour, temp, rh, pop }).
// Returns one entry per date: { date, dryHours, lowEmc, maxPop, level: 'good'|'fair'|'poor', hours[] }.
export function dryingDays(hours, { target = DRY.target, fromTime = null } = {}) {
  const byDate = new Map();
  for (const h of hours || []) {
    if (h.hour < DRY.fromHour || h.hour > DRY.toHour) continue;
    if (fromTime && h.time < fromTime.slice(0, 10)) continue;
    const { emc, humid } = riceEmc(h.temp, h.rh);
    const dries = !humid && emc != null && emc <= target && (h.pop ?? 0) < DRY.rainPop;
    if (!byDate.has(h.date)) byDate.set(h.date, []);
    byDate.get(h.date).push({ hour: h.hour, emc, humid: !!humid, pop: h.pop ?? 0, dries });
  }
  return [...byDate.entries()].map(([date, hs]) => {
    const dryHours = hs.filter((x) => x.dries).length;
    const emcs = hs.map((x) => x.emc).filter((x) => x != null);
    const maxPop = Math.max(0, ...hs.map((x) => x.pop));
    const level = maxPop >= DRY.dayRainPop ? 'poor' : dryHours >= DRY.goodHours ? 'good' : dryHours >= DRY.okHours ? 'fair' : 'poor';
    return { date, dryHours, lowEmc: emcs.length ? Math.min(...emcs) : null, maxPop, level, hours: hs };
  });
}

// The first run of `need` usable (good or fair) days in a row: cut and thresh on the first, keep drying on the rest.
// Also reports days that are poor because of rain, which the farmer should not cut into.
export function dryingWindow(days, { need = 2 } = {}) {
  const ok = (d) => d.level === 'good' || d.level === 'fair';
  for (let i = 0; i + need <= days.length; i++) {
    const run = days.slice(i, i + need);
    if (run.every(ok)) {
      let end = i + need;
      while (end < days.length && ok(days[end])) end++;
      return { start: days[i].date, end: days[end - 1].date, days: days.slice(i, end), waitDays: i };
    }
  }
  return null;
}

export function dryingPlan(hours, opts = {}) {
  const days = dryingDays(hours, opts);
  const window = dryingWindow(days, opts);
  const wetSoon = days.slice(0, 3).filter((d) => d.maxPop >= DRY.dayRainPop).map((d) => d.date);
  return { target: opts.target ?? DRY.target, days, window, wetSoon };
}
