// 2026 Regulatory & Safeguard Compliance Engines for Agros:
//   1. Bangladesh Personal Data Protection Act 2026 (Law 63):
//      - Explicit, revocable onboarding consent & unbundled purpose toggles (advisory / insurer / carbon_dmrv / federated_radar)
//      - Self-service Right to Erasure wipe & anonymized receipt
//      - 30-day statutory Rectification request & SLA checker
//   2. EU AI Act (Regulation (EU) 2024/1689):
//      - Art. 50 AI identity disclosure validator (Bangla & English)
//      - Annex III High-Risk Register
//      - Art. 14 Human-Oversight approval gates (blocks autonomous broadcast, payout, carbon issuance, or abstained spray)
//      - >= 6-month (180-day) execution trace retention audit validator
//   3. FAO Ag-RAI Non-Tenure-Denial & Verra VM0051 v1.1 Safeguard Validators
//
// Pure, deterministic, no React, no network.

export const PDPA_LAW_REF = 'BD Personal Data Protection Act 2026 (Law 63)';
export const PDPA_PURPOSES = ['advisory', 'insurer', 'carbon_dmrv', 'federated_radar'];
export const RECTIFICATION_SLA_DAYS = 30;
export const MIN_TRACE_RETENTION_DAYS = 180; // >= 6 months

const DAY_MS = 864e5;

export const PDPA_PURPOSE_META = {
  advisory: {
    bn: 'আবহাওয়া, সেচ ও ফসল পরামর্শ',
    en: 'Weather, irrigation & crop advisory',
    requiredForCore: false,
  },
  insurer: {
    bn: 'প্যারামেট্রিক বিমা ও বেসিস-রিস্ক যাচাই',
    en: 'Parametric insurance & basis-risk verification',
    requiredForCore: false,
  },
  carbon_dmrv: {
    bn: 'Verra VM0051 কার্বন dMRV ও bKash লভ্যাংশ',
    en: 'Verra VM0051 carbon dMRV & bKash payout split',
    requiredForCore: false,
  },
  federated_radar: {
    bn: 'সুরক্ষা-এফএল গোপনীয়তা-সুরক্ষিত পেস্ট রাডার (ε ≤ ০.৫)',
    en: 'Surakkha-FL privacy-preserving pest radar (ε ≤ 0.5)',
    requiredForCore: false,
  },
};

export const AI_DISCLOSURE_NOTICES = {
  chakra: {
    bn: 'এআই সতর্কতা (EU AI Act Art. 50): এই উত্তরটি চক্র এআই এজেন্ট ও নির্ধারিত কৃষি নিয়মের সমন্বয়ে তৈরি; চূড়ান্ত সিদ্ধান্তে মানুষের তদারকি প্রযোজ্য।',
    en: 'AI Disclosure (EU AI Act Art. 50): Generated with Chakra AI and deterministic agronomy rules; human oversight applies to official actions.',
  },
  crop_doctor: {
    bn: 'এআই সতর্কতা (Art. 50): ছবির ফলাফল এআই মডেলের সহায়তায় তৈরি। অনিশ্চিত হলে কীটনাশকের পরামর্শ লুকিয়ে কৃষি কর্মকর্তার কাছে পাঠানো হয়।',
    en: 'AI Disclosure (Art. 50): Photo assessment is AI-assisted. Uncertain cases abstain from pesticide advice and escalate to an SAAO.',
  },
  voice_ivr: {
    bn: 'এআই সতর্কতা (Art. 50): আপনি একটি এআই কণ্ঠ ও এসএমএস সহায়তাকারীর সাথে কথা বলছেন।',
    en: 'AI Disclosure (Art. 50): You are interacting with an AI voice and SMS assistant.',
  },
  call_note: {
    bn: 'এআই সতর্কতা (Art. 50): কল নোট এআই ট্রান্সক্রিপশন থেকে তৈরি ও অফিসার কর্তৃক যাচাইকৃত।',
    en: 'AI Disclosure (Art. 50): Call notes are AI-transcribed and officer-verified.',
  },
  institutional: {
    bn: 'এআই ও মডেল তথ্য (Art. 50): প্রাতিষ্ঠানিক হিসাবগুলো প্রক্ষেপণ/অনুমান (PROJECTION/ASSUMPTION) এবং বিমা/কার্বন ছাড়পত্রে মানব-অনুমোদন বাধ্যতামূলক।',
    en: 'AI & Model Notice (Art. 50): Institutional outputs are labeled PROJECTION/ASSUMPTION; human approval is required for payouts/issuance.',
  },
};

