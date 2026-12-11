// Verra VM0051 v1.1 Alternate Wetting & Drying (AWD) dMRV Ledger logic:
//   - Triangulates 6-day Sentinel-1 SAR + 10m Sentinel-2 NDWI + geo-timestamped 15cm pani-pipe logs
//   - Enforces VM0051 v1.1 SOC, residue, peatland, and flowering-stress safeguards
//   - Applies transparent 60% farmer bKash / 25% aggregator / 15% Agros split
//   - Hash-chains issuance entries for tamper-evident auditability
//
// Pure, deterministic, no React. Projections & simulated payouts are tagged PROJECTION / ASSUMPTION / SIMULATED.

import { distanceM } from './landgeom.js';

export const VM0051_SPLIT = { farmer: 0.60, aggregator: 0.25, agros: 0.15 };
export const BASELINE_CH4_TCO2E_PER_HA_SEASON = 3.2; // ASSUMPTION: continuous-flood Boro CH4 baseline
export const AWD_REDUCTION_FACTOR_DEFAULT = 0.45; // ASSUMPTION: multi-cycle AWD methane reduction
export const DEFAULT_CARBON_PRICE_USD = 14;
export const DEFAULT_MAX_GEO_DRIFT_M = 150;

const round3 = (v) => Math.round(v * 1000) / 1000;
const round2 = (v) => Math.round(v * 100) / 100;

