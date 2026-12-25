// কৃষি দোকান · Krishi Dokan: one shop for everything a farm household buys — seed, fertiliser, crop protection,
// tools, irrigation, feed, machine hire and daily groceries — sold by local sellers straight to the farmer.
// Pure and tested (krishiDokan.test.js). The ideas (shop by category, buy from several sellers in one cart,
// cash on delivery, delivery code, a monthly list, seller zone) are common to the market sites studied; the code is ours.
//
// Rules this engine keeps:
//   - A seller sets every price (OWN). Agros never sets or suggests a price; sample shops' prices are DEMO.
//   - Seed, fertiliser and crop-protection sales need a dealer licence in Bangladesh. A seller may list in those
//     categories only after typing the licence number; it counts as "checked" only when an office has seen the paper.
//   - Fertiliser with a government price never sells above it, and its order carries what a cash memo needs (fertiliser.js).
//   - Labels a farmer must see: seed variety, fertiliser grade, the pesticide's active ingredient.
//   - One cart, split into one order per seller. Stock is held when the order is placed and given back if it is
//     cancelled or refused. Delivery needs the seller to serve the farmer's upazila; pickup is always possible.
//   - Order steps: placed -> accepted -> packed -> on_way -> delivered (the farmer's 6-digit code). The farmer may
//     cancel until it is packed; the seller may refuse with a reason. Paid-ahead orders are held in escrow (demo)
//     and released on delivery, refunded on cancel or refusal. Only a delivered order's buyer may rate it.
import { sha256Hex } from './ledgers.js';
import { fertOf, fertProblems, maxPrice, memoGaps, cleanMobile, overPriced } from './fertiliser.js';

// The delivery code is random, made once when the order is placed and handed only to the buyer; the order keeps just
// a hash salted with its id, so the code cannot be worked out from the order (it once could: it was derived from the id).
export const MAX_CODE_TRIES = 5;
export function newDeliveryCode(rand = (n) => globalThis.crypto.getRandomValues(new Uint32Array(1))[0] % n) {
  return String(rand(1000000)).padStart(6, '0');
}
export const codeHashOf = (orderId, code) => sha256Hex(`kd-code|${orderId}|${String(code ?? '').trim()}`);

export const CATEGORIES = [
  { id: 'seed', bn: 'বীজ ও চারা', en: 'Seed & seedlings', licence: 'seed', label: 'variety' },
  { id: 'fertiliser', bn: 'সার', en: 'Fertiliser', licence: 'fertiliser', label: 'grade' },
  { id: 'protect', bn: 'বালাইনাশক', en: 'Crop protection', licence: 'pesticide', label: 'ingredient' },
  { id: 'organic', bn: 'জৈব সার ও কম্পোস্ট', en: 'Organic & compost', licence: null },
  { id: 'tools', bn: 'যন্ত্রপাতি', en: 'Tools & sprayers', licence: null },
  { id: 'irrigation', bn: 'সেচ', en: 'Irrigation', licence: null },
  { id: 'feed', bn: 'পশু, হাঁস-মুরগি ও মাছের খাদ্য', en: 'Livestock, poultry & fish feed', licence: null },
  { id: 'machine', bn: 'যন্ত্র ভাড়া', en: 'Machine hire', licence: null, service: true, label: 'machine' },
  { id: 'grocery', bn: 'নিত্যপণ্য', en: 'Daily groceries', licence: null },
  { id: 'home', bn: 'ঘরের জিনিস', en: 'Household', licence: null },
];
export const categoryOf = (id) => CATEGORIES.find((c) => c.id === id) || null;

// Licences a seller can give, by the category they unlock (the paper itself is seen by the office, never by Agros).
export const LICENCES = {
  seed: { bn: 'বীজ ডিলার নিবন্ধন', en: 'Seed dealer registration' },
  fertiliser: { bn: 'সার ডিলার নিবন্ধন বা খুচরা বিক্রেতার পরিচয়পত্র নম্বর', en: 'Fertiliser dealer registration or retailer ID card number' },
  pesticide: { bn: 'বালাইনাশক খুচরা লাইসেন্স', en: 'Pesticide retail licence' },
};

