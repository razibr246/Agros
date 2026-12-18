// লেনদেন ও ব্যাংক: how much money moved around the harvest in each upazila and of what kind (truck fares in escrow,
// cold store rent, loans on store receipts), with the partner bank branches. Everything here is the demo ledger
// (engine/bankLedger.js over the supply records), marked DEMO until a real bank partner sends its own figures.
import { useMemo, useState } from 'react';
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, Legend, CartesianGrid } from 'recharts';
import { Landmark, Lock, Unlock, Snowflake, HandCoins, AlertTriangle, Building2, ArrowRight } from 'lucide-react';
import { useStore } from '../../store';
import { Card, PageHeader, StatCard, Select, Tags, Note, Button } from '../../components/ui';
import { PassportSummaryCard } from '../../components/supply/PassportLoans';
import { useSupply } from '../../supply/SupplyProvider';
import { useFmt } from '../../supply/useFmt';
import { ledgerSummary, KINDS } from '../../engine/bankLedger';
import { UNIONS } from '../../data/demo';
import { UPAZILAS, UPAZILA_IDS } from '../../data/upazilas';
import TradeInvoiceCard from '../../components/shared/TradeInvoiceCard';
import BreakEvenCard from '../../components/shared/BreakEvenCard';

const KIND_COLOR = { truck_fare: '#d97706', store_rent: '#0284c7', loan: '#7c3aed' };

