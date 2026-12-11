import test from 'node:test';
import assert from 'node:assert/strict';
import {
  PDPA_PURPOSES,
  RECTIFICATION_SLA_DAYS,
  MIN_TRACE_RETENTION_DAYS,
  ANNEX_III_RISK_REGISTER,
  createPdpaConsentState,
  updatePdpaPurposeToggle,
  revokePdpaConsent,
  validatePdpaProcessing,
  executeRightToErasure,
  requestRectification,
  resolveRectification,
  checkRectificationSla,
  validateArt50Disclosure,
  evaluateArt14OversightGate,
  auditTraceRetention,
  validateAgRaiNonTenureDenial,
  validateVm0051Compliance,
} from './compliance.js';

test('BD PDPA 2026 Law 63 consent state machine enforces unbundled opt-ins and Right to Erasure', () => {
  const init = createPdpaConsentState({
    farmerId: 'f-godagari-1',
    onboardingAccepted: true,
    lang: 'bn',
    at: '2026-12-01T08:00:00Z',
    purposes: { advisory: true }, // unbundled: insurer & carbon_dmrv remain false!
  });
  assert.equal(PDPA_PURPOSES.length, 4);
  assert.equal(validatePdpaProcessing(init, 'advisory').allowed, true);
  assert.equal(validatePdpaProcessing(init, 'insurer').allowed, false);
  assert.equal(validatePdpaProcessing(init, 'carbon_dmrv').allowed, false);

  const toggled = updatePdpaPurposeToggle(init, 'carbon_dmrv', true, { at: '2026-12-02T08:00:00Z' });
  assert.equal(toggled.ok, true);
  assert.equal(validatePdpaProcessing(toggled.state, 'carbon_dmrv').allowed, true);

  const revoked = revokePdpaConsent(toggled.state, { at: '2026-12-03T08:00:00Z' });
  assert.equal(validatePdpaProcessing(revoked, 'advisory').reason, 'PDPA_CONSENT_REVOKED');
  assert.equal(validatePdpaProcessing(revoked, 'carbon_dmrv').allowed, false);

  const erased = executeRightToErasure(
    { id: 'f-godagari-1', name: 'Rahim', phone: '01700000000', nid: '123456', boundary: { type: 'Polygon' }, callTranscripts: ['hi'] },
    toggled.state,
    { at: '2026-12-03T10:00:00Z' },
  );
  assert.equal(erased.sanitizedProfile.name, null);
  assert.equal(erased.sanitizedProfile.phone, null);
  assert.equal(erased.sanitizedProfile.nid, null);
  assert.equal(erased.sanitizedProfile.boundary, null);
  assert.equal(erased.sanitizedProfile.callTranscripts.length, 0);
  assert.equal(erased.erasureReceipt.piiRemaining, false);
  assert.equal(validatePdpaProcessing(erased.consentState, 'advisory').reason, 'PDPA_ERASED');
  assert.equal(updatePdpaPurposeToggle(erased.consentState, 'advisory', true).ok, false);
});

test('BD PDPA 2026 30-day rectification SLA detects overdue and compliant resolutions', () => {
  const req = requestRectification({
    id: 'rect-10',
    field: 'soil_ph',
    currentValue: 5.1,
    requestedValue: 5.8,
    at: '2026-11-01T00:00:00Z',
  });
  assert.equal(req.slaDays, RECTIFICATION_SLA_DAYS);

  const day10 = checkRectificationSla(req, '2026-11-11T00:00:00Z');
  assert.equal(day10.overdue, false);
  assert.equal(day10.daysRemaining, 20);
  assert.equal(day10.slaCompliant, true);

  const day35 = checkRectificationSla(req, '2026-12-06T00:00:00Z');
  assert.equal(day35.overdue, true);
  assert.equal(day35.slaCompliant, false);

  const resolvedOnTime = resolveRectification(req, { status: 'approved', resolvedBy: 'saao-1', at: '2026-11-20T00:00:00Z' });
  const slaResolved = checkRectificationSla(resolvedOnTime, '2026-12-10T00:00:00Z');
  assert.equal(slaResolved.slaCompliant, true);
  assert.equal(slaResolved.overdue, false);
});

