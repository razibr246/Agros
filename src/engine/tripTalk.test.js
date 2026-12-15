import test from 'node:test';
import assert from 'node:assert/strict';
import { makeMessage, talkOpen, mergeMessages, unread, directionsUrl, QUICK, quickById, SAMPLE_REPLY, MAX_CHARS } from './tripTalk.js';
import { createBooking, bookingCode, driverAccept, customerAccept, payBooking, driverAdvance, deliver } from './truckBooking.js';

const AT = '2026-12-14T04:00:00Z';
const later = (h) => new Date(Date.parse(AT) + h * 3600e3).toISOString();
const farmer = { id: 'F001', role: 'farmer', name: 'Karim' };
const driver = { id: 'D1', name: 'Rahim', vehicleReg: 'Rajshahi-Ta 11-2233' };
const from = { upazila: 'godagari', union: 'Deopara', loc: [24.47, 88.33] };
const to = { upazila: 'dhamrai', union: 'Kulla', loc: [23.92, 90.2] };
const seed = 'seed-1';
const fresh = () => createBooking({ id: 'BK-1', customer: farmer, from, to, crop: 'potato', kg: 3000, km: 250, offerBdt: 20000, at: AT, codeSeed: seed });
const onRoad = () => {
  let b = driverAccept(fresh(), { driver, at: later(0.1) });
  b = payBooking(b, { rail: 'bkash', at: later(0.2) });
  for (let i = 0; i < 3; i++) b = driverAdvance(b, { driverId: 'D1', at: later(0.3 + i / 10) });
  return b;
};

test('messages open once a driver has the trip and close a day after it ends', () => {
  assert.equal(talkOpen(fresh(), AT), false);
  const b = onRoad();
  assert.equal(talkOpen(b, later(1)), true);
  const done = deliver(b, { driverId: 'D1', code: bookingCode(seed), at: later(5) });
  assert.equal(talkOpen(done, later(20)), true);
  assert.equal(talkOpen(done, later(5 + 25)), false);
  assert.throws(() => makeMessage(fresh(), { from: 'customer', byId: 'F001', text: 'hello', at: AT }), /TT2_OPEN/);
});

test('only the trip’s customer and driver write, with known quick messages or 1–280 characters', () => {
  const b = onRoad();
  assert.throws(() => makeMessage(b, { from: 'customer', byId: 'F999', text: 'hi', at: later(1) }), /TT4_WHO/);
  assert.throws(() => makeMessage(b, { from: 'driver', byId: 'D2', text: 'hi', at: later(1) }), /TT4_WHO/);
  assert.throws(() => makeMessage(b, { from: 'admin', byId: 'x', text: 'hi', at: later(1) }), /TT4_WHO/);
  assert.throws(() => makeMessage(b, { from: 'customer', byId: 'F001', text: '   ', at: later(1) }), /TT3_SIZE/);
  assert.throws(() => makeMessage(b, { from: 'customer', byId: 'F001', text: 'x'.repeat(MAX_CHARS + 1), at: later(1) }), /TT3_SIZE/);
  assert.throws(() => makeMessage(b, { from: 'customer', byId: 'F001', quick: 'traffic', at: later(1) }), /TT3_SIZE/); // a driver's quick message
  const q = makeMessage(b, { from: 'driver', byId: 'D1', quick: 'traffic', at: later(1) });
  assert.deepEqual(q, { id: `${later(1)}-driver`, from: 'driver', quick: 'traffic', at: later(1) });
  assert.equal(makeMessage(b, { from: 'customer', byId: 'F001', text: '  gate   is open ', at: later(1) }).text, 'gate is open');
});

test('TT1: the delivery code can never be sent in a message, however it is spaced', () => {
  const b = onRoad();
  const code = bookingCode(seed);
  for (const t of [code, `code is ${code}`, code.replace(/(\d{3})/, '$1 '), code.split('').join('-')]) {
    assert.throws(() => makeMessage(b, { from: 'customer', byId: 'F001', text: t, at: later(1) }), /TT1_CODE/, t);
  }
  const other = code === '123456' ? '654321' : '123456';
  assert.ok(makeMessage(b, { from: 'customer', byId: 'F001', text: `call 01711${other}`, at: later(1) }));
});

test('merging keeps one copy of each message in time order; unread counts the other side only', () => {
  const m = (at, from, id) => ({ id: id ?? `${at}-${from}`, at, from, text: 'x' });
  const all = mergeMessages([m(later(2), 'driver'), m(later(1), 'customer')], [m(later(2), 'driver'), m(later(3), 'driver')]);
  assert.deepEqual(all.map((x) => x.at), [later(1), later(2), later(3)]);
  assert.equal(unread(all, 'customer', null), 2);
  assert.equal(unread(all, 'customer', later(2)), 1);
  assert.equal(unread(all, 'driver', null), 1);
});

test('directions lead to the pickup until loaded, then to the drop', () => {
  let b = driverAccept(fresh(), { driver, at: later(0.1) });
  b = payBooking(b, { rail: 'bkash', at: later(0.2) });
  assert.match(directionsUrl(b), /destination=24\.47000,88\.33000/);
  assert.match(directionsUrl(onRoad()), /destination=23\.92000,90\.20000/);
});

test('every quick message has both languages; sample replies point at real driver messages', () => {
  for (const q of [...QUICK.customer, ...QUICK.driver]) assert.ok(q.bn && q.en && q.id);
  for (const [ask, reply] of Object.entries(SAMPLE_REPLY)) {
    assert.ok(QUICK.customer.some((q) => q.id === ask));
    assert.ok(QUICK.driver.some((q) => q.id === reply));
  }
  assert.equal(quickById('ferry').en, 'Waiting in the ferry queue.');
});
