// কৃষি দোকান · /farmer/shop — everything a farm household buys, from local sellers, in one cart: seed, fertiliser,
// crop protection, tools, irrigation, feed, machine hire and daily groceries. Orders reach the seller's desk (/seller)
// at once; the farmer follows them here with a delivery code, keeps a monthly list, and sees every deal that is moving
// (shop, truck, machine, crop sale) in one place. Rules: engine/krishiDokan.js. State: shop/dokanStore.js.
import { useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ShoppingCart, Search, Store, Package, Repeat, Activity, Truck, Tractor, Wheat, Minus, Plus, BadgeCheck, ShieldAlert, Star, X } from 'lucide-react';
import { useStore } from '../../store';
import { PageHeader, Card, Tags, Note, Button, Input, EmptyState } from '../../components/ui';
import CropPicture from '../../components/CropPicture';
import { useSupply } from '../../supply/SupplyProvider';
import { dokan, useDokan, farmerActivity } from '../../shop/dokanStore';
import { CATEGORIES, categoryOf, search, addToCart, setQty, quote, licenceState, buyerCancel, rateOrder, dueItems, seasonNeeds, sellerScore, OPEN, isoToday } from '../../engine/krishiDokan';
import { num } from '../../engine/dates';

const STATUS = {
  placed: { bn: 'অর্ডার দেওয়া', en: 'Placed', cls: 'bg-amber-100 text-amber-900' },
  accepted: { bn: 'বিক্রেতা নিয়েছেন', en: 'Accepted', cls: 'bg-sky-100 text-sky-900' },
  packed: { bn: 'প্যাক হয়েছে', en: 'Packed', cls: 'bg-indigo-100 text-indigo-900' },
  on_way: { bn: 'পথে / নেওয়ার জন্য তৈরি', en: 'On the way / ready', cls: 'bg-violet-100 text-violet-900' },
  delivered: { bn: 'পেয়েছেন', en: 'Delivered', cls: 'bg-emerald-100 text-emerald-900' },
  cancelled: { bn: 'বাতিল', en: 'Cancelled', cls: 'bg-slate-100 text-slate-700' },
  refused: { bn: 'বিক্রেতা পারেননি', en: 'Refused', cls: 'bg-rose-100 text-rose-900' },
};
// Words for the other deals in the activity feed (truck, machine, sale post).
const OTHER = {
  requested: ['ট্রাক চাওয়া হয়েছে', 'Truck requested'], countered: ['চালক দাম বলেছেন', 'Driver named a price'], paid: ['টাকা এসক্রোতে', 'Paid into escrow'],
  at_pickup: ['চালক পৌঁছেছেন', 'Driver at pickup'], loaded: ['মাল তোলা হয়েছে', 'Loaded'], on_road: ['পথে আছে', 'On the road'], disputed: ['আপত্তি', 'Disputed'],
  asked: ['জিজ্ঞেস করা', 'Asked'], agreed: ['রাজি', 'Agreed'], done: ['কাজ শেষ', 'Done'], posted: ['পোস্ট দেওয়া', 'Posted'], sold: ['বিক্রি হয়েছে', 'Sold'], prebooked: ['আগাম বুক', 'Pre-booked'],
};
const UNIT = { kg: ['কেজি', 'kg'], g: ['গ্রাম', 'g'], litre: ['লিটার', 'litre'], ml: ['মিলি', 'ml'], packet: ['প্যাকেট', 'packet'], piece: ['টি', 'piece'], bag: ['বস্তা', 'bag'], hour: ['ঘণ্টা', 'hour'], day: ['দিন', 'day'], bigha: ['বিঘা', 'bigha'], dozen: ['ডজন', 'dozen'] };
const KIND_ICON = { shop: Store, truck: Truck, machine: Tractor, sell: Wheat, prebook: BadgeCheck };

export { STATUS as ORDER_STATUS };

