// How money moves for a crop sale, and which way suits a payment. Pure and tested (payments.test.js).
//
// Every rule here is either sourced (RAIL_FACTS, with the page and the day it was checked) or left to the provider:
// fees and per-transaction limits of wallets and of NPSB change and differ by bank, and the sources disagree, so the app
// never states them; it says "your bank or wallet sets the limit". Payments in the app are a SANDBOX until a merchant
// account exists (bKash/Nagad payment gateway, SSLCommerz, a bank's API): nothing here moves real money, and every
// screen that uses it carries the DEMO mark.
//
// Escrow, the Agros way: the buyer's money is held when the order is placed, and released to the farmer (or the
// co-op, which splits it, engine/coop.js) only when the delivery code is entered, or by the upazila office after a
// dispute (engine/bids.js). The release goes by the rail the farmer chose to be paid by.

export const CHECKED = '2026-12-11';

export const RAIL_FACTS = {
  rtgs: {
    minBdt: 100000,
    source: 'https://www.bb.org.bd/en/financialsystems/paysystems',
    note: { en: 'Bangladesh Bank: RTGS minimum is Tk 1,00,000 a transaction (no minimum for government payments).', bn: 'বাংলাদেশ ব্যাংক: আরটিজিএস-এ প্রতি লেনদেন কমপক্ষে ১,০০,০০০ টাকা (সরকারি লেনদেনে সীমা নেই)।' },
  },
  beftn: {
    source: 'https://www.bb.org.bd/en/financialsystems/paysystems',
    note: { en: 'BEFTN settles in batches on working days.', bn: 'বিইএফটিএন কর্মদিবসে দফায় দফায় নিষ্পত্তি হয়।' },
  },
};

// The ways to pay or be paid. kind: wallet (mobile financial service), bank (interbank rail), gateway (card / any
// method through a payment gateway). speed: instant | batch | realtime-gross.
export const RAILS = {
  bkash: { kind: 'wallet', speed: 'instant', bn: 'বিকাশ', en: 'bKash', needs: 'wallet' },
  nagad: { kind: 'wallet', speed: 'instant', bn: 'নগদ', en: 'Nagad', needs: 'wallet' },
  rocket: { kind: 'wallet', speed: 'instant', bn: 'রকেট', en: 'Rocket', needs: 'wallet' },
  upay: { kind: 'wallet', speed: 'instant', bn: 'উপায়', en: 'Upay', needs: 'wallet' },
  npsb: { kind: 'bank', speed: 'instant', bn: 'এনপিএসবি (তাৎক্ষণিক ব্যাংক)', en: 'NPSB (instant bank transfer)', needs: 'bank' },
  beftn: { kind: 'bank', speed: 'batch', bn: 'বিইএফটিএন (ব্যাংক, কর্মদিবসে)', en: 'BEFTN (bank, working-day batches)', needs: 'bank' },
  rtgs: { kind: 'bank', speed: 'realtime-gross', bn: 'আরটিজিএস (বড় অঙ্ক)', en: 'RTGS (large amounts)', needs: 'bank', minBdt: RAIL_FACTS.rtgs.minBdt },
  card: { kind: 'gateway', speed: 'instant', bn: 'কার্ড / গেটওয়ে', en: 'Card / payment gateway', needs: 'card' },
};

// Can this rail carry this amount at all? Only the sourced RTGS floor is enforced; other limits are the provider's.
export function railAllows(rail, amountBdt) {
  const r = RAILS[rail];
  if (!r) return { ok: false, why: 'unknown' };
  const a = Number(amountBdt);
  if (!(a > 0) || !Number.isFinite(a)) return { ok: false, why: 'amount' };
  if (r.minBdt && a < r.minBdt) return { ok: false, why: 'below_min', min: r.minBdt };
  return { ok: true };
}

