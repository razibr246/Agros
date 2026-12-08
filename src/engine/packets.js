// Pure SHA-256-sealed Parametric Insurance Claim & Verra dMRV Union Carbon Report builders.
// All projections, thresholds, and certification gaps are explicitly tagged.

const CO2_PER_C = 44 / 12;

export async function sha256Hex(input) {
  const text = typeof input === 'string' ? input : JSON.stringify(input);
  const bytes = new TextEncoder().encode(text);
  const digest = await globalThis.crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
}

export async function buildParametricClaimPacket({
  upazila = { id: 'godagari', name: { en: 'Godagari', bn: 'গোদাগাড়ী' }, district: { en: 'Rajshahi', bn: 'রাজশাহী' } },
  farmer = null,
  triggerKind = 'SAR_FLOOD', // 'SAR_FLOOD' | 'FAO56_DROUGHT'
  sarFloodFrac = 0.68,
  fao56DeficitMm = 48,
  s2CloudPct = 75,
  insuredFarmers = 25000,
  payoutBdt = 0,
  verificationSource = 'Sentinel-1 SAR',
  basisRiskType = 'Low basis risk',
  art14Approved = false,
} = {}) {
  const issuedAt = new Date().toISOString();
  const payload = {
    schema: 'agros.parametric.claim.v1',
    certificateId: `AGROS-CERT-${issuedAt.slice(0, 10).replace(/-/g, '')}-${String(upazila.id || 'upz').toUpperCase().slice(0, 4)}`,
    issuedAt,
    provenance: ['MODEL', 'SIMULATED'],
    upazila: {
      id: upazila.id,
      nameEn: upazila.name?.en || 'Godagari',
      nameBn: upazila.name?.bn || 'গোদাগাড়ী',
      districtEn: upazila.district?.en || 'Rajshahi',
    },
    sampleParcelId: farmer?.id || null,
    triggerKind,
    triggerMetrics: {
      sarFloodFraction: Number(Number(sarFloodFrac).toFixed(2)),
      fao56RootZoneDeficitMm: Number(Number(fao56DeficitMm).toFixed(1)),
      sentinel2CloudPct: Math.round(Number(s2CloudPct) || 0),
      verificationSource,
      basisRiskType,
    },
    financialSummary: {
      insuredFarmersCohort: Math.round(Number(insuredFarmers) || 0),
      simulatedDisbursementBdt: Math.round(Number(payoutBdt) || 0),
      art14HumanOversightApproved: Boolean(art14Approved),
    },
    disclaimer:
      'Tamper-evident demonstration packet sealed with SHA-256. Actual payout release requires insurer underwriting terms and EU AI Act Art. 14 human adjuster approval.',
  };

  const sha256Seal = await sha256Hex(payload);
  return { ...payload, sha256Seal };
}

export async function buildUnionCarbonReport({
  upazila = { id: 'godagari', name: { en: 'Godagari', bn: 'গোদাগাড়ী' }, district: { en: 'Rajshahi', bn: 'রাজশাহী' } },
  parcelsCount = 1,
  dmrvHa = 250,
  s1Cycles = 2,
  socDelta = 0.12,
  openBurning = false,
  awdCh4FactorTco2ePerHa = 1.4, // IPCC Tier 1 Boro AWD assumption
  carbonPriceUsdPerTonne = 14,
} = {}) {
  const issuedAt = new Date().toISOString();
  const areaHa = Math.max(1, Number(dmrvHa) || 250);
  const cycles = Math.max(0, Math.round(Number(s1Cycles) || 0));
  const soc = Number(socDelta) || 0;

  // Safeguard: open burning or 0 dry cycles voids methane issuance
  const cycleMultiplier = cycles >= 2 ? 1 : cycles === 1 ? 0.5 : 0;
  const eligible = !openBurning && cycles >= 1;

  const annualMethaneTco2e = eligible
    ? Number((areaHa * awdCh4FactorTco2ePerHa * cycleMultiplier).toFixed(2))
    : 0;
  const annualSoilCarbonTco2e = eligible && soc > 0
    ? Number((areaHa * soc * CO2_PER_C).toFixed(2))
    : 0;
  const annualTotalTco2e = Number((annualMethaneTco2e + annualSoilCarbonTco2e).toFixed(2));
  const tenYearTotalTco2e = Number((annualTotalTco2e * 10).toFixed(2));

  const annualGrossUsd = Number((annualTotalTco2e * carbonPriceUsdPerTonne).toFixed(2));
  const tenYearGrossUsd = Number((tenYearTotalTco2e * carbonPriceUsdPerTonne).toFixed(2));

  const payload = {
    schema: 'agros.verra.dmrv.union.v1',
    reportId: `AGROS-DMRV-${issuedAt.slice(0, 10).replace(/-/g, '')}-${String(upazila.id || 'upz').toUpperCase().slice(0, 4)}`,
    issuedAt,
    provenance: ['PROJECTION', 'ASSUMPTION', 'MODEL'],
    upazila: {
      id: upazila.id,
      nameEn: upazila.name?.en || 'Godagari',
      nameBn: upazila.name?.bn || 'গোদাগাড়ী',
      districtEn: upazila.district?.en || 'Rajshahi',
    },
    scope: {
      registeredParcelsInStore: parcelsCount,
      modeledAwdAreaHa: areaHa,
      sentinel1DryCyclesDetected: cycles,
      icbmSocDeltaMgHaYr: soc,
      openResidueBurningDetected: Boolean(openBurning),
    },
    assumptions: {
      awdCh4FactorTco2ePerHaYr: awdCh4FactorTco2ePerHa,
      carbonPriceUsdPerTco2e: carbonPriceUsdPerTonne,
      icbmHorizonYears: 10,
      revenueSplit: { farmerPct: 60, aggregatorPct: 25, agrosPct: 15 },
    },
    emissionsAndRevenue: {
      eligible,
      annualMethaneReductionTco2e: annualMethaneTco2e,
      annualSoilCarbonTco2e,
      annualTotalTco2e,
      tenYearTotalTco2e,
      annualGrossUsd,
      tenYearGrossUsd,
      annualSplitUsd: {
        farmer60Usd: Number((annualGrossUsd * 0.6).toFixed(2)),
        aggregator25Usd: Number((annualGrossUsd * 0.25).toFixed(2)),
        agros15Usd: Number((annualGrossUsd * 0.15).toFixed(2)),
      },
    },
    certificationStatus: 'NOT_YET_VERRA_CERTIFIED',
    certificationGapDisclosure:
      'Modeled projection using IPCC Tier 1 AWD and ICBM 10-year SOC parameters. NOT yet Verra-certified; requires independent VVB audit and Verra VM0051 registration before credit issuance.',
  };

  const sha256Seal = await sha256Hex(payload);
  return { ...payload, sha256Seal };
}