export const ANNEX_III_RISK_REGISTER = [
  {
    id: 'ANX3_INSURANCE_BASIS_RISK',
    area: 'Parametric Micro-Insurance & Basis-Risk Verification',
    annexCategory: 'Annex III (5)(c) Creditworthiness / Risk Assessment',
    riskTier: 'high',
    hazard: {
      bn: 'উপগ্রহ-ভিত্তিক ভুল সিদ্ধান্তে কৃষকের প্রাপ্য বিমা দাবি বাতিল হওয়া',
      en: 'False negative satellite signal delaying or denying a farmer payout',
    },
    mitigation: {
      bn: 'মেঘলা দিনে S1 SAR ফলব্যাক + ০.২০ বেসিস-রিস্ক থ্রেশহোল্ডে মানব-নিরীক্ষা বাধ্যতামূলক',
      en: 'Cloud-proof S1 SAR fallback + mandatory Art. 14 human adjuster review whenever mismatch > 0.20',
    },
    status: 'mitigated_with_art14_gate',
  },
  {
    id: 'ANX3_OFFICER_TRIAGE_BROADCAST',
    area: 'DAE Officer Triage & Mass Advisory Broadcast',
    annexCategory: 'Annex III Public Extension Decision Support',
    riskTier: 'high',
    hazard: {
      bn: 'ভুল সতর্কবার্তা বা নিষিদ্ধ কীটনাশক গণ-এসএমএস হিসেবে চলে যাওয়া',
      en: 'Erroneous hazard warning or unsafe pesticide advice broadcast to a union',
    },
    mitigation: {
      bn: 'Red-Line ফিল্টার + Golden Facts যাচাই + অফিসারের Art. 14 অনুমোদন ছাড়া প্রেরণ বন্ধ',
      en: 'Red-Line blocklist + Golden Facts check + mandatory officer verdict before any broadcast',
    },
    status: 'mitigated_with_art14_gate',
  },
  {
    id: 'ANX3_VOICE_DIALECT_BIOMETRIC',
    area: 'Bangla Dialect Voice ASR & Surakkha-FL',
    annexCategory: 'BD PDPA Law 63 Voice Data & EU AI Act Art. 50',
    riskTier: 'medium',
    hazard: {
      bn: 'কণ্ঠস্বর অডিও সংরক্ষণ বা আঞ্চলিক উপভাষায় ভুল শ্রুতিলিপি',
      en: 'Unauthorized voice audio retention or regional dialect transcription drift',
    },
    mitigation: {
      bn: 'অডিও সংরক্ষণ নিষিদ্ধ (শুধু SHA-256 হ্যাশ), প্রত্যাহারযোগ্য সম্মতি ও ε ≤ ০.৫ DP',
      en: 'Zero raw audio storage (SHA-256 hash only), revocable voice consent, and ε <= 0.5 DP cap',
    },
    status: 'mitigated',
  },
  {
    id: 'ANX3_CONFORMAL_CROP_DOCTOR',
    area: 'Crop Doctor Conformal Abstention',
    annexCategory: 'Safety-Critical Chemical Recommendation Guard',
    riskTier: 'high',
    hazard: {
      bn: 'অনিশ্চিত রোগ নির্ণয়ে ভুল কীটনাশক বা ডোজ সুপারিশ',
      en: 'Recommending toxic pesticides under low classification confidence',
    },
    mitigation: {
      bn: 'কনফর্মাল অ্যাবস্টেনশন: অনিশ্চিত হলে স্প্রে/ওষুধের পরামর্শ সম্পূর্ণ লুকিয়ে SAAO-তে প্রেরণ',
      en: 'Conformal abstention hides pesticide guidance and escalates lesion photo to SAAO',
    },
    status: 'mitigated',
  },
];

