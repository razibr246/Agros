// Requests between people with an account: a farmer asks a truck, a cold store, a shop, a buyer, a bank or the office;
// the other side answers with yes, no or a price; they write to each other until it is done. Pure and tested
// (connect.test.js); the server (api/_connect.js) keeps the rows and re-checks every rule here.
//
// Rules: only active accounts; a request goes to one named account, never to everyone; a phone number is shown only
// after both sides said yes; a price is what a person typed, and no money moves here; only the side whose turn it is
// may answer. Farmers are not listed for others to find: they post crops on the bazar board (engine/bazar.js) instead.
// The one exception is the office: an officer may write to any account of their own upazila, which they already check.
import { normDigits } from './landIds.js';

const m = (bn, en) => ({ bn, en });
const clean = (v, max) => String(v ?? '').replace(/[\u0000-\u001f\u007f<>]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);
const isDay = (v) => /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(`${v}T00:00:00Z`)) && new Date(`${v}T00:00:00Z`).toISOString().slice(0, 10) === v;

export const FIELDS = {
  goods: { ...m('কী জিনিস', 'What it is'), type: 'text', read: (v) => clean(v, 80), ok: (v) => [...v].length >= 2 },
  weightKg: { ...m('ওজন (কেজি)', 'Weight (kg)'), type: 'number', read: (v) => Number(normDigits(v)), ok: (v) => v > 0 && v <= 500000 },
  qty: { ...m('কতটুকু লাগবে', 'How much'), type: 'text', read: (v) => clean(v, 60), ok: (v) => v.length >= 1 },
  pickup: { ...m('কোথা থেকে', 'From where'), type: 'text', read: (v) => clean(v, 120), ok: (v) => [...v].length >= 2 },
  drop: { ...m('কোথায় যাবে', 'To where'), type: 'text', read: (v) => clean(v, 120), ok: (v) => [...v].length >= 2 },
  date: { ...m('কোন দিন', 'Which day'), type: 'date', read: (v) => normDigits(clean(v, 10)), ok: (v, today) => isDay(v) && v >= today },
  days: { ...m('কত দিন রাখবেন', 'For how many days'), type: 'number', read: (v) => Number(normDigits(v)), ok: (v) => Number.isInteger(v) && v > 0 && v <= 400 },
  amountBdt: { ...m('কত টাকা (৳)', 'How much (৳)'), type: 'number', read: (v) => Number(normDigits(v)), ok: (v) => v >= 500 && v <= 100000000 },
  text: { ...m('কী দরকার, লিখুন', 'What you need'), type: 'long', read: (v) => clean(v, 500), ok: (v) => [...v].length >= 5 },
};
const EVERYONE = ['farmer', 'buyer', 'seller', 'coldstore', 'driver', 'bank'];
// price: the receiver may answer with a price instead of a plain yes.
export const KINDS = {
  truck: { ...m('ট্রাক চাই', 'I need a truck'), to: 'driver', from: ['farmer', 'buyer', 'seller', 'coldstore'], fields: ['goods', 'weightKg', 'pickup', 'drop', 'date'], price: m('ভাড়া (৳)', 'Fare (৳)') },
  storage: { ...m('হিমাগারে রাখতে চাই', 'I need cold storage'), to: 'coldstore', from: ['farmer', 'buyer', 'seller'], fields: ['goods', 'weightKg', 'date', 'days'], price: m('ভাড়া (৳)', 'Rent (৳)') },
  crop: { ...m('ফসল বেচতে চাই', 'I have a crop to sell'), to: 'buyer', from: ['farmer', 'coldstore'], fields: ['goods', 'weightKg', 'date'], price: m('মোট দাম (৳)', 'Total price (৳)') },
  supply: { ...m('দোকান থেকে জিনিস চাই', 'I need something from a shop'), to: 'seller', from: ['farmer', 'buyer', 'coldstore'], fields: ['goods', 'qty', 'date'], price: m('মোট দাম (৳)', 'Total price (৳)') },
  loan: { ...m('ঋণের কথা বলতে চাই', 'I want to ask about a loan'), to: 'bank', from: ['farmer', 'buyer', 'seller', 'coldstore', 'driver'], fields: ['amountBdt', 'text'], price: null },
  help: { ...m('কৃষি অফিসের সাহায্য চাই', 'I need the agriculture office'), to: 'officer', from: EVERYONE, fields: ['text'], price: null },
  notice: { ...m('কাউকে লিখতে চাই', 'Write to someone'), to: EVERYONE, from: ['officer'], fields: ['text'], price: null, sameUpazila: true, ask: m('আপনার কথা লিখুন', 'Your message'), agreed: m('পড়ে বুঝেছেন', 'Read and understood') },
};
export const receivers = (k) => [KINDS[k]?.to ?? []].flat();
export const kindsFor = (role) => Object.keys(KINDS).filter((k) => KINDS[k].from.includes(role));

