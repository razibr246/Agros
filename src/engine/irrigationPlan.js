// A 14-day irrigation plan for one field, chosen by stochastic dynamic programming on the FAO-56 water balance.
// [REAL in, MODEL + RULE]
//
// In: the field's own water balance from fieldwater.js (today's root-zone depletion Dr, and for each forecast day the
// crop's water use Kc·ET₀, the rain forecast, TAW and RAW, all from Open-Meteo and SoilGrids).
// Method: finite-horizon Bellman backward induction (the planning form of reinforcement learning: the "environment" is
// the FAO-56 balance, so the best policy is computed exactly instead of learned by trial). Each day the plan chooses
// "wait" or "refill to field capacity", knowing that tomorrow it can choose again after seeing the real rain.
// Rain forecasts are uncertain, more so further ahead, so each day's rain is one of three outcomes (as forecast, half,
// none) with weights that shift towards "none" with lead time (RAIN_OUTCOMES, an assumption: docs/THRESHOLDS.md).
// Cost of a day, in millimetres of water: water pumped + a fixed cost per irrigation (pump hire, labour) + a weight on
// the crop's lost transpiration ((1 − Ks)·Kc·ET₀, which drives yield loss in FAO-33's Ky relation). Weights are
// assumptions (COST, docs/THRESHOLDS.md); the planner's output changes with them, so they are shown on screen.
// The same probability model scores two simple rules for comparison: "refill when the crop starts to suffer" (the
// FAO-56 RAW trigger the Today card uses) and "water every 7 days".
// Boro is grown ponded under AWD (fieldwater.js), so it has no plan here.

import { FIELD_EFF, AWD_PIPE_THRESHOLD_CM, AWD_REFILL_STANDING_CM, PADDY_SEEPAGE_MM_DAY, PADDY_DRAINABLE_POROSITY } from './fieldwater.js';
import { kcOn } from './cropwater.js';
import { CH4 } from './soilfuture.js';
import { daysBetween } from './dates.js';

export const HORIZON = 14;

// [lead days up to, [as forecast, half, none] weights]
export const RAIN_OUTCOMES = [
  [3, [0.6, 0.25, 0.15]],
  [7, [0.4, 0.3, 0.3]],
  [Infinity, [0.25, 0.35, 0.4]],
];
const FACTORS = [1, 0.5, 0];

// Rough ratio, an assumption (docs/THRESHOLDS.md): FAO-33 gives relative yield loss ≈ Ky × relative ET shortfall with
// Ky ≈ 1, so 1 mm of lost crop water use costs about yield/seasonal ET (wheat ≈ 3.5 t/ha ÷ 300 mm ≈ 12 kg/ha, about
// Tk 450/ha at Tk 38/kg), against roughly Tk 30/ha to pump 1 mm (10 m³) from a shallow tube well: about 15 to 1.
export const COST = { perIrrigation: 8, perMmPumped: 1, perMmStress: 15 };

const outcomesAt = (lead) => RAIN_OUTCOMES.find(([upTo]) => lead <= upTo)[1];

// One day of the balance from depletion Dr (mm), FAO-56 eq. 84–85; `refill` brings Dr to 0 before the day's rain.
function day(Dr, x, refill, rainFactor) {
  const start = refill ? 0 : Dr;
  const ks = start > x.RAW ? Math.max(0, (x.TAW - start) / (x.TAW - x.RAW)) : 1;
  const use = x.kc * x.et0;
  const next = Math.min(x.TAW, Math.max(0, start - rainFactor * x.rain + ks * use));
  return { next, stressMm: (1 - ks) * use, stressed: ks < 1 };
}

function stepCost(Dr, x, refill, rainFactor, cost) {
  const r = day(Dr, x, refill, rainFactor);
  const net = refill ? Dr : 0;
  const c = (refill ? cost.perIrrigation + cost.perMmPumped * (net / FIELD_EFF) : 0) + cost.perMmStress * r.stressMm;
  return { ...r, c, net };
}

const bin = (v) => Math.round(v);

