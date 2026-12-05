// Smallholder Modeled ROI Breakdown & RCT Causal-Honesty Caveats:
//   - Separates modeled ex-ante cost/loss savings (PROJECTION / ASSUMPTION) from measured trial proof
//   - Explicitly discloses absence of a completed RCT, selection bias, spillover, and weather confounding
//
// Pure, deterministic, no React.

export const SMALLHOLDER_ROI_ASSUMPTIONS = {
  ureaSavingsBdtHa: 1800, // BARC FRG-2024 + DAP 18% N credit modeled reduction
  irrigationSavingsBdtHa: 2400, // BRRI AWD 15-30% pumping fuel/electricity reduction
  lossAvoidanceBdtHa: 4500, // Early pest/heat/flood alert action modeled benefit
  farmerFeeBdtYr: 180, // $1.50/yr equivalent cooperative/SaaS pass-through
  conservativeDiscountFactor: 0.70, // 30% execution-friction haircut
  bdtPerUsd: 120,
};

export const RCT_CAUSAL_HONESTY = [
  {
    id: 'NO_COMPLETED_RCT',
    severity: 'critical',
    title: {
      bn: 'কোনো মাঠ পর্যায়ের RCT এখনো সম্পন্ন হয়নি',
      en: 'No randomized controlled trial (RCT) completed yet',
    },
    detail: {
      bn: 'এখানে দেখানো কৃষক-লাভ সম্পূর্ণ প্রাক-হিসাব (ex-ante projection); আসল কৃষক মাঠে নিয়ন্ত্রিত পরীক্ষা ছাড়া এটিকে প্রমাণিত প্রভাব বলা যাবে না।',
      en: 'All smallholder ROI figures shown are ex-ante engineering projections, not measured causal treatment effects from a field RCT.',
    },
    mitigation: {
      bn: 'কমপক্ষে ২ মৌসুম জুড়ে ক্লাস্টার-RCT (ইউনিয়ন পর্যায়ে) ও ক্রপ-কাট নমুনা পরিকল্পনা করা হয়েছে।',
      en: 'Requires a multi-season union-clustered RCT with objective crop-cut subsamples before claiming causal impact.',
    },
    provenance: 'ASSUMPTION',
  },
  {
    id: 'SELECTION_AND_SPILLOVER',
    severity: 'high',
    title: {
      bn: 'নির্বাচন পক্ষপাত ও পাশের জমিতে ছড়িয়ে পড়ার ঝুঁকি',
      en: 'Selection bias & neighbor spillover (SUTVA risk)',
    },
    detail: {
      bn: 'সমবায় বা স্মার্টফোন ব্যবহারকারী আগাম কৃষকেরা সাধারণ গড় কৃষকের চেয়ে আলাদা হতে পারেন; আবার সতর্কতা পাশের কৃষকদের মধ্যেও ছড়িয়ে পড়ে।',
      en: 'Early-adopter cooperative farmers systematically differ from non-adopters, and weather/pest alerts spill over across neighboring plots within a union.',
    },
    mitigation: {
      bn: 'জমি নয়, পুরো ইউনিয়ন বা ব্লক পর্যায়ে র‍্যান্ডমাইজেশন এবং বেসলাইন জরিপ মিলিয়ে দেখা।',
      en: 'Randomize at union/block cluster level rather than plot level and control for baseline covariates.',
    },
    provenance: 'ASSUMPTION',
  },
  {
    id: 'WEATHER_CONFOUNDING',
    severity: 'high',
    title: {
      bn: 'আবহাওয়ার বড় ধাক্কা ফলাফলকে আড়াল করতে পারে',
      en: 'Weather shock confounding across single seasons',
    },
    detail: {
      bn: 'এক মৌসুমে বন্যা, তাপপ্রবাহ বা ঘূর্ণিঝড় পরামর্শের তুলনায় ফলনে অনেক বড় পার্থক্য তৈরি করে।',
      en: 'Single-season monsoon, heatwave, or flood variance dwarfs advisory treatment effects unless paired across multiple agro-ecological zones.',
    },
    mitigation: {
      bn: 'ডিফারেন্স-ইন-ডিফারেন্স (DiD) এবং অন্তত ২–৩ মৌসুমের প্যানেল ডেটা ব্যবহার।',
      en: 'Use difference-in-differences across >= 2 seasons stratified by AEZ and flood/salinity risk.',
    },
    provenance: 'ASSUMPTION',
  },
  {
    id: 'SELF_REPORT_NOISE',
    severity: 'medium',
    title: {
      bn: 'নিজে বলা ফলন ও খরচের হিসাবে ত্রুটি থাকে',
      en: 'Recall & self-reporting measurement error',
    },
    detail: {
      bn: 'মৌসুম শেষে মুখের কথায় সার বা সেচের হিসাব কমবেশি হয়; প্রকৃত যাচাইয়ের জন্য মাপা ক্রপ-কাট ও রসিদ দরকার।',
      en: 'Farmer recall of fertilizer spend and harvest weight carries reporting noise; sealed sales notes and measured crop-cuts are needed.',
    },
    mitigation: {
      bn: 'অ্যাপের অ্যাকশন লগ + বিডি-রিসিভড ক্রপ-কাট সাব-স্যাম্পলিং।',
      en: 'Pair app action logs with independent crop-cut weight verification on a 15% subsample.',
    },
    provenance: 'ASSUMPTION',
  },
];