export default function KrishiDokan() {
  const { T, L, farmer, upazila, s, chosen } = useStore();
  const db = useDokan();
  const sup = useSupply();
  const [params, setParams] = useSearchParams();
  const tab = params.get('tab') || 'shop';
  const go = (t) => setParams(t === 'shop' ? {} : { tab: t }, { replace: true });
  const [cat, setCat] = useState(null);
  const [q, setQ] = useState('');
  const [cart, setCart] = useState([]);
  const [method, setMethod] = useState('delivery');
  const [pay, setPay] = useState('cod');
  const [err, setErr] = useState('');
  const [placed, setPlaced] = useState([]);
  const [when, setWhen] = useState({}); // job day for each machine in the cart
  const n = (v) => num(v, 0, s.lang);
  const unit = (u) => T(UNIT[u]?.[0] ?? u, UNIT[u]?.[1] ?? u);
  const sellerOf = (id) => db.sellers.find((x) => x.id === id);
  const upz = upazila?.id;

  const shown = useMemo(() => search(db.listings, { q, category: cat, upazila: upz }, db.sellers), [db.listings, db.sellers, q, cat, upz]);
  const q2 = quote(cart, { listings: db.listings, sellers: db.sellers, upazila: upz, method });
  const myOrders = db.orders.filter((o) => o.buyer.id === farmer.id);
  const monthly = db.monthly[farmer.id] || [];
  const due = dueItems(monthly, isoToday());
  const needs = seasonNeeds({ crop: chosen?.crop?.id, stage: 'before' });
  const activity = farmerActivity(farmer.id, { bookings: sup.bookings });
  const count = cart.reduce((a, c) => a + c.qty, 0);

  const add = (l, k = 1) => { try { setCart(addToCart(cart, l, k)); setErr(''); } catch (e) { setErr(e.message); } };
  const change = (l, k) => { try { setCart(setQty(cart, l, k)); setErr(''); } catch (e) { setErr(e.message); } };
  const checkout = () => {
    try {
      const orders = dokan.placeOrders(cart, { buyer: { id: farmer.id, name: L(farmer.name) }, upazila: upz, method, pay, when, today: isoToday() });
      setPlaced(orders.map((o) => o.id)); setCart([]); setErr(''); go('orders');
    } catch (e) { setErr(e.message); }
  };
  const remember = (l) => { if (!monthly.some((m) => m.listingId === l.id)) dokan.setMonthly(farmer.id, [...monthly, { id: l.id, listingId: l.id, qty: 1, everyDays: 30, last: null }]); };

  const TABS = [
    ['shop', Store, T('দোকান', 'Shop')], ['cart', ShoppingCart, `${T('ঝুড়ি', 'Cart')}${count ? ` (${n(count)})` : ''}`],
    ['orders', Package, `${T('আমার অর্ডার', 'My orders')}${myOrders.filter((o) => OPEN.has(o.status)).length ? ` (${n(myOrders.filter((o) => OPEN.has(o.status)).length)})` : ''}`],
    ['monthly', Repeat, T('মাসিক তালিকা', 'Monthly list')], ['activity', Activity, T('সব লেনদেন', 'All my deals')],
  ];

  return (
    <div>
      <PageHeader eyebrow={T('কৃষি দোকান', 'Krishi Dokan')} title={T('চাষ আর ঘরের সব কেনাকাটা, এক জায়গায়', 'Everything for the farm and the home, in one place')}
        subtitle={T(`বীজ, সার, বালাইনাশক, যন্ত্র, মেশিন ভাড়া আর নিত্যপণ্য — ${L(upazila?.name ?? { bn: '', en: '' })} এলাকার বিক্রেতাদের কাছ থেকে, সরাসরি।`, `Seed, fertiliser, crop protection, tools, machine hire and daily groceries — straight from sellers around ${L(upazila?.name ?? { bn: '', en: '' })}.`)}
        tags={['OWN', 'DEMO']} />

      <div role="tablist" className="mb-4 flex flex-wrap gap-2">
        {TABS.map(([id, Icon, label]) => (
          <button key={id} type="button" role="tab" aria-selected={tab === id} onClick={() => go(id)}
            className={`inline-flex min-h-11 items-center gap-1.5 rounded-full px-4 text-[14px] font-semibold transition ${tab === id ? 'bg-primary-700 text-white shadow' : 'bg-white text-ink ring-1 ring-border hover:bg-primary-50'}`}>
            <Icon size={16} />{label}
          </button>
        ))}
      </div>
      {err && <Note tone="warn" className="mb-3">{err}</Note>}

      {tab === 'shop' && (
        <div className="space-y-4">
          <Card className="p-4">
            <label className="relative block">
              <Search size={18} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
              <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder={T('খুঁজুন: ধান বীজ, ইউরিয়া, চাল, স্প্রেয়ার…', 'Search: rice seed, urea, rice, sprayer…')} className="pl-10" aria-label={T('পণ্য খুঁজুন', 'Search products')} />
            </label>
            <div className="mt-3 flex gap-2 overflow-x-auto pb-1">
              <Chip on={!cat} onClick={() => setCat(null)}>{T('সব', 'All')}</Chip>
              {CATEGORIES.map((c) => <Chip key={c.id} on={cat === c.id} hint={needs.categories.includes(c.id)} onClick={() => setCat(c.id)}>{T(c.bn, c.en)}</Chip>)}
            </div>
            <p className="mt-2 text-[12.5px] text-muted">{T('সবুজ ফোঁটা: এই মৌসুমের কাজের জন্য সাধারণত লাগে (কোন পণ্য বা কতটা, তা আপনার ও অফিসের সিদ্ধান্ত)।', 'Green dot: usually needed for this season’s work (which product and how much is for you and the office to decide).')}</p>
          </Card>

          {cat === 'machine' && (
            <Note>{T('যন্ত্র ভাড়া এখানে তখনই আসে যখন কোনো আসল মালিক নিজে নাম ও দাম দেন। ততক্ষণ ', 'Machine hire shows here only when a real owner lists it with their own rate. Meanwhile ')}<Link to="/farmer/machines" className="font-bold underline">{T('যন্ত্র ভাড়ার হিসাব ও বুকিং', 'machine hire costs and bookings')}</Link>{T(' আর ', ' and ')}<Link to="/farmer/truck" className="font-bold underline">{T('ট্রাক ডাকুন', 'book a truck')}</Link>.</Note>
          )}

          {shown.length === 0 ? <EmptyState icon={Search} title={T('কিছু পাওয়া গেল না', 'Nothing found')} text={T('অন্য শব্দে খুঁজুন বা অন্য ভাগ বাছুন।', 'Try other words or another category.')} /> : (
            <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {shown.slice(0, 60).map((l) => {
                const sel = sellerOf(l.sellerId);
                const lic = licenceState(sel, l.category);
                const inCart = cart.find((c) => c.listingId === l.id)?.qty || 0;
                const service = categoryOf(l.category)?.service;
                const score = sellerScore(db.orders, l.sellerId);
                return (
                  <li key={l.id}>
                    <Card className="flex h-full flex-col gap-2 p-3.5">
                      <div className="flex gap-3">
                        <div className="h-16 w-16 shrink-0 overflow-hidden rounded-xl bg-primary-50">
                          {l.crop ? <CropPicture crop={l.crop} className="h-full w-full object-cover" sizes="64px" alt="" /> : <div className="grid h-full w-full place-items-center text-primary-700"><Package size={24} /></div>}
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="text-[15.5px] font-bold leading-tight">{L(l.name)}</p>
                          <p className="text-[12.5px] text-muted">{T(categoryOf(l.category)?.bn, categoryOf(l.category)?.en)}{(l.variety || l.grade || l.ingredient) && ` · ${l.variety || l.grade || l.ingredient}`}</p>
                          <p className="mt-0.5 text-[17px] font-extrabold text-primary-800">৳{n(l.price)} <span className="text-[12.5px] font-semibold text-muted">/ {unit(l.unit)}</span></p>
                        </div>
                      </div>
                      <p className="text-[12.5px] text-muted">
                        {L(sel?.name ?? { bn: '', en: '' })}{score.stars != null && <span className="ml-1 inline-flex items-center gap-0.5 text-amber-700"><Star size={11} fill="currentColor" />{num(score.stars, 1, s.lang)}</span>}
                        {!service && ` · ${T(`মজুত ${n(l.stock)}`, `${n(l.stock)} in stock`)}`}
                      </p>
                      {lic === 'checked' && <span className="inline-flex items-center gap-1 text-[12px] font-semibold text-emerald-800"><BadgeCheck size={13} />{T('লাইসেন্স অফিস দেখেছে', 'Licence seen by the office')}</span>}
                      {lic === 'given' && <span className="inline-flex items-center gap-1 text-[12px] font-semibold text-amber-800"><ShieldAlert size={13} />{T('লাইসেন্স নম্বর দেওয়া, অফিস এখনো দেখেনি', 'Licence number given, not yet seen by the office')}</span>}
                      <div className="mt-auto flex items-center justify-between gap-2">
                        <Tags list={[l.sample ? 'DEMO' : 'OWN']} />
                        <span className="flex items-center gap-1.5">
                          <button type="button" onClick={() => remember(l)} title={T('মাসিক তালিকায় রাখুন', 'Keep on the monthly list')} aria-label={T('মাসিক তালিকায় রাখুন', 'Keep on the monthly list')} className="grid h-10 w-10 place-items-center rounded-full ring-1 ring-border hover:bg-primary-50"><Repeat size={15} /></button>
                          {inCart ? <Stepper value={inCart} onMinus={() => change(l, inCart - 1)} onPlus={() => add(l)} n={n} /> :
                            <Button onClick={() => add(l)} disabled={!service && l.stock <= 0} className="!min-h-10 !px-3.5"><Plus size={15} />{T('ঝুড়িতে', 'Add')}</Button>}
                        </span>
                      </div>
                    </Card>
                  </li>
                );
              })}
            </ul>
          )}
          <Note tone="gold">{T('নমুনা দোকানের নাম আর দাম বানানো (DEMO), কোনো আসল দোকান বা সরকারি দাম নয়। আসল বিক্রেতা নিজের দাম নিজে দেন (OWN)। অর্ডার এখন একই ব্রাউজারের ট্যাবগুলোর মধ্যে যায়; ফোন থেকে ফোনে যেতে সার্ভার রুট লাগবে, যা এখনো বানানো হয়নি।', 'Sample shops’ names and prices are invented (DEMO), not any real shop or government price. Real sellers type their own prices (OWN). Orders travel between tabs of this browser for now; phone to phone needs a server route, which is not built yet.')}</Note>
        </div>
      )}

      {tab === 'cart' && (
        cart.length === 0 ? <EmptyState icon={ShoppingCart} title={T('ঝুড়ি খালি', 'Your cart is empty')} text={T('দোকান থেকে পণ্য যোগ করুন।', 'Add things from the shop.')} action={<Button onClick={() => go('shop')}>{T('দোকানে যান', 'Go to the shop')}</Button>} /> : (
          <div className="grid gap-4 lg:grid-cols-[1fr_340px]">
            <div className="space-y-3">
              {q2.groups.map((g) => (
                <Card key={g.sellerId} className="p-4">
                  <p className="text-[15px] font-bold">{L(sellerOf(g.sellerId)?.name ?? { bn: '', en: '' })}</p>
                  <p className="text-[12.5px] text-muted">{g.method === 'onsite' ? T('যন্ত্র আপনার জমিতে আসবে', 'The machine comes to your field') : g.method === 'delivery' ? T(`বাড়িতে পৌঁছে দেবে · খরচ ৳${n(g.fee)}`, `Home delivery · ৳${n(g.fee)}`) : g.canDeliver ? T('দোকান থেকে নেবেন', 'You collect from the shop') : T('এই দোকান আপনার উপজেলায় পৌঁছায় না: দোকান থেকে নিতে হবে', 'This shop does not deliver to your upazila: collect from the shop')}</p>
                  <ul className="mt-2 divide-y divide-border">
                    {g.items.map((it) => {
                      const l = db.listings.find((x) => x.id === it.listingId);
                      return (
                        <li key={it.listingId} className="flex items-center gap-3 py-2">
                          <span className="min-w-0 flex-1 text-[14px]"><b>{L(it.name)}</b><span className="block text-[12.5px] text-muted">৳{n(it.price)} / {unit(it.unit)}</span>
                            {categoryOf(l?.category)?.service && <label className="mt-1 block text-[12px] font-semibold">{T('কাজের দিন', 'Job day')}<input type="date" min={isoToday()} value={when[it.listingId] || ''} onChange={(e) => setWhen({ ...when, [it.listingId]: e.target.value })} className="ml-2 h-9 rounded-lg border border-border px-2" /></label>}</span>
                          <Stepper value={it.qty} onMinus={() => change(l, it.qty - 1)} onPlus={() => add(l)} n={n} />
                          <span className="w-20 text-right text-[14px] font-bold">৳{n(it.total)}</span>
                          <button type="button" onClick={() => change(l, 0)} aria-label={T('বাদ দিন', 'Remove')} className="grid h-9 w-9 place-items-center rounded-full hover:bg-rose-50"><X size={15} /></button>
                        </li>
                      );
                    })}
                  </ul>
                </Card>
              ))}
            </div>
            <Card className="h-fit p-4 lg:sticky lg:top-24">
              <p className="text-[15px] font-bold">{T('কীভাবে নেবেন', 'How you get it')}</p>
              <Choice value={method} onChange={setMethod} options={[['delivery', T('বাড়িতে', 'Delivery')], ['pickup', T('দোকান থেকে', 'Pickup')]]} />
              <p className="mt-3 text-[15px] font-bold">{T('কীভাবে দেবেন', 'How you pay')}</p>
              <Choice value={pay} onChange={setPay} options={[['cod', T('পেলে টাকা', 'Cash on delivery')], ['escrow', T('আগে, এসক্রোতে', 'Ahead, in escrow')]]} />
              <p className="mt-1 text-[12px] text-muted">{pay === 'escrow' ? T('টাকা ধরে রাখা হয়, আপনি কোড বললে তবেই বিক্রেতা পান; বাতিল হলে ফেরত। (ডেমো এসক্রো, আসল টাকা নয়)', 'Held until you read out the code; refunded if cancelled. (Demo escrow, no real money)') : T('পণ্য হাতে পেয়ে কোড বলুন, তারপর টাকা দিন।', 'Read out the code when you have the goods, then pay.')}</p>
              <dl className="mt-3 space-y-1 border-t border-border pt-3 text-[14px]">
                {q2.groups.map((g) => <div key={g.sellerId} className="flex justify-between"><dt className="truncate pr-2 text-muted">{L(sellerOf(g.sellerId)?.name ?? { bn: '', en: '' })}</dt><dd>৳{n(g.total)}</dd></div>)}
                <div className="flex justify-between pt-1 text-[16px] font-extrabold"><dt>{T('মোট', 'Total')}</dt><dd>৳{n(q2.total)}</dd></div>
              </dl>
              <Button onClick={checkout} className="mt-3 w-full">{T(`অর্ডার দিন (${n(q2.groups.length)} দোকান)`, `Place order (${n(q2.groups.length)} shop${q2.groups.length > 1 ? 's' : ''})`)}</Button>
            </Card>
          </div>
        )
      )}

      {tab === 'orders' && (
        myOrders.length === 0 ? <EmptyState icon={Package} title={T('এখনো কোনো অর্ডার নেই', 'No orders yet')} action={<Button onClick={() => go('shop')}>{T('দোকানে যান', 'Go to the shop')}</Button>} /> : (
          <ul className="space-y-3">
            {myOrders.map((o) => {
              const st = STATUS[o.status];
              const idx = ['placed', 'accepted', 'packed', 'on_way', 'delivered'].indexOf(o.status);
              return (
                <li key={o.id}><Card className={`p-4 ${placed.includes(o.id) ? 'ring-2 ring-primary-400' : ''}`}>
                  <div className="flex flex-wrap items-center gap-2">
                    <b className="font-mono text-[14px]">{o.id}</b>
                    <span className={`rounded-full px-2.5 py-0.5 text-[12px] font-bold ${st.cls}`}>{T(st.bn, st.en)}</span>
                    <span className="text-[13px] text-muted">{L(sellerOf(o.sellerId)?.name ?? { bn: '', en: '' })}</span>
                    <span className="ml-auto text-[15px] font-extrabold">৳{n(o.total)}</span>
                  </div>
                  {idx >= 0 && <ol className="mt-3 grid grid-cols-5 gap-1" aria-label={T('অর্ডারের ধাপ', 'Order steps')}>{['placed', 'accepted', 'packed', 'on_way', 'delivered'].map((k, i) => <li key={k} className={`h-1.5 rounded-full ${i <= idx ? 'bg-primary-600' : 'bg-border'}`} title={T(STATUS[k].bn, STATUS[k].en)} />)}</ol>}
                  <p className="mt-2 text-[13px] text-muted">{o.items.map((it) => `${L(it.name)} × ${n(it.qty)}`).join(', ')} · {o.method === 'delivery' ? T('বাড়িতে', 'delivery') : T('দোকান থেকে', 'pickup')} · {o.pay === 'escrow' ? T(`এসক্রো: ${o.escrow?.state === 'held' ? 'ধরে রাখা' : o.escrow?.state === 'released' ? 'বিক্রেতা পেয়েছেন' : 'ফেরত'}`, `Escrow: ${o.escrow?.state}`) : T('পেলে টাকা', 'cash on delivery')}</p>
                  {OPEN.has(o.status) && <p className="mt-2 rounded-xl bg-primary-50 px-3 py-2 text-[14px]">{T('হাতে পেলে এই কোড বলুন: ', 'Read out this code when you get it: ')}<b className="font-mono text-[18px] tracking-widest">{dokan.codeFor(o.id, farmer.id) ?? '——'}</b> <span className="text-[12px] text-muted">{T('(আগে কাউকে বলবেন না)', '(tell no one before then)')}</span></p>}
                  {o.status === 'refused' && <p className="mt-2 text-[13px] text-rose-800">{T('কারণ: ', 'Reason: ')}{o.log[o.log.length - 1].note}</p>}
                  <div className="mt-2 flex flex-wrap gap-2">
                    {['placed', 'accepted'].includes(o.status) && <Button variant="secondary" onClick={() => { try { dokan.act(o.id, (x, ls) => buyerCancel(x, { buyerId: farmer.id, at: new Date().toISOString() }, ls)); } catch (e) { setErr(e.message); } }}>{T('বাতিল করুন', 'Cancel')}</Button>}
                    {o.status === 'delivered' && !o.rating && [5, 4, 3, 2, 1].map((k) => <button key={k} type="button" onClick={() => dokan.act(o.id, (x) => rateOrder(x, { buyerId: farmer.id, stars: k, at: new Date().toISOString() }))} className="inline-flex min-h-10 items-center gap-1 rounded-full px-3 text-[13px] ring-1 ring-border hover:bg-amber-50"><Star size={13} className="text-amber-600" />{n(k)}</button>)}
                    {o.rating && <span className="inline-flex items-center gap-1 text-[13px] text-amber-800"><Star size={13} fill="currentColor" />{T(`আপনি দিয়েছেন ${n(o.rating.stars)}`, `You gave ${o.rating.stars}`)}</span>}
                  </div>
                </Card></li>
              );
            })}
          </ul>
        )
      )}

      {tab === 'monthly' && (
        <Card className="p-4">
          <p className="text-[15px] font-bold">{T('যা প্রতি মাসে লাগে', 'What you buy every month')}</p>
          <p className="text-[13px] text-muted">{T('দোকানে ↻ চাপলে পণ্য এখানে থাকে। সময় হলে এক চাপে সব ঝুড়িতে।', 'Tap ↻ in the shop to keep an item here. When it is due, put everything in the cart with one tap.')}</p>
          {monthly.length === 0 ? <p className="mt-3 text-[14px] text-muted">{T('তালিকা খালি।', 'The list is empty.')}</p> : (
            <ul className="mt-3 divide-y divide-border">
              {monthly.map((m) => {
                const l = db.listings.find((x) => x.id === m.listingId);
                if (!l) return null;
                const isDue = due.some((d) => d.id === m.id);
                return (
                  <li key={m.id} className="flex flex-wrap items-center gap-3 py-2.5">
                    <span className="min-w-0 flex-1 text-[14px]"><b>{L(l.name)}</b><span className="block text-[12.5px] text-muted">{L(sellerOf(l.sellerId)?.name ?? { bn: '', en: '' })} · ৳{n(l.price)} / {unit(l.unit)}</span></span>
                    {isDue && <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[12px] font-bold text-amber-900">{T('সময় হয়েছে', 'Due')}</span>}
                    <Stepper value={m.qty} onMinus={() => dokan.setMonthly(farmer.id, monthly.map((x) => (x.id === m.id ? { ...x, qty: Math.max(1, x.qty - 1) } : x)))} onPlus={() => dokan.setMonthly(farmer.id, monthly.map((x) => (x.id === m.id ? { ...x, qty: x.qty + 1 } : x)))} n={n} />
                    <button type="button" onClick={() => dokan.setMonthly(farmer.id, monthly.filter((x) => x.id !== m.id))} aria-label={T('বাদ দিন', 'Remove')} className="grid h-9 w-9 place-items-center rounded-full hover:bg-rose-50"><X size={15} /></button>
                  </li>
                );
              })}
            </ul>
          )}
          {monthly.length > 0 && <Button className="mt-3" onClick={() => {
            let c = cart;
            const errs = [];
            for (const m of (due.length ? due : monthly)) { const l = db.listings.find((x) => x.id === m.listingId); if (!l) continue; try { c = addToCart(c, l, m.qty); } catch (e) { errs.push(`${L(l.name)}: ${e.message}`); } }
            setCart(c); dokan.setMonthly(farmer.id, monthly.map((m) => ({ ...m, last: isoToday() })));
            setErr(errs.join('; ')); go('cart');
          }}><ShoppingCart size={16} />{due.length ? T(`সময় হওয়া ${n(due.length)}টি ঝুড়িতে দিন`, `Put the ${due.length} due item${due.length > 1 ? 's' : ''} in the cart`) : T('সব ঝুড়িতে দিন', 'Put all in the cart')}</Button>}
        </Card>
      )}

      {tab === 'activity' && (
        <Card className="p-4">
          <p className="text-[15px] font-bold">{T('আমার সব লেনদেন, এক জায়গায়', 'Every deal of mine, in one place')}</p>
          <p className="text-[13px] text-muted">{T('দোকানের অর্ডার, ট্রাক, যন্ত্র ভাড়া, ফসল বিক্রির পোস্ট আর ক্রেতার আগাম বুকিং — যেখানে বদলায়, এখানে সাথে সাথে দেখা যায়।', 'Shop orders, trucks, machine hire, crop-sale posts and buyers’ pre-bookings — whatever changes anywhere shows here at once.')}</p>
          {activity.length === 0 ? <p className="mt-3 text-[14px] text-muted">{T('এখনো কিছু নেই।', 'Nothing yet.')}</p> : (
            <ul className="mt-3 space-y-2">
              {activity.map((a) => { const Icon = KIND_ICON[a.kind] || Activity; return (
                <li key={`${a.kind}-${a.id}`}><Link to={a.to} className="flex items-center gap-3 rounded-xl p-2.5 ring-1 ring-border hover:bg-primary-50">
                  <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-primary-100 text-primary-800"><Icon size={18} /></span>
                  <span className="min-w-0 flex-1 text-[14px]"><b>{L(a.title)}</b><span className="block text-[12.5px] text-muted">{STATUS[a.status] ? T(STATUS[a.status].bn, STATUS[a.status].en) : OTHER[a.status] ? T(...OTHER[a.status]) : a.status}{a.at && ` · ${String(a.at).slice(0, 10)}`}</span></span>
                  {a.amount != null && <span className="text-[14px] font-bold">৳{n(a.amount)}</span>}
                </Link></li>
              ); })}
            </ul>
          )}
        </Card>
      )}
    </div>
  );
}

function Chip({ on, hint, onClick, children }) {
  return (
    <button type="button" onClick={onClick} aria-pressed={on}
      className={`relative inline-flex min-h-10 shrink-0 items-center rounded-full px-3.5 text-[13.5px] font-semibold transition ${on ? 'bg-primary-700 text-white' : 'bg-white text-ink ring-1 ring-border hover:bg-primary-50'}`}>
      {children}{hint && <span aria-hidden="true" className="ml-1.5 h-2 w-2 rounded-full bg-emerald-500" />}
    </button>
  );
}
function Stepper({ value, onMinus, onPlus, n }) {
  return (
    <span className="inline-flex items-center rounded-full ring-1 ring-border">
      <button type="button" onClick={onMinus} aria-label="−" className="grid h-10 w-10 place-items-center rounded-full hover:bg-primary-50"><Minus size={14} /></button>
      <span className="min-w-7 text-center text-[14px] font-bold">{n(value)}</span>
      <button type="button" onClick={onPlus} aria-label="+" className="grid h-10 w-10 place-items-center rounded-full hover:bg-primary-50"><Plus size={14} /></button>
    </span>
  );
}
function Choice({ value, onChange, options }) {
  return (
    <div className="mt-1.5 grid grid-cols-2 gap-1.5 rounded-xl bg-black/[.05] p-1">
      {options.map(([v, label]) => <button key={v} type="button" aria-pressed={value === v} onClick={() => onChange(v)} className={`min-h-10 rounded-lg text-[13.5px] font-semibold ${value === v ? 'bg-white shadow-sm' : 'text-muted'}`}>{label}</button>)}
    </div>
  );
}
