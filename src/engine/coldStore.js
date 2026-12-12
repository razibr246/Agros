// Cold storage (himagar) space: what is free, booking and holding space, and the receipt. Pure and tested
// (coldStore.test.js).
//
// The Agros way: a himagar posts its own capacity and its own rent per kg for the season; the app never invents a rate.
// A farmer or co-op can HOLD space for a few days before the crop comes in (so a full store does not turn away a
// truck that is already on the road), then the store checks the crop in by weight and issues a receipt whose hash is
// printed on it, so a receipt cannot be altered after the fact. Storage temperature and humidity are not stated by the
// app: they are the store's own practice for each crop.
import { sha256Hex } from './ledgers.js';

export const MAX_SPACE_HOLD_DAYS = 5;
const D = 24 * 3600e3;
const t = (iso) => new Date(iso).getTime();

// store: { id, name, upazila, capacityKg, rentBdtPerKgSeason, bookings: [] }
export function occupancy(store, now) {
  const live = (store.bookings ?? []).filter((b) => b.state === 'in' || (b.state === 'held' && t(b.holdUntil) > t(now)));
  const usedKg = live.reduce((a, b) => a + b.kg, 0);
  return { usedKg, freeKg: Math.max(0, store.capacityKg - usedKg), share: store.capacityKg ? usedKg / store.capacityKg : 0 };
}

export function holdSpace(store, { id, by, crop, kg, days, at }) {
  const d = Number(days), k = Number(kg);
  if (!(d >= 1 && d <= MAX_SPACE_HOLD_DAYS)) throw new Error(`space is held for 1 to ${MAX_SPACE_HOLD_DAYS} days`);
  if (!(k > 0)) throw new Error('weight must be positive');
  if (k > occupancy(store, at).freeKg) throw new Error('not that much space free');
  const b = { id, by, crop, kg: k, state: 'held', heldAt: at, holdUntil: new Date(t(at) + d * D).toISOString() };
  return { ...store, bookings: [...(store.bookings ?? []), b] };
}

// The crop arrives: weighed at the gate. The weight on the scale is what is stored and charged, not the booking's.
export function checkIn(store, bookingId, { weighedKg, at, sacks }) {
  const b = (store.bookings ?? []).find((x) => x.id === bookingId);
  if (!b) throw new Error('no such booking');
  if (b.state !== 'held') throw new Error(`the booking is ${b.state}`);
  if (t(at) > t(b.holdUntil)) throw new Error('the hold has lapsed; book again');
  const w = Number(weighedKg);
  if (!(w > 0)) throw new Error('weight must be positive');
  const others = occupancy({ ...store, bookings: store.bookings.filter((x) => x.id !== bookingId) }, at).freeKg;
  if (w > others) throw new Error('the crop is heavier than the free space');
  const rentBdt = Math.round(w * store.rentBdtPerKgSeason);
  const receipt = { no: `HR-${store.id}-${String((store.bookings ?? []).filter((x) => x.state !== 'held').length + 1).padStart(4, '0')}`, store: store.id, by: b.by, crop: b.crop, kg: w, sacks: sacks ?? null, rentBdt, at };
  const sealed = { ...receipt, hash: sha256Hex(JSON.stringify(receipt)) };
  const bookings = store.bookings.map((x) => (x.id === bookingId ? { ...x, state: 'in', kg: w, inAt: at, receipt: sealed } : x));
  return { ...store, bookings };
}

export function receiptIntact(r) {
  if (!r?.hash) return false;
  const { hash, ...rest } = r;
  return sha256Hex(JSON.stringify(rest)) === hash;
}

export function checkOut(store, bookingId, { at }) {
  const b = (store.bookings ?? []).find((x) => x.id === bookingId);
  if (!b || b.state !== 'in') throw new Error('nothing checked in under that booking');
  return { ...store, bookings: store.bookings.map((x) => (x.id === bookingId ? { ...x, state: 'out', outAt: at } : x)) };
}

// Stores near a place with room for this much, most free space first.
export function storesWithRoom(stores, { upazila, kg, now }) {
  return stores.filter((s) => !upazila || s.upazila === upazila)
    .map((s) => ({ ...s, ...occupancy(s, now) }))
    .filter((s) => s.freeKg >= Number(kg || 0))
    .sort((a, b) => b.freeKg - a.freeKg);
}
