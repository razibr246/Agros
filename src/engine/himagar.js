// The upazila's cold store (himagar) register: every store, its owner and licence, what it holds by crop and by farmer,
// whether the owner updated it today, and where space or stock runs short. Pure and tested (himagar.test.js).
//
// A store keeps its crop as bookings in engine/coldStore.js (held -> in -> out, a receipt with its hash at the gate):
//   { id, name: {bn, en}, owner: {bn, en}, accountId, sample, upazila, union, loc: [lat, lon], capacityKg, chambers,
//     rentBdtPerKgSeason, licence: { no, expiresOn }, bookings: [], updatedAt }
// Every number here is the owner's own (OWN) or a sum of them (RULE); sample stores carry `sample: true` (DEMO).
// The owner updates the stock at the gate; a store whose last update is older than STALE_HOURS is shown as not updated,
// so an officer never reads yesterday's stock as today's.
import { occupancy, holdSpace, checkIn, checkOut } from './coldStore.js';

export const STALE_HOURS = 24;
export const NEARLY_FULL = 0.9;

// The crops a store can record. Potato is what most Bangladeshi cold stores hold; grain and seed are listed because
// owners also keep them. Ids are stable; names are for the screen.
export const STORE_CROPS = {
  potato: { bn: 'আলু', en: 'Potato' },
  seed_potato: { bn: 'বীজ আলু', en: 'Seed potato' },
  paddy: { bn: 'ধান', en: 'Paddy' },
  rice: { bn: 'চাল', en: 'Rice' },
  maize: { bn: 'ভুট্টা', en: 'Maize' },
  wheat: { bn: 'গম', en: 'Wheat' },
  onion: { bn: 'পেঁয়াজ', en: 'Onion' },
  garlic: { bn: 'রসুন', en: 'Garlic' },
  lentil: { bn: 'মসুর ডাল', en: 'Lentil' },
  mustard: { bn: 'সরিষা', en: 'Mustard' },
  carrot: { bn: 'গাজর', en: 'Carrot' },
  fruit: { bn: 'ফল', en: 'Fruit' },
};

const t = (iso) => Date.parse(iso);
const inside = (store) => (store.bookings ?? []).filter((b) => b.state === 'in');

// A farmer walks in with the crop and it is weighed at once: hold the space for a day and check it in.
export function walkIn(store, { id, by, farmerId = null, crop, kg, sacks = null, at }) {
  if (!STORE_CROPS[crop]) throw new Error('unknown crop');
  const held = holdSpace(store, { id, by, crop, kg, days: 1, at });
  const withFarmer = { ...held, bookings: held.bookings.map((b) => (b.id === id ? { ...b, farmerId } : b)) };
  return { ...checkIn(withFarmer, id, { weighedKg: kg, at, sacks }), updatedAt: at };
}

// Take a lot out (sold or collected by the farmer). Part of a lot can go: the rest stays under a new receipt number.
export function takeOut(store, bookingId, { kg, at }) {
  const b = (store.bookings ?? []).find((x) => x.id === bookingId);
  if (!b || b.state !== 'in') throw new Error('nothing checked in under that booking');
  const k = kg == null ? b.kg : Number(kg);
  if (!(k > 0) || k > b.kg) throw new Error('take out between 1 kg and what is stored');
  if (k === b.kg) return { ...checkOut(store, bookingId, { at }), updatedAt: at };
  const rest = { ...b, id: `${b.id}-r${(store.bookings ?? []).length}`, kg: b.kg - k, splitFrom: b.id };
  const out = { ...b, kg: k, state: 'out', outAt: at };
  return { ...store, bookings: [...store.bookings.map((x) => (x.id === bookingId ? out : x)), rest], updatedAt: at };
}

// The owner says the stock is as recorded today (nothing came or went).
export const confirmToday = (store, at) => ({ ...store, updatedAt: at });

export function stockByCrop(store) {
  const m = {};
  for (const b of inside(store)) m[b.crop] = (m[b.crop] ?? 0) + b.kg;
  return m;
}

// Who has how much in the store: [{ farmerId, by, kg, crops: {crop: kg}, lots }], most first.
export function stockByFarmer(store) {
  const m = new Map();
  for (const b of inside(store)) {
    const k = b.farmerId ?? `name:${b.by}`;
    const r = m.get(k) ?? { farmerId: b.farmerId ?? null, by: b.by, kg: 0, crops: {}, lots: 0 };
    r.kg += b.kg; r.lots += 1; r.crops[b.crop] = (r.crops[b.crop] ?? 0) + b.kg;
    m.set(k, r);
  }
  return [...m.values()].sort((a, b) => b.kg - a.kg);
}

export function staleness(store, now) {
  if (!store.updatedAt) return { hours: null, stale: true };
  const hours = Math.max(0, (t(now) - t(store.updatedAt)) / 3600e3);
  return { hours: Math.round(hours * 10) / 10, stale: hours > STALE_HOURS };
}

