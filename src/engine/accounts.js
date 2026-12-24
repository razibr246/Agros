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
import { memberCode, nextSerial } from './memberCode.js';
import { normDigits, LAND_ID_RULES, SURVEY_TYPES } from './landIds.js';
import { agentCheck, similarIn } from './signupAgent.js';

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
  seller: {
    bn: 'বিক্রেতা / দোকানদার', en: 'Seller / shop', approval: 'office',
    does: { bn: 'কৃষি দোকানে বীজ, সার, যন্ত্র বা নিত্যপণ্য বেচে', en: 'Sells seed, fertiliser, tools or groceries in Krishi Dokan' },
    fields: ['businessName', 'tradeLicence', 'sells'],
  },
  coop: {
    bn: 'কৃষক সমিতি', en: 'Farmer co-op (samity)', approval: 'office',
    does: { bn: 'সদস্যদের ফসল এক লটে জমা করে বিক্রি', en: 'Pools members’ crops into one lot and sells it' },
    fields: ['orgName', 'regNo'],
  },
  coldstore: {
    bn: 'হিমাগার মালিক', en: 'Cold storage owner', approval: 'office',
    does: { bn: 'জায়গা বুক ও আটকে রাখা, রসিদ', en: 'Books and holds space, issues receipts' },
    fields: ['orgName', 'licenceNo', 'licenceExpiry', 'capacityT'],
  },
  driver: {
    bn: 'ট্রাক চালক', en: 'Truck driver', approval: 'office',
    does: { bn: 'একসাথে কয়েকটি লট বহন, ডেলিভারি কোড', en: 'Carries pooled lots, confirms delivery by code' },
    fields: ['licenceNo', 'licenceExpiry', 'vehicleReg', 'capacityT'],
  },
  bank: {
    bn: 'ব্যাংক / এমএফএস শাখা', en: 'Bank / MFS branch', approval: 'office',
    does: { bn: 'এসক্রো ছাড়, কৃষিঋণের আবেদন দেখা', en: 'Releases escrow, reviews crop-loan requests' },
    fields: ['orgName', 'routingNo'],
  },
};
// The six kinds of account a person can open, in the order the sign-up page shows them. Co-ops (samity) are no longer
// opened here (removed on request, 14 Dec 2026); the entry above stays so older records still have a label.
export const SIGNUP_ROLES = ['farmer', 'buyer', 'seller', 'coldstore', 'driver', 'bank'];
// What a seller sells decides which licence numbers are asked for (engine/krishiDokan.js CATEGORIES has the same ids;
// the laws behind each licence are in data/support/verification_docs.js DOCS.seller).
export const SELL_KINDS = {
  seed: { bn: 'বীজ ও চারা', en: 'Seed and seedlings', needs: ['seedLicence'] },
  fertiliser: { bn: 'সার', en: 'Fertiliser', needs: ['fertLicence'] },
  protect: { bn: 'বালাইনাশক', en: 'Crop protection', needs: ['pestLicence', 'pestExpiry'] },
  organic: { bn: 'জৈব সার ও কম্পোস্ট', en: 'Organic and compost', needs: [] },
  tools: { bn: 'যন্ত্রপাতি ও সেচ', en: 'Tools and irrigation', needs: [] },
  machine: { bn: 'যন্ত্র ভাড়া', en: 'Machine hire', needs: [] },
  feed: { bn: 'পশু ও মাছের খাদ্য', en: 'Livestock and fish feed', needs: [] },
  grocery: { bn: 'নিত্যপণ্য ও ঘরের জিনিস', en: 'Groceries and household', needs: [] },
};
const sellsOf = (v) => [...new Set((Array.isArray(v) ? v : String(v ?? '').split(',')).map((x) => String(x).trim()).filter((x) => SELL_KINDS[x]))];
// The papers' fields one person must fill: the role's own, plus a seller's licences for what they sell.
export function fieldsFor(role, input = {}) {
  const base = ROLES[role]?.fields ?? [];
  return role === 'seller' ? [...base, ...sellsOf(input.sells).flatMap((k) => SELL_KINDS[k].needs)] : base;
}
// Roles that are appointed, never signed up.
export const APPOINTED_ROLES = ['officer', 'admin'];