// Machines an owner can hire out. The first three match the cited harvest costs in data/support/machine_hire.js.
export const MACHINE_TYPES = [
  { id: 'combine', bn: 'কম্বাইন হারভেস্টার', en: 'Combine harvester' },
  { id: 'reaper', bn: 'রিপার', en: 'Reaper' },
  { id: 'thresher', bn: 'থ্রেশার', en: 'Thresher' },
  { id: 'tiller', bn: 'পাওয়ার টিলার', en: 'Power tiller' },
  { id: 'tractor', bn: 'ট্রাক্টর (চাষ)', en: 'Tractor (ploughing)' },
  { id: 'transplanter', bn: 'রাইস ট্রান্সপ্লান্টার', en: 'Rice transplanter' },
  { id: 'pump', bn: 'সেচ পাম্প', en: 'Irrigation pump' },
  { id: 'sprayer', bn: 'পাওয়ার স্প্রেয়ার', en: 'Power sprayer' },
  { id: 'dryer', bn: 'ধান শুকানোর যন্ত্র', en: 'Grain dryer' },
];
export const machineOf = (id) => MACHINE_TYPES.find((m) => m.id === id) || null;

export const UNITS = ['kg', 'g', 'litre', 'ml', 'packet', 'piece', 'bag', 'hour', 'day', 'bigha', 'dozen'];
export const STEPS = ['placed', 'accepted', 'packed', 'on_way', 'delivered'];
export const OPEN = new Set(['placed', 'accepted', 'packed', 'on_way']);
const taka = (n) => Number.isFinite(Number(n)) && Number(n) > 0 && Math.round(Number(n)) === Number(n);
const whole = (n) => Number.isInteger(Number(n)) && Number(n) >= 0;

// The seller's licence for a category: 'none' (cannot list), 'given' (number typed, not yet seen), 'checked'.
export function licenceState(seller, categoryId) {
  const need = categoryOf(categoryId)?.licence;
  if (!need) return 'free';
  const l = seller?.licences?.[need];
  if (!l?.number || !String(l.number).trim()) return 'none';
  return l.checkedBy ? 'checked' : 'given';
}

// Every problem with a listing, as codes the page words. Empty = it can go on sale.
export function listingProblems(listing, seller, today = isoToday()) {
  const p = [];
  const cat = categoryOf(listing?.category);
  if (!cat) return ['NO_CATEGORY'];
  if (!String(listing.name || '').trim()) p.push('NO_NAME');
  if (!UNITS.includes(listing.unit)) p.push('BAD_UNIT');
  if (!taka(listing.price)) p.push('BAD_PRICE');
  if (!cat.service && !whole(listing.stock)) p.push('BAD_STOCK');
  if (cat.label && !String(listing[cat.label] || '').trim()) p.push(`NO_${cat.label.toUpperCase()}`);
  if (cat.label === 'machine' && listing.machine && !machineOf(listing.machine)) p.push('NO_MACHINE');
  if (licenceState(seller, cat.id) === 'none') p.push('NO_LICENCE');
  if (cat.service && !['hour', 'day', 'bigha'].includes(listing.unit)) p.push('BAD_UNIT');
  p.push(...fertProblems(listing, today));
  return [...new Set(p)];
}

export function search(listings, { q = '', category = null, upazila = null } = {}, sellers = []) {
  const words = String(q).toLowerCase().split(/\s+/).filter(Boolean);
  const seller = (id) => sellers.find((s) => s.id === id);
  return listings.filter((l) => {
    if (l.hidden || overPriced(l) || (l.expiry && l.expiry < isoToday())) return false;
    if (category && l.category !== category) return false;
    if (upazila && seller(l.sellerId) && !serves(seller(l.sellerId), upazila)) return false;
    const hay = `${l.name?.bn ?? l.name} ${l.name?.en ?? ''} ${l.variety ?? ''} ${l.grade ?? ''} ${l.brand ?? ''} ${l.ingredient ?? ''} ${l.crop ?? ''}`.toLowerCase();
    return words.every((w) => hay.includes(w));
  });
}