// Best expected cost from each depletion (1 mm bins) on each day, and the decision that reaches it.
function solve(days, cost) {
  const n = days.length;
  const maxT = Math.ceil(Math.max(...days.map((x) => x.TAW)));
  // After the last day the crop still needs the water it has used, so every millimetre missing then is owed at pump cost
  // (and a field left below the stress point owes the trip too). Without this, water missing at the end looked free and
  // the plan watered days before the field needed it.
  const last = days[n - 1];
  let V = Array.from({ length: maxT + 1 }, (_, s) => cost.perMmPumped * (s / FIELD_EFF) + (s >= last.RAW ? cost.perIrrigation : 0));
  const act = [];
  for (let t = n - 1; t >= 0; t--) {
    const x = days[t], w = outcomesAt(t + 1);
    const nextV = V, Vt = new Array(maxT + 1).fill(0), At = new Array(maxT + 1).fill(false);
    for (let s = 0; s <= maxT; s++) {
      const q = [false, true].map((refill) => FACTORS.reduce((a, f, k) => {
        const r = stepCost(s, x, refill, f, cost);
        return a + w[k] * (r.c + nextV[Math.min(maxT, bin(r.next))]);
      }, 0));
      // Refill only when it is clearly better (ties wait: water not pumped is water saved).
      At[s] = s > 0.5 && q[1] < q[0] - 1e-9;
      Vt[s] = At[s] ? q[1] : q[0];
    }
    V = Vt; act[t] = At;
  }
  return { V, act, maxT };
}

// Expected totals of a policy over the same rain outcomes, by carrying the probability of each depletion forward.
function score(days, start, decide, cost) {
  const maxT = Math.ceil(Math.max(...days.map((x) => x.TAW)));
  let P = new Map([[bin(start), 1]]);
  const tot = { irrigations: 0, pumpedMm: 0, stressMm: 0, stressDays: 0, cost: 0 };
  days.forEach((x, t) => {
    const w = outcomesAt(t + 1), next = new Map();
    for (const [s, p] of P) {
      const refill = decide(t, s, x);
      FACTORS.forEach((f, k) => {
        const r = stepCost(s, x, refill, f, cost), pk = p * w[k];
        tot.irrigations += refill ? pk : 0;
        tot.pumpedMm += pk * (r.net / FIELD_EFF);
        tot.stressMm += pk * r.stressMm;
        tot.stressDays += r.stressed ? pk : 0;
        tot.cost += pk * r.c;
        const b = Math.min(maxT, bin(r.next));
        next.set(b, (next.get(b) ?? 0) + pk);
      });
    }
    P = next;
  });
  return tot;
}

// fw: the result of fieldWater() in 'balance' mode. Returns null when there is nothing to plan.
export function planIrrigation(fw, { horizon = HORIZON, cost = COST } = {}) {
  if (!fw || fw.mode !== 'balance' || !fw.now) return null;
  const src = (fw.horizon ?? fw.ahead ?? []).slice(0, horizon);
  if (!src.length) return null;
  const days = src.map((a) => ({ d: a.d, rain: a.rain ?? 0, et0: a.et0 ?? 0, kc: a.kc ?? 0, TAW: a.TAW, RAW: a.RAW }));
  const start = fw.now.Dr;
  const { act } = solve(days, cost);
  const best = score(days, start, (t, s) => act[t][s], cost);
  const atRaw = score(days, start, (t, s, x) => s >= x.RAW, cost);
  const weekly = score(days, start, (t) => t % 7 === 0, cost);

  // The plan along the forecast as given (rain arrives as forecast); it is re-made each day from the real soil.
  let Dr = start;
  const path = days.map((x, t) => {
    const refill = act[t][Math.min(act[t].length - 1, bin(Dr))];
    const before = Dr;
    const r = day(Dr, x, refill, 1);
    Dr = r.next;
    return { d: x.d, lead: t + 1, rain: x.rain, before, refill, netMm: refill ? before : 0, grossMm: refill ? before / FIELD_EFF : 0, after: Dr, stressed: r.stressed, RAW: x.RAW, TAW: x.TAW };
  });
  const first = path.find((p) => p.refill) ?? null;
  return {
    days: days.length, start, path, first, best, compare: { atRaw, weekly }, cost, outcomes: RAIN_OUTCOMES,
    savedVsRaw: { pumpedMm: atRaw.pumpedMm - best.pumpedMm, stressMm: atRaw.stressMm - best.stressMm, irrigations: atRaw.irrigations - best.irrigations },
    m3PerMm: fw.area_m2 / 1000,
  };
}

