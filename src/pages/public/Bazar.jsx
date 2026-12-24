// বাজার · Bazar (/bazar): the open crop board of FosolSetu. A farmer or co-op posts a crop with a photo; a checked buyer
// makes an offer; the farmer accepts or declines; both sides see it within 20 seconds (useBazar); the upazila office
// sees its upazila's posts and offers. Everything shown is what real accounts posted; the rules are engine/bazar.js,
// the server api/_bazar.js.
import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Store, Truck, Camera, Send, CheckCircle2, XCircle, Phone, Bell, Search, Package, Undo2, Lock, LogIn, UserPlus, Building2, ImageOff } from 'lucide-react';
import { useStore } from '../../store';
import { Card, Button, Input, Select, Textarea, Note, PageHeader, Tags, EmptyState, Segmented } from '../../components/ui';
import { useAccounts } from '../../accounts/AccountsProvider';
import { useBazar, bazarPost } from '../../accounts/useBazar';
import { useInbox } from '../../accounts/InboxProvider';
import { canPost, OFFER_ROLES, UNITS, POST_ROLES } from '../../engine/bazar';
import { ROLES } from '../../engine/accounts';
import { upazilaName } from '../../engine/upazilaIds';
import { num } from '../../engine/dates';
import { shrinkPhoto } from '../../components/photoShrink';

const STATUS = {
  pending: { bn: 'উত্তরের অপেক্ষায়', en: 'Waiting for an answer', c: 'bg-amber-100 text-amber-900' },
  accepted: { bn: 'গ্রহণ করা হয়েছে', en: 'Accepted', c: 'bg-emerald-100 text-emerald-800' },
  declined: { bn: 'নেওয়া হয়নি', en: 'Declined', c: 'bg-red-100 text-red-800' },
  withdrawn: { bn: 'তুলে নেওয়া', en: 'Withdrawn', c: 'bg-slate-200 text-slate-800' },
  open: { bn: 'খোলা', en: 'Open', c: 'bg-emerald-100 text-emerald-800' },
  sold: { bn: 'সব বিক্রি', en: 'Sold out', c: 'bg-primary-100 text-primary-900' },
  closed: { bn: 'বন্ধ', en: 'Closed', c: 'bg-slate-200 text-slate-800' },
};

export default function Bazar() {
  const { T, L } = useStore();
  const { me, mode } = useAccounts();
  const bz = useBazar();
  const [params, setParams] = useSearchParams();
  const isSeller = me && POST_ROLES.includes(me.role);
  const isBuyer = me && OFFER_ROLES.includes(me.role);
  const isOffice = me && ['officer', 'admin'].includes(me.role);
  const tabs = [
    { value: 'board', label: T('সব ফসল', 'All crops') },
    ...(isSeller ? [{ value: 'sell', label: T(`আমার বিক্রি${bz.unseen.newOffers ? ` (${num(bz.unseen.newOffers, 'bn')} নতুন)` : ''}`, `My sales${bz.unseen.newOffers ? ` (${bz.unseen.newOffers} new)` : ''}`) }] : []),
    ...(isBuyer ? [{ value: 'offers', label: T(`আমার দর${bz.unseen.answers ? ` (${num(bz.unseen.answers, 'bn')} উত্তর)` : ''}`, `My offers${bz.unseen.answers ? ` (${bz.unseen.answers} answered)` : ''}`) }] : []),
    ...(isOffice ? [{ value: 'office', label: T('উপজেলার লেনদেন', 'Upazila trade') }] : []),
  ];
  const tab = tabs.some((t) => t.value === params.get('tab')) ? params.get('tab') : 'board';
  const setTab = (v) => { setParams(v === 'board' ? {} : { tab: v }, { replace: true }); if (v !== 'board') bz.markSeen(); };

  return (
    <div className="mx-auto max-w-6xl space-y-5 px-4 pb-16 pt-[calc(var(--app-header,76px)+1.5rem)] sm:px-6">
      <PageHeader eyebrow={T('ফসলসেতু', 'FosolSetu')} title={T('বাজার: কৃষকের ফসল, সরাসরি ক্রেতার কাছে', 'Bazar: farmers’ crops, straight to buyers')}
        subtitle={T('কৃষক ছবিসহ ফসল দেন; যাচাই করা ক্রেতা দর দেন; কৃষক নেন বা না করেন; দুই পক্ষ সঙ্গে সঙ্গে দেখেন, আর উপজেলা অফিস সব দেখে। দর গ্রহণের পরেই দুই পক্ষ একে অপরের ফোন নম্বর পান।', 'Farmers post crops with a photo; checked buyers make offers; the farmer accepts or declines; both sides see it at once, and the upazila office sees it all. Phone numbers are shared only once an offer is accepted.')} tags={['OWN']} />
      {mode !== 'live' && mode !== 'checking' && <Note tone="gold">{T('বাজার সবার সঙ্গে ভাগ করা, তাই সার্ভারের ডেটাবেস লাগে; এই সার্ভারে তা নেই।', 'The bazar is shared by everyone, so it needs the server’s database; this server has none.')}</Note>}
      {me ? (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Segmented value={tab} onChange={setTab} options={tabs} />
          {bz.unseenTotal > 0 && <span className="inline-flex items-center gap-1.5 rounded-full bg-coral-500/10 px-3 py-1 text-[13px] font-bold text-coral-600"><Bell size={14} />{T(`${num(bz.unseenTotal, 'bn')}টি নতুন খবর`, `${bz.unseenTotal} new`)}</span>}
        </div>
      ) : (
        <Card className="flex flex-wrap items-center justify-between gap-3 p-4">
          <p className="text-[14.5px]">{T('ফসল পোস্ট করতে বা দর দিতে নিজের অ্যাকাউন্টে সাইন ইন করুন।', 'Sign in to your own account to post a crop or make an offer.')}</p>
          <div className="flex gap-2"><Button to="/login"><LogIn size={16} />{T('সাইন ইন', 'Sign in')}</Button><Button to="/join" variant="secondary"><UserPlus size={16} />{T('অ্যাকাউন্ট খুলুন', 'Join')}</Button></div>
        </Card>
      )}
      {tab === 'board' && <Board bz={bz} />}
      {tab === 'sell' && <Sell bz={bz} />}
      {tab === 'offers' && <MyOffers bz={bz} />}
      {tab === 'office' && <Office />}
    </div>
  );
}

