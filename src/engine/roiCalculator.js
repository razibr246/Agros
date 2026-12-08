// Pure deterministic calculator for Farmer Economic Impact:
// 1) Boro AWD (Alternate Wetting and Drying) irrigation economics
// 2) Crop calendar & sowing-window risk-reduction sensitivity
// All outputs expose exact inputs, formulas, and modeled-estimate disclaimers.

export const BIGHA_TO_ACRE = 0.33;

export const AWD_DEFAULTS = {
  areaBigha: 3,
  pumpType: 'diesel', // 'diesel' | 'electric'
  irrigationsConventional: 18,
  awdReductionPct: 28, // BRRI field-trial range typically 20–30%
  dieselLitresPerIrrigationPerBigha: 3.5,
  dieselPriceBdtPerLitre: 109,
  electricCostPerIrrigationPerBigha: 240,
  waterAndLaborPerIrrigationPerBigha: 120,
};

export const SOWING_CROPS = {
  boro: {
    id: 'boro',
    bn: 'বোরো ধান',
    en: 'Boro Rice',
    windowBn: '১৫ নভেম্বর – ১৫ ডিসেম্বর',
    windowEn: '15 Nov – 15 Dec',
    baselineMaundPerBigha: 22,
    pricePerMaundBdt: 1280,
    maxDelayRiskPct: 12,
    riskNoteBn: 'দেরিতে রোপণ করলে এপ্রিলের তাপপ্রবাহ ও আগাম বন্যার ঝুঁকি বাড়ে।',
    riskNoteEn: 'Delayed transplanting increases exposure to April heatwaves and early flash floods.',
  },
  wheat: {
    id: 'wheat',
    bn: 'গম',
    en: 'Wheat',
    windowBn: '১৫ – ৩০ নভেম্বর',
    windowEn: '15 – 30 Nov',
    baselineMaundPerBigha: 13,
    pricePerMaundBdt: 1450,
    maxDelayRiskPct: 18,
    riskNoteBn: '৩০ নভেম্বরের পর প্রতি সপ্তাহ দেরিতে ফাল্গুনের গরম বাতাসে দানা পুষ্ট হওয়া কমে।',
    riskNoteEn: 'Sowing after 30 Nov exposes grain filling to terminal heat stress in late Feb/Mar.',
  },
  mustard: {
    id: 'mustard',
    bn: 'সরিষা',
    en: 'Mustard',
    windowBn: '২৫ অক্টোবর – ১৫ নভেম্বর',
    windowEn: '25 Oct – 15 Nov',
    baselineMaundPerBigha: 6.5,
    pricePerMaundBdt: 3200,
    maxDelayRiskPct: 15,
    riskNoteBn: 'সময়মতো না বুনলে জাবপোকা ও পরের বোরো ধানের সময়সূচি পিছিয়ে যায়।',
    riskNoteEn: 'Late sowing increases aphid pressure and delays the following Boro rice crop.',
  },
  lentil: {
    id: 'lentil',
    bn: 'মসুর ডাল',
    en: 'Lentil',
    windowBn: '২৫ অক্টোবর – ১০ নভেম্বর',
    windowEn: '25 Oct – 10 Nov',
    baselineMaundPerBigha: 6,
    pricePerMaundBdt: 3600,
    maxDelayRiskPct: 14,
    riskNoteBn: 'সময়মতো বুনলে ফুল আসার সময় কুয়াশা-জনিত পচা রোগ ও তাপচাপ কম থাকে।',
    riskNoteEn: 'Timely sowing lowers flowering exposure to fog-driven blight and late-winter heat.',
  },
  tomato: {
    id: 'tomato',
    bn: 'শীতের টমেটো',
    en: 'Winter Tomato',
    windowBn: '১ – ২০ অক্টোবর (চারা রোপণ)',
    windowEn: '1 – 20 Oct (transplanting)',
    baselineMaundPerBigha: 95,
    pricePerMaundBdt: 850,
    maxDelayRiskPct: 16,
    riskNoteBn: 'সঠিক সময়ে রোপণ করলে বাজারের ভরা মৌসুমের দাম-পতনের আগে বিক্রি করা যায়।',
    riskNoteEn: 'On-time planting helps harvest before peak market glut and late-season blight.',
  },
};

