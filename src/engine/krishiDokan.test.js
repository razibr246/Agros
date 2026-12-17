import test from 'node:test';
import assert from 'node:assert/strict';
import {
  licenceState, listingProblems, addToCart, setQty, quote, placeOrders, sellerAdvance, sellerRefuse, MAX_CODE_TRIES, codeHashOf,
  buyerCancel, deliver, rateOrder, sellerScore, dueItems, search,
} from './krishiDokan.js';

const sellerA = { id: 'S1', upazila: 'godagari', serves: ['tanore'], deliveryFee: 40, freeOver: 1000, licences: { seed: { number: 'SD-1', checkedBy: 'office' }, fertiliser: { number: 'F-9' } } };
const sellerB = { id: 'S2', upazila: 'sylhet', deliveryFee: 30, licences: {} };
const L = [
  { id: 'L1', sellerId: 'S1', category: 'seed', name: { bn: 'বীজ', en: 'Boro seed' }, variety: 'BRRI dhan89', unit: 'kg', price: 120, stock: 10 },
  { id: 'L2', sellerId: 'S1', category: 'grocery', name: { bn: 'চাল', en: 'Rice' }, unit: 'kg', price: 60, stock: 50 },
  { id: 'L3', sellerId: 'S2', category: 'tools', name: { bn: 'স্প্রেয়ার', en: 'Sprayer' }, unit: 'piece', price: 900, stock: 2 },
  { id: 'L4', sellerId: 'S1', category: 'machine', name: { bn: 'পাওয়ার টিলার', en: 'Power tiller' }, machine: 'tiller', unit: 'bigha', price: 500, stock: 0 },
];

test('licence states: checked, given, none, free', () => {
  assert.equal(licenceState(sellerA, 'seed'), 'checked');
  assert.equal(licenceState(sellerA, 'fertiliser'), 'given');
  assert.equal(licenceState(sellerA, 'protect'), 'none');
  assert.equal(licenceState(sellerA, 'grocery'), 'free');
});

test('a listing needs its label, a whole-taka price, stock and the licence', () => {
  assert.deepEqual(listingProblems(L[0], sellerA), []);
  const bad = listingProblems({ category: 'protect', name: 'X', unit: 'ml', price: 12.5, stock: -1 }, sellerA);
  assert.ok(bad.includes('BAD_PRICE') && bad.includes('BAD_STOCK') && bad.includes('NO_INGREDIENT') && bad.includes('NO_LICENCE'));
  assert.ok(listingProblems({ category: 'machine', name: 'Tiller', unit: 'kg', price: 500 }, sellerA).includes('BAD_UNIT'));
  assert.deepEqual(listingProblems(L[3], sellerA), []);
});

test('cart refuses more than the stock, services have no stock', () => {
  let c = addToCart([], L[0], 4);
  c = addToCart(c, L[0], 6);
  assert.equal(c[0].qty, 10);
  assert.throws(() => addToCart(c, L[0], 1), /stock/);
  assert.equal(addToCart([], L[3], 3)[0].qty, 3);
  assert.deepEqual(setQty(c, L[0], 0), []);
});

test('quote splits by seller; delivery only where the seller serves; free over the threshold', () => {
  const cart = [{ listingId: 'L1', qty: 2 }, { listingId: 'L3', qty: 1 }];
  const q = quote(cart, { listings: L, sellers: [sellerA, sellerB], upazila: 'tanore' });
  const a = q.groups.find((g) => g.sellerId === 'S1');
  const b = q.groups.find((g) => g.sellerId === 'S2');
  assert.equal(a.method, 'delivery'); assert.equal(a.fee, 40); assert.equal(a.total, 280);
  assert.equal(b.method, 'pickup'); assert.equal(b.fee, 0); assert.equal(b.canDeliver, false);
  const big = quote([{ listingId: 'L2', qty: 20 }], { listings: L, sellers: [sellerA], upazila: 'godagari' });
  assert.equal(big.groups[0].fee, 0);
});

