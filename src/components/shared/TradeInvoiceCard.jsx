// Batch-Level Traceability, B2B Trade Invoice & Direct-vs-Middleman Savings Card.
// Inspired by AgriHub & Harvestia; runs 100% offline in browser, bilingual Bangla/English.
import { useMemo, useState } from 'react';
import { Receipt, ShieldCheck, Thermometer, Truck, Sparkles, Printer } from 'lucide-react';
import { useStore } from '../../store';
import {
  DELIVERY_ZONES,
  PAYMENT_METHODS,
  TRADE_COUPONS,
  computeTradeInvoice,
  directVsMiddlemanSavings,
  buildBatchTraceability,
} from '../../engine/tradeTraceability';
import { num } from '../../engine/dates';

export default function TradeInvoiceCard({ defaultCrop = 'Potato', defaultPrice = 32, defaultQty = 200, roleBadge }) {
  const { s, T, L, upazila } = useStore();
  const lang = s.lang;

  const [qtyKg, setQtyKg] = useState(defaultQty);
  const [unitPrice, setUnitPrice] = useState(defaultPrice);
  const [zoneId, setZoneId] = useState('metro');
  const [couponCode, setCouponCode] = useState('AGROS10');
  const [payId, setPayId] = useState('bkash');
  const [organic, setOrganic] = useState(false);

  const trace = useMemo(
    () => buildBatchTraceability({ crop: defaultCrop, district: upazila?.name?.en || 'Godagari', tempC: 4.5, shelfDays: 14, organic }),
    [defaultCrop, upazila?.name?.en, organic],
  );

  const inv = useMemo(
    () => computeTradeInvoice({ items: [{ name: defaultCrop, qtyKg, unitPrice, batchId: trace.batchId }], zoneId, couponCode, vatRate: 0 }),
    [defaultCrop, qtyKg, unitPrice, trace.batchId, zoneId, couponCode],
  );

  const savings = useMemo(
    () => directVsMiddlemanSavings({ qtyKg, farmGatePrice: unitPrice, middlemanMarkupPct: 22 }),
    [qtyKg, unitPrice],
  );

  const fmt = (v) => `৳${num(v, lang, { dp: 0 })}`;

  return (
    <section className="surface-card rounded-2xl p-5 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <p className="inline-flex items-center gap-1.5 text-[11.5px] font-bold uppercase tracking-wide text-primary-800">
            <Receipt size={14} /> {T('ব্যাচ ট্রেসেবিলিটি, পাইকারি ইনভয়েস ও সাশ্রয় হিসাব', 'Batch Traceability, Trade Invoice & Direct Savings')}
          </p>
          <h2 className="mt-1 text-[19px] font-bold text-ink">
            {T('সরাসরি খামার থেকে ক্রেতা — মধ্যস্বত্বভোগী ছাড়া হিসাব', 'Direct farm-to-buyer invoice & cold-chain trace')}
          </h2>
        </div>
        {roleBadge && <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-bold text-emerald-900">{roleBadge}</span>}
      </div>

      {/* Traceability strip */}
      <div className="mt-3 flex flex-wrap items-center gap-2 rounded-xl border border-primary-900/10 bg-primary-50/60 px-3 py-2 text-[12px]">
        <span className="inline-flex items-center gap-1 font-mono font-bold text-primary-950">
          <ShieldCheck size={13} className="text-emerald-700" /> {trace.batchId}
        </span>
        <span className="inline-flex items-center gap-1 text-muted">
          <Thermometer size={13} className="text-sky-700" /> {num(trace.storageTempC, lang, { dp: 1 })}°C
        </span>
        <span className="text-muted">{T('ভালো থাকবে:', 'Best before:')} <b className="font-mono text-ink">{trace.bestBefore}</b></span>
        <button
          type="button"
          onClick={() => setOrganic((o) => !o)}
          className={`ml-auto rounded-full px-2.5 py-0.5 text-[11px] font-bold transition ${organic ? 'bg-emerald-700 text-white' : 'bg-white text-ink ring-1 ring-line'}`}
        >
          {L(trace.standard)}
        </button>
      </div>

      <div className="mt-4 grid gap-3 sm:grid-cols-3">
        <label className="block text-[13px] font-semibold text-ink">
          {T('পরিমাণ (কেজি)', 'Quantity (kg)')}
          <input type="number" min="1" value={qtyKg} onChange={(e) => setQtyKg(Math.max(1, Number(e.target.value) || 0))} className="mt-1 w-full rounded-xl border border-line bg-white px-3 py-2 font-mono text-[14px]" />
        </label>
        <label className="block text-[13px] font-semibold text-ink">
          {T('খামার দর (৳/কেজি)', 'Farm-gate price (৳/kg)')}
          <input type="number" min="1" value={unitPrice} onChange={(e) => setUnitPrice(Math.max(1, Number(e.target.value) || 0))} className="mt-1 w-full rounded-xl border border-line bg-white px-3 py-2 font-mono text-[14px]" />
        </label>
        <label className="block text-[13px] font-semibold text-ink">
          {T('ডেলিভারি জোন', 'Cold-chain zone')}
          <select value={zoneId} onChange={(e) => setZoneId(e.target.value)} className="mt-1 w-full rounded-xl border border-line bg-white px-3 py-2 text-[13.5px]">
            {DELIVERY_ZONES.map((z) => <option key={z.id} value={z.id}>{L(z.label)} ({fmt(z.fee)})</option>)}
          </select>
        </label>
      </div>

      {/* Quick coupon chips */}
      <div className="mt-3 flex flex-wrap items-center gap-1.5 text-[11.5px]">
        <span className="font-semibold text-muted">{T('কুপন:', 'Trade promo:')}</span>
        {TRADE_COUPONS.map((c) => (
          <button
            key={c.code}
            type="button"
            onClick={() => setCouponCode(couponCode === c.code ? '' : c.code)}
            className={`rounded-full px-2.5 py-0.5 font-mono font-bold transition ${couponCode === c.code ? 'bg-primary-800 text-white' : 'bg-soft text-ink hover:bg-primary-100'}`}
          >
            {c.code}
          </button>
        ))}
      </div>

      {/* Payment method chips */}
      <div className="mt-2.5 flex flex-wrap items-center gap-1.5 text-[11.5px]">
        <span className="font-semibold text-muted">{T('পেমেন্ট:', 'Payment:')}</span>
        {PAYMENT_METHODS.map((pm) => (
          <button
            key={pm.id}
            type="button"
            onClick={() => setPayId(pm.id)}
            className={`rounded-full px-2.5 py-0.5 font-semibold transition ${payId === pm.id ? 'bg-emerald-700 text-white' : 'bg-white text-ink ring-1 ring-line hover:bg-emerald-50'}`}
          >
            {L(pm.label)}
          </button>
        ))}
      </div>

      {/* Invoice Summary */}
      <div className="mt-4 grid gap-3 sm:grid-cols-[1.3fr_1fr]">
        <div className="rounded-xl border border-line bg-white/90 p-3.5 text-[13px] space-y-1.5">
          <div className="flex justify-between"><span className="text-muted">{T('উপ-মোট', 'Subtotal')}</span><span className="font-mono font-semibold">{fmt(inv.subtotal)}</span></div>
          {inv.discount > 0 && <div className="flex justify-between text-emerald-700"><span>{T('ছাড়', 'Discount')} ({inv.couponApplied})</span><span className="font-mono font-semibold">-{fmt(inv.discount)}</span></div>}
          <div className="flex justify-between"><span className="inline-flex items-center gap-1 text-muted"><Truck size={13} /> {T('কোল্ড-চেইন পরিবহন', 'Cold-chain delivery')}</span><span className="font-mono font-semibold">{inv.shippingFee === 0 ? T('ফ্রি', 'Free') : fmt(inv.shippingFee)}</span></div>
          <div className="flex justify-between border-t border-line pt-1.5 text-[15px] font-bold text-primary-950"><span>{T('সর্বমোট বিল', 'Total payable')}</span><span className="font-mono">{fmt(inv.total)}</span></div>
          {inv.freeShipRemaining > 0 && <p className="text-[11px] text-muted">{T(`ফ্রি ডেলিভারির জন্য আরও ${fmt(inv.freeShipRemaining)} প্রয়োজন।`, `Add ${fmt(inv.freeShipRemaining)} more for free cold-chain delivery.`)}</p>}
        </div>

        <div className="rounded-xl border border-emerald-200 bg-emerald-50/80 p-3.5 text-[12.5px]">
          <p className="inline-flex items-center gap-1 font-bold text-emerald-900">
            <Sparkles size={13} /> {T('মধ্যস্বত্বভোগী ছাড়া সাশ্রয় (~২২%)', 'Direct vs middleman (~22% markup)')}
          </p>
          <p className="mt-1.5 text-ink">
            {T(`প্রথাগত বাজারে আনুমানিক খরচ: `, `Typical brokered cost: `)}<b className="font-mono line-through text-muted">{fmt(savings.traditionalBuyerTotal)}</b>
          </p>
          <p className="mt-0.5 text-[14px] font-bold text-emerald-800">
            {T('সাশ্রয়: ', 'Saved: ')}<span className="font-mono">{fmt(savings.brokerFee)}</span>
          </p>
          <button
            type="button"
            onClick={() => typeof window !== 'undefined' && window.print?.()}
            className="mt-2.5 inline-flex items-center gap-1.5 rounded-full bg-white px-3 py-1 text-[11.5px] font-bold text-primary-900 ring-1 ring-primary-900/15 hover:bg-primary-50"
          >
            <Printer size={12} /> {T('ইনভয়েস প্রিন্ট করুন', 'Print Invoice')}
          </button>
        </div>
      </div>
    </section>
  );
}
