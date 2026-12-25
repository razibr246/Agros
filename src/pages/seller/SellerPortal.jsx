import { useEffect, useState } from 'react';
import { Link, Navigate, useOutletContext, useParams } from 'react-router-dom';
import {
  Store, ClipboardList, Package, BarChart3, ChevronRight, MapPin,
  ShieldCheck, BadgeCheck, ArrowUpRight, Star, TrendingUp, Truck, Award, BookOpen, Plus, Check,
  Copy, AlertTriangle, FlaskConical,
} from 'lucide-react';
import { useStore } from '../../store';
import { useDokan } from '../../shop/dokanStore';
import { OPEN, LICENCES, categoryOf, sellerScore } from '../../engine/krishiDokan';
import { UPAZILAS } from '../../data/upazilas';
import { upazilaName } from '../../engine/upazilaIds';
import { num } from '../../engine/dates';
import { Card, Button, Tags, CountUp, Badge } from '../../components/ui';
import PasswordSignIn from '../../components/accounts/PasswordSignIn';
import SellerDesk from './SellerDesk';

const ORDER_SAY = {
  placed: ['নতুন', 'New'],
  accepted: ['নেওয়া হয়েছে', 'Accepted'],
  packed: ['প্যাক হয়েছে', 'Packed'],
  on_way: ['পথে / তৈরি', 'On the way'],
  delivered: ['পৌঁছেছে', 'Delivered'],
  cancelled: ['বাতিল', 'Cancelled'],
  refused: ['প্রত্যাখ্যাত', 'Refused'],
};

