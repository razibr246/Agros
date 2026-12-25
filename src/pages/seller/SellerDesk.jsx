// বিক্রেতা · /seller — the seller's desk for Krishi Dokan: an input dealer, a grocery, a tool shop or a machine owner
// opens a shop, lists products at their own price (OWN), and takes farmers' orders the moment they are placed
// (accept, pack, send, hand over with the farmer's code, or refuse with a reason). Seed, fertiliser and pesticide need
// the licence number; the office marks it seen. Rules: engine/krishiDokan.js. State: shop/dokanStore.js (this browser).
import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Store, Package, ClipboardList, BarChart3, LogOut, Plus, BadgeCheck, ShieldAlert, Eye, EyeOff, FlaskConical, FileText } from 'lucide-react';
import { useStore } from '../../store';
import { PageHeader, Card, Tags, Note, Button, Input, Select, EmptyState } from '../../components/ui';
import { dokan, useDokan } from '../../shop/dokanStore';
import { CATEGORIES, LICENCES, UNITS, MACHINE_TYPES, machineOf, categoryOf, licenceState, listingProblems, sellerAdvance, sellerRefuse, deliver, sellerScore, OPEN } from '../../engine/krishiDokan';
import { UPAZILAS } from '../../data/upazilas';
import { num } from '../../engine/dates';
import { upazilaName } from '../../engine/upazilaIds';
import { cashMemo } from '../../engine/fertiliser';
import FertiliserDesk, { FERT_PROBLEM } from '../../components/shop/FertiliserDesk';
import CashMemo from '../../components/shop/CashMemo';
import { UNIT, sayError } from '../../components/shop/words';
import { useAccounts } from '../../accounts/AccountsProvider';
import PasswordSignIn from '../../components/accounts/PasswordSignIn';
import ConnectPanel from '../../components/accounts/ConnectPanel';
import PesticideComplianceCard from '../../components/shared/PesticideComplianceCard';
import OrderTrackerCard from '../../components/shared/OrderTrackerCard';

const PROBLEM = { ...FERT_PROBLEM,
  NO_NAME: ['নাম দিন', 'Give a name'], BAD_UNIT: ['একক ঠিক করুন (যন্ত্র ভাড়া: ঘণ্টা, দিন বা বিঘা)', 'Pick a unit (machine hire: hour, day or bigha)'],
  BAD_PRICE: ['দাম পুরো টাকায়, শূন্যের বেশি', 'Price in whole taka, above 0'], BAD_STOCK: ['মজুত পূর্ণ সংখ্যা', 'Stock must be a whole number'],
  NO_VARIETY: ['বীজের জাত লিখুন', 'Write the seed variety'], NO_GRADE: ['সারের গ্রেড লিখুন (যেমন N 46%)', 'Write the fertiliser grade (e.g. N 46%)'],
  NO_INGREDIENT: ['সক্রিয় উপাদান লিখুন (লেবেল থেকে)', 'Write the active ingredient (from the label)'], NO_LICENCE: ['এই ভাগে বেচতে লাইসেন্স নম্বর দিন (দোকান ট্যাবে)', 'Give the licence number to sell in this category (Shop tab)'],
  NO_CATEGORY: ['ভাগ বাছুন', 'Pick a category'], NO_MACHINE: ['যন্ত্রের ধরন বাছুন', 'Pick the kind of machine'],
};
const SAY = { placed: ['নতুন', 'New'], accepted: ['নেওয়া হয়েছে', 'Accepted'], packed: ['প্যাক হয়েছে', 'Packed'], on_way: ['পথে / তৈরি', 'On the way / ready'], delivered: ['পৌঁছেছে', 'Delivered'], cancelled: ['কৃষক বাতিল করেছেন', 'Cancelled by the farmer'], refused: ['আপনি পারেননি', 'Refused'] };
const STEP_BTN = { placed: ['অর্ডার নিন', 'Accept'], accepted: ['প্যাক হয়েছে / যন্ত্র তৈরি', 'Packed / machine ready'], packed: ['পাঠালাম / রওনা', 'Sent / on the way'] };

