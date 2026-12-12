// Accounts for everyone who works around a harvest: who may sign up, what each role must tell us, how a password is
// judged, and how the upazila agriculture office approves a new account before it can trade. Pure and tested
// (accounts.test.js); the browser demo (src/accounts/accountStore.js) and the server (api/_accounts.js) both use it,
// so a rule changes in one place.
//
// The Agros way: an account belongs to one upazila, and that upazila's agriculture office is the one that checks it,
// the same office that already knows the farmers and their fields. Farmers get in on their own (the office already
// has them on record, and a farmer must never wait to ask for help); every account that moves crops or money waits
// for the office. Officers and ministry admins are never signed up here: they are appointed (engine/officerRegistry.js).
// An approval says the office checked the details given; it never says it checked anyone's land, money or licence
// with another agency.
import { sha256Hex } from './ledgers.js';
import { normalisePhone } from './officerRegistry.js';

export { normalisePhone };

// What each role does, what it must give, and who approves it. `fields` are checked by FIELD_RULES below.
export const ROLES = {
  farmer: {
    bn: 'কৃষক', en: 'Farmer', approval: 'none',
    does: { bn: 'ফসল বিক্রি, পরামর্শ, সমিতিতে যোগ', en: 'Sells crops, gets advice, joins a co-op' },
    fields: [],
  },
  buyer: {
    bn: 'ক্রেতা / পাইকার', en: 'Buyer / trader', approval: 'office',
    does: { bn: 'লটে দর দেয়, দর আটকে রাখে, অর্ডার করে', en: 'Bids on lots, holds a price, places orders' },
    fields: ['businessName', 'tradeLicence'],
  },
  coop: {
    bn: 'কৃষক সমিতি', en: 'Farmer co-op (samity)', approval: 'office',
    does: { bn: 'সদস্যদের ফসল এক লটে জমা করে বিক্রি', en: 'Pools members’ crops into one lot and sells it' },
    fields: ['orgName', 'regNo'],
  },
  coldstore: {
    bn: 'হিমাগার', en: 'Cold storage (himagar)', approval: 'office',
    does: { bn: 'জায়গা বুক ও আটকে রাখা, রসিদ', en: 'Books and holds space, issues receipts' },
    fields: ['orgName', 'licenceNo', 'capacityT'],
  },
  driver: {
    bn: 'ট্রাক চালক', en: 'Truck driver', approval: 'office',
    does: { bn: 'একসাথে কয়েকটি লট বহন, ডেলিভারি কোড', en: 'Carries pooled lots, confirms delivery by code' },
    fields: ['licenceNo', 'vehicleReg', 'capacityT'],
  },
  bank: {
    bn: 'ব্যাংক / এমএফএস শাখা', en: 'Bank / MFS branch', approval: 'office',
    does: { bn: 'এসক্রো ছাড়, কৃষিঋণের আবেদন দেখা', en: 'Releases escrow, reviews crop-loan requests' },
    fields: ['orgName', 'routingNo'],
  },
};
export const SIGNUP_ROLES = Object.keys(ROLES);
// Roles that are appointed, never signed up.
export const APPOINTED_ROLES = ['officer', 'admin'];

export const STATUS = {
  pending: { bn: 'অফিসের যাচাইয়ের অপেক্ষায়', en: 'Waiting for the office to check' },
  active: { bn: 'চালু', en: 'Active' },
  rejected: { bn: 'ফেরত দেওয়া হয়েছে', en: 'Sent back' },
  suspended: { bn: 'স্থগিত', en: 'Suspended' },
};

const clean = (v, max = 120) => String(v ?? '').replace(/[\u0000-\u001f\u007f<>]/g, '').replace(/\s+/g, ' ').trim().slice(0, max);