export const SOWING_DEFAULTS = {
  crop: 'boro',
  sowingDelayDays: 14,
  mitigationSharePct: 50, // Share of weather-delay risk mitigated via timely advisory
};

function clamp(n, min, max, fallback) {
  const x = Number(n);
  if (!Number.isFinite(x)) return fallback;
  return Math.min(max, Math.max(min, x));
}

export function calculateAwdEconomics(raw = {}) {
  const areaBigha = clamp(raw.areaBigha, 0.25, 100, AWD_DEFAULTS.areaBigha);
  const pumpType = raw.pumpType === 'electric' ? 'electric' : 'diesel';
  const irrigationsConventional = Math.round(
    clamp(raw.irrigationsConventional, 8, 30, AWD_DEFAULTS.irrigationsConventional),
  );
  const awdReductionPct = clamp(raw.awdReductionPct, 10, 40, AWD_DEFAULTS.awdReductionPct);
  const dieselLitres = clamp(
    raw.dieselLitresPerIrrigationPerBigha,
    1,
    10,
    AWD_DEFAULTS.dieselLitresPerIrrigationPerBigha,
  );
  const dieselPrice = clamp(raw.dieselPriceBdtPerLitre, 60, 200, AWD_DEFAULTS.dieselPriceBdtPerLitre);
  const electricCost = clamp(
    raw.electricCostPerIrrigationPerBigha,
    50,
    1000,
    AWD_DEFAULTS.electricCostPerIrrigationPerBigha,
  );
  const waterLabor = clamp(
    raw.waterAndLaborPerIrrigationPerBigha,
    0,
    800,
    AWD_DEFAULTS.waterAndLaborPerIrrigationPerBigha,
  );

  const areaAcres = Number((areaBigha * BIGHA_TO_ACRE).toFixed(2));
  const irrigationsSaved = Number(((irrigationsConventional * awdReductionPct) / 100).toFixed(1));
  const irrigationsAwd = Number(Math.max(1, irrigationsConventional - irrigationsSaved).toFixed(1));

  const energyPerIrrigationPerBigha = pumpType === 'diesel' ? dieselLitres * dieselPrice : electricCost;
  const costPerIrrigationPerBigha = energyPerIrrigationPerBigha + waterLabor;

  const conventionalCostBdt = Math.round(areaBigha * irrigationsConventional * costPerIrrigationPerBigha);
  const awdCostBdt = Math.round(areaBigha * irrigationsAwd * costPerIrrigationPerBigha);
  const savingsBdt = Math.max(0, conventionalCostBdt - awdCostBdt);
  const savingsPerBighaBdt = Math.round(savingsBdt / areaBigha);
  const savingsPerAcreBdt = Math.round(savingsBdt / Math.max(0.08, areaAcres));
  const pctReduction = conventionalCostBdt > 0
    ? Number(((savingsBdt / conventionalCostBdt) * 100).toFixed(1))
    : 0;
  const dieselLitresSaved = pumpType === 'diesel'
    ? Number((areaBigha * irrigationsSaved * dieselLitres).toFixed(1))
    : 0;

  return {
    inputs: {
      areaBigha,
      areaAcres,
      pumpType,
      irrigationsConventional,
      irrigationsAwd,
      irrigationsSaved,
      awdReductionPct,
      costPerIrrigationPerBigha: Math.round(costPerIrrigationPerBigha),
    },
    conventionalCostBdt,
    awdCostBdt,
    savingsBdt,
    savingsPerBighaBdt,
    savingsPerAcreBdt,
    pctReduction,
    dieselLitresSaved,
    confidence: {
      level: 'modeled-medium',
      bn: 'মধ্যম (BRRI/FAO-56 নমুনা ভিত্তিক; মাঠের মাটি ও পাম্পের ওপর নির্ভরশীল)',
      en: 'Medium (BRRI / FAO-56 parameter model; varies by soil permeability & pump tariff)',
    },
  };
}