export default function SellerDesk({ embedded = false, initialTab } = {}) {
  const { T, L, s } = useStore();
  const db = useDokan();
  const { me: acct, logout } = useAccounts();
  const own = acct?.role === 'seller' && acct.status === 'active' ? acct : null;
  // Signed in as an approved seller: the desk is that account's own shop.
  useEffect(() => { if (own) dokan.openAccountShop(own); }, [own?.id]);
  const me = db.sellers.find((x) => x.id === db.me);
  const [params, setParams] = useSearchParams();
  const tab = initialTab || params.get('tab') || 'orders';
  const go = (t) => setParams({ tab: t }, { replace: true });
  const n = (v) => num(v, s.lang);
  const [err, setErr] = useState('');
  const run = (f) => { try { f(); setErr(''); } catch (e) { setErr(sayError(e.message, s.lang)); } };

  if (!me) return <SellerGate T={T} L={L} db={db} />;
  const placeOf = UPAZILAS[me.upazila]?.name ?? { bn: upazilaName(me.upazila, 'bn'), en: upazilaName(me.upazila, 'en') };
  const orders = db.orders.filter((o) => o.sellerId === me.id);
  const open = orders.filter((o) => OPEN.has(o.status));
  const listings = db.listings.filter((l) => l.sellerId === me.id);
  const score = sellerScore(db.orders, me.id);
  const TABS = [['orders', ClipboardList, `${T('অর্ডার', 'Orders')}${open.length ? ` (${n(open.length)})` : ''}`], ['products', Package, T('পণ্য', 'Products')], ['fertiliser', FlaskConical, T('সার', 'Fertiliser')], ['shop', Store, T('দোকান ও লাইসেন্স', 'Shop & licences')], ['sales', BarChart3, T('বিক্রি', 'Sales')]];

  return (
    <div className={embedded ? 'space-y-4' : 'page-shell pb-16 pt-[calc(var(--ag-bar-h,0px)+108px)]'}>
      <PageHeader eyebrow={T('বিক্রেতার ডেস্ক · কৃষি দোকান', 'Seller desk · Krishi Dokan')} title={L(me.name)}
        subtitle={T(`${L(placeOf)} · কৃষকের অর্ডার এখানে সাথে সাথে আসে`, `${L(placeOf)} · farmers’ orders arrive here the moment they are placed`)}
        tags={[me.sample ? 'DEMO' : 'OWN']}
        action={!embedded && <Button variant="secondary" onClick={() => { dokan.signOutSeller(); if (own && me.accountId) logout(); }}><LogOut size={16} />{T('বের হোন', 'Sign out')}</Button>} />
      {!embedded && (
      <div role="tablist" className="mb-4 flex flex-wrap gap-2">
        {TABS.map(([id, Icon, label]) => <button key={id} type="button" role="tab" aria-selected={tab === id} onClick={() => go(id)} className={`inline-flex min-h-11 items-center gap-1.5 rounded-full px-4 text-[14px] font-semibold ${tab === id ? 'bg-primary-700 text-white' : 'bg-white ring-1 ring-border hover:bg-primary-50'}`}><Icon size={16} />{label}</button>)}
      </div>
      )}
      {err && <Note tone="warn" className="mb-3">{err}</Note>}

      {tab === 'orders' && own && me.accountId === own.id && <div className="mb-4"><ConnectPanel me={own} /></div>}
      {tab === 'orders' && (orders.length === 0 ? <EmptyState icon={ClipboardList} title={T('এখনো অর্ডার নেই', 'No orders yet')} text={T('কৃষক কৃষি দোকানে আপনার পণ্য কিনলে এখানে আসবে।', 'When a farmer buys your products in Krishi Dokan, the order lands here.')} /> : (
        <div className="space-y-3">
          {(() => {
            const jobs = orders.filter((o) => OPEN.has(o.status)).flatMap((o) => o.items.filter((it) => it.date).map((it) => ({ o, it }))).sort((a, b) => a.it.date.localeCompare(b.it.date));
            return jobs.length > 0 && (
              <Card className="p-4">
                <p className="text-[15px] font-bold">{T('যন্ত্রের কাজের তালিকা', 'Machine job schedule')}</p>
                <ul className="mt-2 divide-y divide-border">{jobs.map(({ o, it }) => <li key={`${o.id}-${it.listingId}`} className="flex flex-wrap gap-2 py-2 text-[14px]"><b className="font-mono">{it.date}</b><span>{L(machineOf(it.machine) ?? it.name)} · {n(it.qty)} {it.unit}</span><span className="text-muted">{o.buyer.name}</span><span className="ml-auto font-mono text-[12.5px] text-muted">{o.id}</span></li>)}</ul>
              </Card>
            );
          })()}
          <ul className="space-y-3">{orders.map((o) => <SellerOrder key={o.id} o={o} me={me} T={T} L={L} n={n} run={run} />)}</ul>
        </div>
      ))}

      {tab === 'products' && <Products me={me} listings={listings} T={T} L={L} n={n} />}
      {tab === 'fertiliser' && <FertiliserDesk key={me.id} me={me} listings={listings} orders={db.orders} />}
      {tab === 'shop' && <ShopProfile me={me} T={T} L={L} />}
      {tab === 'sales' && (
        <div className="grid gap-3 sm:grid-cols-4">
          {[[T('অর্ডার', 'Orders'), n(score.orders)], [T('পৌঁছেছে', 'Delivered'), n(score.delivered)], [T('বিক্রি (পৌঁছানো)', 'Sales (delivered)'), `৳${n(score.sales)}`], [T('তারা', 'Stars'), score.stars != null ? `${num(score.stars, s.lang, { dp: 1 })} (${n(score.ratings)})` : '—']].map(([k, v]) => (
            <Card key={k} className="p-4"><p className="text-[13px] text-muted">{k}</p><p className="text-[24px] font-extrabold">{v}</p></Card>
          ))}
          <p className="text-[12.5px] text-muted sm:col-span-4">{T('শুধু এই দোকানের নিজের অর্ডার থেকে হিসাব।', 'Counted only from this shop’s own orders.')} <Tags list={['RULE']} /></p>
        </div>
      )}
    </div>
  );
}

