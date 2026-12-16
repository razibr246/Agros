// /farmer/credit — ঋণ পাসপোর্ট. The farmer sees, before any bank does, what their own records say: each factor, its
// points and its evidence. They add what only they know (mobile-money months, season budget), choose a bank, agree,
// and a sealed passport goes with the loan request. Rules: engine/creditPassport.js (tested).
import { useMemo, useState } from 'react';
import { ShieldCheck, HandCoins, Lock, CalendarClock, Info } from 'lucide-react';
import { useStore } from '../../store';
import { useSupply } from '../../supply/SupplyProvider';
import { Card, PageHeader, Button, Input, Select, Tags, Note, ProgressBar } from '../../components/ui';
import { scorePassport, issuePassport, askLoan, BAND_TEXT } from '../../engine/creditPassport';
import { saveRequest, useRequests } from '../../supply/passportBox';
import { num, yearOf } from '../../engine/dates';

const STATE_TEXT = { asked: ['ব্যাংকে পাঠানো হয়েছে', 'Sent to the bank'], visit: ['মাঠ পরিদর্শন ঠিক হয়েছে', 'Field visit set'], approved: ['অনুমোদিত', 'Approved'], declined: ['হয়নি', 'Declined'] };
const BAND_TONE = { strong: 'bg-emerald-600', fair: 'bg-amber-500', thin: 'bg-slate-400' };