test('EU AI Act Art. 50 disclosure, Annex III register, Art. 14 human gate, and >=180d trace retention', () => {
  assert.ok(ANNEX_III_RISK_REGISTER.length >= 4);

  const art50Fail = validateArt50Disclosure({ surface: 'chakra', disclosureShown: false, isAiGenerated: true, lang: 'bn' });
  assert.equal(art50Fail.compliant, false);
  assert.ok(art50Fail.noticeText.includes('Art. 50'));

  const art50Ok = validateArt50Disclosure({ surface: 'voice_ivr', disclosureShown: true, isAiGenerated: true, lang: 'en' });
  assert.equal(art50Ok.compliant, true);

  // Art. 14 blocks autonomous insurance payout / broadcast / abstained spray
  const blocked = evaluateArt14OversightGate({ actionType: 'insurance_payout_release', humanApproved: false });
  assert.equal(blocked.allowed, false);
  assert.ok(blocked.violations.includes('ART14_HUMAN_APPROVAL_REQUIRED'));

  const abstainedBlocked = evaluateArt14OversightGate({ actionType: 'notify', abstained: true, humanApproved: false });
  assert.equal(abstainedBlocked.allowed, false);
  assert.ok(abstainedBlocked.violations.includes('CONFORMAL_ABSTENTION_REQUIRES_SAAO_REVIEW'));

  const approved = evaluateArt14OversightGate({
    actionType: 'officer_advisory_broadcast',
    humanApproved: true,
    reviewerRole: 'officer',
    reviewerId: 'uao-godagari',
    reviewedAt: '2026-12-03T10:00:00Z',
  });
  assert.equal(approved.allowed, true);

  const nonGated = evaluateArt14OversightGate({ actionType: 'notify', abstained: false });
  assert.equal(nonGated.allowed, true);
  assert.equal(nonGated.requiresHumanGate, false);

  // >= 180 day trace retention audit
  const retentionOk = auditTraceRetention({
    retentionPolicyDays: MIN_TRACE_RETENTION_DAYS,
    now: '2026-12-03T00:00:00Z',
    traces: [
      { id: 't1', at: '2026-06-01T00:00:00Z', model: 'gemini-4-hydrogen', latencyMs: 410, guardrailsChecked: true },
      { id: 't2', at: '2026-12-02T00:00:00Z', model: 'offline-brain', latencyMs: 12, guardrailsChecked: true },
    ],
  });
  assert.equal(retentionOk.compliant, true);
  assert.ok(retentionOk.oldestTraceAgeDays >= 180);

  const retentionFail = auditTraceRetention({
    retentionPolicyDays: 90,
    now: '2026-12-03T00:00:00Z',
    traces: [{ id: 't3', at: '2026-12-01T00:00:00Z' }],
    purgedRecords: [{ id: 't0', at: '2026-10-01T00:00:00Z', purgedAt: '2026-11-15T00:00:00Z' }],
  });
  assert.equal(retentionFail.compliant, false);
  assert.equal(retentionFail.violations.length, 3);
});

test('FAO Ag-RAI non-tenure-denial and Verra VM0051 v1.1 compliance validators', () => {
  const sharecropperOk = validateAgRaiNonTenureDenial({ hasLandTitle: false, boundarySource: 'none', advisoryRequested: true, accessBlocked: false });
  assert.equal(sharecropperOk.compliant, true);
  assert.equal(sharecropperOk.tenureFreeAdvisoryOk, true);

  const tenureDenied = validateAgRaiNonTenureDenial({ hasLandTitle: false, boundarySource: 'none', advisoryRequested: true, accessBlocked: true });
  assert.equal(tenureDenied.compliant, false);

  const pdpaCarbon = createPdpaConsentState({ onboardingAccepted: true, purposes: { carbon_dmrv: true } });
  const vmOk = validateVm0051Compliance({
    pdpaState: pdpaCarbon,
    socSafeguards: { passed: true, blockers: [] },
    triangulation: { verified: true },
  });
  assert.equal(vmOk.compliant, true);

  const vmBadSplit = validateVm0051Compliance({
    pdpaState: pdpaCarbon,
    socSafeguards: { passed: true },
    triangulation: { verified: true },
    splitRatios: { farmer: 0.40, aggregator: 0.40, agros: 0.20 },
  });
  assert.equal(vmBadSplit.compliant, false);
  assert.ok(vmBadSplit.violations.includes('VM0051_FARMER_SPLIT_FLOOR_VIOLATION'));
});
