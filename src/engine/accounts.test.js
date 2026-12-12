import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  ROLES, SIGNUP_ROLES, validateSignup, passwordCheck, normaliseNid, accountsReduce, emptyAccounts, accountsIntact,
  reviewQueue, canReview, canTrade, publicAccount, accountId,
} from './accounts.js';

const base = { role: 'buyer', name: 'Karim Traders', phone: '01712345678', upazila: 'dhamrai', password: 'mustard field at dawn', consent: true, businessName: 'Karim Traders', tradeLicence: 'TRAD/DSCC/1234' };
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