const round2 = (v) => Math.round(v * 100) / 100;

/**
 * Compute modeled Smallholder ROI breakdown with explicit conservative haircut and provenance tags.
 */
export function calculateSmallholderRoi({
  areaHa = 0.5,
  ureaSavingsBdtHa = SMALLHOLDER_ROI_ASSUMPTIONS.ureaSavingsBdtHa,
  irrigationSavingsBdtHa = SMALLHOLDER_ROI_ASSUMPTIONS.irrigationSavingsBdtHa,
  lossAvoidanceBdtHa = SMALLHOLDER_ROI_ASSUMPTIONS.lossAvoidanceBdtHa,
  farmerFeeBdtYr = SMALLHOLDER_ROI_ASSUMPTIONS.farmerFeeBdtYr,
  conservativeDiscountFactor = SMALLHOLDER_ROI_ASSUMPTIONS.conservativeDiscountFactor,
  bdtPerUsd = SMALLHOLDER_ROI_ASSUMPTIONS.bdtPerUsd,
} = {}) {
  const safeArea = Math.max(0, Number(areaHa) || 0);
  const safeDiscount = Math.min(1, Math.max(0.1, Number(conservativeDiscountFactor) || 0.7));
  const safeFee = Math.max(0, Number(farmerFeeBdtYr) || 0);

  const fertilizerSavedBdt = Math.round(safeArea * Math.max(0, Number(ureaSavingsBdtHa) || 0));
  const irrigationSavedBdt = Math.round(safeArea * Math.max(0, Number(irrigationSavingsBdtHa) || 0));
  const lossAvoidedBdt = Math.round(safeArea * Math.max(0, Number(lossAvoidanceBdtHa) || 0));
  const grossModeledBenefitBdt = fertilizerSavedBdt + irrigationSavedBdt + lossAvoidedBdt;

  const conservativeGrossBdt = Math.round(grossModeledBenefitBdt * safeDiscount);
  const netBenefitBdt = conservativeGrossBdt - safeFee;
  const netBenefitUsd = round2(netBenefitBdt / bdtPerUsd);
  const roiMultiple = safeFee > 0 ? round2(conservativeGrossBdt / safeFee) : null;

  return {
    areaHa: safeArea,
    status: 'EX_ANTE_PROJECTION_ONLY',
    rctVerified: false,
    breakdown: {
      fertilizerSavedBdt,
      irrigationSavedBdt,
      lossAvoidedBdt,
      grossModeledBenefitBdt,
      conservativeDiscountFactor: safeDiscount,
      conservativeGrossBdt,
      farmerFeeBdtYr: safeFee,
      netBenefitBdt,
      netBenefitUsd,
    },
    sensitivityRangeBdt: {
      low: Math.round(grossModeledBenefitBdt * 0.40) - safeFee,
      base: netBenefitBdt,
      high: grossModeledBenefitBdt - safeFee,
    },
    roiMultiple,
    caveats: RCT_CAUSAL_HONESTY,
    provenance: 'PROJECTION',
    tags: ['PROJECTION', 'ASSUMPTION'],
  };
}

/**
 * Evaluate readiness of an impact evaluation protocol against causal inference criteria.
 */
export function evaluateCausalReadiness({
  hasClusterRandomization = false,
  sampleFarms = 0,
  seasons = 0,
  hasCropCuts = false,
  hasBaselineSurvey = false,
} = {}) {
  const checks = {
    clusterRandomization: Boolean(hasClusterRandomization),
    adequateSample: Number(sampleFarms) >= 400,
    multiSeason: Number(seasons) >= 2,
    objectiveCropCuts: Boolean(hasCropCuts),
    baselineSurvey: Boolean(hasBaselineSurvey),
  };
  const passedCount = Object.values(checks).filter(Boolean).length;
  const readyForCausalClaim = passedCount === 5;
  return {
    readyForCausalClaim,
    status: readyForCausalClaim ? 'RCT_READY' : 'PRE_TRIAL_EX_ANTE_ONLY',
    passedCount,
    totalChecks: 5,
    checks,
    provenance: 'ASSUMPTION',
    tags: ['ASSUMPTION', 'RULE'],
  };
}