export function calculateSowingEconomics(raw = {}, areaBighaInput = AWD_DEFAULTS.areaBigha) {
  const areaBigha = clamp(areaBighaInput, 0.25, 100, AWD_DEFAULTS.areaBigha);
  const crop = SOWING_CROPS[raw.crop] || SOWING_CROPS.boro;
  const sowingDelayDays = Math.round(clamp(raw.sowingDelayDays, 0, 28, SOWING_DEFAULTS.sowingDelayDays));
  const mitigationSharePct = clamp(raw.mitigationSharePct, 10, 80, SOWING_DEFAULTS.mitigationSharePct);

  const baselineRevenueBdt = Math.round(areaBigha * crop.baselineMaundPerBigha * crop.pricePerMaundBdt);
  // Linear sensitivity capped at crop.maxDelayRiskPct over a 28-day delay window
  const delayFactor = sowingDelayDays / 28;
  const exposedRiskPct = Number((crop.maxDelayRiskPct * delayFactor).toFixed(1));
  const estimatedAtRiskRevenueBdt = Math.round((baselineRevenueBdt * exposedRiskPct) / 100);
  const potentialSavedRevenueBdt = Math.round((estimatedAtRiskRevenueBdt * mitigationSharePct) / 100);

  return {
    cropId: crop.id,
    cropNameBn: crop.bn,
    cropNameEn: crop.en,
    recommendedWindowBn: crop.windowBn,
    recommendedWindowEn: crop.windowEn,
    sowingDelayDays,
    mitigationSharePct,
    baselineRevenueBdt,
    exposedRiskPct,
    estimatedAtRiskRevenueBdt,
    potentialSavedRevenueBdt,
    riskNoteBn: crop.riskNoteBn,
    riskNoteEn: crop.riskNoteEn,
  };
}

export function calculateFarmerRoi(input = {}) {
  const awd = calculateAwdEconomics(input);
  const sowing = calculateSowingEconomics(input, awd.inputs.areaBigha);
  const totalPotentialBenefitBdt = awd.savingsBdt + sowing.potentialSavedRevenueBdt;
  const netBenefitPerAcreBdt = Math.round(totalPotentialBenefitBdt / Math.max(0.08, awd.inputs.areaAcres));

  return {
    awd,
    sowing,
    summary: {
      totalPotentialBenefitBdt,
      costReductionBdt: awd.savingsBdt,
      riskAdjustedGainBdt: sowing.potentialSavedRevenueBdt,
      netBenefitPerAcreBdt,
      formulaTextEn:
        'Net Modeled Benefit = (Conventional Irrigations - AWD Irrigations) × Area × Cost/Irrigation + (Baseline Crop Value × Delay Exposure % × Advisory Mitigation %)',
      formulaTextBn:
        'মডেলকৃত নিট সুবিধা = (সাধারণ সেচ - AWD সেচ) × জমি × প্রতি সেচ খরচ + (মৌসুমের আনুমানিক আয় × বিলম্ব-ঝুঁকি % × পরামর্শ প্রশমন %)',
      disclaimerBn:
        'এটি প্রকাশিত প্যারামিটার (BRRI AWD, FAO-56, DAM গড় দাম) নির্ভর একটি মডেলকৃত হিসাব — কোনো নিশ্চিত আর্থিক আয় বা সরকারি গ্যারান্টি নয়।',
      disclaimerEn:
        'Modeled estimate using published parameters (BRRI AWD, FAO-56, DAM baseline prices) — not a guaranteed financial outcome.',
    },
  };
}
