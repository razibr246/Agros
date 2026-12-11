// Parametric Insurance Risk & Basis-Risk Verification API ($0.80 / insured farmer / yr):
//   - Cohort ARR & basis-risk reduction calculator (PROJECTION / ASSUMPTION)
//   - 10m Sentinel-1 SAR + Sentinel-2 optical plot-level basis-risk verifier (RULE / SIMULATED)
//   - Simulated mobile-wallet (bKash/Nagad/Rocket) payout preview (SIMULATED — never a real disbursement)
//
// Pure, deterministic, no React, no network.

export const INSURANCE_API_PRICE_USD = 0.80;
export const DEFAULT_BASIS_RISK_THRESHOLD = 0.20;
export const TRIGGER_TYPES = ['flood', 'drought', 'heat', 'salinity'];

const round2 = (v) => Math.round(v * 100) / 100;
const clamp01 = (v) => Math.min(1, Math.max(0, Number(v) || 0));

/**
 * Calculate cohort economics for the Parametric Insurance Risk & Basis-Risk Verification API.
 */
export function calculateInsuranceApiCohort({
  insuredFarmers = 25000,
  pricePerInsuredUsd = INSURANCE_API_PRICE_USD,
  premiumPerFarmerBdt = 450,
  sumInsuredBdt = 12000,
  historicalBasisErrorRate = 0.22,
  postVerificationErrorRate = 0.06,
  bdtPerUsd = 120,
} = {}) {
  const safeFarmers = Math.max(0, Math.round(Number(insuredFarmers) || 0));
  const safePrice = Math.max(0, Number(pricePerInsuredUsd) || 0);
  const safePremium = Math.max(0, Number(premiumPerFarmerBdt) || 0);
  const safeSum = Math.max(0, Number(sumInsuredBdt) || 0);

  const apiArrUsd = round2(safeFarmers * safePrice);
  const apiArrBdt = Math.round(apiArrUsd * bdtPerUsd);
  const grossPremiumPoolBdt = Math.round(safeFarmers * safePremium);
  const apiShareOfPremiumPct = grossPremiumPoolBdt > 0
    ? round2((apiArrBdt / grossPremiumPoolBdt) * 100)
    : 0;
  const errorReductionPts = round2(Math.max(0, historicalBasisErrorRate - postVerificationErrorRate) * 100);
  const preventedMisallocationBdt = Math.round(
    safeFarmers * safeSum * 0.15 * Math.max(0, historicalBasisErrorRate - postVerificationErrorRate),
  );

  return {
    buyerId: 'parametric_insurance',
    insuredFarmers: safeFarmers,
    pricePerInsuredUsd: safePrice,
    apiArrUsd,
    apiArrBdt,
    grossPremiumPoolBdt,
    apiShareOfPremiumPct,
    errorReductionPts,
    preventedMisallocationBdt,
    provenance: 'PROJECTION',
    tags: ['PROJECTION', 'ASSUMPTION'],
  };
}

/**
 * Verify coarse weather-index trigger against 10m Sentinel-1 SAR + Sentinel-2 optical plot evidence.
 * Detects negative basis risk (plot damaged, coarse index missed) and positive basis risk (index fired, plot intact).
 */