// Field rules. Formats are checked only as far as they are known: an NID is 10, 13 or 17 digits; a bank routing number
// is 9 digits; licence and vehicle numbers vary, so only their length and characters are checked, and the office
// checks the papers themselves.
export const FIELD_RULES = {
  businessName: { bn: 'ব্যবসার নাম', en: 'Business name', check: (v) => clean(v).length >= 2 },
  orgName: { bn: 'প্রতিষ্ঠানের নাম', en: 'Organisation name', check: (v) => clean(v).length >= 2 },
  tradeLicence: { bn: 'ট্রেড লাইসেন্স নম্বর', en: 'Trade licence no.', check: (v) => /^[A-Za-z0-9/-]{4,30}$/.test(clean(v)) },
  regNo: { bn: 'সমবায় নিবন্ধন নম্বর', en: 'Co-op registration no.', check: (v) => /^[A-Za-z0-9/-]{3,30}$/.test(clean(v)) },
  licenceNo: { bn: 'লাইসেন্স নম্বর', en: 'Licence no.', check: (v) => /^[A-Za-z0-9/-]{4,30}$/.test(clean(v)) },
  vehicleReg: { bn: 'গাড়ির নিবন্ধন নম্বর', en: 'Vehicle registration', check: (v) => /^[\p{L}\p{N} .-]{5,30}$/u.test(clean(v)) },
  capacityT: { bn: 'ধারণক্ষমতা (টন)', en: 'Capacity (tonnes)', check: (v) => Number(v) > 0 && Number(v) <= 100000 },
  routingNo: { bn: 'শাখার রাউটিং নম্বর', en: 'Branch routing no.', check: (v) => /^\d{9}$/.test(clean(v)) },
};

// How the person is paid (optional at sign-up): a mobile wallet on a BD mobile number, or a bank account number.
// The bank's own rail (NPSB, BEFTN, RTGS) is chosen per payment by engine/payments.js.
export const PAYOUT_KINDS = {
  bkash: { bn: 'বিকাশ', en: 'bKash', kind: 'wallet' },
  nagad: { bn: 'নগদ', en: 'Nagad', kind: 'wallet' },
  rocket: { bn: 'রকেট', en: 'Rocket', kind: 'wallet' },
  upay: { bn: 'উপায়', en: 'Upay', kind: 'wallet' },
  bank: { bn: 'ব্যাংক হিসাব', en: 'Bank account', kind: 'bank' },
};
export function normalisePayout(kind, account) {
  const k = PAYOUT_KINDS[kind];
  if (!k) return null;
  if (k.kind === 'wallet') { const p = normalisePhone(account); return p ? { kind, account: p } : null; }
  const d = String(account ?? '').replace(/[\s-]/g, '');
  return /^\d{9,20}$/.test(d) ? { kind, account: d } : null;
}
export const maskAccount = (a) => (a ? `${a.slice(0, 3)}•••${a.slice(-3)}` : '');

export function normaliseNid(v) {
  const d = String(v ?? '').replace(/[\s-]/g, '');
  return /^(\d{10}|\d{13}|\d{17})$/.test(d) ? d : null;
}

// Password policy after NIST SP 800-63B: length matters, composition rules do not; block passwords that are common
// or built from the person's own details. 10 characters minimum, 128 maximum, any characters including Bangla.
const COMMON = new Set(['password', 'password1', 'password123', '12345678', '123456789', '1234567890', 'qwertyuiop', 'iloveyou1', 'bangladesh', 'bangladesh1', 'agros123', 'agros12345', 'abcdefghij', '1111111111', '0000000000', 'admin12345', 'krishi1234']);
export const PASSWORD_MIN = 10;
export function passwordCheck(pw, { phone = '', name = '' } = {}) {
  const p = String(pw ?? '');
  const len = [...p].length;
  const problems = [];
  if (len < PASSWORD_MIN) problems.push('short');
  if (len > 128) problems.push('long');
  const low = p.toLowerCase();
  if (COMMON.has(low) || /^(.)\1+$/.test(p) || /^(0123456789|1234567890|9876543210)/.test(p)) problems.push('common');
  const digits = String(phone ?? '').replace(/\D/g, '').slice(-8);
  if (digits.length === 8 && low.includes(digits)) problems.push('phone');
  const nm = clean(name).toLowerCase().replace(/\s+/g, '');
  if (nm.length >= 4 && low.replace(/\s+/g, '').includes(nm)) problems.push('name');
  // A rough strength from length and the kinds of character used, for the meter only; the rules above decide.
  const kinds = [/[a-z]/, /[A-Z]/, /\d/, /[^A-Za-z0-9]/].filter((r) => r.test(p)).length;
  const score = problems.length ? 0 : Math.min(4, (len >= 16 ? 2 : len >= 12 ? 1 : 0) + Math.max(0, kinds - 1) + (len >= 20 ? 1 : 0));
  return { ok: problems.length === 0, problems, score };
}
export const PASSWORD_PROBLEM = {
  short: { bn: `কমপক্ষে ${PASSWORD_MIN} অক্ষর দিন`, en: `Use at least ${PASSWORD_MIN} characters` },
  long: { bn: '১২৮ অক্ষরের বেশি নয়', en: 'No more than 128 characters' },
  common: { bn: 'খুব সাধারণ পাসওয়ার্ড, অন্যটি দিন', en: 'Too common, choose another' },
  phone: { bn: 'মোবাইল নম্বর পাসওয়ার্ডে রাখবেন না', en: 'Do not put your mobile number in it' },
  name: { bn: 'নিজের নাম পাসওয়ার্ডে রাখবেন না', en: 'Do not put your name in it' },
};

