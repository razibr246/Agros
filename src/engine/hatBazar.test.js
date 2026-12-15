import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { UPAZILAS } from '../data/upazilas.js';
import { unionsOf } from '../data/demo.js';
import { parseTicker, dateOf, numOf, groupOf, priceAge, farmPrices, hatBazarsOf, matchesMarket, officeMarket, priceNote } from './hatBazar.js';

const HATS = JSON.parse(readFileSync(new URL('../data/market/hat_bazars.json', import.meta.url), 'utf8'));
const PRICES = JSON.parse(readFileSync(new URL('../data/market/dam_district_prices.json', import.meta.url), 'utf8'));
const NOW = new Date('2026-12-14T06:00:00Z');

test('every upazila has its markets, each from a government portal and named as a হাট or বাজার', () => {
  for (const id of Object.keys(UPAZILAS)) {
    const u = HATS.upazilas[id];
    assert.ok(u, id);
    assert.ok(u.markets.length >= 5, `${id}: ${u.markets.length}`);
    const unions = new Set(unionsOf(id).map((x) => x.id));
    for (const m of u.markets) {
      assert.match(m.name, /(হাট|বাজার)/u, `${id}: ${m.name}`);
      assert.ok(m.name.length <= 40, m.name);
      assert.doesNotMatch(m.name, /(তালিকা|নামঃ|[০-৯0-9]\s*টি$|^সরকার)/u, m.name);
      assert.ok(m.sources.length && m.sources.every((s) => /^https:\/\/[a-z0-9.-]+\.gov\.bd\//.test(s)), m.name);
      if (m.unionId) assert.ok(unions.has(m.unionId), `${id}: ${m.name} in ${m.unionId}`);
    }
    assert.equal(new Set(u.markets.map((m) => m.id)).size, u.markets.length);
  }
});

test('the markets the Chauhat union portal lists are under Chauhat, in Dhamrai', () => {
  const d = hatBazarsOf('dhamrai');
  const chauhat = d.unions.find((u) => u.id === 'Chauhat');
  for (const n of ['রাজাপুর বাজার', 'দ্বিমুখা বাজার', 'বারিন্দা বাজার']) assert.ok(chauhat.markets.some((m) => m.name === n), n);
  assert.equal(d.placed + d.unplaced.length, d.total);
  assert.equal(d.unions.length, unionsOf('dhamrai').length);
});

test('numbers and dates are read in Bangla, ASCII or both', () => {
  assert.equal(numOf('৬5'), 65); assert.equal(numOf('১62'), 162); assert.equal(numOf('০ . ০০'), 0); assert.equal(numOf('abc'), null);
  assert.equal(dateOf('চট্রগ্রাম জেলার ১৩.১২.২০২৬ খ্রি.'), '2026-12-13');
  assert.equal(dateOf('রাজশাহী জেলার (১৩/১২/০২০২৬) আজকের'), '2026-12-13');
  assert.equal(dateOf('বরিশাল জেলার দৈনিক বাজারদর'), null);
});

test('the ticker parser keeps each item with its own price, unit and change', () => {
  const items = parseTicker('চাল-আমন-মাঝারী (প্রতি কেজি) : ৫২ - ৫৬ চাল-আমন-মোটা (প্রতি কেজি) : ৪৮ - ৫3 | পাজাম, ব্রিধান২৮, ব্রিধান২৯ - মাঝারি (প্রতি কেজি) : ৫৬- ৬৫ ≃ ০.০০ % । মসলা-কাঁচা মরিচ (প্রতি কেজি) : ৬০- ৮০ ▲ ১৬.৬৭% । ডিম ফার্ম- লাল (৪টা) : ৪৪ - ৪৬, আটা-খোলা (প্রতি কেজি) : ৪৬ - ৫২ ▼-২.০০%');
  const by = Object.fromEntries(items.map((i) => [i.name.replace(/\s*\(.*$/u, ''), i]));
  assert.deepEqual([by['চাল-আমন-মাঝারী'].low, by['চাল-আমন-মাঝারী'].high], [52, 56]);
  assert.deepEqual([by['চাল-আমন-মোটা'].low, by['চাল-আমন-মোটা'].high], [48, 53]);
  assert.ok(by['পাজাম, ব্রিধান২৮, ব্রিধান২৯ - মাঝারি'], 'commas inside a name stay');
  assert.equal(by['মসলা-কাঁচা মরিচ'].trend, '▲'); assert.equal(by['মসলা-কাঁচা মরিচ'].changePct, 16.67);
  assert.equal(by['ডিম ফার্ম- লাল'].unit, '৪টা');
});

test('every district list in the data parses to sane prices, and leaves processed goods out of farm prices', () => {
  for (const id of Object.keys(UPAZILAS)) {
    const p = farmPrices(id, { now: NOW, data: PRICES });
    assert.ok(p, id); assert.ok(p.count >= 10, `${id}: ${p.count}`);
    for (const g of p.groups) for (const it of g.items) {
      assert.ok(it.low > 0 && it.high >= it.low, `${id}: ${it.said}`);
      assert.notEqual(groupOf(it.name), 'processed');
    }
    assert.ok(p.groups.some((g) => g.id === 'rice'), id);
  }
  assert.equal(groupOf('সয়াবিন তৈল (১ লিটার বোতল)'), 'processed');
  assert.equal(groupOf('সবজি চালকুমড়া (প্রতি পিস)'), 'veg');
  assert.equal(groupOf('আলু (হল্যান্ড)'), 'veg');
});

test('a district list says how old it is, and an undated one says so', () => {
  assert.deepEqual(priceAge('2026-12-13', NOW), { days: 1, level: 'fresh' });
  assert.equal(priceAge('2026-12-09', NOW).level, 'old');
  assert.equal(priceAge('2026-11-26', NOW).level, 'stale');
  assert.equal(priceAge(null, NOW).level, 'undated');
});

test('search ignores vowel signs; office entries are checked before they are kept', () => {
  const m = { name: 'সালুটিকর বাজার', unionText: 'নন্দিরগাঁও ইউনিয়ন' };
  assert.ok(matchesMarket(m, 'সালিুটিকর')); assert.ok(matchesMarket(m, 'নন্দির')); assert.ok(!matchesMarket(m, 'জাফলং'));
  assert.equal(officeMarket({ name: 'ওয়াশি বাজার', unionId: 'Chauhat' }, 'dhamrai').ok, true);
  assert.equal(officeMarket({ name: 'রাজাপুর বাজার', unionId: 'Chauhat' }, 'dhamrai').why, 'duplicate');
  assert.equal(officeMarket({ name: 'x', unionId: 'Chauhat' }, 'dhamrai').why, 'name');
  assert.equal(officeMarket({ name: 'নতুন বাজার', unionId: 'Pakri' }, 'dhamrai').why, 'union');
  assert.equal(priceNote({ marketId: 'm', item: 'আলু', low: '২৫', high: '' }).obs.high, 25);
  assert.equal(priceNote({ marketId: 'm', item: 'আলু', low: '30', high: '20' }).why, 'price');
  assert.equal(priceNote({ marketId: '', item: 'আলু', low: '30' }).why, 'market');
});