function SellerOrder({ o, me, T, L, n, run }) {
  const [code, setCode] = useState('');
  const [why, setWhy] = useState('');
  const [memo, setMemo] = useState(false);
  const now = () => new Date().toISOString();
  return (
    <li><Card className="p-4">
      <div className="flex flex-wrap items-center gap-2">
        <b className="font-mono">{o.id}</b>
        <span className="rounded-full bg-primary-100 px-2.5 py-0.5 text-[12px] font-bold text-primary-900">{T(...(SAY[o.status] || [o.status, o.status]))}</span>
        <span className="text-[13px] text-muted">{o.buyer.name} · {o.method === 'onsite' ? T('জমিতে যন্ত্র নিয়ে যেতে হবে', 'take the machine to the field') : o.method === 'delivery' ? T('বাড়িতে পৌঁছাতে হবে', 'deliver to home') : T('দোকান থেকে নেবেন', 'collects from the shop')} · {o.pay === 'escrow' ? T('এসক্রোতে টাকা', 'paid into escrow') : T('পেলে টাকা', 'cash on delivery')}</span>
        <span className="ml-auto text-[16px] font-extrabold">৳{n(o.total)}</span>
      </div>
      <p className="mt-1.5 text-[14px]">{o.items.map((it) => `${L(it.name)} × ${n(it.qty)}${it.date ? ` · ${T('কাজের দিন', 'job day')} ${it.date}` : ''}`).join(', ')}</p>
      <div className="mt-2 flex flex-wrap items-end gap-2">
        {STEP_BTN[o.status] && <Button onClick={() => run(() => dokan.act(o.id, (x) => sellerAdvance(x, { sellerId: me.id, at: now() })))}>{T(...STEP_BTN[o.status])}</Button>}
        {o.status === 'on_way' && (
          <form className="flex items-end gap-2" onSubmit={(e) => { e.preventDefault(); run(() => dokan.act(o.id, (x) => deliver(x, { sellerId: me.id, code, at: now() }))); }}>
            <label className="text-[12.5px] font-semibold">{T('কৃষকের ৬ অঙ্কের কোড', 'Farmer’s 6-digit code')}<Input inputMode="numeric" maxLength={6} value={code} onChange={(e) => setCode(e.target.value)} className="w-32 font-mono" /></label>
            <Button type="submit">{T('হস্তান্তর', 'Hand over')}</Button>
          </form>
        )}
        {['placed', 'accepted'].includes(o.status) && (
          <form className="flex items-end gap-2" onSubmit={(e) => { e.preventDefault(); run(() => dokan.act(o.id, (x, ls) => sellerRefuse(x, { sellerId: me.id, at: now(), reason: why }, ls))); }}>
            <label className="text-[12.5px] font-semibold">{T('না পারলে কারণ', 'Can’t? Say why')}<Input value={why} onChange={(e) => setWhy(e.target.value)} className="w-56" /></label>
            <Button type="submit" variant="secondary">{T('পারব না', 'Refuse')}</Button>
          </form>
        )}
        {o.items.some((it) => it.fert) && <Button variant="secondary" aria-expanded={memo} onClick={() => setMemo(!memo)}><FileText size={15} />{T('ক্যাশ মেমো', 'Cash memo')}</Button>}
      </div>
      {memo && <CashMemo memo={cashMemo(o, me)} />}
    </Card></li>
  );
}