test('placing orders holds stock; cancel and refuse give it back and refund escrow', () => {
  const buyer = { id: 'F1', name: 'Rahim' };
  const { orders, listings } = placeOrders([{ listingId: 'L1', qty: 3 }], { listings: L, sellers: [sellerA], buyer, upazila: 'godagari', method: 'delivery', pay: 'escrow', at: 't0', idSeed: 'x' });
  assert.equal(orders.length, 1);
  assert.equal(listings.find((l) => l.id === 'L1').stock, 7);
  assert.equal(orders[0].escrow.state, 'held');
  const c = buyerCancel(orders[0], { buyerId: 'F1', at: 't1' }, listings);
  assert.equal(c.order.status, 'cancelled'); assert.equal(c.order.escrow.state, 'refunded');
  assert.equal(c.listings.find((l) => l.id === 'L1').stock, 10);
  assert.throws(() => sellerRefuse(orders[0], { sellerId: 'S1', at: 't', reason: 'no' }, listings), /why/);
  const r = sellerRefuse(orders[0], { sellerId: 'S1', at: 't', reason: 'out of this variety' }, listings);
  assert.equal(r.order.status, 'refused');
  assert.throws(() => placeOrders([], { listings: L, sellers: [], buyer }), /empty/);
  assert.throws(() => placeOrders([{ listingId: 'L1', qty: 1 }], { listings: L, sellers: [sellerA], buyer: null }), /sign in/);
});

test('steps run in order; only the right code delivers; rating after delivery, once', () => {
  const buyer = { id: 'F1', name: 'Rahim' };
  const placed = placeOrders([{ listingId: 'L2', qty: 2 }], { listings: L, sellers: [sellerA], buyer, upazila: 'godagari', method: 'delivery', at: 't0', idSeed: 'y', makeCode: () => '482913' });
  let [o] = placed.orders;
  const orderCode = () => placed.codes[o.id];
  assert.equal(orderCode(), '482913');
  assert.ok(!JSON.stringify(o).includes('482913'), 'the order never carries the code itself');
  assert.throws(() => sellerAdvance(o, { sellerId: 'S2', at: 't' }), /seller/);
  o = sellerAdvance(o, { sellerId: 'S1', at: 't1' });
  o = sellerAdvance(o, { sellerId: 'S1', at: 't2' });
  assert.throws(() => buyerCancel(o, { buyerId: 'F1', at: 't' }, L), /packed/);
  assert.throws(() => deliver(o, { sellerId: 'S1', code: orderCode(o.id), at: 't' }), /not out/);
  o = sellerAdvance(o, { sellerId: 'S1', at: 't3' });
  assert.throws(() => deliver(o, { sellerId: 'S1', code: '000000', at: 't' }), /code/);
  o = deliver(o, { sellerId: 'S1', code: orderCode(o.id), at: 't4' });
  assert.equal(o.status, 'delivered');
  assert.deepEqual(o.log.map((x) => x.step), ['placed', 'accepted', 'packed', 'on_way', 'delivered']);
  o = rateOrder(o, { buyerId: 'F1', stars: 5, at: 't5' });
  assert.throws(() => rateOrder(o, { buyerId: 'F1', stars: 4, at: 't' }), /already/);
  assert.equal(sellerScore([o], 'S1').stars, 5);
  assert.equal(sellerScore([o], 'S1').sales, 120 + 40);
});

test('monthly list: due after its days; search by words and area', () => {
  const due = dueItems([{ id: 'a', last: '2026-11-10' }, { id: 'b', last: '2026-12-10' }, { id: 'c' }], '2026-12-16');
  assert.deepEqual(due.map((x) => x.id), ['a', 'c']);
  assert.deepEqual(search(L, { q: 'dhan89' }, [sellerA, sellerB]).map((l) => l.id), ['L1']);
  assert.deepEqual(search(L, { upazila: 'tanore' }, [sellerA, sellerB]).map((l) => l.id), ['L1', 'L2', 'L4']);
});