function PostPhoto({ src, alt }) {
  return src ? <img src={src} alt={alt} className="h-44 w-full rounded-t-2xl object-cover" loading="lazy" /> : <div className="grid h-44 w-full place-items-center rounded-t-2xl bg-paper text-muted"><ImageOff size={28} /></div>;
}
const Pill = ({ s }) => { const { L } = useStore(); return <span className={`rounded-full px-2.5 py-0.5 text-[12px] font-bold ${STATUS[s]?.c ?? ''}`}>{L(STATUS[s] ?? { bn: s, en: s })}</span>; };

function Board({ bz }) {
  const { T, s } = useStore();
  const { me } = useAccounts();
  const [posts, setPosts] = useState(null);
  const [q, setQ] = useState('');
  const [offerFor, setOfferFor] = useState(null);
  const load = async () => {
    const r = await fetch(`/api/bazar${q ? `?crop=${encodeURIComponent(q)}` : ''}`, { cache: 'no-store' }).catch(() => null);
    const j = r?.ok && (r.headers.get('content-type') || '').includes('json') ? await r.json().catch(() => ({ posts: [] })) : { posts: [] };
    setPosts(j.posts ?? []);
  };
  useEffect(() => { load(); const t = setInterval(load, 30000); return () => clearInterval(t); }, [q]); // eslint-disable-line react-hooks/exhaustive-deps
  const n = (x, dp = 0) => num(x, s.lang, { dp });
  return (
    <>
      <div className="relative max-w-md"><Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted" /><Input className="pl-9" aria-label={T('ফসল খুঁজুন', 'Search a crop')} placeholder={T('ফসল খুঁজুন (আলু, পেঁয়াজ, ধান…)', 'Search a crop (potato, onion, rice…)')} value={q} onChange={(e) => setQ(e.target.value)} /></div>
      {posts === null ? <p className="text-muted">{T('দেখা হচ্ছে…', 'Loading…')}</p> : posts.length === 0 ? (
        <EmptyState icon={Store} title={T('এখনো কোনো ফসল পোস্ট নেই', 'No crops posted yet')} text={T('কৃষক ও সমিতি অ্যাকাউন্ট খুলে প্রথম ফসলটি পোস্ট করুন।', 'Farmers and co-ops: open an account and post the first crop.')} />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {posts.map((p) => (
            <Card key={p.id} className="overflow-hidden p-0">
              <PostPhoto src={p.photo} alt={p.crop} />
              <div className="space-y-1.5 p-4 text-[14px]">
                <div className="flex items-start justify-between gap-2"><h2 className="text-[18px] font-bold leading-tight">{p.crop}</h2><span className="text-[17px] font-bold text-primary-800">৳{n(p.priceBdtPerKg, 2)}/kg</span></div>
                <p>{T(`${n(p.leftKg)} কেজি বাকি (মোট ${n(p.qtyKg)})`, `${n(p.leftKg)} kg left of ${n(p.qtyKg)}`)}{p.readyOn && ` · ${T('প্রস্তুত', 'ready')} ${new Date(p.readyOn).toLocaleDateString()}`}</p>
                <p className="text-muted">{p.ownerName} · {T(ROLES[p.ownerRole]?.bn ?? p.ownerRole, ROLES[p.ownerRole]?.en ?? p.ownerRole)} · {upazilaName(p.upazila, s.lang)}</p>
                {p.note && <p className="text-[13.5px] text-ink/80">“{p.note}”</p>}
                {me && OFFER_ROLES.includes(me.role) && !p.mine && (
                  offerFor === p.id ? <OfferForm post={p} onDone={() => { setOfferFor(null); load(); bz.reload(); }} /> : <Button className="mt-2 w-full" onClick={() => setOfferFor(p.id)}><Send size={16} />{T('দর দিন', 'Make an offer')}</Button>
                )}
              </div>
            </Card>
          ))}
        </div>
      )}
    </>
  );
}

