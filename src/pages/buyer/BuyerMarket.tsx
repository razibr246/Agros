import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import QRCode from 'qrcode';
import {
  ShoppingBag, ShieldCheck, Clock, Truck, MessageSquare, QrCode,
  CheckCircle2, Lock, X, Send, Sparkles, Filter, ArrowRight,
} from 'lucide-react';
import { useStore } from '../../store';
import { usePostHarvest } from '../../context/PostHarvestContext';
import { num } from '../../engine/dates';
import { Card, Badge, Button, Note } from '../../components/ui';
import type { CustomerOrder, DeliveryTier, HarvestLot } from '../../types/postHarvest';

function QrPassportModal({ order, lot, onClose, T }: { order: CustomerOrder; lot?: HarvestLot; onClose: () => void; T: any }) {
  const [svg, setSvg] = useState('');
  const payload = JSON.stringify({
    orderId: order.id,
    lotId: order.lotId,
    farmer: lot?.farmerName.en || 'Agros Farmer',
    upazila: lot?.upazila.en || 'Godagari',
    grade: lot?.grade || 'A',
    pesticideSafe: lot?.pesticideSafe ?? true,
    sha256: lot?.provenanceHash || '',
  });

  useEffect(() => {
    QRCode.toString(payload, { type: 'svg', margin: 1, width: 164, color: { dark: '#0f291c', light: '#ffffff' } })
      .then(setSvg)
      .catch(() => setSvg(''));
  }, [payload]);

  return (
    <div className="fixed inset-0 z-[1900] flex items-center justify-center p-4" role="dialog" aria-modal="true" aria-label={T('খামার-থেকে-টেবিল QR পাসপোর্ট', 'Farm-to-Table QR Passport')}>
      <div className="absolute inset-0 bg-primary-950/60 backdrop-blur-xs" onClick={onClose} />
      <div className="relative w-full max-w-md rounded-3xl border border-border bg-white p-6 shadow-2xl space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 font-bold text-primary-950">
            <QrCode size={19} className="text-primary-700" />
            {T('খামার-থেকে-টেবিল QR পাসপোর্ট', 'Farm-to-Table QR Passport')}
          </div>
          <button type="button" onClick={onClose} className="grid h-8 w-8 place-items-center rounded-full bg-black/5 hover:bg-black/10 cursor-pointer">
            <X size={16} />
          </button>
        </div>

        <div className="flex justify-center rounded-2xl border border-border bg-canvas p-4">
          {svg ? <div className="h-[164px] w-[164px]" dangerouslySetInnerHTML={{ __html: svg }} /> : <div>QR…</div>}
        </div>

        <dl className="grid grid-cols-2 gap-2 text-[12.5px] rounded-2xl bg-canvas p-3.5">
          <div><dt className="text-muted">{T('অর্ডার আইডি', 'Order ID')}</dt><dd className="font-mono font-bold">{order.id}</dd></div>
          <div><dt className="text-muted">{T('ওটিপি কোড', 'OTP Code')}</dt><dd className="font-mono font-bold text-primary-800">{order.otpCode}</dd></div>
          <div><dt className="text-muted">{T('কৃষক', 'Farmer')}</dt><dd className="font-bold">{lot ? lot.farmerName.en : '—'}</dd></div>
          <div><dt className="text-muted">{T('উপজেলা', 'Upazila')}</dt><dd className="font-bold">{lot ? lot.upazila.en : '—'}</dd></div>
          <div><dt className="text-muted">{T('ফসল ও গ্রেড', 'Crop & Grade')}</dt><dd className="font-bold">{lot ? `${lot.crop.en} (Grade ${lot.grade})` : '—'}</dd></div>
          <div><dt className="text-muted">{T('কীটনাশক নিরাপত্তা', 'Pesticide-Safe')}</dt><dd className="font-bold text-emerald-700">{lot?.pesticideSafe ? T('যাচাইকৃত নিরাপদ', 'Verified Safe') : '—'}</dd></div>
        </dl>

        <div className="rounded-xl bg-primary-50/70 p-2.5 font-mono text-[10.5px] text-primary-950 break-all">
          <span className="font-bold">SHA-256 Seal:</span> {lot?.provenanceHash || order.id}
        </div>
      </div>
    </div>
  );
}