const blank = { category: 'grocery', name: '', unit: 'kg', price: '', stock: '', variety: '', grade: '', ingredient: '', machine: '' };
function Products({ me, listings, T, L, n }) {
  const [f, setF] = useState(blank);
  const [probs, setProbs] = useState([]);
  const cat = categoryOf(f.category);
  const save = (e) => {
    e.preventDefault();
    const l = { ...f, id: f.id, name: { bn: f.name, en: f.name }, price: Number(f.price), stock: cat?.service ? 0 : Number(f.stock) };
    const p = dokan.saveListing(me.id, l);
    setProbs(p);
    if (!p.length) setF(blank);
  };
  const live = listingProblems({ ...f, name: f.name, price: Number(f.price), stock: Number(f.stock) }, me);
  return (
    <div className="grid gap-4 lg:grid-cols-[380px_1fr]">
      <Card className="h-fit p-4">
        <form onSubmit={save} className="space-y-2.5">
          <Link to="/seller/fertiliser" className="flex items-center gap-2 rounded-xl bg-primary-50 px-3 py-2.5 text-[14px] font-bold text-primary-900 hover:bg-primary-100"><FlaskConical size={17} />{T('সার বেচতে সারের পাতায় যান', 'To sell fertiliser, open the fertiliser page')}</Link>
          <p className="text-[15px] font-bold">{f.id ? T('পণ্য বদলান', 'Edit product') : T('নতুন পণ্য', 'New product')}</p>
          <label className="block text-[13px] font-semibold">{T('ভাগ', 'Category')}<Select value={f.category} onChange={(e) => setF({ ...f, category: e.target.value, unit: categoryOf(e.target.value)?.service ? 'bigha' : f.unit })}>{CATEGORIES.filter((c) => c.id !== 'fertiliser').map((c) => <option key={c.id} value={c.id}>{T(c.bn, c.en)}{c.licence && licenceState(me, c.id) === 'none' ? ' 🔒' : ''}</option>)}</Select></label>
          <label className="block text-[13px] font-semibold">{T('নাম', 'Name')}<Input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></label>
          {cat?.label === 'machine' && <label className="block text-[13px] font-semibold">{T('যন্ত্রের ধরন', 'Kind of machine')}<Select value={f.machine || ''} onChange={(e) => setF({ ...f, machine: e.target.value, name: f.name || L(machineOf(e.target.value) ?? { bn: '', en: '' }) })}><option value="">—</option>{MACHINE_TYPES.map((m) => <option key={m.id} value={m.id}>{L(m)}</option>)}</Select></label>}
          {cat?.label && cat.label !== 'machine' && <label className="block text-[13px] font-semibold">{cat.label === 'variety' ? T('জাত (প্যাকেটের লেবেল থেকে)', 'Variety (from the packet)') : cat.label === 'grade' ? T('গ্রেড (যেমন N 46%)', 'Grade (e.g. N 46%)') : T('সক্রিয় উপাদান (লেবেল থেকে)', 'Active ingredient (from the label)')}<Input value={f[cat.label]} onChange={(e) => setF({ ...f, [cat.label]: e.target.value })} /></label>}
          <div className="grid grid-cols-3 gap-2">
            <label className="text-[13px] font-semibold">{T('একক', 'Unit')}<Select value={f.unit} onChange={(e) => setF({ ...f, unit: e.target.value })}>{UNITS.map((u) => <option key={u} value={u}>{T(...UNIT[u])}</option>)}</Select></label>
            <label className="text-[13px] font-semibold">{T('দাম ৳', 'Price ৳')}<Input inputMode="numeric" value={f.price} onChange={(e) => setF({ ...f, price: e.target.value })} /></label>
            {!cat?.service && <label className="text-[13px] font-semibold">{T('মজুত', 'Stock')}<Input inputMode="numeric" value={f.stock} onChange={(e) => setF({ ...f, stock: e.target.value })} /></label>}
          </div>
          {(probs.length ? probs : f.name ? live : []).map((p) => <p key={p} className="text-[12.5px] text-rose-800">• {T(...(PROBLEM[p] || [p, p]))}</p>)}
          <div className="flex gap-2"><Button type="submit"><Plus size={15} />{T('রাখুন', 'Save')}</Button>{f.id && <Button variant="ghost" onClick={() => setF(blank)}>{T('নতুন', 'New')}</Button>}</div>
          <p className="text-[12px] text-muted">{T('দাম আপনার নিজের (OWN)। Agros কোনো দাম ঠিক করে না।', 'The price is yours (OWN). Agros never sets a price.')}</p>
        </form>
      </Card>
      {listings.length === 0 ? <EmptyState icon={Package} title={T('এখনো পণ্য নেই', 'No products yet')} /> : (
        <ul className="grid gap-2 sm:grid-cols-2">
          {listings.map((l) => (
            <li key={l.id}><Card className={`flex items-center gap-3 p-3 ${l.hidden ? 'opacity-60' : ''}`}>
              <span className="min-w-0 flex-1 text-[14px]"><b>{L(l.name)}</b><span className="block text-[12.5px] text-muted">{T(categoryOf(l.category)?.bn, categoryOf(l.category)?.en)} · ৳{n(l.price)}/{T(...(UNIT[l.unit] ?? [l.unit, l.unit]))}{!categoryOf(l.category)?.service && ` · ${T('মজুত', 'stock')} ${n(l.stock)}`}</span></span>
              {l.category === 'fertiliser' ? <Link to="/seller/fertiliser" className="px-3 text-[14px] font-bold text-primary-800 underline">{T('সারের পাতায়', 'Fertiliser page')}</Link> : <Button variant="ghost" onClick={() => setF({ ...blank, ...l, name: L(l.name), price: String(l.price), stock: String(l.stock) })}>{T('বদলান', 'Edit')}</Button>}
              <button type="button" onClick={() => dokan.hideListing(l.id, !l.hidden)} aria-label={l.hidden ? T('দেখান', 'Show') : T('লুকান', 'Hide')} className="grid h-10 w-10 place-items-center rounded-full ring-1 ring-border">{l.hidden ? <EyeOff size={15} /> : <Eye size={15} />}</button>
            </Card></li>
          ))}
        </ul>
      )}
    </div>
  );
}

