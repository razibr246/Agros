import test from 'node:test';
import assert from 'node:assert/strict';
import { estimateFare, matchDrivers, createBooking, bookingCode, driverAccept, driverCounter, customerAccept, customerCounter, cancelBooking, payBooking, driverAdvance, deliver, disputeBooking, rateTrip, tripProgress, driverEarnings, MAX_ROUNDS } from './truckBooking.js';
import { RATE_USD_PER_TKM, TK_PER_USD } from './exchange.js';

const AT = '2026-12-14T04:00:00Z';
const later = (h) => new Date(Date.parse(AT) + h * 3600e3).toISOString();
const farmer = { id: 'F001', role: 'farmer', name: 'Karim' };
const driver = { id: 'D1', name: 'Rahim', vehicleReg: 'Rajshahi-Ta 11-2233' };
const from = { upazila: 'godagari', union: 'Deopara', loc: [24.47, 88.33] };
const to = { upazila: 'dhamrai', union: 'Kulla', loc: [23.92, 90.2] };

test('fare estimate is km × tonnes × the cited rate, a whole truck unless shared', () => {
  const e = estimateFare({ km: 250, kg: 3000 });
  const tk = RATE_USD_PER_TKM * TK_PER_USD; // ≈ 11.59 Tk per ton-km
  assert.equal(e.trucks, 1);
  assert.equal(e.fareBdt, Math.round((7 * 250 * tk) / 10) * 10); // whole 7-ton truck
  assert.equal(e.sharedFareBdt, Math.round((3 * 250 * tk) / 10) * 10);
  assert.ok(e.rangeBdt[0] < e.fareBdt && e.fareBdt < e.rangeBdt[1]);
  assert.equal(e.hours, Math.round((250 / 19) * 10) / 10);
  assert.equal(estimateFare({ km: 10, kg: 15000 }).trucks, 3);
  assert.throws(() => estimateFare({ km: 0, kg: 1 }), /distance/);
});

test('drivers are matched only when online, verified, near and big enough; nearest first', () => {
  const ds = [
    { id: 'far', loc: [23.8, 90.4], capacityKg: 7000, online: true, canOperate: true },
    { id: 'near', loc: [24.48, 88.34], capacityKg: 7000, online: true, canOperate: true, rating: 4.1 },
    { id: 'unverified', loc: [24.47, 88.33], capacityKg: 7000, online: true, canOperate: false },
    { id: 'offline', loc: [24.47, 88.33], capacityKg: 7000, online: false, canOperate: true },
    { id: 'small', loc: [24.47, 88.33], capacityKg: 1000, online: true, canOperate: true },
  ];
  const m = matchDrivers(ds, { pickup: from.loc, kg: 3000 });
  assert.deepEqual(m.map((d) => d.id), ['near']);
  assert.ok(m[0].etaMin >= 5);
});

function booked() {
  return createBooking({ id: 'BK1', customer: farmer, from, to, crop: 'potato', kg: 3000, km: 250, at: AT, codeSeed: 'seed-1' });
}

test('the full trip: request, accept, pay into escrow, pick up, deliver by code, rate', () => {
  let b = booked();
  assert.equal(b.state, 'requested');
  assert.equal(b.fareBdt, b.estimate.fareBdt);
  b = driverAccept(b, { driver, at: later(0.1) });
  assert.equal(b.state, 'accepted');
  assert.throws(() => driverAdvance(b, { driverId: 'D1', at: AT }), /nothing to do/);
  b = payBooking(b, { rail: 'bkash', at: later(0.2) });
  assert.equal(b.escrow.state, 'held');
  assert.equal(b.escrow.amountBdt, b.fareBdt);
  assert.throws(() => cancelBooking(b, { by: 'F001', at: AT }), /office/);
  assert.throws(() => driverAdvance(b, { driverId: 'D2', at: AT }), /only the driver/);
  b = driverAdvance(b, { driverId: 'D1', at: later(1) });
  b = driverAdvance(b, { driverId: 'D1', at: later(1.5) });
  b = driverAdvance(b, { driverId: 'D1', at: later(2) });
  assert.equal(b.state, 'on_road');
  assert.ok(tripProgress(b, later(5)) > 0.2 && tripProgress(b, later(5)) < 0.97);
  assert.throws(() => deliver(b, { driverId: 'D1', code: '000000', at: later(15) }), /not right/);
  b = deliver(b, { driverId: 'D1', code: bookingCode('seed-1'), at: later(15) });
  assert.equal(b.state, 'delivered');
  assert.equal(b.escrow.state, 'released');
  b = rateTrip(b, { stars: 5, at: later(16) });
  const e = driverEarnings([b], 'D1');
  assert.equal(e.trips, 1);
  assert.equal(e.earnedBdt, b.fareBdt);
  assert.equal(e.rating, 5);
});

test('haggling: the driver names a price, the customer answers, rounds are limited', () => {
  let b = createBooking({ id: 'BK2', customer: { id: 'B1', role: 'buyer', name: 'Dhaka rice' }, from, to, crop: 'paddy', kg: 3000, km: 250, offerBdt: 15000, at: AT });
  assert.equal(b.fareBdt, 15000);
  b = driverCounter(b, { driver, bdt: 19000, at: AT });
  assert.equal(b.state, 'countered');
  b = customerCounter(b, { bdt: 17000, at: AT });
  assert.equal(b.state, 'requested');
  assert.equal(b.driverId, null);
  b = driverCounter(b, { driver, bdt: 18000, at: AT });
  b = customerAccept(b, { at: AT });
  assert.equal(b.state, 'accepted');
  assert.equal(b.fareBdt, 18000);
  let c = createBooking({ id: 'BK3', customer: farmer, from, to, crop: 'paddy', kg: 3000, km: 250, at: AT });
  for (let i = 0; c.offers.length < MAX_ROUNDS; i++) c = i % 2 ? customerCounter(c, { bdt: 15000 + i, at: AT }) : driverCounter(c, { driver, bdt: 20000 - i, at: AT });
  assert.throws(() => (c.state === 'requested' ? driverCounter(c, { driver, bdt: 1, at: AT }) : customerCounter(c, { bdt: 1, at: AT })), /too many/);
});

test('only farmers and buyers book; cancel before paying; disputes freeze the money', () => {
  assert.throws(() => createBooking({ id: 'x', customer: { id: 'D', role: 'driver' }, from, to, kg: 1, km: 1, at: AT }), /farmer or a buyer/);
  const c = cancelBooking(booked(), { by: 'F001', at: AT });
  assert.equal(c.state, 'cancelled');
  let b = payBooking(driverAccept(booked(), { driver, at: AT }), { rail: 'nagad', at: AT });
  assert.throws(() => disputeBooking(b, { by: 'F001', at: AT, note: 'x' }), /say what/);
  b = disputeBooking(b, { by: 'F001', at: AT, note: 'Truck never came' });
  assert.equal(b.escrow.state, 'disputed');
});
