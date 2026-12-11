// Surakkha-FL: simulated Flower federated learning (FL) hub monitoring for Bangladeshi cooperatives, iFarmer hubs,
// and DAE SAAO blocks. Raw field photos and voice clips never leave the device/hub; only DP-noised LoRA and
// classifier-head deltas are aggregated under an epsilon <= 0.5 privacy budget and revocable Bangla/English voice
// consent. Pure, deterministic, no React, no network. All telemetry/weights are explicitly tagged SIMULATED / ASSUMPTION.

export const SURAKKHA_PROVENANCE = ['SIMULATED', 'ASSUMPTION'];
export const MAX_EPSILON = 0.5;
export const DEFAULT_DELTA_DP = 1e-5;
export const MIN_COHORT_SIZE = 5;
export const HUB_TYPES = ['cooperative', 'ifarmer', 'saao'];

export const CONSENT_PROMPTS = {
  bn: {
    phrase: 'আমি সুরক্ষা-এফএল সম্মতি দিচ্ছি',
    notice: 'আপনার ফোনেই রোগ শনাক্তের মডেল শিখবে; কোনো ছবি বা কণ্ঠস্বর বাইরে পাঠানো হবে না। শুধু গাণিতিক ওজন যাবে (ε ≤ ০.৫)। আপনি যেকোনো সময় না বলতে পারেন।',
  },
  en: {
    phrase: 'I consent to Surakkha-FL',
    notice: 'Model updates train on your hub/device only; no photos or voice clips leave. Only DP-protected weight deltas (ε ≤ 0.5) are shared, and you may revoke consent anytime.',
  },
};

export const DEFAULT_SURAKKHA_HUBS = [
  {
    id: 'hub-godagari-coop',
    name: { bn: 'গোদাগাড়ী কৃষক সমবায় হাব', en: 'Godagari Farmers Cooperative Hub' },
    type: 'cooperative',
    upazila: 'godagari',
    participants: 38,
    epsilonSpent: 0.32,
    loraRank: 8,
    headClasses: 12,
    lastRound: 4,
    dominantSignal: 'blast',
    consent: { granted: true, revoked: false, lang: 'bn', recordedAt: '2026-11-28T09:15:00Z', phraseMatched: true, method: 'voice' },
  },
  {
    id: 'hub-dhamrai-saao',
    name: { bn: 'ধামরাই উপসহকারী কৃষি ব্লক হাব', en: 'Dhamrai SAAO Block Hub' },
    type: 'saao',
    upazila: 'dhamrai',
    participants: 24,
    epsilonSpent: 0.28,
    loraRank: 8,
    headClasses: 12,
    lastRound: 4,
    dominantSignal: 'late_blight',
    consent: { granted: true, revoked: false, lang: 'bn', recordedAt: '2026-11-29T10:30:00Z', phraseMatched: true, method: 'voice' },
  },
  {
    id: 'hub-dacope-ifarmer',
    name: { bn: 'দাকোপ আই-ফার্মার কেন্দ্র', en: 'Dacope iFarmer Center' },
    type: 'ifarmer',
    upazila: 'dacope',
    participants: 19,
    epsilonSpent: 0.41,
    loraRank: 8,
    headClasses: 12,
    lastRound: 4,
    dominantSignal: 'salinity_stress',
    consent: { granted: true, revoked: false, lang: 'en', recordedAt: '2026-11-30T08:00:00Z', phraseMatched: true, method: 'voice' },
  },
  {
    id: 'hub-gowainghat-haor',
    name: { bn: 'গোয়াইনঘাট হাওর সমবায়', en: 'Gowainghat Haor Cooperative' },
    type: 'cooperative',
    upazila: 'gowainghat',
    participants: 14,
    epsilonSpent: 0.19,
    loraRank: 8,
    headClasses: 12,
    lastRound: 3,
    dominantSignal: 'bph',
    consent: { granted: true, revoked: false, lang: 'bn', recordedAt: '2026-12-01T07:45:00Z', phraseMatched: true, method: 'voice' },
  },
];

