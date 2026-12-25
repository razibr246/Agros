// Selling and buying fertiliser on Krishi Dokan (pure, tested in fertiliser.test.js). What it holds to:
//   - Urea, TSP, DAP and MoP have a government price: no listing or order may ask the farmer for more.
//   - A shop shows a board with each fertiliser's name, stock and price, and gives a cash memo for every sale with the
//     buyer's name, address and mobile number (the 2026 dealer policy, as reported; see data/support/fertilisers.js).
//   - How much a field needs is the BARC guide's norm for the crop, never a soil test and never Agros's own dose.
import { FERTILISERS, BAG_KG } from '../data/support/fertilisers.js';
import { calculateBarcFrg2024, BARC_FRG_2024_NORMS } from './barcFrg2024.js';

export const fertById = (id) => FERTILISERS.find((f) => f.id === id) ?? null;
const nameOf = (l) => [l?.name?.bn, l?.name?.en, typeof l?.name === 'string' ? l.name : ''].filter(Boolean).join(' ');
/** Which fertiliser a listing is: what the seller picked, but a name that says a priced one ("ইউরিয়া") always wins. */
export function fertOf(l) {
  if (l?.category !== 'fertiliser') return null;
  const picked = fertById(l.fert);
  if (picked?.price) return picked;
  return FERTILISERS.find((f) => f.price && f.words.test(nameOf(l)) && !FERTILISERS.at(-1).words.test(nameOf(l))) ?? picked ?? FERTILISERS.find((f) => f.words.test(nameOf(l))) ?? null;
}
/** Kilos in one unit sold, or null when it cannot be told. */
export const kgPerUnit = (l) => (l?.unit === 'kg' ? 1 : l?.unit === 'bag' ? (Number(l.bagKg) > 0 ? Number(l.bagKg) : null) : null);
/** The most a farmer may be charged for one unit, or null when the government sets no price. */
export function maxPrice(l) {
  const f = fertOf(l), kg = kgPerUnit(l);
  return f?.price && kg ? Math.floor(f.price * kg) : null;
}
export const overPriced = (l) => { const m = maxPrice(l); return m != null && Number(l.price) > m; };

/** What stops a fertiliser listing, as codes the page words. */
export function fertProblems(l, today = null) {
  if (l?.category !== 'fertiliser') return [];
  const p = [];
  if (!fertOf(l)) p.push('NO_FERT');
  if (!['kg', 'bag'].includes(l.unit)) p.push('FERT_UNIT');
  else if (!kgPerUnit(l) || kgPerUnit(l) > 100) p.push('NO_BAG_KG');
  if (overPriced(l)) p.push('OVER_PRICE');
  if (l.expiry && today && l.expiry < today) p.push('EXPIRED');
  return p;
}

/** A listing from the seller's short form: the name and grade come from the list, not from typing. */
export function fertListing({ fert, unit = 'kg', bagKg = BAG_KG, price, stock, grade = '', brand = '', regNo = '', expiry = '', ...rest }) {
  const f = fertById(fert);
  return { ...rest, category: 'fertiliser', fert, name: { bn: f?.bn ?? '', en: f?.en ?? '' }, grade: f?.grade || String(grade).trim(), unit, ...(unit === 'bag' ? { bagKg: Number(bagKg) } : {}),
    price: Number(price), stock: Number(stock), brand: String(brand).trim(), regNo: String(regNo).trim(), expiry: expiry || '' };
}

const NEED = ['urea', 'dap', 'tsp', 'mop', 'gypsum', 'znso4_mono', 'boric_acid'];
export const DOSE_CROPS = Object.entries(BARC_FRG_2024_NORMS).map(([id, c]) => ({ id, bn: c.bn, en: c.en }));
/**
 * What one crop on this land takes over the whole season by the BARC guide: [{ fert, kg, buyKg, cost }], `buyKg` being
 * whole kilos. `cost` is null where there is no government price. null when the land or crop is not known.
 */
export function fertNeed({ crop, areaDec, useDap = true }) {
  if (!BARC_FRG_2024_NORMS[crop] || !(Number(areaDec) > 0) || Number(areaDec) > 5000) return null;
  const c = calculateBarcFrg2024({ cropId: crop, area: Number(areaDec), unit: 'decimal', useDap });
  const rows = NEED.map((id) => ({ fert: fertById(id), kg: c.fertilizersKg[id] })).filter((r) => r.kg > 0)
    .map((r) => { const buyKg = Math.ceil(r.kg); return { ...r, buyKg, cost: r.fert.price ? buyKg * r.fert.price : null }; });
  return { rows, cost: rows.reduce((a, r) => a + (r.cost ?? 0), 0) };
}
/** The best listing for so many kilos: in stock, not over the fixed price, cheapest a kilo; loose kilos before whole bags. */
export function pickListing(listings, fertId, kg) {
  return listings.filter((l) => !l.hidden && fertOf(l)?.id === fertId && kgPerUnit(l) && !overPriced(l) && l.stock * kgPerUnit(l) >= kg)
    .map((l) => ({ listing: l, qty: Math.ceil(kg / kgPerUnit(l)) }))
    .sort((a, b) => a.qty * a.listing.price - b.qty * b.listing.price)[0] ?? null;
}