// Suggest rails for a payment, best first, with the reason for each. has: what the payer or payee holds
// ({ wallet: ['bkash'], bank: true, card: false }). urgent: must arrive today.
export function suggestRails(amountBdt, { has = {}, urgent = false } = {}) {
  const a = Number(amountBdt);
  const out = [];
  const add = (rail, why) => { if (railAllows(rail, a).ok) out.push({ rail, why }); };
  const wallets = (has.wallet ?? []).filter((w) => RAILS[w]?.kind === 'wallet');
  if (has.bank && a >= RAIL_FACTS.rtgs.minBdt) add('rtgs', { en: 'A large amount: RTGS settles each payment on its own, in real time.', bn: 'বড় অঙ্ক: আরটিজিএস প্রতিটি লেনদেন আলাদা করে সঙ্গে সঙ্গে নিষ্পত্তি করে।' });
  if (has.bank) add('npsb', { en: 'Instant between banks; your bank sets the limit.', bn: 'ব্যাংক থেকে ব্যাংকে সঙ্গে সঙ্গে; সীমা আপনার ব্যাংক ঠিক করে।' });
  for (const w of wallets) add(w, { en: 'Straight to the mobile wallet; the wallet sets the limit.', bn: 'সরাসরি মোবাইল ওয়ালেটে; সীমা ওয়ালেট ঠিক করে।' });
  if (has.bank && !urgent) add('beftn', { en: 'Bank batch on working days; fine when it need not arrive today.', bn: 'কর্মদিবসে ব্যাংকের দফায়; আজই না পৌঁছালেও চলে এমন হলে।' });
  if (has.card) add('card', { en: 'Card through the payment gateway.', bn: 'পেমেন্ট গেটওয়েতে কার্ড।' });
  return out;
}

// ---- Escrow ---------------------------------------------------------------------------------------------------------
// States: held -> released | refunded | disputed -> (released | refunded | split). Amounts are whole taka.
export const ESCROW_STATES = ['held', 'disputed', 'released', 'refunded', 'split'];

export function holdEscrow({ id, orderId, amountBdt, payRail, at }) {
  const a = Math.round(Number(amountBdt));
  if (!(a > 0)) throw new Error('escrow amount must be positive');
  if (!railAllows(payRail, a).ok) throw new Error(`${payRail} cannot carry ${a}`);
  return { id, orderId, amountBdt: a, payRail, state: 'held', heldAt: at, history: [{ at, to: 'held' }], sandbox: true };
}

// Move an escrow on. release needs the delivery code to have matched (codeOk) unless the office decides a dispute.
export function moveEscrow(e, action, { at, codeOk = false, byOffice = false, farmerShareBdt } = {}) {
  const go = (to, extra = {}) => ({ ...e, ...extra, state: to, history: [...e.history, { at, to, ...(extra.note ? { note: extra.note } : {}) }] });
  if (action === 'release') {
    if (e.state === 'held' && codeOk) return go('released', { releasedBdt: e.amountBdt });
    if (e.state === 'disputed' && byOffice) return go('released', { releasedBdt: e.amountBdt });
    throw new Error(e.state === 'held' ? 'release needs the delivery code' : `cannot release from ${e.state}`);
  }
  if (action === 'dispute') {
    if (e.state !== 'held') throw new Error(`cannot dispute from ${e.state}`);
    return go('disputed');
  }
  if (action === 'refund') {
    if (e.state === 'disputed' && byOffice) return go('refunded', { refundedBdt: e.amountBdt });
    throw new Error('only the upazila office refunds, after a dispute');
  }
  if (action === 'split') {
    if (e.state !== 'disputed' || !byOffice) throw new Error('only the upazila office splits, after a dispute');
    const f = Math.round(Number(farmerShareBdt));
    if (!(f >= 0 && f <= e.amountBdt)) throw new Error('the farmer’s share must be between 0 and the amount held');
    return go('split', { releasedBdt: f, refundedBdt: e.amountBdt - f });
  }
  throw new Error(`unknown escrow action ${action}`);
}
