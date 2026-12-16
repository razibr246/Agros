// The partner bank branch's desk: the upazila's money around the harvest (truck fares held and released in escrow,
// cold store rent due on receipts, loans), and loans against a cold store receipt: a farmer brings the sealed receipt,
// the branch checks its hash and that the lot is still in the store, puts its own value on the crop and decides.
// Everything is the demo (DEMO until a real bank joins); rules: engine/bankLedger.js.
import { useMemo, useState } from 'react';
import { Landmark, Banknote, Lock, Unlock, AlertTriangle, ReceiptText, HandCoins, CheckCircle2, XCircle, Hash, Snowflake, Truck } from 'lucide-react';
import { useStore } from '../../store';
import { Card, Button, Input, Select, Tags, StatCard, Note } from '../ui';
import { useSupply } from '../../supply/SupplyProvider';
import { useFmt } from '../../supply/useFmt';
import { ledgerSummary, KINDS } from '../../engine/bankLedger';
import { receiptIntact } from '../../engine/coldStore';
import { STORE_CROPS } from '../../engine/himagar';
import { UPAZILAS, UPAZILA_IDS } from '../../data/upazilas';
import { UNIONS } from '../../data/demo';
import { placeLabel } from '../truck/BookTruck';
import PassportLoans from './PassportLoans';

const LOAN_WORD = { requested: { bn: 'আবেদন', en: 'Asked' }, approved: { bn: 'অনুমোদিত', en: 'Approved' }, declined: { bn: 'না', en: 'Declined' }, disbursed: { bn: 'টাকা দেওয়া হয়েছে', en: 'Paid out' }, repaid: { bn: 'শোধ', en: 'Repaid' } };
const ESC_WORD = { held: { bn: 'আটকে', en: 'Held' }, released: { bn: 'ছাড়া হয়েছে', en: 'Released' }, disputed: { bn: 'বিরোধ', en: 'Disputed' }, refunded: { bn: 'ফেরত', en: 'Refunded' } };

