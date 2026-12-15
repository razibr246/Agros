import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  ROLES, SIGNUP_ROLES, validateSignup, passwordCheck, normaliseNid, accountsReduce, emptyAccounts, accountsIntact,
  reviewQueue, canReview, canTrade, publicAccount, accountId,
} from './accounts.js';

const base = { nameEn: 'Karim Mia', guardian: 'Rahim Mia', dob: '1985-04-12', gender: 'male', nid: '19852612345678901', union: 'Kulla', address: 'Kulla village, house 4', postCode: '1350', role: 'buyer', name: 'Karim Traders', phone: '01712345678', upazila: 'dhamrai', password: 'mustard field at dawn', consent: true, businessName: 'Karim Traders', tradeLicence: 'TRAD/DSCC/1234' };
const at = '2026-12-11T10:00:00Z';

test('officers and admins are never signed up', () => {
  assert.ok(!SIGNUP_ROLES.includes('officer') && !SIGNUP_ROLES.includes('admin'));
  assert.equal(validateSignup({ ...base, role: 'officer' }).errors.role, 'appointed');
});

test('only the farmer gets in without the office', () => {
  for (const r of SIGNUP_ROLES) assert.equal(ROLES[r].approval, r === 'farmer' ? 'none' : 'office');
});

test('phone, NID and role fields are checked', () => {
  assert.ok(validateSignup(base).ok);
  assert.equal(validateSignup({ ...base, phone: '0171234567' }).errors.phone, 'phone');
  assert.equal(validateSignup({ ...base, phone: '+8801712345678' }).value.phone, '01712345678');
  assert.equal(normaliseNid('1234567890'), '1234567890');
  assert.equal(normaliseNid('12345678901'), null);
  assert.equal(validateSignup({ ...base, nid: '123' }).errors.nid, 'nid');
  assert.equal(validateSignup({ ...base, tradeLicence: '' }).errors.tradeLicence, 'tradeLicence');
  assert.equal(validateSignup({ ...base, role: 'bank', orgName: 'Krishi Bank', routingNo: '12345' }).errors.routingNo, 'routingNo');
  assert.equal(validateSignup({ ...base, consent: false }).errors.consent, 'consent');
  assert.equal(validateSignup(base, { knownUpazila: () => false }).errors.upazila, 'upazila');
});

test('passwords: length, not common, not the phone or name; no composition rules', () => {
  assert.deepEqual(passwordCheck('short').problems, ['short']);
  assert.ok(passwordCheck('password123').problems.includes('common'));
  assert.ok(passwordCheck('my number 12345678 ok', { phone: '01712345678' }).problems.includes('phone'));
  assert.ok(passwordCheck('karimtraders2026', { name: 'Karim Traders' }).problems.includes('name'));
  assert.ok(passwordCheck('সরিষার মাঠে ভোরের কুয়াশা').ok, 'a Bangla passphrase is fine');
  assert.ok(passwordCheck('alllowercasewords').ok, 'no digit or symbol required');
});

test('sign-up, review in the own upazila only, and a reason for every no', () => {
  let s = accountsReduce(emptyAccounts(), { type: 'signup', input: base, at, passwordHash: 'h' });
  assert.equal(s.error, null);
  const id = accountId('01712345678', 'buyer');
  assert.equal(s.accounts[id].status, 'pending');
  assert.ok(!canTrade(s.accounts[id]));
  assert.equal(accountsReduce(s, { type: 'signup', input: base, at, passwordHash: 'h' }).error.code, 'E_EXISTS');
  const other = { id: 'O2', role: 'officer', upazila: 'godagari' };
  const mine = { id: 'O1', role: 'officer', upazila: 'dhamrai' };
  assert.equal(reviewQueue(s, other).length, 0);
  assert.equal(reviewQueue(s, mine).length, 1);
  assert.equal(accountsReduce(s, { type: 'review', id, decision: 'approve', by: other, at }).error.code, 'E_FORBIDDEN');
  assert.equal(accountsReduce(s, { type: 'review', id, decision: 'reject', note: '', by: mine, at }).error.code, 'E_NOTE');
  s = accountsReduce(s, { type: 'review', id, decision: 'approve', by: mine, at });
  assert.equal(s.accounts[id].status, 'active');
  assert.ok(canTrade(s.accounts[id]));
  assert.equal(accountsReduce(s, { type: 'review', id, decision: 'approve', by: mine, at }).error.code, 'E_STATE');
  s = accountsReduce(s, { type: 'review', id, decision: 'suspend', note: 'trade licence expired', by: { id: 'A1', role: 'admin' }, at });
  assert.equal(s.accounts[id].status, 'suspended');
  assert.ok(accountsIntact(s.log).ok);
  assert.ok(!JSON.stringify(s.log).includes('01712345678'), 'no phone number in the log');
});

