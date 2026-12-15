// Papers for the accounts that move crops: a cold store (himagar) and a truck driver give each paper in
// data/support/verification_docs.js; the upazila office checks it; only then may the store take crops in or the
// driver take trips. Pure and tested (verification.test.js).
//
// A paper: { docId, number, expiresOn ('YYYY-MM-DD' or null), photoHash (SHA-256 of the picture, or null), state,
// submittedAt, reviewedAt, reviewedBy, note }. States: submitted -> verified | rejected; a verified paper whose end date
// has passed counts as expired, and one ending within EXPIRING_DAYS as expiring (a reminder, still valid).
// The pictures stay on the phone that took them; only their hash travels, so the office can see the paper shown at the
// visit is the one sent. "Verified" means the office checked what it was shown, never that DAM or BRTA confirmed it.
import { DOCS } from '../data/support/verification_docs.js';
import { normaliseNid } from './accounts.js';

export { DOCS };
export const EXPIRING_DAYS = 30;
export const PAPER_ROLES = Object.keys(DOCS);
const DAY = 864e5;

const clean = (v, max = 60) => String(v ?? '').replace(/[\u0000-\u001f\u007f<>]/g, '').replace(/\s+/g, ' ').trim().slice(0, max);
const isDate = (v) => /^\d{4}-\d{2}-\d{2}$/.test(String(v ?? '')) && !Number.isNaN(Date.parse(`${v}T00:00:00Z`));
const endOf = (d) => Date.parse(`${d}T23:59:59Z`);

export const docsFor = (role) => DOCS[role] ?? [];
export const docOf = (role, docId) => docsFor(role).find((d) => d.id === docId) ?? null;

// Check what a person typed for one paper. Returns { ok, errors: {field: code}, value }.
export function validatePaper(role, docId, input = {}, now = new Date().toISOString()) {
  const d = docOf(role, docId);
  if (!d) return { ok: false, errors: { docId: 'unknown' }, value: null };
  const errors = {};
  let number = null;
  if (d.nid) {
    number = normaliseNid(input.number);
    if (!number) errors.number = 'nid';
  } else if (d.number) {
    number = clean(input.number, 40);
    if (!d.number.test(number)) errors.number = 'format';
  }
  let expiresOn = null;
  if (d.expires) {
    if (!isDate(input.expiresOn)) errors.expiresOn = 'date';
    else if (endOf(input.expiresOn) < Date.parse(now)) errors.expiresOn = 'past';
    else expiresOn = input.expiresOn;
  }
  const photoHash = input.photoHash ? String(input.photoHash) : null;
  if (photoHash && !/^[0-9a-f]{64}$/.test(photoHash)) errors.photo = 'hash';
  if (d.photo && !photoHash && !d.number && !d.nid) errors.photo = 'missing'; // a photo-only paper needs its photo
  return { ok: Object.keys(errors).length === 0, errors, value: { docId, number, expiresOn, photoHash } };
}

// Put in (or replace) one paper. A replaced paper goes back to the office as new.
export function submitPaper(papers = {}, role, docId, input, at) {
  const v = validatePaper(role, docId, input, at);
  if (!v.ok) { const e = new Error(Object.keys(v.errors).join(',')); e.fields = v.errors; throw e; }
  return { ...papers, [docId]: { ...v.value, state: 'submitted', submittedAt: at, reviewedAt: null, reviewedBy: null, note: null } };
}

// The office decides on one paper. A no needs a reason the person can act on.
export function reviewPaper(papers = {}, docId, decision, { by, at, note = '' } = {}) {
  const p = papers[docId];
  if (!p) throw new Error('no such paper');
  if (p.state !== 'submitted') throw new Error(`the paper is ${p.state}, not waiting`);
  if (!by) throw new Error('say who checked it');
  const n = clean(note, 200);
  if (decision === 'reject' && n.length < 5) throw new Error('say why, so the person knows what to fix');
  if (decision !== 'verify' && decision !== 'reject') throw new Error('unknown decision');
  return { ...papers, [docId]: { ...p, state: decision === 'verify' ? 'verified' : 'rejected', reviewedAt: at, reviewedBy: by, note: n || null } };
}

// What a paper's state is today.
export function paperStatus(p, now = new Date().toISOString()) {
  if (!p) return 'missing';
  if (p.state !== 'verified') return p.state;
  if (p.expiresOn) {
    const left = endOf(p.expiresOn) - Date.parse(now);
    if (left < 0) return 'expired';
    if (left < EXPIRING_DAYS * DAY) return 'expiring';
  }
  return 'verified';
}

export const STATUS_WORD = {
  missing: { bn: 'দেওয়া হয়নি', en: 'Not given' },
  submitted: { bn: 'অফিসের যাচাইয়ের অপেক্ষায়', en: 'Waiting for the office' },
  verified: { bn: 'অফিস যাচাই করেছে', en: 'Checked by the office' },
  expiring: { bn: 'মেয়াদ শীঘ্রই শেষ', en: 'Ends soon' },
  expired: { bn: 'মেয়াদ শেষ', en: 'Expired' },
  rejected: { bn: 'ফেরত দেওয়া হয়েছে', en: 'Sent back' },
};

// May this account work today? Every paper for the role must be verified and in date.
export function canOperate(role, papers = {}, now = new Date().toISOString()) {
  const out = { ok: false, missing: [], submitted: [], rejected: [], expired: [], expiring: [] };
  const list = docsFor(role);
  if (!list.length) return { ...out, ok: true };
  for (const d of list) {
    const st = paperStatus(papers[d.id], now);
    if (st === 'missing') out.missing.push(d.id);
    else if (st === 'submitted') out.submitted.push(d.id);
    else if (st === 'rejected') out.rejected.push(d.id);
    else if (st === 'expired') out.expired.push(d.id);
    else if (st === 'expiring') out.expiring.push(d.id);
  }
  out.ok = !out.missing.length && !out.submitted.length && !out.rejected.length && !out.expired.length;
  out.done = list.length - out.missing.length - out.submitted.length - out.rejected.length - out.expired.length;
  out.total = list.length;
  return out;
}

// Papers waiting for an office, across accounts: [{ accountId, role, docId, submittedAt }], oldest first.
export function paperQueue(byAccount = {}) {
  const q = [];
  for (const [accountId, { role, papers }] of Object.entries(byAccount)) {
    for (const [docId, p] of Object.entries(papers ?? {})) if (p.state === 'submitted') q.push({ accountId, role, docId, submittedAt: p.submittedAt });
  }
  return q.sort((a, b) => String(a.submittedAt).localeCompare(String(b.submittedAt)));
}