export const ART_14_GATED_ACTIONS = [
  'officer_advisory_broadcast',
  'insurance_payout_release',
  'carbon_credit_issuance',
  'pesticide_escalation',
  'rectification_decision',
];

export const AUTHORIZED_HUMAN_ROLES = [
  'officer',
  'saao',
  'insurer_adjuster',
  'carbon_auditor',
  'data_protection_officer',
];

// ───────────────────────── 1. BD PDPA 2026 (Law 63) ─────────────────────────

/**
 * Initialize a BD PDPA 2026 (Law 63) consent state with unbundled per-purpose toggles.
 */
export function createPdpaConsentState({
  farmerId = 'farmer-demo',
  onboardingAccepted = false,
  lang = 'bn',
  method = 'tap',
  at = new Date().toISOString(),
  purposes = {},
} = {}) {
  const safePurposes = {};
  for (const p of PDPA_PURPOSES) {
    // Only allow purpose toggles if onboarding consent was explicitly accepted.
    safePurposes[p] = onboardingAccepted === true && purposes[p] === true;
  }
  return {
    law: PDPA_LAW_REF,
    farmerId,
    lang: lang === 'en' ? 'en' : 'bn',
    method,
    onboardingAccepted: onboardingAccepted === true,
    consentedAt: onboardingAccepted === true ? at : null,
    revoked: false,
    revokedAt: null,
    erased: false,
    erasedAt: null,
    purposes: safePurposes,
    updatedAt: at,
  };
}

/**
 * Toggle a single unbundled PDPA purpose without bundling or forcing other purposes.
 */
export function updatePdpaPurposeToggle(state, purpose, enabled, { at = new Date().toISOString() } = {}) {
  if (!state || state.erased) {
    return { ok: false, reason: 'PDPA_PROFILE_ERASED', state };
  }
  if (!PDPA_PURPOSES.includes(purpose)) {
    return { ok: false, reason: 'PDPA_UNKNOWN_PURPOSE', state };
  }
  if (!state.onboardingAccepted || state.revoked) {
    return { ok: false, reason: 'PDPA_NO_ACTIVE_ONBOARDING_CONSENT', state };
  }
  const next = {
    ...state,
    purposes: { ...state.purposes, [purpose]: enabled === true },
    updatedAt: at,
  };
  return { ok: true, state: next };
}

/**
 * Revoke all PDPA 2026 consent toggles cleanly.
 */
export function revokePdpaConsent(state, { at = new Date().toISOString(), reason = 'user_revoked' } = {}) {
  const base = state ?? createPdpaConsentState();
  const clearedPurposes = Object.fromEntries(PDPA_PURPOSES.map((p) => [p, false]));
  return {
    ...base,
    onboardingAccepted: false,
    revoked: true,
    revokedAt: at,
    revokedReason: reason,
    purposes: clearedPurposes,
    updatedAt: at,
  };
}

/**
 * Validate whether data processing for a given PDPA purpose is lawful right now.
 */
export function validatePdpaProcessing(state, purpose) {
  if (!state || typeof state !== 'object') {
    return { allowed: false, reason: 'PDPA_STATE_MISSING', law: PDPA_LAW_REF };
  }
  if (state.erased) return { allowed: false, reason: 'PDPA_ERASED', law: PDPA_LAW_REF };
  if (state.revoked) return { allowed: false, reason: 'PDPA_CONSENT_REVOKED', law: PDPA_LAW_REF };
  if (!state.onboardingAccepted) return { allowed: false, reason: 'PDPA_ONBOARDING_REQUIRED', law: PDPA_LAW_REF };
  if (!PDPA_PURPOSES.includes(purpose)) return { allowed: false, reason: 'PDPA_UNKNOWN_PURPOSE', law: PDPA_LAW_REF };
  if (state.purposes?.[purpose] !== true) return { allowed: false, reason: 'PDPA_PURPOSE_NOT_OPTED_IN', purpose, law: PDPA_LAW_REF };
  return { allowed: true, reason: null, purpose, law: PDPA_LAW_REF };
}

