// Tests for the trade desks: payments and escrow, bids and holds and disputes, co-op payouts, cold storage, truck pools.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { suggestRails, railAllows, holdEscrow, moveEscrow, RAIL_FACTS } from './payments.js';
import { placeBid, rankBids, acceptBid, holdLot, holdState, endHold, openDispute, addEvidence, decideDispute, MAX_HOLD_H } from './bids.js';
import { poolLot, splitPayout } from './coop.js';
import { occupancy, holdSpace, checkIn, checkOut, receiptIntact, storesWithRoom } from './coldStore.js';
import { poolTrucks, shareFare, poolSaving, newJob, advanceJob, deliveryCode } from './truckPool.js';

const at = '2026-12-11T08:00:00Z';
const later = (h) => new Date(new Date(at).getTime() + h * 3600e3).toISOString();

test('RTGS only from its sourced floor; small payments never suggested RTGS', () => {
  assert.equal(RAIL_FACTS.rtgs.minBdt, 100000);
  assert.deepEqual(railAllows('rtgs', 99999), { ok: false, why: 'below_min', min: 100000 });
  assert.ok(railAllows('rtgs', 100000).ok);
  const small = suggestRails(20000, { has: { bank: true, wallet: ['bkash'] } }).map((r) => r.rail);
  assert.ok(!small.includes('rtgs'));
  assert.equal(suggestRails(250000, { has: { bank: true } })[0].rail, 'rtgs');
  assert.ok(!suggestRails(5000, { has: { bank: true }, urgent: true }).some((r) => r.rail === 'beftn'), 'an urgent payment is not sent by batch');
  assert.deepEqual(suggestRails(5000, { has: {} }), []);
});

test('escrow: released only by the delivery code or the office', () => {
  const e = holdEscrow({ id: 'E1', orderId: 'O1', amountBdt: 30000, payRail: 'bkash', at });
  assert.throws(() => moveEscrow(e, 'release', { at }), /delivery code/);
  assert.equal(moveEscrow(e, 'release', { at, codeOk: true }).state, 'released');
  const d = moveEscrow(e, 'dispute', { at });
  assert.throws(() => moveEscrow(d, 'refund', { at }), /office/);
  const s = moveEscrow(d, 'split', { at, byOffice: true, farmerShareBdt: 21000 });
  assert.equal(s.releasedBdt + s.refundedBdt, 30000);
  assert.throws(() => holdEscrow({ id: 'E2', orderId: 'O2', amountBdt: 5000, payRail: 'rtgs', at }), /cannot carry/);
});

const lot = { id: 'L1', status: 'open', qtyKg: 2000, askBdtPerKg: 30, upazila: 'dhamrai' };

test('bids ranked by price, then size, then time; the farmer picks', () => {
  let l = placeBid(lot, { id: 'b1', buyerId: 'B1', priceBdtPerKg: 31, qtyKg: 500, at });
  l = placeBid(l, { id: 'b2', buyerId: 'B2', priceBdtPerKg: 33, qtyKg: 500, at: later(1) });
  l = placeBid(l, { id: 'b3', buyerId: 'B3', priceBdtPerKg: 33, qtyKg: 2000, at: later(2) });
  const r = rankBids(l, { marketBdtPerKg: 30 });
  assert.deepEqual(r.map((b) => b.id), ['b3', 'b2', 'b1']);
  assert.ok(Math.abs(r[0].vsAsk - 0.1) < 1e-9);
  const sold = acceptBid(l, 'b2', { at });
  assert.equal(sold.soldTo, 'B2');
  assert.deepEqual(sold.bids.map((b) => b.state), ['declined', 'accepted', 'declined']);
  assert.throws(() => placeBid(lot, { id: 'x', buyerId: 'B', priceBdtPerKg: 30, qtyKg: 3000, at }));
});

test('a hold lasts at most two days; lapse gives the deposit to the seller', () => {
  assert.throws(() => holdLot(lot, { buyerId: 'B1', priceBdtPerKg: 30, hours: MAX_HOLD_H + 1, at }));
  const h = holdLot(lot, { buyerId: 'B1', priceBdtPerKg: 30, hours: 24, at });
  assert.equal(h.hold.depositBdt, 6000);
  assert.throws(() => placeBid(h, { id: 'b', buyerId: 'B2', priceBdtPerKg: 40, qtyKg: 100, at }), /not open/);
  assert.equal(holdState(h, later(10)).state, 'active');
  assert.equal(holdState(h, later(25)).state, 'lapsed');
  assert.throws(() => endHold(h, 'complete', { at: later(25) }), /lapsed/);
  assert.equal(endHold(h, 'lapse', { at: later(25) }).hold.depositTo, 'seller');
  assert.equal(endHold(h, 'seller_withdraw', { at: later(2) }).hold.depositTo, 'buyer');
  assert.equal(endHold(h, 'complete', { at: later(2) }).status, 'sold');
});