function ShopProfile({ me, T, L }) {
  const [lic, setLic] = useState(() => Object.fromEntries(Object.keys(LICENCES).map((k) => [k, me.licences?.[k]?.number ?? ''])));
  const [fee, setFee] = useState(String(me.deliveryFee ?? 0));
  const [free, setFree] = useState(me.freeOver == null ? '' : String(me.freeOver));
  const save = () => dokan.updateSeller(me.id, {
    deliveryFee: Math.max(0, Math.round(Number(fee) || 0)), freeOver: free === '' ? null : Math.max(0, Math.round(Number(free) || 0)),
    licences: Object.fromEntries(Object.entries(lic).map(([k, v]) => [k, v.trim() ? { number: v.trim(), checkedBy: me.licences?.[k]?.number === v.trim() ? me.licences[k].checkedBy ?? null : null } : null])),
  });
  return (
    <Card className="max-w-2xl p-4">
      {me.sample && <Note tone="gold" className="mb-3">{T('এটি নমুনা দোকান: বদলানো যায় না।', 'This is a sample shop: it cannot be changed.')}</Note>}
      <p className="text-[15px] font-bold">{T('লাইসেন্স', 'Licences')}</p>
      {Object.entries(LICENCES).map(([k, v]) => {
        const st = me.licences?.[k]?.number ? (me.licences[k].checkedBy ? 'checked' : 'given') : 'none';
        return (
          <label key={k} className="mt-2 block text-[13px] font-semibold">{T(v.bn, v.en)}
            <span className="flex items-center gap-2"><Input value={lic[k]} onChange={(e) => setLic({ ...lic, [k]: e.target.value })} disabled={me.sample} />
              {st === 'checked' ? <BadgeCheck size={18} className="text-emerald-700" aria-label={T('অফিস দেখেছে', 'Seen by the office')} /> : st === 'given' ? <ShieldAlert size={18} className="text-amber-700" aria-label={T('অফিস এখনো দেখেনি', 'Not yet seen')} /> : null}</span>
          </label>
        );
      })}
      <p className="mt-1 text-[12px] text-muted">{T('কাগজ উপজেলা কৃষি অফিসে দেখান; তারা দেখলে সবুজ চিহ্ন আসে। Agros নিজে কোনো লাইসেন্স যাচাই করে না।', 'Show the paper at the upazila agriculture office; the green mark comes once they have seen it. Agros itself verifies no licence.')}</p>
      <div className="mt-4 grid grid-cols-2 gap-2">
        <label className="text-[13px] font-semibold">{T('বাড়িতে পৌঁছানোর খরচ ৳', 'Delivery fee ৳')}<Input inputMode="numeric" value={fee} onChange={(e) => setFee(e.target.value)} disabled={me.sample} /></label>
        <label className="text-[13px] font-semibold">{T('এর বেশি কিনলে ফ্রি ৳', 'Free over ৳')}<Input inputMode="numeric" value={free} onChange={(e) => setFree(e.target.value)} disabled={me.sample} /></label>
      </div>
      {!me.sample && <Button className="mt-3" onClick={save}>{T('রাখুন', 'Save')}</Button>}
    </Card>
  );
}