test('a farmer is active at once; nobody reviews their own account', () => {
  const s = accountsReduce(emptyAccounts(), { type: 'signup', input: { ...base, role: 'farmer' }, at, passwordHash: 'h' });
  const acc = Object.values(s.accounts)[0];
  assert.equal(acc.status, 'active');
  assert.ok(!canReview({ id: acc.id, role: 'officer', upazila: 'dhamrai' }, acc));
});

test('the log shows an edit', () => {
  let s = accountsReduce(emptyAccounts(), { type: 'signup', input: base, at, passwordHash: 'h' });
  s = accountsReduce(s, { type: 'review', id: Object.keys(s.accounts)[0], decision: 'approve', by: { id: 'A1', role: 'admin' }, at });
  const forged = s.log.map((e, i) => (i === 1 ? { ...e, action: 'reject' } : e));
  assert.deepEqual(accountsIntact(forged), { ok: false, brokenAt: 2 });
});

test('a page never gets the hash, the NID or the full phone', () => {
  const s = accountsReduce(emptyAccounts(), { type: 'signup', input: { ...base, nid: '1234567890' }, at, passwordHash: 'secret-hash' });
  const p = publicAccount(Object.values(s.accounts)[0]);
  assert.equal(p.passwordHash, undefined);
  assert.equal(p.nid, undefined);
  assert.equal(p.hasNid, true);
  assert.equal(p.phone, '017•••••678');
});

test('the app’s short upazila id and the national one meet on one key', async () => {
  const { canonicalUpazila, knownUpazila } = await import('./upazilaIds.js');
  assert.equal(canonicalUpazila('dhamrai'), 'dhaka-dhamrai');
  assert.equal(canonicalUpazila('dhaka-dhamrai'), 'dhaka-dhamrai');
  assert.equal(canonicalUpazila('atlantis'), null);
  const v = validateSignup({ ...base, upazila: 'dhamrai' }, { knownUpazila, canonical: canonicalUpazila });
  assert.equal(v.value.upazila, 'dhaka-dhamrai');
  const { UPAZILAS } = await import('../data/upazilas.js');
  for (const id of Object.keys(UPAZILAS)) assert.ok(canonicalUpazila(id), `${id} has a national id`);
});

test('payout: a wallet needs a BD mobile, a bank a 9-20 digit account; always masked on a page', () => {
  assert.equal(validateSignup({ ...base, payoutKind: 'bkash', payoutAccount: '0171' }).errors.payout, 'payout');
  assert.equal(validateSignup({ ...base, payoutKind: 'bank', payoutAccount: '12-34' }).errors.payout, 'payout');
  const v = validateSignup({ ...base, payoutKind: 'nagad', payoutAccount: '+8801812345678' });
  assert.deepEqual(v.value.payout, { kind: 'nagad', account: '01812345678' });
  const s = accountsReduce(emptyAccounts(), { type: 'signup', input: { ...base, payoutKind: 'bank', payoutAccount: '2050123456789' }, at, passwordHash: 'h' });
  assert.deepEqual(publicAccount(Object.values(s.accounts)[0]).payout, { kind: 'bank', account: '205•••789' });
});

test('sign-up offers five roles: farmer, cold storage owner, buyer, truck driver, bank (no co-op)', () => {
  assert.deepEqual(SIGNUP_ROLES, ['farmer', 'coldstore', 'buyer', 'driver', 'bank']);
  assert.equal(validateSignup({ ...base, role: 'coop', orgName: 'Samity', regNo: 'REG-1' }).errors.role, 'role');
});

test('every identity field is checked: English name, guardian, birth date and age, gender, NID, address', () => {
  const now = '2026-12-14T00:00:00Z';
  const e = (over) => validateSignup({ ...base, ...over }, { now }).errors;
  assert.deepEqual(validateSignup(base, { now }).errors, {});
  assert.equal(e({ nameEn: 'করিম' }).nameEn, 'nameEn');
  assert.equal(e({ guardian: '' }).guardian, 'guardian');
  assert.equal(e({ dob: '1985-02-30' }).dob, 'dob');
  assert.equal(e({ dob: '2012-01-01' }).dob, 'age');
  assert.equal(e({ gender: 'x' }).gender, 'gender');
  assert.equal(e({ nid: '' }).nid, 'nid');
  assert.equal(e({ nid: '19902612345678901' }).nid, 'nidYear');
  assert.equal(e({ nid: '1234567890' }).nid, undefined);
  assert.equal(e({ union: '' }).union, 'union');
  assert.equal(e({ address: 'x' }).address, 'address');
  assert.equal(e({ postCode: '135' }).postCode, 'postCode');
});

