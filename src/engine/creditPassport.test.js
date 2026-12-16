import { test } from 'node:test';
import assert from 'node:assert/strict';
import { scorePassport, issuePassport, checkPassport, askLoan, decideLoan, repaymentDue, passportSummary, EXCLUDED } from './creditPassport.js';

const NOW = Date.UTC(2026, 11, 16);
const recent = (n) => Array.from({ length: n }, (_, i) => ({ at: new Date(NOW - i * 864e5 * 5).toISOString() }));
const good = { actions: recent(8), plan: { crop: 'Boro rice', seasonId: 'boro' }, trades: [{ state: 'delivered' }, { state: 'out' }], loans: [{ state: 'repaid' }], mobileMonths: 9, soilTested: true };

test('every point comes from a named factor and the total is their sum', () => {
  const s = scorePassport(good, NOW);
  assert.equal(s.score, s.factors.reduce((a, f) => a + f.points, 0));
  assert.ok(s.factors.every((f) => f.points <= f.max && f.evidence));
  assert.equal(s.band, 'strong');
});

test('no past loan is not counted against the farmer', () => {
  const a = scorePassport({ ...good, loans: [] }, NOW);
  const b = scorePassport({ ...good, loans: [{ state: 'repaid', late: true }] }, NOW);
  assert.equal(a.factors.find((f) => f.id === 'loans').points, 0);
  assert.ok(b.score <= a.score);
});

test('weather risk moves the due date, never the score', () => {
  const calm = scorePassport({ ...good, hazards90: 0 }, NOW);
  const stormy = scorePassport({ ...good, hazards90: 5 }, NOW);
  assert.equal(calm.score, stormy.score);
  assert.equal(stormy.weatherRisk, true);
  assert.ok(repaymentDue('boro', 2026, true) > repaymentDue('boro', 2026, false));
});

test('Boro repayment falls after its harvest (Boishakh), in the next year', () => {
  assert.equal(repaymentDue('boro', 2026, false), '2027-06-14');
});

test('a thin record is a field visit, not a refusal', () => {
  assert.equal(scorePassport({}, NOW).band, 'thin');
  const p = issuePassport({ farmerId: 'F1', input: {}, budgetBdt: 20000, bank: 'B1', gYear: 2026, now: NOW, consent: true });
  assert.equal(p.ceilingBdt, 0);
  const r = askLoan(p, 10000, NOW);
  assert.throws(() => decideLoan(r, 'decline', { by: 'officer', note: 'not enough record', now: NOW }), /field visit/);
  const v = decideLoan(r, 'visit', { by: 'officer', note: 'Tuesday', now: NOW });
  assert.equal(decideLoan(v, 'approve', { by: 'officer', amountBdt: 10000, now: NOW }).state, 'approved');
});

test('the passport needs consent, carries no personal fields, and breaks if edited', () => {
  assert.throws(() => issuePassport({ farmerId: 'F1', input: good, budgetBdt: 1, bank: 'B', gYear: 2026, now: NOW }), /agreed/);
  const p = issuePassport({ farmerId: 'F1', upazila: 'godagari', input: good, budgetBdt: 30000, bank: 'B1', gYear: 2026, now: NOW, consent: true });
  assert.deepEqual(p.excluded, EXCLUDED);
  for (const k of ['name', 'phone', 'nid', 'gender']) assert.equal(k in p, false);
  assert.equal(checkPassport(p, NOW).ok, true);
  assert.equal(checkPassport({ ...p, ceilingBdt: 99999 }, NOW).ok, false);
  assert.equal(checkPassport(p, NOW + 31 * 864e5).ok, false);
});

test('the bank cannot lend past the ceiling or refuse without a reason', () => {
  const p = issuePassport({ farmerId: 'F2', input: good, budgetBdt: 30000, bank: 'B1', gYear: 2026, now: NOW, consent: true });
  const r = askLoan(p, 25000, NOW);
  assert.throws(() => decideLoan(r, 'approve', { by: 'o', amountBdt: 40000, now: NOW }), /ceiling/);
  assert.throws(() => decideLoan(r, 'decline', { by: 'o', note: '', now: NOW }), /why/);
  const ok = decideLoan(r, 'approve', { by: 'o', now: NOW });
  assert.equal(ok.approvedBdt, 25000);
  const s = passportSummary([ok]);
  assert.equal(s.byBand.strong, 1);
  assert.equal(s.approvedBdt, 25000);
});
