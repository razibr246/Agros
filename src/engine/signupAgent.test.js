import { test } from 'node:test';
import assert from 'node:assert/strict';
import { accountsReduce, emptyAccounts, publicAccount, reviewAccount } from './accounts.js';
import { agentCheck, similarIn } from './signupAgent.js';

const at = '2026-12-24T06:00:00Z';
const driver = { role: 'driver', name: 'Karim Mia', nameEn: 'Karim Mia', guardian: 'Rahim Mia', dob: '1985-04-12', gender: 'male', nid: '1234567890', union: 'Kulla', address: 'Kulla village', postCode: '1350', phone: '01712345678', upazila: 'dhaka-dhamrai', password: 'mustard field at dawn', consent: true, licenceNo: 'DK0012345', licenceExpiry: '2027-06-30', vehicleReg: 'ঢাকা মেট্রো-ট ১১-২২৩৩', capacityT: '৫' };
const land = { holding: 'own', area: 66, mouza: 'Kulla', khatian: '123', dag: '456' };
const join = (s, input) => { const n = accountsReduce(s, { type: 'signup', input, at, passwordHash: 'h' }, { now: at }); assert.equal(n.error, null); return n; };
const byPhone = (s, p) => Object.values(s.accounts).find((a) => a.phone === p);

test('a driver is told what to bring; the agent never opens the account itself', () => {
  const a = byPhone(join(emptyAccounts(), driver), driver.phone);
  assert.equal(a.agent.verdict, 'office');
  assert.equal(a.status, 'pending');
  assert.match(a.agent.reply.en, /BRTA driving licence.*blue book.*Fitness/);
});

test('a farmer with no land is told the account is open; with land, that the office looks at it', () => {
  const f = { ...driver, role: 'farmer' };
  assert.equal(byPhone(join(emptyAccounts(), f), f.phone).agent.verdict, 'open');
  const a = byPhone(join(emptyAccounts(), { ...f, land }), f.phone);
  assert.equal(a.agent.verdict, 'office');
  assert.equal(a.agent.items.find((i) => i.id === 'landRecord').state, 'office');
});

test('no reply claims a record, a licence or ownership was confirmed', () => {
  for (const input of [driver, { ...driver, role: 'farmer' }, { ...driver, role: 'farmer', land }]) {
    const { reply, items } = byPhone(join(emptyAccounts(), input), driver.phone).agent;
    const all = [reply, ...items].map((x) => `${x.bn} ${x.en}`).join(' ');
    assert.ok(!/verified|genuine|confirmed (with|by) (the )?(NID|BRTA|DAM)|you own|আপনি মালিক|মালিকানা প্রমাণিত/i.test(all), all);
  }
});

test('an area that looks like a slip of unit is asked again', () => {
  const a = byPhone(join(emptyAccounts(), { ...driver, role: 'farmer', land: { ...land, area: 60, unit: 'acre' } }), driver.phone);
  assert.equal(a.agent.verdict, 'fix');
});

test('a number used on someone else’s account is shown to the office and never to the applicant', () => {
  let s = join(emptyAccounts(), driver);
  s = join(s, { ...driver, phone: '01812345678', name: 'Someone Else' });
  const a = byPhone(s, '01812345678');
  assert.deepEqual(similarIn(s.accounts, a), { nid: 1, licenceNo: 1, vehicleReg: 1 });
  assert.ok(reviewAccount(a, at).agent.items.some((i) => i.id === 'same_nid'));
  assert.ok(!publicAccount(a).agent.items.some((i) => i.id.startsWith('same_')));
  assert.ok(!/same|একই/i.test(JSON.stringify(publicAccount(a).agent)), 'not in the reply either');
  s = join(s, { ...driver, role: 'buyer', businessName: 'Karim Traders', tradeLicence: 'TRAD/1234' });
  assert.deepEqual(similarIn(s.accounts, Object.values(s.accounts).find((x) => x.role === 'buyer')), { nid: 1 }, 'the same person’s other role is not a finding');
});

test('two farmers giving the same plot is for the office to sort out', () => {
  let s = join(emptyAccounts(), { ...driver, role: 'farmer', land });
  s = join(s, { ...driver, role: 'farmer', nid: '9876543210', phone: '01812345678', land });
  assert.ok(byPhone(s, '01812345678').agent.items.some((i) => i.id === 'same_plot' && i.officerOnly));
  assert.ok(agentCheck(byPhone(s, '01812345678'), { now: at }).items.every((i) => !i.officerOnly), 'only when a duplicate is found');
});