test('email is optional; a Gmail address must follow Gmail’s own rule', () => {
  const e = (email) => validateSignup({ ...base, email }).errors.email;
  assert.equal(e(''), undefined);
  assert.equal(e('karim.traders@gmail.com'), undefined);
  assert.equal(e('office@krishi.gov.bd'), undefined);
  assert.equal(e('karim@'), 'email');
  assert.equal(e('kar@gmail.com'), 'gmail');
  assert.equal(e('.karim123@gmail.com'), 'gmail');
  assert.equal(validateSignup({ ...base, email: 'Karim.Traders@Gmail.com' }).value.profile.email, 'karim.traders@gmail.com');
});

test('a licence past its expiry date is refused for cold stores and drivers', () => {
  const now = '2026-12-14T00:00:00Z';
  const cs = { ...base, role: 'coldstore', orgName: 'Ma Cold Storage', licenceNo: 'DAM/GOD/100', capacityT: 3000 };
  assert.equal(validateSignup({ ...cs, licenceExpiry: '2026-12-01' }, { now }).errors.licenceExpiry, 'licenceExpiry');
  assert.equal(validateSignup({ ...cs, licenceExpiry: '2027-06-30' }, { now }).errors.licenceExpiry, undefined);
});

test('phone and email count as verified only when the caller vouches for its own code check', () => {
  const input = { ...base, email: 'karim.traders@gmail.com', verified: { phone: true, email: true } };
  assert.deepEqual(validateSignup(input).value.verified, { phone: false, email: false });
  assert.deepEqual(validateSignup(input, { trustVerified: true }).value.verified, { phone: true, email: true });
});

test('each account gets a member code with its place, a serial and the name’s short form; the NID stays private', () => {
  let s = accountsReduce(emptyAccounts(), { type: 'signup', input: { ...base, upazila: 'dhaka-dhamrai' }, at, passwordHash: 'h' });
  s = accountsReduce(s, { type: 'signup', input: { ...base, upazila: 'dhaka-dhamrai', phone: '01812345678', businessName: 'Sonali Agro' }, at, passwordHash: 'h' });
  const codes = Object.values(s.accounts).map((a) => a.memberCode).sort();
  assert.match(codes[0], /^BY-DHK26-DHM14-0001-KT-[0-9A-Z]$/);
  assert.match(codes[1], /^BY-DHK26-DHM14-0002-SA-[0-9A-Z]$/);
  const pub = publicAccount(Object.values(s.accounts)[0]);
  assert.equal(pub.nid, undefined);
  assert.equal(pub.profile.dob, undefined);
});

test('a one-time code expires after 5 minutes and locks after 5 wrong tries', async () => {
  const { otpCheck } = await import('./accounts.js');
  const sent = { code: '482913', at: 1000, tries: 0 };
  assert.equal(otpCheck(sent, '482 913', 2000).ok, true);
  assert.equal(otpCheck(sent, '482913', 1000 + 5 * 60 * 1000 + 1).reason, 'expired');
  let s = sent;
  for (let i = 0; i < 5; i++) s = otpCheck(s, '000000', 2000).sent;
  assert.equal(otpCheck(s, '482913', 2000).reason, 'locked');
});

test('the office sees the identity to compare with the papers, the NID’s last 4 digits only, and the open checks', async () => {
  const { reviewAccount, approvalNote, PAPERS_TO_SEE } = await import('./accounts.js');
  const now = '2026-12-14T00:00:00Z';
  const input = { ...base, role: 'driver', licenceNo: 'DK0012345', licenceExpiry: '2027-06-30', vehicleReg: 'DHAKA METRO TA 11-2233', capacityT: 5 };
  const s = accountsReduce(emptyAccounts(), { type: 'signup', input, at, passwordHash: 'h' }, { now });
  const r = reviewAccount(Object.values(s.accounts)[0], now);
  assert.equal(r.nid, undefined);
  assert.equal(r.nidTail, '8901');
  assert.equal(r.profile.guardian, 'Rahim Mia');
  assert.equal(r.profile.age, 41);
  const state = Object.fromEntries(r.checks.map((c) => [c.id, c.state]));
  assert.deepEqual(state, { nid: 'ok', nidYear: 'ok', age: 'ok', phone: 'todo', licence: 'ok', papers: 'todo' });
  assert.deepEqual(r.papers, PAPERS_TO_SEE.driver);
  assert.equal(approvalNote(r.papers, { nidCard: true, drivingLicence: true }), 'Seen: Original NID card, BRTA driving licence');
});
