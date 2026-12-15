import test from 'node:test';
import assert from 'node:assert/strict';
import { ledgerEvents, ledgerSummary, requestLoan, moveLoan } from './bankLedger.js';
import { walkIn, takeOut } from './himagar.js';
import { createBooking, driverAccept, payBooking, driverAdvance, deliver, bookingCode } from './truckBooking.js';

const AT = '2026-12-14T04:00:00Z';
const store = () => walkIn({ id: 'S1', name: { bn: 'S', en: 'S' }, upazila: 'godagari', union: 'Deopara', capacityKg: 50000, rentBdtPerKgSeason: 3, bookings: [] },
  { id: 'k1', by: 'Karim', farmerId: 'F001', crop: 'potato', kg: 4000, at: AT });

function trip(id, deliverIt) {
  const d = { id: 'D1', name: 'R' };
  let b = createBooking({ id, customer: { id: 'F001', role: 'farmer', name: 'K' }, from: { upazila: 'godagari', union: 'Deopara', loc: [24.4, 88.3] }, to: { upazila: 'dhamrai', loc: [23.9, 90.2] }, crop: 'potato', kg: 3000, km: 100, offerBdt: 8000, at: AT, codeSeed: id });
  b = payBooking(driverAccept(b, { driver: d, at: AT }), { rail: 'bkash', at: AT });
  if (!deliverIt) return b;
  for (let i = 0; i < 3; i++) b = driverAdvance(b, { driverId: 'D1', at: AT });
  return deliver(b, { driverId: 'D1', code: bookingCode(id), at: AT });
}

test('the ledger adds truck fares, store rent and loans by state and place', () => {
  const s = store();
  const loan = moveLoan(moveLoan(requestLoan({ id: 'L1', farmer: { id: 'F001' }, store: s, bookingId: 'k1', amountBdt: 30000, at: AT }), 'approve', { at: AT, by: 'BANK', valueBdt: 80000 }), 'disburse', { at: AT, by: 'BANK', store: s });
  const ev = ledgerEvents({ bookings: [trip('B1', true), trip('B2', false)], stores: [s], loans: [loan] });
  assert.equal(ev.length, 4);
  const sum = ledgerSummary(ev, { upazila: 'godagari' });
  assert.equal(sum.releasedBdt, 8000);
  assert.equal(sum.heldBdt, 8000);
  assert.equal(sum.rentDueBdt, 12000);
  assert.equal(sum.loansOutBdt, 30000);
  assert.equal(sum.totalBdt, 8000 + 8000 + 12000 + 30000);
  assert.equal(sum.byUnion.Deopara.count, 4);
  assert.deepEqual(sum.months, ['2026-12']);
  assert.equal(ledgerSummary(ev, { upazila: 'dacope' }).count, 0);
});

test('a loan needs an intact receipt and a lot still in store; never more than the crop is worth', () => {
  const s = store();
  assert.throws(() => requestLoan({ id: 'L', farmer: {}, store: s, bookingId: 'nope', amountBdt: 1, at: AT }), /in the store/);
  const tampered = { ...s, bookings: s.bookings.map((b) => ({ ...b, receipt: { ...b.receipt, kg: 9999 } })) };
  assert.throws(() => requestLoan({ id: 'L', farmer: {}, store: tampered, bookingId: 'k1', amountBdt: 1, at: AT }), /hash/);
  const l = requestLoan({ id: 'L', farmer: {}, store: s, bookingId: 'k1', amountBdt: 50000, at: AT });
  assert.throws(() => moveLoan(l, 'approve', { at: AT, by: 'B', valueBdt: 40000 }), /more than/);
  assert.throws(() => moveLoan(l, 'decline', { at: AT, by: 'B', note: 'no' }), /say why/);
  const ok = moveLoan(l, 'approve', { at: AT, by: 'B', valueBdt: 90000 });
  const gone = takeOut(s, 'k1', { at: AT });
  assert.throws(() => moveLoan(ok, 'disburse', { at: AT, by: 'B', store: gone }), /no longer/);
  assert.throws(() => moveLoan(ok, 'repay', { at: AT, by: 'B' }), /not disbursed/);
});