export default function BuyerMarket() {
  const { s, T, L, toast } = useStore();
  const {
    lots,
    orders,
    activeBuyer,
    buyers,
    selectBuyer,
    placeOrder,
    confirmOrderDelivery,
    sendLotMessage,
  } = usePostHarvest();
  const lang = s.lang;

  const [cropFilter, setCropFilter] = useState('all');
  const [upazilaFilter, setUpazilaFilter] = useState('all');
  const [freshOnly, setFreshOnly] = useState(false);
  const [maxPrice, setMaxPrice] = useState(120);

  const [selectedLot, setSelectedLot] = useState<HarvestLot | null>(null);
  const [orderQty, setOrderQty] = useState(50);
  const [tier, setTier] = useState<DeliveryTier>('pooled-truck');
  const [escrowMethod, setEscrowMethod] = useState<'held-bkash' | 'held-nagad'>('held-bkash');

  const [chatLot, setChatLot] = useState<HarvestLot | null>(null);
  const [chatText, setChatText] = useState('');
  const [passportOrder, setPassportOrder] = useState<CustomerOrder | null>(null);
  const [otpInputs, setOtpInputs] = useState<Record<string, string>>({});

  const crops = useMemo(() => [...new Set(lots.map((l: HarvestLot) => l.cropId))], [lots]);
  const upazilas = useMemo(() => [...new Set(lots.map((l: HarvestLot) => l.upazilaId))], [lots]);

  const filteredLots = useMemo(
    () =>
      lots.filter((l: HarvestLot) => {
        if (l.quantityKg <= 0) return false;
        if (cropFilter !== 'all' && l.cropId !== cropFilter) return false;
        if (upazilaFilter !== 'all' && l.upazilaId !== upazilaFilter) return false;
        if (freshOnly && l.shelfLifeHours > 72) return false;
        if (l.farmGatePriceTk > maxPrice) return false;
        return true;
      }),
    [lots, cropFilter, upazilaFilter, freshOnly, maxPrice],
  );

  const tierCostPerKg = (t: DeliveryTier) => (t === 'local-hub' ? 2.5 : t === 'pooled-truck' ? 4.5 : 3.2);
  const deliveryCostTk = selectedLot ? Math.round(orderQty * tierCostPerKg(tier)) : 0;
  const goodsTk = selectedLot ? Math.round(orderQty * selectedLot.farmGatePriceTk) : 0;
  const totalTk = goodsTk + deliveryCostTk;
  const farmerSharePct = totalTk > 0 ? Math.round((goodsTk / totalTk) * 100) : 82;

  const submitCheckout = () => {
    if (!selectedLot) return;
    const ord = placeOrder({
      lotId: selectedLot.id,
      quantityKg: orderQty,
      deliveryTier: tier,
      deliveryCostTk,
      escrowMethod,
    });
    if (ord) {
      toast(
        `${ord.id} এসক্রোতে (${escrowMethod === 'held-bkash' ? 'bKash' : 'Nagad'}) লক হয়েছে`,
        `Order ${ord.id} locked in ${escrowMethod === 'held-bkash' ? 'bKash' : 'Nagad'} escrow`,
      );
      setSelectedLot(null);
      setPassportOrder(ord);
    }
  };

  return (
    <div className="page-shell py-10 sm:py-14 space-y-8">
      {/* Header + Buyer Switcher */}
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-border pb-6">
        <div className="max-w-2xl">
          <div className="flex flex-wrap items-center gap-2">
            <span className="glass-pill font-mono-label inline-flex items-center gap-2 rounded-full px-3.5 py-1.5 text-primary-800">
              <ShoppingBag size={14} className="text-primary-600" />
              {T('সরাসরি ক্রেতা বাজার · বীজ থেকে বিক্রি', 'DIRECT BUYER MARKET · SEED TO SALE')}
            </span>
          </div>
          <h1 className="mt-3 text-[28px] font-bold leading-tight sm:text-[38px] text-ink">
            {T('কৃষকের যাচাইকৃত ফসল ', 'Verified Farm-Gate Lots — ')}
            <span className="em-accent ag-em-grad">{T('ফড়িয়াবিহীন সরাসরি', 'Zero Middlemen')}</span>
          </h1>
          <p className="mt-2 text-[15px] leading-6 text-muted">
            {T(
              'কৃষি অফিসার ও ফসলের ডাক্তারের যাচাইকৃত লট, SHA-256 QR পাসপোর্ট, পুলড ট্রাক ডেলিভারি এবং bKash/Nagad ডিজিটাল এসক্রো।',
              'Officer-verified lots with Crop Doctor grades, 3-tier pooled truck logistics, bKash/Nagad digital escrow, and SHA-256 QR passports.',
            )}
          </p>
        </div>

        <Card className="p-3.5 bg-white min-w-[260px]">
          <div className="text-[11px] font-bold uppercase tracking-wider text-muted">{T('সক্রিয় ক্রেতা', 'Active Buyer')}</div>
          <select
            value={activeBuyer.id}
            onChange={(e) => selectBuyer(e.target.value)}
            className="mt-1 h-9 w-full rounded-xl border border-border bg-canvas px-2.5 text-[13px] font-bold text-ink outline-none"
          >
            {buyers.map((b: any) => (
              <option key={b.id} value={b.id}>{L(b.name)}</option>
            ))}
          </select>
          <div className="mt-1.5 flex items-center justify-between text-[11.5px] text-muted">
            <span>{L(activeBuyer.city)}</span>
            <Link to="/login" className="font-semibold text-primary-700 hover:underline">{T('ভূমিকা বদলান', 'Switch role')}</Link>
          </div>
        </Card>
      </div>

      {/* Filters */}
      <Card className="p-4 bg-white">
        <div className="flex flex-wrap items-center gap-3">
          <span className="inline-flex items-center gap-1.5 text-[13px] font-bold text-ink">
            <Filter size={15} className="text-primary-600" />
            {T('ফিল্টার', 'Filters')}
          </span>
          <select
            value={cropFilter}
            onChange={(e) => setCropFilter(e.target.value)}
            className="h-9 rounded-xl border border-border bg-canvas px-3 text-[13px] font-semibold"
          >
            <option value="all">{T('সব ফসল', 'All crops')}</option>
            {crops.map((c: any) => <option key={c} value={c}>{c}</option>)}
          </select>
          <select
            value={upazilaFilter}
            onChange={(e) => setUpazilaFilter(e.target.value)}
            className="h-9 rounded-xl border border-border bg-canvas px-3 text-[13px] font-semibold"
          >
            <option value="all">{T('সব উপজেলা', 'All upazilas')}</option>
            {upazilas.map((u: any) => <option key={u} value={u}>{u}</option>)}
          </select>
          <label className="inline-flex items-center gap-2 text-[13px] font-semibold cursor-pointer">
            <input type="checkbox" checked={freshOnly} onChange={(e) => setFreshOnly(e.target.checked)} className="accent-primary-700" />
            {T('দ্রুত পচনশীল / ৭২ ঘণ্টা (Express)', 'Express <= 72h shelf life')}
          </label>
          <label className="ml-auto flex items-center gap-2 text-[13px] font-semibold">
            <span>{T('সর্বোচ্চ দাম', 'Max Tk/kg')}: ৳{num(maxPrice, lang)}</span>
            <input type="range" min={25} max={150} step={5} value={maxPrice} onChange={(e) => setMaxPrice(Number(e.target.value))} className="accent-primary-700" />
          </label>
        </div>
      </Card>

      {/* Lot Grid */}
      <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
        {filteredLots.map((lot: HarvestLot) => {
          const express = lot.shelfLifeHours <= 72;
          return (
            <Card key={lot.id} className="p-5 flex flex-col justify-between bg-white hover:border-primary-300 transition">
              <div className="space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <span className="font-mono text-[11px] font-bold text-primary-700">{lot.id}</span>
                    <h2 className="text-[18px] font-bold text-ink">{L(lot.crop)}</h2>
                    <p className="text-[13px] text-muted">{L(lot.farmerName)} · {L(lot.upazila)}, {L(lot.district)}</p>
                  </div>
                  <Badge tone="green">{T(`গ্রেড ${lot.grade}`, `Grade ${lot.grade}`)}</Badge>
                </div>

                {/* Perishability Countdown */}
                <div className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11.5px] font-bold ${express ? 'bg-amber-100 text-amber-950' : 'bg-emerald-50 text-emerald-900'}`}>
                  <Clock size={13} />
                  {express
                    ? T(`${num(lot.shelfLifeHours, 'bn')} ঘণ্টা বাকি · লোকাল/এক্সপ্রেস অগ্রাধিকার`, `${lot.shelfLifeHours}h left · Express/Local Priority`)
                    : T(`${num(Math.round(lot.shelfLifeHours / 24), 'bn')}+ দিন · জাতীয় পরিবহন যোগ্য`, `${Math.round(lot.shelfLifeHours / 24)}+ days · National Eligible`)}
                </div>

                <dl className="grid grid-cols-2 gap-2 rounded-xl bg-canvas p-3 text-[13px]">
                  <div>
                    <dt className="text-muted">{T('খামার দর', 'Farm-Gate')}</dt>
                    <dd className="font-bold text-primary-900 text-[16px]">৳{num(lot.farmGatePriceTk, lang)}/kg</dd>
                  </div>
                  <div>
                    <dt className="text-muted">{T('প্রচলিত বাজার', 'Traditional Retail')}</dt>
                    <dd className="line-through text-muted">৳{num(lot.traditionalRetailPriceTk, lang)}/kg</dd>
                  </div>
                  <div>
                    <dt className="text-muted">{T('মজুদ পরিমাণ', 'Available')}</dt>
                    <dd className="font-bold">{num(lot.quantityKg, lang)} kg</dd>
                  </div>
                  <div>
                    <dt className="text-muted">{T('নিরাপত্তা', 'Verified')}</dt>
                    <dd className="font-semibold text-emerald-700 flex items-center gap-1">
                      <ShieldCheck size={13} />{lot.pesticideSafe ? T('নিরাপদ', 'Safe') : 'Check'}
                    </dd>
                  </div>
                </dl>
              </div>

              <div className="mt-4 flex flex-wrap gap-2 pt-3 border-t border-border/60">
                <Button
                  onClick={() => {
                    setSelectedLot(lot);
                    setOrderQty(Math.min(50, lot.quantityKg));
                  }}
                  className="flex-1 !py-2 text-[13px]"
                >
                  {T('অর্ডার ও এসক্রো', 'Order & Escrow')}
                </Button>
                <button
                  type="button"
                  onClick={() => setChatLot(lot)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-border bg-canvas px-3 py-2 text-[12.5px] font-bold text-ink hover:bg-primary-50 cursor-pointer"
                >
                  <MessageSquare size={14} />{T('কথা বলুন', 'Connect')}
                </button>
              </div>
            </Card>
          );
        })}
      </div>

      {/* Checkout & 3-Tier Delivery Panel */}
      {selectedLot && (
        <Card className="p-6 border-2 border-primary-500 bg-white shadow-xl space-y-5">
          <div className="flex items-center justify-between gap-2 border-b border-border pb-3">
            <div>
              <span className="font-mono text-[11px] font-bold text-primary-700">CHECKOUT · {selectedLot.id}</span>
              <h2 className="text-[20px] font-bold text-ink">{L(selectedLot.crop)} — {L(selectedLot.farmerName)}</h2>
            </div>
            <button type="button" onClick={() => setSelectedLot(null)} className="grid h-8 w-8 place-items-center rounded-full bg-black/5 cursor-pointer"><X size={16} /></button>
          </div>

          <div className="grid gap-5 lg:grid-cols-2">
            <div className="space-y-4">
              <label className="block text-[13.5px] font-semibold">
                {T('পরিমাণ (কেজি)', 'Quantity (kg)')}: <b>{num(orderQty, lang)} kg</b>
                <input type="range" min={10} max={Math.max(10, selectedLot.quantityKg)} step={10} value={orderQty} onChange={(e) => setOrderQty(Number(e.target.value))} className="mt-1.5 w-full accent-primary-700" />
              </label>

              <div className="space-y-2">
                <div className="text-[13.5px] font-bold text-ink">{T('৩-স্তর ডেলিভারি ও পরিবহন', '3-Tier Delivery Selector')}</div>
                {[
                  { id: 'local-hub', title: T('স্তর ১: একই উপজেলা (ইউনিয়ন হাব / ভ্যান, ৫–১০ কিমি)', 'Tier 1: Same-Upazila (Union Hub / Van, 5–10 km)'), sub: T('৳২.৫/কেজি · একই দিনে', 'Tk 2.5/kg · Same-day') },
                  { id: 'pooled-truck', title: T('স্তর ২: আন্তঃজেলা পুলড ৩–৫ টন ট্রাক (৩,৪০০ / ৫,০০০ কেজি পুল)', 'Tier 2: Inter-District Pooled 3–5 Ton Truck (3,400 / 5,000 kg pooled)'), sub: T('৳৪.৫/কেজি · ইউনিয়ন হাব → সিটি হাব → রাইডার', 'Tk 4.5/kg · Union Hub → City Hub → Rider') },
                  { id: 'bulk-exchange', title: T('স্তর ৩: বাল্ক অফিসার এক্সচেঞ্জ চার্টার্ড ট্রাক', 'Tier 3: Bulk Officer-to-Officer Chartered Exchange'), sub: T('৳৩.২/কেজি · অরিজিন QR → ডেস্টিনেশন QR', 'Tk 3.2/kg · Origin QR → Destination QR') },
                ].map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setTier(opt.id as DeliveryTier)}
                    className={`w-full rounded-xl border p-3 text-left transition cursor-pointer ${tier === opt.id ? 'border-primary-700 bg-primary-50/70' : 'border-border bg-canvas'}`}
                  >
                    <div className="text-[13.5px] font-bold text-ink">{opt.title}</div>
                    <div className="text-[12px] text-muted">{opt.sub}</div>
                    {opt.id === 'pooled-truck' && (
                      <div className="mt-2 h-2 overflow-hidden rounded-full bg-white">
                        <div className="h-full bg-primary-600" style={{ width: '68%' }} />
                      </div>
                    )}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-4 rounded-2xl bg-canvas p-5">
              <h3 className="text-[16px] font-bold text-ink">{T('মূল্য স্বচ্ছতা ও ডিজিটাল এসক্রো', 'Price Transparency & Digital Escrow')}</h3>
              <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-[13px] font-bold text-emerald-950">
                {T(
                  `কৃষক পাচ্ছেন ${num(farmerSharePct, 'bn')}% (৳${num(selectedLot.farmGatePriceTk, 'bn')}/কেজি) — প্রচলিত ফড়িয়া ব্যবস্থায় পান মাত্র ৪৬%`,
                  `Farmer receives ${farmerSharePct}% (Tk ${selectedLot.farmGatePriceTk}/kg) vs. traditional middlemen 46%`,
                )}
              </div>
              <dl className="space-y-1.5 text-[13.5px]">
                <div className="flex justify-between"><dt className="text-muted">{T('ফসলের মূল্য', 'Produce subtotal')}</dt><dd className="font-bold">৳{num(goodsTk, lang)}</dd></div>
                <div className="flex justify-between"><dt className="text-muted">{T('পরিবহন খরচ', 'Delivery cost')}</dt><dd className="font-bold">৳{num(deliveryCostTk, lang)}</dd></div>
                <div className="flex justify-between border-t border-border pt-2 text-[16px]"><dt className="font-bold">{T('মোট এসক্রো', 'Total Escrow')}</dt><dd className="font-bold text-primary-900">৳{num(totalTk, lang)}</dd></div>
              </dl>

              <div className="grid grid-cols-2 gap-2">
                <button type="button" onClick={() => setEscrowMethod('held-bkash')} className={`rounded-xl border py-2 text-[13px] font-bold cursor-pointer ${escrowMethod === 'held-bkash' ? 'border-rose-600 bg-rose-600 text-white' : 'border-border bg-white'}`}>bKash Escrow</button>
                <button type="button" onClick={() => setEscrowMethod('held-nagad')} className={`rounded-xl border py-2 text-[13px] font-bold cursor-pointer ${escrowMethod === 'held-nagad' ? 'border-amber-600 bg-amber-600 text-white' : 'border-border bg-white'}`}>Nagad Escrow</button>
              </div>

              <Button onClick={submitCheckout} className="w-full">
                <Lock size={15} />
                {T('এসক্রোতে অর্থ লক করুন', 'Pay into Escrow')}
              </Button>
            </div>
          </div>
        </Card>
      )}

      {/* Active Orders & Escrow Release */}
      <div className="space-y-4">
        <h2 className="text-[20px] font-bold text-ink">{T('আমার অর্ডার ও ডিজিটাল এসক্রো', 'My Orders & Escrow Verification')}</h2>
        <div className="grid gap-4 md:grid-cols-2">
          {orders.map((ord: CustomerOrder) => {
            const lot = lots.find((l: HarvestLot) => l.id === ord.lotId);
            const released = ord.escrowStatus === 'released';
            return (
              <Card key={ord.id} className="p-5 bg-white space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <span className="font-mono text-[11.5px] font-bold text-primary-700">{ord.id}</span>
                    <div className="text-[16px] font-bold text-ink">{lot ? L(lot.crop) : ord.lotId} · {num(ord.quantityKg, lang)} kg</div>
                  </div>
                  <Badge tone={released ? 'green' : 'amber'}>
                    {released ? T('এসক্রো মুক্ত (কৃষক পেয়েছেন)', 'Escrow Released') : T(`এসক্রো লকড (${ord.escrowStatus === 'held-bkash' ? 'bKash' : 'Nagad'})`, `Locked (${ord.escrowStatus})`)}
                  </Badge>
                </div>
                <div className="text-[13px] text-muted">
                  {T(`মোট: ৳${num(ord.totalTk, 'bn')} · কৃষকের অংশ ${num(ord.farmerSharePct, 'bn')}% · ডেলিভারি OTP: ${ord.otpCode}`, `Total: ৳${ord.totalTk} · Farmer share ${ord.farmerSharePct}% · Delivery OTP: ${ord.otpCode}`)}
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setPassportOrder(ord)}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-primary-300 bg-primary-50 px-3 py-1.5 text-[12.5px] font-bold text-primary-900 cursor-pointer"
                  >
                    <QrCode size={14} />{T('QR পাসপোর্ট দেখুন', 'View QR Passport')}
                  </button>
                  {!released && (
                    <div className="flex items-center gap-1.5">
                      <input
                        type="text"
                        value={otpInputs[ord.id] ?? ord.otpCode}
                        onChange={(e) => setOtpInputs((p) => ({ ...p, [ord.id]: e.target.value }))}
                        placeholder="OTP"
                        className="h-8 w-20 rounded-lg border border-border px-2 font-mono text-[12px]"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          confirmOrderDelivery(ord.id);
                          toast('ডেলিভারি নিশ্চিত: এসক্রো কৃষকের অ্যাকাউন্টে পাঠানো হয়েছে', 'Delivery confirmed: Escrow released to farmer');
                        }}
                        className="inline-flex items-center gap-1 rounded-xl bg-emerald-700 px-3 py-1.5 text-[12px] font-bold text-white cursor-pointer"
                      >
                        <CheckCircle2 size={13} />{T('ডেলিভারি নিশ্চিত করুন', 'Confirm Delivery & Release')}
                      </button>
                    </div>
                  )}
                </div>
              </Card>
            );
          })}
        </div>
      </div>

      {/* Direct Connect Drawer Modal */}
      {chatLot && (
        <div className="fixed inset-0 z-[1850] flex items-center justify-center p-4" role="dialog" aria-modal="true">
          <div className="absolute inset-0 bg-primary-950/50" onClick={() => setChatLot(null)} />
          <div className="relative w-full max-w-md rounded-3xl border border-border bg-white p-5 shadow-2xl space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-ink">{T('সরাসরি কৃষকের সাথে কথা বলুন', 'Direct Connect with Farmer')} · {L(chatLot.farmerName)}</h3>
              <button type="button" onClick={() => setChatLot(null)} className="grid h-8 w-8 place-items-center rounded-full bg-black/5 cursor-pointer"><X size={15} /></button>
            </div>
            <div className="max-h-48 overflow-y-auto space-y-2 rounded-xl bg-canvas p-3 text-[13px]">
              {(chatLot.messages || []).length === 0 ? (
                <p className="text-muted">{T('কোনো বার্তা নেই। সংগ্রহের সময় বা প্যাকেজিং নিয়ে জিজ্ঞাসা করুন।', 'No messages yet. Ask about harvest pickup or crate packing.')}</p>
              ) : (
                chatLot.messages?.map((m) => (
                  <div key={m.id} className="rounded-lg bg-white p-2 border border-border/60">
                    <div className="text-[11px] font-bold text-primary-800">{m.sender} · {m.at}</div>
                    <div>{m.text}</div>
                  </div>
                ))
              )}
            </div>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                sendLotMessage(chatLot.id, activeBuyer.name.en, chatText);
                setChatLot((prev) => prev ? { ...prev, messages: [...(prev.messages || []), { id: String(Date.now()), sender: activeBuyer.name.en, text: chatText, at: 'Just now' }] } : null);
                setChatText('');
              }}
              className="flex gap-2"
            >
              <input value={chatText} onChange={(e) => setChatText(e.target.value)} placeholder={T('বার্তা লিখুন…', 'Message farmer…')} className="h-10 flex-1 rounded-xl border border-border px-3 text-[13px]" />
              <Button type="submit" className="!px-3"><Send size={14} /></Button>
            </form>
          </div>
        </div>
      )}

      {passportOrder && (
        <QrPassportModal
          order={passportOrder}
          lot={lots.find((l: HarvestLot) => l.id === passportOrder.lotId)}
          onClose={() => setPassportOrder(null)}
          T={T}
        />
      )}
    </div>
  );
}
