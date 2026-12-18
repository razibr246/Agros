import test from 'node:test';
import assert from 'node:assert/strict';
import { parseLocalizedNumber, normalizeInputPriceReport, summarizeInputPrices } from './inputPriceReport.js';

test('parseLocalizedNumber handles Bangla and English digits', () => {
  assert.equal(parseLocalizedNumber('২৫০'), 250);
  assert.equal(parseLocalizedNumber('১২০.৫'), 120.5);
  assert.equal(parseLocalizedNumber('৳ 340'), 340);
  assert.ok(Number.isNaN(parseLocalizedNumber('')));
});

test('normalizeInputPriceReport validates inputs cleanly', () => {
  assert.equal(normalizeInputPriceReport({ itemName: '', priceInput: '100' }).valid, false);
  assert.equal(normalizeInputPriceReport({ itemName: 'Urea', priceInput: '0' }).valid, false);
  const ok = normalizeInputPriceReport({ itemName: 'TSP (50kg)', packSize: '50 kg', priceInput: '১৩৫০', upazila: 'Godagari', nowIso: '2026-12-18T12:00:00Z' });
  assert.equal(ok.valid, true);
  assert.equal(ok.record.price, 1350);
  assert.equal(ok.record.source, 'farmer-reported');
});

test('summarizeInputPrices computes 30-day median and marks reliable at >=3 reports', () => {
  const nowMs = Date.parse('2026-12-18T12:00:00Z');
  const reports = [
    { itemName: 'Mancozeb', price: 180, reportedAt: '2026-12-10T00:00:00Z' },
    { itemName: 'Mancozeb', price: 210, reportedAt: '2026-12-12T00:00:00Z' },
    { itemName: 'Mancozeb', price: 195, reportedAt: '2026-12-15T00:00:00Z' },
    { itemName: 'Mancozeb', price: 999, reportedAt: '2026-10-01T00:00:00Z' }, // older than 30 days
  ];
  const s = summarizeInputPrices(reports, 'Mancozeb', { nowMs });
  assert.equal(s.count, 3);
  assert.equal(s.median, 195);
  assert.equal(s.isReliable, true);
  assert.equal(s.latestAt, '2026-12-15T00:00:00Z');
});
