// Machine owners on Agros: owners who opened a seller shop (/seller) and listed a machine at their own rate. The farmer
// picks a day and the area, books, and follows the job with a code the owner asks for at the field. One job a day per
// machine (engine/krishiDokan.js bookedDates). A rate per bigha for a combine, reaper or thresher is set beside the
// 2017 survey range (machine_hire.js), which is older than today's prices. No sample owners: none are invented.
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Tractor, CalendarDays, Star, BadgeCheck } from 'lucide-react';
import { useStore } from '../../store';
import { Card, Tags, Note, Button, Input } from '../ui';
import { dokan, useDokan } from '../../shop/dokanStore';
import { MACHINE_TYPES, machineOf, search, bookedDates, sellerScore, buyerCancel, OPEN, isoToday } from '../../engine/krishiDokan';
import { quoteCheck } from '../../engine/machineHire';
import { RENT_2017, BIGHA_DEC, SOURCES } from '../../data/support/machine_hire';
import { num } from '../../engine/dates';

const UNIT = { bigha: ['বিঘা', 'bigha'], hour: ['ঘণ্টা', 'hour'], day: ['দিন', 'day'] };
const SAY = { placed: ['মালিককে পাঠানো', 'Sent to the owner'], accepted: ['মালিক রাজি', 'Owner agreed'], packed: ['প্রস্তুত', 'Getting ready'], on_way: ['যন্ত্র আসছে', 'Machine on its way'], delivered: ['কাজ শেষ', 'Job done'], cancelled: ['বাতিল', 'Cancelled'], refused: ['মালিক পারেননি', 'Owner could not'] };

