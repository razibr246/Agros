import { test } from 'node:test';
import assert from 'node:assert/strict';
import { pickupWeather, freshness, shareText, headingYourWay, rankForTrip, SOS_NUMBER } from './tripPlus.js';
import { createBooking, pickupPin, driverAccept, payBooking, driverAdvance, suggestVehicle, matchDrivers, bookingCode } from './truckBooking.js';

const AT = '2026-12-16T06:00:00Z';
const DAYS = [
  { date: '2026-12-16', pop: 80, rain: 14 },
  { date: '2026-12-17', pop: 45, rain: 1 },
  { date: '2026-12-18', pop: 5, rain: 0 },
];
const base = { id: 'BK1', customer: { id: 'F1', role: 'farmer' }, from: { loc: [24.4, 88.3] }, to: { loc: [23.9, 90.2] }, crop: 'potato', kg: 3000, km: 240, at: AT };

test('pickup weather flags a wet day and names the driest one', () => {
  const w = pickupWeather(DAYS, '2026-12-16T08:00:00+06:00', '2026-12-16');
  assert.equal(w.level, 'wet');
  assert.equal(w.driest.date, '2026-12-18');
  assert.equal(pickupWeather(DAYS, '2026-12-17T08:00', '2026-12-16').level, 'watch');
  assert.equal(pickupWeather(DAYS, '2026-12-18T08:00', '2026-12-16').level, 'dry');
  assert.equal(pickupWeather([], null, '2026-12-16').level, 'unknown');
});

test('freshness uses the cited keeping time and the half rule', () => {
  const near = freshness({ crop: 'tomato', km: 100 });
  assert.equal(near.known, true);
  assert.equal(near.ok, true);
  const late = freshness({ crop: 'tomato', km: 400, waitedHours: 150 });
  assert.equal(late.ok, false);
  assert.equal(freshness({ crop: 'potato', km: 400 }).known, false);
});

test('the share text never carries the delivery code or the pickup PIN', () => {
  const b = createBooking({ ...base, codeSeed: 'seed', withPin: true });
  const txt = shareText({ ...b, driver: { name: 'Karim', vehicleReg: 'ঢাকা-ট 11-2000' } }, { from: 'A', to: 'B' }, 'en');
  assert.ok(!txt.includes(bookingCode('seed')));
  assert.ok(!txt.includes(pickupPin('seed')));
  assert.ok(txt.includes(SOS_NUMBER));
});

test('a booked pickup PIN must be given before the crop is marked loaded', () => {
  let b = createBooking({ ...base, codeSeed: 'seed', withPin: true });
  b = payBooking(driverAccept(b, { driver: { id: 'D1', name: 'K' }, at: AT }), { rail: 'bkash', at: AT });
  b = driverAdvance(b, { driverId: 'D1', at: AT });
  assert.throws(() => driverAdvance(b, { driverId: 'D1', at: AT, pin: '0000' === pickupPin('seed') ? '1111' : '0000' }), /pickup PIN/);
  b = driverAdvance(b, { driverId: 'D1', at: AT, pin: pickupPin('seed') });
  assert.equal(b.state, 'loaded');
});

test('a pickup or auto has no cited rate, so the customer names the price', () => {
  assert.throws(() => createBooking({ ...base, kg: 400, vehicle: 'auto' }), /name your price/);
  const b = createBooking({ ...base, kg: 400, vehicle: 'auto', offerBdt: 900 });
  assert.equal(b.estimate.fareBdt, null);
  assert.equal(b.fareBdt, 900);
  assert.equal(suggestVehicle(400), 'auto');
  assert.equal(suggestVehicle(1200), 'pickup');
  assert.equal(suggestVehicle(5000), 'truck');
});

test('booking ahead stays within two weeks', () => {
  assert.throws(() => createBooking({ ...base, pickupAt: '2027-02-01T06:00:00Z' }), /days ahead/);
  assert.throws(() => createBooking({ ...base, pickupAt: '2026-12-15T06:00:00Z' }), /passed/);
  assert.equal(createBooking({ ...base, pickupAt: '2026-12-18T03:00:00Z' }).pickupAt, '2026-12-18T03:00:00Z');
});

test('drivers going back towards the drop come first; vehicle class filters the match', () => {
  const drivers = [
    { id: 'a', online: true, canOperate: true, loc: [24.41, 88.31], capacityKg: 7000 },
    { id: 'b', online: true, canOperate: true, loc: [24.5, 88.4], capacityKg: 7000, returnTo: 'dhamrai' },
    { id: 'c', online: true, canOperate: true, loc: [24.41, 88.3], capacityKg: 500, vehicleClass: 'auto' },
  ];
  const m = matchDrivers(drivers, { pickup: [24.4, 88.3], kg: 400, near: 80, vehicle: 'truck' });
  assert.deepEqual(m.map((d) => d.id).sort(), ['a', 'b']);
  assert.equal(rankForTrip(m, 'dhamrai')[0].id, 'b');
  assert.ok(headingYourWay(drivers[1], 'dhamrai'));
  assert.deepEqual(matchDrivers(drivers, { pickup: [24.4, 88.3], kg: 400, near: 80, vehicle: 'auto' }).map((d) => d.id), ['c']);
});