function SellerGate({ T, L, db }) {
  return (
    <div className="page-shell pb-16 pt-[calc(var(--ag-bar-h,0px)+108px)]">
      <PageHeader eyebrow={T('বিক্রেতা · কৃষি দোকান', 'Seller · Krishi Dokan')} title={T('কৃষকের কাছে সরাসরি বিক্রি করুন', 'Sell straight to farmers')}
        subtitle={T('বীজ-সারের দোকান, মুদি, যন্ত্রের দোকান বা যন্ত্রের মালিক: দোকান খুলুন, নিজের দামে পণ্য দিন, অর্ডার সাথে সাথে পান।', 'Input dealer, grocer, tool shop or machine owner: open a shop, list at your own price, get orders the moment they are placed.')} tags={['OWN']} />
      <div className="grid gap-4 lg:grid-cols-2">
        <Card className="p-4">
          <p className="mb-3 text-[17px] font-bold">{T('নিজের দোকানে ঢুকুন, বা নতুন দোকান খুলুন', 'Open your own shop, or start a new one')}</p>
          <PasswordSignIn fixedRole="seller" home="/seller" />
        </Card>
        <Card className="p-4">
          <p className="text-[15px] font-bold">{T('নমুনা দোকান খুলে দেখুন', 'Open a sample shop to look around')} <Tags list={['DEMO']} /></p>
          <ul className="mt-2 space-y-1.5">
            {db.sellers.map((x) => (
              <li key={x.id}><button type="button" onClick={() => dokan.openSeller(x.id)} className="flex w-full items-center gap-2 rounded-xl p-2.5 text-left ring-1 ring-border hover:bg-primary-50">
                <Store size={16} className="text-primary-700" /><span className="flex-1 text-[14px] font-semibold">{L(x.name)}</span><span className="text-[12px] text-muted">{L(UPAZILAS[x.upazila]?.name ?? { bn: x.upazila, en: x.upazila })}</span>
              </button></li>
            ))}
          </ul>
          <p className="mt-2 text-[12.5px] text-muted">{T('অর্ডার দেখতে আরেক ট্যাবে কৃষক হয়ে ', 'To see orders arrive, in another tab open ')}<Link to="/farmer/shop" className="font-bold underline">{T('কৃষি দোকান', 'Krishi Dokan')}</Link>{T(' খুলে কিনুন।', ' as a farmer and buy.')}</p>
        </Card>
      </div>
      <div className="mt-5 space-y-5">
        <PesticideComplianceCard roleLabel={T('বিক্রেতা যাচাই', 'Seller compliance')} />
        <OrderTrackerCard roleLabel={T('সেলার / ডেলিভারি', 'Seller / Dispatch')} />
      </div>
    </div>
  );
}