// Urea top-dress rain check: urea on the surface before heavy rain washes off or leaches. Picks, in the next `window`
// forecast days, the days whose own rain plus the next two days' stays under HEAVY_TOPDRESS_MM. [REAL forecast, RULE]
export const HEAVY_TOPDRESS_MM = 20;
export function topdressDays(forecast, { window = 7, limit = HEAVY_TOPDRESS_MM } = {}) {
  if (!forecast?.length) return null;
  const rows = forecast.slice(0, window).map((x, i) => {
    const wet = forecast.slice(i, i + 3).reduce((a, y) => a + (y.rain ?? 0), 0);
    return { d: x.d, lead: i + 1, rain48: wet, ok: wet < limit && (x.rain ?? 0) < 5 };
  });
  return { rows, best: rows.filter((r) => r.ok).sort((a, b) => a.rain48 - b.rain48 || a.lead - b.lead)[0] ?? null, limit };
}

// ───────────────────────── Constrained Boro AWD vs CF RL Optimizer ─────────────────────────
// Reward at step t: R_t = Yield_t - alpha*F_t - beta*I_t - lambda*CH4_t
//   - 15 cm pani-pipe trigger (`AWD_PIPE_THRESHOLD_CM = 15`), refilling to 5 cm standing water
//   - 20–40% irrigation water savings vs Continuous Flooding (CF)
//   - 30–50% CH4 reduction (IPCC 2019 Tier 1 scaling factor 0.55 during AWD cycles)
//   - Strictly disabled during flowering, establishment (<= 15 DAT), saline fields (ec_dsm >= 4), and haor fields.

export const AWD_PIPE_TRIGGER_CM = AWD_PIPE_THRESHOLD_CM; // 15 cm
export const AWD_TARGET_STANDING_CM = AWD_REFILL_STANDING_CM; // 5 cm
export const CF_MIN_STANDING_CM = 2;
export const CF_TARGET_STANDING_CM = 4;
export const BORO_RL_WEIGHTS = { alpha: 0.15, beta: 0.08, lambda: 0.25 };
export const SALINE_AWD_LIMIT_EC = 4;

/**
 * Determine whether day-after-planting `dap` falls in Boro flowering/booting-to-anthesis window,
 * during which AWD drying is strictly prohibited and 2–5 cm standing water must be maintained.
 */
export function isBoroFloweringDay(dap, cropDays = 115) {
  if (dap == null || !Number.isFinite(dap)) return false;
  const scale = cropDays / 115;
  const start = Math.round(65 * scale);
  const end = Math.round(98 * scale);
  return dap >= start && dap <= end;
}

/**
 * Hard safety constraints disabling Boro AWD in favour of Continuous Flooding (CF).
 */
export function checkBoroAwdConstraints({
  soil = null,
  field = null,
  dap = 30,
  cropDays = 115,
  inFlowering = null,
  keepFlooded = null,
} = {}) {
  if (soil?.ec_dsm != null && soil.ec_dsm >= SALINE_AWD_LIMIT_EC) {
    return { allowed: false, reason: 'saline', ec_dsm: soil.ec_dsm };
  }
  if (field?.landform === 'haor') {
    return { allowed: false, reason: 'haor' };
  }
  if (keepFlooded) {
    return { allowed: false, reason: keepFlooded.because ?? 'keep_flooded' };
  }
  if (inFlowering === true || isBoroFloweringDay(dap, cropDays)) {
    return { allowed: false, reason: 'flowering' };
  }
  if (dap != null && dap <= 15) {
    return { allowed: false, reason: 'establishment' };
  }
  return { allowed: true, reason: null };
}

