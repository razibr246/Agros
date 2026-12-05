// Chokh Pre-Wilting Vision Engine: computes Leaf Rolling Index (LRI) from widest vs narrowed leaf blade widths
// and gates early reversible pre-wilting alerts against atmospheric vapour-pressure deficit (VPD >= 1.5 kPa) and
// daytime heat cues before irreversible wilting occurs. [RULE + MODEL]
// Pure functions only — no React or network calls.

export const LRI_ELEVATED_PCT = 15;
export const LRI_MODERATE_PCT = 25;
export const LRI_SEVERE_PCT = 40;
export const VPD_PREWILT_KPA = 1.5;
export const DAYTIME_HEAT_C = 30;

/**
 * Compute saturation vapour pressure and VPD (kPa) from air temperature (°C) and relative humidity (%).
 * Deterministic Magnus-Tetens formula matching FAO-56 Eq. 11–14.
 */
export function computeVpdKpa(tempC, rhPct) {
  if (!Number.isFinite(tempC) || !Number.isFinite(rhPct)) return null;
  const rh = Math.max(0, Math.min(100, rhPct));
  const es = 0.6108 * Math.exp((17.27 * tempC) / (tempC + 237.3));
  const vpd = es * (1 - rh / 100);
  return Math.round(vpd * 1000) / 1000;
}

/**
 * Compute Leaf Rolling Index (LRI, %) from fully expanded leaf width `lwMm` and rolled/narrowed width `lnMm`.
 * Formula: LRI = ((lwMm - lnMm) / lwMm) * 100.
 */
export function computeLeafRollingIndex({ lwMm, lnMm } = {}) {
  if (!Number.isFinite(lwMm) || !Number.isFinite(lnMm) || lwMm <= 0 || lnMm < 0) {
    return { valid: false, lri: null, rawLri: null };
  }
  const rawLri = ((lwMm - lnMm) / lwMm) * 100;
  const clamped = Math.max(0, Math.min(100, rawLri));
  return {
    valid: true,
    lri: Math.round(clamped * 100) / 100,
    rawLri: Math.round(rawLri * 100) / 100,
  };
}

/**
 * Assess early reversible pre-wilting risk from leaf rolling (LRI), VPD (kPa), and daytime heat cues.
 * Triggers `alert: true` only when:
 *   1. LRI is elevated (`>= lriThreshold`, default 15%),
 *   2. atmospheric demand is high (`vpdKpa >= 1.5`), and
 *   3. daytime heat cues hold (`isDay === true` and `daytimeTempC >= heatThresholdC`, default 30 °C).
 */
