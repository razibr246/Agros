// The bank branch's queue of season loans asked with a credit passport (engine/creditPassport.js). The branch sees
// the factors and their evidence, never the farmer's personal details, and decides: approve within the suggested
// ceiling, set a field visit, or decline with a reason the farmer can read (a thin record needs a visit first).
import { useState } from 'react';
import { ShieldCheck, CheckCircle2, XCircle, MapPin } from 'lucide-react';
import { useStore } from '../../store';
import { Card, Button, Input, Tags, Note } from '../ui';
import { checkPassport, decideLoan, passportSummary, BAND_TEXT, FACTORS } from '../../engine/creditPassport';
import { saveRequest, useRequests } from '../../supply/passportBox';

const STATE = { asked: ['নতুন', 'New'], visit: ['পরিদর্শন', 'Visit set'], approved: ['অনুমোদিত', 'Approved'], declined: ['না', 'Declined'] };

export default function PassportLoans({ branchIds = [], by = 'BANK' }) {
  const { T } = useStore();
  const all = useRequests();
  const list = all.filter((r) => !branchIds.length || branchIds.includes(r.passport.bank)).reverse();
  const [note, setNote] = useState({});
  const [amt, setAmt] = useState({});
  const [err, setErr] = useState({});
  const act = (r, action) => {
    try {
      saveRequest(decideLoan(r, action, { by, note: note[r.id] ?? '', amountBdt: amt[r.id] || undefined }));
      setErr((e) => ({ ...e, [r.id]: '' }));
    } catch (e) { setErr((x) => ({ ...x, [r.id]: e.message })); }
  };
  const fname = (id) => FACTORS.find((f) => f.id === id);
  return (
    <Card className="p-5 lg:col-span-2">
      <div className="flex items-center justify-between gap-2">
        <h3 className="flex items-center gap-2 text-[16px] font-bold"><ShieldCheck size={18} className="text-emerald-700" />{T('ঋণ পাসপোর্টে মৌসুমি ঋণ', 'Season loans on a credit passport')}</h3>
        <Tags list={['RULE', 'OWN', 'DEMO']} />
      </div>
      <p className="mt-1 text-[13px] text-muted">{T('জামানত নেই এমন কৃষক: তার খাতা, বিক্রি আর শোধের রেকর্ড। কম রেকর্ডে আগে মাঠ পরিদর্শন, তারপর সিদ্ধান্ত। শোধের তারিখ ফসল কাটার পরে।', 'Farmers with no collateral: their kept records, sales and repayments. A thin record gets a field visit before any decision; repayment falls after harvest.')}</p>
      {!list.length ? <p className="mt-3 text-[14px] text-muted">{T('কোনো আবেদন নেই। কৃষক /farmer/credit থেকে পাঠালে এখানে আসে (একই ব্রাউজারে)।', 'No requests. They arrive here when a farmer sends one from /farmer/credit (same browser in this demo).')}</p> : (
        <ul className="mt-3 space-y-3">
          {list.map((r) => {
            const p = r.passport;
            const ok = checkPassport(p);
            const open = r.state === 'asked' || r.state === 'visit';
            return (
              <li key={r.id} className="rounded-2xl border border-line p-4">
                <div className="flex flex-wrap items-center justify-between gap-2 text-[14px]">
                  <span><b>{p.id}</b> · {T('আবেদন', 'asks')} ৳{r.amountBdt.toLocaleString('en-IN')} · {T('সীমা', 'ceiling')} ৳{p.ceilingBdt.toLocaleString('en-IN')} · {T(BAND_TEXT[p.band].bn, BAND_TEXT[p.band].en)} ({p.score}/100)</span>
                  <span className="font-semibold">{T(...STATE[r.state])}</span>
                </div>
                <div className="mt-2 flex flex-wrap gap-1.5 text-[12px]">
                  {p.factors.map((f) => <span key={f.id} className="rounded-full bg-black/[.04] px-2 py-0.5" title={f.evidence}>{T(fname(f.id)?.bn, fname(f.id)?.en)} {f.points}/{f.max}</span>)}
                </div>
                <p className="mt-1 text-[12px] text-muted">{p.repayBy ? T(`শোধ: ${p.repayBy}`, `Repay by ${p.repayBy}`) : ''}{p.weatherRisk ? T(' · আবহাওয়ার ঝুঁকি: বাড়তি সময়', ' · weather risk: longer grace') : ''} · {ok.ok ? T('সিল ঠিক আছে', 'seal intact') : ok.why}</p>
                {open && (
                  <div className="mt-3 flex flex-wrap items-center gap-2">
                    <Input className="!w-32" type="number" inputMode="numeric" placeholder={String(r.amountBdt)} value={amt[r.id] ?? ''} onChange={(e) => setAmt({ ...amt, [r.id]: e.target.value })} aria-label={T('অনুমোদিত টাকা', 'Amount to approve')} />
                    <Input className="!w-56 flex-1" placeholder={T('কারণ / নোট', 'Reason or note')} value={note[r.id] ?? ''} onChange={(e) => setNote({ ...note, [r.id]: e.target.value })} aria-label={T('নোট', 'Note')} />
                    <Button onClick={() => act(r, 'approve')}><CheckCircle2 size={15} />{T('অনুমোদন', 'Approve')}</Button>
                    {r.state === 'asked' && <Button variant="secondary" onClick={() => act(r, 'visit')}><MapPin size={15} />{T('মাঠ পরিদর্শন', 'Set a visit')}</Button>}
                    <Button variant="ghost" onClick={() => act(r, 'decline')}><XCircle size={15} />{T('না', 'Decline')}</Button>
                  </div>
                )}
                {err[r.id] && <p role="alert" className="mt-2 text-[13px] font-semibold text-red-700">{err[r.id]}</p>}
              </li>
            );
          })}
        </ul>
      )}
      <Note className="mt-3" tone="info">{T('পাসপোর্টে নাম, লিঙ্গ, ধর্ম, এনআইডি, ফোন থাকে না। পয়েন্ট Agros-এর নিয়ম, যাচাই করা ক্রেডিট মডেল নয়।', 'Passports carry no name, gender, religion, NID or phone. The points are Agros’s rule of thumb, not a validated credit model.')}</Note>
    </Card>
  );
}