export const STATUS = {
  pending: { bn: 'অফিসের যাচাইয়ের অপেক্ষায়', en: 'Waiting for the office to check' },
  active: { bn: 'চালু', en: 'Active' },
  rejected: { bn: 'ফেরত দেওয়া হয়েছে', en: 'Sent back' },
  suspended: { bn: 'স্থগিত', en: 'Suspended' },
};

// Numbers may be typed in Bangla digits everywhere; they are stored in English ones.
const CODE = (min) => (v) => new RegExp(`^[\\p{L}\\p{M}\\p{N}./ -]{${min},40}$`, 'u').test(clean(v)) && /\p{N}/u.test(clean(v));
const clean = (v, max = 120) => String(v ?? '').replace(/[\u0000-\u001f\u007f<>]/g, '').replace(/\s+/g, ' ').trim().slice(0, max);

// Field rules. Formats are checked only as far as they are known: an NID is 10, 13 or 17 digits; a bank routing number
// is 9 digits; licence and vehicle numbers vary, so only their length and characters are checked, and the office
// checks the papers themselves.
export const FIELD_RULES = {
  businessName: { bn: 'ব্যবসার নাম', en: 'Business name', check: (v) => clean(v).length >= 2 },
  orgName: { bn: 'প্রতিষ্ঠানের নাম', en: 'Organisation name', check: (v) => clean(v).length >= 2 },
  tradeLicence: { bn: 'ট্রেড লাইসেন্স নম্বর', en: 'Trade licence no.', check: (v) => CODE(4)(v) },
  regNo: { bn: 'সমবায় নিবন্ধন নম্বর', en: 'Co-op registration no.', check: (v) => /^[A-Za-z0-9/-]{3,30}$/.test(clean(v)) },
  sells: { bn: 'কী কী বেচেন', en: 'What you sell', check: (v) => sellsOf(v).length > 0 },
  seedLicence: { bn: 'বীজ ডিলার নিবন্ধন নম্বর', en: 'Seed dealer registration no.', check: CODE(3) },
  fertLicence: { bn: 'সার বিক্রির নিবন্ধন নম্বর', en: 'Fertiliser seller registration no.', check: CODE(3) },
  pestLicence: { bn: 'বালাইনাশক বিক্রির লাইসেন্স নম্বর', en: 'Pesticide licence no.', check: CODE(3) },
  pestExpiry: { bn: 'বালাইনাশক লাইসেন্সের মেয়াদ শেষ', en: 'Pesticide licence expiry', check: (v, ctx = {}) => isDate(v) && v > dayOf(ctx.now) },
  licenceNo: { bn: 'লাইসেন্স নম্বর', en: 'Licence no.', check: (v) => CODE(4)(v) },
  vehicleReg: { bn: 'গাড়ির নিবন্ধন নম্বর', en: 'Vehicle registration', check: (v) => /^[\p{L}\p{M}\p{N} .-]{5,30}$/u.test(clean(v)) },
  capacityT: { bn: 'ধারণক্ষমতা (টন)', en: 'Capacity (tonnes)', check: (v) => Number(v) > 0 && Number(v) <= 100000 },
  routingNo: { bn: 'শাখার রাউটিং নম্বর', en: 'Branch routing no.', check: (v) => /^\d{9}$/.test(clean(v)) },
  // A licence must still be in date on the day of sign-up (DAM cold-store licence, BRTA driving licence).
  licenceExpiry: { bn: 'লাইসেন্সের মেয়াদ শেষের তারিখ', en: 'Licence expiry date', check: (v, ctx = {}) => isDate(v) && v > dayOf(ctx.now) },
};

