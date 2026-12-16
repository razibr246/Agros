// "Sell at the gate or carry it to the hat?" — the middleman check on the Sell page. The farmer types the gate offer
// and the hat price they know; the truck fare comes from the cited rate. Rules: engine/directSale.js (tested).
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Truck, Scale, Users } from 'lucide-react';
import { useStore } from '../../store';
import { Card, Input, Tags, Note } from '../ui';
import { directSale, poolSaving } from '../../engine/directSale';
import { num } from '../../engine/dates';

const VERDICT = {
  carry: ['হাটে নিয়ে যান — বেশি থাকে', 'Carry it to the hat — you keep more', 'bg-emerald-50 border-emerald-300 text-emerald-900'],
  close: ['প্রায় সমান — সময় ও ঝুঁকি ভেবে ঠিক করুন', 'About the same — weigh your time and risk', 'bg-amber-50 border-amber-300 text-amber-900'],
  gate: ['এবার বাড়িতে বিক্রি ঠিক আছে', 'Selling at the gate is fine this time', 'bg-slate-50 border-slate-300 text-slate-800'],
};

export default function DirectSaleCheck() {
  const { T, s } = useStore();
  const [v, setV] = useState({ offerKg: '', hatKg: '', kg: '', km: '', hatFeeKg: '', labourBdt: '', shared: true, neighbours: 4 });
  const set = (k) => (e) => setV({ ...v, [k]: e.type === 'change' && e.target.type === 'checkbox' ? e.target.checked : e.target.value });
  const r = directSale(v);
  const pool = Number(v.kg) > 0 && Number(v.km) > 0 ? poolSaving({ kg: Number(v.kg), km: Number(v.km), neighbours: v.neighbours }) : null;
  const n = (x) => num(x, s.lang);
  const n2 = (x) => num(x, s.lang, { dp: 2 });
  const field = (k, bn, en, ph) => (
    <label className="grid gap-1 text-[13.5px] font-semibold">{T(bn, en)}
      <Input type="number" min="0" inputMode="decimal" value={v[k]} onChange={set(k)} placeholder={ph} />
    </label>
  );
  return (
    <Card className="p-5">
      <div className="flex items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 text-[17px] font-bold"><Scale size={19} className="text-emerald-700" />{T('ফড়িয়ার দাম, না নিজে হাটে?', 'Middleman’s price, or carry it yourself?')}</h2>
        <Tags list={['OWN', 'RULE']} />
      </div>
      <p className="mt-1 text-[13.5px] text-muted">{T('ফড়িয়া বাড়ি থেকে যে দাম দিচ্ছে আর হাটে যে দাম পাবেন, দুটো লিখুন। ট্রাক ভাড়া আসে উদ্ধৃত হারে।', 'Type the price offered at your gate and the price you can get at the hat. The truck fare comes from the cited rate.')}</p>
      <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3">
        {field('offerKg', 'বাড়িতে দাম (৳/কেজি)', 'Gate offer (Tk/kg)', '28')}
        {field('hatKg', 'হাটের দাম (৳/কেজি)', 'Hat price (Tk/kg)', '34')}
        {field('kg', 'কত কেজি', 'How many kg', '1500')}
        {field('km', 'হাট কত কিমি', 'Km to the hat', '12')}
        {field('hatFeeKg', 'হাটের খাজনা (৳/কেজি)', 'Hat fee (Tk/kg)', '0')}
        {field('labourBdt', 'ওঠানো-নামানো (৳)', 'Loading labour (Tk)', '0')}
      </div>
      <label className="mt-3 flex items-center gap-2 text-[14px]"><input type="checkbox" className="h-5 w-5" checked={v.shared} onChange={set('shared')} />{T('প্রতিবেশীদের সাথে এক ট্রাকে (শুধু নিজের অংশের ভাড়া)', 'Share a truck with neighbours (pay only for your share)')}</label>
      {r && (
        <div className={`mt-4 rounded-2xl border p-4 ${VERDICT[r.verdict][2]}`} aria-live="polite">
          <p className="text-[16px] font-bold">{T(VERDICT[r.verdict][0], VERDICT[r.verdict][1])}</p>
          <dl className="mt-2 grid grid-cols-2 gap-x-4 gap-y-1 text-[14px] sm:grid-cols-4">
            <div><dt className="text-muted">{T('বাড়িতে বেচলে', 'At the gate')}</dt><dd className="font-bold tabular-nums">৳{n(r.gate)}</dd></div>
            <div><dt className="text-muted">{T('হাটে বেচলে (খরচ বাদে)', 'At the hat, after costs')}</dt><dd className="font-bold tabular-nums">৳{n(r.direct)}</dd></div>
            <div><dt className="text-muted">{T('পার্থক্য', 'Difference')}</dt><dd className="font-bold tabular-nums">{r.gain >= 0 ? '+' : '−'}৳{n(Math.abs(r.gain))}</dd></div>
            <div><dt className="text-muted">{T('লাভ শুরু হয় হাটে', 'Carrying pays above')}</dt><dd className="font-bold tabular-nums">৳{n2(r.breakEvenKg)}/{T('কেজি', 'kg')}</dd></div>
          </dl>
          <p className="mt-2 text-[12.5px]">{T(`ট্রাক ৳${n(r.truck)} (উদ্ধৃত হার)। ফড়িয়া হাটের দামের ${n(Math.round(r.keptShare * 100))}% রাখছে, পরিবহনের আগে।`, `Truck ৳${n(r.truck)} at the cited rate. The middleman keeps ${n(Math.round(r.keptShare * 100))}% of the hat price, before transport.`)}</p>
        </div>
      )}
      {pool && pool.savedBdt > 0 && (
        <p className="mt-3 flex items-start gap-2 text-[13.5px]"><Users size={16} className="mt-0.5 shrink-0 text-emerald-700" />{T(`৪ জন মিলে এক ট্রাক নিলে কেজিপ্রতি ভাড়া ৳${n2(pool.aloneKg)} থেকে ৳${n2(pool.pooledKg)} — আপনার বাঁচে ৳${n(pool.savedBdt)}।`, `Four neighbours on one truck: fare per kg falls from ৳${n2(pool.aloneKg)} to ৳${n2(pool.pooledKg)} — you save ৳${n(pool.savedBdt)}.`)}</p>
      )}
      <div className="mt-3 flex flex-wrap gap-3 text-[14px]">
        <Link to="/farmer/truck" className="inline-flex items-center gap-1.5 font-semibold text-emerald-800 underline"><Truck size={15} />{T('ট্রাক বুক করুন', 'Book a truck')}</Link>
        <Link to="/buyer" className="font-semibold text-emerald-800 underline">{T('সরাসরি ক্রেতার কাছে লট তুলুন', 'List a lot for buyers directly')}</Link>
      </div>
      <Note className="mt-3" tone="info">{T('হাটের দাম আপনার নিজের জানা দাম লিখুন। জেলার DAM তালিকা খুচরা দাম, কৃষক যা পান তা নয়, তাই এখানে বসানো হয় না।', 'Use a hat price you know. The district DAM list is retail, not what a farmer is paid, so it is never filled in here.')}</Note>
    </Card>
  );
}