function OfferForm({ post, onDone }) {
  const { T, L } = useStore();
  const { me } = useAccounts();
  const [f, setF] = useState({ qtyKg: String(post.leftKg), priceBdtPerKg: String(post.priceBdtPerKg), message: '' });
  const [msg, setMsg] = useState(null);
  const [busy, setBusy] = useState(false);
  if (me.status !== 'active') return <Note tone="gold" className="mt-2">{T('উপজেলা অফিস আপনার অ্যাকাউন্ট যাচাই করলে দর দিতে পারবেন।', 'You can make offers once the upazila office has checked your account.')}</Note>;
  const send = async () => {
    setBusy(true);
    const r = await bazarPost({ op: 'offer', postId: post.id, qtyKg: Number(f.qtyKg), priceBdtPerKg: Number(f.priceBdtPerKg), message: f.message });
    setBusy(false);
    if (r.ok) onDone(); else setMsg(L(r.message));
  };
  return (
    <div className="mt-2 space-y-2 rounded-xl bg-paper p-3 ring-1 ring-border">
      <div className="grid grid-cols-2 gap-2">
        <label className="text-[12.5px] font-semibold">{T('কত কেজি', 'How many kg')}<Input type="number" min="1" max={post.leftKg} value={f.qtyKg} onChange={(e) => setF((x) => ({ ...x, qtyKg: e.target.value }))} /></label>
        <label className="text-[12.5px] font-semibold">{T('দাম ৳/কেজি', 'Price ৳/kg')}<Input type="number" min="0.1" step="0.1" value={f.priceBdtPerKg} onChange={(e) => setF((x) => ({ ...x, priceBdtPerKg: e.target.value }))} /></label>
      </div>
      <Input aria-label={T('বার্তা', 'Message')} placeholder={T('বার্তা (কবে নেবেন, কোথায়)', 'Message (when and where you collect)')} value={f.message} onChange={(e) => setF((x) => ({ ...x, message: e.target.value }))} />
      {msg && <Note tone="warn">{msg}</Note>}
      <Button loading={busy} onClick={send} className="w-full"><Send size={16} />{T('পাঠান', 'Send offer')}</Button>
    </div>
  );
}