export const serves = (seller, upazila) => !upazila || seller?.upazila === upazila || (seller?.serves || []).includes(upazila);

// The cart is [{ listingId, qty }]. Adding past the stock left is refused, never silently cut.
export function addToCart(cart, listing, qty = 1) {
  const n = Number(qty);
  if (!Number.isInteger(n) || n <= 0) throw new Error('quantity must be a whole number above 0');
  const have = cart.find((c) => c.listingId === listing.id)?.qty || 0;
  const service = categoryOf(listing.category)?.service;
  if (!service && have + n > listing.stock) throw new Error('not enough in stock');
  return have ? cart.map((c) => (c.listingId === listing.id ? { ...c, qty: have + n } : c)) : [...cart, { listingId: listing.id, qty: n }];
}
export function setQty(cart, listing, qty) {
  const n = Number(qty);
  if (n <= 0) return cart.filter((c) => c.listingId !== listing.id);
  if (!Number.isInteger(n)) throw new Error('quantity must be a whole number');
  if (!categoryOf(listing.category)?.service && n > listing.stock) throw new Error('not enough in stock');
  return cart.map((c) => (c.listingId === listing.id ? { ...c, qty: n } : c));
}

// What the cart costs, one group per seller: items, subtotal, the seller's own delivery fee (free above the seller's
// threshold), and whether delivery to the farmer's upazila is possible at all.
export function quote(cart, { listings, sellers, upazila, method = 'delivery' }) {
  const groups = new Map();
  for (const c of cart) {
    const l = listings.find((x) => x.id === c.listingId);
    if (!l) continue;
    const g = groups.get(l.sellerId) || { sellerId: l.sellerId, items: [], subtotal: 0 };
    g.items.push({ listingId: l.id, name: l.name, unit: l.unit, price: l.price, qty: c.qty, total: l.price * c.qty, ...(l.machine ? { machine: l.machine } : {}), ...(fertOf(l) ? { fert: fertOf(l).id, grade: l.grade, ...(l.unit === 'bag' ? { bagKg: l.bagKg } : {}) } : {}) });
    g.subtotal += l.price * c.qty;
    groups.set(l.sellerId, g);
  }
  const out = [...groups.values()].map((g) => {
    const s = sellers.find((x) => x.id === g.sellerId) || {};
    const canDeliver = serves(s, upazila) && s.delivery !== false;
    // A machine comes to the field: no delivery fee, no pickup.
    if (g.items.every((it) => categoryOf(listings.find((x) => x.id === it.listingId)?.category)?.service)) return { ...g, method: 'onsite', canDeliver, fee: 0, total: g.subtotal };
    const m = method === 'delivery' && canDeliver ? 'delivery' : 'pickup';
    const free = s.freeOver != null && g.subtotal >= s.freeOver;
    const fee = m === 'delivery' && !free ? Number(s.deliveryFee || 0) : 0;
    return { ...g, method: m, canDeliver, fee, total: g.subtotal + fee };
  });
  return { groups: out, total: out.reduce((a, g) => a + g.total, 0) };
}

// A machine (any service listing) does one job a day: the dates already taken by live or finished orders.
const TAKEN = new Set(['placed', 'accepted', 'packed', 'on_way', 'delivered']);
export function bookedDates(orders, listingId) {
  const out = new Set();
  for (const o of orders) if (TAKEN.has(o.status)) for (const it of o.items) if (it.listingId === listingId && it.date) out.add(it.date);
  return [...out].sort();
}
const isDay = (d) => typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d) && Number.isFinite(Date.parse(d));

