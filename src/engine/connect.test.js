import { test } from 'node:test';
import assert from 'node:assert/strict';
import { KINDS, FIELDS, STATUS, kindsFor, receivers, statusOf, nextAsk, validateRequest, actionsFor, answer, phoneFor, sideOf, readMessage, canWrite } from './connect.js';

const today = '2026-12-24';
const truck = { kind: 'truck', details: { goods: 'আলু', weightKg: '২০০০', pickup: 'চৌহাট', drop: 'কারওয়ান বাজার', date: '২০২৬-১২-২৫' } };

test('every role but the office can reach the office, and every kind has real fields', () => {
  for (const r of ['farmer', 'buyer', 'seller', 'coldstore', 'driver', 'bank']) assert.ok(kindsFor(r).includes('help'), r);
  assert.deepEqual(kindsFor('farmer'), ['truck', 'storage', 'crop', 'supply', 'loan', 'help']);
  for (const k of Object.values(KINDS)) for (const f of k.fields) assert.ok(FIELDS[f]);
});
test('a request is checked, in Bangla digits too; a past day, a wrong role and an odd kind are refused', () => {
  const v = validateRequest(truck, { fromRole: 'farmer', today });
  assert.ok(v.ok); assert.equal(v.value.details.weightKg, 2000); assert.equal(v.value.details.date, '2026-12-25');
  assert.deepEqual(validateRequest({ ...truck, details: { ...truck.details, date: '2026-12-23', weightKg: 'x' } }, { fromRole: 'farmer', today }).errors, { weightKg: 'weightKg', date: 'date' });
  assert.equal(validateRequest(truck, { fromRole: 'bank', today }).ok, false);
  assert.equal(validateRequest({ kind: 'constructor' }, { fromRole: 'farmer', today }).ok, false);
});
test('offer, agree, finish: each side only on its turn, and only at the price it saw', () => {
  let r = { kind: 'truck', status: 'sent', fromId: 'A', toId: 'B', priceBdt: null };
  assert.equal(answer(r, 'from', 'accept').error, 'E_STATE');
  assert.equal(answer(r, 'to', 'offer', { priceBdt: 0 }).error, 'E_PRICE');
  r = { ...r, ...answer(r, 'to', 'offer', { priceBdt: '৪৫০০' }).patch };
  assert.deepEqual([r.status, r.priceBdt], ['offered', 4500]);
  assert.equal(phoneFor(r, '017'), null, 'no phone before both agree');
  assert.equal(answer(r, 'from', 'accept', { seenPrice: 4000 }).error, 'E_PRICE_CHANGED');
  r = { ...r, ...answer(r, 'from', 'accept', { seenPrice: 4500 }).patch };
  assert.equal(phoneFor(r, '017'), '017');
  assert.equal(answer(r, 'to', 'done').error, 'E_STATE', 'the customer says it is done, not the carrier');
  r = { ...r, ...answer(r, 'from', 'done').patch };
  assert.deepEqual(actionsFor(r, 'from'), []); assert.equal(canWrite(r), false);
});
test('every kind of account can reach another and be reached; only the office may write first to anyone, in its own upazila', () => {
  const roles = ['farmer', 'buyer', 'seller', 'coldstore', 'driver', 'bank', 'officer'];
  for (const r of roles) { assert.ok(kindsFor(r).length, `${r} can ask`); assert.ok(Object.keys(KINDS).some((k) => receivers(k).includes(r)), `${r} can be asked`); }
  assert.deepEqual(Object.keys(KINDS).filter((k) => receivers(k).includes('farmer')), ['notice'], 'nobody but the office finds farmers');
  assert.equal(KINDS.notice.sameUpazila, true); assert.deepEqual(KINDS.notice.from, ['officer']);
  assert.equal(statusOf({ kind: 'notice', status: 'accepted' }), KINDS.notice.agreed); assert.equal(statusOf({ kind: 'truck', status: 'accepted' }), STATUS.accepted);
});
test('an agreed sale offers a truck next, filled in; an open one, or a driver, gets none', () => {
  const r = { kind: 'crop', status: 'accepted', details: { goods: 'আলু', weightKg: 1200, date: '2026-12-26' } };
  assert.deepEqual(nextAsk(r, 'farmer'), { kind: 'truck', details: { goods: 'আলু', weightKg: '1200', date: '2026-12-26' } });
  assert.equal(nextAsk({ ...r, status: 'offered' }, 'farmer'), null); assert.equal(nextAsk(r, 'driver'), null);
  assert.equal(nextAsk({ ...r, kind: 'truck' }, 'farmer'), null);
});
test('a loan question has no price; a stranger has no side; a message is plain text', () => {
  const r = { kind: 'loan', status: 'sent', fromId: 'A', toId: 'B' };
  assert.deepEqual(actionsFor(r, 'to'), ['accept', 'decline']);
  assert.equal(sideOf(r, 'C'), null); assert.deepEqual(actionsFor(r, null), []);
  assert.equal(readMessage(' <b>হ্যালো</b> '), 'b হ্যালো /b'); assert.equal(readMessage('   '), null);
});