test('a dispute is the lot’s own upazila office’s to decide, with a reason', () => {
  assert.throws(() => openDispute({ id: 'D', orderId: 'O', upazila: 'dhamrai', by: 'B1', reason: 'quality', deliveredAt: at, at: later(49) }), /48 hours/);
  let d = openDispute({ id: 'D', orderId: 'O', upazila: 'dhamrai', by: 'B1', reason: 'short_weight', claimKg: 80, deliveredAt: at, at: later(3) });
  d = addEvidence(d, { from: 'B1', kind: 'weighslip', text: 'scale shows 1920 kg', at: later(4) });
  assert.throws(() => decideDispute(d, { outcome: 'split', reason: 'weigh slip checked', officer: { id: 'O', upazila: 'godagari' }, at }), /upazila office/);
  assert.throws(() => decideDispute(d, { outcome: 'split', reason: 'ok', officer: { id: 'O', upazila: 'dhamrai' }, at }), /reason/);
  const done = decideDispute(d, { outcome: 'split', farmerShareBdt: 57600, reason: 'Both weigh slips checked; 80 kg short at delivery.', officer: { id: 'O', upazila: 'dhamrai' }, at: later(30) });
  assert.equal(done.state, 'decided');
  assert.equal(done.decision.late, false);
});

test('co-op payout: graded, costs shared by weight, adds up to the taka', () => {
  const c = [
    { memberId: 'm1', name: 'A', kg: 300, grade: 'A' },
    { memberId: 'm2', name: 'B', kg: 450, grade: 'B' },
    { memberId: 'm3', name: 'C', kg: 251, grade: 'A' },
  ];
  assert.deepEqual(poolLot(c).byGrade, { A: 551, B: 450 });
  const p = splitPayout(c, { pricePerKgByGrade: { A: 32, B: 28 }, costs: [{ label: 'truck', bdt: 3000 }, { label: 'toll', bdt: 333 }], coopFeeShare: 0.02 });
  assert.equal(p.members.reduce((a, m) => a + m.payoutBdt, 0), p.paidOutBdt);
  assert.ok(p.members[0].perKgBdt > p.members[1].perKgBdt, 'grade A is paid more per kg');
  assert.throws(() => splitPayout(c, { pricePerKgByGrade: { A: 32 } }), /grade B/);
  assert.throws(() => splitPayout(c, { pricePerKgByGrade: { A: 32, B: 28 }, coopFeeShare: 0.5 }));
});

test('cold storage: hold, check in by the scale, sealed receipt, room shown', () => {
  let s = { id: 'HS1', upazila: 'dhamrai', capacityKg: 10000, rentBdtPerKgSeason: 4, bookings: [] };
  assert.throws(() => holdSpace(s, { id: 'k0', by: 'F', crop: 'potato', kg: 20000, days: 2, at }), /space/);
  s = holdSpace(s, { id: 'k1', by: 'F1', crop: 'potato', kg: 6000, days: 3, at });
  assert.equal(occupancy(s, at).freeKg, 4000);
  assert.equal(occupancy(s, later(80)).freeKg, 10000, 'a lapsed hold frees its space');
  assert.throws(() => checkIn(s, 'k1', { weighedKg: 5800, at: later(80) }), /lapsed/);
  s = checkIn(s, 'k1', { weighedKg: 5800, at: later(5), sacks: 116 });
  const r = s.bookings[0].receipt;
  assert.equal(r.rentBdt, 23200);
  assert.ok(receiptIntact(r));
  assert.ok(!receiptIntact({ ...r, kg: 9000 }));
  assert.equal(storesWithRoom([s], { upazila: 'dhamrai', kg: 4000, now: later(6) }).length, 1);
  assert.equal(checkOut(s, 'k1', { at: later(9) }).bookings[0].state, 'out');
});

test('truck pool: first-fit decreasing by destination, fares add up, saving shown', () => {
  const lots = [
    { id: 'a', kg: 3000, to: 'Karwan Bazar' }, { id: 'b', kg: 2500, to: 'Karwan Bazar' },
    { id: 'c', kg: 1500, to: 'Karwan Bazar' }, { id: 'd', kg: 1000, to: 'Savar' }, { id: 'e', kg: 9000, to: 'Savar' },
  ];
  const trips = poolTrucks(lots, { capacityKg: 5000 });
  assert.ok(trips.every((t) => t.kg <= 5000));
  assert.equal(trips.filter((t) => t.to === 'Karwan Bazar').length, 2);
  assert.equal(trips.reduce((a, t) => a + t.kg, 0), 17000);
  const share = shareFare(trips[0], 7001);
  assert.equal(share.reduce((a, s) => a + s.fareBdt, 0), 7001);
  assert.ok(poolSaving(lots, trips, 7000).savedBdt >= 0);
});

test('a job: one step at a time, only its driver, delivered only with the code', () => {
  let j = newJob({ id: 'J1', trip: { to: 'X', loads: [], kg: 0 }, fareBdt: 7000, codeSeed: 'J1' });
  assert.ok(!JSON.stringify(j).includes(deliveryCode('J1')), 'the code itself never travels with the job');
  assert.throws(() => advanceJob(j, { to: 'loaded', at }));
  j = advanceJob(j, { to: 'accepted', driverId: 'D1', at });
  assert.throws(() => advanceJob(j, { to: 'loaded', driverId: 'D2', at }), /driver/);
  j = advanceJob(advanceJob(j, { to: 'loaded', driverId: 'D1', at }), { to: 'on_road', driverId: 'D1', at });
  assert.throws(() => advanceJob(j, { to: 'delivered', driverId: 'D1', code: '000000', at }), /code/);
  assert.equal(advanceJob(j, { to: 'delivered', driverId: 'D1', code: deliveryCode('J1'), at }).step, 'delivered');
});
