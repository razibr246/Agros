import { useEffect, useState } from 'react';
import { Link, Navigate, useOutletContext, useParams } from 'react-router-dom';
import {
  ShoppingBag, PackageCheck, Briefcase, Truck, ChevronRight, MapPin, Phone, LogOut,
  ShieldCheck, Clock, Sparkles, TrendingUp, CheckCircle2, ArrowUpRight, Gavel, Timer,
  Download, Repeat, Landmark,
} from 'lucide-react';
import { useStore } from '../../store';
import { useAccounts } from '../../accounts/AccountsProvider';
import { usePostHarvest } from '../../context/PostHarvestContext';
import { num } from '../../engine/dates';
import { orderPipelineStep } from '../../engine/farmerMarket';
import { cropImageFor } from '../../data/cropMedia';
import CropPicture from '../../components/CropPicture';
import { Card, Button, Tags, Note, CountUp, Badge } from '../../components/ui';
import PasswordSignIn from '../../components/accounts/PasswordSignIn';
import BuyerMarket from './BuyerMarket';
import BookTruck from '../../components/truck/BookTruck';

const PIPELINE = [
  { bn: 'সংগ্রহ', en: 'Harvested' },
  { bn: 'প্যাকিং', en: 'Packed' },
  { bn: 'পুলড ট্রাক', en: 'Pooled Truck' },
  { bn: 'পথে', en: 'In Transit' },
  { bn: 'সম্পন্ন', en: 'Delivered' },
];

