// Field water from the model and the sensor together: a Kalman filter on the FAO-56 root-zone water balance.
// Pure, no React. Algorithm and its measured skill: docs/ALGORITHMS.md ("Fused field water"); evaluation script
// scripts/check/fused_water_eval.mjs (results in src/data/models/colab/fused_water_results.json).
//
// Why: the water balance (engine/fieldwater.js style, FAO-56 Ch. 8) knows the physics but drifts: its ET and rain are
// estimates, and it never hears about an irrigation nobody recorded. A soil probe hears everything but is noisy and
// sees one point, and low-cost probes fail. Each day this filter
//   1. predicts the root-zone depletion Dr (mm) from ETc, rain and recorded irrigation, and grows its variance by how
//      uncertain those inputs are (a hot day's ETc, a heavy shower's run-off);
//   2. if a sensor reading passed engine/sensors.js checks, compares it with the prediction. A reading further from
//      the prediction than 3 standard deviations of what the physics and the probe allow together is held
//      (F1_INNOVATION); if the next reading is off the same way, it was an event the model missed (an unrecorded
//      irrigation: F2_UNMODELLED_EVENT) and is accepted with a wider variance; a lone wild reading stays refused;
//   3. otherwise blends the two by their variances (the Kalman gain), so a calibrated probe counts more than a generic one;
//   4. reports Dr with its standard deviation and the chance that Dr is beyond the readily available water (RAW),
//      i.e. that the crop is under water stress today.
// Honest scope: one probe sees one point; the field-average claim rests on the probe being placed at a typical spot
// (engine/sensors.js spreadPoints). The noise levels below are assumptions, listed and editable.

export const NOISE = {
  etcRel: 0.2,      // ETc from forecast weather and a crop coefficient: ±20% (1 sd)
  rainRel: 0.25,    // rain at the field vs the gauge or grid cell it came from: ±25%
  base: 1.0,        // mm/day unexplained (drainage, capillary rise)
  probeGeneric: 6,  // vol-% (1 sd) for a probe on the generic calibration
  probeCalibrated: 2.5, // vol-% after a two-point calibration in this field's soil
  gate: 3,          // innovation gate, in standard deviations
};

