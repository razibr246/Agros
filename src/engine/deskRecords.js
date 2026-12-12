// FosolSetu (ফসলসেতু) desk records: what a signed-in person keeps on their own trade desk. Pure and tested
// (deskRecords.test.js); the server (api/_trade.js) and the browser both run these checks before saving.
//
// A record is one of the engines' own state objects, owned by one account:
//   pool    a co-op's pooled lot (engine/coop.js): members, grades, prices, costs, fee
//   store   a cold store the owner runs (engine/coldStore.js): capacity, posted rent, bookings and receipts
//   trip    a driver's run (engine/truckPool.js): truck capacity, fare, the lots on it, the delivery job
//   escrow  money held for an order until delivery (engine/payments.js)
//   lot     a lot put up for sale with the bids received and any hold (engine/bids.js)
// Nothing here is invented: a new desk is empty until its owner writes in it. Which kinds a role may keep is
// KIND_ROLES; an account must be active (checked by the office) to save.

export const KINDS = {
  pool: { bn: 'সমিতির লট', en: 'Co-op lot' },
  store: { bn: 'হিমাগার', en: 'Cold store' },
  trip: { bn: 'ট্রাকের ট্রিপ', en: 'Truck trip' },
  escrow: { bn: 'এসক্রো', en: 'Escrow' },
  lot: { bn: 'বিক্রির লট', en: 'Sale lot' },
};

export const KIND_ROLES = {
  pool: ['coop'],
  store: ['coldstore'],
  trip: ['driver'],
  escrow: ['bank', 'buyer', 'coop', 'farmer'],
  lot: ['farmer', 'coop'],
};

export const LIMITS = { bytes: 32 * 1024, depth: 6, array: 300, string: 300, perKind: 200 };

export const canKeep = (role, kind) => !!KIND_ROLES[kind]?.includes(role);

// Generic shape check: plain JSON only, bounded in size, depth, array length and string length; numbers finite.
function shapeProblem(v, depth = 0) {
  if (depth > LIMITS.depth) return 'too deeply nested';
  if (v === null || typeof v === 'boolean') return null;
  if (typeof v === 'number') return Number.isFinite(v) ? null : 'a number is not finite';
  if (typeof v === 'string') return v.length <= LIMITS.string ? null : 'a text is too long';
  if (Array.isArray(v)) {
    if (v.length > LIMITS.array) return 'a list is too long';
    for (const x of v) { const p = shapeProblem(x, depth + 1); if (p) return p; }
    return null;
  }
  if (typeof v === 'object' && Object.getPrototypeOf(v) === Object.prototype) {
    for (const [k, x] of Object.entries(v)) {
      if (k === '__proto__' || k === 'constructor' || k === 'prototype' || k.length > 60) return 'a field name is not allowed';
      const p = shapeProblem(x, depth + 1); if (p) return p;
    }
    return null;
  }
  return 'only plain data can be saved';
}

const pos = (x) => typeof x === 'number' && Number.isFinite(x) && x > 0;
const nonneg = (x) => typeof x === 'number' && Number.isFinite(x) && x >= 0;
const text = (x, min = 1) => typeof x === 'string' && x.trim().length >= min;