// ---- Identity, contact and address: what a government sign-up form asks of everyone -------------------------------
const isDate = (v) => /^\d{4}-\d{2}-\d{2}$/.test(String(v ?? '')) && !Number.isNaN(Date.parse(`${v}T00:00:00Z`)) && new Date(`${v}T00:00:00Z`).toISOString().slice(0, 10) === v;
const dayOf = (now) => new Date(now ?? Date.now()).toISOString().slice(0, 10);
export function ageOn(dob, now) {
  if (!isDate(dob)) return null;
  const [y, m, d] = dob.split('-').map(Number);
  const t = new Date(now ?? Date.now());
  let a = t.getUTCFullYear() - y;
  if (t.getUTCMonth() + 1 < m || (t.getUTCMonth() + 1 === m && t.getUTCDate() < d)) a -= 1;
  return a;
}
export const GENDERS = {
  female: { bn: 'নারী', en: 'Female' },
  male: { bn: 'পুরুষ', en: 'Male' },
  third: { bn: 'তৃতীয় লিঙ্গ', en: 'Third gender' },
};
// Email: an ordinary address check; a Gmail address must also follow Gmail's own rule (6–30 letters, digits or
// dots, not starting or ending with a dot, no two dots together). Lower-cased; never required.
export function normaliseEmail(v) {
  const e = String(v ?? '').trim().toLowerCase();
  if (!e) return { ok: true, value: null };
  if (e.length > 120 || !/^[a-z0-9._%+-]+@[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z]{2,}$/.test(e) || e.includes('..')) return { ok: false, code: 'email' };
  const [local, domain] = e.split('@');
  if (domain === 'gmail.com' || domain === 'googlemail.com') {
    const plain = local.split('+')[0];
    if (!/^[a-z0-9.]{6,30}$/.test(plain) || plain.startsWith('.') || plain.endsWith('.')) return { ok: false, code: 'gmail' };
  }
  return { ok: true, value: e };
}
// A 17-digit NID begins with the holder's birth year, so the two must agree. This is a format check only: whether
// the NID is real is for the office (or, once connected, the Election Commission's verification service).
export function nidMatchesBirth(nid, dob) {
  if (!nid || nid.length !== 17 || !isDate(dob)) return true;
  return nid.slice(0, 4) === dob.slice(0, 4);
}
export const ID_FIELDS = {
  nameEn: { bn: 'নাম (ইংরেজিতে, এনআইডি অনুযায়ী)', en: 'Name in English (as on the NID)' },
  guardian: { bn: 'পিতা / স্বামীর নাম', en: 'Father’s / husband’s name' },
  dob: { bn: 'জন্মতারিখ', en: 'Date of birth' },
  gender: { bn: 'লিঙ্গ', en: 'Gender' },
  email: { bn: 'ইমেইল / জিমেইল (ঐচ্ছিক)', en: 'Email / Gmail (optional)' },
  union: { bn: 'ইউনিয়ন / পৌরসভা / ওয়ার্ড', en: 'Union / pourashava / ward' },
  address: { bn: 'গ্রাম / মহল্লা, বাড়ি ও রাস্তা', en: 'Village / area, house and road' },
  postCode: { bn: 'পোস্ট কোড', en: 'Post code' },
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
  const d = normDigits(account).replace(/[\s-]/g, '');
  return /^\d{9,20}$/.test(d) ? { kind, account: d } : null;
}
export const maskAccount = (a) => (a ? `${a.slice(0, 3)}•••${a.slice(-3)}` : '');