function Sell({ bz }) {
  const { T, L, s } = useStore();
  const { me } = useAccounts();
  const [f, setF] = useState({ crop: '', qty: '', unit: 'kg', price: '', readyOn: '', note: '', photo: null });
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState(null);
  const n = (x, dp = 0) => num(x, s.lang, { dp });
  const byPost = useMemo(() => { const m = {}; for (const o of bz.offersOnMine) (m[o.postId] ??= []).push(o); return m; }, [bz.offersOnMine]);
  const pick = async (e) => { const file = e.target.files?.[0]; if (!file) return; try { const d = await shrinkPhoto(file); setF((x) => ({ ...x, photo: d })); setMsg(null); } catch { setMsg(T('ছবিটি খোলা গেল না', 'Could not read that photo')); } };
  const submit = async () => {
    setBusy(true);
    const r = await bazarPost({ op: 'post', ...f, qty: Number(f.qty), price: Number(f.price) });
    setBusy(false);
    if (r.ok) { setF({ crop: '', qty: '', unit: f.unit, price: '', readyOn: '', note: '', photo: null }); setMsg(null); bz.reload(); }
    else setMsg(`${L(r.message)}${r.fields ? ` (${r.fields.join(', ')})` : ''}`);
  };
  const answer = async (offerId, decision) => { const r = await bazarPost({ op: 'answer', offerId, decision }); if (!r.ok) setMsg(L(r.message)); bz.reload(); };
  const close = async (postId) => { if (window.confirm(T('পোস্টটি বন্ধ করবেন? অপেক্ষমাণ দরগুলো বাতিল হবে।', 'Close this post? Waiting offers will be declined.'))) { await bazarPost({ op: 'close', postId }); bz.reload(); } };
  return (
    <>
      {canPost(me) ? (
        <Card className="p-5">
          <h2 className="text-[17px] font-bold">{T('ফসল বিক্রির পোস্ট', 'Post a crop for sale')}</h2>
          <div className="mt-3 grid gap-4 md:grid-cols-[14rem_1fr]">
            <label className="grid h-44 cursor-pointer place-items-center overflow-hidden rounded-2xl border-2 border-dashed border-primary-300 bg-primary-50 text-center text-[13.5px] font-semibold text-primary-800">
              {f.photo ? <img src={f.photo} alt="" className="h-full w-full object-cover" /> : <span className="flex flex-col items-center gap-1.5 p-3"><Camera size={26} />{T('ফসলের ছবি তুলুন বা বাছুন', 'Take or choose a photo of the crop')}</span>}
              <input type="file" accept="image/*" capture="environment" className="sr-only" onChange={pick} />
            </label>
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="text-[13.5px] font-semibold">{T('ফসল', 'Crop')}<Input value={f.crop} onChange={(e) => setF((x) => ({ ...x, crop: e.target.value }))} placeholder={T('যেমন: আলু (ডায়মন্ড)', 'e.g. Potato (Diamond)')} /></label>
              <label className="text-[13.5px] font-semibold">{T('কবে প্রস্তুত', 'Ready on')}<Input type="date" value={f.readyOn} onChange={(e) => setF((x) => ({ ...x, readyOn: e.target.value }))} /></label>
              <label className="text-[13.5px] font-semibold">{T('পরিমাণ', 'Quantity')}<div className="flex gap-2"><Input type="number" min="1" value={f.qty} onChange={(e) => setF((x) => ({ ...x, qty: e.target.value }))} /><Select aria-label={T('একক', 'Unit')} value={f.unit} onChange={(e) => setF((x) => ({ ...x, unit: e.target.value }))}><option value="kg">{T('কেজি', 'kg')}</option><option value="maund">{T('মণ', 'maund')}</option></Select></div></label>
              <label className="text-[13.5px] font-semibold">{f.unit === 'kg' ? T('দাম (৳/কেজি)', 'Price (৳/kg)') : T('দাম (৳/মণ)', 'Price (৳/maund)')}<Input type="number" min="0.1" step="0.1" value={f.price} onChange={(e) => setF((x) => ({ ...x, price: e.target.value }))} /></label>
              <label className="text-[13.5px] font-semibold sm:col-span-2">{T('নোট (জাত, মান, কোথা থেকে নিতে হবে)', 'Note (variety, quality, where to collect)')}<Textarea rows={2} value={f.note} onChange={(e) => setF((x) => ({ ...x, note: e.target.value }))} /></label>
            </div>
          </div>
          {f.unit === 'maund' && <p className="mt-2 text-[12.5px] text-muted">{T(`১ মণ = ${n(UNITS.maund, 2)} কেজি ধরে হিসাব; বাজারে সব দাম কেজিতে দেখায়।`, `Counted as 1 maund = ${UNITS.maund.toFixed(2)} kg; the board shows every price per kg.`)}</p>}
          {msg && <Note tone="warn" className="mt-3">{msg}</Note>}
          <Button className="mt-3" loading={busy} disabled={f.crop.trim().length < 2 || !(Number(f.qty) > 0) || !(Number(f.price) > 0)} onClick={submit}><Package size={16} />{T('বাজারে দিন', 'Post to the bazar')}</Button>
        </Card>
      ) : <Note tone="gold">{T('উপজেলা অফিস আপনার অ্যাকাউন্ট যাচাই করলে ফসল পোস্ট করতে পারবেন।', 'You can post crops once your account is active.')}</Note>}
      {bz.myPosts.length === 0 ? <EmptyState icon={Store} title={T('আপনার কোনো পোস্ট নেই', 'You have no posts yet')} /> : bz.myPosts.map((p) => (
        <Card key={p.id} className="p-0">
          <div className="grid gap-0 md:grid-cols-[14rem_1fr]">
            <PostPhoto src={p.photo} alt={p.crop} />
            <div className="p-4 text-[14px]">
              <div className="flex flex-wrap items-center gap-2"><h2 className="text-[18px] font-bold">{p.crop}</h2><Pill s={p.status} /><span className="ml-auto font-bold text-primary-800">৳{n(p.priceBdtPerKg, 2)}/kg</span></div>
              <p className="mt-1">{T(`${n(p.leftKg)} কেজি বাকি, মোট ${n(p.qtyKg)}`, `${n(p.leftKg)} kg left of ${n(p.qtyKg)}`)}</p>
              <div className="mt-3 divide-y divide-border rounded-xl ring-1 ring-border">
                {(byPost[p.id] ?? []).length === 0 ? <p className="p-3 text-muted">{T('এখনো কোনো দর আসেনি।', 'No offers yet.')}</p> : byPost[p.id].map((o) => (
                  <div key={o.id} className="flex flex-wrap items-center gap-2 p-3">
                    <span className="min-w-0 flex-1"><b>{o.buyerName}</b> · {n(o.qtyKg)} kg × ৳{n(o.priceBdtPerKg, 2)} = ৳{n(Math.round(o.qtyKg * o.priceBdtPerKg))}{o.message && <span className="block text-[13px] text-muted">“{o.message}”</span>}</span>
                    <Pill s={o.status} />
                    {o.status === 'pending' && p.status === 'open' && <><Button onClick={() => answer(o.id, 'accept')}><CheckCircle2 size={16} />{T('গ্রহণ', 'Accept')}</Button><Button variant="secondary" onClick={() => answer(o.id, 'decline')}><XCircle size={16} />{T('না', 'Decline')}</Button></>}
                    {o.status === 'accepted' && o.buyerPhone && <a href={`tel:${o.buyerPhone}`} className="inline-flex items-center gap-1 font-bold text-primary-800 underline"><Phone size={14} />{o.buyerPhone}</a>}
                    {o.status === 'accepted' && <DealTruck crop={p.crop} kg={o.qtyKg} />}
                  </div>
                ))}
              </div>
              {p.status === 'open' && <Button className="mt-3" variant="ghost" onClick={() => close(p.id)}><Lock size={16} />{T('পোস্ট বন্ধ করুন', 'Close the post')}</Button>}
            </div>
          </div>
        </Card>
      ))}
    </>
  );
}