export function verifyBasisRisk({
  plotId = 'plot-unknown',
  triggerType = 'flood',
  weatherTriggerFired = false,
  sarFloodFrac10m = null,
  s2NdwiMean = null,
  s2NdviDrop = null,
  s2CloudPct = 0,
  threshold = DEFAULT_BASIS_RISK_THRESHOLD,
} = {}) {
  const safeType = TRIGGER_TYPES.includes(triggerType) ? triggerType : 'flood';
  const cloudBlocked = s2CloudPct > 40 || (s2NdwiMean == null && s2NdviDrop == null);
  const hasSar = sarFloodFrac10m != null && Number.isFinite(Number(sarFloodFrac10m));

  if (!hasSar && cloudBlocked) {
    return {
      plotId,
      triggerType: safeType,
      weatherTriggerFired: Boolean(weatherTriggerFired),
      verificationSource: 'INSUFFICIENT_EO',
      plotDamageScore: null,
      basisRiskType: 'inconclusive',
      basisRiskScore: 1,
      requiresHumanAudit: true,
      recommendedPayoutFactor: weatherTriggerFired ? 0.5 : 0,
      reasons: ['EO_CLOUD_AND_NO_SAR'],
      provenance: 'RULE',
      tags: ['RULE', 'SIMULATED'],
    };
  }

  let plotDamageScore = 0;
  if (safeType === 'flood') {
    const sarComp = hasSar ? clamp01(sarFloodFrac10m) : 0;
    const ndwiComp = !cloudBlocked && s2NdwiMean != null ? clamp01((Number(s2NdwiMean) + 0.1) / 0.6) : sarComp;
    plotDamageScore = cloudBlocked ? sarComp : round2(0.70 * sarComp + 0.30 * ndwiComp);
  } else {
    const ndviLoss = !cloudBlocked && s2NdviDrop != null ? clamp01(Number(s2NdviDrop) / 0.35) : 0;
    const dryNdwi = !cloudBlocked && s2NdwiMean != null ? clamp01((0.15 - Number(s2NdwiMean)) / 0.45) : ndviLoss;
    const sarDrySignal = hasSar ? clamp01(1 - Number(sarFloodFrac10m)) * 0.5 : 0;
    plotDamageScore = cloudBlocked ? round2(sarDrySignal) : round2(0.60 * ndviLoss + 0.40 * dryNdwi);
  }

  const indexSignal = weatherTriggerFired ? 1 : 0;
  const mismatch = round2(Math.abs(indexSignal - plotDamageScore));
  let basisRiskType = 'none';
  if (!weatherTriggerFired && plotDamageScore >= 0.45) {
    basisRiskType = 'negative_basis_risk';
  } else if (weatherTriggerFired && plotDamageScore <= 0.20) {
    basisRiskType = 'positive_basis_risk';
  }

  const requiresHumanAudit = basisRiskType !== 'none' || mismatch > threshold;
  const recommendedPayoutFactor = basisRiskType === 'negative_basis_risk'
    ? round2(plotDamageScore)
    : basisRiskType === 'positive_basis_risk'
      ? 0.25 // held pending Art. 14 / claims adjuster review
      : weatherTriggerFired
        ? round2(Math.max(0.5, plotDamageScore))
        : 0;

  return {
    plotId,
    triggerType: safeType,
    weatherTriggerFired: Boolean(weatherTriggerFired),
    verificationSource: cloudBlocked ? 'S1_SAR_CLOUD_PROOF' : hasSar ? 'S1_S2_10M_FUSED' : 'S2_10M_OPTICAL',
    plotDamageScore: round2(plotDamageScore),
    basisRiskType,
    basisRiskScore: mismatch,
    requiresHumanAudit,
    recommendedPayoutFactor,
    reasons: requiresHumanAudit ? [`BASIS_RISK_${basisRiskType.toUpperCase()}`] : [],
    provenance: 'SIMULATED',
    tags: ['SIMULATED', 'RULE'],
  };
}

/**
 * Build a simulated mobile-wallet (bKash / Nagad / Rocket) parametric payout preview.
 * Always marked isSimulated: true and requires human sign-off if basis risk was flagged.
 */
export function previewMobileWalletPayout({
  farmerId = 'farmer-demo',
  walletProvider = 'bKash',
  phoneMasked = '017**-***000',
  sumInsuredBdt = 12000,
  payoutFactor = 0,
  basisRiskCheck = null,
  triggerType = 'flood',
} = {}) {
  const safeSum = Math.max(0, Number(sumInsuredBdt) || 0);
  const safeFactor = clamp01(payoutFactor);
  const grossPayoutBdt = Math.round(safeSum * safeFactor);
  const feeBdt = 0; // insurer-borne disbursement fee assumption in preview
  const netDisbursementBdt = Math.max(0, grossPayoutBdt - feeBdt);
  const humanSignoffRequired = Boolean(basisRiskCheck?.requiresHumanAudit) || grossPayoutBdt > 0;

  return {
    farmerId,
    walletProvider,
    phoneMasked,
    triggerType,
    sumInsuredBdt: safeSum,
    payoutFactor: round2(safeFactor),
    grossPayoutBdt,
    feeBdt,
    netDisbursementBdt,
    basisRiskType: basisRiskCheck?.basisRiskType ?? 'none',
    humanSignoffRequired,
    status: grossPayoutBdt > 0 ? 'SIMULATED_PAYOUT_PREVIEW' : 'NO_TRIGGER',
    isSimulated: true,
    notice: {
      bn: 'সিমুলেটেড মোবাইল-ওয়ালেট পেআউট প্রিভিউ — কোনো আসল টাকা পাঠানো হয়নি; বিমা অফিসারের অনুমোদন প্রয়োজন।',
      en: 'Simulated mobile-wallet payout preview — no real money transferred; insurer human sign-off required.',
    },
    provenance: 'SIMULATED',
    tags: ['SIMULATED', 'ASSUMPTION'],
  };
}
