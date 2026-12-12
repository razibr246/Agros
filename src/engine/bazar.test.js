import test from 'node:test';
import assert from 'node:assert/strict';
import { validatePost, validateOffer, answerOffer, canPost, canOffer, officeSees, unseen, UNITS } from './bazar.js';

const now = new Date('2026-12-12T08:00:00Z');
test('bazar: a post needs a crop, a quantity and a price; maunds convert to kg', () => {
  const v = validatePost({ crop: 'Potato', qty: 10, unit: 'maund', price: 800 }, { now });
  assert.equal(v.ok, true);
  assert.equal(v.value.qtyKg, Math.round(10 * UNITS.maund));
  assert.equal(v.value.priceBdtPerKg, Math.round((800 / UNITS.maund) * 100) / 100);
  assert.deepEqual(validatePost({ crop: 'x', qty: 0, price: -1 }, { now }).errors, ['crop', 'qty', 'price']);
  assert.deepEqual(validatePost({ crop: 'Rice', qty: 5, price: 30, readyOn: '2025-01-01' }, { now }).errors, ['readyOn']);
  assert.deepEqual(validatePost({ crop: 'Rice', qty: 5, price: 30, photo: 'https://evil.example/x.png' }, { now }).errors, ['photo']);
  assert.equal(validatePost({ crop: 'Rice', qty: 5, price: 30, photo: 'data:image/jpeg;base64,/9j/4AAQ' }, { now }).ok, true);
  assert.equal(validatePost({ crop: '<script>Rice', qty: 5, price: 30 }, { now }).value.crop.includes('<'), false);
});

test('bazar: who may post, offer and watch', () => {
  const farmer = { id: 'F', role: 'farmer', status: 'active', upazila: 'dhaka-dhamrai' };
  const buyer = { id: 'B', role: 'buyer', status: 'active' };
  assert.equal(canPost(farmer), true);
  assert.equal(canPost({ ...farmer, status: 'pending' }), false);
  assert.equal(canPost(buyer), false);
  const post = { ownerId: 'F', status: 'open', leftKg: 100 };
  assert.equal(canOffer(buyer, post), true);
  assert.equal(canOffer({ ...buyer, status: 'pending' }, post), false);
  assert.equal(canOffer(farmer, post), false);
  assert.equal(officeSees({ role: 'officer', upazila: 'dhaka-dhamrai' }, 'dhaka-dhamrai'), true);
  assert.equal(officeSees({ role: 'officer', upazila: 'rajshahi-godagari' }, 'dhaka-dhamrai'), false);
});

test('bazar: accepting takes the kilograms off, closes the post when sold out and declines what no longer fits', () => {
  const post = { ownerId: 'F', status: 'open', leftKg: 1000 };
  const offers = [
    { id: 'o1', buyerId: 'B1', qtyKg: 600, status: 'pending' },
    { id: 'o2', buyerId: 'B2', qtyKg: 500, status: 'pending' },
    { id: 'o3', buyerId: 'B3', qtyKg: 300, status: 'pending' },
  ];
  assert.throws(() => answerOffer(post, offers, 'o1', 'accept', { by: 'B1', at: 't' }), /only the seller/);
  const a = answerOffer(post, offers, 'o1', 'accept', { by: 'F', at: 't1' });
  assert.equal(a.post.leftKg, 400);
  assert.equal(a.post.status, 'open');
  assert.equal(a.offers.find((o) => o.id === 'o2').status, 'declined');
  assert.equal(a.offers.find((o) => o.id === 'o3').status, 'pending');
  const b = answerOffer(a.post, a.offers, 'o3', 'accept', { by: 'F', at: 't2' });
  assert.equal(b.post.leftKg, 100);
  assert.throws(() => answerOffer(b.post, b.offers, 'o3', 'accept', { by: 'F', at: 't3' }), /already accepted/);
  const w = answerOffer(post, offers, 'o2', 'withdraw', { by: 'B2', at: 't' });
  assert.equal(w.offers.find((o) => o.id === 'o2').status, 'withdrawn');
  assert.throws(() => answerOffer(post, offers, 'o2', 'withdraw', { by: 'B3', at: 't' }), /only the buyer/);
  const sold = answerOffer({ ...post, leftKg: 600 }, offers, 'o1', 'accept', { by: 'F', at: 't' });
  assert.equal(sold.post.status, 'sold');
  assert.equal(sold.offers.find((o) => o.id === 'o3').note, 'sold out');
});

test('bazar: offers must fit what is left; unseen counts only what came after', () => {
  assert.deepEqual(validateOffer({ status: 'open', leftKg: 50 }, { qtyKg: 60, priceBdtPerKg: 20 }).errors, ['qtyKg']);
  assert.equal(validateOffer({ status: 'open', leftKg: 50 }, { qtyKg: 50, priceBdtPerKg: 20, message: 'ok' }).ok, true);
  assert.deepEqual(validateOffer({ status: 'sold', leftKg: 0 }, { qtyKg: 1, priceBdtPerKg: 1 }).errors, ['post', 'qtyKg']);
  const u = unseen({ offersOnMine: [{ status: 'pending', createdAt: '2026-12-12T09:00:00Z' }, { status: 'pending', createdAt: '2026-12-11T09:00:00Z' }], myOffers: [{ answeredAt: '2026-12-12T10:00:00Z' }] }, '2026-12-12T00:00:00Z');
  assert.deepEqual(u, { newOffers: 1, answers: 1, sold: 0 });
});