// A deal is agreed: the next step is a truck, asked for with the crop and weight already filled in.
function DealTruck({ crop, kg }) {
  const { T } = useStore();
  const inbox = useInbox();
  return inbox.on ? <Button variant="secondary" onClick={() => inbox.open({ kind: 'truck', details: { goods: crop ?? '', weightKg: String(kg) } })}><Truck size={16} />{T('ট্রাক চাই', 'Ask for a truck')}</Button> : null;
}

function MyOffers({ bz }) {
  const { T, L, s } = useStore();
  const n = (x, dp = 0) => num(x, s.lang, { dp });
  const withdraw = async (id) => { await bazarPost({ op: 'answer', offerId: id, decision: 'withdraw' }); bz.reload(); };
  if (!bz.myOffers.length) return <EmptyState icon={Send} title={T('আপনি এখনো কোনো দর দেননি', 'You have made no offers yet')} text={T('“সব ফসল” থেকে ফসল বেছে দর দিন।', 'Pick a crop under “All crops” and make an offer.')} />;
  return (
    <Card className="divide-y divide-border p-0">
      {bz.myOffers.map((o) => (
        <div key={o.id} className="flex flex-wrap items-center gap-3 p-4 text-[14px]">
          {o.post?.photo ? <img src={o.post.photo} alt="" className="h-14 w-14 rounded-xl object-cover" /> : <span className="grid h-14 w-14 place-items-center rounded-xl bg-paper"><Package size={20} /></span>}
          <span className="min-w-0 flex-1"><b>{o.post?.crop}</b> · {o.post?.ownerName} · {n(o.qtyKg)} kg × ৳{n(o.priceBdtPerKg, 2)}{o.note && <span className="block text-[12.5px] text-muted">{o.note}</span>}</span>
          <Pill s={o.status} />
          {o.status === 'accepted' && o.sellerPhone && <a href={`tel:${o.sellerPhone}`} className="inline-flex items-center gap-1 font-bold text-primary-800 underline"><Phone size={14} />{o.sellerPhone}</a>}
          {o.status === 'accepted' && <DealTruck crop={o.post?.crop} kg={o.qtyKg} />}
          {o.status === 'pending' && <Button variant="ghost" onClick={() => withdraw(o.id)}><Undo2 size={16} />{T('তুলে নিন', 'Withdraw')}</Button>}
        </div>
      ))}
    </Card>
  );
}