export function SellerOverview() {
  const { T, L, s } = useStore();
  const db = useDokan();
  const ctx = useOutletContext() ?? {};
  const shop = ctx.me ? db.sellers.find((x) => x.accountId === ctx.me.id) : ctx.sample;
  const udhaarKey = shop ? `agros:udhaar:${shop.id}` : null;
  const defaultUdhaar = () => [
    { id: 'U-1', name: 'রহিম উদ্দিন (Rahim)', amount: 1450, paid: false, note: 'ইউরিয়া ও বীজ বাকি' },
    { id: 'U-2', name: 'কামাল হোসেন (Kamal)', amount: 820, paid: true, note: 'মসুর বীজ' },
  ];
  const loadUdhaar = (key) => {
    if (!key) return defaultUdhaar();
    try {
      const saved = JSON.parse(localStorage.getItem(key) || 'null');
      if (Array.isArray(saved)) return saved;
    } catch { /* ignore */ }
    return defaultUdhaar();
  };
  const [udhaar, setUdhaar] = useState(() => loadUdhaar(udhaarKey));
  const [uName, setUName] = useState('');
  const [uAmt, setUAmt] = useState('');
  const [copiedSlip, setCopiedSlip] = useState(null);
  useEffect(() => {
    setUdhaar(loadUdhaar(udhaarKey));
  }, [udhaarKey]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!shop) {
    return (
      <div className="space-y-6">
        <div className="relative overflow-hidden rounded-[28px] bg-gradient-to-br from-primary-950 via-teal-900 to-cyan-800 p-6 text-white shadow-lg sm:p-8">
          <div aria-hidden className="pointer-events-none absolute -right-16 -top-20 h-64 w-64 rounded-full bg-cyan-300/20 blur-3xl motion-safe:animate-pulse" />
          <p className="relative text-[12.5px] font-bold uppercase tracking-[0.16em] text-white/75">{T('কৃষি দোকান · বিক্রেতার নিজস্ব পোর্টাল', 'Krishi Dokan · Dedicated Seller Portal')}</p>
          <h1 className="relative mt-1 flex items-center gap-3 text-[30px] font-bold leading-tight sm:text-[38px]">
            <span className="grid h-12 w-12 place-items-center rounded-2xl bg-white/15 ring-1 ring-white/25"><Store size={26} /></span>
            {T('বিক্রেতার পাতা', 'Seller portal')}
          </h1>
          <p className="relative mt-2 max-w-2xl text-[15.5px] leading-7 text-white/90">
            {T('বীজ, সার, বালাইনাশক, যন্ত্র বা নিত্যপণ্যের দোকান খুলুন। নিজের দামে পণ্য দিন এবং কৃষকের অর্ডার সাথে সাথে নিন।', 'Open a seed, fertiliser, crop protection, tool or grocery shop. Set your own price and receive farmers’ orders instantly.')}
          </p>
        </div>

        <div className="grid min-w-0 gap-5 lg:grid-cols-2">
          <Card className="min-w-0 overflow-hidden p-5">
            <h2 className="text-[18px] font-bold">{T('নিজের দোকানে ঢুকুন, বা নতুন দোকান খুলুন', 'Open your own shop, or start a new one')}</h2>
            <div className="mt-4">
              <PasswordSignIn fixedRole="seller" home="/seller" />
            </div>
          </Card>

          <Card className="min-w-0 overflow-hidden p-5">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-[18px] font-bold">{T('নমুনা দোকান', 'Sample shops')}</h2>
              <Tags list={['DEMO']} />
            </div>
            <p className="mt-1 text-[13.5px] text-muted">{T('প্রতিটি নমুনা দোকান তার নিজের আলাদা বিক্রেতা পোর্টালে খোলে।', 'Each sample shop opens in its own separate seller portal.')}</p>
            <ul className="mt-3 space-y-2">
              {db.sellers.map((x) => (
                <li key={x.id}>
                  <Link
                    to={`/seller/sample/${x.id}`}
                    className="group flex items-center gap-3 rounded-2xl border border-border bg-white p-3.5 transition hover:-translate-y-0.5 hover:border-teal-400 hover:bg-teal-50/60 hover:shadow-sm"
                  >
                    <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-teal-100 text-teal-800"><Store size={20} /></span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[15px] font-bold text-ink">{L(x.name)}</span>
                      <span className="block truncate text-[12.5px] text-muted">{L(UPAZILAS[x.upazila]?.name ?? { bn: upazilaName(x.upazila, 'bn'), en: upazilaName(x.upazila, 'en') })}</span>
                    </span>
                    <ChevronRight size={18} className="shrink-0 text-teal-700 transition group-hover:translate-x-0.5" />
                  </Link>
                </li>
              ))}
            </ul>
          </Card>
        </div>
      </div>
    );
  }

  const orders = db.orders.filter((o) => o.sellerId === shop.id);
  const openOrders = orders.filter((o) => OPEN.has(o.status));
  const listings = db.listings.filter((l) => l.sellerId === shop.id);
  const score = sellerScore(db.orders, shop.id);
  const place = UPAZILAS[shop.upazila]?.name ?? { bn: upazilaName(shop.upazila, 'bn'), en: upazilaName(shop.upazila, 'en') };
  const licenceEntries = Object.entries(LICENCES).map(([k, v]) => ({
    key: k,
    label: v,
    state: shop.licences?.[k]?.number ? (shop.licences[k].checkedBy ? 'checked' : 'given') : 'none',
    number: shop.licences?.[k]?.number || '',
  }));
  const checkedLicCount = licenceEntries.filter((l) => l.state === 'checked').length;
  const trustScore = Math.min(99, 62 + checkedLicCount * 12 + (score.stars ? Math.round(score.stars * 2) : 6));
  const saveUdhaar = (next) => {
    setUdhaar(next);
    try { if (udhaarKey) localStorage.setItem(udhaarKey, JSON.stringify(next)); } catch { /* ignore */ }
  };
  const addUdhaar = (e) => {
    e.preventDefault();
    const amt = Math.round(Number(uAmt));
    if (!uName.trim() || !amt || amt <= 0) return;
    saveUdhaar([{ id: `U-${Date.now()}`, name: uName.trim(), amount: amt, paid: false, note: '' }, ...udhaar]);
    setUName('');
    setUAmt('');
  };
  const openUdhaarTotal = udhaar.filter((x) => !x.paid).reduce((sum, x) => sum + x.amount, 0);

  const lowStockItems = listings.filter((l) => !categoryOf(l.category)?.service && l.stock <= 10);
  const lowStock = lowStockItems.length;
  const copyText = (key, text) => {
    try { navigator.clipboard?.writeText(text); } catch { /* ignore */ }
    setCopiedSlip(key);
    setTimeout(() => setCopiedSlip(null), 2000);
  };
  const hiddenCount = listings.filter((l) => l.hidden).length;
  const catCounts = listings.reduce((acc, l) => {
    acc[l.category] = (acc[l.category] || 0) + 1;
    return acc;
  }, {});
  const catEntries = Object.entries(catCounts).sort((a, b) => b[1] - a[1]);

  return (
    <div className="space-y-6">
      {(lowStock > 0 || hiddenCount > 0 || openOrders.length > 0) && (
        <div className="flex flex-wrap items-center gap-2.5 rounded-2xl border border-teal-200/80 bg-white px-4 py-2.5 text-[13px] shadow-2xs">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-teal-700 px-2.5 py-0.5 text-[11px] font-bold text-white">
            {T('দোকানের অবস্থা', 'Shop pulse')}
          </span>
          {openOrders.length > 0 && (
            <Link to="/seller/orders" className="font-bold text-amber-900 underline-offset-2 hover:underline">
              {T(`${num(openOrders.length, s.lang)}টি অর্ডার অপেক্ষমান`, `${num(openOrders.length, s.lang)} order(s) waiting`)}
            </Link>
          )}
          {lowStock > 0 && (
            <Link to="/seller/products" className="font-semibold text-rose-800 underline-offset-2 hover:underline">
              {T(`${num(lowStock, s.lang)}টি পণ্যের মজুত কম`, `${num(lowStock, s.lang)} low-stock item(s)`)}
            </Link>
          )}
          {hiddenCount > 0 && (
            <span className="text-muted">
              {T(`${num(hiddenCount, s.lang)}টি লুকানো পণ্য`, `${num(hiddenCount, s.lang)} hidden`)}
            </span>
          )}
          {catEntries.length > 0 && (
            <div className="ml-auto hidden flex-wrap gap-1.5 sm:flex">
              {catEntries.slice(0, 4).map(([catId, count]) => {
                const c = categoryOf(catId);
                return (
                  <span key={catId} className="rounded-full bg-canvas px-2.5 py-0.5 text-[11.5px] font-semibold text-ink/80 ring-1 ring-border">
                    {c ? T(c.bn, c.en) : catId}: {num(count, s.lang)}
                  </span>
                );
              })}
            </div>
          )}
        </div>
      )}
      {/* Hero Banner */}
      <div className="relative overflow-hidden rounded-[28px] bg-gradient-to-br from-primary-950 via-teal-900 to-cyan-800 p-6 text-white shadow-lg sm:p-8">
        <div aria-hidden className="pointer-events-none absolute -right-16 -top-20 h-72 w-72 rounded-full bg-cyan-300/20 blur-3xl motion-safe:animate-pulse" />
        <div aria-hidden className="pointer-events-none absolute -bottom-24 left-12 h-56 w-56 rounded-full bg-emerald-400/15 blur-3xl" />
        <Store aria-hidden size={180} strokeWidth={1} className="pointer-events-none absolute -bottom-8 right-4 text-white/10" />
        <div className="relative">
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-full bg-white/15 px-3 py-1 text-[12px] font-bold text-white/95 ring-1 ring-white/25 backdrop-blur-xs">
              {T('কৃষি দোকান · বিক্রেতা', 'Krishi Dokan · Seller')}
            </span>
            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-400/20 px-2.5 py-0.5 text-[11.5px] font-bold text-emerald-100 ring-1 ring-emerald-300/30">
              <ShieldCheck size={12} /> {T('নিজের দামে বিক্রি (OWN)', 'Own Pricing (OWN)')}
            </span>
            {shop.sample && <span className="rounded-full bg-amber-300 px-2.5 py-0.5 text-[11px] font-bold text-amber-950">DEMO</span>}
          </div>
          <h1 className="mt-2.5 text-[28px] font-bold leading-tight sm:text-[36px]">{L(shop.name)}</h1>
          <p className="mt-1 flex flex-wrap items-center gap-3 text-[14px] text-white/85">
            <span className="inline-flex items-center gap-1.5"><MapPin size={14} />{L(place)}</span>
            {score.stars != null && (
              <span className="inline-flex items-center gap-1 text-amber-200 font-semibold">
                <Star size={14} className="fill-amber-300 text-amber-300" />
                {num(score.stars, s.lang, { dp: 1 })} ({num(score.ratings, s.lang)})
              </span>
            )}
          </p>
          <div className="mt-6 grid max-w-3xl grid-cols-2 gap-3 sm:grid-cols-4">
            {[
              [openOrders.length, T('নতুন অর্ডার', 'open orders'), ''],
              [listings.length, T('তালিকাভুক্ত পণ্য', 'products'), ''],
              [score.delivered, T('পৌঁছেছে', 'delivered'), ''],
              [score.sales, T('মোট বিক্রি', 'delivered sales'), '৳'],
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

      {/* Quick Action Cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
        {[
          { to: '/seller/orders', icon: ClipboardList, title: T('অর্ডার', 'Orders'), desc: T(`${num(openOrders.length, s.lang)}টি চলমান অর্ডার ব্যবস্থাপনা।`, `Manage ${num(openOrders.length, s.lang)} open orders.`), tone: 'bg-teal-50 text-teal-700 ring-teal-200/70' },
          { to: '/seller/products', icon: Package, title: T('পণ্য তালিকা', 'Products'), desc: T(`${num(listings.length, s.lang)}টি পণ্য · নিজের দামে যোগ বা সম্পাদনা।`, `${num(listings.length, s.lang)} items · add or edit at your own price.`), tone: 'bg-emerald-50 text-emerald-700 ring-emerald-200/70' },
          { to: '/seller/fertiliser', icon: FlaskConical, title: T('সার বিক্রি', 'Fertiliser'), desc: T('সরকারি দাম বসানো আছে; মূল্যতালিকা, মেমো ও বিক্রির খাতা।', 'Government prices filled in; price board, memos and sales register.'), tone: 'bg-lime-50 text-lime-800 ring-lime-200/70' },
          { to: '/seller/shop', icon: Store, title: T('দোকান ও লাইসেন্স', 'Shop & licences'), desc: T('ডেলিভারি খরচ ও সরকারি লাইসেন্স নম্বর।', 'Delivery fees & licence numbers.'), tone: 'bg-sky-50 text-sky-700 ring-sky-200/70' },
          { to: '/seller/sales', icon: BarChart3, title: T('বিক্রির হিসাব', 'Sales'), desc: T(`মোট বিক্রি ৳${num(score.sales, s.lang)}।`, `Total delivered sales ৳${num(score.sales, s.lang)}.`), tone: 'bg-amber-50 text-amber-800 ring-amber-200/70' },
        ].map((item, i) => (
          <Link
            key={item.to}
            to={item.to}
            style={{ animation: `fadeUp .35s ${i * 0.05}s both` }}
            className="surface-card group flex flex-col justify-between rounded-2xl border border-border bg-white p-5 transition hover:-translate-y-1 hover:border-teal-400 hover:shadow-md"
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

      {/* Recent Orders & Shop Licences */}
      <div className="grid gap-5 lg:grid-cols-2">
        <Card className="p-5 bg-white space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-[18px] font-bold text-ink">{T('সাম্প্রতিক অর্ডার', 'Recent orders')}</h2>
              <p className="text-[13px] text-muted">{T('কৃষকের অর্ডার আসা মাত্রই এখানে দেখা যায়', 'Farmers’ orders appear here the moment placed')}</p>
            </div>
            <Link to="/seller/orders" className="inline-flex items-center gap-1 text-[13px] font-bold text-primary-700 hover:underline">
              {T('সব অর্ডার', 'All orders')} <ArrowUpRight size={14} />
            </Link>
          </div>
          {orders.length === 0 ? (
            <p className="rounded-xl bg-canvas p-4 text-[13.5px] text-muted">{T('এখনো কোনো অর্ডার আসেনি।', 'No orders yet.')}</p>
          ) : (
            <ul className="space-y-2.5">
              {orders.slice(0, 4).map((o) => (
                <li key={o.id} className="rounded-2xl border border-border bg-canvas/60 p-3.5 transition hover:border-teal-300">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-[11.5px] font-bold text-primary-700">{o.id}</span>
                      <Badge tone={o.status === 'delivered' ? 'green' : o.status === 'placed' ? 'amber' : 'slate'}>
                        {T(...(ORDER_SAY[o.status] || [o.status, o.status]))}
                      </Badge>
                    </div>
                    <span className="text-[15px] font-extrabold text-primary-900">৳{num(o.total, s.lang)}</span>
                  </div>
                  <p className="mt-1.5 text-[13.5px] font-medium text-ink">
                    {o.buyer?.name} · {o.items.map((it) => `${L(it.name)} × ${num(it.qty, s.lang)}`).join(', ')}
                  </p>
                  <div className="mt-1.5 flex items-center justify-between gap-2 text-[12px] text-muted">
                    <span className="flex items-center gap-1.5">
                      <Truck size={12} />
                      {o.method === 'onsite' ? T('জমিতে যন্ত্র নিয়ে যাওয়া', 'Take machine to field') : o.method === 'delivery' ? T('বাড়িতে ডেলিভারি', 'Home delivery') : T('দোকান থেকে সংগ্রহ', 'Shop pickup')}
                      {' · '}
                      {o.pay === 'escrow' ? T('এসক্রো সুরক্ষিত', 'Escrow protected') : T('পেলে টাকা', 'Cash on delivery')}
                    </span>
                    <button
                      type="button"
                      onClick={() => copyText(o.id, `${o.id} | ${o.buyer?.name} | ৳${o.total} | ${o.items.map((it) => `${it.name.en} x${it.qty}`).join(', ')}`)}
                      className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-white px-2 py-0.5 text-[11px] font-bold text-primary-800 ring-1 ring-border hover:bg-primary-50 cursor-pointer"
                    >
                      <Copy size={11} />
                      {copiedSlip === o.id ? T('কপি হয়েছে', 'Copied') : T('স্লিপ', 'SMS slip')}
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card className="p-5 bg-white space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-[18px] font-bold text-ink">{T('লাইসেন্স ও ডেলিভারি তথ্য', 'Licences & delivery')}</h2>
              <p className="text-[13px] text-muted">{T('উপজেলা কৃষি অফিস কাগজ দেখে সবুজ চিহ্ন দেয়', 'Upazila office marks verified papers green')}</p>
            </div>
            <Link to="/seller/shop" className="inline-flex items-center gap-1 text-[13px] font-bold text-primary-700 hover:underline">
              {T('সম্পাদনা', 'Manage')} <ArrowUpRight size={14} />
            </Link>
          </div>
          <ul className="space-y-2">
            {licenceEntries.map((lic) => (
              <li key={lic.key} className="flex items-center justify-between gap-2 rounded-xl border border-border bg-canvas/50 px-3.5 py-2.5 text-[13.5px]">
                <span className="font-semibold text-ink">{T(lic.label.bn, lic.label.en)}</span>
                {lic.state === 'checked' ? (
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11.5px] font-bold text-emerald-800">
                    <BadgeCheck size={13} /> {T('যাচাইকৃত', 'Verified')}
                  </span>
                ) : lic.state === 'given' ? (
                  <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-0.5 text-[11.5px] font-bold text-amber-900">
                    {T('দেখানো বাকি', 'Pending review')}
                  </span>
                ) : (
                  <span className="text-[12px] text-muted">{T('দেওয়া হয়নি', 'Not provided')}</span>
                )}
              </li>
            ))}
          </ul>
          <div className="grid grid-cols-2 gap-3 pt-1">
            <div className="rounded-xl bg-teal-50/70 p-3 text-[13px] ring-1 ring-teal-200/70">
              <p className="text-muted text-[12px]">{T('ডেলিভারি খরচ', 'Delivery fee')}</p>
              <p className="font-extrabold text-teal-950 text-[16px]">৳{num(shop.deliveryFee ?? 0, s.lang)}</p>
            </div>
            <div className="rounded-xl bg-emerald-50/70 p-3 text-[13px] ring-1 ring-emerald-200/70">
              <p className="text-muted text-[12px]">{T('ফ্রি ডেলিভারি', 'Free delivery over')}</p>
              <p className="font-extrabold text-emerald-950 text-[16px]">{shop.freeOver != null ? `৳${num(shop.freeOver, s.lang)}` : '—'}</p>
            </div>
          </div>
        </Card>
      </div>

      {/* P2: Verified Seller Trust Score + Digital Udhaar Ledger (বাকি খাতা) */}
      <div className="grid gap-5 lg:grid-cols-2">
        <Card className="p-5 bg-white space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="flex items-center gap-2 text-[18px] font-bold text-ink">
                <Award size={20} className="text-emerald-700" />
                {T('বিশ্বস্ততা স্কোর (Trust Score)', 'Verified seller trust score')}
              </h2>
              <p className="text-[13px] text-muted">{T('লাইসেন্স যাচাই, অর্ডার ও রেটিংয়ের ভিত্তিতে হিসাব', 'Calculated from verified licences, orders and ratings')}</p>
            </div>
            <span className="rounded-2xl bg-emerald-50 px-3.5 py-2 text-center ring-1 ring-emerald-200">
              <span className="block font-display text-[26px] font-extrabold leading-none text-emerald-800">{num(trustScore, s.lang)}</span>
              <span className="block text-[10.5px] font-bold uppercase tracking-wider text-emerald-700">/ 100</span>
            </span>
          </div>
          <div className="h-2.5 overflow-hidden rounded-full bg-canvas ring-1 ring-border/60">
            <div className="h-full rounded-full bg-gradient-to-r from-emerald-600 to-teal-500 transition-all duration-500" style={{ width: `${trustScore}%` }} />
          </div>
          <div className="grid grid-cols-3 gap-2.5 text-center text-[12.5px]">
            <div className="rounded-xl bg-canvas p-2.5">
              <p className="font-bold text-ink">{num(checkedLicCount, s.lang)}/{num(licenceEntries.length, s.lang)}</p>
              <p className="text-muted">{T('লাইসেন্স যাচাই', 'Licences')}</p>
            </div>
            <div className="rounded-xl bg-canvas p-2.5">
              <p className="font-bold text-ink">{num(score.delivered, s.lang)}</p>
              <p className="text-muted">{T('সম্পন্ন অর্ডার', 'Delivered')}</p>
            </div>
            <div className="rounded-xl bg-canvas p-2.5">
              <p className="font-bold text-ink">{score.stars != null ? num(score.stars, s.lang, { dp: 1 }) : '—'}</p>
              <p className="text-muted">{T('রেটিং', 'Rating')}</p>
            </div>
          </div>
        </Card>

        <Card className="p-5 bg-white space-y-4">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h2 className="flex items-center gap-2 text-[18px] font-bold text-ink">
                <BookOpen size={20} className="text-teal-700" />
                {T('ডিজিটাল বাকি খাতা (Udhaar Ledger)', 'Digital udhaar ledger')}
              </h2>
              <p className="text-[13px] text-muted">{T('কৃষকের বাকি ও পরিশোধের হিসাব রাখুন (এই ব্রাউজারে সংরক্ষিত)', 'Track customer credit & payments (saved in this browser)')}</p>
            </div>
            <span className="rounded-full bg-amber-100 px-3 py-1 text-[12px] font-bold text-amber-950">
              {T(`বাকি: ৳${num(openUdhaarTotal, s.lang)}`, `Due: ৳${num(openUdhaarTotal, s.lang)}`)}
            </span>
          </div>
          <form onSubmit={addUdhaar} className="flex flex-wrap gap-2">
            <input
              type="text"
              value={uName}
              onChange={(e) => setUName(e.target.value)}
              placeholder={T('কৃষকের নাম', 'Farmer name')}
              className="h-9 flex-1 min-w-[140px] rounded-xl border border-border bg-canvas px-3 text-[13px] outline-none focus:border-teal-500"
            />
            <input
              type="number"
              min="1"
              value={uAmt}
              onChange={(e) => setUAmt(e.target.value)}
              placeholder={T('টাকা ৳', 'Amount ৳')}
              className="h-9 w-28 rounded-xl border border-border bg-canvas px-3 text-[13px] outline-none focus:border-teal-500"
            />
            <button type="submit" className="inline-flex h-9 items-center gap-1 rounded-xl bg-teal-700 px-3 text-[13px] font-bold text-white hover:bg-teal-800 cursor-pointer">
              <Plus size={14} />{T('যোগ', 'Add')}
            </button>
          </form>
          <ul className="space-y-2 max-h-44 overflow-y-auto">
            {udhaar.map((entry) => (
              <li key={entry.id} className="flex items-center justify-between gap-2 rounded-xl border border-border bg-canvas/50 px-3 py-2 text-[13px]">
                <span className={`min-w-0 truncate font-semibold ${entry.paid ? 'line-through text-muted' : 'text-ink'}`}>{entry.name}</span>
                <div className="flex items-center gap-2 shrink-0">
                  <span className="font-bold text-primary-900">৳{num(entry.amount, s.lang)}</span>
                  <button
                    type="button"
                    onClick={() => saveUdhaar(udhaar.map((x) => (x.id === entry.id ? { ...x, paid: !x.paid } : x)))}
                    aria-label={entry.paid ? T('বাকি রাখুন', 'Mark unpaid') : T('পরিশোধিত চিহ্ন দিন', 'Mark paid')}
                    className={`inline-flex h-7 w-7 items-center justify-center rounded-lg border cursor-pointer ${entry.paid ? 'border-emerald-300 bg-emerald-100 text-emerald-800' : 'border-border bg-white text-muted hover:text-emerald-700'}`}
                  >
                    <Check size={14} />
                  </button>
                </div>
              </li>
            ))}
          </ul>
        </Card>
      </div>

      {/* Smart Reorder Alert */}
      {lowStockItems.length > 0 && (
        <Card className="border border-rose-200 bg-rose-50/50 p-4 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="flex items-center gap-2 text-[15px] font-bold text-rose-950">
              <AlertTriangle size={17} className="text-rose-700" />
              {T('দ্রুত রিস্টক তালিকা (কম মজুত)', 'Smart reorder list (low stock)')}
            </h2>
            <button
              type="button"
              onClick={() => copyText('restock', `Restock request (${L(shop.name)}): ${lowStockItems.map((i) => `${L(i.name)} (left: ${i.stock})`).join(', ')}`)}
              className="inline-flex items-center gap-1 rounded-lg bg-white px-3 py-1 text-[12px] font-bold text-rose-900 ring-1 ring-rose-300 hover:bg-rose-100 cursor-pointer"
            >
              <Copy size={13} />
              {copiedSlip === 'restock' ? T('কপি হয়েছে ✓', 'Copied ✓') : T('রিস্টক SMS কপি করুন', 'Copy restock SMS')}
            </button>
          </div>
          <div className="flex flex-wrap gap-2">
            {lowStockItems.map((item) => (
              <span key={item.id} className="rounded-full bg-white px-3 py-1 text-[12.5px] font-semibold text-rose-950 ring-1 ring-rose-200">
                {L(item.name)} · {T(`বাকি ${num(item.stock, s.lang)}`, `left ${num(item.stock, s.lang)}`)}
              </span>
            ))}
          </div>
        </Card>
      )}

      {/* Product Catalog Preview */}
      <div className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-[18px] font-bold text-ink">{T('দোকানের জনপ্রিয় পণ্য', 'Featured shop products')}</h2>
          <Link to="/seller/products" className="inline-flex items-center gap-1 text-[13px] font-bold text-primary-700 hover:underline">
            {T('সব পণ্য দেখুন', 'Manage all products')} <ArrowUpRight size={14} />
          </Link>
        </div>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {listings.slice(0, 6).map((l) => {
            const cat = categoryOf(l.category);
            return (
              <Link
                key={l.id}
                to="/seller/products"
                className="surface-card group flex items-center gap-3 rounded-2xl border border-border bg-white p-4 transition hover:-translate-y-0.5 hover:border-teal-400 hover:shadow-sm"
              >
                <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-teal-50 text-teal-700 ring-1 ring-teal-200/60 transition-transform group-hover:scale-105">
                  <Package size={19} />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[14.5px] font-bold text-ink">{L(l.name)}</p>
                  <p className="truncate text-[12px] text-muted">{cat ? T(cat.bn, cat.en) : l.category}{!cat?.service && ` · ${T('মজুত', 'stock')} ${num(l.stock, s.lang)}`}</p>
                </div>
                <span className="shrink-0 text-right">
                  <span className="block text-[15px] font-extrabold text-primary-900">৳{num(l.price, s.lang)}</span>
                  <span className="block text-[11px] text-muted">/{l.unit}</span>
                </span>
              </Link>
            );
          })}
        </div>
      </div>

      <Card className="bg-teal-50/60 border border-teal-200/80 p-4">
        <div className="flex flex-wrap items-center gap-4 text-[13.5px] text-teal-950">
          <span className="inline-flex items-center gap-1.5 font-bold"><TrendingUp size={16} className="text-teal-700" />{T('সব দাম বিক্রেতার নিজের (OWN)', 'All prices are set by the seller (OWN)')}</span>
          <span className="inline-flex items-center gap-1.5"><ShieldCheck size={15} className="text-teal-700" />{T('কৃষকের ৬-অঙ্কের কোডে হস্তান্তর', 'Handover verified by farmer’s 6-digit code')}</span>
        </div>
      </Card>
    </div>
  );
}

export function SellerSamples() {
  const { T, L } = useStore();
  const db = useDokan();
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h1 className="text-[22px] font-bold">{T('নমুনা দোকান', 'Sample shops')}</h1>
          <p className="text-[14px] text-muted">{T('প্রতিটি নমুনা দোকান তার নিজের আলাদা বিক্রেতা পোর্টালে খোলে।', 'Each sample shop opens in its own separate seller portal.')}</p>
        </div>
        <Tags list={['DEMO']} />
      </div>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {db.sellers.map((x, i) => (
          <Link
            key={x.id}
            to={`/seller/sample/${x.id}`}
            style={{ animation: `fadeUp .3s ${i * 0.04}s both` }}
            className="surface-card group rounded-2xl border border-border bg-white p-4 transition hover:-translate-y-0.5 hover:border-teal-400 hover:shadow-md"
          >
            <div className="flex items-start gap-3">
              <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-gradient-to-br from-teal-900 to-cyan-700 text-white shadow-sm transition-transform group-hover:scale-105">
                <Store size={20} />
              </span>
              <div className="min-w-0">
                <p className="truncate text-[15px] font-bold text-ink">{L(x.name)}</p>
                <p className="truncate text-[12.5px] text-muted">{L(UPAZILAS[x.upazila]?.name ?? { bn: upazilaName(x.upazila, 'bn'), en: upazilaName(x.upazila, 'en') })}</p>
              </div>
            </div>
          </Link>
        ))}
      </div>
    </div>
  );
}

export function SellerSampleOpen() {
  const { id } = useParams();
  const db = useDokan();
  const ctx = useOutletContext();
  const exists = db.sellers.some((x) => x.id === id);
  useEffect(() => { if (exists) ctx?.view?.(id); }, [id, exists]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!exists) return <Navigate to="/seller/samples" replace />;
  return ctx?.sampleId === id ? <Navigate to="/seller" replace /> : null;
}

export function SellerSection({ section }) {
  const { T } = useStore();
  const ctx = useOutletContext() ?? {};

  if (!ctx.me && !ctx.sampleId) {
    return (
      <div className="space-y-4">
        <Card className="p-6 text-center">
          <h1 className="text-[20px] font-bold text-ink">{T('এই পাতা আপনার নিজের দোকানে চলে', 'This page runs on your own shop')}</h1>
          <p className="mt-1 text-[14px] text-muted">{T('সাইন ইন করুন, অথবা নিচের যেকোনো নমুনা দোকান খুলে দেখুন।', 'Sign in, or open one of the sample shops below to look around.')}</p>
          <div className="mt-4 flex flex-wrap justify-center gap-2">
            <Button to="/seller">{T('সাইন ইন', 'Sign in')}</Button>
            <Button variant="secondary" to="/join?role=seller">{T('অ্যাকাউন্ট খুলুন', 'Create an account')}</Button>
          </div>
        </Card>
        <SellerSamples />
      </div>
    );
  }

  return <SellerDesk embedded initialTab={section} />;
}