export function normaliseNid(v) {
  const d = normDigits(v).replace(/[\s-]/g, '');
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

// ---- A farmer's land ---------------------------------------------------------------------------------------------
// Optional at sign-up, and it can be added later. What the farmer writes is a claim: the agent (engine/signupAgent.js)
// checks its form, the office compares it with the papers, and neither ever says who owns the land.
export const HOLDINGS = {
  own: { bn: 'নিজের জমি', en: 'My own land', needsPlot: true },
  family: { bn: 'পরিবারের জমি', en: 'Family land', needsPlot: true },
  share: { bn: 'বর্গা জমি', en: 'Sharecropped land', needsPlot: false },
  lease: { bn: 'লিজ / বন্ধক নেওয়া', en: 'Leased land', needsPlot: false },
};
export const LAND_UNITS = { decimal: { bn: 'শতক', en: 'decimals', dec: 1 }, bigha: { bn: 'বিঘা (৩৩ শতক)', en: 'bigha (33 decimals)', dec: 33 }, acre: { bn: 'একর', en: 'acres', dec: 100 } };
export const LAND_STATE = {
  submitted: { bn: 'অফিস কাগজের সঙ্গে মেলাবে', en: 'The office will compare it with the papers' },
  seen: { bn: 'অফিস কাগজ দেখেছে (মালিকানার প্রমাণ নয়)', en: 'The office has seen the papers (not proof of ownership)' },
  back: { bn: 'ঠিক করতে ফেরত এসেছে', en: 'Sent back to fix' },
};
export const LAND_FIELDS = {
  holding: { bn: 'জমি কার', en: 'Whose land' }, area: { bn: 'জমির পরিমাণ', en: 'Area' }, mouza: { bn: 'মৌজা', en: 'Mouza' },
  jl: { bn: 'জে.এল. নম্বর', en: 'JL no.' }, khatian: { bn: 'খতিয়ান নম্বর', en: 'Khatian no.' }, dag: { bn: 'দাগ নম্বর', en: 'Dag (plot) no.' },
  survey: { bn: 'কোন জরিপ', en: 'Survey' }, deedNo: { bn: 'দলিল নম্বর', en: 'Deed no.' }, owner: { bn: 'মালিকের নাম', en: 'Owner’s name' },
};
export function validateLand(input = {}) {
  const errors = {};
  const holding = HOLDINGS[input.holding] ? input.holding : null;
  if (!holding) errors.holding = 'holding';
  const unit = LAND_UNITS[input.unit] ? input.unit : 'decimal';
  const area = Number(normDigits(input.area));
  const areaDec = Math.round(area * LAND_UNITS[unit].dec * 100) / 100;
  if (!(areaDec > 0 && areaDec < 100000)) errors.area = 'area';
  const v = { mouza: clean(input.mouza, 60), jl: normDigits(input.jl), khatian: normDigits(input.khatian), dag: normDigits(input.dag).replace(/\s/g, '') };
  const need = holding && HOLDINGS[holding].needsPlot ? ['mouza', 'khatian', 'dag'] : ['mouza'];
  for (const k of Object.keys(v)) if ((need.includes(k) || v[k]) && !LAND_ID_RULES[k].re.test(v[k])) errors[k] = k;
  const deedNo = normDigits(clean(input.deedNo, 30));
  if (deedNo && !/^[\p{L}\p{M}\p{N}./ -]{1,30}$/u.test(deedNo)) errors.deedNo = 'deedNo';
  // Only the SHA-256 of each photo is kept: enough for the office to see the paper is the one sent, nothing to read.
  const photos = (Array.isArray(input.photos) ? input.photos : []).map(String).filter((h) => /^[0-9a-f]{64}$/.test(h)).slice(0, 5);
  return {
    ok: !Object.keys(errors).length, errors,
    value: { holding, areaDec, ...v, survey: SURVEY_TYPES[input.survey] ? input.survey : null, deedNo: deedNo || null, owner: clean(input.owner, 80) || null, photos },
  };
}

// Farmers fill the short form: these are asked of everyone else, and checked for a farmer only when given.
export const FARMER_OPTIONAL = ['nameEn', 'gender', 'postCode'];

// Check a sign-up. knownUpazila(id) says whether the upazila exists (the 495 + city corporations list).
// canonical(id) turns any upazila id into the one stored (engine/upazilaIds.js); without it the id is kept as given.
export function validateSignup(input = {}, opts = {}) {
  const { knownUpazila = () => true, canonical = (x) => x } = opts;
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
  const skip = (k) => role === 'farmer' && FARMER_OPTIONAL.includes(k) && !clean(input[k]);
  const nameEn = clean(input.nameEn, 80);
  if (!skip('nameEn') && !/^[A-Za-z][A-Za-z .'-]{1,79}$/.test(nameEn)) errors.nameEn = 'nameEn';
  const guardian = clean(input.guardian, 80);
  if ([...guardian].length < 2) errors.guardian = 'guardian';
  const dob = normDigits(clean(input.dob, 10));
  const age = ageOn(dob, opts.now);
  if (age == null) errors.dob = 'dob';
  else if (age < 18 || age > 110) errors.dob = 'age';
  const gender = GENDERS[input.gender] ? input.gender : null;
  if (!gender && !skip('gender')) errors.gender = 'gender';
  const nid = normaliseNid(input.nid);
  if (!nid) errors.nid = 'nid';
  else if (!errors.dob && !nidMatchesBirth(nid, dob)) errors.nid = 'nidYear';
  const em = normaliseEmail(input.email);
  if (!em.ok) errors.email = em.code;
  const union = clean(input.union, 60);
  if ([...union].length < 2) errors.union = 'union';
  const address = clean(input.address, 160);
  if ([...address].length < 3) errors.address = 'address';
  const postCode = normDigits(clean(input.postCode, 4));
  if (!skip('postCode') && !/^\d{4}$/.test(postCode)) errors.postCode = 'postCode';
  const pw = passwordCheck(input.password, { phone, name });
  if (!pw.ok) errors.password = pw.problems[0];
  const details = {};
  for (const f of role ? fieldsFor(role, input) : []) {
    const v = f === 'capacityT' ? Number(normDigits(input[f])) : f === 'sells' ? sellsOf(input[f]).join(',') : normDigits(clean(input[f], 60));
    if (!FIELD_RULES[f].check(v, opts)) errors[f] = f;
    else details[f] = v;
  }
  let land = null;
  if (role === 'farmer' && input.land) {
    const l = validateLand(input.land);
    for (const k of Object.keys(l.errors)) errors[`land_${k}`] = k;
    if (l.ok) land = { ...l.value, state: 'submitted', note: null };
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
    // Phone and email are "verified" only where the caller vouches for it (opts.trustVerified: the browser demo, after
    // its one-time code); a server that cannot send a code itself records them as unverified.
    value: role ? {
      role, name, phone, upazila, nid, details, payout, land,
      profile: { nameEn: nameEn || null, guardian, dob, gender, email: em.value, union, address, postCode: postCode || null },
      verified: { phone: !!(opts.trustVerified && input.verified?.phone), email: !!(opts.trustVerified && em.value && input.verified?.email) },
    } : null,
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

// What the office may decide, from which status to which. The land decisions touch only the farmer's land entry.
export const DECISIONS = { approve: ['pending', 'active'], reject: ['pending', 'rejected'], suspend: ['active', 'suspended'], reinstate: ['suspended', 'active'] };
export const LAND_DECISIONS = { land_ok: 'seen', land_back: 'back' };

// One review, worked out the same way in the browser and on the server. Returns { error } or { patch: { status?, land? } }.
// `landAt` is when the land entry the officer looked at was sent: if the farmer sent another since, the answer is no.
export function decideReview(account, decision, note, { landAt } = {}) {
  const n = clean(note, 300);
  if (Object.hasOwn(LAND_DECISIONS, decision)) {
    if (account.land?.state !== 'submitted' || (landAt && landAt !== account.land.at)) return { error: { code: 'E_STATE', en: 'there is no land entry waiting' } };
    if (decision === 'land_back' && n.length < 5) return { error: { code: 'E_NOTE', en: 'say why, so the person knows what to fix' } };
    return { note: n || null, patch: { land: { ...account.land, state: LAND_DECISIONS[decision], note: n || null } } };
  }
  const next = Object.hasOwn(DECISIONS, decision) ? DECISIONS[decision] : null;
  if (!next) return { error: { code: 'E_DECISION', en: 'unknown decision' } };
  if (account.status !== next[0]) return { error: { code: 'E_STATE', en: `the account is ${account.status}, not ${next[0]}` } };
  if (decision !== 'approve' && n.length < 5) return { error: { code: 'E_NOTE', en: 'say why, so the person knows what to fix' } };
  return { note: n || null, patch: { status: next[1], reviewNote: n || null } };
}
const nameForCode = (v) => v.details.orgName || v.details.businessName || v.profile.nameEn;
export function newMemberCode(v, codes) {
  return memberCode({ role: v.role, upazila: v.upazila, name: nameForCode(v), serial: nextSerial(codes, v.role, v.upazila) });
}

// The reducer. Actions: signup { input, at, passwordHash, resubmit }, land { id, land, at }, field { id, field (already checked by engine/ownField.js), at }, review { id, decision,
// note, by: { id, role, upazila }, at }. `passwordHash` is computed by the caller (WebCrypto PBKDF2 in the browser,
// scrypt on the server) so this stays pure and never sees a password in the clear after validation. `resubmit` is set
// only after the caller checked the password of an account the office sent back: the same account then waits again.
export function accountsReduce(s, a, opts = {}) {
  const st = { accounts: s.accounts ?? {}, log: s.log ?? [] };
  const put = (account, entry) => ({ accounts: { ...st.accounts, [account.id]: { ...account, agent: agentCheck(account, { now: a.at, similar: similarIn(st.accounts, account) }) } }, log: appendLog(st.log, { at: a.at, account: account.id, upazila: account.upazila, ...entry }), error: null });
  if (a.type === 'signup') {
    const v = validateSignup(a.input, opts);
    if (!v.ok) return fail(st, 'E_INVALID', Object.keys(v.errors).join(','));
    if (!a.passwordHash) return fail(st, 'E_HASH', 'no password hash');
    const id = accountId(v.value.phone, v.value.role);
    const old = st.accounts[id];
    if (old && !(a.resubmit && old.status === 'rejected')) return fail(st, 'E_EXISTS', 'an account with this mobile number and role already exists');
    const status = ROLES[v.value.role].approval === 'none' ? 'active' : 'pending';
    const code = old && old.upazila === v.value.upazila ? old.memberCode : newMemberCode(v.value, Object.values(st.accounts).map((x) => x.memberCode));
    const account = { id, ...v.value, land: v.value.land && { ...v.value.land, at: a.at }, memberCode: code, status, createdAt: old?.createdAt ?? a.at, passwordHash: a.passwordHash, reviewedBy: null, reviewNote: null };
    return put(account, { by: id, byRole: v.value.role, action: old ? 'resubmit' : status === 'active' ? 'signup_active' : 'signup' });
  }
  if (a.type === 'land') {
    const acc = st.accounts[a.id];
    if (!acc || acc.role !== 'farmer' || acc.status !== 'active') return fail(st, 'E_FORBIDDEN', 'only an active farmer account has a land entry');
    const l = validateLand(a.land);
    if (!l.ok) return fail(st, 'E_INVALID', Object.keys(l.errors).map((k) => `land_${k}`).join(','));
    return put({ ...acc, land: { ...l.value, state: 'submitted', note: null, at: a.at } }, { by: acc.id, byRole: acc.role, action: 'land_sent' });
  }
  // The field the farmer pages work with (engine/ownField.js): the farmer's own word, not something the office reviews.
  if (a.type === 'field') {
    const acc = st.accounts[a.id];
    if (!acc || acc.role !== 'farmer' || acc.status !== 'active') return fail(st, 'E_FORBIDDEN', 'only an active farmer account has a field');
    return put({ ...acc, field: a.field }, { by: acc.id, byRole: acc.role, action: 'field_saved' });
  }
  if (a.type === 'review') {
    const acc = st.accounts[a.id];
    if (!acc) return fail(st, 'E_NOT_FOUND', 'no such account');
    if (!canReview(a.by, acc)) return fail(st, 'E_FORBIDDEN', 'only this upazila’s office or an admin may do that');
    const d = decideReview(acc, a.decision, a.note, { landAt: a.landAt });
    if (d.error) return fail(st, d.error.code, d.error.en);
    const updated = { ...acc, ...d.patch, reviewedBy: a.by.id ?? a.by.role, reviewedAt: a.at };
    return {
      accounts: { ...st.accounts, [a.id]: updated },
      log: appendLog(st.log, { at: a.at, by: a.by.id ?? a.by.role, byRole: a.by.role, action: a.decision, account: a.id, upazila: acc.upazila, note: d.note }),
      error: null,
    };
  }
  return fail(st, 'E_ACTION', 'unknown action');
}

// An account waits for the office when it is pending, or when an active farmer sent land details to compare.
export const needsOffice = (a) => a.status === 'pending' || (a.status === 'active' && a.land?.state === 'submitted');
// What an officer sees: their upazila's accounts waiting, oldest first (first come, first checked).
export function reviewQueue(s, reviewer) {
  return Object.values(s.accounts ?? {})
    .filter((a) => needsOffice(a) && canReview(reviewer, a))
    .sort((x, y) => String(x.createdAt).localeCompare(String(y.createdAt)));
}

// What may an account do right now? Trading needs an active account; a pending one can look but not move crops or money.
export function canTrade(account) { return !!account && account.status === 'active'; }

// Never hand the hash or the full phone/NID to a page that does not need them.
export function publicAccount(a) {
  if (!a) return null;
  const { passwordHash, nid, payout, profile, agent, ...rest } = a;
  const pr = profile ?? {};
  const email = pr.email ? pr.email.replace(/^(.)(.*)(@.*)$/, (_, f, m, d) => `${f}${'•'.repeat(Math.min(6, m.length))}${d}`) : null;
  // Findings about other people's accounts are for the office only (officerOnly), never told to the applicant.
  const own = agent ? { ...agent, items: agent.items.filter((i) => !i.officerOnly) } : null;
  return { ...rest, agent: own, profile: profile ? { nameEn: pr.nameEn, union: pr.union, email } : null, phone: a.phone ? `${a.phone.slice(0, 3)}•••••${a.phone.slice(-3)}` : null, hasNid: !!nid, payout: payout ? { kind: payout.kind, account: maskAccount(payout.account) } : null };
}

// ---- One-time codes for the phone and email --------------------------------------------------------------------------
// A 6-digit code lives 5 minutes and allows 5 tries. The code is made by the caller (crypto.getRandomValues), so this
// stays pure. Without an SMS or email gateway the browser demo shows the code on screen, marked DEMO.
export const OTP_TTL_MS = 5 * 60 * 1000;
export const OTP_TRIES = 5;
export function otpCheck(sent, typed, now = Date.now()) {
  if (!sent?.code) return { ok: false, reason: 'none', sent };
  if (sent.tries >= OTP_TRIES) return { ok: false, reason: 'locked', sent };
  if (now - sent.at > OTP_TTL_MS) return { ok: false, reason: 'expired', sent };
  const t = normDigits(typed).replace(/\D/g, '');
  if (t !== sent.code) return { ok: false, reason: 'wrong', sent: { ...sent, tries: (sent.tries ?? 0) + 1 } };
  return { ok: true, sent };
}

// ---- What the upazila office sees when it checks a new account ---------------------------------------------------
// More than publicAccount (the officer must compare the details with the papers in front of them) but still not the
// whole NID: its last 4 digits are enough to match the card. The checks are the rules already run at sign-up plus the
// things only the office can do; "todo" means the office still has to do it, never that something is wrong.
export const PAPERS_TO_SEE = {
  farmer: ['nidCard'],
  coldstore: ['nidCard', 'damLicence', 'tradeLicenceCard'],
  buyer: ['nidCard', 'tradeLicenceCard'],
  seller: ['nidCard', 'tradeLicenceCard'],
  driver: ['nidCard', 'drivingLicence', 'blueBook', 'fitness'],
  bank: ['nidCard', 'branchLetter'],
};
export const PAPER_LABEL = {
  nidCard: { bn: 'আসল এনআইডি কার্ড', en: 'Original NID card' },
  damLicence: { bn: 'ডিএএম হিমাগার লাইসেন্স', en: 'DAM cold-store licence' },
  tradeLicenceCard: { bn: 'ট্রেড লাইসেন্স', en: 'Trade licence' },
  drivingLicence: { bn: 'বিআরটিএ ড্রাইভিং লাইসেন্স', en: 'BRTA driving licence' },
  blueBook: { bn: 'গাড়ির নিবন্ধন (ব্লু বুক)', en: 'Vehicle registration (blue book)' },
  fitness: { bn: 'ফিটনেস সনদ', en: 'Fitness certificate' },
  seedCard: { bn: 'বীজ ডিলার নিবন্ধন সনদ', en: 'Seed dealer registration certificate' },
  fertCard: { bn: 'সার বিক্রির নিবন্ধন সনদ', en: 'Fertiliser registration certificate' },
  pestCard: { bn: 'বালাইনাশক লাইসেন্স', en: 'Pesticide licence' },
  khatianCopy: { bn: 'খতিয়ান (পর্চা)', en: 'Khatian (porcha)' },
  deedCopy: { bn: 'দলিলের কপি', en: 'Copy of the deed' },
  ownerWord: { bn: 'জমির মালিকের কাগজ বা সম্মতি', en: 'The landowner’s paper or word' },
  branchLetter: { bn: 'শাখার নিয়োগ / অনুমোদন পত্র', en: 'Branch appointment / authority letter' },
};
// The papers this person brings: the role's, plus one for each licence a seller needs.
export function papersFor(a) {
  const base = PAPERS_TO_SEE[a?.role] ?? ['nidCard'];
  if (a?.role !== 'seller') return base;
  const s = sellsOf(a.details?.sells);
  return [...base, ...(s.includes('seed') ? ['seedCard'] : []), ...(s.includes('fertiliser') ? ['fertCard'] : []), ...(s.includes('protect') ? ['pestCard'] : [])];
}
export const landPapersFor = (land) => (HOLDINGS[land?.holding]?.needsPlot ? ['nidCard', 'khatianCopy', ...(land.deedNo ? ['deedCopy'] : [])] : ['nidCard', 'ownerWord']);
export function signupChecks(a, now) {
  if (!a) return [];
  const p = a.profile ?? {};
  const out = [];
  const add = (id, state, bn, en) => out.push({ id, state, bn, en });
  add('nid', normaliseNid(a.nid) ? 'ok' : 'bad', 'এনআইডির গঠন ঠিক', 'NID has a valid form');
  if (a.nid?.length === 17 && p.dob) add('nidYear', nidMatchesBirth(a.nid, p.dob) ? 'ok' : 'bad', 'এনআইডির সাল আর জন্মসাল মেলে', 'NID year matches the birth year');
  const age = ageOn(p.dob, now);
  if (age != null) add('age', age >= 18 ? 'ok' : 'bad', `বয়স ${age}`, `Age ${age}`);
  add('phone', a.verified?.phone ? 'ok' : 'todo', a.verified?.phone ? 'মোবাইল কোডে যাচাই' : 'মোবাইল: ফোন করে নিশ্চিত করুন', a.verified?.phone ? 'Mobile confirmed by code' : 'Mobile: call to confirm');
  const expiry = a.details?.licenceExpiry ?? a.details?.pestExpiry;
  if (expiry) {
    const days = Math.floor((Date.parse(`${expiry}T00:00:00Z`) - new Date(now ?? Date.now()).getTime()) / 864e5);
    add('licence', days < 0 ? 'bad' : days < 30 ? 'todo' : 'ok', days < 0 ? 'লাইসেন্সের মেয়াদ শেষ' : `লাইসেন্সের মেয়াদ আর ${days} দিন`, days < 0 ? 'Licence has expired' : `Licence valid ${days} more days`);
  }
  add('papers', 'todo', 'আসল কাগজ দেখুন', 'See the original papers');
  return out;
}
export function reviewAccount(a, now) {
  if (!a) return null;
  const p = a.profile ?? {};
  const { field: _mine, ...shown } = publicAccount(a); // where the farmer's field is was not sent to the office
  return {
    ...shown,
    agent: a.agent ?? null,
    profile: a.profile ? { nameEn: p.nameEn, guardian: p.guardian, dob: p.dob, age: ageOn(p.dob, now), gender: p.gender, union: p.union, address: p.address, postCode: p.postCode, email: p.email ?? null } : null,
    nidTail: a.nid ? a.nid.slice(-4) : null,
    nidLength: a.nid ? a.nid.length : 0,
    checks: signupChecks(a, now),
    papers: a.status === 'pending' ? papersFor(a) : landPapersFor(a.land),
  };
}
// The officer's note on an approval says which papers they saw, so the log records what "checked" meant.
export function approvalNote(papers = [], seen = {}, extra = '') {
  const list = papers.filter((k) => seen[k]).map((k) => PAPER_LABEL[k]?.en ?? k);
  return [list.length ? `Seen: ${list.join(', ')}` : '', String(extra ?? '').trim()].filter(Boolean).join('. ');
}