export const STATUS = {
  sent: m('উত্তরের অপেক্ষায়', 'Waiting for an answer'), offered: m('দর এসেছে', 'A price was offered'), accepted: m('দুজনেই রাজি', 'Both agreed'),
  declined: m('রাজি নন', 'Declined'), cancelled: m('বাতিল', 'Cancelled'), done: m('কাজ শেষ', 'Done'),
};
export const statusOf = (r) => (r.status === 'accepted' && KINDS[r.kind]?.agreed) || STATUS[r.status];
export const OPEN = new Set(['sent', 'offered', 'accepted']);
export const LIMITS = { openOut: 20, openOutOffice: 300, sameReceiver: 3, message: 500, messages: 200 };

export function validateRequest(input = {}, { fromRole, today }) {
  const k = Object.hasOwn(KINDS, input.kind) ? KINDS[input.kind] : null;
  if (!k || !k.from.includes(fromRole)) return { ok: false, errors: { kind: 'kind' } };
  const errors = {}, details = {};
  for (const f of k.fields) {
    const v = FIELDS[f].read(input.details?.[f]);
    if (FIELDS[f].ok(v, today)) details[f] = v; else errors[f] = f;
  }
  return { ok: !Object.keys(errors).length, errors, value: { kind: input.kind, details } };
}

/** Which side of the request this account is on: 'from', 'to' or null. */
export const sideOf = (r, id) => (r.fromId === id ? 'from' : r.toId === id ? 'to' : null);
// What each side may do now. The page draws its buttons from this and the server refuses anything else.
export function actionsFor(r, side) {
  if (side === 'to' && r.status === 'sent') return KINDS[r.kind].price ? ['offer', 'decline'] : ['accept', 'decline'];
  if (side === 'to' && r.status === 'offered') return ['offer', 'decline'];
  if (side === 'from' && r.status === 'offered') return ['accept', 'decline', 'cancel'];
  if (side === 'from' && r.status === 'sent') return ['cancel'];
  if (side === 'from' && r.status === 'accepted') return ['done', 'cancel'];
  if (side === 'to' && r.status === 'accepted') return ['cancel'];
  return [];
}
const NEXT = { offer: 'offered', accept: 'accepted', decline: 'declined', cancel: 'cancelled', done: 'done' };
/** One answer. Returns { error } or the patch to save. The sender accepts the exact price they saw (`seenPrice`). */
export function answer(r, side, action, { priceBdt, seenPrice } = {}) {
  if (!actionsFor(r, side).includes(action)) return { error: 'E_STATE' };
  if (action === 'offer') {
    const p = Number(normDigits(priceBdt));
    if (!Number.isInteger(p) || p < 1 || p > 1e9) return { error: 'E_PRICE' };
    return { patch: { status: 'offered', priceBdt: p } };
  }
  if (action === 'accept' && r.status === 'offered' && Number(seenPrice) !== r.priceBdt) return { error: 'E_PRICE_CHANGED' };
  return { patch: { status: NEXT[action] } };
}
export const canWrite = (r) => OPEN.has(r.status);
export const readMessage = (v) => { const t = clean(v, LIMITS.message); return t.length ? t : null; };
/** What can follow an agreement: goods that were sold or are to be stored need a truck. Returns the next request, filled in as far as it is known. */
export function nextAsk(r, role) {
  if (!['crop', 'storage', 'supply'].includes(r.kind) || !['accepted', 'done'].includes(r.status) || !kindsFor(role).includes('truck')) return null;
  const { goods, weightKg, date } = r.details ?? {};
  return { kind: 'truck', details: { ...(goods && { goods }), ...(weightKg && { weightKg: String(weightKg) }), ...(date && { date }) } };
}
/** The other person's number, only once both have agreed. */
export const phoneFor = (r, phone) => (['accepted', 'done'].includes(r.status) ? phone ?? null : null);
