// "Sell my crop" (/farmer/sell): what a farmer's harvest is worth and when it usually sells best, from published
// figures only. Pure and tested (sellCrop.test.js).
//   price  farm-gate price per kg, from data/market/crop_economics.json (DAM growers' price or the government
//          procurement price; each with its year and source) [RECORD]
//   cost   the full cost of growing one kg, same file (each with its year and source) [RECORD]
//   season DAM's monthly national prices 2008-2023 as an index (1 = the crop's usual month), from
//          data/market/price_seasons.json [RECORD]; what a later month is worth is that pattern, never a forecast.
// Nothing here sets a price: the farmer chooses it. The app suggests a starting ask and says where a price would sell
// below the cost of growing.
import ECON from '../data/market/crop_economics.json' with { type: 'json' };
import SEASONS from '../data/market/price_seasons.json' with { type: 'json' };
import { MAUND_KG } from './crops.js';
import { STORABLE } from './glut.js';
import { sha256Hex } from './ledgers.js';

export const SELL_CROPS = Object.keys(ECON.crops).filter((id) => SEASONS.crops[id]);
// Holding back is worth saying only when the usual price rise beats storage and interest; the same 5% as glut.js.
export const HOLD_MIN_GAIN = 0.05;
export const HOLD_MONTHS = 4;

export const toKg = (qty, unit) => (unit === 'maund' ? Number(qty) * MAUND_KG : Number(qty));

// The crop's published farm-gate price and cost, with their sources.
export function cropMoney(cropId) {
  const e = ECON.crops[cropId];
  if (!e) return null;
  return {
    priceKg: e.price.tk, priceYear: e.price.year, priceWhat: e.price.what, priceUrl: e.price.url,
    costKg: e.cost.tk, costYear: e.cost.year ?? null, costWhat: e.cost.what, costUrl: e.cost.url,
    marginKg: Math.round((e.price.tk - e.cost.tk) * 100) / 100,
  };
}

// month: 1-12. The usual price this month against the crop's usual month, and the best of the next HOLD_MONTHS months
// for a crop that keeps (tomato does not).
export function sellTiming(cropId, month) {
  const c = SEASONS.crops[cropId];
  if (!c) return null;
  const idx = c.index;
  const now = idx[month - 1];
  const later = Array.from({ length: HOLD_MONTHS }, (_, k) => ((month - 1 + k + 1) % 12) + 1).filter((m) => idx[m - 1] != null);
  const best = later.length ? later.reduce((a, m) => (idx[m - 1] > idx[a - 1] ? m : a), later[0]) : null;
  const known = idx.map((v, i) => [i + 1, v]).filter(([, v]) => v != null);
  const peak = known.reduce((a, b) => (b[1] > a[1] ? b : a));
  const low = known.reduce((a, b) => (b[1] < a[1] ? b : a));
  const storable = STORABLE.has(cropId);
  let advice = 'sell_now';
  let gain = null;
  if (now == null) advice = 'no_record';
  else if (storable && best != null && idx[best - 1] >= (1 + HOLD_MIN_GAIN) * now) { advice = 'hold'; gain = idx[best - 1] / now - 1; }
  else if (!storable) advice = 'sell_fresh';
  return {
    month, nowIndex: now ?? null, vsUsual: now != null ? now - 1 : null, bestMonth: best, bestIndex: best != null ? idx[best - 1] : null,
    peakMonth: peak[0], lowMonth: low[0], storable, advice, gain, index: idx, priceType: c.priceType,
    years: [Math.min(...Object.keys(c.years).map(Number)), Math.max(...Object.keys(c.years).map(Number))],
  };
}

// The whole sale: qty in kg or maund, the farmer's own asking price per kg (or the published price when none).
export function saleSums(cropId, { qty, unit = 'kg', askKg } = {}) {
  const m = cropMoney(cropId);
  const kg = toKg(qty, unit);
  if (!m || !(kg > 0)) return null;
  const price = Number(askKg) > 0 ? Number(askKg) : m.priceKg;
  const gross = Math.round(kg * price);
  const cost = Math.round(kg * m.costKg);
  return {
    kg: Math.round(kg * 10) / 10, maund: Math.round((kg / MAUND_KG) * 10) / 10, priceKg: price, gross, cost, profit: gross - cost,
    belowCost: price < m.costKg, vsPublished: price / m.priceKg - 1,
  };
}