const roundTo = (v, dp = 6) => {
  const f = 10 ** dp;
  return Math.round(v * f) / f;
};

const deterministicNoise = (seed, idx) => {
  const x = Math.sin(seed * 9301 + idx * 49297 + 233) * 10000;
  return x - Math.floor(x) - 0.5;
};

/**
 * Validate revocable Bangla/English voice consent for Surakkha-FL participation.
 * Returns status, bilingual prompt, and explicit eligibility flag.
 */
export function validateVoiceConsent(consent) {
  const lang = consent?.lang === 'en' ? 'en' : 'bn';
  const prompt = CONSENT_PROMPTS[lang];
  if (!consent || typeof consent !== 'object') {
    return { eligible: false, status: 'missing', lang, reasons: ['FL_CONSENT_MISSING'], prompt, provenance: 'RULE', tags: ['RULE'] };
  }
  if (consent.revoked === true) {
    return { eligible: false, status: 'revoked', lang, reasons: ['FL_CONSENT_REVOKED'], prompt, revokedAt: consent.revokedAt ?? null, provenance: 'RULE', tags: ['RULE'] };
  }
  const reasons = [];
  if (consent.granted !== true) reasons.push('FL_CONSENT_NOT_GRANTED');
  if (consent.phraseMatched !== true) reasons.push('FL_VOICE_PHRASE_UNMATCHED');
  if (!consent.recordedAt || Number.isNaN(Date.parse(consent.recordedAt))) reasons.push('FL_CONSENT_TIMESTAMP_INVALID');
  if (!['bn', 'en'].includes(consent.lang)) reasons.push('FL_CONSENT_LANG_UNSUPPORTED');
  return {
    eligible: reasons.length === 0,
    status: reasons.length === 0 ? 'active' : 'invalid',
    lang,
    reasons,
    prompt,
    recordedAt: consent.recordedAt ?? null,
    provenance: 'RULE',
    tags: ['RULE'],
  };
}

/**
 * Produce an immutable revoked voice consent record.
 */
export function revokeVoiceConsent(consent, { at = new Date().toISOString(), reason = 'farmer_opt_out' } = {}) {
  const base = consent && typeof consent === 'object' ? consent : { lang: 'bn' };
  return {
    ...base,
    granted: false,
    revoked: true,
    revokedAt: at,
    revokedReason: reason,
  };
}

/**
 * Deterministic differential-privacy budget accountant enforcing epsilon <= maxEpsilon (default 0.5).
 */
export function computeDpAccounting({
  roundDeltas = [],
  maxEpsilon = MAX_EPSILON,
  delta = DEFAULT_DELTA_DP,
  noiseMultiplier = 1.25,
  clipNorm = 1.0,
} = {}) {
  let epsilonSpent = 0;
  let participantsTotal = 0;
  const roundsAllowed = [];
  const roundsBlocked = [];

  for (let i = 0; i < roundDeltas.length; i++) {
    const r = roundDeltas[i] ?? {};
    const eps = Math.max(0, Number(r.epsilon) || 0);
    const participants = Math.max(0, Math.round(Number(r.participants) || 0));
    if (epsilonSpent + eps > maxEpsilon + 1e-12) {
      roundsBlocked.push({
        round: r.round ?? i + 1,
        requestedEpsilon: roundTo(eps, 4),
        projectedTotal: roundTo(epsilonSpent + eps, 4),
        rule: 'FL_EPSILON_CAP',
      });
      continue;
    }
    epsilonSpent = roundTo(epsilonSpent + eps, 6);
    participantsTotal += participants;
    roundsAllowed.push({
      round: r.round ?? i + 1,
      epsilon: roundTo(eps, 4),
      cumulativeEpsilon: epsilonSpent,
      participants,
    });
  }

  const remainingEpsilon = roundTo(Math.max(0, maxEpsilon - epsilonSpent), 6);
  const sigma = roundTo(Math.max(0, noiseMultiplier) * Math.max(0.01, clipNorm), 4);
  return {
    epsilonSpent,
    maxEpsilon,
    remainingEpsilon,
    delta,
    sigma,
    clipNorm,
    noiseMultiplier,
    withinBudget: epsilonSpent <= maxEpsilon + 1e-12 && roundsBlocked.length === 0,
    budgetExceeded: roundsBlocked.length > 0 || epsilonSpent > maxEpsilon + 1e-12,
    roundsCompleted: roundsAllowed.length,
    roundsAllowed,
    roundsBlocked,
    participantsTotal,
    provenance: 'SIMULATED',
    tags: ['SIMULATED', 'RULE'],
  };
}

