// Institutional buyers & Digital Public Infrastructure (DPI) calculators for Agros:
//   1. B2B2C Embedded Climate-Agronomy SaaS ($1.50 / farmer / yr cohort model)
//   2. Parametric Insurance Risk & Basis-Risk Verification API (parametricInsurance.js, $0.80 / insured farmer / yr)
//   3. Verra VM0051 AWD dMRV Carbon Ledger (verraDmrv.js, 60% farmer bKash / 25% aggregator / 15% Agros)
//   4. DAE SAAO DPI (Department of Agricultural Extension public capacity & Art. 14 human-oversight model)
//
// Pure, deterministic, no React. Every projection and parameter assumption is tagged PROJECTION / ASSUMPTION.

export const SAAS_PRICE_PER_FARMER_USD = 1.50;
export const BDT_PER_USD = 120;

export const INSTITUTIONAL_BUYERS = [
  {
    id: 'b2b2c_saas',
    name: { bn: 'B2B2C জলবায়ু-কৃষি SaaS', en: 'B2B2C Embedded Climate-Agronomy SaaS' },
    buyers: { bn: 'এমএফআই, সমবায় ও কৃষি-উপকরণ প্রতিষ্ঠান', en: 'MFIs, cooperatives & agri-input partners' },
    unitPriceUsd: 1.50,
    unitLabel: { bn: 'প্রতি কৃষক / বছর', en: 'per farmer / year' },
    provenance: 'PROJECTION',
    tags: ['PROJECTION', 'ASSUMPTION'],
  },
  {
    id: 'parametric_insurance',
    name: { bn: 'প্যারামেট্রিক বিমা বেসিস-রিস্ক API', en: 'Parametric Insurance Basis-Risk API' },
    buyers: { bn: 'সাধারণ বিমা ও মাইক্রো-ইন্স্যুরেন্স সংস্থা', en: 'Insurers & micro-insurance providers' },
    unitPriceUsd: 0.80,
    unitLabel: { bn: 'প্রতি বিমাকৃত কৃষক / বছর', en: 'per insured farmer / year' },
    provenance: 'PROJECTION',
    tags: ['PROJECTION', 'ASSUMPTION'],
  },
  {
    id: 'verra_dmrv',
    name: { bn: 'Verra VM0051 AWD কার্বন dMRV', en: 'Verra VM0051 AWD Carbon dMRV Ledger' },
    buyers: { bn: 'কার্বন অ্যাগ্রিগেটর ও স্বেচ্ছাসেবী কার্বন ক্রেতা', en: 'Carbon aggregators & VCM buyers' },
    split: { farmer: 0.60, aggregator: 0.25, agros: 0.15 },
    unitLabel: { bn: '৬০% কৃষক / ২৫% অ্যাগ্রিগেটর / ১৫% এগ্রস', en: '60% farmer bKash / 25% aggregator / 15% Agros' },
    provenance: 'PROJECTION',
    tags: ['PROJECTION', 'ASSUMPTION'],
  },
  {
    id: 'dae_dpi',
    name: { bn: 'DAE SAAO ডিজিটাল পাবলিক অবকাঠামো (DPI)', en: 'DAE SAAO Digital Public Infrastructure (DPI)' },
    buyers: { bn: 'উপজেলা ও ব্লক পর্যায়ের কৃষি সম্প্রসারণ কর্মকর্তা', en: 'Upazila & block extension officers (DAE)' },
    unitPriceUsd: 0,
    unitLabel: { bn: 'জনস্বার্থ DPI ও Art. 14 মানব-তদারকি', en: 'Public-good DPI with Art. 14 human oversight' },
    provenance: 'ASSUMPTION',
    tags: ['ASSUMPTION', 'PROJECTION'],
  },
];

const round2 = (v) => Math.round(v * 100) / 100;

/**
 * Calculate B2B2C Embedded Climate-Agronomy SaaS cohort economics ($1.50/farmer/yr default).
 */