// Kind-specific: the fields each engine needs to work on the record.
const CHECKS = {
  pool: (d) => [
    !text(d.name, 2) && 'name',
    !text(d.crop) && 'crop',
    !Array.isArray(d.members) && 'members',
    Array.isArray(d.members) && d.members.some((m) => !text(m?.name) || !pos(m?.kg) || !['A', 'B', 'C'].includes(m?.grade)) && 'members',
    (typeof d.prices !== 'object' || d.prices === null) && 'prices',
    !(nonneg(d.feeShare) && d.feeShare < 0.2) && 'feeShare',
    !Array.isArray(d.costs) && 'costs',
    Array.isArray(d.costs) && d.costs.some((c) => !text(c?.label) || !nonneg(c?.bdt)) && 'costs',
  ],
  store: (d) => [
    !text(d.name, 2) && 'name',
    !pos(d.capacityKg) && 'capacityKg',
    !pos(d.rentBdtPerKgSeason) && 'rentBdtPerKgSeason',
    !Array.isArray(d.bookings) && 'bookings',
  ],
  trip: (d) => [
    !pos(d.capacityKg) && 'capacityKg',
    !pos(d.fareBdt) && 'fareBdt',
    !Array.isArray(d.lots) && 'lots',
    Array.isArray(d.lots) && d.lots.some((l) => !text(l?.id) || !text(l?.to) || !pos(l?.kg)) && 'lots',
  ],
  escrow: (d) => [
    !text(d.orderId) && 'orderId',
    !pos(d.amountBdt) && 'amountBdt',
    !['held', 'disputed', 'released', 'refunded', 'split'].includes(d.state) && 'state',
    !Array.isArray(d.history) && 'history',
  ],
  lot: (d) => [
    !text(d.crop) && 'crop',
    !pos(d.qtyKg) && 'qtyKg',
    !pos(d.askBdtPerKg) && 'askBdtPerKg',
    !['open', 'held', 'sold', 'withdrawn'].includes(d.status) && 'status',
    !Array.isArray(d.bids) && 'bids',
  ],
};

// Returns { ok: true, value } or { ok: false, errors: [field...] }.
export function validateRecord(kind, data) {
  if (!KINDS[kind]) return { ok: false, errors: ['kind'] };
  if (typeof data !== 'object' || data === null || Array.isArray(data)) return { ok: false, errors: ['data'] };
  let bytes;
  try { bytes = new TextEncoder().encode(JSON.stringify(data)).length; } catch { return { ok: false, errors: ['data'] }; }
  if (bytes > LIMITS.bytes) return { ok: false, errors: ['too_large'] };
  const shape = shapeProblem(data);
  if (shape) return { ok: false, errors: ['data'], reason: shape };
  const errors = CHECKS[kind](data).filter(Boolean);
  return errors.length ? { ok: false, errors: [...new Set(errors)] } : { ok: true, value: data };
}

// Record ids are made by the owner's device or the server: kind prefix + time + random, never derived from a person.
export function newRecordId(kind, rand = Math.random) {
  const r = Math.floor(rand() * 36 ** 6).toString(36).padStart(6, '0');
  return `${kind}-${Date.now().toString(36)}-${r}`;
}
export const RECORD_ID = /^(pool|store|trip|escrow|lot)-[a-z0-9]{8,9}-[a-z0-9]{6}$/;

// Money on the owner's own records, for the profile: what is held now, released to the seller, refunded to the buyer.
// Escrow records count their amounts; a sale lot's hold deposit counts while it is held, then by how the hold ended.
export function moneySummary(records = []) {
  const s = { heldBdt: 0, releasedBdt: 0, refundedBdt: 0, depositsHeldBdt: 0, depositsKeptBdt: 0, salesBdt: 0, counts: {} };
  for (const r of records) {
    s.counts[r.kind] = (s.counts[r.kind] ?? 0) + 1;
    const d = r.data ?? {};
    if (r.kind === 'escrow') {
      if (d.state === 'held' || d.state === 'disputed') s.heldBdt += d.amountBdt;
      else if (d.state === 'released') s.releasedBdt += d.amountBdt;
      else if (d.state === 'refunded') s.refundedBdt += d.amountBdt;
      else if (d.state === 'split') { s.releasedBdt += d.releasedBdt ?? 0; s.refundedBdt += d.refundedBdt ?? 0; }
    }
    if (r.kind === 'lot') {
      if (d.status === 'held' && d.hold) s.depositsHeldBdt += d.hold.depositBdt ?? 0;
      if (d.status === 'sold') s.salesBdt += Math.round((d.soldPriceBdtPerKg ?? 0) * (d.soldQtyKg ?? 0));
      if (d.hold?.state === 'lapsed') s.depositsKeptBdt += d.hold.depositBdt ?? 0; // a lapsed hold's deposit is the seller's
    }
  }
  return s;
}
