import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { FERTILISERS, BAG_KG } from '../data/support/fertilisers.js';
import { SAMPLE_SELLERS, SAMPLE_LISTINGS } from '../data/support/sample_shops.js';
import { BD_SUPPORT as SUPPORT } from '../data/support/bd_support.js';
import { fertOf, maxPrice, overPriced, fertProblems, fertListing, fertNeed, pickListing, planPurchase, cleanMobile, memoGaps, cashMemo, signBoard, saleRegister, registerCsv, DOSE_CROPS } from './fertiliser.js';
import { listingProblems, search, placeOrders, sellerAdvance, deliver } from './krishiDokan.js';

const shop = { id: 'S1', upazila: 'dhamrai', name: { bn: 'দোকান', en: 'Shop' }, deliveryFee: 40, licences: { fertiliser: { number: 'F-9', checkedBy: 'office' } } };
const PRICES = JSON.parse(readFileSync(new URL('../data/market/fert_prices.json', import.meta.url), 'utf8')), P = PRICES.prices;
const urea = { ...fertListing({ fert: 'urea', price: P.urea, stock: 100 }), id: 'U', sellerId: 'S1' };
const bag = { ...fertListing({ fert: 'dap', unit: 'bag', price: P.dap * 50, stock: 5 }), id: 'D', sellerId: 'S1' };
const buyer = { id: 'F1', name: '=রহিম', address: 'দেওপাড়া', mobile: '০১৭১২-৩৪৫৬৭৮' };

test('the fixed prices are the ones on the support page, and 50 kg bags follow from them', () => {
  const by = Object.fromEntries(FERTILISERS.map((f) => [f.id, f.price]));
  assert.deepEqual([by.urea, by.tsp, by.dap, by.mop], ['urea', 'tsp', 'dap', 'mop'].map((k) => PRICES.prices[k]));
  const text = JSON.stringify(SUPPORT.find((p) => p.id === 'fert_price').benefit.en);
  for (const n of [`urea ${by.urea}`, `TSP ${by.tsp}`, `DAP ${by.dap}`, `MoP ${by.mop}`]) assert.ok(text.includes(n), n);
  assert.equal(maxPrice(bag), PRICES.prices.dap * 50); assert.equal(BAG_KG, 50);
  assert.equal(maxPrice(fertListing({ fert: 'gypsum', price: 15, stock: 1 })), null);
});

test('nobody can ask more than the fixed price, not even by picking another kind and typing the name', () => {
  assert.deepEqual(listingProblems(urea, shop), []);
  assert.ok(listingProblems({ ...urea, price: P.urea + 1 }, shop).includes('OVER_PRICE'));
  assert.ok(listingProblems({ ...bag, price: P.dap * 50 + 1 }, shop).includes('OVER_PRICE'));
  assert.ok(overPriced({ category: 'fertiliser', fert: 'gypsum', name: { bn: 'ইউরিয়া সার', en: '' }, unit: 'kg', price: P.urea + 13 }));
  assert.equal(fertOf({ category: 'fertiliser', fert: 'mixed', name: { bn: 'মিশ্র সার', en: 'NPKS with potash' } }).id, 'mixed');
  assert.equal(search([{ ...urea, price: P.urea + 13 }], {}).length, 0);
  assert.throws(() => placeOrders([{ listingId: 'U', qty: 1 }], { listings: [{ ...urea, price: P.urea + 13 }], sellers: [shop], buyer, at: 'x' }), /government price/);
  assert.ok(listingProblems(urea, { ...shop, licences: {} }).includes('NO_LICENCE'));
  assert.ok(fertProblems({ ...urea, unit: 'packet' }).includes('FERT_UNIT'));
  assert.ok(fertProblems({ ...bag, bagKg: 0 }).includes('NO_BAG_KG'));
  assert.ok(fertProblems({ ...urea, expiry: '2026-01-01' }, '2026-12-25').includes('EXPIRED'));
});

test('every sample shop sells the four at exactly the fixed price and every listing is allowed', () => {
  for (const s of SAMPLE_SELLERS) {
    const mine = SAMPLE_LISTINGS.filter((l) => l.sellerId === s.id && l.category === 'fertiliser');
    for (const id of ['urea', 'tsp', 'dap', 'mop']) { const l = mine.find((x) => x.fert === id && x.unit === 'kg'); assert.equal(l?.price, maxPrice(l), `${s.id} ${id}`); }
    for (const l of mine) assert.deepEqual(listingProblems(l, s), [], l.id);
  }
  assert.equal(new Set(SAMPLE_LISTINGS.map((l) => l.id)).size, SAMPLE_LISTINGS.length);
});

