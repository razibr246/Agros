import test from 'node:test';
import assert from 'node:assert/strict';
import {
  COMMON_FARM_ITEMS,
  COMPLAINT_TYPES,
  normalizeFarmerPrice,
  weeklyPriceReport,
  normalizeMarketComplaint,
  compareWithDam,
} from './farmerHatBazar.js';

const farmer = { id: 'f-1', name: { bn: 'রাজিব মিয়া', en: 'Razib Miah' }, union: 'chauhat' };

test('COMMON_FARM_ITEMS and COMPLAINT_TYPES provide farmer-ready options', () => {
  assert.ok(COMMON_FARM_ITEMS.some((i) => i.id === 'mango'));
  assert.ok(COMMON_FARM_ITEMS.some((i) => i.id === 'onion'));
  assert.ok(COMPLAINT_TYPES.length >= 4);
});

test('normalizeFarmerPrice validates and tags FARMER source', () => {
  assert.equal(normalizeFarmerPrice({ crop: '', priceTk: 80, marketName: 'চৌহাট বাজার' }, 'dhamrai', farmer, '2026-12-14').ok, false);
  assert.equal(normalizeFarmerPrice({ crop: 'আম', priceTk: -5, marketName: 'চৌহাট বাজার' }, 'dhamrai', farmer, '2026-12-14').ok, false);
  const res = normalizeFarmerPrice({ crop: 'আম', priceTk: 120, unit: 'kg', marketName: 'চৌহাট বাজার' }, 'dhamrai', farmer, '2026-12-14');
  assert.equal(res.ok, true);
  assert.equal(res.entry.source, 'FARMER');
  assert.equal(res.entry.priceTk, 120);
  assert.equal(res.entry.date, '2026-12-14');
});

test('weeklyPriceReport aggregates last 7 days of farmer prices for officer', () => {
  const prices = [
    { source: 'FARMER', crop: 'আম', unit: 'kg', priceTk: 110, date: '2026-12-10', at: '2026-12-10T08:00:00Z', marketName: 'চৌহাট বাজার' },
    { source: 'FARMER', crop: 'আম', unit: 'kg', priceTk: 130, date: '2026-12-14', at: '2026-12-14T08:00:00Z', marketName: 'আমতা বাজার' },
    { source: 'FARMER', crop: 'পিঁয়াজ', unit: 'kg', priceTk: 75, date: '2026-12-14', at: '2026-12-14T09:00:00Z', marketName: 'চৌহাট বাজার' },
    { source: 'FARMER', crop: 'আলু', unit: 'kg', priceTk: 30, date: '2026-12-01', at: '2026-12-01T09:00:00Z', marketName: 'চৌহাট বাজার' },
    { source: 'OWN', crop: 'সরিষা', unit: 'kg', priceTk: 90, date: '2026-12-14', marketName: 'চৌহাট বাজার' },
  ];
  const rep = weeklyPriceReport(prices, '2026-12-14');
  assert.equal(rep.length, 2);
  const mango = rep.find((r) => r.crop === 'আম');
  assert.equal(mango.count, 2);
  assert.equal(mango.minTk, 110);
  assert.equal(mango.maxTk, 130);
  assert.equal(mango.avgTk, 120);
  assert.equal(mango.latestTk, 130);
  assert.equal(mango.markets.length, 2);
});

test('normalizeMarketComplaint builds both complaint record and officer request', () => {
  const bad = normalizeMarketComplaint({ marketName: 'চৌহাট বাজার', typeId: 'toll', detail: 'কম' }, 'dhamrai', farmer, '2026-12-14');
  assert.equal(bad.ok, false);
  const res = normalizeMarketComplaint({ marketName: 'চৌহাট বাজার', typeId: 'toll', detail: 'হাসিল দ্বিগুণ আদায় করা হচ্ছে' }, 'dhamrai', farmer, '2026-12-14');
  assert.equal(res.ok, true);
  assert.equal(res.complaint.status, 'open');
  assert.equal(res.request.status, 'open');
  assert.equal(res.request.priority, 'High');
  assert.match(res.request.note, /চৌহাট বাজার/);
});

test('compareWithDam compares farmer price against district DAM retail prices', () => {
  const dam = { groups: [{ id: 'spices', items: [{ name: 'পিঁয়াজ (দেশী)', low: 80, high: 100, mid: 90 }] }] };
  const cmp = compareWithDam(65, dam, 'পিঁয়াজ');
  assert.equal(cmp.verdict, 'below');
  assert.equal(cmp.damMid, 90);
});
