import test from 'node:test';
import assert from 'node:assert/strict';
import {
  SAAS_PRICE_PER_FARMER_USD,
  INSTITUTIONAL_BUYERS,
  calculateSaasCohort,
  daeDpiCapacity,
  aggregateInstitutionalPortfolio,
} from './institutional.js';
import {
  INSURANCE_API_PRICE_USD,
  calculateInsuranceApiCohort,
  verifyBasisRisk,
  previewMobileWalletPayout,
} from './parametricInsurance.js';
import {
  VM0051_SPLIT,
  triangulateAwdEvidence,
  checkVm0051SocSafeguards,
  computeDmrvIssuance,
  appendDmrvLedgerEntry,
  verifyDmrvLedger,
} from './verraDmrv.js';
import {
  DEFAULT_TECH_COGS_COMPONENTS,
  computeTechCogsPerFarmer,
  computeUnitEconomics,
  runUnitEconomicsSensitivity,
} from './unitEconomics.js';
import {
  RCT_CAUSAL_HONESTY,
  calculateSmallholderRoi,
  evaluateCausalReadiness,
} from './roiHonesty.js';

test('institutional SaaS cohort & DAE DPI capacity compute deterministically with PROJECTION tags', () => {
  assert.equal(INSTITUTIONAL_BUYERS.length, 4);
  const cohort = calculateSaasCohort({ farmers: 20000, pricePerFarmerUsd: SAAS_PRICE_PER_FARMER_USD, tierDiscountPct: 10 });
  assert.equal(cohort.grossArrUsd, 30000);
  assert.equal(cohort.effectiveUnitPriceUsd, 1.35);
  assert.equal(cohort.netArrUsd, 27000);
  assert.equal(cohort.provenance, 'PROJECTION');
  assert.ok(cohort.tags.includes('ASSUMPTION'));

  const dpi = daeDpiCapacity({ saaoCount: 20, farmersPerSaao: 1000, triagedDailyPerSaao: 15, workDaysPerMonth: 20 });
  assert.equal(dpi.totalAssignedFarmers, 20000);
  assert.equal(dpi.monthlyCasesTriaged, 6000);
  assert.equal(dpi.art14HumanInTheLoop, true);
  assert.ok(dpi.hoursSavedPerMonth > 0);
  assert.equal(dpi.provenance, 'ASSUMPTION');
});

test('parametricInsurance basis-risk verification catches negative, positive, and cloud-blocked cases', () => {
  const coh = calculateInsuranceApiCohort({ insuredFarmers: 10000, pricePerInsuredUsd: INSURANCE_API_PRICE_USD });
  assert.equal(coh.apiArrUsd, 8000);
  assert.equal(coh.provenance, 'PROJECTION');

  // Negative basis risk: weather index did NOT fire, but 10m S1 SAR sees 80% flood
  const neg = verifyBasisRisk({ plotId: 'p1', triggerType: 'flood', weatherTriggerFired: false, sarFloodFrac10m: 0.85, s2CloudPct: 90 });
  assert.equal(neg.verificationSource, 'S1_SAR_CLOUD_PROOF');
  assert.equal(neg.basisRiskType, 'negative_basis_risk');
  assert.equal(neg.requiresHumanAudit, true);
  assert.ok(neg.recommendedPayoutFactor > 0.7);

  // Positive basis risk: weather index fired, but 10m S1 + S2 show intact field
  const pos = verifyBasisRisk({ plotId: 'p2', triggerType: 'flood', weatherTriggerFired: true, sarFloodFrac10m: 0.05, s2NdwiMean: -0.2, s2CloudPct: 10 });
  assert.equal(pos.verificationSource, 'S1_S2_10M_FUSED');
  assert.equal(pos.basisRiskType, 'positive_basis_risk');
  assert.equal(pos.requiresHumanAudit, true);

  // Insufficient EO (cloud + no SAR)
  const inc = verifyBasisRisk({ plotId: 'p3', weatherTriggerFired: true, sarFloodFrac10m: null, s2CloudPct: 80 });
  assert.equal(inc.basisRiskType, 'inconclusive');
  assert.equal(inc.requiresHumanAudit, true);

  // Drought trigger on S2 optical (NDVI drop + dry NDWI)
  const drought = verifyBasisRisk({
    plotId: 'p4',
    triggerType: 'drought',
    weatherTriggerFired: true,
    sarFloodFrac10m: 0.0,
    s2NdviDrop: 0.28,
    s2NdwiMean: -0.22,
    s2CloudPct: 10,
  });
  assert.equal(drought.basisRiskType, 'none');
  assert.ok(drought.plotDamageScore > 0.7);

  // Simulated mobile-wallet payout preview
  const payout = previewMobileWalletPayout({ farmerId: 'f1', walletProvider: 'bKash', sumInsuredBdt: 10000, payoutFactor: neg.recommendedPayoutFactor, basisRiskCheck: neg });
  assert.equal(payout.isSimulated, true);
  assert.equal(payout.status, 'SIMULATED_PAYOUT_PREVIEW');
  assert.equal(payout.provenance, 'SIMULATED');
  assert.equal(payout.humanSignoffRequired, true);
  assert.ok(payout.netDisbursementBdt > 0);

  const noTrigger = previewMobileWalletPayout({ farmerId: 'f2', payoutFactor: 0 });
  assert.equal(noTrigger.status, 'NO_TRIGGER');
  assert.equal(noTrigger.grossPayoutBdt, 0);
});

