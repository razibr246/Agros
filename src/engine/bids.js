// Bids on a harvest lot, price holds, and disputes. Pure and tested (bids.test.js).
//
// The Agros way:
// - A farmer (or co-op) sets an asking price on a lot; buyers bid. The farmer picks the bid, not the app: the app only
//   orders bids by price, then by when they came, and says how each compares with the asking price and with the
//   district's recorded market price when one is given.
// - A buyer may HOLD a lot at an agreed price for a short time (up to MAX_HOLD_H hours) by paying a deposit into
//   escrow; nobody else can take it meanwhile. If the buyer does not complete in time the hold lapses and the deposit
//   goes to the seller (they kept the lot off the market); if the seller withdraws, the deposit comes back.
// - A dispute after delivery goes to the upazila agriculture office of the lot, which hears both sides and decides:
//   release, refund or split (engine/payments.js moveEscrow). Every step is timed so a dispute cannot sit forever.

export const MAX_HOLD_H = 48;
export const DEPOSIT_SHARE = 0.1; // 10% of the held value
export const DISPUTE_WINDOW_H = 48; // after delivery, the buyer has this long to open a dispute
export const OFFICE_DECIDE_DAYS = 7; // the office's own service promise

const H = 3600e3;
const t = (iso) => new Date(iso).getTime();

export function placeBid(lot, { id, buyerId, priceBdtPerKg, qtyKg, at }) {
  if (lot.status !== 'open') throw new Error('the lot is not open for bids');
  const p = Number(priceBdtPerKg), q = Number(qtyKg);
  if (!(p > 0)) throw new Error('price must be positive');
  if (!(q > 0) || q > lot.qtyKg) throw new Error('quantity must be between 0 and the lot');
  if (lot.minQtyKg && q < lot.minQtyKg) throw new Error(`the seller sells at least ${lot.minQtyKg} kg`);
  const bid = { id, buyerId, priceBdtPerKg: p, qtyKg: q, at, state: 'open' };
  return { ...lot, bids: [...(lot.bids ?? []), bid] };
}

// Bids best first: price, then quantity (a bigger buyer takes more of the lot), then who came first.
export function rankBids(lot, { marketBdtPerKg } = {}) {
  return (lot.bids ?? []).filter((b) => b.state === 'open')
    .slice().sort((a, b) => b.priceBdtPerKg - a.priceBdtPerKg || b.qtyKg - a.qtyKg || t(a.at) - t(b.at))
    .map((b) => ({
      ...b,
      vsAsk: lot.askBdtPerKg ? (b.priceBdtPerKg - lot.askBdtPerKg) / lot.askBdtPerKg : null,
      vsMarket: marketBdtPerKg ? (b.priceBdtPerKg - marketBdtPerKg) / marketBdtPerKg : null,
      valueBdt: Math.round(b.priceBdtPerKg * b.qtyKg),
    }));
}

export function acceptBid(lot, bidId, { at } = {}) {
  const b = (lot.bids ?? []).find((x) => x.id === bidId && x.state === 'open');
  if (!b) throw new Error('no open bid with that id');
  if (lot.status !== 'open') throw new Error('the lot is not open');
  const bids = lot.bids.map((x) => (x.id === bidId ? { ...x, state: 'accepted', decidedAt: at } : x.state === 'open' ? { ...x, state: 'declined', decidedAt: at } : x));
  return { ...lot, bids, status: 'sold', soldTo: b.buyerId, soldPriceBdtPerKg: b.priceBdtPerKg, soldQtyKg: b.qtyKg };
}

// ---- Holds ----------------------------------------------------------------------------------------------------------
export function holdLot(lot, { buyerId, priceBdtPerKg, qtyKg, hours, at }) {
  if (lot.status !== 'open') throw new Error('the lot is not open');
  const h = Number(hours);
  if (!(h > 0 && h <= MAX_HOLD_H)) throw new Error(`a hold lasts 1 to ${MAX_HOLD_H} hours`);
  const q = Number(qtyKg ?? lot.qtyKg), p = Number(priceBdtPerKg);
  if (!(p > 0) || !(q > 0) || q > lot.qtyKg) throw new Error('price and quantity must fit the lot');
  const depositBdt = Math.ceil(p * q * DEPOSIT_SHARE);
  const hold = { buyerId, priceBdtPerKg: p, qtyKg: q, depositBdt, from: at, until: new Date(t(at) + h * H).toISOString(), state: 'active' };
  return { ...lot, status: 'held', hold };
}

