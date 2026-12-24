// Krishi Dokan's shared state in the browser: sellers, listings, orders and each farmer's monthly list. Kept in
// localStorage and announced on a BroadcastChannel, so a seller's desk and a farmer's shop open in two tabs of the same
// browser see every order and stock change at once. Between phones this needs a server route, which is not built yet.
// The rules live in engine/krishiDokan.js; this file only stores what they return.
import { useEffect, useState } from 'react';
import { STORAGE_PREFIX } from '../config/brand';
import { SAMPLE_SELLERS, SAMPLE_LISTINGS } from '../data/support/sample_shops';
import { UPAZILAS } from '../data/upazilas';
import { canonicalUpazila } from '../engine/upazilaIds';
import * as KD from '../engine/krishiDokan';

const KEY = `${STORAGE_PREFIX}:dokan:v1`;
const EV = 'agros-dokan';
let chan = null;
const channel = () => { if (!chan && typeof BroadcastChannel !== 'undefined') { chan = new BroadcastChannel(`${STORAGE_PREFIX}:dokan`); chan.onmessage = () => { cache = null; window.dispatchEvent(new Event(EV)); }; } return chan; };

const empty = () => ({ sellers: [], listings: [], orders: [], monthly: {}, me: null, stockOf: {} });
let cache = null;
function load() {
  if (cache) return cache;
  let own = empty();
  try { own = { ...own, ...(JSON.parse(localStorage.getItem(KEY) || 'null') || {}) }; } catch { /* fresh */ }
  // Sample listings keep their stock changes in stockOf, so the samples can be updated without losing orders.
  const sampleListings = SAMPLE_LISTINGS.map((l) => (own.stockOf[l.id] != null ? { ...l, stock: own.stockOf[l.id] } : l));
  cache = { ...own, sellers: [...SAMPLE_SELLERS, ...own.sellers], listings: [...sampleListings, ...own.listings] };
  return cache;
}
function save(next) {
  const own = {
    sellers: next.sellers.filter((s) => !s.sample), listings: next.listings.filter((l) => !l.sample),
    orders: next.orders, monthly: next.monthly, me: next.me,
    stockOf: Object.fromEntries(next.listings.filter((l) => l.sample).map((l) => [l.id, l.stock])),
  };
  try { localStorage.setItem(KEY, JSON.stringify(own)); } catch { /* full: keep in memory */ }
  cache = next;
  window.dispatchEvent(new Event(EV));
  try { channel()?.postMessage('changed'); } catch { /* */ }
}
const nowIso = () => new Date().toISOString();
// Delivery codes live apart from the shared orders, keyed by order and buyer, so the seller's desk never reads them.
// (In this one-browser demo both sides share a device; between phones the code would go only to the buyer's phone.)
const CODES = `${STORAGE_PREFIX}:dokan:codes:v1`;
const readCodes = () => { try { return JSON.parse(localStorage.getItem(CODES) || '{}') || {}; } catch { return {}; } };

export const dokan = {
  get: load,
  // seller side
  signUpSeller(input) {
    const s = load();
    const id = `SELL-${Date.now().toString(36).toUpperCase()}`;
    const seller = { id, sample: false, createdAt: nowIso(), deliveryFee: 0, freeOver: null, delivery: true, serves: [], licences: {}, ...input };
    save({ ...s, sellers: [...s.sellers, seller], me: id });
    return seller;
  },
  // A signed-in seller account (accounts/AccountsProvider) has one shop, made the first time it opens the desk.
  openAccountShop(a) {
    const s = load(), old = s.sellers.find((x) => x.accountId === a.id);
    if (old) { if (s.me !== old.id) save({ ...s, me: old.id }); return old; }
    const d = a.details ?? {}, shop = d.businessName || a.name;
    return dokan.signUpSeller({ accountId: a.id, name: { bn: shop, en: shop }, upazila: Object.values(UPAZILAS).find((u) => canonicalUpazila(u.id) === a.upazila)?.id ?? a.upazila, phone: '', licences: Object.fromEntries(Object.entries({ seed: d.seedLicence, fertiliser: d.fertLicence, pesticide: d.pestLicence }).filter(([, v]) => v).map(([k, v]) => [k, { number: v, checkedBy: 'office' }])) });
  },
  openSeller(id) { save({ ...load(), me: id }); },
  signOutSeller() { save({ ...load(), me: null }); },
  updateSeller(id, patch) { const s = load(); save({ ...s, sellers: s.sellers.map((x) => (x.id === id && !x.sample ? { ...x, ...patch } : x)) }); },
  saveListing(sellerId, listing) {
    const s = load();
    const seller = s.sellers.find((x) => x.id === sellerId);
    const problems = KD.listingProblems(listing, seller);
    if (problems.length) return problems;
    const l = { ...listing, sellerId, sample: !!seller?.sample, price: Number(listing.price), stock: Number(listing.stock ?? 0), updatedAt: nowIso() };
    const exists = s.listings.some((x) => x.id === l.id);
    save({ ...s, listings: exists ? s.listings.map((x) => (x.id === l.id ? l : x)) : [...s.listings, { ...l, id: l.id || `${sellerId}-${Date.now().toString(36)}` }] });
    return [];
  },
  hideListing(id, hidden = true) { const s = load(); save({ ...s, listings: s.listings.map((x) => (x.id === id ? { ...x, hidden } : x)) }); },
  // farmer side
  placeOrders(cart, args) {
    const s = load();
    const { orders, listings, codes } = KD.placeOrders(cart, { ...args, listings: s.listings, sellers: s.sellers, orders: s.orders, at: nowIso(), idSeed: `${Date.now()}` });
    const all = readCodes();
    for (const o of orders) all[o.id] = { buyerId: o.buyer.id, code: codes[o.id] };
    try { localStorage.setItem(CODES, JSON.stringify(all)); } catch { /* full */ }
    save({ ...s, listings, orders: [...orders, ...s.orders] });
    return orders;
  },
  act(orderId, fn) {
    const s = load();
    const o = s.orders.find((x) => x.id === orderId);
    let r;
    try { r = fn(o, s.listings); } catch (e) {
      if (e.order) save({ ...s, orders: s.orders.map((x) => (x.id === orderId ? e.order : x)) }); // count a wrong code
      throw e;
    }
    const order = r.order || r;
    save({ ...s, orders: s.orders.map((x) => (x.id === orderId ? order : x)), listings: r.listings || s.listings });
    return order;
  },
  // The buyer's own code for an order, or null for anyone else.
  codeFor(orderId, buyerId) { const c = readCodes()[orderId]; return c && c.buyerId === buyerId ? c.code : null; },
  setMonthly(farmerId, list) { const s = load(); save({ ...s, monthly: { ...s.monthly, [farmerId]: list } }); },
};

