import test from 'node:test';
import assert from 'node:assert/strict';
import { validateRecord, canKeep, newRecordId, RECORD_ID, moneySummary, LIMITS } from './deskRecords.js';
import { holdEscrow, moveEscrow } from './payments.js';
import { holdLot, endHold, acceptBid } from './bids.js';

const pool = { name: 'Deopara samity lot', crop: 'tomato', members: [{ memberId: 'm1', name: 'Member one', kg: 100, grade: 'A' }], prices: { A: 30 }, costs: [], feeShare: 0.02 };

test('desk records: each kind needs the fields its engine works on', () => {
  assert.equal(validateRecord('pool', pool).ok, true);
  assert.deepEqual(validateRecord('pool', { ...pool, feeShare: 0.25 }).errors, ['feeShare']);
  assert.deepEqual(validateRecord('pool', { ...pool, members: [{ name: 'x', kg: -1, grade: 'A' }] }).errors, ['members']);
  assert.equal(validateRecord('store', { name: 'My himagar', capacityKg: 1000, rentBdtPerKgSeason: 4, bookings: [] }).ok, true);
  assert.deepEqual(validateRecord('store', { name: 'My himagar', capacityKg: 0, rentBdtPerKgSeason: 4, bookings: [] }).errors, ['capacityKg']);
  assert.equal(validateRecord('trip', { capacityKg: 5000, fareBdt: 9000, lots: [{ id: 'L1', to: 'Dhaka', kg: 300 }] }).ok, true);
  assert.equal(validateRecord('lot', { crop: 'potato', qtyKg: 900, askBdtPerKg: 20, status: 'open', bids: [] }).ok, true);
  assert.deepEqual(validateRecord('nope', {}).errors, ['kind']);
});

test('desk records: only plain, bounded data is saved', () => {
  assert.equal(validateRecord('pool', { ...pool, name: 'x'.repeat(LIMITS.string + 1) }).ok, false);
  assert.equal(validateRecord('pool', JSON.parse('{"__proto__":{"admin":true},"name":"ab","crop":"c"}')).ok, false);
  assert.equal(validateRecord('pool', { ...pool, members: Array.from({ length: LIMITS.array + 1 }, () => pool.members[0]) }).ok, false);
  assert.equal(validateRecord('pool', { ...pool, prices: { A: Infinity } }).ok, false);
  assert.equal(validateRecord('pool', [pool]).ok, false);
});

test('desk records: roles keep only their own kinds', () => {
  assert.equal(canKeep('coop', 'pool'), true);
  assert.equal(canKeep('driver', 'pool'), false);
  assert.equal(canKeep('coldstore', 'store'), true);
  assert.equal(canKeep('officer', 'escrow'), false);
});

test('desk records: ids carry no personal data and match the pattern the server accepts', () => {
  const id = newRecordId('trip');
  assert.match(id, RECORD_ID);
  assert.equal(RECORD_ID.test('trip-01711000101-abcdef'), false);
});

test('desk records: the money summary adds escrow and holds from the owner’s records only', () => {
  const at = '2026-12-12T08:00:00Z';
  const e1 = holdEscrow({ id: 'e1', orderId: 'o1', amountBdt: 5000, payRail: 'bkash', at });
  const e2 = moveEscrow(holdEscrow({ id: 'e2', orderId: 'o2', amountBdt: 8000, payRail: 'bkash', at }), 'release', { at, codeOk: true });
  const e3 = moveEscrow(moveEscrow(holdEscrow({ id: 'e3', orderId: 'o3', amountBdt: 1000, payRail: 'bkash', at }), 'dispute', { at }), 'split', { at, byOffice: true, farmerShareBdt: 600 });
  const open = { id: 'l1', crop: 'tomato', qtyKg: 1000, askBdtPerKg: 30, status: 'open', bids: [{ id: 'b1', buyerId: 'B', priceBdtPerKg: 31, qtyKg: 1000, state: 'open' }] };
  const held = holdLot(open, { buyerId: 'B', priceBdtPerKg: 30, hours: 1, at });
  const lapsed = endHold(held, 'lapse', { at: '2026-12-12T10:00:00Z' });
  const sold = acceptBid(open, 'b1', { at });
  const s = moneySummary([{ kind: 'escrow', data: e1 }, { kind: 'escrow', data: e2 }, { kind: 'escrow', data: e3 }, { kind: 'lot', data: held }, { kind: 'lot', data: lapsed }, { kind: 'lot', data: sold }]);
  assert.equal(s.heldBdt, 5000);
  assert.equal(s.releasedBdt, 8600);
  assert.equal(s.refundedBdt, 400);
  assert.equal(s.depositsHeldBdt, 3000);
  assert.equal(s.depositsKeptBdt, 3000);
  assert.equal(s.salesBdt, 31000);
  assert.equal(moneySummary([]).heldBdt, 0);
});