/**
 * Execute self-service Right to Erasure under BD PDPA 2026 (Law 63).
 * Wipes PII fields while preserving an anonymized compliance receipt.
 */
export function executeRightToErasure(userData = {}, consentState = null, { at = new Date().toISOString(), reason = 'self_service_erasure' } = {}) {
  const wipedFields = ['name', 'phone', 'nid', 'locationPin', 'boundary', 'callTranscripts', 'soilTests', 'voiceConsent', 'actionLog'];
  const sanitizedProfile = {
    ...userData,
    id: `erased-${String(userData?.id ?? 'user').slice(0, 6)}`,
    name: null,
    phone: null,
    nid: null,
    locationPin: null,
    boundary: null,
    callTranscripts: [],
    soilTests: [],
    voiceConsent: null,
    actionLog: [],
    erased: true,
    erasedAt: at,
  };

  const nextConsent = {
    ...revokePdpaConsent(consentState, { at, reason }),
    farmerId: sanitizedProfile.id,
    erased: true,
    erasedAt: at,
  };

  return {
    sanitizedProfile,
    consentState: nextConsent,
    erasureReceipt: {
      receiptId: `PDPA63-ERASE-${Date.parse(at) || 0}`,
      law: PDPA_LAW_REF,
      erasedAt: at,
      reason,
      wipedFields,
      piiRemaining: false,
    },
  };
}

/**
 * Create a 30-day statutory data rectification request under BD PDPA 2026 (Law 63).
 */
export function requestRectification({
  id = 'rect-1',
  field = 'land_area',
  currentValue = null,
  requestedValue = null,
  reason = '',
  at = new Date().toISOString(),
} = {}) {
  const startMs = Date.parse(at);
  const dueAt = Number.isNaN(startMs) ? null : new Date(startMs + RECTIFICATION_SLA_DAYS * DAY_MS).toISOString();
  return {
    id,
    field,
    currentValue,
    requestedValue,
    reason,
    status: 'pending',
    requestedAt: at,
    dueAt,
    slaDays: RECTIFICATION_SLA_DAYS,
    resolvedAt: null,
    resolvedBy: null,
    law: PDPA_LAW_REF,
  };
}

/**
 * Resolve a pending rectification request.
 */
export function resolveRectification(req, { status = 'approved', resolvedBy = 'officer', resolutionNote = '', at = new Date().toISOString() } = {}) {
  if (!req) return null;
  const finalStatus = status === 'rejected' ? 'rejected' : 'approved';
  return {
    ...req,
    status: finalStatus,
    resolvedBy,
    resolutionNote,
    resolvedAt: at,
  };
}

/**
 * Check 30-day statutory SLA compliance on a rectification request.
 */
export function checkRectificationSla(req, now = new Date().toISOString()) {
  if (!req?.requestedAt) return { valid: false, overdue: false, daysElapsed: null, daysRemaining: null };
  const startMs = Date.parse(req.requestedAt);
  const nowMs = Date.parse(now);
  const endMs = req.resolvedAt ? Date.parse(req.resolvedAt) : nowMs;
  const daysElapsed = Math.max(0, Math.round(((endMs - startMs) / DAY_MS) * 10) / 10);
  const daysRemaining = Math.round((RECTIFICATION_SLA_DAYS - daysElapsed) * 10) / 10;
  const overdue = req.status === 'pending' && daysElapsed > RECTIFICATION_SLA_DAYS;
  const breachedOnResolution = req.status !== 'pending' && daysElapsed > RECTIFICATION_SLA_DAYS;

  return {
    valid: true,
    status: req.status,
    slaDays: RECTIFICATION_SLA_DAYS,
    daysElapsed,
    daysRemaining: req.status === 'pending' ? daysRemaining : 0,
    overdue,
    slaCompliant: !overdue && !breachedOnResolution,
    law: PDPA_LAW_REF,
  };
}

// ───────────────────────── 2. EU AI Act Art. 50, Annex III, Art. 14 & >=180d Retention ─────────────────────────