export function Office() {
  const { T, s } = useStore();
  const [d, setD] = useState(null);
  useEffect(() => { const load = () => fetch('/api/bazar?op=office', { credentials: 'same-origin', cache: 'no-store' }).then((r) => (r.ok && (r.headers.get('content-type') || '').includes('json') ? r.json() : { posts: [], offers: [] })).then(setD).catch(() => setD({ posts: [], offers: [] })); load(); const t = setInterval(load, 30000); return () => clearInterval(t); }, []);
  if (!d) return <p className="text-muted">{T('দেখা হচ্ছে…', 'Loading…')}</p>;
  const n = (x, dp = 0) => num(x, s.lang, { dp });
  const accepted = d.offers.filter((o) => o.status === 'accepted');
  const kg = accepted.reduce((a, o) => a + o.qtyKg, 0);
  const bdt = accepted.reduce((a, o) => a + o.qtyKg * o.priceBdtPerKg, 0);
  const byId = Object.fromEntries(d.posts.map((p) => [p.id, p]));
  return (
    <>
      <div className="grid gap-3 sm:grid-cols-4">
        {[[T('পোস্ট', 'Posts'), n(d.posts.length)], [T('খোলা', 'Open'), n(d.posts.filter((p) => p.status === 'open').length)], [T('বিক্রি (কেজি)', 'Sold (kg)'), n(kg)], [T('বিক্রির মূল্য', 'Value sold'), `৳${n(Math.round(bdt))}`]].map(([l, v]) => <Card key={l} className="p-4"><p className="text-[13px] text-muted">{l}</p><p className="text-[22px] font-bold">{v}</p></Card>)}
      </div>
      <Card className="overflow-x-auto p-0">
        <table className="w-full min-w-[640px] text-[14px]">
          <thead className="bg-paper text-left text-[12.5px] uppercase tracking-wide text-muted"><tr><th className="p-3">{T('ফসল', 'Crop')}</th><th className="p-3">{T('বিক্রেতা', 'Seller')}</th><th className="p-3">{T('ক্রেতা', 'Buyer')}</th><th className="p-3 text-right">kg</th><th className="p-3 text-right">৳/kg</th><th className="p-3">{T('অবস্থা', 'Status')}</th></tr></thead>
          <tbody className="divide-y divide-border">
            {d.offers.length === 0 ? <tr><td className="p-3 text-muted" colSpan={6}>{T('এই উপজেলায় এখনো কোনো দর নেই।', 'No offers in this upazila yet.')}</td></tr> : d.offers.map((o) => <tr key={o.id}><td className="p-3 font-semibold">{byId[o.postId]?.crop}</td><td className="p-3">{byId[o.postId]?.ownerName}</td><td className="p-3">{o.buyerName}</td><td className="p-3 text-right">{n(o.qtyKg)}</td><td className="p-3 text-right">{n(o.priceBdtPerKg, 2)}</td><td className="p-3"><Pill s={o.status} /></td></tr>)}
          </tbody>
        </table>
      </Card>
      <p className="flex items-center gap-1.5 text-[12.5px] text-muted"><Building2 size={14} />{T('অফিস শুধু দেখে; দর ও উত্তর দুই পক্ষের নিজের।', 'The office only watches; offers and answers belong to the two sides.')} <Tags list={['OWN']} /></p>
    </>
  );
}