export function BuyerOverview() {
  const { T, L, s } = useStore();
  const lang = s.lang;
  const { logout } = useAccounts();
  const { buyers, lots, orders, activeBuyer } = usePostHarvest();
  const ctx = useOutletContext() ?? {};
  const current = ctx.me
    ? { name: ctx.me.name, type: T('যাচাইকৃত ক্রেতা', 'Verified Buyer'), city: ctx.me.upazila || T('বাংলাদেশ', 'Bangladesh'), phone: ctx.me.phone }
    : ctx.sample
      ? { name: L(ctx.sample.name), type: L(ctx.sample.type), city: L(ctx.sample.city), phone: ctx.sample.phone }
      : null;

  let customGigs = [];
  try {
    const saved = JSON.parse(localStorage.getItem('agros_buyer_gigs') || 'null');
    if (Array.isArray(saved) && saved.length) customGigs = saved;
  } catch { /* fallback */ }
  if (!customGigs.length) {
    customGigs = [
      { id: 'GIG-101', crop: 'Winter Tomato', qtyKg: 500, targetTk: 38, district: 'Rajshahi', upazila: 'Godagari', tier: 'pooled-truck', note: 'Weekly crate pickup · Direct farmer payment via bKash escrow' },
      { id: 'GIG-102', crop: 'Diamant Potato', qtyKg: 1500, targetTk: 24, district: 'Rangpur', upazila: 'Mithapukur', tier: 'bulk-exchange', note: 'Cold-storage graded Lot · Partner fleet or direct pickup' },
    ];
  }

  if (!current) {
    return (
      <div className="space-y-6">
        <div className="relative overflow-hidden rounded-[28px] bg-gradient-to-br from-primary-950 via-emerald-900 to-teal-800 p-6 text-white shadow-lg sm:p-8">
          <div aria-hidden className="pointer-events-none absolute -right-16 -top-20 h-64 w-64 rounded-full bg-paddy-300/20 blur-3xl motion-safe:animate-pulse" />
          <p className="relative text-[12.5px] font-bold uppercase tracking-[0.16em] text-white/75">{T('ফসলসেতু · ক্রেতার নিজস্ব পোর্টাল', 'FosolSetu · Dedicated Buyer Portal')}</p>
          <h1 className="relative mt-1 flex items-center gap-3 text-[30px] font-bold leading-tight sm:text-[38px]">
            <span className="grid h-12 w-12 place-items-center rounded-2xl bg-white/15 ring-1 ring-white/25"><ShoppingBag size={26} /></span>
            {T('ক্রেতার পাতা', 'Buyer portal')}
          </h1>
          <p className="relative mt-2 max-w-2xl text-[15.5px] leading-7 text-white/90">
            {T('সরাসরি কৃষকের কাছ থেকে ফসলের লট কিনুন, এসক্রোতে নিরাপদ পেমেন্ট করুন, ট্রাক বুক করুন এবং অর্ডার ট্র্যাক করুন।', 'Buy crop lots straight from farmers, pay safely through escrow, book trucks and track every order.')}
          </p>
        </div>

        <div className="grid gap-5 lg:grid-cols-2">
          <Card className="p-5">
            <h2 className="text-[18px] font-bold">{T('ক্রেতা হিসেবে সাইন ইন', 'Sign in as a buyer')}</h2>
            <p className="mt-1 text-[13.5px] text-muted">{T('নিজের অ্যাকাউন্টে লগ ইন করুন বা নতুন ক্রেতা অ্যাকাউন্ট খুলুন।', 'Log in to your own buyer account or create a new one.')}</p>
            <div className="mt-4">
              <PasswordSignIn fixedRole="buyer" home="/buyer" />
            </div>
          </Card>

          <Card className="p-5">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-[18px] font-bold">{T('নমুনা ক্রেতা অ্যাকাউন্ট', 'Sample buyer accounts')}</h2>
              <Tags list={['DEMO']} />
            </div>
            <p className="mt-1 text-[13.5px] text-muted">{T('যেকোনো একটি বেছে নিয়ে তার নিজস্ব ক্রেতা পোর্টাল ঘুরে দেখুন।', 'Pick any sample buyer to open their own dedicated buyer portal.')}</p>
            <ul className="mt-3 space-y-2">
              {buyers.map((b) => (
                <li key={b.id}>
                  <Link
                    to={`/buyer/sample/${b.id}`}
                    className="group flex items-center gap-3 rounded-2xl border border-border bg-white p-3.5 transition hover:-translate-y-0.5 hover:border-emerald-400 hover:bg-emerald-50/60 hover:shadow-sm"
                  >
                    <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-emerald-100 text-emerald-800"><ShoppingBag size={20} /></span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[15px] font-bold text-ink">{L(b.name)}</span>
                      <span className="block truncate text-[13px] font-semibold text-primary-800">{L(b.type)}</span>
                      <span className="block truncate text-[12.5px] text-muted">{L(b.city)} · {b.phone}</span>
                    </span>
                    <ChevronRight size={18} className="shrink-0 text-emerald-700 transition group-hover:translate-x-0.5" />
                  </Link>
                </li>
              ))}
            </ul>
          </Card>
        </div>
      </div>
    );
  }

  const liveLots = lots.filter((l) => l.quantityKg > 0);
  const featuredLots = liveLots.slice(0, 3);
  const openOrders = orders.filter((o) => o.escrowStatus !== 'released');
  const completedOrders = orders.filter((o) => o.escrowStatus === 'released');
  const totalEscrowTk = orders.reduce((sum, o) => sum + (o.totalTk || 0), 0);
  const totalKg = orders.reduce((sum, o) => sum + (o.quantityKg || 0), 0);
  const estCreditTk = Math.max(25000, completedOrders.length * 15000 + openOrders.length * 10000);
  const [acceptedBids, setAcceptedBids] = useState({});
  const [exported, setExported] = useState(false);

  const exportCsv = () => {
    const rows = [
      ['order_id', 'lot_id', 'qty_kg', 'total_tk', 'escrow_status'],
      ...orders.map((o) => [o.id, o.lotId, o.quantityKg, o.totalTk || 0, o.escrowStatus]),
    ];
    const csv = rows.map((r) => r.join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `agros-buyer-orders.csv`;
    a.click();
    URL.revokeObjectURL(url);
    setExported(true);
    setTimeout(() => setExported(false), 2500);
  };

  return (
    <div className="space-y-6">
      {/* Hero Banner */}
      <div className="relative overflow-hidden rounded-[28px] bg-gradient-to-br from-primary-950 via-emerald-900 to-teal-800 p-6 text-white shadow-lg sm:p-8">
        <div aria-hidden className="pointer-events-none absolute -right-16 -top-20 h-72 w-72 rounded-full bg-paddy-300/20 blur-3xl motion-safe:animate-pulse" />
        <div aria-hidden className="pointer-events-none absolute -bottom-24 left-12 h-56 w-56 rounded-full bg-teal-400/15 blur-3xl" />
        <ShoppingBag aria-hidden size={180} strokeWidth={1} className="pointer-events-none absolute -bottom-8 right-4 text-white/10" />
        <div className="relative">
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-full bg-white/15 px-3 py-1 text-[12px] font-bold tracking-wide text-white/95 ring-1 ring-white/25 backdrop-blur-xs">
              {current.type}
            </span>
            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-400/20 px-2.5 py-0.5 text-[11.5px] font-bold text-emerald-100 ring-1 ring-emerald-300/30">
              <ShieldCheck size={12} /> {T('এসক্রো সুরক্ষিত', 'Escrow Protected')}
            </span>
            {ctx.sample && <span className="rounded-full bg-amber-300 px-2.5 py-0.5 text-[11px] font-bold text-amber-950">DEMO</span>}
          </div>
          <h1 className="mt-2.5 text-[28px] font-bold leading-tight sm:text-[36px]">{current.name}</h1>
          <p className="mt-1 flex flex-wrap items-center gap-3 text-[14px] text-white/85">
            <span className="inline-flex items-center gap-1"><MapPin size={14} />{current.city}</span>
            {current.phone && <span className="inline-flex items-center gap-1"><Phone size={14} />{current.phone}</span>}
          </p>
          <div className="mt-6 grid max-w-3xl grid-cols-2 gap-3 sm:grid-cols-4">
            {[
              [liveLots.length, T('লাইভ লট', 'live lots'), ''],
              [openOrders.length, T('চলমান অর্ডার', 'active orders'), ''],
              [Math.round(totalKg), T('কেজি অর্ডার', 'kg ordered'), ''],
              [Math.round(totalEscrowTk / 1000), T('হাজার ৳ লেনদেন', 'k Tk volume'), '৳'],
            ].map(([val, label, prefix]) => (
              <div key={label} className="rounded-2xl bg-white/12 p-3.5 ring-1 ring-white/20 backdrop-blur-sm transition hover:bg-white/16">
                <p className="font-display text-[24px] font-bold leading-none tabular sm:text-[26px]">
                  {prefix}<CountUp value={val} />
                </p>
                <p className="mt-1 text-[12px] text-white/80">{label}</p>
              </div>
            ))}
          </div>
        </div>
      </div>

      {ctx.me && (
        <Note tone={ctx.me.status === 'active' ? 'ok' : 'gold'}>
          <span className="flex flex-wrap items-center justify-between gap-2">
            <span>{T(`অ্যাকাউন্ট: ${ctx.me.name}`, `Account: ${ctx.me.name}`)}</span>
            <Button variant="ghost" className="!h-8 text-[13px]" onClick={logout}><LogOut size={14} />{T('সাইন আউট', 'Sign out')}</Button>
          </span>
        </Note>
      )}

      {/* Quick Action Cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[
          { to: '/buyer/lots', icon: ShoppingBag, title: T('ফসলের লট ও কেনাকাটা', 'Crop lots & buying'), desc: T(`${num(liveLots.length, lang)}টি যাচাইকৃত লট সরাসরি কৃষকের কাছ থেকে।`, `${num(liveLots.length, lang)} verified lots directly from farmers.`), tone: 'bg-emerald-50 text-emerald-700 ring-emerald-200/70' },
          { to: '/buyer/orders', icon: PackageCheck, title: T('আমার অর্ডার', 'My orders'), desc: T(`${num(orders.length, lang)}টি অর্ডার (${num(completedOrders.length, lang)}টি সম্পন্ন)।`, `${num(orders.length, lang)} orders (${num(completedOrders.length, lang)} completed).`), tone: 'bg-sky-50 text-sky-700 ring-sky-200/70' },
          { to: '/buyer/profile', icon: Briefcase, title: T('প্রোফাইল ও গিগ', 'Profile & gigs'), desc: T(`${num(customGigs.length, lang)}টি সক্রিয় ক্রয় গিগ ও B2B বিড।`, `${num(customGigs.length, lang)} active demand gigs & B2B bids.`), tone: 'bg-amber-50 text-amber-800 ring-amber-200/70' },
          { to: '/buyer/truck', icon: Truck, title: T('ট্রাক বুক', 'Book a truck'), desc: T('পুলড ৩–৫ টন বা চার্টার্ড ট্রাক বুক করুন।', 'Book pooled 3–5 ton or chartered trucks.'), tone: 'bg-teal-50 text-teal-700 ring-teal-200/70' },
        ].map((item, i) => (
          <Link
            key={item.to}
            to={item.to}
            style={{ animation: `fadeUp .35s ${i * 0.05}s both` }}
            className="surface-card group flex flex-col justify-between rounded-2xl border border-border bg-white p-5 transition hover:-translate-y-1 hover:border-emerald-400 hover:shadow-md"
          >
            <div>
              <span className={`grid h-11 w-11 place-items-center rounded-xl ring-1 transition-transform group-hover:scale-105 ${item.tone}`}>
                <item.icon size={20} />
              </span>
              <h2 className="mt-3 text-[16px] font-bold text-ink">{item.title}</h2>
              <p className="mt-1 text-[13px] leading-5 text-muted">{item.desc}</p>
            </div>
            <span className="mt-4 inline-flex items-center gap-1 text-[13px] font-bold text-primary-700">
              {T('খুলুন', 'Open')} <ChevronRight size={15} className="transition group-hover:translate-x-0.5" />
            </span>
          </Link>
        ))}
      </div>

      {/* Live Orders Timeline + Active Demand Gigs */}
      <div className="grid gap-5 lg:grid-cols-2">
        <Card className="p-5 bg-white space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-[18px] font-bold text-ink">{T('চলমান অর্ডার ও ডেলিভারি ধাপ', 'Live orders & fulfillment')}</h2>
              <p className="text-[13px] text-muted">{T('এসক্রো সুরক্ষিত অর্ডারের সর্বশেষ অবস্থা', 'Latest status of your escrow-protected orders')}</p>
            </div>
            <Link to="/buyer/orders" className="inline-flex items-center gap-1 text-[13px] font-bold text-primary-700 hover:underline">
              {T('সব দেখুন', 'View all')} <ArrowUpRight size={14} />
            </Link>
          </div>
          {orders.length === 0 ? (
            <p className="rounded-xl bg-canvas p-4 text-[13.5px] text-muted">{T('এখনো কোনো অর্ডার নেই। ফসলের লট থেকে শুরু করুন।', 'No orders yet. Start from Crop lots.')}</p>
          ) : (
            <div className="space-y-3">
              {orders.slice(0, 3).map((ord) => {
                const lot = lots.find((l) => l.id === ord.lotId);
                const stepIdx = orderPipelineStep(ord);
                const pct = Math.round(((stepIdx + 1) / PIPELINE.length) * 100);
                const released = ord.escrowStatus === 'released';
                return (
                  <div key={ord.id} className="rounded-2xl border border-border bg-canvas/60 p-3.5 space-y-2.5 transition hover:border-emerald-300">
                    <div className="flex items-center gap-3">
                      {lot ? (
                        <CropPicture
                          crop={lot.cropId}
                          alt={L(lot.crop)}
                          className="h-12 w-12 shrink-0 rounded-xl border border-border/70"
                          sizes="48px"
                          fallback={<img src={cropImageFor(lot.cropId, L(lot.crop))} alt={L(lot.crop)} className="h-12 w-12 shrink-0 rounded-xl object-cover" />}
                        />
                      ) : (
                        <span className="grid h-12 w-12 shrink-0 place-items-center rounded-xl bg-emerald-100 text-emerald-800"><PackageCheck size={20} /></span>
                      )}
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-[11px] font-bold text-primary-700">{ord.id}</span>
                          <Badge tone={released ? 'green' : 'amber'}>
                            {released ? T('সম্পন্ন', 'Released') : T('এসক্রো লকড', 'Escrow Locked')}
                          </Badge>
                        </div>
                        <p className="truncate text-[14.5px] font-bold text-ink">
                          {lot ? L(lot.crop) : ord.lotId} · {num(ord.quantityKg, lang)} kg
                        </p>
                      </div>
                      <span className="shrink-0 text-[14.5px] font-extrabold text-primary-900">৳{num(ord.totalTk || 0, lang)}</span>
                    </div>
                    <div>
                      <div className="flex items-center justify-between text-[11.5px] font-semibold text-muted mb-1">
                        <span>{T(PIPELINE[stepIdx]?.bn ?? 'সংগ্রহ', PIPELINE[stepIdx]?.en ?? 'Harvested')}</span>
                        <span>{num(pct, lang)}%</span>
                      </div>
                      <div className="h-1.5 overflow-hidden rounded-full bg-white ring-1 ring-border/60">
                        <div className={`h-full rounded-full transition-all duration-500 ${released ? 'bg-emerald-600' : 'bg-primary-600'}`} style={{ width: `${pct}%` }} />
                      </div>
                      {/* P5: 30/70 Milestone Escrow + Freshness SLA */}
                      <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[11px] font-semibold">
                        <span className="inline-flex items-center gap-1 rounded-full bg-white px-2 py-0.5 text-primary-900 ring-1 ring-border">
                          <ShieldCheck size={11} className="text-emerald-700" />
                          {released
                            ? T('৩০/৭০ এসক্রো ১০০% মুক্ত', '30/70 Escrow: 100% released')
                            : stepIdx >= 2
                              ? T('এসক্রো: ৩০% ছাড় · ৭০% OTP-তে', 'Escrow: 30% on dispatch · 70% on OTP')
                              : T('এসক্রো: ১০০% সুরক্ষিত (৩০/৭০)', 'Escrow: 100% held (30/70 split)')}
                        </span>
                        {lot && lot.shelfLifeHours <= 72 && !released && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-amber-950">
                            <Timer size={11} />
                            {T(`SLA: ${num(lot.shelfLifeHours, lang)} ঘণ্টা বাকি`, `SLA: ${num(lot.shelfLifeHours, lang)}h left`)}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </Card>

        <Card className="p-5 bg-white space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-[18px] font-bold text-ink">{T('আমার ক্রয় গিগ (Demand Gigs)', 'Active demand gigs')}</h2>
              <p className="text-[13px] text-muted">{T('কৃষকদের কাছে আপনার নিয়মিত ক্রয় চাহিদা', 'Your recurring buying requirements sent to farmers')}</p>
            </div>
            <Link to="/buyer/profile" className="inline-flex items-center gap-1 text-[13px] font-bold text-primary-700 hover:underline">
              {T('গিগ যোগ করুন', 'Manage gigs')} <ArrowUpRight size={14} />
            </Link>
          </div>
          {/* P1: Reverse Auction / RFQ Bids preview on Demand Gigs */}
          <div className="space-y-3">
            {customGigs.slice(0, 3).map((g, gi) => {
              const matches = liveLots.filter((l) => l.crop.en.toLowerCase().includes(String(g.crop).toLowerCase().split(' ')[0])).length;
              const bestBidTk = Math.max(10, Number(g.targetTk || 30) - (gi === 0 ? 2 : 1));
              const bidder = gi === 0 ? T('বরেন্দ্র সমবায় · গোদাগাড়ী', 'Barind Co-op · Godagari') : T('উত্তরবঙ্গ ফার্মস · মিঠাপুকুর', 'North Bengal Farms · Mithapukur');
              const isAccepted = Boolean(acceptedBids[g.id]);
              return (
              <div key={g.id} className="rounded-2xl border border-emerald-200/80 bg-emerald-50/40 p-3.5 transition hover:border-emerald-400">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-mono text-[11px] font-bold text-emerald-800">{g.id}</span>
                      <span className="rounded-full bg-white px-2 py-0.5 text-[10.5px] font-bold text-emerald-800 ring-1 ring-emerald-200">
                        {T(`${num(matches, lang)}টি মিল`, `${num(matches, lang)} matching lot${matches === 1 ? '' : 's'}`)}
                      </span>
                      <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-[10.5px] font-bold text-amber-950">
                        <Gavel size={10} /> RFQ
                      </span>
                    </div>
                    <h3 className="mt-0.5 text-[15px] font-bold text-ink">{g.crop}</h3>
                    <p className="mt-0.5 text-[12.5px] text-muted">{g.upazila}, {g.district}</p>
                  </div>
                  <div className="text-right shrink-0">
                    <span className="block text-[15px] font-extrabold text-primary-900">৳{num(g.targetTk, lang)}/kg</span>
                    <span className="block text-[12px] font-semibold text-muted">{num(g.qtyKg, lang)} kg</span>
                  </div>
                </div>
                <p className="mt-2 flex items-center gap-1.5 text-[12px] text-emerald-900">
                  <Sparkles size={13} className="shrink-0 text-emerald-700" />
                  <span>{g.note}</span>
                </p>
                <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 rounded-xl bg-white px-3 py-2 text-[12px] ring-1 ring-emerald-200/70">
                  <span className="text-ink/85">
                    {T('সেরা বিড', 'Best bid')}: <b>৳{num(bestBidTk, lang)}/kg</b> · {bidder}
                  </span>
                  <button
                    type="button"
                    onClick={() => setAcceptedBids((prev) => ({ ...prev, [g.id]: true }))}
                    disabled={isAccepted}
                    className={`rounded-lg px-2.5 py-1 text-[11.5px] font-bold transition cursor-pointer ${
                      isAccepted ? 'bg-emerald-100 text-emerald-800 cursor-default' : 'bg-primary-700 text-white hover:bg-primary-800'
                    }`}
                  >
                    {isAccepted ? T('গৃহীত ✓', 'Accepted ✓') : T('বিড গ্রহণ করুন', 'Accept bid')}
                  </button>
                </div>
              </div>
              );
            })}
          </div>
        </Card>
      </div>

      {/* Featured Fresh Lots */}
      <div className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-[18px] font-bold text-ink">{T('আজকের সেরা যাচাইকৃত লট', 'Featured verified lots today')}</h2>
          <Link to="/buyer/lots" className="inline-flex items-center gap-1 text-[13px] font-bold text-primary-700 hover:underline">
            {T('সব লট দেখুন', 'Browse all lots')} <ArrowUpRight size={14} />
          </Link>
        </div>
        <div className="grid gap-4 md:grid-cols-3">
          {featuredLots.map((lot) => (
            <Link
              key={lot.id}
              to="/buyer/lots"
              className="surface-card group overflow-hidden rounded-2xl border border-border bg-white transition hover:-translate-y-1 hover:border-emerald-400 hover:shadow-md"
            >
              <div className="relative h-36 overflow-hidden">
                <CropPicture
                  crop={lot.cropId}
                  alt={L(lot.crop)}
                  className="h-full w-full transition-transform duration-500 group-hover:scale-105"
                  sizes="340px"
                  fallback={<img src={cropImageFor(lot.cropId, L(lot.crop))} alt={L(lot.crop)} className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105" />}
                />
                <span className="absolute right-2.5 top-2.5 rounded-full bg-white/95 px-2.5 py-0.5 text-[11px] font-bold text-emerald-800 shadow-xs">
                  {T(`গ্রেড ${lot.grade}`, `Grade ${lot.grade}`)}
                </span>
              </div>
              <div className="p-4">
                <p className="font-mono text-[11px] font-bold text-primary-700">{lot.id}</p>
                <h3 className="text-[16px] font-bold text-ink">{L(lot.crop)}</h3>
                <p className="mt-0.5 flex items-center gap-1 text-[12.5px] text-muted"><MapPin size={12} />{L(lot.upazila)}, {L(lot.district)}</p>
                <div className="mt-3 flex items-center justify-between border-t border-border/60 pt-2.5 text-[13.5px]">
                  <span className="font-extrabold text-primary-900">৳{num(lot.farmGatePriceTk, lang)}/kg</span>
                  <span className="inline-flex items-center gap-1 text-[12px] font-semibold text-muted">
                    <Clock size={12} /> {num(lot.quantityKg, lang)} kg
                  </span>
                </div>
              </div>
            </Link>
          ))}
        </div>
      </div>

      {/* Credit Line Preview + Repeat-Order Templates + CSV Export */}
      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="p-5 bg-white space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-[14px] font-bold text-ink">
              <Landmark size={17} className="text-emerald-700" />
              {T('সম্ভাব্য ক্রেডিট সীমা', 'Working-capital preview')}
            </span>
            <Tags list={['RULE', 'DEMO']} />
          </div>
          <p className="font-display text-[28px] font-extrabold leading-none text-primary-900">৳{num(estCreditTk, lang)}</p>
          <p className="text-[12.5px] leading-5 text-muted">
            {T('এসক্রো ইতিহাসের ভিত্তিতে আনুমানিক সীমা। আসল ঋণ অংশীদার ব্যাংক যাচাই করে দেয়।', 'Estimated from escrow history. Actual credit is approved by a partner bank.')}
          </p>
        </Card>

        <Card className="p-5 bg-white space-y-2.5">
          <p className="inline-flex items-center gap-1.5 text-[14px] font-bold text-ink">
            <Repeat size={17} className="text-teal-700" />
            {T('নিয়মিত রি-অর্ডার টেমপ্লেট', 'Repeat-order templates')}
          </p>
          <div className="space-y-1.5 text-[12.5px]">
            {[
              { name: T('সাপ্তাহিক টমেটো · ৩০০ কেজি', 'Weekly Tomato · 300 kg'), to: '/buyer/lots' },
              { name: T('পাক্ষিক আলু · ৫০০ কেজি', 'Bi-weekly Potato · 500 kg'), to: '/buyer/lots' },
            ].map((tpl) => (
              <Link key={tpl.name} to={tpl.to} className="flex items-center justify-between rounded-xl bg-canvas px-3 py-2 font-semibold text-ink transition hover:bg-emerald-50 hover:text-emerald-900">
                <span>{tpl.name}</span>
                <ChevronRight size={14} />
              </Link>
            ))}
          </div>
        </Card>

        <Card className="p-5 bg-white flex flex-col justify-between gap-3">
          <div>
            <p className="inline-flex items-center gap-1.5 text-[14px] font-bold text-ink">
              <Download size={17} className="text-primary-700" />
              {T('অর্ডার ও ট্রেসাবিলিটি এক্সপোর্ট', 'Batch traceability export')}
            </p>
            <p className="mt-1 text-[12.5px] leading-5 text-muted">
              {T('অডিট বা হিসাবের জন্য সব অর্ডার CSV ফরম্যাটে ডাউনলোড করুন।', 'Download all order IDs, lot references and escrow status as CSV.')}
            </p>
          </div>
          <Button type="button" variant="secondary" onClick={exportCsv} className="w-full justify-center">
            <Download size={15} />
            {exported ? T('ডাউনলোড হয়েছে ✓', 'Downloaded ✓') : T('CSV ডাউনলোড করুন', 'Export orders CSV')}
          </Button>
        </Card>
      </div>

      {/* Buyer Value Summary */}
      <Card className="bg-emerald-50/60 border border-emerald-200/80 p-4">
        <div className="flex flex-wrap items-center gap-4 text-[13.5px] text-emerald-950">
          <span className="inline-flex items-center gap-1.5 font-bold"><TrendingUp size={16} className="text-emerald-700" />{T('মধ্যস্বত্বভোগী ছাড়া সরাসরি ক্রয়', 'Direct farm-gate buying')}</span>
          <span className="inline-flex items-center gap-1.5"><CheckCircle2 size={15} className="text-emerald-700" />{T('QR পাসপোর্ট ও SHA-256 হ্যাশ যাচাই', 'QR passport & SHA-256 verification')}</span>
          <span className="inline-flex items-center gap-1.5"><ShieldCheck size={15} className="text-emerald-700" />{T('ডেলিভারি OTP দিলে তবেই এসক্রো মুক্ত', 'Escrow releases only after OTP confirmation')}</span>
        </div>
      </Card>

      {!ctx.sample && !ctx.me && activeBuyer && (
        <div className="text-[12.5px] text-muted">{L(activeBuyer.name)}</div>
      )}
    </div>
  );
}

export function BuyerSamples() {
  const { T, L } = useStore();
  const { buyers } = usePostHarvest();
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h1 className="text-[22px] font-bold">{T('নমুনা ক্রেতা অ্যাকাউন্ট', 'Sample buyer accounts')}</h1>
          <p className="text-[14px] text-muted">{T('প্রতিটি নমুনা ক্রেতার নিজের আলাদা পোর্টাল পাতা আছে।', 'Each sample buyer opens in their own separate portal page.')}</p>
        </div>
        <Tags list={['DEMO']} />
      </div>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {buyers.map((b, i) => (
          <Link
            key={b.id}
            to={`/buyer/sample/${b.id}`}
            style={{ animation: `fadeUp .3s ${i * 0.04}s both` }}
            className="surface-card group relative overflow-hidden rounded-2xl border border-border bg-white p-4 transition hover:-translate-y-0.5 hover:border-emerald-400 hover:shadow-md"
          >
            <div className="flex items-start gap-3">
              <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-gradient-to-br from-emerald-900 to-teal-600 text-white shadow-sm transition-transform group-hover:scale-105">
                <ShoppingBag size={20} />
              </span>
              <div className="min-w-0">
                <p className="truncate text-[15px] font-bold text-ink">{L(b.name)}</p>
                <p className="truncate text-[13px] font-semibold text-primary-800">{L(b.type)}</p>
                <p className="mt-1 truncate text-[12.5px] text-muted">{L(b.city)} · {b.phone}</p>
              </div>
            </div>
          </Link>
        ))}
      </div>
    </div>
  );
}

export function BuyerSampleOpen() {
  const { id } = useParams();
  const { buyers } = usePostHarvest();
  const ctx = useOutletContext();
  const exists = buyers.some((b) => b.id === id);
  useEffect(() => { if (exists) ctx?.view?.(id); }, [id, exists]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!exists) return <Navigate to="/buyer/samples" replace />;
  return ctx?.sampleId === id ? <Navigate to="/buyer" replace /> : null;
}

export function BuyerSection({ section }) {
  const { T, L } = useStore();
  const { buyers, activeBuyer } = usePostHarvest();
  const ctx = useOutletContext() ?? {};

  if (!ctx.me && !ctx.sampleId) {
    return (
      <div className="space-y-4">
        <Card className="p-6 text-center">
          <h1 className="text-[20px] font-bold text-ink">{T('এই পাতা আপনার নিজের ক্রেতা অ্যাকাউন্টে চলে', 'This page runs on your own buyer account')}</h1>
          <p className="mt-1 text-[14px] text-muted">{T('সাইন ইন করুন, অথবা নিচের যেকোনো নমুনা ক্রেতা খুলে দেখুন।', 'Sign in, or open one of the sample buyers below to look around.')}</p>
          <div className="mt-4 flex flex-wrap justify-center gap-2">
            <Button to="/buyer">{T('সাইন ইন', 'Sign in')}</Button>
            <Button variant="secondary" to="/join?role=buyer">{T('অ্যাকাউন্ট খুলুন', 'Create an account')}</Button>
          </div>
        </Card>
        <BuyerSamples />
      </div>
    );
  }

  if (section === 'truck') {
    const who = ctx.me ? { id: ctx.me.id, role: 'buyer', name: ctx.me.name } : { id: activeBuyer.id, role: 'buyer', name: L(activeBuyer.name) };
    return <BookTruck customer={who} start={{ upazila: 'godagari' }} />;
  }

  const initialTab = section === 'profile' ? 'buyerProfile' : section === 'lots' ? 'lots' : section === 'orders' ? 'lots' : 'lots';
  return <BuyerMarket embedded initialTab={initialTab} buyersCount={buyers.length} />;
}