export default function CreditPassport() {
  const { T, L, s, farmer, upazila, today, chosen } = useStore();
  const sup = useSupply();
  const all = useRequests();
  const mine = all.filter((r) => r.passport.farmerId === farmer.id).reverse();
  const [months, setMonths] = useState('');
  const [budget, setBudget] = useState('');
  const [season, setSeason] = useState('boro');
  const [bank, setBank] = useState('');
  const [amount, setAmount] = useState('');
  const [agree, setAgree] = useState(false);
  const [err, setErr] = useState('');

  const input = useMemo(() => {
    const since90 = today - 90 * 864e5;
    const own = (x) => x?.farmerId === farmer.id || x?.customer?.id === farmer.id || x?.farmer?.id === farmer.id || x?.farmer === farmer.id;
    const trades = [
      ...sup.bookings.filter(own).map((b) => ({ state: b.state })),
      ...sup.stores.flatMap((st) => (st.bookings ?? []).filter(own).map((b) => ({ state: b.state }))),
    ];
    return {
      actions: (s.actionLog ?? []).filter((a) => a.farmerId === farmer.id),
      plan: chosen ? { crop: L(chosen.crop?.name ?? chosen.name ?? { en: 'Season crop', bn: 'মৌসুমের ফসল' }), seasonId: season } : { crop: null, seasonId: season },
      trades,
      loans: sup.loans.filter(own).map((l) => ({ state: l.state })),
      mobileMonths: Number(months) || 0,
      soilTested: Object.keys(s.soilTests ?? {}).length > 0,
      hazards90: (s.hazardLog ?? []).filter((h) => (h.farmerId ?? farmer.id) === farmer.id && Number(Date.parse(h.d ?? h.at ?? 0)) >= since90).length,
    };
  }, [s.actionLog, s.soilTests, s.hazardLog, sup.bookings, sup.stores, sup.loans, farmer.id, months, season, chosen, today, L]);
  const sc = scorePassport(input, today);
  const branches = sup.branches.filter((b) => !upazila?.id || b.upazila === upazila.id);
  const bankId = bank || branches[0]?.id || '';
  const bankName = (id) => { const n = sup.branches.find((b) => b.id === id)?.name; return n ? (typeof n === 'string' ? n : L(n)) : id; };
  const ceiling = Math.round((Number(budget) || 0) * { strong: 1, fair: 0.6, thin: 0 }[sc.band]);

  const send = () => {
    setErr('');
    try {
      const p = issuePassport({ farmerId: farmer.id, upazila: upazila?.id, input, budgetBdt: budget, bank: bankId, gYear: yearOf(today), now: Date.now(), consent: agree });
      saveRequest(askLoan(p, amount || p.ceilingBdt || budget));
      setAgree(false);
    } catch (e) { setErr(e.message); }
  };

  return (
    <div className="space-y-5">
      <PageHeader eyebrow={T('জামানত ছাড়া ঋণ', 'A loan without land to pledge')} title={T('ঋণ পাসপোর্ট', 'Credit passport')}
        subtitle={T('আপনার নিজের খাতা, বিক্রি আর শোধ করা ঋণ দিয়ে ব্যাংককে দেখান আপনি কেমন কৃষক। আগে আপনি দেখবেন, তারপর চাইলে পাঠাবেন।', 'Show a bank what your own records, sales and repaid loans say about you. You see it first, and share it only if you choose.')}
        tags={['RULE', 'OWN', 'DEMO']} />

      <div className="grid gap-4 lg:grid-cols-[1.1fr_1fr]">
        <Card className="p-5">
          <div className="flex items-center justify-between gap-3">
            <h2 className="flex items-center gap-2 text-[17px] font-bold"><ShieldCheck size={19} className="text-emerald-700" />{T('আপনার রেকর্ড', 'Your record')}</h2>
            <span className={`rounded-full px-3 py-1 text-[13px] font-bold text-white ${BAND_TONE[sc.band]}`}>{T(BAND_TEXT[sc.band].bn, BAND_TEXT[sc.band].en)} · {num(sc.score, s.lang)}/100</span>
          </div>
          <ul className="mt-4 space-y-3">
            {sc.factors.map((f) => (
              <li key={f.id}>
                <div className="flex items-baseline justify-between gap-2 text-[14px]">
                  <span className="font-semibold">{T(f.bn, f.en)}</span>
                  <span className="tabular-nums text-muted">{num(f.points, s.lang)} / {num(f.max, s.lang)} <Tags list={[f.tag]} /></span>
                </div>
                <ProgressBar value={(f.points / f.max) * 100} className="mt-1" />
                <p className="mt-0.5 text-[12.5px] text-muted">{f.evidence}</p>
              </li>
            ))}
          </ul>
          {sc.band === 'thin' && <Note className="mt-4" tone="info">{T('রেকর্ড কম মানে "না" নয়। ব্যাংক আগে মাঠে দেখতে আসবে। "আমি করেছি" চাপুন, ট্রাক ও হিমাগার Agros দিয়ে বুক করুন — রেকর্ড বাড়বে।', 'A thin record is not a "no": the bank must offer a field visit first. Tap "I did this" on your jobs and book trucks and cold stores through Agros, and the record grows.')}</Note>}
          {sc.weatherRisk && <Note className="mt-3" tone="gold">{T('এই মৌসুমে আবহাওয়ার ঝুঁকি বেশি: স্কোর কমেনি, শোধের সময় ৬০ দিন পিছানো হয়েছে।', 'Weather risk is high this season: your score is not lowered; repayment moves 60 days past harvest instead of 30.')}</Note>}
          <p className="mt-4 flex items-start gap-2 text-[12.5px] text-muted"><Info size={15} className="mt-0.5 shrink-0" />{T('লিঙ্গ, ধর্ম, নাম, এনআইডি, ফোন নম্বর বা পরিবারের তথ্য কখনো গোনা হয় না। পয়েন্ট Agros-এর নিজস্ব নিয়ম, যাচাই করা ক্রেডিট মডেল নয়; সিদ্ধান্ত ব্যাংকের।', 'Gender, religion, name, NID, phone number and family details are never used. The points are Agros’s own rule of thumb, not a validated credit model; the bank decides.')}</p>
        </Card>

        <Card className="p-5">
          <h2 className="flex items-center gap-2 text-[17px] font-bold"><HandCoins size={19} className="text-emerald-700" />{T('মৌসুমি ঋণ চান', 'Ask for a season loan')}</h2>
          <div className="mt-4 grid gap-3">
            <label className="grid gap-1 text-[14px] font-semibold">{T('কত মাস বিকাশ/নগদ চালু ছিল? (শেষ ১২ মাস)', 'Months your mobile money was active (last 12)')}
              <Input type="number" min="0" max="12" inputMode="numeric" value={months} onChange={(e) => setMonths(e.target.value)} placeholder="0–12" />
              <span className="text-[12px] font-normal text-muted">{T('আপনার নিজের কথা (OWN); ব্যাংক চাইলে স্টেটমেন্ট দেখবে।', 'Your own entry (OWN); the bank may ask to see the statement.')}</span>
            </label>
            <label className="grid gap-1 text-[14px] font-semibold">{T('এই মৌসুমে বীজ-সার-সেচে কত টাকা লাগবে?', 'Your input budget for this season (৳)')}
              <Input type="number" min="0" inputMode="numeric" value={budget} onChange={(e) => setBudget(e.target.value)} />
            </label>
            <label className="grid gap-1 text-[14px] font-semibold">{T('কোন মৌসুম?', 'Which season?')}
              <Select value={season} onChange={(e) => setSeason(e.target.value)}>
                <option value="boro">{T('বোরো', 'Boro')}</option><option value="aus">{T('আউশ', 'Aus')}</option><option value="aman">{T('আমন', 'Aman')}</option>
              </Select>
            </label>
            <label className="grid gap-1 text-[14px] font-semibold">{T('কোন ব্যাংক শাখা?', 'Which bank branch?')}
              <Select value={bankId} onChange={(e) => setBank(e.target.value)}>
                {branches.map((b) => <option key={b.id} value={b.id}>{bankName(b.id)}</option>)}
                {!branches.length && <option value="">{T('এই উপজেলায় শাখা নেই', 'No branch in this upazila')}</option>}
              </Select>
            </label>
            <label className="grid gap-1 text-[14px] font-semibold">{T('কত টাকা চান?', 'How much do you ask for? (৳)')}
              <Input type="number" min="0" inputMode="numeric" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder={ceiling ? String(ceiling) : ''} />
              <span className="text-[12px] font-normal text-muted">{T(`প্রস্তাবিত সীমা ৳${num(ceiling, 'bn')} (রেকর্ড অনুযায়ী বাজেটের অংশ)।`, `Suggested ceiling ৳${num(ceiling, 'en')} (a share of your budget by record).`)}</span>
            </label>
            <label className="flex items-start gap-2 text-[14px]">
              <input type="checkbox" className="mt-1 h-5 w-5" checked={agree} onChange={(e) => setAgree(e.target.checked)} />
              <span>{T(`আমি রাজি: শুধু এই শাখা (${bankName(bankId)}) এই পাসপোর্ট দেখবে, ৩০ দিনের জন্য।`, `I agree: only this branch (${bankName(bankId)}) sees this passport, for 30 days.`)}</span>
            </label>
            {err && <p role="alert" className="text-[13px] font-semibold text-red-700">{err}</p>}
            <Button onClick={send} disabled={!agree || !bankId}><Lock size={16} />{T('সিল করে পাঠান', 'Seal and send')}</Button>
          </div>
        </Card>
      </div>

      <Card className="p-5">
        <div className="flex items-center justify-between"><h2 className="flex items-center gap-2 text-[17px] font-bold"><CalendarClock size={19} className="text-emerald-700" />{T('আমার আবেদন', 'My requests')}</h2><Tags list={['DEMO']} /></div>
        {!mine.length ? <p className="mt-2 text-[14px] text-muted">{T('এখনো কোনো আবেদন নেই।', 'No requests yet.')}</p> : (
          <ul className="mt-3 divide-y divide-line">
            {mine.map((r) => {
              const last = r.history[r.history.length - 1];
              return (
                <li key={r.id} className="flex flex-wrap items-center justify-between gap-2 py-3 text-[14px]">
                  <span><b>{r.passport.id}</b> · {bankName(r.passport.bank)} · ৳{num(r.amountBdt, s.lang)}</span>
                  <span className="text-muted">{T(...STATE_TEXT[r.state])}{last.note ? ` — ${last.note}` : ''}{r.passport.repayBy ? T(` · শোধ ${r.passport.repayBy}`, ` · repay by ${r.passport.repayBy}`) : ''}</span>
                </li>
              );
            })}
          </ul>
        )}
        <p className="mt-3 text-[12.5px] text-muted">{T('এই ডেমোতে আবেদন শুধু এই ব্রাউজারে থাকে; ব্যাংকের পাতা (/bank/loans) একই ব্রাউজারে খুললে দেখা যায়। দুই ফোনের মধ্যে পাঠাতে সার্ভার রুট লাগবে, যা এখনো তৈরি হয়নি।', 'In this demo requests stay in this browser; open the bank page (/bank/loans) in the same browser to see them. Sending between two phones needs a server route, which is not built yet.')}</p>
      </Card>
    </div>
  );
}
