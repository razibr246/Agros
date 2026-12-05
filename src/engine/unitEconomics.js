// Bottom-up Pro Forma Unit Economics & Sensitivity Modeler for Agros:
//   - Tech COGS breakdown summing to $0.218 / farmer / year (ASSUMPTION)
//   - Contribution margin & break-even farmer count (~102,857 at baseline SaaS ARPU $1.50,
//     partner/field onboarding variable cost $0.232, and $108,000 annual fixed OPEX)
//   - Interactive sensitivity grid for ARPU, COGS multiplier, and scale scenarios
//
// Pure, deterministic, no React. Every output is strictly tagged PROJECTION / ASSUMPTION.

export const DEFAULT_TECH_COGS_COMPONENTS = [
  { id: 'llm_routing', label: { bn: 'এআই ও এজেন্ট রাউটিং (Gemini/Groq)', en: 'LLM & Chakra routing (95% deterministic cache)' }, usdPerFarmerYr: 0.062 },
  { id: 'eo_pipeline', label: { bn: 'উপগ্রহ ও আবহাওয়া পাইপলাইন', en: 'NASA POWER / GloFAS / Sentinel ingestion' }, usdPerFarmerYr: 0.034 },
  { id: 'voice_asr_tts', label: { bn: 'বাংলা ভয়েস ASR/TTS ও 2G Opus', en: 'Bangla dialect ASR/TTS & 2G Opus audio' }, usdPerFarmerYr: 0.048 },
  { id: 'sms_ivr_gateway', label: { bn: 'জরুরি এসএমএস ও ১৬১২৩ IVR গেটওয়ে', en: 'Critical hazard SMS & 16123 IVR bridge' }, usdPerFarmerYr: 0.044 },
  { id: 'storage_audit', label: { bn: 'ট্রেস ও dMRV লেজার সংরক্ষণ (১৮০+ দিন)', en: 'Trace retention (>=180d) & dMRV storage' }, usdPerFarmerYr: 0.030 },
];

export const DEFAULT_UNIT_ECONOMICS_INPUTS = {
  farmers: 120000,
  arpuUsd: 1.50,
  partnerOpsVarUsd: 0.232, // cooperative onboarding / field support variable share
  annualFixedOpexUsd: 108000, // lean engineering + agronomy core team ($9k/mo)
  cogsMultiplier: 1.0,
};

const round3 = (v) => Math.round(v * 1000) / 1000;
const round2 = (v) => Math.round(v * 100) / 100;

/**
 * Sum bottom-up tech COGS components per farmer per year ($0.218 baseline).
 */
export function computeTechCogsPerFarmer(components = DEFAULT_TECH_COGS_COMPONENTS, multiplier = 1.0) {
  const mult = Math.max(0, Number(multiplier) || 0);
  const items = components.map((c) => ({
    ...c,
    effectiveUsd: round3((Number(c.usdPerFarmerYr) || 0) * mult),
  }));
  const totalTechCogsUsd = round3(items.reduce((sum, c) => sum + c.effectiveUsd, 0));
  return {
    items,
    totalTechCogsUsd,
    multiplier: mult,
    provenance: 'ASSUMPTION',
    tags: ['ASSUMPTION'],
  };
}

/**
 * Compute interactive Pro Forma P&L, gross margin, contribution margin, and break-even farmers.
 * At baseline inputs (ARPU $1.50, tech COGS $0.218, partner ops $0.232, fixed OPEX $108,000),
 * contribution margin = $1.05/farmer/yr -> breakEvenFarmers = Math.round(108000 / 1.05) = 102,857.
 */
export function computeUnitEconomics(params = {}) {
  const cfg = { ...DEFAULT_UNIT_ECONOMICS_INPUTS, ...params };
  const farmers = Math.max(0, Math.round(Number(cfg.farmers) || 0));
  const arpuUsd = Math.max(0, Number(cfg.arpuUsd) || 0);
  const partnerOpsVarUsd = Math.max(0, Number(cfg.partnerOpsVarUsd) || 0);
  const annualFixedOpexUsd = Math.max(0, Number(cfg.annualFixedOpexUsd) || 0);

  const tech = computeTechCogsPerFarmer(cfg.components ?? DEFAULT_TECH_COGS_COMPONENTS, cfg.cogsMultiplier ?? 1.0);
  const techCogsUsd = tech.totalTechCogsUsd;
  const totalVariableCostUsd = round3(techCogsUsd + partnerOpsVarUsd);
  const contributionMarginUsd = round3(arpuUsd - totalVariableCostUsd);
  const techGrossMarginPct = arpuUsd > 0 ? round2(((arpuUsd - techCogsUsd) / arpuUsd) * 100) : 0;
  const contributionMarginPct = arpuUsd > 0 ? round2((contributionMarginUsd / arpuUsd) * 100) : 0;

  const breakEvenFarmers = contributionMarginUsd > 0
    ? Math.round(annualFixedOpexUsd / contributionMarginUsd)
    : null;

  const annualRevenueUsd = round2(farmers * arpuUsd);
  const annualTechCogsUsd = round2(farmers * techCogsUsd);
  const annualPartnerVarUsd = round2(farmers * partnerOpsVarUsd);
  const annualContributionUsd = round2(farmers * contributionMarginUsd);
  const annualEbitdaUsd = round2(annualContributionUsd - annualFixedOpexUsd);
  const ebitdaMarginPct = annualRevenueUsd > 0 ? round2((annualEbitdaUsd / annualRevenueUsd) * 100) : 0;

  return {
    farmers,
    arpuUsd: round3(arpuUsd),
    techCogsUsd,
    partnerOpsVarUsd: round3(partnerOpsVarUsd),
    totalVariableCostUsd,
    contributionMarginUsd,
    techGrossMarginPct,
    contributionMarginPct,
    annualFixedOpexUsd: round2(annualFixedOpexUsd),
    breakEvenFarmers,
    profitable: breakEvenFarmers !== null && farmers >= breakEvenFarmers,
    annualRevenueUsd,
    annualTechCogsUsd,
    annualPartnerVarUsd,
    annualContributionUsd,
    annualEbitdaUsd,
    ebitdaMarginPct,
    techBreakdown: tech.items,
    provenance: 'PROJECTION',
    tags: ['PROJECTION', 'ASSUMPTION'],
  };
}

/**
 * Run sensitivity matrix across ARPU values and COGS multipliers.
 */
export function runUnitEconomicsSensitivity({
  baseParams = DEFAULT_UNIT_ECONOMICS_INPUTS,
  arpuValues = [1.20, 1.50, 1.85],
  cogsMultipliers = [0.8, 1.0, 1.5, 2.0],
} = {}) {
  const rows = [];
  for (const arpuUsd of arpuValues) {
    for (const cogsMultiplier of cogsMultipliers) {
      const res = computeUnitEconomics({ ...baseParams, arpuUsd, cogsMultiplier });
      rows.push({
        arpuUsd: res.arpuUsd,
        cogsMultiplier,
        techCogsUsd: res.techCogsUsd,
        contributionMarginUsd: res.contributionMarginUsd,
        breakEvenFarmers: res.breakEvenFarmers,
        annualEbitdaUsd: res.annualEbitdaUsd,
        profitableAtBaseScale: res.profitable,
      });
    }
  }
  return {
    baseFarmers: baseParams.farmers ?? DEFAULT_UNIT_ECONOMICS_INPUTS.farmers,
    scenarios: rows,
    provenance: 'PROJECTION',
    tags: ['PROJECTION', 'ASSUMPTION'],
  };
}