const latin = (t) => String(t ?? '').replace(/[০-৯]/g, (d) => '০১২৩৪৫৬৭৮৯'.indexOf(d));
/** A Bangladeshi mobile as 01XXXXXXXXX, or null. */
export function cleanMobile(t) { const d = latin(t).replace(/[\s().+-]/g, '').replace(/^88(?=01)/, ''); return /^01[3-9]\d{8}$/.test(d) ? d : null; }
/** What the cash memo still needs from the buyer: [] | 'address' | 'mobile'. */
export const memoGaps = (b) => [...(String(b?.address ?? '').trim().length >= 3 ? [] : ['address']), ...(cleanMobile(b?.mobile) ? [] : ['mobile'])];

const fertLines = (o) => o.items.filter((it) => it.fert);
export const hasFertiliser = (o) => fertLines(o).length > 0;
/** The cash memo of an order with fertiliser in it, or null. */
export function cashMemo(o, seller) {
  if (!o || !hasFertiliser(o)) return null;
  return {
    no: o.id, at: o.log[0].at, delivered: o.status === 'delivered' ? o.log.at(-1).at : null, void: ['cancelled', 'refused'].includes(o.status),
    seller: { name: seller?.name ?? { bn: '', en: '' }, upazila: seller?.upazila ?? null, licence: seller?.licences?.fertiliser?.number ?? null, seen: !!seller?.licences?.fertiliser?.checkedBy, sample: !!seller?.sample },
    buyer: { name: o.buyer.name, address: o.buyer.address ?? '', mobile: o.buyer.mobile ?? '' },
    lines: o.items.map((it) => ({ name: it.name, grade: it.grade ?? '', unit: it.unit, bagKg: it.bagKg ?? null, qty: it.qty, price: it.price, total: it.total, fixedKg: fertById(it.fert)?.price ?? null })),
    subtotal: o.subtotal, fee: o.fee, total: o.total, pay: o.pay,
  };
}
/** The board a shop must show: every fertiliser on sale with its stock in kilos and its price. */
export const signBoard = (listings) => FERTILISERS.flatMap((f) => listings.filter((l) => !l.hidden && fertOf(l)?.id === f.id)
  .map((l) => ({ fert: f, listing: l, stockKg: l.stock * (kgPerUnit(l) ?? 1), max: maxPrice(l) })));

/** The sale register: one row a fertiliser line of every order handed over, newest first, and kilos sold of each. */
export function saleRegister(orders, sellerId) {
  const rows = orders.filter((o) => o.sellerId === sellerId && o.status === 'delivered').flatMap((o) => fertLines(o).map((it) => ({
    at: o.log.at(-1).at, no: o.id, buyer: o.buyer.name, address: o.buyer.address ?? '', mobile: o.buyer.mobile ?? '', fert: it.fert, name: it.name, kg: it.qty * (it.unit === 'bag' ? it.bagKg : 1), total: it.total,
  }))).sort((a, b) => b.at.localeCompare(a.at));
  const kg = {};
  for (const r of rows) kg[r.fert] = (kg[r.fert] ?? 0) + r.kg;
  return { rows, kg };
}
const cell = (v) => { const t = String(v ?? ''); return `"${(/^[=+\-@\t]/.test(t) ? `'${t}` : t).replace(/"/g, '""')}"`; };   // a name must never run as a spreadsheet formula
export const registerCsv = (rows, lang) => [(lang === 'bn' ? ['তারিখ', 'মেমো নম্বর', 'ক্রেতা', 'ঠিকানা', 'মোবাইল', 'সার', 'কেজি', 'টাকা'] : ['Date', 'Memo no.', 'Buyer', 'Address', 'Mobile', 'Fertiliser', 'kg', 'Taka']),
  ...rows.map((r) => [r.at.slice(0, 10), r.no, r.buyer, r.address, r.mobile, r.name[lang], r.kg, r.total])].map((x) => x.map(cell).join(',')).join('\r\n');
/**
 * Where to buy a whole need: the one shop that has the most of it (cheapest when equal), so the farmer pays one delivery;
 * whatever it lacks comes from the best other shop. Returns the rows with `from` = { listing, qty } or null.
 */
export function planPurchase(listings, rows) {
  const by = [...new Set(listings.map((l) => l.sellerId))].map((id) => {
    const got = rows.map((r) => pickListing(listings.filter((l) => l.sellerId === id), r.fert.id, r.buyKg));
    return { got, have: got.filter(Boolean).length, cost: got.reduce((a, g) => a + (g ? g.qty * g.listing.price : 0), 0) };
  }).sort((a, b) => b.have - a.have || a.cost - b.cost)[0];
  return rows.map((r, i) => ({ ...r, from: by?.got[i] ?? pickListing(listings, r.fert.id, r.buyKg) }));
}