/**
 * Summarize a simulated Flower LoRA + classifier-head delta update for a single hub.
 * Never touches raw images/audio; enforces minimum cohort size and epsilon <= 0.5.
 */
export function summarizeLoraDelta({
  hubId = 'hub-unknown',
  round = 1,
  rank = 8,
  inputDim = 128,
  numClasses = 12,
  sampleCount = 0,
  clipNorm = 1.0,
  epsilon = 0.08,
  seed = 42,
} = {}) {
  const safeRank = Math.max(1, Math.round(rank));
  const safeDim = Math.max(8, Math.round(inputDim));
  const safeClasses = Math.max(2, Math.round(numClasses));
  const loraParams = 2 * safeRank * safeDim;
  const headParams = safeDim * safeClasses + safeClasses;
  const totalUpdateParams = loraParams + headParams;

  const rawWeights = Array.from({ length: 6 }, (_, i) => roundTo(deterministicNoise(seed + round, i) * 0.45, 5));
  const rawNorm = Math.sqrt(rawWeights.reduce((acc, w) => acc + w * w, 0));
  const scale = rawNorm > clipNorm && rawNorm > 0 ? clipNorm / rawNorm : 1;
  const previewWeights = rawWeights.map((w) => roundTo(w * scale, 5));
  const clippedNorm = roundTo(Math.sqrt(previewWeights.reduce((acc, w) => acc + w * w, 0)), 5);

  const reasons = [];
  if (sampleCount < MIN_COHORT_SIZE) reasons.push('FL_COHORT_BELOW_MINIMUM');
  if (epsilon <= 0 || epsilon > MAX_EPSILON) reasons.push('FL_EPSILON_OUT_OF_RANGE');

  return {
    hubId,
    round,
    accepted: reasons.length === 0,
    reasons,
    sampleCount,
    epsilon: roundTo(epsilon, 4),
    loraRank: safeRank,
    loraParams,
    headParams,
    totalUpdateParams,
    payloadBytes: totalUpdateParams * 4,
    quantizedInt8Bytes: totalUpdateParams,
    rawNorm: roundTo(rawNorm, 5),
    clippedNorm,
    clipNorm,
    previewWeights,
    rawDataUploaded: false,
    provenance: 'SIMULATED',
    tags: ['SIMULATED', 'ASSUMPTION'],
  };
}

/**
 * Aggregate a simulated Flower FedAvg round across consented hubs within the DP epsilon <= 0.5 budget.
 */