test('what a field needs is the BARC norm for its land, bought in whole kilos', () => {
  const a = fertNeed({ crop: 'boro', areaDec: 33 }), b = fertNeed({ crop: 'boro', areaDec: 66 }), u = (x) => x.rows.find((r) => r.fert.id === 'urea');
  assert.ok(Math.abs(u(b).kg - 2 * u(a).kg) < 0.05);
  assert.ok(a.rows.every((r) => Number.isInteger(r.buyKg) && r.buyKg >= r.kg && r.buyKg - r.kg < 1));
  assert.ok(!a.rows.some((r) => r.fert.id === 'tsp') && fertNeed({ crop: 'boro', areaDec: 33, useDap: false }).rows.some((r) => r.fert.id === 'tsp'));
  assert.equal(fertNeed({ crop: 'potato', areaDec: 33 }), null, 'no norm, no number');
  assert.equal(fertNeed({ crop: 'boro', areaDec: 0 }), null);
  assert.ok(DOSE_CROPS.length >= 10);
  const p = pickListing([{ ...urea, stock: 3 }, { ...urea, id: 'U2', price: P.urea - 1 }, { ...urea, id: 'U3', price: P.urea * 3 }], 'urea', 10);
  assert.deepEqual([p.listing.id, p.qty], ['U2', 10]);
  assert.equal(pickListing([bag], 'dap', 60).qty, 2);
  assert.equal(pickListing([bag], 'urea', 1), null);
});

test('a sale leaves a full cash memo and a register row; without an address and mobile there is no order', () => {
  assert.equal(cleanMobile('+88 01712-345678'), '01712345678'); assert.equal(cleanMobile('01234'), null);
  assert.deepEqual(memoGaps({ address: 'x' }), ['address', 'mobile']);
  const args = { listings: [urea, bag], sellers: [shop], buyer, upazila: 'dhamrai', method: 'delivery', at: '2026-12-25T05:00:00Z', makeCode: () => '123456' };
  assert.throws(() => placeOrders([{ listingId: 'U', qty: 2 }], { ...args, buyer: { id: 'F1', name: 'R' } }), /cash memo/);
  let [o] = placeOrders([{ listingId: 'U', qty: 10 }, { listingId: 'D', qty: 1 }], args).orders;
  assert.equal(saleRegister([o], 'S1').rows.length, 0, 'not sold until it is handed over');
  for (let k = 0; k < 3; k += 1) o = sellerAdvance(o, { sellerId: 'S1', at: '2026-12-25T06:00:00Z' });
  o = deliver(o, { sellerId: 'S1', code: '123456', at: '2026-12-26T06:00:00Z' });
  const m = cashMemo(o, shop);
  assert.deepEqual([m.buyer.mobile, m.buyer.address, m.seller.licence, m.total, m.lines[0].fixedKg], ['01712345678', 'দেওপাড়া', 'F-9', P.urea * 10 + P.dap * 50 + 40, P.urea]);
  const reg = saleRegister([o], 'S1');
  assert.deepEqual(reg.kg, { urea: 10, dap: 50 });
  assert.match(registerCsv(reg.rows, 'bn'), /"'=রহিম"/, 'a name never becomes a spreadsheet formula');
  assert.equal(cashMemo({ ...o, items: [{ name: { bn: 'চাল' } }] }, shop), null);
  assert.deepEqual(signBoard([bag, urea, { ...urea, id: 'h', hidden: true }]).map((r) => [r.fert.id, r.stockKg]), [['urea', 100], ['dap', 250]]);
});

test('a whole need is bought from one shop when it can be, and only the missing part from another', () => {
  const need = fertNeed({ crop: 'boro', areaDec: 33 }).rows, all = need.map((r) => r.fert.id), sell = (shopId, ids, price) => ids.map((f) => ({ ...fertListing({ fert: f, price, stock: 500 }), id: `${shopId}-${f}`, sellerId: shopId }));
  const one = planPurchase([...sell('A', all.slice(0, 1), 5), ...sell('B', all, 10)], need);
  assert.ok(one.every((r) => r.from.listing.sellerId === 'B'), 'the shop with everything, though another is cheaper for one');
  const two = planPurchase([...sell('A', all.slice(1), 10), ...sell('B', all.slice(0, 1), 10)], need);
  assert.deepEqual([...new Set(two.map((r) => r.from.listing.sellerId))].sort(), ['A', 'B']);
  assert.ok(planPurchase([], need).every((r) => r.from === null));
});