// Check a sign-up. knownUpazila(id) says whether the upazila exists (the 495 + city corporations list).
// canonical(id) turns any upazila id into the one stored (engine/upazilaIds.js); without it the id is kept as given.
export function validateSignup(input = {}, { knownUpazila = () => true, canonical = (x) => x } = {}) {
  const errors = {};
  const role = SIGNUP_ROLES.includes(input.role) ? input.role : null;
  if (!role) errors.role = APPOINTED_ROLES.includes(input.role) ? 'appointed' : 'role';
  const name = clean(input.name, 80);
  if ([...name].length < 2) errors.name = 'name';
  const phone = normalisePhone(input.phone);
  if (!phone) errors.phone = 'phone';
  const rawUpz = clean(input.upazila, 60);
  const upazila = rawUpz && knownUpazila(rawUpz) ? canonical(rawUpz) : null;
  if (!upazila) errors.upazila = 'upazila';
  const nid = input.nid ? normaliseNid(input.nid) : null;
  if (input.nid && !nid) errors.nid = 'nid';
  const pw = passwordCheck(input.password, { phone, name });
  if (!pw.ok) errors.password = pw.problems[0];
  const details = {};
  for (const f of role ? ROLES[role].fields : []) {
    const v = f === 'capacityT' ? Number(input[f]) : clean(input[f], 60);
    if (!FIELD_RULES[f].check(v)) errors[f] = f;
    else details[f] = v;
  }
  let payout = null;
  if (input.payoutKind) {
    payout = normalisePayout(input.payoutKind, input.payoutAccount);
    if (!payout) errors.payout = 'payout';
  }
  if (input.consent !== true) errors.consent = 'consent';
  return {
    ok: Object.keys(errors).length === 0,
    errors,
    value: role ? { role, name, phone, upazila, nid, details, payout } : null,
  };
}

// ---- The approval log ----------------------------------------------------------------------------------------------
// Every change to an account is one entry; each entry's hash covers the one before, so an edited or removed entry
// shows (accountsIntact). Phone numbers and NIDs never go into the log, only the account id.
function entryHash(prev, e) {
  return sha256Hex(`${prev}|${e.seq}|${e.at}|${e.by}|${e.byRole}|${e.action}|${e.account}|${e.upazila}|${e.note ?? ''}`);
}
export function accountsIntact(log = []) {
  let prev = 'GENESIS';
  for (let i = 0; i < log.length; i++) {
    const e = log[i];
    if (e.seq !== i + 1 || e.prev !== prev || e.hash !== entryHash(prev, e)) return { ok: false, brokenAt: i + 1 };
    prev = e.hash;
  }
  return { ok: true, head: prev };
}
function appendLog(log, e) {
  const prev = log.length ? log[log.length - 1].hash : 'GENESIS';
  const entry = { ...e, seq: log.length + 1, prev };
  return [...log, { ...entry, hash: entryHash(prev, entry) }];
}

export const accountId = (phone, role) => `AC-${sha256Hex(`acct|${role}|${phone}`).slice(0, 10).toUpperCase()}`;
export function emptyAccounts() { return { accounts: {}, log: [] }; }