// The suggested starting ask: the published farm-gate price moved by this month's usual seasonal swing, never below
// the cost of growing. It is a starting point for the farmer, rounded to 50 paisa.
export function suggestAsk(cropId, month) {
  const m = cropMoney(cropId);
  const t = sellTiming(cropId, month);
  if (!m) return null;
  const k = t?.nowIndex ?? 1;
  const v = Math.max(m.costKg, m.priceKg * k);
  return Math.round(v * 2) / 2;
}

// A plain message to send to buyers by SMS or WhatsApp; no phone number is put in (the farmer adds it).
export function saleMessage({ cropName, kg, priceKg, readyOn, place }, lang = 'bn') {
  const maund = Math.round((kg / MAUND_KG) * 10) / 10;
  if (lang === 'bn') {
    const d = (x) => String(x).replace(/[0-9]/g, (c) => '০১২৩৪৫৬৭৮৯'[c]);
    return [`বিক্রি হবে: ${cropName}`, `পরিমাণ: ${d(kg)} কেজি (প্রায় ${d(maund)} মণ)`, `দাম: ৳${d(priceKg)}/কেজি (আলোচনা সাপেক্ষে)`, readyOn ? `প্রস্তুত: ${d(readyOn)}` : null, place ? `জায়গা: ${place}` : null].filter(Boolean).join('\n');
  }
  return [`For sale: ${cropName}`, `Quantity: ${kg} kg (about ${maund} maund)`, `Price: Tk ${priceKg}/kg (open to offers)`, readyOn ? `Ready: ${readyOn}` : null, place ? `Place: ${place}` : null].filter(Boolean).join('\n');
}

// A buyer's offer, checked against the farmer's costs and ask. Every number here is the farmer's own or published;
// the counter-offer is the midpoint between the offer and the ask, never below the cost of growing. The farmer decides.
export function checkOffer(cropId, { offerKg, offerQtyKg, askKg }) {
  const m = cropMoney(cropId);
  const p = Number(offerKg), q = Number(offerQtyKg), a = Number(askKg);
  if (!m || !(p > 0)) return null;
  const verdict = p < m.costKg ? 'below_cost' : a > 0 && p >= a ? 'meets_ask' : p >= m.priceKg ? 'fair' : 'low';
  const counter = verdict === 'meets_ask' || !(a > 0) ? null : Math.ceil(Math.max(m.costKg, (p + a) / 2) * 2) / 2;
  return {
    verdict, counter,
    vsCost: p / m.costKg - 1, vsPublished: p / m.priceKg - 1, vsAsk: a > 0 ? p / a - 1 : null,
    total: q > 0 ? Math.round(p * q) : null, profit: q > 0 ? Math.round((p - m.costKg) * q) : null,
  };
}

// Sell now, or keep it and sell in a later month? The price later is today's price moved by the usual monthly pattern
// (DAM 2008-2023, never a forecast); storage, interest and loss in store are the farmer's own figures.
//   storeKgMonth  Tk per kg per month to store (gola, warehouse or cold store)
//   interestYear  yearly interest on money the farmer is waiting for (e.g. 0.12 for 12%)
//   lossShare     share of the crop lost in store over the whole wait (drying, rats, rot), e.g. 0.02
export function holdVsSell(cropId, { month, toMonth, priceKg, kg, storeKgMonth = 0, interestYear = 0, lossShare = 0 }) {
  const t = sellTiming(cropId, month);
  const idx = t?.index;
  const p = Number(priceKg), w = Number(kg);
  if (!t || !t.storable || !idx || idx[month - 1] == null || idx[toMonth - 1] == null || !(p > 0) || !(w > 0)) return null;
  const months = ((toMonth - month + 12) % 12) || 12;
  const later = p * (idx[toMonth - 1] / idx[month - 1]);
  const nowTk = p * w;
  const keptKg = w * (1 - Math.max(0, Math.min(1, Number(lossShare) || 0)));
  const laterTk = later * keptKg;
  const storeTk = (Number(storeKgMonth) || 0) * w * months;
  const interestTk = nowTk * (Number(interestYear) || 0) * (months / 12);
  const net = laterTk - storeTk - interestTk - nowTk;
  return {
    months, laterKg: Math.round(later * 100) / 100, nowTk: Math.round(nowTk), laterTk: Math.round(laterTk),
    storeTk: Math.round(storeTk), interestTk: Math.round(interestTk), lossKg: Math.round((w - keptKg) * 10) / 10,
    net: Math.round(net), better: net > 0 ? 'hold' : 'sell_now',
    // the storage cost per kg per month at which holding stops paying
    breakEvenStoreKgMonth: Math.max(0, Math.round(((laterTk - interestTk - nowTk) / (w * months)) * 100) / 100),
  };
}

