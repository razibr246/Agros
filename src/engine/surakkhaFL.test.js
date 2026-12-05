import test from 'node:test';
import assert from 'node:assert/strict';
import {
  MAX_EPSILON,
  MIN_COHORT_SIZE,
  DEFAULT_SURAKKHA_HUBS,
  CONSENT_PROMPTS,
  validateVoiceConsent,
  revokeVoiceConsent,
  computeDpAccounting,
  summarizeLoraDelta,
  aggregateFederatedRound,
  hubMonitoringSummary,
} from './surakkhaFL.js';

test('validateVoiceConsent handles valid Bangla/English voice consent and revocation', () => {
  const validBn = validateVoiceConsent({
    granted: true,
    revoked: false,
    lang: 'bn',
    recordedAt: '2026-12-01T08:00:00Z',
    phraseMatched: true,
  });
  assert.equal(validBn.eligible, true);
  assert.equal(validBn.status, 'active');
  assert.equal(validBn.prompt.phrase, CONSENT_PROMPTS.bn.phrase);

  const validEn = validateVoiceConsent({
    granted: true,
    revoked: false,
    lang: 'en',
    recordedAt: '2026-12-01T08:00:00Z',
    phraseMatched: true,
  });
  assert.equal(validEn.eligible, true);
  assert.equal(validEn.prompt.phrase, CONSENT_PROMPTS.en.phrase);

  const revoked = revokeVoiceConsent({ granted: true, lang: 'bn', recordedAt: '2026-12-01T08:00:00Z', phraseMatched: true }, { at: '2026-12-02T09:00:00Z' });
  const checkRevoked = validateVoiceConsent(revoked);
  assert.equal(checkRevoked.eligible, false);
  assert.equal(checkRevoked.status, 'revoked');
  assert.deepEqual(checkRevoked.reasons, ['FL_CONSENT_REVOKED']);

  const missing = validateVoiceConsent(null);
  assert.equal(missing.eligible, false);
  assert.equal(missing.status, 'missing');

  const invalid = validateVoiceConsent({ granted: true, lang: 'fr', phraseMatched: false, recordedAt: 'not-a-date' });
  assert.equal(invalid.eligible, false);
  assert.ok(invalid.reasons.includes('FL_VOICE_PHRASE_UNMATCHED'));
  assert.ok(invalid.reasons.includes('FL_CONSENT_TIMESTAMP_INVALID'));
  assert.ok(invalid.reasons.includes('FL_CONSENT_LANG_UNSUPPORTED'));
});

test('computeDpAccounting enforces epsilon <= 0.5 privacy cap deterministically', () => {
  const dp = computeDpAccounting({
    roundDeltas: [
      { round: 1, epsilon: 0.15, participants: 20 },
      { round: 2, epsilon: 0.20, participants: 22 },
      { round: 3, epsilon: 0.12, participants: 24 },
      { round: 4, epsilon: 0.10, participants: 24 }, // pushes cumulative to 0.57 > 0.50 -> blocked
    ],
  });
  assert.equal(dp.maxEpsilon, MAX_EPSILON);
  assert.equal(dp.epsilonSpent, 0.47);
  assert.equal(dp.remainingEpsilon, 0.03);
  assert.equal(dp.roundsCompleted, 3);
  assert.equal(dp.roundsBlocked.length, 1);
  assert.equal(dp.roundsBlocked[0].rule, 'FL_EPSILON_CAP');
  assert.equal(dp.budgetExceeded, true);
  assert.equal(dp.withinBudget, false);
  assert.equal(dp.provenance, 'SIMULATED');

  const okDp = computeDpAccounting({
    roundDeltas: [
      { round: 1, epsilon: 0.25, participants: 18 },
      { round: 2, epsilon: 0.25, participants: 20 },
    ],
  });
  assert.equal(okDp.epsilonSpent, 0.5);
  assert.equal(okDp.withinBudget, true);
  assert.equal(okDp.remainingEpsilon, 0);
});

test('summarizeLoraDelta computes exact parameter counts, clipping, and k-anonymity guard', () => {
  const d1 = summarizeLoraDelta({ hubId: 'h1', round: 2, rank: 8, inputDim: 128, numClasses: 12, sampleCount: 15, epsilon: 0.1, seed: 7 });
  const d2 = summarizeLoraDelta({ hubId: 'h1', round: 2, rank: 8, inputDim: 128, numClasses: 12, sampleCount: 15, epsilon: 0.1, seed: 7 });
  assert.deepEqual(d1, d2);
  assert.equal(d1.loraParams, 2 * 8 * 128);
  assert.equal(d1.headParams, 128 * 12 + 12);
  assert.equal(d1.totalUpdateParams, d1.loraParams + d1.headParams);
  assert.equal(d1.payloadBytes, d1.totalUpdateParams * 4);
  assert.equal(d1.rawDataUploaded, false);
  assert.equal(d1.accepted, true);
  assert.ok(d1.clippedNorm <= 1.00001);

  const tooSmall = summarizeLoraDelta({ hubId: 'h2', sampleCount: MIN_COHORT_SIZE - 1, epsilon: 0.6 });
  assert.equal(tooSmall.accepted, false);
  assert.ok(tooSmall.reasons.includes('FL_COHORT_BELOW_MINIMUM'));
  assert.ok(tooSmall.reasons.includes('FL_EPSILON_OUT_OF_RANGE'));
});

test('aggregateFederatedRound filters unconsented, under-cohort, and over-epsilon hubs', () => {
  const customHubs = [
    ...DEFAULT_SURAKKHA_HUBS,
    {
      id: 'hub-revoked',
      type: 'cooperative',
      upazila: 'godagari',
      participants: 20,
      epsilonSpent: 0.10,
      dominantSignal: 'blast',
      consent: revokeVoiceConsent(DEFAULT_SURAKKHA_HUBS[0].consent),
    },
    {
      id: 'hub-tiny',
      type: 'ifarmer',
      upazila: 'dacope',
      participants: 2,
      epsilonSpent: 0.10,
      consent: DEFAULT_SURAKKHA_HUBS[0].consent,
    },
    {
      id: 'hub-near-cap',
      type: 'saao',
      upazila: 'dhamrai',
      participants: 15,
      epsilonSpent: 0.46,
      consent: DEFAULT_SURAKKHA_HUBS[0].consent,
    },
  ];

  const roundRes = aggregateFederatedRound({ hubs: customHubs, round: 5, epsilonPerRound: 0.08 });
  assert.equal(roundRes.acceptedHubs, 4);
  assert.equal(roundRes.droppedHubs, 3);
  assert.equal(roundRes.withinPrivacyBudget, true);
  assert.ok(roundRes.maxHubEpsilon <= 0.5);
  assert.equal(roundRes.provenance, 'SIMULATED');
  assert.ok(roundRes.radarSignals.blast > 0);
});

test('hubMonitoringSummary summarizes default hubs with strict provenance', () => {
  const summary = hubMonitoringSummary();
  assert.equal(summary.totalHubs, 4);
  assert.equal(summary.activeHubs, 4);
  assert.equal(summary.allWithinPrivacyCap, true);
  assert.ok(summary.maxEpsilonObserved <= MAX_EPSILON);
  assert.equal(summary.consentedFarmers, 38 + 24 + 19 + 14);
  assert.ok(summary.tags.includes('SIMULATED'));
});