// Fast deterministic 53-bit hash (matching chakra.js pattern) for synchronous pure ledger chains.
function hash53(str, seed = 0) {
  let h1 = 0xdeadbeef ^ seed;
  let h2 = 0x41c6ce57 ^ seed;
  for (let i = 0; i < str.length; i++) {
    const ch = str.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(36);
}

/**
 * Triangulate 6-day Sentinel-1 SAR, 10m Sentinel-2 NDWI, and geo-timestamped 15cm pani-pipe logs.
 * Requires >= 2 independent signals confirming >= 1 dry-down cycle (including S1 SAR or valid pani-pipe logs).
 */
export function triangulateAwdEvidence({
  s1DryCycles = 0,
  s2NdwiDryCycles = 0,
  s2CloudPct = 0,
  paniPipeLogs = [],
  parcelCentroid = null, // { lat, lon }
  maxGeoDriftM = DEFAULT_MAX_GEO_DRIFT_M,
} = {}) {
  const validLogs = [];
  const rejectedLogs = [];

  for (const log of paniPipeLogs ?? []) {
    if (!log || typeof log !== 'object') {
      rejectedLogs.push({ reason: 'LOG_MALFORMED' });
      continue;
    }
    const tsOk = Boolean(log.at) && !Number.isNaN(Date.parse(log.at));
    const levelOk = typeof log.waterLevelCm === 'number' && Number.isFinite(log.waterLevelCm);
    const hasCoords = typeof log.lat === 'number' && typeof log.lon === 'number';
    if (!tsOk || !levelOk || !hasCoords) {
      rejectedLogs.push({ id: log.id ?? null, reason: 'LOG_MISSING_GEO_OR_TIMESTAMP' });
      continue;
    }
    if (parcelCentroid && typeof parcelCentroid.lat === 'number' && typeof parcelCentroid.lon === 'number') {
      const dist = distanceM([parcelCentroid.lat, parcelCentroid.lon], [log.lat, log.lon]);
      if (dist > maxGeoDriftM) {
        rejectedLogs.push({ id: log.id ?? null, reason: 'LOG_OUTSIDE_PARCEL_GEOFENCE', distanceM: Math.round(dist) });
        continue;
      }
    }
    validLogs.push(log);
  }

  const pipeDryTriggers = validLogs.filter((l) => l.waterLevelCm <= -15).length;
  const s1Confirmed = Number(s1DryCycles) >= 1;
  const s2Applicable = Number(s2CloudPct) <= 50;
  const s2Confirmed = s2Applicable && Number(s2NdwiDryCycles) >= 1;
  const paniPipeConfirmed = pipeDryTriggers >= 1;

  const signalsVerified = [s1Confirmed, s2Confirmed, paniPipeConfirmed].filter(Boolean).length;
  const verified = signalsVerified >= 2 && (s1Confirmed || paniPipeConfirmed);
  const triangulationScore = round2(signalsVerified / 3);

  return {
    verified,
    triangulationScore,
    signalsVerified,
    s1Confirmed,
    s2Confirmed,
    s2CloudBlocked: !s2Applicable,
    paniPipeConfirmed,
    pipeDryTriggers,
    validLogsCount: validLogs.length,
    rejectedLogsCount: rejectedLogs.length,
    rejectedLogs,
    provenance: 'MODEL',
    tags: ['SAT', 'RULE'],
  };
}

/**
 * Evaluate Verra VM0051 v1.1 Soil Organic Carbon (SOC) and environmental/agronomic safeguards.
 */
export function checkVm0051SocSafeguards({
  socDeltaMgHaYr = 0,
  strawRetainedPct = 50,
  openBurning = false,
  peatland = false,
  floweringStressDays = 0,
} = {}) {
  const blockers = [];
  const warnings = [];

  const socNonNegative = Number(socDeltaMgHaYr) >= 0;
  if (!socNonNegative) blockers.push('VM0051_SOC_DEPLETION');

  const peatlandSafe = peatland !== true;
  if (!peatlandSafe) blockers.push('VM0051_PEATLAND_EXCLUDED');

  const noBurning = openBurning !== true;
  if (!noBurning) blockers.push('VM0051_OPEN_BURNING_PROHIBITED');

  const residueAdequate = Number(strawRetainedPct) >= 30;
  if (!residueAdequate) warnings.push('VM0051_LOW_RESIDUE_RETENTION');

  const floweringSafe = Number(floweringStressDays) <= 2;
  if (!floweringSafe) blockers.push('VM0051_FLOWERING_DROUGHT_STRESS');

  return {
    passed: blockers.length === 0,
    blockers,
    warnings,
    checks: {
      socNonNegative,
      peatlandSafe,
      noBurning,
      residueAdequate,
      floweringSafe,
    },
    standard: 'Verra VM0051 v1.1',
    provenance: 'RULE',
    tags: ['RULE'],
  };
}

/**
 * Compute projected Verra VM0051 AWD carbon reduction and 60% farmer bKash / 25% aggregator / 15% Agros revenue split.
 */
export function computeDmrvIssuance({
  areaHa = 0.5,
  baselineCh4Tco2eHa = BASELINE_CH4_TCO2E_PER_HA_SEASON,
  reductionFactor = AWD_REDUCTION_FACTOR_DEFAULT,
  uncertaintyDiscount = 0.15,
  bufferPoolPct = 0.10,
  carbonPriceUsd = DEFAULT_CARBON_PRICE_USD,
  bdtPerUsd = 120,
  triangulation = null,
  safeguards = null,
} = {}) {
  const safeArea = Math.max(0, Number(areaHa) || 0);
  const safeBaseline = Math.max(0, Number(baselineCh4Tco2eHa) || 0);
  const safeReduction = Math.min(0.8, Math.max(0, Number(reductionFactor) || 0));
  const safeUncertainty = Math.min(0.5, Math.max(0, Number(uncertaintyDiscount) || 0));
  const safeBuffer = Math.min(0.4, Math.max(0, Number(bufferPoolPct) || 0));
  const safePrice = Math.max(0, Number(carbonPriceUsd) || 0);

  const blockedReasons = [];
  if (triangulation && !triangulation.verified) blockedReasons.push('DMRV_TRIANGULATION_UNVERIFIED');
  if (safeguards && !safeguards.passed) blockedReasons.push(...safeguards.blockers);

  const grossReductionTco2e = round3(safeArea * safeBaseline * safeReduction);
  const netAfterUncertaintyTco2e = round3(grossReductionTco2e * (1 - safeUncertainty));
  const bufferPoolTco2e = round3(netAfterUncertaintyTco2e * safeBuffer);
  const eligible = blockedReasons.length === 0 && safeArea > 0;
  const issuableTco2e = eligible ? round3(Math.max(0, netAfterUncertaintyTco2e - bufferPoolTco2e)) : 0;

  const grossValueUsd = round2(issuableTco2e * safePrice);
  const grossValueBdt = Math.round(grossValueUsd * bdtPerUsd);

  const farmerUsd = round2(grossValueUsd * VM0051_SPLIT.farmer);
  const aggregatorUsd = round2(grossValueUsd * VM0051_SPLIT.aggregator);
  const agrosUsd = round2(grossValueUsd - farmerUsd - aggregatorUsd);

  const farmerBdt = Math.round(grossValueBdt * VM0051_SPLIT.farmer);
  const aggregatorBdt = Math.round(grossValueBdt * VM0051_SPLIT.aggregator);
  const agrosBdt = Math.max(0, grossValueBdt - farmerBdt - aggregatorBdt);

  return {
    eligible,
    blockedReasons,
    areaHa: safeArea,
    grossReductionTco2e,
    netAfterUncertaintyTco2e,
    bufferPoolTco2e,
    issuableTco2e,
    carbonPriceUsd: safePrice,
    grossValueUsd,
    grossValueBdt,
    splitRatios: { ...VM0051_SPLIT },
    split: {
      farmerUsd,
      farmerBdt,
      aggregatorUsd,
      aggregatorBdt,
      agrosUsd,
      agrosBdt,
    },
    payoutChannel: {
      farmer: 'bKash (SIMULATED)',
      aggregator: 'Partner Settlement (SIMULATED)',
      agros: 'Platform Fee (PROJECTION)',
    },
    standard: 'Verra VM0051 v1.1',
    provenance: 'PROJECTION',
    tags: ['PROJECTION', 'ASSUMPTION', 'SIMULATED'],
  };
}

const entryPayload = (e) => JSON.stringify([e.seq, e.at, e.parcelId, e.issuableTco2e, e.farmerBdt, e.triangulationScore, e.prev]);

/**
 * Append a hash-chained Verra VM0051 dMRV entry to the local ledger.
 */
export function appendDmrvLedgerEntry(ledger = [], entry = {}) {
  const last = ledger[ledger.length - 1];
  const record = {
    seq: (last?.seq ?? 0) + 1,
    prev: last?.hash ?? 'genesis-vm0051',
    at: entry.at ?? new Date().toISOString(),
    parcelId: entry.parcelId ?? 'unknown',
    issuableTco2e: entry.issuableTco2e ?? 0,
    farmerBdt: entry.farmerBdt ?? 0,
    triangulationScore: entry.triangulationScore ?? 0,
    provenance: 'SIMULATED',
  };
  record.hash = hash53(entryPayload(record));
  return [...ledger, record];
}

/**
 * Verify hash-chain integrity of a Verra VM0051 dMRV ledger.
 */
export function verifyDmrvLedger(ledger = []) {
  for (let i = 0; i < ledger.length; i++) {
    const e = ledger[i];
    if (hash53(entryPayload(e)) !== e.hash) return { ok: false, brokenAt: e.seq, reason: 'HASH_MISMATCH' };
    if (i > 0 && e.prev !== ledger[i - 1].hash) return { ok: false, brokenAt: e.seq, reason: 'PREV_LINK_BROKEN' };
  }
  return { ok: true, count: ledger.length };
}