// Who may act on an account: an admin anywhere; an officer only in their own upazila; nobody on their own account.
export function canReview(reviewer, account) {
  if (!reviewer || !account) return false;
  if (reviewer.id && reviewer.id === account.id) return false;
  if (reviewer.role === 'admin') return true;
  return reviewer.role === 'officer' && !!reviewer.upazila && reviewer.upazila === account.upazila;
}

const fail = (s, code, en) => ({ ...s, error: { code, en } });

// The reducer. Actions: signup { input, at, passwordHash }, review { id, decision: approve|reject|suspend|reinstate,
// note, by: { id, role, upazila }, at }. `passwordHash` is computed by the caller (WebCrypto PBKDF2 in the browser,
// scrypt on the server) so this stays pure and never sees a password in the clear after validation.
export function accountsReduce(s, a, opts = {}) {
  const st = { accounts: s.accounts ?? {}, log: s.log ?? [] };
  if (a.type === 'signup') {
    const v = validateSignup(a.input, opts);
    if (!v.ok) return fail(st, 'E_INVALID', Object.keys(v.errors).join(','));
    if (!a.passwordHash) return fail(st, 'E_HASH', 'no password hash');
    const id = accountId(v.value.phone, v.value.role);
    if (st.accounts[id]) return fail(st, 'E_EXISTS', 'an account with this mobile number and role already exists');
    const status = ROLES[v.value.role].approval === 'none' ? 'active' : 'pending';
    const account = { id, ...v.value, status, createdAt: a.at, passwordHash: a.passwordHash, reviewedBy: null, reviewNote: null };
    return {
      accounts: { ...st.accounts, [id]: account },
      log: appendLog(st.log, { at: a.at, by: id, byRole: v.value.role, action: status === 'active' ? 'signup_active' : 'signup', account: id, upazila: v.value.upazila }),
      error: null,
    };
  }
  if (a.type === 'review') {
    const acc = st.accounts[a.id];
    if (!acc) return fail(st, 'E_NOT_FOUND', 'no such account');
    if (!canReview(a.by, acc)) return fail(st, 'E_FORBIDDEN', 'only this upazila’s office or an admin may do that');
    const next = { approve: ['pending', 'active'], reject: ['pending', 'rejected'], suspend: ['active', 'suspended'], reinstate: ['suspended', 'active'] }[a.decision];
    if (!next) return fail(st, 'E_DECISION', 'unknown decision');
    if (acc.status !== next[0]) return fail(st, 'E_STATE', `the account is ${acc.status}, not ${next[0]}`);
    const note = clean(a.note, 300);
    if (a.decision !== 'approve' && note.length < 5) return fail(st, 'E_NOTE', 'say why, so the person knows what to fix');
    const updated = { ...acc, status: next[1], reviewedBy: a.by.id ?? a.by.role, reviewNote: note || null, reviewedAt: a.at };
    return {
      accounts: { ...st.accounts, [a.id]: updated },
      log: appendLog(st.log, { at: a.at, by: a.by.id ?? a.by.role, byRole: a.by.role, action: a.decision, account: a.id, upazila: acc.upazila, note: note || null }),
      error: null,
    };
  }
  return fail(st, 'E_ACTION', 'unknown action');
}

// What an officer sees: their upazila's accounts waiting, oldest first (first come, first checked).
export function reviewQueue(s, reviewer) {
  return Object.values(s.accounts ?? {})
    .filter((a) => a.status === 'pending' && canReview(reviewer, a))
    .sort((x, y) => String(x.createdAt).localeCompare(String(y.createdAt)));
}

// What may an account do right now? Trading needs an active account; a pending one can look but not move crops or money.
export function canTrade(account) { return !!account && account.status === 'active'; }

// Never hand the hash or the full phone/NID to a page that does not need them.
export function publicAccount(a) {
  if (!a) return null;
  const { passwordHash, nid, payout, ...rest } = a;
  return { ...rest, phone: a.phone ? `${a.phone.slice(0, 3)}•••••${a.phone.slice(-3)}` : null, hasNid: !!nid, payout: payout ? { kind: payout.kind, account: maskAccount(payout.account) } : null };
}