function stepPipeDepth(depthCm, rainMm, etcMm, irrigateToStandingCm = null) {
  // Refill target is -irrigateToStandingCm (e.g. -5 cm standing above surface)
  let d = depthCm;
  let pumpedMm = 0;
  if (irrigateToStandingCm != null) {
    const targetDepth = -irrigateToStandingCm;
    if (d > targetDepth) {
      const aboveGainMm = d > 0 ? Math.abs(targetDepth) * 10 : (d - targetDepth) * 10;
      const poreFillMm = d > 0 ? d * 10 * PADDY_DRAINABLE_POROSITY : 0;
      pumpedMm = Math.max(0, aboveGainMm + poreFillMm);
      d = targetDepth;
    }
  }
  // Daily evapotranspiration + ponded vs unsaturated seepage
  const seepMm = d < 0 ? 3.5 : 1.2;
  const netLossMm = etcMm + seepMm - rainMm;
  let runoffNLoss = 0;
  if (netLossMm > 0) {
    if (d < 0) {
      const stMm = -d * 10;
      d = netLossMm <= stMm ? d + netLossMm / 10 : (netLossMm - stMm) / (10 * PADDY_DRAINABLE_POROSITY);
    } else {
      d += netLossMm / (10 * PADDY_DRAINABLE_POROSITY);
    }
  } else {
    const gainMm = -netLossMm;
    if (d > 0) {
      const poreMm = d * 10 * PADDY_DRAINABLE_POROSITY;
      d = gainMm <= poreMm ? d - gainMm / (10 * PADDY_DRAINABLE_POROSITY) : -(gainMm - poreMm) / 10;
    } else {
      d -= gainMm / 10;
    }
    if (d < -8) {
      // Bund overflow (>8 cm) increases surface nitrogen runoff F_t
      runoffNLoss = (-8 - d) * 0.25;
      d = -8;
    }
  }
  return { nextDepth: Math.max(-8, Math.min(24, Math.round(d))), pumpedMm, runoffNLoss };
}

function boroStepReward({
  prevDepth,
  nextDepth,
  pumpedMm,
  runoffNLoss,
  awdMode,
  awdAllowedDay,
  weights,
  dailyYieldBase,
}) {
  // Yield_t: protected when pipe depth stays <= 15 cm; drops if severely over-dried (> 17 cm)
  const stressPenalty = nextDepth > AWD_PIPE_TRIGGER_CM + 2 ? (nextDepth - (AWD_PIPE_TRIGGER_CM + 2)) * 0.35 : 0;
  const yieldTerm = Math.max(0, dailyYieldBase - stressPenalty);

  // F_t: fertilizer N loss proxy (kg N/ha/day): ponded/overflowing CF has higher surface runoff/volatilization
  const fTerm = (prevDepth < 0 ? 0.75 : 0.45) + runoffNLoss;

  // I_t: irrigation water applied (mm)
  const iTerm = pumpedMm;

  // CH4_t: methane emission (kg CH4/ha/day, IPCC 2019 Tier 1 baseline 0.85 kg/ha/day)
  // Under active AWD cycles: aerated soil (depth > 0) cuts CH4 strongly (~0.42*ef), re-ponded ~0.78*ef -> ~45% avg cut.
  const ch4Factor = awdMode && awdAllowedDay
    ? (nextDepth > 0 ? 0.42 : 0.78)
    : 1.0;
  const ch4Term = CH4.ef * ch4Factor;

  const reward = yieldTerm - weights.alpha * fTerm - weights.beta * iTerm - weights.lambda * ch4Term;
  return { reward, yieldTerm, fTerm, iTerm, ch4Term };
}

function simulateBoroPolicy({ days, startDepth, policyMode, weights, yieldTHa, cropDays }) {
  const dailyYieldBase = (yieldTHa / cropDays) * 100;
  let depth = Math.max(-8, Math.min(24, Math.round(startDepth)));
  let totalReward = 0, yieldSum = 0, fSum = 0, iSum = 0, ch4Sum = 0, irrigations = 0;
  const schedule = [];

  for (let t = 0; t < days.length; t++) {
    const x = days[t];
    const mustFlood = !x.awdAllowed;
    let irrigate = false;
    if (policyMode === 'CF' || mustFlood) {
      // CF keeps 2–5 cm standing water (depth <= -2 cm)
      irrigate = depth > -CF_MIN_STANDING_CM;
    } else {
      // AWD: irrigate when pipe depth reaches 15 cm (or 14 cm if dry day and no heavy rain next 2 days)
      const rainSoon = (days[t]?.rain ?? 0) + (days[t + 1]?.rain ?? 0);
      if (depth >= AWD_PIPE_TRIGGER_CM) irrigate = true;
      else if (x.rlIrrigate && x.rlIrrigate(depth) && rainSoon < 15) irrigate = true;
    }

    const { nextDepth, pumpedMm, runoffNLoss } = stepPipeDepth(
      depth,
      x.rain,
      x.etc,
      irrigate ? (policyMode === 'CF' || mustFlood ? CF_TARGET_STANDING_CM : AWD_TARGET_STANDING_CM) : null,
    );
    if (irrigate && pumpedMm > 0) irrigations++;

    const r = boroStepReward({
      prevDepth: depth,
      nextDepth,
      pumpedMm,
      runoffNLoss,
      awdMode: policyMode === 'AWD',
      awdAllowedDay: x.awdAllowed,
      weights,
      dailyYieldBase,
    });

    totalReward += r.reward;
    yieldSum += r.yieldTerm;
    fSum += r.fTerm;
    iSum += r.iTerm;
    ch4Sum += r.ch4Term;

    schedule.push({
      d: x.d,
      dap: x.dap,
      awdAllowed: x.awdAllowed,
      pipeDepthBeforeCm: depth,
      irrigate,
      pumpedMm: Math.round(pumpedMm * 10) / 10,
      pipeDepthAfterCm: nextDepth,
      reward: Math.round(r.reward * 1000) / 1000,
      ch4KgHa: Math.round(r.ch4Term * 1000) / 1000,
    });
    depth = nextDepth;
  }

  return {
    totalReward: Math.round(totalReward * 100) / 100,
    yieldTerm: Math.round(yieldSum * 100) / 100,
    fertilizerTerm: Math.round(fSum * 100) / 100,
    irrigationTerm: Math.round(iSum * 100) / 100,
    ch4Term: Math.round(ch4Sum * 100) / 100,
    totalWaterMm: Math.round(iSum * 10) / 10,
    totalCh4KgHa: Math.round(ch4Sum * 100) / 100,
    irrigations,
    schedule,
  };
}