// The farmer's own sales record: posts marked sold with the price actually got. Totals, profit against the published
// cost of growing, and the average price got against the published farm-gate price, all from the farmer's entries.
export function salesSummary(list = []) {
  const sold = list.filter((x) => x.sold && Number(x.sold.priceKg) > 0 && Number(x.sold.kg) > 0);
  let kg = 0, income = 0, cost = 0, published = 0;
  for (const x of sold) {
    const m = cropMoney(x.crop);
    const k = Number(x.sold.kg), p = Number(x.sold.priceKg);
    kg += k; income += k * p;
    if (m) { cost += k * m.costKg; published += k * m.priceKg; }
  }
  return {
    posts: list.length, open: list.length - sold.length, sold: sold.length,
    kg: Math.round(kg), income: Math.round(income), profit: Math.round(income - cost),
    avgKg: kg ? Math.round((income / kg) * 100) / 100 : null,
    vsPublished: published ? income / published - 1 : null,
  };
}

// What the page says aloud (Listen button): the same numbers as on screen, in short sentences.
export function spokenSummary({ cropName, kg, priceKg, gross, profit, advice }, lang = 'bn') {
  if (lang === 'bn') {
    const d = (x) => String(x).replace(/[0-9]/g, (c) => '০১২৩৪৫৬৭৮৯'[c]); // a Bangla voice reads Bangla digits
    return [`${cropName}, ${d(kg)} কেজি।`, `কেজি ${d(priceKg)} টাকা দরে মোট ${d(gross)} টাকা।`, profit >= 0 ? `খরচ বাদে লাভ ${d(profit)} টাকা।` : `খরচ বাদে লোকসান ${d(-profit)} টাকা।`, advice].filter(Boolean).join(' ');
  }
  return [`${cropName}, ${kg} kilograms.`, `At ${priceKg} taka a kilo, ${gross} taka in all.`, profit >= 0 ? `After costs, a profit of ${profit} taka.` : `After costs, a loss of ${-profit} taka.`, advice].filter(Boolean).join(' ');
}

// A sale receipt (বিক্রির রসিদ) for buyer and farmer, sealed with SHA-256 over its own lines, like the cold-store
// receipts: if anyone changes a number later, receiptOk() says so. It records what the two agreed; it is not a tax
// document and the app does not move money.
const RECEIPT_FIELDS = ['no', 'at', 'farmer', 'buyer', 'crop', 'kg', 'priceKg', 'totalBdt', 'place'];
const sealOf = (r) => sha256Hex(RECEIPT_FIELDS.map((k) => `${k}=${r[k] ?? ''}`).join('\n'));
export function saleReceipt({ id, at, farmer, buyer, crop, kg, priceKg, place }) {
  const k = Number(kg), p = Number(priceKg);
  if (!(k > 0) || !(p > 0) || !String(farmer ?? '').trim() || !String(crop ?? '').trim()) throw new Error('a receipt needs the farmer, the crop, the kg and the price');
  const r = { no: `SR-${String(id).replace(/[^A-Za-z0-9]/g, '').slice(-8).toUpperCase()}`, at, farmer: String(farmer).trim(), buyer: String(buyer ?? '').trim(), crop: String(crop).trim(), kg: k, priceKg: p, totalBdt: Math.round(k * p), place: String(place ?? '').trim() };
  return { ...r, hash: sealOf(r) };
}
export const receiptOk = (r) => Boolean(r?.hash) && sealOf(r) === r.hash;