export function licenceState(store, now) {
  const e = store.licence?.expiresOn;
  if (!store.licence?.no) return 'missing';
  if (!e) return 'unknown';
  const left = Date.parse(`${e}T23:59:59Z`) - t(now);
  return left < 0 ? 'expired' : left < 30 * 864e5 ? 'expiring' : 'valid';
}

// One store's row for a table or map.
export function storeRow(store, now) {
  const o = occupancy(store, now);
  return { ...store, ...o, byCrop: stockByCrop(store), farmers: stockByFarmer(store).length, stale: staleness(store, now), licenceState: licenceState(store, now), nearlyFull: o.share >= NEARLY_FULL };
}

// The picture for an upazila (and optionally one union): how many stores and owners, space, tonnes by crop and union.
export function areaSummary(stores, { upazila, union } = {}, now) {
  const mine = stores.filter((s) => (!upazila || s.upazila === upazila) && (!union || s.union === union));
  const rows = mine.map((s) => storeRow(s, now));
  const byCrop = {}, byUnion = {};
  for (const r of rows) {
    for (const [c, kg] of Object.entries(r.byCrop)) byCrop[c] = (byCrop[c] ?? 0) + kg;
    const u = byUnion[r.union] ?? (byUnion[r.union] = { union: r.union, stores: 0, capacityKg: 0, usedKg: 0, freeKg: 0 });
    u.stores += 1; u.capacityKg += r.capacityKg; u.usedKg += r.usedKg; u.freeKg += r.freeKg;
  }
  const capacityKg = rows.reduce((a, r) => a + r.capacityKg, 0);
  const usedKg = rows.reduce((a, r) => a + r.usedKg, 0);
  return {
    stores: rows.length,
    owners: new Set(rows.map((r) => r.owner?.en ?? r.owner?.bn ?? r.id)).size,
    capacityKg, usedKg, freeKg: Math.max(0, capacityKg - usedKg), share: capacityKg ? usedKg / capacityKg : 0,
    byCrop, byUnion: Object.values(byUnion).sort((a, b) => b.capacityKg - a.capacityKg),
    stale: rows.filter((r) => r.stale.stale).length,
    nearlyFull: rows.filter((r) => r.nearlyFull).length,
    licenceProblems: rows.filter((r) => r.licenceState === 'expired' || r.licenceState === 'missing').length,
    farmers: new Set(rows.flatMap((r) => stockByFarmer(r).map((f) => f.farmerId ?? f.by))).size,
    rows,
  };
}

// Where it runs short.
//   space: a union where the crop that still has to come in (demandKgByUnion: the officer's own estimate, or held
//          bookings not yet in) is more than the free space of its stores
//   stock: a crop whose stock across the area is under the officer's floor (minStockKg: { crop: kg })
//   full:  a store at or above NEARLY_FULL
export function shortages(stores, { upazila, demandKgByUnion = {}, minStockKg = {} } = {}, now) {
  const sum = areaSummary(stores, { upazila }, now);
  const free = Object.fromEntries(sum.byUnion.map((u) => [u.union, u.freeKg]));
  const space = Object.entries(demandKgByUnion)
    .map(([union, need]) => ({ union, needKg: Number(need) || 0, freeKg: free[union] ?? 0 }))
    .map((x) => ({ ...x, shortKg: Math.max(0, x.needKg - x.freeKg) }))
    .filter((x) => x.shortKg > 0)
    .sort((a, b) => b.shortKg - a.shortKg);
  const stock = Object.entries(minStockKg)
    .map(([crop, floor]) => ({ crop, floorKg: Number(floor) || 0, haveKg: sum.byCrop[crop] ?? 0 }))
    .filter((x) => x.floorKg > 0 && x.haveKg < x.floorKg)
    .map((x) => ({ ...x, shortKg: x.floorKg - x.haveKg }));
  const full = sum.rows.filter((r) => r.nearlyFull).map((r) => ({ id: r.id, name: r.name, share: r.share, freeKg: r.freeKg }));
  return { space, stock, full, any: space.length + stock.length + full.length > 0 };
}

// Every farmer's crop across the stores of an area: [{ farmerId, by, kg, stores: [{id, name, kg}], crops }].
export function farmerHoldings(stores, filter = {}) {
  const m = new Map();
  for (const s of stores.filter((x) => (!filter.upazila || x.upazila === filter.upazila) && (!filter.union || x.union === filter.union))) {
    for (const f of stockByFarmer(s)) {
      const k = f.farmerId ?? `name:${f.by}`;
      const r = m.get(k) ?? { farmerId: f.farmerId, by: f.by, kg: 0, stores: [], crops: {} };
      r.kg += f.kg; r.stores.push({ id: s.id, name: s.name, kg: f.kg });
      for (const [c, kg] of Object.entries(f.crops)) r.crops[c] = (r.crops[c] ?? 0) + kg;
      m.set(k, r);
    }
  }
  return [...m.values()].sort((a, b) => b.kg - a.kg);
}