/**
 * Validate EU AI Act Article 50 transparency disclosure for a given AI surface.
 */
export function validateArt50Disclosure({
  surface = 'chakra',
  disclosureShown = false,
  isAiGenerated = true,
  lang = 'bn',
} = {}) {
  const safeLang = lang === 'en' ? 'en' : 'bn';
  const notice = AI_DISCLOSURE_NOTICES[surface] ?? AI_DISCLOSURE_NOTICES.chakra;
  const compliant = !isAiGenerated || disclosureShown === true;
  return {
    compliant,
    article: 'EU AI Act Art. 50',
    surface,
    isAiGenerated: Boolean(isAiGenerated),
    disclosureShown: Boolean(disclosureShown),
    lang: safeLang,
    noticeText: notice[safeLang],
    notice,
    violations: compliant ? [] : ['EU_AI_ACT_ART50_MISSING_DISCLOSURE'],
  };
}

/**
 * Evaluate EU AI Act Article 14 human-oversight gate for high-impact institutional/advisory actions.
 */
export function evaluateArt14OversightGate({
  actionType = 'officer_advisory_broadcast',
  humanApproved = false,
  reviewerRole = null,
  reviewerId = null,
  reviewedAt = null,
  basisRiskFlagged = false,
  abstained = false,
} = {}) {
  const requiresHumanGate = ART_14_GATED_ACTIONS.includes(actionType) || basisRiskFlagged === true;
  const roleAuthorized = AUTHORIZED_HUMAN_ROLES.includes(reviewerRole);
  const timestampValid = Boolean(reviewedAt) && !Number.isNaN(Date.parse(reviewedAt));
  const violations = [];

  if (abstained === true && !humanApproved) {
    violations.push('CONFORMAL_ABSTENTION_REQUIRES_SAAO_REVIEW');
  }
  if (requiresHumanGate) {
    if (humanApproved !== true) violations.push('ART14_HUMAN_APPROVAL_REQUIRED');
    if (!roleAuthorized) violations.push('ART14_UNAUTHORIZED_REVIEWER_ROLE');
    if (!reviewerId) violations.push('ART14_REVIEWER_ID_MISSING');
    if (!timestampValid) violations.push('ART14_REVIEW_TIMESTAMP_INVALID');
  }

  return {
    allowed: violations.length === 0,
    requiresHumanGate,
    actionType,
    article: 'EU AI Act Art. 14 / Annex III',
    violations,
    reviewedBy: violations.length === 0 ? { reviewerRole, reviewerId, reviewedAt } : null,
  };
}

/**
 * Audit execution trace retention against EU AI Act >= 6-month (180-day) retention requirement.
 */
export function auditTraceRetention({
  traces = [],
  retentionPolicyDays = MIN_TRACE_RETENTION_DAYS,
  purgedRecords = [],
  now = new Date().toISOString(),
} = {}) {
  const violations = [];
  const nowMs = Date.parse(now);
  const safePolicyDays = Number(retentionPolicyDays) || 0;

  if (safePolicyDays < MIN_TRACE_RETENTION_DAYS) {
    violations.push({ code: 'RETENTION_POLICY_BELOW_180D', detail: `Policy is ${safePolicyDays}d, minimum is ${MIN_TRACE_RETENTION_DAYS}d.` });
  }

  let oldestAgeDays = 0;
  let incompleteCount = 0;
  for (const t of traces ?? []) {
    const hasFields = Boolean(t?.id && t?.at && t?.model != null && t?.latencyMs != null && t?.guardrailsChecked != null);
    if (!hasFields) incompleteCount += 1;
    const tMs = Date.parse(t?.at);
    if (!Number.isNaN(tMs) && !Number.isNaN(nowMs)) {
      const age = Math.max(0, (nowMs - tMs) / DAY_MS);
      if (age > oldestAgeDays) oldestAgeDays = age;
    }
  }
  if (incompleteCount > 0) {
    violations.push({ code: 'INCOMPLETE_TRACE_RECORD', count: incompleteCount });
  }

  let prematurePurgeCount = 0;
  for (const p of purgedRecords ?? []) {
    const createdMs = Date.parse(p?.at);
    const purgedMs = Date.parse(p?.purgedAt);
    if (!Number.isNaN(createdMs) && !Number.isNaN(purgedMs)) {
      const ageAtPurge = (purgedMs - createdMs) / DAY_MS;
      if (ageAtPurge < MIN_TRACE_RETENTION_DAYS) prematurePurgeCount += 1;
    }
  }
  if (prematurePurgeCount > 0) {
    violations.push({ code: 'PREMATURE_PURGE_DETECTED', count: prematurePurgeCount });
  }

  return {
    compliant: violations.length === 0,
    minRetentionDays: MIN_TRACE_RETENTION_DAYS,
    retentionPolicyDays: safePolicyDays,
    traceCount: (traces ?? []).length,
    oldestTraceAgeDays: Math.round(oldestAgeDays * 10) / 10,
    incompleteCount,
    prematurePurgeCount,
    violations,
    article: 'EU AI Act Art. 12 / Art. 19 (>=6 months log retention)',
  };
}