export function aggregateFederatedRound({
  hubs = [],
  round = 1,
  maxEpsilon = MAX_EPSILON,
  minCohort = MIN_COHORT_SIZE,
  epsilonPerRound = 0.08,
} = {}) {
  const accepted = [];
  const dropped = [];
  const signalCounts = {};

  for (const h of hubs) {
    const consentCheck = validateVoiceConsent(h?.consent);
    if (!consentCheck.eligible) {
      dropped.push({ hubId: h?.id ?? 'unknown', reasons: consentCheck.reasons });
      continue;
    }
    const participants = Math.max(0, Math.round(Number(h.participants) || 0));
    if (participants < minCohort) {
      dropped.push({ hubId: h.id, reasons: ['FL_COHORT_BELOW_MINIMUM'] });
      continue;
    }
    const priorEps = Math.max(0, Number(h.epsilonSpent) || 0);
    const nextEps = roundTo(priorEps + epsilonPerRound, 4);
    if (nextEps > maxEpsilon + 1e-12) {
      dropped.push({ hubId: h.id, reasons: ['FL_EPSILON_CAP'] });
      continue;
    }
    const delta = summarizeLoraDelta({
      hubId: h.id,
      round,
      rank: h.loraRank ?? 8,
      numClasses: h.headClasses ?? 12,
      sampleCount: participants,
      epsilon: epsilonPerRound,
      seed: h.id.split('').reduce((a, c) => a + c.charCodeAt(0), 0),
    });
    accepted.push({
      hubId: h.id,
      upazila: h.upazila ?? null,
      type: h.type ?? 'cooperative',
      participants,
      priorEpsilon: priorEps,
      newEpsilon: nextEps,
      dominantSignal: h.dominantSignal ?? null,
      delta,
    });
    if (h.dominantSignal) {
      signalCounts[h.dominantSignal] = (signalCounts[h.dominantSignal] ?? 0) + participants;
    }
  }

  const totalParticipants = accepted.reduce((a, h) => a + h.participants, 0);
  const weightedNorm = totalParticipants > 0
    ? roundTo(accepted.reduce((a, h) => a + h.delta.clippedNorm * h.participants, 0) / totalParticipants, 5)
    : 0;
  const maxHubEpsilon = accepted.length ? Math.max(...accepted.map((h) => h.newEpsilon)) : 0;

  return {
    round,
    framework: 'Flower (FedAvg + DP-LoRA Simulation)',
    acceptedHubs: accepted.length,
    droppedHubs: dropped.length,
    accepted,
    dropped,
    totalParticipants,
    weightedClippedNorm: weightedNorm,
    maxHubEpsilon,
    maxEpsilonAllowed: maxEpsilon,
    withinPrivacyBudget: maxHubEpsilon <= maxEpsilon + 1e-12,
    radarSignals: signalCounts,
    provenance: 'SIMULATED',
    tags: ['SIMULATED', 'ASSUMPTION'],
  };
}

/**
 * Summarize Surakkha-FL hub monitoring status for officer Alerts and Institutional dashboards.
 */
export function hubMonitoringSummary(hubs = DEFAULT_SURAKKHA_HUBS, { maxEpsilon = MAX_EPSILON } = {}) {
  let activeHubs = 0;
  let consentedFarmers = 0;
  let maxEpsilonObserved = 0;
  let totalLoraBytes = 0;

  const rows = hubs.map((h) => {
    const consent = validateVoiceConsent(h?.consent);
    const eps = Math.max(0, Number(h?.epsilonSpent) || 0);
    const withinCap = eps <= maxEpsilon + 1e-12;
    const active = consent.eligible && withinCap && (h.participants ?? 0) >= MIN_COHORT_SIZE;
    if (active) {
      activeHubs += 1;
      consentedFarmers += h.participants ?? 0;
    }
    if (eps > maxEpsilonObserved) maxEpsilonObserved = eps;
    const deltaMeta = summarizeLoraDelta({
      hubId: h.id,
      round: h.lastRound ?? 1,
      rank: h.loraRank ?? 8,
      numClasses: h.headClasses ?? 12,
      sampleCount: h.participants ?? 0,
      epsilon: Math.min(maxEpsilon, eps || 0.08),
    });
    totalLoraBytes += deltaMeta.payloadBytes;
    return {
      id: h.id,
      name: h.name,
      type: h.type,
      upazila: h.upazila,
      participants: h.participants ?? 0,
      epsilonSpent: eps,
      withinPrivacyCap: withinCap,
      consentStatus: consent.status,
      active,
      dominantSignal: h.dominantSignal ?? null,
      payloadBytes: deltaMeta.payloadBytes,
      quantizedInt8Bytes: deltaMeta.quantizedInt8Bytes,
    };
  });

  return {
    totalHubs: rows.length,
    activeHubs,
    consentedFarmers,
    maxEpsilonObserved: roundTo(maxEpsilonObserved, 4),
    epsilonCap: maxEpsilon,
    allWithinPrivacyCap: maxEpsilonObserved <= maxEpsilon + 1e-12,
    totalLoraBytes,
    rows,
    provenance: 'SIMULATED',
    tags: ['SIMULATED', 'ASSUMPTION'],
  };
}