test('verraDmrv triangulation, SOC safeguards, 60/25/15 split, and hash-chained ledger', () => {
  assert.equal(VM0051_SPLIT.farmer + VM0051_SPLIT.aggregator + VM0051_SPLIT.agros, 1);

  const tri = triangulateAwdEvidence({
    s1DryCycles: 2,
    s2NdwiDryCycles: 1,
    s2CloudPct: 20,
    parcelCentroid: { lat: 24.46, lon: 88.33 },
    paniPipeLogs: [
      { id: 'l1', at: '2026-02-10T06:00:00Z', lat: 24.4602, lon: 88.3302, waterLevelCm: -16 },
      { id: 'l2', at: '2026-02-15T06:00:00Z', lat: 25.5, lon: 89.5, waterLevelCm: -18 }, // outside geofence -> rejected
    ],
  });
  assert.equal(tri.verified, true);
  assert.equal(tri.signalsVerified, 3);
  assert.equal(tri.validLogsCount, 1);
  assert.equal(tri.rejectedLogsCount, 1);

  const safeOk = checkVm0051SocSafeguards({ socDeltaMgHaYr: 0.12, strawRetainedPct: 45, openBurning: false, peatland: false, floweringStressDays: 0 });
  assert.equal(safeOk.passed, true);

  const safeFail = checkVm0051SocSafeguards({ socDeltaMgHaYr: -0.05, openBurning: true, peatland: true, floweringStressDays: 4 });
  assert.equal(safeFail.passed, false);
  assert.equal(safeFail.blockers.length, 4);

  const issuance = computeDmrvIssuance({ areaHa: 1.0, carbonPriceUsd: 15, triangulation: tri, safeguards: safeOk });
  assert.equal(issuance.eligible, true);
  assert.ok(issuance.issuableTco2e > 0);
  assert.equal(issuance.split.farmerUsd + issuance.split.aggregatorUsd + issuance.split.agrosUsd, issuance.grossValueUsd);
  assert.ok(Math.abs(issuance.split.farmerUsd / issuance.grossValueUsd - 0.60) < 0.02);

  const blockedIssuance = computeDmrvIssuance({ areaHa: 1.0, triangulation: tri, safeguards: safeFail });
  assert.equal(blockedIssuance.eligible, false);
  assert.equal(blockedIssuance.issuableTco2e, 0);

  let ledger = appendDmrvLedgerEntry([], { parcelId: 'p1', issuableTco2e: issuance.issuableTco2e, farmerBdt: issuance.split.farmerBdt, triangulationScore: tri.triangulationScore, at: '2026-04-01T00:00:00Z' });
  ledger = appendDmrvLedgerEntry(ledger, { parcelId: 'p2', issuableTco2e: 0.8, farmerBdt: 1200, triangulationScore: 0.67, at: '2026-04-02T00:00:00Z' });
  assert.equal(verifyDmrvLedger(ledger).ok, true);
  const tampered = ledger.map((x, idx) => (idx === 0 ? { ...x, farmerBdt: 999999 } : x));
  assert.equal(verifyDmrvLedger(tampered).ok, false);

  const portfolio = aggregateInstitutionalPortfolio({
    saasCohort: calculateSaasCohort({ farmers: 10000 }),
    insuranceCohort: calculateInsuranceApiCohort({ insuredFarmers: 10000 }),
    dmrvIssuance: issuance,
    dpiModel: daeDpiCapacity(),
  });
  assert.ok(portfolio.totalAgrosArrUsd > 20000);
});

test('unitEconomics hits $0.218/farmer/yr tech COGS and ~102,857 break-even at baseline', () => {
  const tech = computeTechCogsPerFarmer(DEFAULT_TECH_COGS_COMPONENTS, 1);
  assert.equal(tech.totalTechCogsUsd, 0.218);

  const ue = computeUnitEconomics();
  assert.equal(ue.techCogsUsd, 0.218);
  assert.equal(ue.breakEvenFarmers, 102857);
  assert.equal(ue.profitable, true);
  assert.equal(ue.provenance, 'PROJECTION');

  const lossMaking = computeUnitEconomics({ farmers: 50000 });
  assert.equal(lossMaking.profitable, false);
  assert.ok(lossMaking.annualEbitdaUsd < 0);

  const negativeMargin = computeUnitEconomics({ arpuUsd: 0.10 });
  assert.equal(negativeMargin.breakEvenFarmers, null);
  assert.equal(negativeMargin.profitable, false);

  const sens = runUnitEconomicsSensitivity();
  assert.equal(sens.scenarios.length, 12);
  assert.equal(sens.provenance, 'PROJECTION');
});

test('roiHonesty tags modeled smallholder ROI as PROJECTION and flags absence of RCT', () => {
  const roi = calculateSmallholderRoi({ areaHa: 0.5 });
  assert.equal(roi.status, 'EX_ANTE_PROJECTION_ONLY');
  assert.equal(roi.rctVerified, false);
  assert.equal(roi.provenance, 'PROJECTION');
  assert.ok(roi.tags.includes('ASSUMPTION'));
  assert.ok(roi.breakdown.netBenefitBdt > 0);
  assert.equal(roi.caveats.length, RCT_CAUSAL_HONESTY.length);

  const preTrial = evaluateCausalReadiness({ hasClusterRandomization: false, sampleFarms: 50, seasons: 1 });
  assert.equal(preTrial.readyForCausalClaim, false);
  assert.equal(preTrial.status, 'PRE_TRIAL_EX_ANTE_ONLY');

  const ready = evaluateCausalReadiness({ hasClusterRandomization: true, sampleFarms: 600, seasons: 2, hasCropCuts: true, hasBaselineSurvey: true });
  assert.equal(ready.readyForCausalClaim, true);
  assert.equal(ready.status, 'RCT_READY');
});