test('machine hire: needs a type and a day, one job a day, no delivery fee', async () => {
  const { bookedDates, MACHINE_TYPES } = await import('./krishiDokan.js');
  assert.ok(MACHINE_TYPES.some((m) => m.id === 'combine'));
  const tiller = { id: 'M1', sellerId: 'S1', category: 'machine', name: { bn: 'টিলার', en: 'Tiller' }, machine: 'tiller', unit: 'bigha', price: 500, stock: 0 };
  assert.ok(listingProblems({ ...tiller, machine: '' }, sellerA).includes('NO_MACHINE'));
  assert.deepEqual(listingProblems(tiller, sellerA), []);
  const buyer = { id: 'F1', name: 'Rahim' };
  const args = { listings: [tiller], sellers: [sellerA], buyer, upazila: 'godagari', method: 'delivery', at: 't', today: '2026-12-16' };
  assert.throws(() => placeOrders([{ listingId: 'M1', qty: 3 }], { ...args, idSeed: 'a' }), /pick the day/);
  assert.throws(() => placeOrders([{ listingId: 'M1', qty: 3 }], { ...args, idSeed: 'a', when: { M1: '2026-12-01' } }), /passed/);
  const { orders } = placeOrders([{ listingId: 'M1', qty: 3 }], { ...args, idSeed: 'a', when: { M1: '2026-12-20' } });
  assert.equal(orders[0].method, 'onsite'); assert.equal(orders[0].fee, 0); assert.equal(orders[0].total, 1500);
  assert.equal(orders[0].items[0].date, '2026-12-20');
  assert.deepEqual(bookedDates(orders, 'M1'), ['2026-12-20']);
  assert.throws(() => placeOrders([{ listingId: 'M1', qty: 1 }], { ...args, idSeed: 'b', when: { M1: '2026-12-20' }, orders }), /already booked/);
  const cancelled = [{ ...orders[0], status: 'cancelled' }];
  assert.equal(placeOrders([{ listingId: 'M1', qty: 1 }], { ...args, idSeed: 'c', when: { M1: '2026-12-20' }, orders: cancelled }).orders.length, 1);
});
test('isoToday is a day string', async () => { const { isoToday } = await import('./krishiDokan.js'); assert.equal(isoToday(new Date('2026-12-16T20:00:00Z')), '2026-12-17'); });

test('delivery codes are random per order, and wrong guesses lock the order', () => {
  const buyer = { id: 'F1', name: 'Rahim' };
  const a = placeOrders([{ listingId: 'L2', qty: 1 }], { listings: L, sellers: [sellerA], buyer, upazila: 'godagari', method: 'delivery', at: 't0', idSeed: 'same' });
  const b = placeOrders([{ listingId: 'L2', qty: 1 }], { listings: L, sellers: [sellerA], buyer, upazila: 'godagari', method: 'delivery', at: 't0', idSeed: 'same' });
  assert.equal(a.orders[0].id, b.orders[0].id, 'same seed, same id');
  assert.match(a.codes[a.orders[0].id], /^\d{6}$/);
  assert.notEqual(a.orders[0].codeHash, codeHashOf(a.orders[0].id, '000000'));
  let o = a.orders[0];
  for (const s of ['t1', 't2', 't3']) o = sellerAdvance(o, { sellerId: 'S1', at: s });
  const code = a.codes[o.id];
  const wrong = code === '111111' ? '222222' : '111111';
  for (let i = 0; i < MAX_CODE_TRIES; i++) {
    try { deliver(o, { sellerId: 'S1', code: wrong, at: 't' }); assert.fail('wrong code delivered'); } catch (e) { assert.match(e.message, /code/); o = e.order; }
  }
  assert.equal(o.codeTries, MAX_CODE_TRIES);
  assert.throws(() => deliver(o, { sellerId: 'S1', code, at: 't' }), /locked/);
});
