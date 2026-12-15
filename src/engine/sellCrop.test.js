import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { SELL_CROPS, cropMoney, sellTiming, saleSums, suggestAsk, saleMessage, toKg, HOLD_MIN_GAIN } from './sellCrop.js';
import { MAUND_KG } from './crops.js';
import * as SC from './sellCrop.js';

const ECON = JSON.parse(readFileSync(new URL('../data/market/crop_economics.json', import.meta.url)));
const SEASONS = JSON.parse(readFileSync(new URL('../data/market/price_seasons.json', import.meta.url)));

test('every crop offered has a published price, a published cost and a source for each', () => {
  assert.ok(SELL_CROPS.length >= 5);
  for (const id of SELL_CROPS) {
    const m = cropMoney(id);
    assert.equal(m.priceKg, ECON.crops[id].price.tk);
    assert.equal(m.costKg, ECON.crops[id].cost.tk);
    assert.match(m.priceUrl, /^https:\/\//);
    assert.match(m.costUrl, /^https:\/\//);
    assert.ok(m.marginKg > 0, `${id} sells above its cost of growing`);
  }
});

test('the sums add up: kg or maund, gross, cost and profit', () => {
  assert.equal(toKg(10, 'maund'), 10 * MAUND_KG);
  const s = saleSums('boro', { qty: 1000, unit: 'kg' });
  assert.equal(s.gross, 36000);
  assert.equal(s.cost, 31600);
  assert.equal(s.profit, 4400);
  assert.equal(s.belowCost, false);
  const m = saleSums('boro', { qty: 10, unit: 'maund', askKg: 30 });
  assert.equal(m.kg, Math.round(10 * MAUND_KG * 10) / 10);
  assert.equal(m.belowCost, true, 'Tk 30/kg is under the Tk 31.6 cost of growing Boro');
  assert.equal(saleSums('boro', { qty: 0 }), null);
});

test('holding back is suggested only for a crop that keeps and only when the usual rise is at least 5%', () => {
  for (const id of SELL_CROPS) for (let m = 1; m <= 12; m++) {
    const t = sellTiming(id, m);
    if (t.advice === 'hold') {
      assert.ok(t.storable, `${id} keeps`);
      assert.ok(t.gain >= HOLD_MIN_GAIN - 1e-9);
      assert.equal(t.bestIndex, SEASONS.crops[id].index[t.bestMonth - 1]);
    }
    if (id === 'tomato') assert.notEqual(t.advice, 'hold', 'tomato rots within days');
  }
  // Boro paddy: the lowest months are April-May (harvest); by August it is usually higher
  assert.equal(sellTiming('boro', 5).advice, 'hold');
});

test('the suggested ask follows the season but never falls below the cost of growing', () => {
  for (const id of SELL_CROPS) for (let m = 1; m <= 12; m++) {
    const a = suggestAsk(id, m);
    assert.ok(a >= cropMoney(id).costKg - 0.5, `${id} month ${m}`);
  }
  // tomato in March usually sells at about half its usual price, and the ask follows it down
  const t = sellTiming('tomato', 3);
  assert.equal(suggestAsk('tomato', 3), Math.round(Math.max(cropMoney('tomato').costKg, cropMoney('tomato').priceKg * t.nowIndex) * 2) / 2);
  assert.ok(suggestAsk('tomato', 3) < cropMoney('tomato').priceKg * 0.6);
});

test('the buyer message carries the numbers in Bangla digits, and no phone number', () => {
  const bn = saleMessage({ cropName: 'বোরো ধান', kg: 800, priceKg: 36, place: 'ধামরাই' }, 'bn');
  assert.match(bn, /৮০০ কেজি/);
  assert.match(bn, /৳৩৬/);
  assert.doesNotMatch(bn, /01\d{9}/);
  const en = saleMessage({ cropName: 'Boro rice', kg: 800, priceKg: 36 }, 'en');
  assert.match(en, /800 kg \(about 21\.4 maund\)/);
});

test('an offer is judged against the cost of growing, the published price and the ask, with a fair counter', () => {
  const { checkOffer } = SC;
  const below = checkOffer('boro', { offerKg: 30, offerQtyKg: 1000, askKg: 36 });
  assert.equal(below.verdict, 'below_cost');
  assert.equal(below.counter, 33, 'midpoint of 30 and 36');
  assert.equal(below.profit, -1600);
  assert.equal(checkOffer('boro', { offerKg: 37, askKg: 36 }).verdict, 'meets_ask');
  assert.equal(checkOffer('boro', { offerKg: 37, askKg: 36 }).counter, null);
  assert.equal(checkOffer('boro', { offerKg: 36, askKg: 40 }).verdict, 'fair');
  assert.equal(checkOffer('boro', { offerKg: 33, askKg: 40 }).verdict, 'low');
  // the counter never drops below the cost of growing
  assert.ok(checkOffer('boro', { offerKg: 1, askKg: 2 }).counter >= cropMoney('boro').costKg);
  assert.equal(checkOffer('boro', { offerKg: 0 }), null);
});

test('hold or sell: the usual price rise against the farmer’s own storage, interest and loss', () => {
  const { holdVsSell } = SC;
  assert.equal(holdVsSell('tomato', { month: 3, toMonth: 6, priceKg: 10, kg: 100 }), null, 'tomato does not keep');
  const free = holdVsSell('boro', { month: 5, toMonth: 9, priceKg: 30, kg: 1000 });
  const idx = SEASONS.crops.boro.index;
  assert.equal(free.months, 4);
  assert.equal(free.laterTk, Math.round(30 * (idx[8] / idx[4]) * 1000));
  assert.equal(free.better, 'hold');
  const dear = holdVsSell('boro', { month: 5, toMonth: 9, priceKg: 30, kg: 1000, storeKgMonth: 2, interestYear: 0.12, lossShare: 0.03 });
  assert.equal(dear.storeTk, 8000);
  assert.equal(dear.interestTk, Math.round(30000 * 0.12 * 4 / 12));
  assert.equal(dear.lossKg, 30);
  assert.equal(dear.better, 'sell_now');
  assert.equal(dear.net, dear.laterTk - dear.storeTk - dear.interestTk - dear.nowTk);
  // at the break-even storage cost the net is about zero
  const be = holdVsSell('boro', { month: 5, toMonth: 9, priceKg: 30, kg: 1000, storeKgMonth: free.breakEvenStoreKgMonth });
  assert.ok(Math.abs(be.net) <= 1000 * 4 * 0.005, 'within the rounding of the break-even to the paisa');
});

test('the sales record adds up only the posts marked sold, against published cost and price', () => {
  const { salesSummary } = SC;
  const list = [
    { crop: 'boro', sold: { kg: 1000, priceKg: 38 } },
    { crop: 'mustard', sold: { kg: 100, priceKg: 70 } },
    { crop: 'boro' },
    { crop: 'boro', sold: { kg: 0, priceKg: 40 } },
  ];
  const s = salesSummary(list);
  assert.equal(s.posts, 4); assert.equal(s.sold, 2); assert.equal(s.open, 2);
  assert.equal(s.kg, 1100);
  assert.equal(s.income, 38000 + 7000);
  assert.equal(s.profit, Math.round(45000 - (1000 * 31.6 + 100 * cropMoney('mustard').costKg)));
  assert.equal(s.avgKg, Math.round((45000 / 1100) * 100) / 100);
  const pub = 1000 * 36 + 100 * cropMoney('mustard').priceKg;
  assert.ok(Math.abs(s.vsPublished - (45000 / pub - 1)) < 1e-9);
  assert.equal(salesSummary([]).avgKg, null);
});

test('the spoken summary says a loss as a loss', () => {
  const { spokenSummary } = SC;
  assert.match(spokenSummary({ cropName: 'Boro rice', kg: 500, priceKg: 30, gross: 15000, profit: -800 }, 'en'), /a loss of 800 taka/);
  assert.match(spokenSummary({ cropName: 'বোরো ধান', kg: 500, priceKg: 36, gross: 18000, profit: 2200 }, 'bn'), /লাভ ২২০০ টাকা/);
});

test('a sale receipt is sealed: changing any number breaks the seal', () => {
  const { saleReceipt, receiptOk } = SC;
  const r = saleReceipt({ id: 'Sabc123xyz', at: '2026-12-13T10:00:00.000Z', farmer: 'Rahim', buyer: 'Karim Traders', crop: 'Boro rice', kg: 800, priceKg: 38, place: 'Chauhat' });
  assert.equal(r.totalBdt, 30400);
  assert.match(r.no, /^SR-[A-Z0-9]{1,8}$/);
  assert.match(r.hash, /^[0-9a-f]{64}$/);
  assert.ok(receiptOk(r));
  assert.equal(receiptOk({ ...r, priceKg: 40 }), false);
  assert.equal(receiptOk({ ...r, buyer: 'Someone else' }), false);
  assert.throws(() => saleReceipt({ id: 'x', farmer: 'Rahim', crop: 'Boro', kg: 0, priceKg: 38 }));
});