// section: 'all' or one feature page of the bank app: overview, escrow, loans, ledger.
export default function BankDesk({ sampleId, me, section = 'all' }) {
  const on = (k) => section === 'all' || section === k;
  const { T, L } = useStore();
  const sup = useSupply();
  const f = useFmt();
  const branch = sampleId ? sup.st.branches[sampleId] : null;
  const [upz, setUpz] = useState(branch?.upazila ?? (me?.upazila && UPAZILAS[me.upazila] ? me.upazila : 'godagari'));
  const by = branch?.id ?? (me ? `BANK-${me.id}` : 'BANK');
  const sum = useMemo(() => ledgerSummary(sup.events, { upazila: upz }), [sup.events, upz]);
  const loans = sup.loans.filter((l) => l.upazila === upz).sort((a, b) => String(b.at).localeCompare(String(a.at)));
  const escrows = sup.bookings.filter((b) => b.escrow && b.from?.upazila === upz).sort((a, b) => String(b.escrow.heldAt).localeCompare(String(a.escrow.heldAt)));
  const stores = sup.stores.filter((s) => s.upazila === upz);
  const [val, setVal] = useState({});
  const [note, setNote] = useState({});
  const [ask, setAsk] = useState({ storeId: '', lot: '', amount: '' });
  const askStore = stores.find((s) => s.id === ask.storeId) ?? stores[0];
  const lots = (askStore?.bookings ?? []).filter((b) => b.state === 'in');
  const lot = lots.find((b) => b.id === ask.lot) ?? lots[0];
  const tag = 'DEMO';
  return (
    <div className="space-y-4">
      <Note tone="gold">{T('ব্যাংক অংশীদারিত্ব ডেমো: কোনো আসল টাকা নড়ে না, কোনো ব্যাংকের আসল খাতা নয়। ট্রাক ভাড়া এসক্রো ডেমো, ভাড়া হিমাগারের রসিদ থেকে, ঋণের মূল্য ব্যাংক কর্মকর্তা যা লেখেন।', 'Bank partnership demo: no real money moves and this is no bank’s real book. Truck fares are the escrow demo, rent comes from store receipts, loan values are what the bank officer types.')}</Note>
      <Card className="overflow-hidden">
        <div className="relative bg-gradient-to-br from-emerald-800 via-teal-700 to-cyan-700 p-5 text-white">
          <div aria-hidden className="pointer-events-none absolute -left-10 -bottom-16 h-48 w-48 rounded-full bg-white/10 blur-2xl" />
          <div className="relative flex flex-wrap items-end justify-between gap-3">
            <div>
              <p className="text-[12px] font-bold uppercase tracking-[0.14em] text-white/75">{T('অংশীদার ব্যাংক', 'Partner bank')}</p>
              <h2 className="mt-0.5 text-[22px] font-bold">{branch ? L(branch.name) : me?.name ?? T('ব্যাংক শাখা', 'Bank branch')}</h2>
              {branch?.routingNo && <p className="text-[13px] text-white/80 tabular">{T('রাউটিং', 'Routing')} {branch.routingNo} ({T('নমুনা', 'sample')})</p>}
            </div>
            <label className="text-[13px] font-semibold text-white/90">{T('উপজেলা', 'Upazila')}<Select className="!bg-white/95 !text-ink" value={upz} onChange={(e) => setUpz(e.target.value)} disabled={!!branch}>{UPAZILA_IDS.map((id) => <option key={id} value={id}>{L(UPAZILAS[id].name)}</option>)}</Select></label>
          </div>
        </div>
      </Card>

      {(on('overview') || on('ledger')) && <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard icon={Lock} tone="amber" label={T('এসক্রোতে আটকে', 'Held in escrow')} value={f.tk(sum.heldBdt)} tag={tag} />
        <StatCard icon={Unlock} label={T('চালককে ছাড়া হয়েছে', 'Released to drivers')} value={f.tk(sum.releasedBdt)} tag={tag} />
        <StatCard icon={Snowflake} tone="blue" label={T('হিমাগার ভাড়া পাওনা', 'Store rent due')} value={f.tk(sum.rentDueBdt)} tag={tag} />
        <StatCard icon={HandCoins} tone="violet" label={T('রসিদে ঋণ চলছে', 'Receipt loans out')} value={f.tk(sum.loansOutBdt)} note={sum.loansAskedBdt ? T(`আবেদন ৳${f.n(sum.loansAskedBdt)}`, `asked ৳${f.n(sum.loansAskedBdt)}`) : null} tag={tag} />
      </div>}
      {section === 'ledger' && (
        <Card className="p-5">
          <div className="flex items-center justify-between"><h3 className="text-[16px] font-bold">{T('লেনদেনের হিসাব', 'Money flow')}</h3><Tags list={[tag]} /></div>
          <div className="mt-3 grid gap-5 md:grid-cols-3">
            <div><h4 className="text-[13px] font-bold uppercase tracking-wide text-muted">{T('ধরন', 'Kind')}</h4><ul className="mt-2 space-y-1.5 text-[13.5px]">{Object.entries(sum.byKind).map(([k, v]) => <li key={k} className="flex justify-between gap-2"><span>{L(KINDS[k])}</span><span className="tabular text-muted">৳{f.n(v.bdt)} · {f.n(v.count)}</span></li>)}</ul></div>
            <div><h4 className="text-[13px] font-bold uppercase tracking-wide text-muted">{T('মাস', 'Month')}</h4><ul className="mt-2 space-y-1.5 text-[13.5px]">{sum.months.map((m) => <li key={m} className="flex justify-between gap-2"><span>{m}</span><span className="tabular text-muted">৳{f.n(sum.byMonth[m].bdt)} · {f.n(sum.byMonth[m].count)}</span></li>)}</ul></div>
            <div><h4 className="text-[13px] font-bold uppercase tracking-wide text-muted">{T('ইউনিয়ন', 'Union')}</h4><ul className="mt-2 space-y-1.5 text-[13.5px]">{Object.entries(sum.byUnion).sort((a, b) => b[1].bdt - a[1].bdt).map(([u, v]) => <li key={u} className="flex justify-between gap-2"><span>{L(UNIONS.find((x) => x.id === u) ?? { bn: u, en: u })}</span><span className="tabular text-muted">৳{f.n(v.bdt)}</span></li>)}</ul></div>
          </div>
        </Card>
      )}

      {on('loans') && <div className="grid gap-4 lg:grid-cols-2">
        <PassportLoans branchIds={branch ? [branch.id] : sup.branches.filter((b) => b.upazila === upz).map((b) => b.id)} by={by} />
        <Card className="p-5">
          <div className="flex items-center justify-between"><h3 className="flex items-center gap-2 text-[16px] font-bold"><ReceiptText size={18} className="text-emerald-700" />{T('হিমাগার রসিদে ঋণের আবেদন', 'Loan on a cold store receipt')}</h3><Tags list={['RULE', 'OWN']} /></div>
          <p className="mt-1 text-[13px] text-muted">{T('কৃষক রসিদ আনলে: হ্যাশ মেলে কিনা আর লট এখনো হিমাগারে আছে কিনা দেখা হয়।', 'When a farmer brings a receipt: its hash must match and the lot must still be in the store.')}</p>
          {!stores.length ? <p className="mt-3 text-[14px] text-muted">{T('এই উপজেলায় হিমাগার নেই।', 'No store in this upazila.')}</p> : (
            <div className="mt-3 grid gap-2.5 sm:grid-cols-2">
              <label className="text-[13px] font-semibold">{T('হিমাগার', 'Store')}<Select value={askStore?.id ?? ''} onChange={(e) => setAsk({ ...ask, storeId: e.target.value, lot: '' })}>{stores.map((s) => <option key={s.id} value={s.id}>{L(s.name)}</option>)}</Select></label>
              <label className="text-[13px] font-semibold">{T('রসিদ', 'Receipt')}<Select value={lot?.id ?? ''} onChange={(e) => setAsk({ ...ask, lot: e.target.value })}>{lots.map((b) => <option key={b.id} value={b.id}>{b.receipt?.no} · {b.by} · {f.tonnes(b.kg)}</option>)}</Select></label>
              {lot && <p className="sm:col-span-2 flex flex-wrap items-center gap-2 text-[12.5px] text-muted"><span className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 font-mono ${receiptIntact(lot.receipt) ? 'bg-emerald-50 text-emerald-800' : 'bg-red-50 text-red-800'}`}><Hash size={11} />{lot.receipt?.hash?.slice(0, 12)} {receiptIntact(lot.receipt) ? T('মিলেছে', 'matches') : T('মেলেনি', 'does not match')}</span>{L(STORE_CROPS[lot.crop] ?? { bn: lot.crop, en: lot.crop })} · {f.date(lot.inAt)}</p>}
              <label className="text-[13px] font-semibold">{T('কত টাকা চান', 'Amount asked (Tk)')}<Input type="number" min="1" value={ask.amount} onChange={(e) => setAsk({ ...ask, amount: e.target.value })} /></label>
              <div className="flex items-end"><Button disabled={!lot || !(Number(ask.amount) > 0)} onClick={() => { const r = sup.askLoan({ farmer: { id: lot.farmerId, name: lot.by }, storeId: askStore.id, bookingId: lot.id, amountBdt: Number(ask.amount) }); if (r.ok) setAsk({ ...ask, amount: '' }); }}><HandCoins size={16} />{T('আবেদন নিন', 'Take the request')}</Button></div>
            </div>
          )}
          {sup.error && <p className="mt-2 text-[13px] text-red-700">{sup.error}</p>}
        </Card>

        <Card className="p-5">
          <div className="flex items-center justify-between"><h3 className="flex items-center gap-2 text-[16px] font-bold"><HandCoins size={18} className="text-violet-700" />{T('ঋণের সিদ্ধান্ত', 'Loan decisions')}</h3><Tags list={['OWN', 'DEMO']} /></div>
          {!loans.length ? <p className="mt-3 text-[14px] text-muted">{T('কোনো ঋণ নেই।', 'No loans.')}</p> : (
            <ul className="mt-3 max-h-[420px] space-y-2.5 overflow-y-auto pr-1">
              {loans.map((l) => (
                <li key={l.id} className="rounded-xl bg-white p-3 ring-1 ring-border">
                  <div className="flex flex-wrap items-center justify-between gap-2"><span className="text-[14px] font-bold">{l.farmer?.name} · ৳{f.n(l.amountBdt)}</span><span className="rounded-full bg-black/[.05] px-2 py-0.5 text-[12px] font-semibold">{L(LOAN_WORD[l.state])}</span></div>
                  <p className="text-[12.5px] text-muted">{L(l.storeName ?? { bn: '', en: '' })} · {l.receiptNo} · {L(STORE_CROPS[l.crop] ?? { bn: l.crop, en: l.crop })} {f.tonnes(l.kg)}{l.valueBdt ? T(` · ব্যাংকের মূল্য ৳${f.n(l.valueBdt)}`, ` · bank’s value ৳${f.n(l.valueBdt)}`) : ''}</p>
                  {l.state === 'requested' && (
                    <div className="mt-2 flex flex-wrap gap-2">
                      <Input className="!h-9 !w-36 text-[13px]" type="number" placeholder={T('ফসলের মূল্য ৳', 'Crop value ৳')} value={val[l.id] ?? ''} onChange={(e) => setVal({ ...val, [l.id]: e.target.value })} />
                      <Button className="!h-9 text-[13px]" disabled={!(Number(val[l.id]) > 0)} onClick={() => sup.decideLoan(l.id, 'approve', { by, valueBdt: Number(val[l.id]) })}><CheckCircle2 size={15} />{T('অনুমোদন', 'Approve')}</Button>
                      <Input className="!h-9 !w-40 text-[13px]" placeholder={T('না-এর কারণ', 'Why not')} value={note[l.id] ?? ''} onChange={(e) => setNote({ ...note, [l.id]: e.target.value })} />
                      <Button variant="ghost" className="!h-9 text-[13px]" onClick={() => sup.decideLoan(l.id, 'decline', { by, note: note[l.id] ?? '' })}><XCircle size={15} />{T('না', 'Decline')}</Button>
                    </div>
                  )}
                  {l.state === 'approved' && <Button className="mt-2 !h-9 text-[13px]" onClick={() => sup.decideLoan(l.id, 'disburse', { by })}><Banknote size={15} />{T('টাকা দিন', 'Pay out')}</Button>}
                  {l.state === 'disbursed' && <Button variant="secondary" className="mt-2 !h-9 text-[13px]" onClick={() => sup.decideLoan(l.id, 'repay', { by })}>{T('শোধ হয়েছে', 'Mark repaid')}</Button>}
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>}

      {on('escrow') && <Card className="p-5">
        <div className="flex items-center justify-between"><h3 className="flex items-center gap-2 text-[16px] font-bold"><Truck size={18} className="text-amber-600" />{T('ট্রাক ভাড়ার এসক্রো', 'Truck fare escrows')}</h3><Tags list={[tag]} /></div>
        {!escrows.length ? <p className="mt-3 text-[14px] text-muted">{T('এই উপজেলা থেকে কোনো ট্রিপের টাকা নেই।', 'No trip money from this upazila.')}</p> : (
          <div className="mt-3 overflow-x-auto">
            <table className="w-full min-w-[560px] text-[13.5px]">
              <thead><tr className="text-left text-[12px] uppercase tracking-wide text-muted"><th className="py-2">{T('ট্রিপ', 'Trip')}</th><th>{T('গ্রাহক', 'Customer')}</th><th>{T('পথ', 'Rail')}</th><th className="text-right">{T('টাকা', 'Amount')}</th><th>{T('অবস্থা', 'State')}</th></tr></thead>
              <tbody className="divide-y divide-border/60">{escrows.slice(0, 30).map((b) => <tr key={b.id}><td className="py-2">{placeLabel(b.from, L)} → {placeLabel(b.to, L)}<span className="block font-mono text-[11px] text-muted">{b.id}</span></td><td>{b.customer.name}</td><td>{b.escrow.payRail}</td><td className="text-right tabular">৳{f.n(b.escrow.amountBdt)}</td><td><span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[12px] font-semibold ${b.escrow.state === 'released' ? 'bg-emerald-50 text-emerald-800' : b.escrow.state === 'disputed' ? 'bg-red-50 text-red-800' : 'bg-amber-50 text-amber-900'}`}>{b.escrow.state === 'disputed' && <AlertTriangle size={12} />}{L(ESC_WORD[b.escrow.state] ?? { bn: b.escrow.state, en: b.escrow.state })}</span></td></tr>)}</tbody>
            </table>
          </div>
        )}
        <p className="mt-3 text-[12.5px] text-muted">{Object.entries(sum.byKind).map(([k, v]) => `${L(KINDS[k])}: ${f.n(v.count)} · ৳${f.n(v.bdt)}`).join(' · ')}</p>
      </Card>}
    </div>
  );
}
