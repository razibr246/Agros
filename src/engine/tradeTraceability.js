// Batch-Level Traceability, B2B Trade Invoice Calculator & Direct-vs-Middleman Savings Engine.
// Pure, offline-first, bilingual (Bangla/English). Inspired by AgriHub & Harvestia B2B workflows.

export const DELIVERY_ZONES = [
  { id: 'local', label: { bn: 'স্থানীয় উপজেলা হাব', en: 'Local Upazila Hub' }, fee: 250, freeAt: 50000 },
  { id: 'metro', label: { bn: 'ঢাকা মেট্রো কোল্ড-চেইন হাব', en: 'Dhaka Metro Cold-Chain Hub' }, fee: 450, freeAt: 100000 },
  { id: 'national', label: { bn: 'সারাদেশ করিডোর (কোল্ড ভ্যান)', en: 'Nationwide Cold-Chain Corridor' }, fee: 850, freeAt: 120000 },
];

export const PAYMENT_METHODS = [
  { id: 'bkash', label: { bn: 'বিকাশ / নগদ (Escrow)', en: 'bKash / Nagad (Escrow)' } },
  { id: 'bank', label: { bn: 'ব্যাংক ট্রান্সফার (RTGS/BEFTN)', en: 'Bank Transfer (RTGS/BEFTN)' } },
  { id: 'cod', label: { bn: 'পণ্য পেয়ে নগদ (COD)', en: 'Cash on Delivery (COD)' } },
];

export const TRADE_COUPONS = [
  { code: 'AGROS10', pct: 10, maxOff: 1500, label: { bn: '১০% পাইকারি ছাড় (সর্বোচ্চ ৳১,৫০০)', en: '10% wholesale discount (up to ৳1,500)' } },
  { code: 'FRESH500', flat: 500, minSub: 5000, label: { bn: '৳৫০০ ছাড় (৳৫,০০০+ অর্ডারে)', en: '৳500 off (orders ৳5,000+)' } },
  { code: 'FREESHIP', freeShip: true, label: { bn: 'ফ্রি কোল্ড-চেইন ডেলিভারি', en: 'Free cold-chain delivery' } },
];

export function computeTradeInvoice({ items = [], zoneId = 'metro', couponCode = '', vatRate = 0 } = {}) {
  const cleanItems = (Array.isArray(items) ? items : [])
    .map((it) => ({
      name: it.name || 'Produce lot',
      qtyKg: Math.max(0, Number(it.qtyKg) || 0),
      unitPrice: Math.max(0, Number(it.unitPrice) || 0),
      batchId: it.batchId || '',
    }))
    .filter((it) => it.qtyKg > 0 && it.unitPrice > 0);

  const subtotal = Math.round(cleanItems.reduce((s, it) => s + it.qtyKg * it.unitPrice, 0));
  const zone = DELIVERY_ZONES.find((z) => z.id === zoneId) || DELIVERY_ZONES[1];
  const coupon = TRADE_COUPONS.find((c) => c.code === String(couponCode || '').trim().toUpperCase()) || null;

  let discount = 0;
  let couponApplied = null;
  if (coupon && subtotal > 0) {
    if (coupon.pct) {
      discount = Math.min(coupon.maxOff ?? Infinity, Math.round((subtotal * coupon.pct) / 100));
      couponApplied = coupon.code;
    } else if (coupon.flat && subtotal >= (coupon.minSub ?? 0)) {
      discount = Math.min(subtotal, coupon.flat);
      couponApplied = coupon.code;
    } else if (coupon.freeShip) {
      couponApplied = coupon.code;
    }
  }

  const shippingFee = subtotal === 0 || subtotal >= zone.freeAt || coupon?.freeShip ? 0 : zone.fee;
  const taxable = Math.max(0, subtotal - discount);
  const vat = Math.round((taxable * Math.max(0, Number(vatRate) || 0)) / 100);
  const total = taxable + shippingFee + vat;
  const freeShipRemaining = Math.max(0, zone.freeAt - subtotal);

  return {
    items: cleanItems,
    zone,
    subtotal,
    discount,
    couponApplied,
    shippingFee,
    vat,
    total,
    freeShipRemaining,
  };
}

export function directVsMiddlemanSavings({ qtyKg = 0, farmGatePrice = 0, middlemanMarkupPct = 22 } = {}) {
  const q = Math.max(0, Number(qtyKg) || 0);
  const p = Math.max(0, Number(farmGatePrice) || 0);
  const m = Math.max(0, Math.min(60, Number(middlemanMarkupPct) || 22));
  const directTotal = Math.round(q * p);
  const brokerFee = Math.round(directTotal * (m / 100));
  const traditionalBuyerTotal = directTotal + brokerFee;
  return {
    qtyKg: q,
    directTotal,
    traditionalBuyerTotal,
    brokerFee,
    middlemanMarkupPct: m,
  };
}

export function buildBatchTraceability({ crop = 'Potato', district = 'Godagari', farmerName = 'Sample Farmer', tempC = 4.5, harvestDate = '', shelfDays = 14, organic = false } = {}) {
  const hDate = harvestDate || new Date().toISOString().slice(0, 10);
  const baseMs = Date.parse(hDate);
  const bestBefore = Number.isFinite(baseMs)
    ? new Date(baseMs + shelfDays * 24 * 60 * 60 * 1000).toISOString().slice(0, 10)
    : hDate;
  const code = String(crop).slice(0, 3).toUpperCase().replace(/[^A-Z]/g, 'X');
  const dist = String(district).slice(0, 3).toUpperCase().replace(/[^A-Z]/g, 'B');
  return {
    batchId: `AGR-${hDate.replace(/-/g, '')}-${code}-${dist}`,
    crop,
    district,
    farmerName,
    storageTempC: Number(tempC),
    harvestDate: hDate,
    bestBefore,
    standard: organic ? { bn: 'জৈব (সার্টিফাইড লক্ষ্য)', en: 'Organic standard' } : { bn: 'নিরাপদ কৃষি (GAP)', en: 'Good Agricultural Practice (GAP)' },
  };
}