// Place the cart: one order per seller, prices frozen as they were, stock held. Returns { orders, listings }.
export function placeOrders(cart, { listings, sellers, buyer, upazila, method, pay = 'cod', at, idSeed, when = {}, today = null, orders = [], makeCode = newDeliveryCode }) {
  if (!cart.length) throw new Error('the cart is empty');
  if (!buyer?.id) throw new Error('sign in as a farmer to order');
  if (!['cod', 'escrow'].includes(pay)) throw new Error('unknown way to pay');
  const q = quote(cart, { listings, sellers, upazila, method });
  let next = listings;
  for (const c of cart) {
    const l = next.find((x) => x.id === c.listingId);
    if (!l) throw new Error('an item is no longer on sale');
    if (overPriced(l)) throw new Error(`${l.name?.en ?? l.name} costs more than the government price of ${maxPrice(l)} taka`);
    if (l.category === 'fertiliser' && memoGaps(buyer).length) throw new Error('the cash memo needs your address and mobile number');
    if (categoryOf(l.category)?.service) {
      const d = when[l.id];
      if (!isDay(d)) throw new Error(`pick the day for ${l.name?.en ?? l.name}`);
      if (today && d < today) throw new Error('the day has passed');
      if (bookedDates(orders, l.id).includes(d)) throw new Error(`${l.name?.en ?? l.name} is already booked on ${d}`);
    } else {
      if (c.qty > l.stock) throw new Error(`not enough in stock: ${l.name?.en ?? l.name}`);
      next = next.map((x) => (x.id === l.id ? { ...x, stock: x.stock - c.qty } : x));
    }
  }
  const made = q.groups.map((g, k) => {
    const id = `KD-${sha256Hex(`${idSeed ?? at}|${buyer.id}|${g.sellerId}|${k}`).slice(0, 8).toUpperCase()}`;
    return {
      id, sellerId: g.sellerId, buyer: { id: buyer.id, name: buyer.name, upazila, ...(g.items.some((it) => it.fert) ? { address: buyer.address.trim(), mobile: cleanMobile(buyer.mobile) } : {}) },
      items: g.items.map((it) => (when[it.listingId] ? { ...it, date: when[it.listingId] } : it)),
      subtotal: g.subtotal, fee: g.fee, total: g.total, method: g.method, pay,
      escrow: pay === 'escrow' ? { held: g.total, state: 'held' } : null,
      status: 'placed', codeHash: null, codeTries: 0, log: [{ step: 'placed', at }], rating: null,
    };
  });
  // One code per order, returned beside the orders (never inside them) so the caller can hand it to the buyer alone.
  const codes = {};
  const sealed = made.map((o) => { const code = makeCode(); codes[o.id] = code; return { ...o, codeHash: codeHashOf(o.id, code) }; });
  return { orders: sealed, listings: next, codes };
}

const step = (o, status, at, extra = {}) => ({ ...o, ...extra, status, log: [...o.log, { step: status, at, ...(extra.note ? { note: extra.note } : {}) }] });
const giveBack = (o, listings) => listings.map((l) => {
  const it = o.items.find((i) => i.listingId === l.id);
  return it && !categoryOf(l.category)?.service ? { ...l, stock: l.stock + it.qty } : l;
});