/**
 * Constrained Boro AWD vs Continuous Flooding (CF) RL optimizer using Bellman backward induction
 * with reward R_t = Yield_t - alpha*F_t - beta*I_t - lambda*CH4_t.
 * Enforces the 15 cm pani-pipe rule and strictly disables AWD at flowering, establishment,
 * on saline fields (`ec_dsm >= 4`), and on haor fields.
 */
export function optimizeBoroAwd({
  forecast = [],
  soil = null,
  field = null,
  plantT = null,
  today = null,
  dap = 30,
  cropDays = 115,
  horizonDays = 30,
  initialPipeDepthCm = 0,
  weights = BORO_RL_WEIGHTS,
  yieldTHa = 5.29,
  inFlowering = null,
  keepFlooded = null,
} = {}) {
  const startDap = plantT != null && today != null ? Math.max(0, daysBetween(plantT, today)) : dap;
  // Field-wide / explicit-flag constraints block AWD across the entire horizon;
  // growth-stage constraints (establishment <= 15 DAT, flowering 65–98 DAT) are enforced per day.
  const fieldConstraint = checkBoroAwdConstraints({
    soil,
    field,
    dap: 30, // neutral vegetative day so only saline/haor/keepFlooded/inFlowering trigger here
    cropDays,
    inFlowering,
    keepFlooded,
  });

  // Build daily horizon from forecast (or dry Boro vegetative default if caller passes horizonDays without forecast)
  const src = Array.isArray(forecast) && forecast.length
    ? forecast
    : Array.from({ length: horizonDays }, (_, i) => ({
        d: `day-${i + 1}`,
        rain: 0,
        et0: 4.2,
      }));

  const days = src.map((x, idx) => {
    const dAt = startDap + idx;
    const dayC = checkBoroAwdConstraints({
      soil,
      field,
      dap: dAt,
      cropDays,
      inFlowering,
      keepFlooded,
    });
    const etc = kcOn('boro', Math.max(0, Math.min(cropDays, dAt)), cropDays) * (x.et0 ?? 4.2);
    return {
      d: x.d ?? `day-${idx + 1}`,
      dap: dAt,
      rain: x.rain ?? 0,
      etc,
      awdAllowed: dayC.allowed,
      constraintReason: dayC.reason,
    };
  });

  // Bellman backward induction over discrete pipe depths [-8..24] cm (offset +8 -> index 0..32)
  const MIN_D = -8;
  const MAX_D = 24;
  const N_STATES = MAX_D - MIN_D + 1;
  const dailyYieldBase = (yieldTHa / cropDays) * 100;
  let V = new Array(N_STATES).fill(0);
  const policyTable = [];

  for (let t = days.length - 1; t >= 0; t--) {
    const x = days[t];
    const nextV = V;
    const Vt = new Array(N_STATES).fill(0);
    const At = new Array(N_STATES).fill(false);

    for (let s = 0; s < N_STATES; s++) {
      const depth = s + MIN_D;
      const mustFlood = !x.awdAllowed;

      const evalAction = (irrigate) => {
        const { nextDepth, pumpedMm, runoffNLoss } = stepPipeDepth(
          depth,
          x.rain,
          x.etc,
          irrigate ? (mustFlood ? CF_TARGET_STANDING_CM : AWD_TARGET_STANDING_CM) : null,
        );
        const r = boroStepReward({
          prevDepth: depth,
          nextDepth,
          pumpedMm,
          runoffNLoss,
          awdMode: x.awdAllowed,
          awdAllowedDay: x.awdAllowed,
          weights,
          dailyYieldBase,
        });
        return r.reward + nextV[nextDepth - MIN_D];
      };

      if (mustFlood) {
        const irrigate = depth > -CF_MIN_STANDING_CM;
        At[s] = irrigate;
        Vt[s] = evalAction(irrigate);
      } else if (depth >= AWD_PIPE_TRIGGER_CM) {
        // Hard 15 cm pani-pipe rule: irrigate at >= 15 cm below soil surface
        At[s] = true;
        Vt[s] = evalAction(true);
      } else {
        const qWait = evalAction(false);
        const qIrr = evalAction(true);
        // Only irrigate before 15 cm if RL strictly benefits (and depth >= 12 cm to respect AWD cycles)
        At[s] = depth >= 12 && qIrr > qWait + 1e-6;
        Vt[s] = At[s] ? qIrr : qWait;
      }
    }
    V = Vt;
    policyTable[t] = At;
  }

  days.forEach((x, t) => {
    x.rlIrrigate = (d) => policyTable[t][Math.max(0, Math.min(N_STATES - 1, Math.round(d) - MIN_D))];
  });

  const anyAwdAllowed = days.some((d) => d.awdAllowed);
  const awdEnabled = fieldConstraint.allowed && anyAwdAllowed;
  const disabledReason = !fieldConstraint.allowed
    ? fieldConstraint.reason
    : (!anyAwdAllowed ? (days[0]?.constraintReason ?? 'constrained_window') : null);

  const cf = simulateBoroPolicy({
    days,
    startDepth: initialPipeDepthCm,
    policyMode: 'CF',
    weights,
    yieldTHa,
    cropDays,
  });

  const awd = awdEnabled
    ? simulateBoroPolicy({
        days,
        startDepth: initialPipeDepthCm,
        policyMode: 'AWD',
        weights,
        yieldTHa,
        cropDays,
      })
    : cf;

  const waterSavedMm = Math.max(0, Math.round((cf.totalWaterMm - awd.totalWaterMm) * 10) / 10);
  const waterSavedPct = cf.totalWaterMm > 0
    ? Math.round((waterSavedMm / cf.totalWaterMm) * 1000) / 10
    : 0;
  const ch4CutKgHa = Math.max(0, Math.round((cf.totalCh4KgHa - awd.totalCh4KgHa) * 100) / 100);
  const ch4CutPct = cf.totalCh4KgHa > 0
    ? Math.round((ch4CutKgHa / cf.totalCh4KgHa) * 1000) / 10
    : 0;

  const recommended = awdEnabled && awd.totalReward >= cf.totalReward ? awd : cf;
  const nextIrr = recommended.schedule.find((s) => s.irrigate) ?? null;

  return {
    policy: awdEnabled ? 'AWD' : 'CF',
    awdEnabled,
    disabledReason,
    rewardFormula: 'R_t = Yield_t - alpha*F_t - beta*I_t - lambda*CH4_t',
    weights,
    pipeRuleCm: AWD_PIPE_TRIGGER_CM,
    targetStandingCm: AWD_TARGET_STANDING_CM,
    days: days.length,
    awd,
    cf,
    comparison: {
      waterSavedMm,
      waterSavedPct,
      ch4CutKgHa,
      ch4CutPct,
      rewardGain: Math.round((awd.totalReward - cf.totalReward) * 100) / 100,
    },
    nextIrrigation: nextIrr
      ? { d: nextIrr.d, dap: nextIrr.dap, triggerCm: AWD_PIPE_TRIGGER_CM, targetStandingCm: AWD_TARGET_STANDING_CM }
      : null,
    tags: ['MODEL', 'RULE'],
  };
}