export function assessPreWilting({
  lwMm,
  lnMm,
  vpdKpa = null,
  tempC = null,
  rhPct = null,
  daytimeTempC = null,
  isDay = true,
  lriThreshold = LRI_ELEVATED_PCT,
  vpdThreshold = VPD_PREWILT_KPA,
  heatThresholdC = DAYTIME_HEAT_C,
} = {}) {
  const { valid, lri, rawLri } = computeLeafRollingIndex({ lwMm, lnMm });
  const resolvedTempC = Number.isFinite(daytimeTempC) ? daytimeTempC : (Number.isFinite(tempC) ? tempC : null);
  const resolvedVpd = Number.isFinite(vpdKpa)
    ? Math.round(vpdKpa * 1000) / 1000
    : (resolvedTempC != null && Number.isFinite(rhPct) ? computeVpdKpa(resolvedTempC, rhPct) : null);

  if (!valid) {
    return {
      valid: false,
      alert: false,
      reversible: null,
      earlyReversible: false,
      severity: 'invalid',
      lri: null,
      rawLri: null,
      vpdKpa: resolvedVpd,
      daytimeTempC: resolvedTempC,
      isDay: isDay !== false,
      gates: { lriElevated: false, vpdHigh: false, daytimeHeatCue: false },
      tags: ['RULE'],
      summary: {
        bn: 'পাতার প্রস্থের সঠিক মাপ (মিমি) না থাকায় প্রাথমিক ঢলে পড়া যাচাই করা যায়নি।',
        en: 'Valid leaf width measurements (mm) are required to compute Leaf Rolling Index.',
      },
      actions_now: [],
    };
  }

  const dayFlag = isDay === true;
  const lriElevated = lri >= lriThreshold;
  const vpdHigh = resolvedVpd != null && resolvedVpd >= vpdThreshold;
  const daytimeHeatCue = dayFlag && resolvedTempC != null && resolvedTempC >= heatThresholdC;

  const alert = lriElevated && vpdHigh && daytimeHeatCue;
  const reversible = lri < LRI_SEVERE_PCT;
  const earlyReversible = alert && reversible;
  const severity = !alert
    ? (lriElevated ? 'watch_rolling' : 'normal')
    : lri >= LRI_SEVERE_PCT
      ? 'high'
      : lri >= LRI_MODERATE_PCT
        ? 'medium'
        : 'early';

  const summary = alert
    ? earlyReversible
      ? {
          bn: `প্রাথমিক (ফিরিয়ে আনা সম্ভব) ঢলে পড়ার সতর্কতা: পাতা মোড়ানো সূচক LRI ${lri}% (≥ ${lriThreshold}%), VPD ${resolvedVpd} kPa এবং দিনের তাপ ${resolvedTempC}°C। স্থায়ী ঢলে পড়ার আগেই বিকেলে হালকা সেচ ও ছায়ার ব্যবস্থা করুন।`,
          en: `Early reversible pre-wilting alert: LRI is ${lri}% (≥ ${lriThreshold}%), VPD ${resolvedVpd} kPa (≥ ${vpdThreshold}), with ${resolvedTempC} °C daytime heat. Intervene now before permanent wilting.`,
        }
      : {
          bn: `তীব্র পাতা মোড়ানো সতর্কতা: LRI ${lri}%, VPD ${resolvedVpd} kPa, তাপ ${resolvedTempC}°C। দ্রুত সেচ ও চাপ কমানোর ব্যবস্থা নিন।`,
          en: `Severe leaf-rolling water-stress alert: LRI ${lri}%, VPD ${resolvedVpd} kPa, daytime ${resolvedTempC} °C. Irrigate promptly to prevent permanent wilt.`,
        }
    : lriElevated && !dayFlag
      ? {
          bn: `রাতের বেলায় পাতা কিছুটা মোড়ানো (LRI ${lri}%) দেখা যাচ্ছে, তবে দিনের উচ্চ VPD ও তাপের শর্ত না থাকায় তাৎক্ষণিক তাপ-টান সতর্কতা দেওয়া হয়নি। সকালে জমি পরীক্ষা করুন।`,
          en: `Leaf rolling (LRI ${lri}%) noted outside daytime heat hours; pre-wilting daytime VPD alert is not triggered. Re-check soil moisture at morning.`,
        }
      : lriElevated
        ? {
            bn: `পাতা মোড়ানো সূচক LRI ${lri}%, তবে VPD (${resolvedVpd ?? '—'} kPa) বা দিনের তাপ (${resolvedTempC ?? '—'}°C) সীমার নিচে। মাটির রস দেখে নিন।`,
            en: `LRI is ${lri}%, but VPD (${resolvedVpd ?? '—'} kPa) or daytime heat (${resolvedTempC ?? '—'} °C) is below the pre-wilting trigger.`,
          }
        : {
            bn: `পাতা স্বাভাবিক আছে (LRI ${lri}% < ${lriThreshold}%)। প্রাথমিক ঢলে পড়ার লক্ষণ নেই।`,
            en: `Leaf posture is normal (LRI ${lri}% < ${lriThreshold}%). No early pre-wilting alert.`,
          };

  const actions_now = alert
    ? [
        {
          bn: 'দুপুরের কড়া রোদ কমলে বিকেলে বা সন্ধ্যায় হালকা সেচ দিন, যাতে শিকড়ে পানি দ্রুত পৌঁছায়।',
          en: 'Apply light irrigation in late afternoon or evening so roots rehydrate without midday evaporation shock.',
        },
        {
          bn: 'মাটির রস ধরে রাখতে গোড়ায় খড় বা কচুরিপানার মাল্চিং দিন এবং দুপুরে কোনো স্প্রে করবেন না।',
          en: 'Mulch around the base to cut soil evaporation and avoid any midday chemical or foliar spray.',
        },
        {
          bn: 'পরদিন সকালে পাতা আবার খুলেছে কি না (রিভার্সিবল কি না) দেখে নিন; না খুললে কৃষি কর্মকর্তাকে জানান।',
          en: 'Check next morning whether leaves unroll (reversible); if rolling persists at dawn, notify your SAAO.',
        },
      ]
    : [
        {
          bn: 'সকাল ও দুপুরের পাতার অবস্থা তুলনা করে মাটির আর্দ্রতা নজরে রাখুন।',
          en: 'Keep checking soil moisture and compare morning vs midday leaf posture.',
        },
      ];

  return {
    valid: true,
    alert,
    reversible,
    earlyReversible,
    severity,
    lri,
    rawLri,
    vpdKpa: resolvedVpd,
    daytimeTempC: resolvedTempC,
    isDay: dayFlag,
    thresholds: { lriThreshold, vpdThreshold, heatThresholdC },
    gates: { lriElevated, vpdHigh, daytimeHeatCue },
    tags: ['RULE', 'MODEL'],
    summary,
    actions_now,
  };
}