// Where a hold stands at time `now`: active, or lapsed (deposit to seller).
export function holdState(lot, now) {
  if (lot.status !== 'held' || !lot.hold) return null;
  const left = t(lot.hold.until) - t(now);
  return left > 0 ? { state: 'active', hoursLeft: left / H } : { state: 'lapsed', depositTo: 'seller' };
}

export function endHold(lot, how, { at } = {}) {
  if (lot.status !== 'held') throw new Error('the lot is not held');
  if (how === 'complete') {
    if (t(at) > t(lot.hold.until)) throw new Error('the hold has lapsed');
    return { ...lot, status: 'sold', soldTo: lot.hold.buyerId, soldPriceBdtPerKg: lot.hold.priceBdtPerKg, soldQtyKg: lot.hold.qtyKg, hold: { ...lot.hold, state: 'completed', endedAt: at, depositTo: 'price' } };
  }
  if (how === 'lapse') {
    if (t(at) <= t(lot.hold.until)) throw new Error('the hold has not lapsed yet');
    return { ...lot, status: 'open', hold: { ...lot.hold, state: 'lapsed', endedAt: at, depositTo: 'seller' } };
  }
  if (how === 'seller_withdraw') return { ...lot, status: 'withdrawn', hold: { ...lot.hold, state: 'withdrawn', endedAt: at, depositTo: 'buyer' } };
  throw new Error(`unknown way to end a hold: ${how}`);
}

// ---- Disputes -------------------------------------------------------------------------------------------------------
export const DISPUTE_REASONS = {
  short_weight: { bn: 'ওজনে কম', en: 'Short weight' },
  quality: { bn: 'মান বলা মতো নয়', en: 'Quality not as described' },
  damaged: { bn: 'পথে নষ্ট', en: 'Damaged in transport' },
  not_delivered: { bn: 'পৌঁছায়নি', en: 'Not delivered' },
  not_paid: { bn: 'টাকা পাইনি', en: 'Not paid' },
};

export function openDispute({ id, orderId, upazila, by, reason, claimKg, note, deliveredAt, at }) {
  if (!DISPUTE_REASONS[reason]) throw new Error('unknown reason');
  if (deliveredAt && reason !== 'not_paid' && t(at) - t(deliveredAt) > DISPUTE_WINDOW_H * H) throw new Error(`disputes about the goods are opened within ${DISPUTE_WINDOW_H} hours of delivery`);
  if (!upazila) throw new Error('a dispute belongs to the upazila office of the lot');
  return { id, orderId, upazila, by, reason, claimKg: claimKg ? Number(claimKg) : null, note: String(note ?? '').slice(0, 500), openedAt: at, dueBy: new Date(t(at) + OFFICE_DECIDE_DAYS * 24 * H).toISOString(), state: 'open', evidence: [], decision: null };
}

export function addEvidence(d, { from, kind, text, hash, at }) {
  if (d.state !== 'open') throw new Error('the dispute is closed');
  if (!['photo', 'weighslip', 'note', 'call'].includes(kind)) throw new Error('unknown evidence kind');
  return { ...d, evidence: [...d.evidence, { from, kind, text: String(text ?? '').slice(0, 500), hash: hash ?? null, at }] };
}

// The office decides. outcome: release | refund | split (with farmerShareBdt). The office must give a reason.
export function decideDispute(d, { outcome, farmerShareBdt, reason, officer, at }) {
  if (d.state !== 'open') throw new Error('already decided');
  if (!officer || officer.upazila !== d.upazila) throw new Error('only the upazila office of the lot decides');
  if (!['release', 'refund', 'split'].includes(outcome)) throw new Error('unknown outcome');
  if (String(reason ?? '').trim().length < 10) throw new Error('write the reason both sides will read');
  return { ...d, state: 'decided', decision: { outcome, farmerShareBdt: outcome === 'split' ? Number(farmerShareBdt) : null, reason: String(reason).trim(), officer: officer.id, at, late: t(at) > t(d.dueBy) } };
}