// The upazila office's view: how many passports, by record band and decision, and the money approved. No farmer ids.
export function PassportSummaryCard() {
  const { T } = useStore();
  const s = passportSummary(useRequests());
  const cell = (label, v) => <div className="rounded-xl bg-black/[.03] p-3"><div className="text-[12px] text-muted">{label}</div><div className="text-[20px] font-bold tabular-nums">{v}</div></div>;
  return (
    <Card className="p-5">
      <div className="flex items-center justify-between gap-2">
        <h3 className="flex items-center gap-2 text-[16px] font-bold"><ShieldCheck size={18} className="text-emerald-700" />{T('ঋণ পাসপোর্ট: জামানতহীন কৃষকের ঋণ', 'Credit passports: loans for farmers without collateral')}</h3>
        <Tags list={['RULE', 'DEMO']} />
      </div>
      <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
        {cell(T('মোট আবেদন', 'Requests'), s.total)}
        {cell(T('কম রেকর্ড (পরিদর্শন দরকার)', 'Thin record (visit needed)'), s.byBand.thin)}
        {cell(T('অনুমোদিত', 'Approved'), s.byState.approved ?? 0)}
        {cell(T('অনুমোদিত টাকা', 'Approved ৳'), `৳${s.approvedBdt.toLocaleString('en-IN')}`)}
      </div>
      <p className="mt-2 text-[12.5px] text-muted">{T('শুধু গণনা, কোনো কৃষকের নাম নয়। কম রেকর্ডের কৃষকদের মাঠ পরিদর্শনে অফিস ব্যাংককে সাহায্য করতে পারে।', 'Counts only, no farmer names. The office can help the bank with field visits for thin-record farmers.')}</p>
    </Card>
  );
}