// ───────────────────────── 3. FAO Ag-RAI & Verra VM0051 v1.1 Validators ─────────────────────────

/**
 * FAO Ag-RAI Non-Tenure-Denial validator:
 * Smallholders without formal land deeds or surveyed boundaries must NEVER be denied core advisories.
 */
export function validateAgRaiNonTenureDenial({
  hasLandTitle = false,
  boundarySource = 'none',
  advisoryRequested = true,
  accessBlocked = false,
  denialReason = null,
} = {}) {
  const violations = [];
  if (advisoryRequested && accessBlocked) {
    violations.push('AGRAI_NO_TENURE_DENIAL_VIOLATION');
  }
  const tenureFreeAdvisoryOk = !accessBlocked;
  const formalCarbonBoundaryVerified = boundarySource === 'survey';

  return {
    compliant: violations.length === 0,
    principle: 'FAO Ag-RAI Non-Discrimination & Tenure Inclusivity',
    hasLandTitle: Boolean(hasLandTitle),
    boundarySource,
    tenureFreeAdvisoryOk,
    formalCarbonBoundaryVerified,
    denialReason,
    violations,
    notice: {
      bn: 'জমির দলিল বা সার্ভে সীমানা না থাকলেও আবহাওয়া, সেচ ও ফসল পরামর্শ সবার জন্য উন্মুক্ত।',
      en: 'Core weather, irrigation, and crop advisories remain open regardless of land title or boundary verification.',
    },
  };
}

/**
 * End-to-end Verra VM0051 v1.1 compliance check combining PDPA carbon consent, SOC safeguards,
 * triangulation verification, and 60/25/15 benefit sharing.
 */
export function validateVm0051Compliance({
  pdpaState,
  socSafeguards,
  triangulation,
  splitRatios = { farmer: 0.60, aggregator: 0.25, agros: 0.15 },
} = {}) {
  const violations = [];
  const consentCheck = validatePdpaProcessing(pdpaState, 'carbon_dmrv');
  if (!consentCheck.allowed) violations.push(consentCheck.reason);
  if (!socSafeguards?.passed) violations.push(...(socSafeguards?.blockers ?? ['VM0051_SAFEGUARDS_MISSING']));
  if (!triangulation?.verified) violations.push('VM0051_TRIANGULATION_UNVERIFIED');

  const sum = (splitRatios?.farmer ?? 0) + (splitRatios?.aggregator ?? 0) + (splitRatios?.agros ?? 0);
  if (Math.abs(sum - 1) > 1e-6 || (splitRatios?.farmer ?? 0) < 0.60) {
    violations.push('VM0051_FARMER_SPLIT_FLOOR_VIOLATION');
  }

  return {
    compliant: violations.length === 0,
    standard: 'Verra VM0051 v1.1 + BD PDPA 2026',
    violations,
    consentAllowed: consentCheck.allowed,
    safeguardsPassed: Boolean(socSafeguards?.passed),
    triangulationVerified: Boolean(triangulation?.verified),
  };
}