export default function MachineOwners({ areaDec }) {
  const { T, L, s, farmer, upazila } = useStore();
  const db = useDokan();
  const today = isoToday();
  const [type, setType] = useState(null);
  const [pick, setPick] = useState({});
  const [msg, setMsg] = useState('');
  const n = (v, dp = 0) => num(v, dp, s.lang);
  const owners = search(db.listings, { category: 'machine', upazila: upazila?.id }, db.sellers).filter((l) => !type || l.machine === type);
  const mine = db.orders.filter((o) => o.buyer.id === farmer.id && o.items.some((it) => it.machine));
  const defQty = (u) => (u === 'bigha' ? Math.max(1, Math.round(Number(areaDec || 0) / BIGHA_DEC)) : 1);

  const book = (l) => {
    const p = pick[l.id] || {};
    try {
      dokan.placeOrders([{ listingId: l.id, qty: Number(p.qty ?? defQty(l.unit)) }], {
        buyer: { id: farmer.id, name: L(farmer.name) }, upazila: upazila?.id, method: 'delivery', pay: p.pay || 'cod', when: { [l.id]: p.date }, today,
      });
      setMsg(T('বুকিং মালিকের কাছে গেছে। নিচে দেখুন।', 'The booking went to the owner. See it below.'));
      setPick({ ...pick, [l.id]: {} });
    } catch (e) { setMsg(e.message); }
  };

  return (
    <Card className="p-5 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 text-[20px] font-bold"><Tractor size={20} className="text-primary-700" aria-hidden="true" />{T('এগ্রোসে যন্ত্রের মালিক, আপনার কাছে', 'Machine owners on Agros, near you')}</h2>
        <Tags list={['OWN']} />
      </div>
      <p className="mt-1 text-[13.5px] text-muted">{T('মালিক নিজের দর দেন; আপনি দিন আর জমি বেছে বুক করেন। একটি যন্ত্র দিনে একটি কাজ নেয়।', 'Owners set their own rate; you pick the day and the area and book. A machine takes one job a day.')}</p>
      <div className="mt-3 flex gap-2 overflow-x-auto pb-1">
        <Chip on={!type} onClick={() => setType(null)}>{T('সব', 'All')}</Chip>
        {MACHINE_TYPES.map((m) => <Chip key={m.id} on={type === m.id} onClick={() => setType(m.id)}>{L(m)}</Chip>)}
      </div>
      {msg && <Note className="mt-3">{msg}</Note>}

      {owners.length === 0 ? (
        <div className="mt-4 rounded-2xl bg-canvas p-4 text-[14px]">
          <p className="font-semibold">{T('আপনার উপজেলায় এখনো কোনো মালিক এগ্রোসে যন্ত্র দেননি।', 'No owner in your upazila has listed a machine on Agros yet.')}</p>
          <p className="mt-1 text-muted">{T('যন্ত্রের মালিক? ', 'Own a machine? ')}<Link to="/seller" className="font-bold text-primary-800 underline">{T('বিক্রেতার ডেস্কে দোকান খুলে যন্ত্র দিন', 'Open a shop on the seller desk and list it')}</Link>{T('। ততক্ষণ নিচে নিজের ফোনে জানা দর লিখে রাখুন।', '. Meanwhile, note a rate you got by phone below.')}</p>
        </div>
      ) : (
        <ul className="mt-4 grid gap-3 md:grid-cols-2">
          {owners.map((l) => {
            const seller = db.sellers.find((x) => x.id === l.sellerId);
            const score = sellerScore(db.orders, l.sellerId);
            const taken = bookedDates(db.orders, l.id).filter((d) => d >= today);
            const p = pick[l.id] || {};
            const qty = Number(p.qty ?? defQty(l.unit));
            const qc = l.unit === 'bigha' && RENT_2017[l.machine] ? quoteCheck(l.machine, l.price) : null;
            const busy = p.date && taken.includes(p.date);
            return (
              <li key={l.id} className="rounded-2xl p-4 ring-1 ring-border">
                <p className="text-[16px] font-bold">{L(machineOf(l.machine) ?? l.name)} <span className="text-[13px] font-semibold text-muted">· {L(l.name)}</span></p>
                <p className="text-[13.5px] text-muted">{L(seller?.name ?? { bn: '', en: '' })}{score.stars != null && <span className="ml-1 inline-flex items-center gap-0.5 text-amber-700"><Star size={11} fill="currentColor" />{n(score.stars, 1)} ({n(score.ratings)})</span>}{score.delivered > 0 && ` · ${T(`${n(score.delivered)}টি কাজ শেষ`, `${score.delivered} jobs done`)}`}</p>
                <p className="mt-1 text-[20px] font-extrabold text-primary-800">৳{n(l.price)} <span className="text-[13px] font-semibold text-muted">/ {T(...(UNIT[l.unit] || [l.unit, l.unit]))}</span></p>
                {qc && <p className={`text-[12.5px] ${qc.where === 'above' ? 'text-amber-800' : 'text-muted'}`}>{T(`২০১৭ জরিপে বিঘায় ৳${n(qc.lo)}–${n(qc.hi)}; এই দর ${qc.where === 'above' ? 'বেশি (দাম তখনের পর বেড়েছে)' : qc.where === 'below' ? 'কম' : 'তার মধ্যে'}।`, `2017 survey: ৳${qc.lo}–${qc.hi} a bigha; this rate is ${qc.where === 'above' ? 'above (prices have risen since)' : qc.where}.`)} <a className="underline" href={SOURCES.islam2017.url} target="_blank" rel="noreferrer">{T('উৎস', 'Source')}</a> <Tags list={['RECORD']} /></p>}
                {taken.length > 0 && <p className="mt-1 flex flex-wrap items-center gap-1 text-[12.5px] text-muted"><CalendarDays size={13} />{T('বুক হয়ে আছে:', 'Already booked:')} {taken.slice(0, 5).join(', ')}{taken.length > 5 && ' …'}</p>}
                <div className="mt-2 grid grid-cols-[1fr_90px] gap-2">
                  <label className="text-[12.5px] font-semibold">{T('কোন দিন', 'Which day')}<Input type="date" min={today} value={p.date || ''} onChange={(e) => setPick({ ...pick, [l.id]: { ...p, date: e.target.value } })} /></label>
                  <label className="text-[12.5px] font-semibold">{T(...(UNIT[l.unit] || [l.unit, l.unit]))}<Input inputMode="numeric" value={p.qty ?? String(defQty(l.unit))} onChange={(e) => setPick({ ...pick, [l.id]: { ...p, qty: e.target.value.replace(/[^0-9]/g, '') } })} /></label>
                </div>
                {busy && <p className="mt-1 text-[12.5px] text-rose-800">{T('এই দিন বুক হয়ে আছে, অন্য দিন বাছুন।', 'That day is taken; pick another.')}</p>}
                <div className="mt-2 flex flex-wrap items-center gap-2">
                  <select aria-label={T('কীভাবে দেবেন', 'How you pay')} value={p.pay || 'cod'} onChange={(e) => setPick({ ...pick, [l.id]: { ...p, pay: e.target.value } })} className="h-10 rounded-xl border border-border bg-white px-2 text-[13.5px]">
                    <option value="cod">{T('কাজের পরে টাকা', 'Pay after the job')}</option>
                    <option value="escrow">{T('আগে, এসক্রোতে (ডেমো)', 'Ahead, in escrow (demo)')}</option>
                  </select>
                  <Button onClick={() => book(l)} disabled={!p.date || busy || !(qty > 0)}>{T(`বুক করুন · ৳${n(l.price * (qty || 0))}`, `Book · ৳${n(l.price * (qty || 0))}`)}</Button>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      {mine.length > 0 && (
        <div className="mt-5">
          <p className="text-[15px] font-bold">{T('আমার যন্ত্র বুকিং', 'My machine bookings')}</p>
          <ul className="mt-2 divide-y divide-border rounded-2xl bg-canvas">
            {mine.map((o) => {
              const it = o.items.find((x) => x.machine);
              return (
                <li key={o.id} className="flex flex-wrap items-center gap-2 p-3.5 text-[14px]">
                  <span className="min-w-0 flex-1"><b>{L(machineOf(it.machine) ?? it.name)}</b> · {L(db.sellers.find((x) => x.id === o.sellerId)?.name ?? { bn: '', en: '' })}
                    <span className="block text-[12.5px] text-muted">{it.date} · {n(it.qty)} {T(...(UNIT[it.unit] || [it.unit, it.unit]))} · ৳{n(o.total)} · {T(...(SAY[o.status] || [o.status, o.status]))}</span></span>
                  {OPEN.has(o.status) && <span className="rounded-xl bg-white px-2.5 py-1 text-[13px] ring-1 ring-border">{T('কাজ শেষে কোড বলুন: ', 'Read out after the job: ')}<b className="font-mono tracking-widest">{dokan.codeFor(o.id, farmer.id) ?? '——'}</b></span>}
                  {o.status === 'delivered' && <BadgeCheck size={18} className="text-emerald-700" aria-label={T('কাজ শেষ', 'Done')} />}
                  {['placed', 'accepted'].includes(o.status) && <Button variant="ghost" onClick={() => { try { dokan.act(o.id, (x, ls) => buyerCancel(x, { buyerId: farmer.id, at: new Date().toISOString() }, ls)); } catch (e) { setMsg(e.message); } }}>{T('বাতিল', 'Cancel')}</Button>}
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </Card>
  );
}

function Chip({ on, onClick, children }) {
  return <button type="button" aria-pressed={on} onClick={onClick} className={`inline-flex min-h-10 shrink-0 items-center rounded-full px-3.5 text-[13.5px] font-semibold ${on ? 'bg-primary-700 text-white' : 'bg-white ring-1 ring-border hover:bg-primary-50'}`}>{children}</button>;
}
