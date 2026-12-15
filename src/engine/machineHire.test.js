import { test } from 'node:test';
import assert from 'node:assert/strict';
import { harvestCompare, quoteCheck, makeBooking, moveBooking } from './machineHire.js';
import { strawValue } from './strawValue.js';
import { SYSTEMS } from '../data/support/machine_hire.js';

test('one hectare reproduces Nath et al. 2022 Table 9 exactly', () => {
  const rows = harvestCompare(1 / 0.004047);
  assert.deepEqual(rows.map((r) => r.tk), [27500, 20210, 10940]);
  assert.equal(rows.find((r) => r.id === 'combine').savePct, 60);
  assert.deepEqual(SYSTEMS.map((s) => s.tkHa), [27500, 20208, 10944]);
});

test('a 33-decimal bigha scales down, and an empty field costs nothing', () => {
  const b = harvestCompare(33);
  assert.equal(b[0].tk, 3670); // 27,500 x 0.1336 ha
  assert.ok(b[2].hours < 2);
  assert.ok(harvestCompare(0).every((r) => r.tk === 0));
});

test('a quote is read against the 2017 survey range, not judged for combines', () => {
  assert.equal(quoteCheck('reaper', 520).where, 'within');
  assert.equal(quoteCheck('reaper', 900).where, 'above');
  assert.equal(quoteCheck('thresher', 400).where, 'below');
  assert.equal(quoteCheck('combine', 2500), null);
  assert.equal(quoteCheck('reaper', 'x'), null);
});

test('a booking needs a machine, area, owner and sane dates; total follows the quote', () => {
  const ok = makeBooking({ machine: 'reaper', areaDec: 66, from: '2026-12-16', to: '2026-12-17', owner: 'Rahim', phone: '01711-000000', rate: 550, today: '2026-12-14' });
  assert.equal(ok.ok, true);
  assert.equal(ok.booking.total, 1100);
  assert.equal(ok.booking.phone, '01711000000');
  const bad = makeBooking({ machine: 'tractor', areaDec: 0, from: '2026-12-10', to: '2026-12-01', owner: '', phone: '123', rate: -5, today: '2026-12-14' });
  assert.deepEqual(bad.errors.sort(), ['area', 'from', 'machine', 'owner', 'phone', 'rate', 'to']);
  assert.equal(makeBooking({ machine: 'combine', areaDec: 33, from: '2026-12-16', to: '2026-12-16', owner: 'X', today: '2026-12-14' }).booking.total, null);
});

test('bookings only move forward', () => {
  const b = makeBooking({ machine: 'combine', areaDec: 33, from: '2026-12-16', to: '2026-12-16', owner: 'X', today: '2026-12-14' }).booking;
  const agreed = moveBooking(b, 'agreed');
  assert.equal(agreed.status, 'agreed');
  assert.equal(moveBooking(agreed, 'asked'), null);
  assert.equal(moveBooking(moveBooking(agreed, 'done'), 'cancelled'), null);
});

test('straw from one tonne of paddy holds the sheet’s nutrients', () => {
  const v = strawValue(1);
  assert.deepEqual(v.kg, { N: 6.5, P: 1, K: 14, S: 0.8 });
  assert.equal(v.fert.find((f) => f.id === 'urea').kg, 14.1); // 6.5 kg N / 0.46
  assert.equal(v.fert.find((f) => f.id === 'mop').kg, 28);
  assert.ok(v.burnLosesTk > 0 && v.burnLosesTk < v.tk);
  assert.equal(strawValue(0), null);
});