export function calculateSaasCohort({
  farmers = 10000,
  pricePerFarmerUsd = SAAS_PRICE_PER_FARMER_USD,
  partnerName = 'Cooperative / MFI Partner',
  activeRate = 0.85,
  annualRetention = 0.90,
  tierDiscountPct = 0,
  bdtPerUsd = BDT_PER_USD,
} = {}) {
  const safeFarmers = Math.max(0, Math.round(Number(farmers) || 0));
  const safePrice = Math.max(0, Number(pricePerFarmerUsd) || 0);
  const safeActive = Math.min(1, Math.max(0, Number(activeRate) || 0));
  const safeRetention = Math.min(1, Math.max(0, Number(annualRetention) || 0));
  const safeDiscount = Math.min(50, Math.max(0, Number(tierDiscountPct) || 0));

  const effectiveUnitPriceUsd = round2(safePrice * (1 - safeDiscount / 100));
  const grossArrUsd = round2(safeFarmers * safePrice);
  const netArrUsd = round2(safeFarmers * effectiveUnitPriceUsd);
  const netArrBdt = Math.round(netArrUsd * bdtPerUsd);
  const monthlyRecurringUsd = round2(netArrUsd / 12);
  const effectiveActiveFarmers = Math.round(safeFarmers * safeActive);
  const retainedYear2Farmers = Math.round(safeFarmers * safeRetention);
  const year2ProjectedArrUsd = round2(retainedYear2Farmers * effectiveUnitPriceUsd);

  return {
    buyerId: 'b2b2c_saas',
    partnerName,
    enrolledFarmers: safeFarmers,
    effectiveActiveFarmers,
    retainedYear2Farmers,
    listPriceUsd: safePrice,
    tierDiscountPct: safeDiscount,
    effectiveUnitPriceUsd,
    grossArrUsd,
    netArrUsd,
    netArrBdt,
    monthlyRecurringUsd,
    year2ProjectedArrUsd,
    bdtPerUsd,
    provenance: 'PROJECTION',
    tags: ['PROJECTION', 'ASSUMPTION'],
    assumptions: [
      `List SaaS price $${safePrice.toFixed(2)}/farmer/yr`,
      `Active engagement rate ${Math.round(safeActive * 100)}%`,
      `Annual cohort retention ${Math.round(safeRetention * 100)}%`,
      `FX rate ${bdtPerUsd} BDT/USD`,
    ],
  };
}

/**
 * Model DAE SAAO Digital Public Infrastructure (DPI) triage capacity and EU AI Act Art. 14 oversight load.
 */
export function daeDpiCapacity({
  saaoCount = 30,
  farmersPerSaao = 1200,
  triagedDailyPerSaao = 18,
  manualMinutesPerCase = 22,
  assistedMinutesPerCase = 4,
  oversightReviewShare = 0.25,
  workDaysPerMonth = 22,
} = {}) {
  const safeSaao = Math.max(0, Math.round(Number(saaoCount) || 0));
  const safeFarmersPer = Math.max(0, Math.round(Number(farmersPerSaao) || 0));
  const safeDaily = Math.max(0, Number(triagedDailyPerSaao) || 0);
  const safeManualMin = Math.max(1, Number(manualMinutesPerCase) || 1);
  const safeAssistedMin = Math.max(0.5, Number(assistedMinutesPerCase) || 0.5);
  const safeOversight = Math.min(1, Math.max(0, Number(oversightReviewShare) || 0));
  const safeDays = Math.max(1, Math.round(Number(workDaysPerMonth) || 22));

  const totalAssignedFarmers = safeSaao * safeFarmersPer;
  const monthlyCasesTriaged = Math.round(safeSaao * safeDaily * safeDays);
  const minutesSavedPerCase = Math.max(0, safeManualMin - safeAssistedMin);
  const hoursSavedPerMonth = round2((monthlyCasesTriaged * minutesSavedPerCase) / 60);
  const fteHoursPerMonth = 160;
  const fteEquivalentSaved = round2(hoursSavedPerMonth / fteHoursPerMonth);
  const humanOversightCases = Math.round(monthlyCasesTriaged * safeOversight);
  const oversightHoursRequired = round2((humanOversightCases * safeAssistedMin) / 60);
  const netHoursFreedForFieldVisits = round2(Math.max(0, hoursSavedPerMonth - oversightHoursRequired));

  return {
    buyerId: 'dae_dpi',
    saaoCount: safeSaao,
    farmersPerSaao: safeFarmersPer,
    totalAssignedFarmers,
    monthlyCasesTriaged,
    minutesSavedPerCase: round2(minutesSavedPerCase),
    hoursSavedPerMonth,
    humanOversightCases,
    oversightHoursRequired,
    netHoursFreedForFieldVisits,
    fteEquivalentSaved,
    art14HumanInTheLoop: true,
    provenance: 'ASSUMPTION',
    tags: ['ASSUMPTION', 'PROJECTION'],
  };
}

/**
 * Roll up projected institutional portfolio ARR across SaaS, Insurance API, Carbon dMRV, and DAE DPI reach.
 */
export function aggregateInstitutionalPortfolio({
  saasCohort,
  insuranceCohort,
  dmrvIssuance,
  dpiModel,
} = {}) {
  const saasUsd = saasCohort?.netArrUsd ?? 0;
  const insuranceUsd = insuranceCohort?.apiArrUsd ?? 0;
  const agrosCarbonUsd = dmrvIssuance?.split?.agrosUsd ?? 0;
  const farmerCarbonUsd = dmrvIssuance?.split?.farmerUsd ?? 0;
  const totalAgrosArrUsd = round2(saasUsd + insuranceUsd + agrosCarbonUsd);

  return {
    streams: {
      b2b2cSaasUsd: round2(saasUsd),
      parametricInsuranceApiUsd: round2(insuranceUsd),
      agrosDmrvShareUsd: round2(agrosCarbonUsd),
      farmerDmrvDirectUsd: round2(farmerCarbonUsd),
    },
    totalAgrosArrUsd,
    dpiFarmersCovered: dpiModel?.totalAssignedFarmers ?? 0,
    provenance: 'PROJECTION',
    tags: ['PROJECTION', 'ASSUMPTION'],
  };
}