export function useDokan() {
  const [, tick] = useState(0);
  useEffect(() => {
    channel();
    const on = () => tick((n) => n + 1);
    const onStorage = (e) => { if (e.key === KEY) { cache = null; on(); } };
    window.addEventListener(EV, on);
    window.addEventListener('storage', onStorage);
    return () => { window.removeEventListener(EV, on); window.removeEventListener('storage', onStorage); };
  }, []);
  return load();
}

// Everything that is moving for one farmer, newest first, from every place Agros keeps it on this browser: shop
// orders, truck bookings, machine bookings, crop-sale posts and buyers' pre-bookings of the next harvest.
export function farmerActivity(farmerId, { bookings = [] } = {}) {
  const out = [];
  const read = (k, d) => { try { return JSON.parse(localStorage.getItem(k) || 'null') ?? d; } catch { return d; } };
  for (const o of load().orders.filter((x) => x.buyer.id === farmerId)) {
    out.push({ kind: 'shop', id: o.id, at: o.log[o.log.length - 1].at, status: o.status, title: { bn: `দোকানের অর্ডার ${o.id}`, en: `Shop order ${o.id}` }, amount: o.total, to: '/farmer/shop?tab=orders' });
  }
  for (const b of bookings.filter((x) => x.customer?.id === farmerId || x.customer === farmerId)) {
    out.push({ kind: 'truck', id: b.id, at: b.log?.[b.log.length - 1]?.at || b.createdAt, status: b.state, title: { bn: `ট্রাক ${b.id}`, en: `Truck ${b.id}` }, amount: b.fareBdt ?? null, to: '/farmer/truck' });
  }
  for (const [k, m] of read(`${STORAGE_PREFIX}:machines:${farmerId}`, []).entries()) {
    out.push({ kind: 'machine', id: m.id ?? `m${k}`, at: m.at || m.from, status: m.status, title: { bn: `যন্ত্র ভাড়া: ${m.machine ?? ''} (${m.owner ?? ''})`, en: `Machine hire: ${m.machine ?? ''} (${m.owner ?? ''})` }, amount: m.total ?? null, to: '/farmer/machines' });
  }
  for (const p of read(`${STORAGE_PREFIX}:sell:${farmerId}`, [])) {
    out.push({ kind: 'sell', id: p.id, at: p.sold?.at || p.at, status: p.sold ? 'sold' : 'posted', title: { bn: `বিক্রির পোস্ট: ${p.cropName ?? ''}`, en: `Sale post: ${p.cropName ?? ''}` }, amount: p.sold ? Math.round(p.sold.kg * p.sold.priceKg) : null, to: '/farmer/sell' });
  }
  const pre = read('agros_farmer_prebooks', {})[farmerId];
  if (pre) out.push({ kind: 'prebook', id: `pre-${farmerId}`, at: null, status: 'prebooked', title: { bn: `ক্রেতা আগাম বুক করেছেন: ${pre.crop}, ${pre.qtyKg} কেজি`, en: `A buyer pre-booked your next ${pre.crop}, ${pre.qtyKg} kg` }, amount: null, to: '/farmer/sell' });
  return out.sort((a, b) => String(b.at || '').localeCompare(String(a.at || '')));
}
