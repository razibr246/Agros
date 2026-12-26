import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { pageDate, readBadcTable, readNotice, isPriceHeadline, mergePrices, priceCheckAge, FERT_IDS, moaNewsUrl } from './fertPriceWatch.js';

// Short pieces of the two official pages as they stood on 25 December 2026.
const BADC = 'কনটেন্টটি শেষ হাল-নাগাদ করা হয়েছে: বুধবার, ২৮ আগস্ট, ২০২৪ এ ১০:০১ PM সারের নাম ডিলার পর্যায়ে বিক্রয়মূল্য (টাকা) কৃষক পর্যায়ে বিক্রয়মূল্য (টাকা) ১. টিএসপি ২৫ ২৭ ২. এমওপি ১৮ ২০ ৩. ডিএপি ১৯ ২১ এই কনটেন্টটি';
const MOA = 'প্রকাশের তারিখ: ১১-০৪-২০২৩ দাম প্রতি কেজিতে ৫ টাকা বৃদ্ধি করা হয়েছে । কৃষক পর্যায়ে প্রতিকেজি ইউরিয়ার বর্তমান দাম ২২ টাকার পরিবর্তে ২৭ টাকা, ডিএপি ১৬ টাকার পরিবর্তে ২১ টাকা, টিএসপি ২২ টাকার পরিবর্তে ২৭ টাকা এবং এমওপি ১৫ টাকার পরিবর্তে ২০ টাকা পুনঃনির্ধারণ করা হয়েছে। একইভাবে, ডিলার পর্যায়েও প্রতিকেজি ইউরিয়ার বর্তমান দাম ২০ টাকার পরিবর্তে ২৫ টাকা।';
const old = { urea: 27, tsp: 27, dap: 21, mop: 20 };

test('the farmer price is read, never the dealer price beside it', () => {
  assert.deepEqual(readBadcTable(BADC), { tsp: 27, dap: 21, mop: 20 });
  assert.deepEqual(readNotice(MOA), old);
  assert.deepEqual([pageDate(BADC), pageDate(MOA)], ['2024-08-28', '2023-04-11']);
  assert.deepEqual([readBadcTable('পাতাটি নেই'), readNotice('সারের দাম বাড়বে না।'), pageDate('')], [{}, {}, null]);
});

test('only a headline about the price itself is read as a price notice', () => {
  assert.ok(isPriceHeadline('ইউরিয়া, ডিএপি, টিএসপি ও এমওপি সারের দাম কেজিতে ৫ টাকা বাড়ান হয়েছে'));
  assert.ok(isPriceHeadline('ইউরিয়া-সারের-দাম-পুননির্ধারণ-abc123'));
  assert.ok(!isPriceHeadline('দেশে বর্তমানে সারের সংকট নেই, মজুদও পর্যাপ্ত রয়েছে'));
});

test('the newest official page decides; a doubtful figure keeps the old price and asks a person', () => {
  const r = (src, date, prices) => ({ src, date, prices });
  assert.deepEqual(mergePrices(old, [r('badc', '2024-08-28', { tsp: 27 }), r('moa', '2023-04-11', { tsp: 25 })]).changed, []);
  const up = mergePrices(old, [r('badc', '2024-08-28', { tsp: 27 }), r('moa', '2027-01-05', { urea: 30, tsp: 30 })]);
  assert.deepEqual([up.prices.urea, up.prices.tsp, up.prices.mop, up.changed.length], [30, 30, 20, 2]);
  const odd = mergePrices(old, [r('moa', '2027-01-05', { urea: 270 }), r('moa', '2027-01-05', { dap: 25 }), r('badc', '2027-01-05', { dap: 26 })]);
  assert.deepEqual([odd.prices, odd.review.length], [old, 2]);
  assert.equal(mergePrices(old, [r('moa', null, { urea: 30 })]).prices.urea, 27, 'an undated page changes nothing');
  assert.deepEqual([priceCheckAge('2026-12-25', '2026-12-26'), priceCheckAge('2026-12-01', '2026-12-26').stale], [{ days: 1, stale: false }, true]);
});

test('the stored prices are whole and name their pages', () => {
  const f = JSON.parse(readFileSync(new URL('../data/market/fert_prices.json', import.meta.url), 'utf8'));
  for (const id of FERT_IDS) assert.ok(f.prices[id] >= 5 && f.prices[id] <= 150, id);
  for (const s of Object.values(f.sources)) assert.match(s.url, /^https:\/\/(moa|badc)\.gov\.bd\//);
  assert.match(f.checked, /^\d{4}-\d{2}-\d{2}$/);
});

test('only a news page of the ministry itself is ever opened for a price', () => {
  assert.equal(moaNewsUrl('/pages/news/abc'), 'https://moa.gov.bd/pages/news/abc');
  for (const x of ['//evil.com/pages/news/a', 'https://moa.gov.bd.evil.com/pages/news/a', 'http://moa.gov.bd/pages/news/a', 'https://moa.gov.bd@evil.com/pages/news/a', 'https://moa.gov.bd:8443/pages/news/a', '/pages/news/../../x', 'https://evil.com/?/pages/news/a', 'http://[']) assert.equal(moaNewsUrl(x), null, x);
});