const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));
const erf = (x) => { // Abramowitz-Stegun 7.1.26, |error| < 1.5e-7
  const s = Math.sign(x); x = Math.abs(x);
  const t = 1 / (1 + 0.3275911 * x);
  return s * (1 - (((((1.061405429 * t - 1.453152027) * t) + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-x * x));
};
const normCdf = (z) => 0.5 * (1 + erf(z / Math.SQRT2));

/**
 * Soil and crop for the bucket: field capacity and wilting point (vol-%), root depth (m), depletion fraction p.
 * TAW = (FC − WP)·Zr·10 mm, RAW = p·TAW (FAO-56 eq. 82–83).
 */
export function bucket({ fc = 36, wp = 18, rootM = 0.4, p = 0.5 } = {}) {
  const taw = (fc - wp) * rootM * 10;
  return { fc, wp, rootM, p, taw, raw: p * taw };
}

/** A probe's volumetric water content (vol-%) as root-zone depletion (mm), the filter's state. */
export const depletionFromVwc = (vwc, b) => clamp((b.fc - vwc) * b.rootM * 10, 0, b.taw);

/**
 * Run the filter over days. Each day: { etc (mm), rain (mm), irrigation (mm, recorded), vwc?: probe vol-% (already
 * checked by engine/sensors.js), calibrated?: bool }. Start from `dr0` (mm) with sd `sd0`.
 * Returns one row per day: { day, dr, sd, pStress, used, refused?, innovation?, gain? }.
 */
export function fuseWater(days, { soil = {}, dr0 = null, sd0 = null, noise = NOISE } = {}) {
  const b = bucket(soil);
  let dr = dr0 ?? b.raw / 2, P = (sd0 ?? b.taw / 4) ** 2;
  let strike = null;
  const out = [];
  days.forEach((d, i) => {
    // 1. predict
    const etc = Math.max(0, d.etc ?? 0), rain = Math.max(0, d.rain ?? 0), irr = Math.max(0, d.irrigation ?? 0);
    const effRain = rain * (rain > 5 ? 0.8 : 1); // simple run-off allowance for showers over 5 mm (assumption)
    dr = clamp(dr + etc - effRain - irr, 0, b.taw);
    P += (noise.etcRel * etc) ** 2 + (noise.rainRel * effRain) ** 2 + noise.base ** 2;
    // a full or empty bucket is known better than its variance says: shrink towards the bound
    if (dr === 0 || dr === b.taw) P = Math.min(P, (b.taw / 6) ** 2);
    const row = { day: d.day ?? i, dr: 0, sd: 0, pStress: 0, used: false };
    // 2–3. update with the probe
    if (Number.isFinite(d.vwc)) {
      const z = depletionFromVwc(d.vwc, b);
      const rSd = (d.calibrated ? noise.probeCalibrated : noise.probeGeneric) * b.rootM * 10;
      const S = P + rSd ** 2, innov = z - dr;
      row.innovation = Math.round(innov * 10) / 10;
      let accept = Math.abs(innov) <= noise.gate * Math.sqrt(S);
      if (!accept) {
        // Two strikes: a jump the model did not expect is held once. If the next reading (within 3 days) is off in the
        // same direction too, it is an event the model missed (an unrecorded irrigation, a local shower): accept it and
        // widen the variance by the jump. A single wild reading never gets a second strike, so it stays refused.
        if (strike && strike.sign === Math.sign(innov) && i - strike.i <= 3) { accept = true; P += innov ** 2; row.event = 'F2_UNMODELLED_EVENT'; strike = null; }
        else { strike = { sign: Math.sign(innov), i }; row.refused = 'F1_INNOVATION'; }
      } else strike = null;
      if (accept) {
        const S2 = P + rSd ** 2;
        const K = P / S2;
        dr = clamp(dr + K * innov, 0, b.taw);
        P = (1 - K) * P;
        row.used = true; row.gain = Math.round(K * 100) / 100;
      }
    }
    // 4. report
    const sd = Math.sqrt(P);
    row.dr = Math.round(dr * 10) / 10; row.sd = Math.round(sd * 10) / 10;
    row.pStress = Math.round((1 - normCdf((b.raw - dr) / Math.max(sd, 1e-6))) * 100) / 100;
    out.push(row);
  });
  return out;
}

/** The same water balance with no probe (what the app does without sensors), for comparison. */
export const modelOnly = (days, opts) => fuseWater(days.map(({ vwc, ...d }) => d), opts); // eslint-disable-line no-unused-vars

// ---- twin experiment: a known "true" field, the model's imperfect view of it, and a noisy probe ----------------
function prng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = Math.imul(a ^ (a >>> 15), a | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const gauss = (r) => Math.sqrt(-2 * Math.log(1 - r())) * Math.cos(2 * Math.PI * r());

/**
 * One synthetic season of `n` days for evaluation: the truth (with ETc and rain the model only estimates, and some
 * irrigations nobody recorded), and what the model and the probe see. `probe`: 'calibrated' | 'generic' | 'none',
 * `fault`: null | 'stuck' (the probe freezes half-way) | 'spike' (occasional wild readings), `everyDays`: probe
 * readings kept (1 = daily). Deterministic for a seed.
 */
export function twinSeason({ seed = 1, n = 90, soil = {}, probe = 'calibrated', fault = null, everyDays = 1, unrecorded = 0.5 } = {}) {
  const r = prng(seed), b = bucket(soil);
  let truth = b.raw / 2;
  const days = [], truths = [];
  const stuckFrom = Math.floor(n / 2);
  let stuckVal = null;
  for (let i = 0; i < n; i++) {
    const etcTrue = Math.max(0, 4 + 1.2 * Math.sin(i / 9) + 0.8 * gauss(r));
    const rainTrue = r() < 0.18 ? Math.max(0, 6 + 10 * r() + 6 * gauss(r)) : 0;
    let irrTrue = 0, irrRecorded = 0;
    if (truth > b.raw * 1.1 && r() < 0.6) { irrTrue = 40 + 10 * r(); if (r() > unrecorded) irrRecorded = irrTrue; }
    const effRain = rainTrue * (rainTrue > 5 ? 0.8 : 1);
    truth = clamp(truth + etcTrue - effRain - irrTrue + 0.6 * gauss(r), 0, b.taw);
    truths.push(truth);
    const day = {
      day: i,
      etc: Math.max(0, etcTrue * (1 + NOISE.etcRel * gauss(r))),
      rain: Math.max(0, rainTrue * (1 + NOISE.rainRel * gauss(r))),
      irrigation: irrRecorded,
    };
    if (probe !== 'none' && i % everyDays === 0) {
      const sdV = probe === 'calibrated' ? NOISE.probeCalibrated : NOISE.probeGeneric;
      let vwc = b.fc - truth / (b.rootM * 10) + sdV * gauss(r);
      if (fault === 'stuck' && i >= stuckFrom) vwc = stuckVal ??= vwc;
      if (fault === 'spike' && r() < 0.08) vwc = r() < 0.5 ? b.fc + 8 : b.wp - 6;
      day.vwc = vwc; day.calibrated = probe === 'calibrated';
    }
    days.push(day);
  }
  return { days, truths, soil: b };
}

/** Root-mean-square error (mm) and how often "under stress today?" (Dr > RAW) is answered right. */
export function scoreRun(rows, truths, b) {
  let se = 0, right = 0;
  rows.forEach((row, i) => { se += (row.dr - truths[i]) ** 2; if ((row.pStress >= 0.5) === (truths[i] > b.raw)) right++; });
  return { rmse: Math.sqrt(se / rows.length), stressRight: right / rows.length };
}