export default function Finance() {
  const { T, L, officerUpazila } = useStore();
  const sup = useSupply();
  const f = useFmt();
  const [upz, setUpz] = useState(officerUpazila.id);
  const sum = useMemo(() => ledgerSummary(sup.events, { upazila: upz || undefined }), [sup.events, upz]);
  const all = useMemo(() => ledgerSummary(sup.events), [sup.events]);
  const months = useMemo(() => sum.months.map((m) => {
    const row = { m: new Date(`${m}-01`).toLocaleDateString(f.lang === 'bn' ? 'bn-BD' : 'en-GB', { month: 'short', year: '2-digit' }) };
    for (const k of Object.keys(KINDS)) row[k] = sup.events.filter((e) => e.month === m && e.kind === k && (!upz || e.upazila === upz)).reduce((a, e) => a + e.amountBdt, 0);
    return row;
  }), [sum.months, sup.events, upz, f.lang]);
  const byUpz = UPAZILA_IDS.map((id) => ({ id, ...(all.byUpazila[id] ?? { count: 0, bdt: 0 }), s: ledgerSummary(sup.events, { upazila: id }) }));
  const unionRows = Object.entries(sum.byUnion).sort((a, b) => b[1].bdt - a[1].bdt);
  const unionName = (id) => L(UNIONS.find((u) => u.id === id) ?? { bn: id, en: id });
  const branches = sup.branches.filter((b) => !upz || b.upazila === upz);
  const tk = (v) => `৳${f.n(v)}`;
  return (
    <div className="space-y-5">
      <PageHeader eyebrow={T('উপজেলা কৃষি অফিস', 'Upazila agriculture office')} title={T('লেনদেন ও ব্যাংক', 'Money and banks')}
        subtitle={T('ফসল ঘিরে কোন উপজেলায় কত টাকা, কী ধরনের লেনদেন: ট্রাক ভাড়া (এসক্রো), হিমাগার ভাড়া, রসিদে ঋণ।', 'How much money moved around the harvest in each upazila, and of what kind: truck fares (escrow), cold store rent, loans on receipts.')}
        tags={['DEMO', 'RULE']}
        action={<Select className="!w-56" value={upz} onChange={(e) => setUpz(e.target.value)}><option value="">{T('সব উপজেলা', 'All upazilas')}</option>{UPAZILA_IDS.map((id) => <option key={id} value={id}>{L(UPAZILAS[id].name)}</option>)}</Select>} />
      <Note tone="gold">{T('ডেমো খাতা: নমুনা ট্রিপ, হিমাগার ও ঋণ থেকে যোগ করা। কোনো ব্যাংকের আসল লেনদেন নয়; একটি ব্যাংক যুক্ত হলে তাদের নিজস্ব হিসাব এখানে আসবে।', 'Demo ledger: added up from the sample trips, stores and loans. No bank’s real transactions; once a bank partners, its own figures come here.')}</Note>
      <PassportSummaryCard />

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <StatCard icon={Landmark} tone="green" label={T('মোট লেনদেন', 'All money')} value={tk(sum.totalBdt)} note={T(`${f.n(sum.count)}টি`, `${f.n(sum.count)} items`)} tag="DEMO" />
        <StatCard icon={Lock} tone="amber" label={T('এসক্রোতে আটকে', 'Held in escrow')} value={tk(sum.heldBdt)} tag="DEMO" />
        <StatCard icon={Unlock} tone="green" label={T('চালককে ছাড়া', 'Released to drivers')} value={tk(sum.releasedBdt)} tag="DEMO" />
        <StatCard icon={Snowflake} tone="blue" label={T('হিমাগার ভাড়া', 'Store rent')} value={tk(sum.rentDueBdt)} tag="DEMO" />
        <StatCard icon={HandCoins} tone="violet" label={T('রসিদে ঋণ', 'Receipt loans')} value={tk(sum.loansOutBdt)} note={sum.disputedBdt ? T(`বিরোধে ${tk(sum.disputedBdt)}`, `${tk(sum.disputedBdt)} disputed`) : null} tag="DEMO" />
      </div>

      <div className="grid gap-4 xl:grid-cols-5">
        <Card className="p-5 xl:col-span-3">
          <div className="flex items-center justify-between"><h3 className="text-[16px] font-bold">{T('মাস অনুযায়ী, ধরন অনুযায়ী', 'By month and kind')}</h3><Tags list={['DEMO']} /></div>
          <div className="mt-3 h-[280px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={months} margin={{ top: 8, right: 8, left: 8, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e5e7eb" />
                <XAxis dataKey="m" tick={{ fontSize: 12 }} />
                <YAxis tick={{ fontSize: 11 }} tickFormatter={(v) => (v >= 1e5 ? `${f.n(v / 1e5, 1)}L` : f.n(v))} width={48} />
                <Tooltip formatter={(v, k) => [tk(v), L(KINDS[k])]} />
                <Legend formatter={(k) => L(KINDS[k])} />
                {Object.keys(KINDS).map((k) => <Bar key={k} dataKey={k} stackId="a" fill={KIND_COLOR[k]} radius={k === 'loan' ? [6, 6, 0, 0] : 0} animationDuration={700} />)}
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>
        <Card className="p-5 xl:col-span-2">
          <div className="flex items-center justify-between"><h3 className="text-[16px] font-bold">{T('উপজেলা অনুযায়ী', 'By upazila')}</h3><Tags list={['DEMO']} /></div>
          <ul className="mt-3 space-y-2">
            {byUpz.map((u) => {
              const max = Math.max(1, ...byUpz.map((x) => x.bdt));
              return (
                <li key={u.id}>
                  <button type="button" onClick={() => setUpz(u.id)} className={`w-full rounded-lg px-2 py-1.5 text-left transition hover:bg-primary-50 ${upz === u.id ? 'bg-primary-50 ring-1 ring-primary-200' : ''}`}>
                    <span className="flex justify-between text-[13.5px]"><span className="font-semibold">{L(UPAZILAS[u.id].name)}</span><span className="tabular text-muted">{tk(u.bdt)} · {f.n(u.count)}</span></span>
                    <span className="mt-1 flex h-2 overflow-hidden rounded-full bg-black/[.05]">{Object.keys(KINDS).map((k) => <span key={k} className="h-full transition-[width] duration-700" style={{ width: `${((u.s.byKind[k]?.bdt ?? 0) / max) * 100}%`, background: KIND_COLOR[k] }} />)}</span>
                  </button>
                </li>
              );
            })}
          </ul>
        </Card>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card className="p-5">
          <div className="flex items-center justify-between"><h3 className="text-[16px] font-bold">{upz ? T(`${L(UPAZILAS[upz].name)}: ইউনিয়ন অনুযায়ী`, `${L(UPAZILAS[upz].name)}: by union`) : T('ইউনিয়ন অনুযায়ী', 'By union')}</h3><Tags list={['DEMO']} /></div>
          {!unionRows.length ? <p className="mt-3 text-[14px] text-muted">—</p> : <ul className="mt-3 divide-y divide-border/60">{unionRows.map(([u, v]) => <li key={u} className="flex justify-between gap-2 py-2 text-[13.5px]"><span className="font-semibold">{unionName(u)}</span><span className="tabular text-muted">{tk(v.bdt)} · {f.n(v.count)}</span></li>)}</ul>}
          <div className="mt-4 space-y-1 text-[13px]">{Object.entries(sum.byState).sort((a, b) => b[1].bdt - a[1].bdt).map(([k, v]) => { const [kind, st] = k.split(':'); return <p key={k} className="flex justify-between"><span><span className="mr-1.5 inline-block h-2.5 w-2.5 rounded-full" style={{ background: KIND_COLOR[kind] }} />{L(KINDS[kind])} · {st}</span><span className="tabular text-muted">{tk(v.bdt)} ({f.n(v.count)})</span></p>; })}</div>
          {sum.disputedBdt > 0 && <p className="mt-3 flex items-center gap-1.5 text-[13px] font-semibold text-red-700"><AlertTriangle size={15} />{T(`${tk(sum.disputedBdt)} বিরোধে — অফিসের সিদ্ধান্ত লাগবে`, `${tk(sum.disputedBdt)} in dispute — needs the office’s decision`)}</p>}
        </Card>
        <Card className="p-5">
          <div className="flex items-center justify-between"><h3 className="flex items-center gap-2 text-[16px] font-bold"><Building2 size={18} className="text-emerald-700" />{T('অংশীদার ব্যাংক শাখা', 'Partner bank branches')}</h3><Tags list={['DEMO']} /></div>
          <ul className="mt-3 space-y-2">
            {branches.map((b) => (
              <li key={b.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-white p-3 ring-1 ring-border">
                <span><span className="block text-[14px] font-bold">{L(b.name)}</span><span className="text-[12.5px] text-muted">{L(UPAZILAS[b.upazila].name)} · {T('রাউটিং', 'routing')} {b.routingNo}</span></span>
                <Button variant="secondary" className="!h-9 text-[13px]" to={`/bank/sample/${b.id}`}>{T('শাখার ডেস্ক', 'Branch desk')}<ArrowRight size={14} /></Button>
              </li>
            ))}
          </ul>
          <p className="mt-3 text-[12.5px] text-muted">{T('কোনো আসল ব্যাংক এখনো যুক্ত নয়। যুক্ত হলে ব্যাংক অ্যাকাউন্ট খুলে উপজেলা অফিসের যাচাইয়ের পরে কাজ করবে।', 'No real bank has joined yet. A bank that joins opens a bank account here and works once the upazila office has checked it.')}</p>
        </Card>
      </div>
      <div className="mt-6 space-y-5">
        <TradeInvoiceCard roleBadge={T('ব্যাংকার / ট্রেড ফাইন্যান্স', 'Banker / Trade Finance')} />
        <BreakEvenCard roleLabel={T('ব্যাংকার / ঋণ যাচাই', 'Banker / Underwriting')} />
      </div>
    </div>
  );
}
