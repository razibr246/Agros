// Frictionless Guest & Officer Order/Trip Tracker Card (Order ID + Mobile Number).
// Inspired by FarmMarketAI /track + AgriHub shipment tracking bar; works offline with DEMO label.
import { useState } from 'react';
import { Truck, Search, CheckCircle2, Package, MapPin, ShieldCheck } from 'lucide-react';
import { useStore } from '../../store';

const DEMO_ORDERS = [
  { id: 'AGR-2026-8812', phone: '01711000111', crop: { bn: 'আলু (ডায়মন্ড)', en: 'Potato (Diamond)' }, qty: '500 kg', route: { bn: 'গোদাগাড়ী → ঢাকা কারওয়ান বাজার', en: 'Godagari → Dhaka Karwan Bazar' }, step: 2, eta: { bn: 'আনুমানিক ৪ ঘণ্টা বাকি', en: 'Est. 4 hrs remaining' } },
  { id: 'AGR-2026-4405', phone: '01811000222', crop: { bn: 'বোরো ধান (মিনিকেট)', en: 'Boro Rice (Miniket)' }, qty: '1200 kg', route: { bn: 'ধামরাই → গাবতলী হাব', en: 'Dhamrai → Gabtoli Hub' }, step: 3, eta: { bn: 'পৌঁছেছে ও যাচাইকৃত', en: 'Delivered & verified' } },
];

const STEPS = [
  { bn: 'অর্ডার গৃহীত', en: 'Placed', Icon: ShieldCheck },
  { bn: 'প্যাকিং সম্পন্ন', en: 'Packed', Icon: Package },
  { bn: 'পথে (কোল্ড ভ্যান)', en: 'In transit', Icon: Truck },
  { bn: 'হস্তান্তরিত', en: 'Delivered', Icon: CheckCircle2 },
];

export default function OrderTrackerCard({ roleLabel }) {
  const { T, L } = useStore();
  const [orderId, setOrderId] = useState('AGR-2026-8812');
  const [phone, setPhone] = useState('');
  const [found, setFound] = useState(DEMO_ORDERS[0]);
  const [searched, setSearched] = useState(false);

  const search = (e) => {
    e.preventDefault();
    const idClean = orderId.trim().toUpperCase();
    const phClean = phone.trim().replace(/\D/g, '');
    const hit = DEMO_ORDERS.find((o) => o.id === idClean && (!phClean || o.phone.endsWith(phClean.slice(-4))));
    setFound(hit || null);
    setSearched(true);
  };

  return (
    <section className="surface-card rounded-2xl p-5 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <p className="inline-flex items-center gap-1.5 text-[11.5px] font-bold uppercase tracking-wide text-primary-800">
            <Truck size={14} /> {T('অর্ডার ও ট্রাক ট্র্যাকার', 'Order & Truck Tracker')}
          </p>
          <h2 className="mt-1 text-[18px] font-bold text-ink">{T('অর্ডার নম্বর দিয়ে ডেলিভারির অবস্থান দেখুন', 'Track any harvest shipment by Order ID')}</h2>
        </div>
        <div className="flex items-center gap-1.5">
          {roleLabel && <span className="rounded-full bg-soft px-2.5 py-0.5 text-[11px] font-bold text-primary-900">{roleLabel}</span>}
          <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-bold text-amber-900">DEMO</span>
        </div>
      </div>

      <form onSubmit={search} className="mt-3 grid gap-2.5 sm:grid-cols-[1.2fr_1fr_auto]">
        <input type="text" value={orderId} onChange={(e) => setOrderId(e.target.value)} placeholder="AGR-2026-8812" className="rounded-xl border border-line bg-white px-3 py-2 font-mono text-[13.5px]" />
        <input type="text" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder={T('মোবাইল নম্বর (ঐচ্ছিক)', 'Mobile number (optional)')} className="rounded-xl border border-line bg-white px-3 py-2 font-mono text-[13.5px]" />
        <button type="submit" className="btn-primary !rounded-xl px-4 py-2 text-[13.5px]"><Search size={14} /> {T('খুঁজুন', 'Track')}</button>
      </form>

      {found ? (
        <div className="mt-4 rounded-xl border border-primary-900/10 bg-white/90 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2 text-[13px]">
            <div>
              <b className="font-mono text-primary-950">{found.id}</b> · <span className="font-semibold text-ink">{L(found.crop)}</span> ({found.qty})
            </div>
            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11.5px] font-bold text-emerald-800">{L(found.eta)}</span>
          </div>
          <p className="mt-1 inline-flex items-center gap-1 text-[12px] text-muted"><MapPin size={12} /> {L(found.route)}</p>

          <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
            {STEPS.map((st, idx) => {
              const Icon = st.Icon;
              const done = idx <= found.step;
              return (
                <div key={st.en} className={`flex items-center gap-1.5 rounded-lg px-2.5 py-2 text-[12px] font-bold ${done ? 'bg-primary-800 text-white' : 'bg-soft text-muted'}`}>
                  <Icon size={14} /> {L(st)}
                </div>
              );
            })}
          </div>
        </div>
      ) : searched ? (
        <p className="mt-3 rounded-xl bg-amber-50 px-3 py-2 text-[12.5px] text-amber-900">
          {T('এই নম্বরে কোনো নমুনা অর্ডার পাওয়া যায়নি। উদাহরণ: AGR-2026-8812 বা AGR-2026-4405।', 'No demo order matched. Try AGR-2026-8812 or AGR-2026-4405.')}
        </p>
      ) : null}
    </section>
  );
}
