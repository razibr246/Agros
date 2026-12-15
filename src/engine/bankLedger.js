// The money that moves around a harvest, for a partner bank and the upazila office: truck fares held and released in
// escrow, cold store rent on the gate receipts, and loans a bank gives against a cold store receipt. Pure and tested
// (bankLedger.test.js).
//
// Nothing here is a bank's real book. Truck fares are the escrow demo (engine/payments.js, no money moves); rent is
// what the store's receipts say is due; a loan's value and amount are what the bank officer types (OWN). The ledger
// only adds these up by place, month and kind so the office can see the flow, marked DEMO until a bank joins.
import { receiptIntact } from './coldStore.js';

export const KINDS = {
  truck_fare: { bn: 'ট্রাক ভাড়া (এসক্রো)', en: 'Truck fare (escrow)' },
  store_rent: { bn: 'হিমাগার ভাড়া', en: 'Cold store rent' },
  loan: { bn: 'হিমাগার রসিদে ঋণ', en: 'Loan on a store receipt' },
};

const month = (iso) => String(iso ?? '').slice(0, 7);

// One flat list of money events from the records the app keeps.
// bookings: truck bookings (engine/truckBooking.js); stores: himagar stores (engine/himagar.js); loans: below.
export function ledgerEvents({ bookings = [], stores = [], loans = [] } = {}) {
  const out = [];
  for (const b of bookings) {
    if (!b.escrow) continue;
    out.push({ kind: 'truck_fare', id: b.id, upazila: b.from?.upazila, union: b.from?.union, at: b.escrow.heldAt, month: month(b.escrow.heldAt), amountBdt: b.escrow.amountBdt, state: b.escrow.state, rail: b.escrow.payRail, sample: !!b.sample });
  }
  for (const s of stores) {
    for (const k of s.bookings ?? []) {
      if (!k.receipt) continue;
      out.push({ kind: 'store_rent', id: k.receipt.no, upazila: s.upazila, union: s.union, at: k.receipt.at, month: month(k.receipt.at), amountBdt: k.receipt.rentBdt, state: 'due', sample: !!s.sample });
    }
  }
  for (const l of loans) {
    out.push({ kind: 'loan', id: l.id, upazila: l.upazila, union: l.union, at: l.at, month: month(l.at), amountBdt: l.amountBdt, state: l.state, sample: !!l.sample });
  }
  return out.sort((a, b) => String(b.at).localeCompare(String(a.at)));
}

// Totals for an area: by kind, by state, by union, by month; counts and taka.
export function ledgerSummary(events, { upazila, union } = {}) {
  const ev = events.filter((e) => (!upazila || e.upazila === upazila) && (!union || e.union === union));
  const add = (m, k, e) => { const r = m[k] ?? (m[k] = { count: 0, bdt: 0 }); r.count += 1; r.bdt += e.amountBdt; };
  const byKind = {}, byState = {}, byUnion = {}, byMonth = {}, byUpazila = {};
  for (const e of ev) { add(byKind, e.kind, e); add(byState, `${e.kind}:${e.state}`, e); add(byUnion, e.union ?? '—', e); add(byMonth, e.month, e); add(byUpazila, e.upazila ?? '—', e); }
  const sum = (pred) => ev.filter(pred).reduce((a, e) => a + e.amountBdt, 0);
  return {
    count: ev.length,
    totalBdt: sum(() => true),
    heldBdt: sum((e) => e.kind === 'truck_fare' && (e.state === 'held' || e.state === 'disputed')),
    releasedBdt: sum((e) => e.kind === 'truck_fare' && e.state === 'released'),
    disputedBdt: sum((e) => e.state === 'disputed'),
    rentDueBdt: sum((e) => e.kind === 'store_rent'),
    loansOutBdt: sum((e) => e.kind === 'loan' && (e.state === 'disbursed')),
    loansAskedBdt: sum((e) => e.kind === 'loan' && e.state === 'requested'),
    byKind, byState, byUnion, byMonth, byUpazila,
    months: Object.keys(byMonth).sort(),
  };
}

// ---- Loans on a cold store receipt (warehouse-receipt finance) ----------------------------------------------------
// requested -> approved | declined; approved -> disbursed -> repaid. The receipt must be intact (its hash) and the
// lot still in the store when the loan is asked for and when it is paid out.
export const LOAN_STEPS = { approve: ['requested', 'approved'], decline: ['requested', 'declined'], disburse: ['approved', 'disbursed'], repay: ['disbursed', 'repaid'] };

export function requestLoan({ id, farmer, store, bookingId, amountBdt, at }) {
  const k = (store.bookings ?? []).find((x) => x.id === bookingId);
  if (!k || k.state !== 'in') throw new Error('the lot must be in the store');
  if (!receiptIntact(k.receipt)) throw new Error('the receipt does not match its hash');
  const a = Math.round(Number(amountBdt));
  if (!(a > 0)) throw new Error('the amount must be positive');
  return { id, farmer, storeId: store.id, storeName: store.name, upazila: store.upazila, union: store.union, bookingId, receiptNo: k.receipt.no, receiptHash: k.receipt.hash, crop: k.crop, kg: k.kg, amountBdt: a, state: 'requested', at, valueBdt: null, history: [{ at, to: 'requested' }] };
}

// The bank officer decides. Approve needs the value the bank puts on the crop (its own price × weight) and the
// amount must not be more than that value.
export function moveLoan(loan, action, { at, by, valueBdt, note = '', store } = {}) {
  const step = LOAN_STEPS[action];
  if (!step) throw new Error('unknown action');
  if (loan.state !== step[0]) throw new Error(`the loan is ${loan.state}, not ${step[0]}`);
  if (!by) throw new Error('say who decided');
  const extra = {};
  if (action === 'approve') {
    const v = Math.round(Number(valueBdt));
    if (!(v > 0)) throw new Error('put a value on the crop');
    if (loan.amountBdt > v) throw new Error('the loan is more than the crop is worth');
    extra.valueBdt = v;
  }
  if (action === 'decline' && String(note).trim().length < 5) throw new Error('say why');
  if (action === 'disburse' && store) {
    const k = (store.bookings ?? []).find((x) => x.id === loan.bookingId);
    if (!k || k.state !== 'in') throw new Error('the lot is no longer in the store');
  }
  return { ...loan, ...extra, state: step[1], history: [...loan.history, { at, to: step[1], by, ...(note ? { note: String(note).trim() } : {}) }] };
}