export function sellerAdvance(o, { sellerId, at }) {
  if (o.sellerId !== sellerId) throw new Error('only this order’s seller can move it');
  const nextStep = { placed: 'accepted', accepted: 'packed', packed: 'on_way' }[o.status];
  if (!nextStep) throw new Error(`cannot move an order that is ${o.status}`);
  if (nextStep === 'on_way' && o.method === 'pickup') return step(o, 'on_way', at, { note: 'ready for pickup' });
  if (nextStep === 'on_way' && o.method === 'onsite') return step(o, 'on_way', at, { note: 'machine on its way to the field' });
  return step(o, nextStep, at);
}
export function sellerRefuse(o, { sellerId, at, reason }, listings) {
  if (o.sellerId !== sellerId) throw new Error('only this order’s seller can refuse it');
  if (!['placed', 'accepted'].includes(o.status)) throw new Error('a packed order cannot be refused');
  if (String(reason || '').trim().length < 5) throw new Error('say why the order is refused');
  return { order: step(o, 'refused', at, { note: reason, escrow: o.escrow && { ...o.escrow, state: 'refunded' } }), listings: giveBack(o, listings) };
}
export function buyerCancel(o, { buyerId, at }, listings) {
  if (o.buyer.id !== buyerId) throw new Error('only the buyer can cancel');
  if (!['placed', 'accepted'].includes(o.status)) throw new Error('it is packed already; ask the seller');
  return { order: step(o, 'cancelled', at, { escrow: o.escrow && { ...o.escrow, state: 'refunded' } }), listings: giveBack(o, listings) };
}
// The farmer reads the code to the seller (or the rider) at the door or the counter.
export function deliver(o, { sellerId, code, at }) {
  if (o.sellerId !== sellerId) throw new Error('only this order’s seller can hand it over');
  if (o.status !== 'on_way') throw new Error('the order is not out yet');
  const tries = o.codeTries ?? 0;
  if (!o.codeHash) throw new Error('this order has no delivery code; ask the office');
  if (tries >= MAX_CODE_TRIES) throw new Error('too many wrong codes: the order is locked until the office checks it');
  if (codeHashOf(o.id, code) !== o.codeHash) {
    const err = new Error(`the code is not right (${MAX_CODE_TRIES - tries - 1} tries left)`);
    err.order = { ...o, codeTries: tries + 1 }; // the caller saves this, so wrong tries are counted
    throw err;
  }
  return step(o, 'delivered', at, { escrow: o.escrow && { ...o.escrow, state: 'released' } });
}
export function rateOrder(o, { buyerId, stars, at, note = '' }) {
  if (o.buyer.id !== buyerId) throw new Error('only the buyer can rate');
  if (o.status !== 'delivered') throw new Error('rate after it is delivered');
  if (o.rating) throw new Error('already rated');
  const n = Number(stars);
  if (!Number.isInteger(n) || n < 1 || n > 5) throw new Error('stars are 1 to 5');
  return { ...o, rating: { stars: n, note: String(note).slice(0, 280), at } };
}
export function sellerScore(orders, sellerId) {
  const mine = orders.filter((o) => o.sellerId === sellerId);
  const rated = mine.filter((o) => o.rating);
  const done = mine.filter((o) => o.status === 'delivered').length;
  const refused = mine.filter((o) => o.status === 'refused').length;
  return {
    orders: mine.length, delivered: done, refused,
    stars: rated.length ? Math.round((rated.reduce((a, o) => a + o.rating.stars, 0) / rated.length) * 10) / 10 : null, ratings: rated.length,
    sales: mine.filter((o) => o.status === 'delivered').reduce((a, o) => a + o.total, 0),
  };
}

// The farmer's monthly list: items bought every month (rice, oil, feed ...). Which are due by `today` (YYYY-MM-DD).
export function dueItems(list, today) {
  return list.filter((it) => !it.last || daysBetween(it.last, today) >= (it.everyDays || 30));
}
function daysBetween(a, b) { return Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86400000); }

// What a farmer will likely need for the crop in the field and its stage: categories, never a dose or a product.
export function seasonNeeds({ crop, stage }) {
  const base = { before: ['seed', 'fertiliser', 'organic', 'machine'], growing: ['fertiliser', 'protect', 'irrigation', 'tools'], harvest: ['machine', 'tools'], after: ['organic', 'feed'] };
  return { crop: crop || null, categories: base[stage] || ['seed', 'fertiliser', 'grocery'] };
}

// Today in Bangladesh as YYYY-MM-DD (the day strings bookings and the monthly list use).
export const isoToday = (now = new Date()) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Dhaka' }).format(now);
