// ফসলসেতু · FosolSetu, the harvest bridge: one desk per role that moves a harvest after the field. Every desk starts
// empty and holds only the signed-in account's own records (useDeskRecords: the server when it is live, otherwise this
// browser). Numbers a person types wear the OWN label, numbers the engines work out from them wear RULE.
//   /desk/coop       co-op (samity): pool members' crop, sell as one lot, pay each member by grade and weight
//   /desk/coldstore  cold storage (himagar): free space, hold space, check in by the scale, sealed receipts
//   /desk/driver     trucks: pool small lots going the same way, share the fare, deliver by code
//   /desk/bank       money: which rail for which payment; escrow held until delivery
//   /desk/deals      a lot for sale: bids received, price holds, disputes for the upazila office
// Rules: engine/coop.js, coldStore.js, truckPool.js, payments.js, bids.js; record checks: engine/deskRecords.js.
import { useMemo, useState } from 'react';
import { NavLink, useParams, useSearchParams, Navigate, Link } from 'react-router-dom';
import { Users, Snowflake, Truck, Landmark, Gavel, Scale, Lock, ReceiptText, CheckCircle2, Clock3, Route, KeyRound, Banknote, ShieldCheck, ArrowRight, Plus, Trash2, Save, LogIn, UserPlus, Server, HardDrive, Inbox, LogOut as CheckOutIcon } from 'lucide-react';
import { useStore } from '../../store';
import { Card, Button, Input, Select, Note, PageHeader, Tags, StatCard, ProgressBar, EmptyState } from '../../components/ui';
import { useAccounts } from '../../accounts/AccountsProvider';
import { useDeskRecords } from '../../accounts/useDeskRecords';
import { STATUS, ROLES } from '../../engine/accounts';
import { KIND_ROLES, canKeep } from '../../engine/deskRecords';
import { splitPayout, poolLot, GRADES } from '../../engine/coop';
import { occupancy, holdSpace, checkIn, checkOut, receiptIntact, MAX_SPACE_HOLD_DAYS } from '../../engine/coldStore';
import { poolTrucks, shareFare, poolSaving, newJob, advanceJob, deliveryCode, JOB_STEPS } from '../../engine/truckPool';
import { suggestRails, railAllows, RAILS, RAIL_FACTS, CHECKED, holdEscrow, moveEscrow } from '../../engine/payments';
import { placeBid, rankBids, acceptBid, holdLot, holdState, endHold, openDispute, DISPUTE_REASONS, MAX_HOLD_H, DEPOSIT_SHARE } from '../../engine/bids';
import { num, bnDigits } from '../../engine/dates';
import StoreDesk from '../../components/supply/StoreDesk';
import DriverDesk from '../../components/supply/DriverDesk';
import BankDesk from '../../components/supply/BankDesk';
import SupplyRolePanel from '../../components/supply/SupplyRolePanel';

// The supply network's desks (himagar, truck, bank): a sample one opens with ?sample=<id> without an account (DEMO).
const SUPPLY_DESK = { coldstore: StoreDesk, driver: DriverDesk, bank: BankDesk };

export const HUB_NAME = { bn: 'ফসলসেতু', en: 'FosolSetu' };

const TABS = [
  { k: 'coop', kind: 'pool', icon: Users, bn: 'সমিতি', en: 'Co-op' },
  { k: 'coldstore', kind: 'store', icon: Snowflake, bn: 'হিমাগার', en: 'Cold store' },
  { k: 'driver', kind: 'trip', icon: Truck, bn: 'ট্রাক', en: 'Trucks' },
  { k: 'bank', kind: 'escrow', icon: Landmark, bn: 'টাকা', en: 'Money' },
  { k: 'deals', kind: 'lot', icon: Gavel, bn: 'বিক্রি ও দর', en: 'Sales & bids' },
];
// The desk each role lands on.
export const DESK_OF = { coop: 'coop', coldstore: 'coldstore', driver: 'driver', bank: 'bank', buyer: 'bank', farmer: 'deals' };

// Words for the states the engines keep in English ids.
const STATE_WORD = {
  held: { bn: 'আটকে আছে', en: 'held' }, released: { bn: 'ছাড়া হয়েছে', en: 'released' }, disputed: { bn: 'বিরোধে', en: 'in dispute' },
  refunded: { bn: 'ফেরত', en: 'refunded' }, split: { bn: 'অফিসের ভাগ', en: 'split by the office' },
  open: { bn: 'খোলা', en: 'open' }, sold: { bn: 'বিক্রি হয়েছে', en: 'sold' }, withdrawn: { bn: 'তুলে নেওয়া', en: 'withdrawn' },
};
const rid = (p) => `${p}${Date.now().toString(36)}${Math.floor(Math.random() * 1e4).toString(36)}`;
const nowIso = () => new Date().toISOString();
const useN = () => { const { s } = useStore(); return (x, dp = 0) => num(x, s.lang, { dp }); };
const tk = (n, v) => `৳${n(v)}`;

export default function Desk() {
  const { role } = useParams();
  const { T, L } = useStore();
  const { me, mode } = useAccounts();
  const [params] = useSearchParams();
  const sample = params.get('sample');
  const tab = TABS.find((t) => t.k === role);
  const Supply = SUPPLY_DESK[tab?.k];
  if (!tab) return <Navigate to="/desk/coop" replace />;
  const allowed = me && canKeep(me.role, tab.kind);
  return (
    <div className="mx-auto max-w-6xl space-y-5 px-4 pb-10 pt-[calc(var(--ag-bar-h,0px)+104px)] sm:px-6 sm:pt-[calc(var(--ag-bar-h,0px)+116px)]">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-[12.5px] font-bold uppercase tracking-[0.14em] text-primary-700">{T('ফসল মাঠ থেকে বাজারে', 'From the field to the market')}</p>
          <h1 className="text-[26px] font-bold leading-tight">{T('ফসলসেতু', 'FosolSetu')} <span className="text-[16px] font-semibold text-muted">· {T('FosolSetu', 'ফসলসেতু')}</span></h1>
        </div>
        <div className="flex flex-wrap gap-3"><Link to="/bazar" className="text-[14px] font-semibold text-primary-800 underline">{T('বাজার: ফসল বেচা-কেনা', 'Bazar: buy and sell crops')}</Link>{me && <Link to="/me" className="text-[14px] font-semibold text-primary-800 underline">{T('আমার প্রোফাইল ও টাকার হিসাব', 'My profile and money')}</Link>}</div>
      </div>
      <nav aria-label={T('ডেস্ক', 'Desks')} className="flex gap-1.5 overflow-x-auto rounded-2xl bg-white p-1.5 ring-1 ring-border">
        {TABS.map((t) => (
          <NavLink key={t.k} to={`/desk/${t.k}`} className={({ isActive }) => `inline-flex shrink-0 items-center gap-1.5 rounded-xl px-3.5 py-2 text-[14px] font-semibold transition ${isActive ? 'bg-primary-700 text-white' : 'text-ink hover:bg-primary-50'}`}>
            <t.icon size={16} />{L(t)}
          </NavLink>
        ))}
      </nav>
      {sample && Supply ? <Supply sampleId={sample} /> : mode === 'checking' ? <Card className="p-5 text-[14px] text-muted">{T('অ্যাকাউন্ট দেখা হচ্ছে…', 'Checking your account…')}</Card> : !me ? <SignInFirst tab={tab} /> : (
        <>
          <Note tone={me.status === 'active' ? 'ok' : 'gold'}>
            {T(`${me.name} (${ROLES[me.role]?.bn ?? me.role}) · ${STATUS[me.status]?.bn ?? ''}`, `${me.name} (${ROLES[me.role]?.en ?? me.role}) · ${STATUS[me.status]?.en ?? ''}`)}
            {me.status !== 'active' && T(' — উপজেলা অফিস যাচাই করলে লেখা ও সংরক্ষণ চালু হবে।', ' — writing and saving open once the upazila office has checked your account.')}
            {' '}<WhereNote mode={mode} />
          </Note>
          {tab.k === 'bank' && <RailFinder />}
          {Supply && me.role === tab.k && <Supply me={me} />}
          {allowed ? (
            <>
              {tab.k === 'coop' && <CoopPanel />}
              {tab.k === 'coldstore' && <ColdStorePanel />}
              {tab.k === 'driver' && <DriverPanel />}
              {tab.k === 'bank' && <EscrowPanel />}
              {tab.k === 'deals' && <DealsPanel />}
            </>
          ) : (
            <Note>{T(`এই ডেস্কে রেকর্ড রাখে ${KIND_ROLES[tab.kind].map((r) => ROLES[r]?.bn ?? r).join(', ')} অ্যাকাউন্ট। আপনার ডেস্ক: `, `This desk keeps records for ${KIND_ROLES[tab.kind].map((r) => ROLES[r]?.en ?? r).join(', ')} accounts. Your desk: `)}<Link className="font-bold underline" to={`/desk/${DESK_OF[me.role] ?? 'coop'}`}>{L(TABS.find((t) => t.k === (DESK_OF[me.role] ?? 'coop')))}</Link></Note>
          )}
        </>
      )}
    </div>
  );
}

function WhereNote({ mode }) {
  const { T } = useStore();
  return mode === 'live'
    ? <span className="inline-flex items-center gap-1"><Server size={13} />{T('রেকর্ড সার্ভারে, শুধু আপনার অ্যাকাউন্টে।', 'Records are kept on the server, for your account only.')}</span>
    : <span className="inline-flex items-center gap-1"><HardDrive size={13} />{T('এই সার্ভারে এখনো ডেটাবেস নেই: রেকর্ড শুধু এই ব্রাউজারে থাকে।', 'This server has no database yet: records stay in this browser only.')}</span>;
}

function SignInFirst({ tab }) {
  const { T, L } = useStore();
  const what = {
    coop: T('সদস্যদের ফসল এক লটে, গ্রেড অনুযায়ী দাম, খরচ ওজন অনুযায়ী ভাগ, প্রত্যেকের টাকা পয়সা পর্যন্ত মেলে।', 'Members’ crop in one lot, priced by grade, costs shared by weight, each member’s payout exact to the taka.'),
    coldstore: T('আপনার হিমাগারের খালি জায়গা, ফসল আসার আগে জায়গা ধরে রাখা, গেটের ওজনে রসিদ (হ্যাশসহ)।', 'Your store’s free space, holding space before the crop arrives, receipts on the gate weight (with a hash).'),
    driver: T('একই পথের ছোট লট এক ট্রাকে, ভাড়া ওজন অনুযায়ী ভাগ, গ্রহীতার কোডে ডেলিভারি।', 'Small lots going the same way on one truck, the fare shared by weight, delivery on the receiver’s code.'),
    bank: T('কোন পথে টাকা যাবে, আর ডেলিভারি পর্যন্ত টাকা এসক্রোতে।', 'Which way the money should go, and escrow until delivery.'),
    deals: T('বিক্রির লট, পাওয়া দর, জমা দিয়ে দর আটকানো, বিরোধ।', 'Lots for sale, bids received, holds with a deposit, disputes.'),
  }[tab.k];
  return (
    <>
      {tab.k === 'bank' && <RailFinder />}
      <EmptyState icon={tab.icon} title={T(`${L(tab)} ডেস্ক আপনার নিজের অ্যাকাউন্টে চলে`, `The ${L(tab)} desk runs on your own account`)} text={what}
        action={<div className="flex flex-wrap justify-center gap-2"><Button to="/login"><LogIn size={16} />{T('সাইন ইন', 'Sign in')}</Button><Button to="/join" variant="secondary"><UserPlus size={16} />{T('অ্যাকাউন্ট খুলুন', 'Create an account')}</Button></div>} />
      {SUPPLY_DESK[tab.k] && <div className="mx-auto max-w-2xl"><SupplyRolePanel role={tab.k} /></div>}
    </>
  );
}

// A row of the owner's records to pick from, with a "new" button.
function RecordPicker({ records, sel, onSel, label, onNew, newLabel, canWrite }) {
  const { T } = useStore();
  return (
    <div className="flex flex-wrap items-center gap-2">
      {records.map((r) => <Button key={r.id} variant={r.id === sel ? 'primary' : 'secondary'} onClick={() => onSel(r.id)}>{label(r)}</Button>)}
      {canWrite && <Button variant="ghost" onClick={onNew}><Plus size={16} />{newLabel ?? T('নতুন', 'New')}</Button>}
    </div>
  );
}

function useRecordPanel(kind) {
  const { L } = useStore();
  const desk = useDeskRecords(kind);
  const [sel, setSel] = useState(null);
  const [err, setErr] = useState(null);
  const [busy, setBusy] = useState(false);
  const rec = desk.records.find((r) => r.id === sel) ?? desk.records[0] ?? null;
  const commit = async (data, id = rec?.id) => {
    setBusy(true);
    const r = await desk.save(kind, data, id);
    setBusy(false);
    if (!r.ok) { setErr(L(r.message)); return null; }
    setErr(null); setSel(r.record.id);
    return r.record;
  };
  // Run an engine step on the record's data and save the result; an engine refusal shows as the error.
  const step = async (fn) => { try { const next = fn(rec.data); await commit(next); } catch (e) { setErr(e.message); } };
  const drop = async () => { if (rec && window.confirm('Delete this record?')) { await desk.remove(rec.id); setSel(null); } };
  return { ...desk, rec, sel, setSel, err, setErr, busy, commit, step, drop };
}

const Field = ({ label, children }) => <label className="block text-[13.5px]"><span className="font-semibold">{label}</span>{children}</label>;

// ---- Co-op ----------------------------------------------------------------------------------------------------------
function CoopPanel() {
  const { T, L } = useStore();
  const n = useN();
  const p = useRecordPanel('pool');
  const [creating, setCreating] = useState(false);
  const [form, setForm] = useState({ name: '', crop: '' });
  const [mem, setMem] = useState({ name: '', kg: '', grade: 'A' });
  const [cost, setCost] = useState({ label: '', bdt: '' });
  const d = p.rec?.data;
  const pool = useMemo(() => { try { return d?.members?.length ? poolLot(d.members) : null; } catch { return null; } }, [d]);
  const pay = useMemo(() => {
    if (!d?.members?.length) return null;
    try { return splitPayout(d.members, { pricePerKgByGrade: d.prices, costs: d.costs, coopFeeShare: d.feeShare }); } catch (e) { return { error: e.message }; }
  }, [d]);
  const create = async () => { const r = await p.commit({ name: form.name.trim(), crop: form.crop.trim(), members: [], prices: { A: 0, B: 0, C: 0 }, costs: [], feeShare: 0 }, undefined); if (r) { setCreating(false); setForm({ name: '', crop: '' }); } };
  return (
    <>
      <PageHeader eyebrow={T('কৃষক সমিতি', 'Farmer co-op')} title={d ? d.name : T('আপনার সমিতির লট', 'Your co-op’s lots')} subtitle={T('সদস্যদের ফসল এক লটে; গ্রেড অনুযায়ী দাম; খরচ ওজন অনুযায়ী ভাগ; প্রত্যেকের টাকা পয়সা পর্যন্ত মেলে।', 'Members’ crop in one lot; priced by grade; costs shared by weight; every member’s payout adds up to the taka.')} tags={['OWN', 'RULE']} />
      <RecordPicker records={p.records} sel={p.rec?.id} onSel={p.setSel} label={(r) => r.data.name} onNew={() => setCreating(true)} newLabel={T('নতুন লট', 'New lot')} canWrite={p.canWrite} />
      {(creating || (!p.loading && !p.records.length)) && (
        p.canWrite ? (
          <Card className="p-5">
            <h2 className="text-[17px] font-bold">{T('নতুন লট', 'New lot')}</h2>
            <div className="mt-3 grid gap-3 sm:grid-cols-3">
              <Field label={T('লটের নাম', 'Lot name')}><Input value={form.name} onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} placeholder={T('যেমন: আমন ধান, ডিসেম্বর', 'e.g. Aman paddy, December')} /></Field>
              <Field label={T('ফসল', 'Crop')}><Input value={form.crop} onChange={(e) => setForm((f) => ({ ...f, crop: e.target.value }))} /></Field>
              <div className="flex items-end"><Button loading={p.busy} disabled={form.name.trim().length < 2 || !form.crop.trim()} onClick={create}><Save size={16} />{T('লট খুলুন', 'Open the lot')}</Button></div>
            </div>
          </Card>
        ) : <EmptyState icon={Inbox} title={T('এখনো কোনো লট নেই', 'No lots yet')} text={T('অ্যাকাউন্ট চালু হলে এখানে প্রথম লট খুলবেন।', 'Once your account is active, open your first lot here.')} />
      )}
      {p.err && <Note tone="warn">{p.err}</Note>}
      {d && (
        <>
          <div className="grid gap-3 sm:grid-cols-4">
            <StatCard icon={Users} label={T('সদস্য', 'Members')} value={n(pool?.members ?? 0)} />
            <StatCard icon={Scale} label={T('মোট ওজন', 'Total weight')} value={`${n(pool?.totalKg ?? 0)} kg`} />
            <StatCard icon={Banknote} label={T('বিক্রি', 'Sale')} value={pay && !pay.error ? tk(n, pay.grossBdt) : '—'} />
            <StatCard icon={CheckCircle2} label={T('সদস্যদের হাতে', 'To members')} value={pay && !pay.error ? tk(n, pay.paidOutBdt) : '—'} tone="mint" />
          </div>
          <Card className="p-5">
            <h2 className="text-[17px] font-bold">{T('সদস্যের ফসল যোগ করুন', 'Add a member’s crop')}</h2>
            <div className="mt-3 grid gap-3 sm:grid-cols-4">
              <Input aria-label={T('সদস্যের নাম', 'Member’s name')} placeholder={T('সদস্যের নাম', 'Member’s name')} value={mem.name} onChange={(e) => setMem((m) => ({ ...m, name: e.target.value }))} />
              <Input aria-label="kg" type="number" min="1" placeholder="kg" value={mem.kg} onChange={(e) => setMem((m) => ({ ...m, kg: e.target.value }))} />
              <Select aria-label={T('গ্রেড', 'Grade')} value={mem.grade} onChange={(e) => setMem((m) => ({ ...m, grade: e.target.value }))}>{Object.keys(GRADES).map((g) => <option key={g} value={g}>{L(GRADES[g])}</option>)}</Select>
              <Button disabled={!p.canWrite || !mem.name.trim() || !(Number(mem.kg) > 0)} loading={p.busy} onClick={async () => { const r = await p.commit({ ...d, members: [...d.members, { memberId: rid('m'), name: mem.name.trim(), kg: Number(mem.kg), grade: mem.grade }] }); if (r) setMem({ name: '', kg: '', grade: mem.grade }); }}><Plus size={16} />{T('যোগ করুন', 'Add')}</Button>
            </div>
          </Card>
          <Card className="p-5">
            <h2 className="text-[17px] font-bold">{T('গ্রেডের দাম, খরচ ও সমিতির ফি', 'Grade prices, costs and the co-op fee')}</h2>
            <p className="mt-1 text-[13px] text-muted">{T('দাম ক্রেতার সাথে আপনার ঠিক করা; অ্যাপ কোনো দাম বসায় না।', 'Prices are the ones you agreed with the buyer; the app sets none.')}</p>
            <div className="mt-3 grid gap-3 sm:grid-cols-4">
              {Object.keys(GRADES).map((g) => <Field key={g} label={`${L(GRADES[g])} (৳/kg)`}><Input key={`${p.rec.id}-${g}-${d.prices[g]}`} type="number" min="0" defaultValue={d.prices[g] ?? 0} onBlur={(e) => { const v = Number(e.target.value) || 0; if (v !== d.prices[g]) p.commit({ ...d, prices: { ...d.prices, [g]: v } }); }} disabled={!p.canWrite} /></Field>)}
              <Field label={T('সমিতির ফি %', 'Co-op fee %')}><Input key={`${p.rec.id}-fee-${d.feeShare}`} type="number" min="0" max="19" step="0.5" defaultValue={(d.feeShare ?? 0) * 100} onBlur={(e) => { const v = Math.min(19, Math.max(0, Number(e.target.value) || 0)) / 100; if (v !== d.feeShare) p.commit({ ...d, feeShare: v }); }} disabled={!p.canWrite} /></Field>
            </div>
            <div className="mt-4 grid gap-3 sm:grid-cols-[1fr_10rem_auto]">
              <Input aria-label={T('খরচের নাম', 'Cost')} placeholder={T('খরচ (যেমন ট্রাক ভাড়া)', 'Cost (e.g. truck fare)')} value={cost.label} onChange={(e) => setCost((c) => ({ ...c, label: e.target.value }))} />
              <Input aria-label="৳" type="number" min="0" placeholder="৳" value={cost.bdt} onChange={(e) => setCost((c) => ({ ...c, bdt: e.target.value }))} />
              <Button variant="secondary" disabled={!p.canWrite || !cost.label.trim() || !(Number(cost.bdt) >= 0) || cost.bdt === ''} onClick={async () => { const r = await p.commit({ ...d, costs: [...d.costs, { label: cost.label.trim(), bdt: Number(cost.bdt) }] }); if (r) setCost({ label: '', bdt: '' }); }}><Plus size={16} />{T('খরচ যোগ', 'Add cost')}</Button>
            </div>
            {d.costs.length > 0 && <ul className="mt-3 flex flex-wrap gap-2 text-[13.5px]">{d.costs.map((c, i) => <li key={i} className="inline-flex items-center gap-1.5 rounded-lg bg-paper px-2 py-1 ring-1 ring-border">{c.label} {tk(n, c.bdt)}{p.canWrite && <button type="button" aria-label={T('মুছুন', 'Remove')} onClick={() => p.commit({ ...d, costs: d.costs.filter((_, k) => k !== i) })}><Trash2 size={13} /></button>}</li>)}</ul>}
            {pay?.error && <Note tone="warn" className="mt-3">{pay.error}</Note>}
          </Card>
          {pay && !pay.error && (
            <Card className="overflow-x-auto p-0">
              <table className="w-full min-w-[560px] text-[14px]">
                <thead className="bg-paper text-left text-[12.5px] uppercase tracking-wide text-muted"><tr><th className="p-3">{T('সদস্য', 'Member')}</th><th className="p-3">{T('গ্রেড', 'Grade')}</th><th className="p-3 text-right">kg</th><th className="p-3 text-right">{T('বিক্রি মূল্য', 'Sale value')}</th><th className="p-3 text-right">{T('হাতে পাবেন', 'Payout')}</th><th className="p-3" /></tr></thead>
                <tbody className="divide-y divide-border">
                  {pay.members.map((m) => <tr key={m.memberId}><td className="p-3 font-semibold">{m.name}</td><td className="p-3">{m.grade}</td><td className="p-3 text-right">{n(m.kg)}</td><td className="p-3 text-right">{tk(n, m.grossBdt)}</td><td className="p-3 text-right font-bold text-primary-800">{tk(n, m.payoutBdt)}</td><td className="p-3 text-right">{p.canWrite && <button type="button" aria-label={T('সদস্য সরান', 'Remove member')} onClick={() => p.commit({ ...d, members: d.members.filter((x) => x.memberId !== m.memberId) })}><Trash2 size={14} /></button>}</td></tr>)}
                </tbody>
                <tfoot className="bg-paper text-[13.5px]"><tr><td className="p-3" colSpan={3}>{T('খরচ', 'Costs')} {tk(n, d.costs.reduce((a, c) => a + c.bdt, 0))} · {T('ফি', 'Fee')} {tk(n, pay.coopFeeBdt)}</td><td className="p-3 text-right">{tk(n, pay.grossBdt)}</td><td className="p-3 text-right font-bold">{tk(n, pay.members.reduce((a, m) => a + m.payoutBdt, 0))}</td><td /></tr></tfoot>
              </table>
            </Card>
          )}
          {p.canWrite && <Button variant="ghost" onClick={p.drop}><Trash2 size={16} />{T('এই লট মুছুন', 'Delete this lot')}</Button>}
        </>
      )}
    </>
  );
}

// ---- Cold store -----------------------------------------------------------------------------------------------------
function ColdStorePanel() {
  const { T } = useStore();
  const n = useN();
  const p = useRecordPanel('store');
  const [creating, setCreating] = useState(false);
  const [form, setForm] = useState({ name: '', capT: '', rent: '' });
  const [hold, setHold] = useState({ by: '', crop: '', kg: '', days: 3 });
  const [weigh, setWeigh] = useState({});
  const d = p.rec?.data;
  const occ = d ? occupancy(d, nowIso()) : null;
  const create = async () => {
    const r = await p.commit({ id: rid('HS').toUpperCase(), name: form.name.trim(), upazila: p.me.upazila, capacityKg: Math.round(Number(form.capT) * 1000), rentBdtPerKgSeason: Number(form.rent), bookings: [] }, undefined);
    if (r) { setCreating(false); setForm({ name: '', capT: '', rent: '' }); }
  };
  return (
    <>
      <PageHeader eyebrow={T('হিমাগার', 'Cold storage')} title={d ? d.name : T('আপনার হিমাগার', 'Your cold store')} subtitle={T('ধারণক্ষমতা ও ভাড়া আপনার ঘোষিত; অ্যাপ কোনো হার বানায় না। ফসল আসার আগে জায়গা ধরে রাখা যায়; গেটের ওজনে রসিদ, রসিদের হ্যাশ ছাপা থাকে।', 'Capacity and rent are the ones you post; the app invents no rate. Space can be held before the crop arrives; the receipt is issued on the gate weight, with its hash printed on it.')} tags={['OWN', 'RULE']} />
      <RecordPicker records={p.records} sel={p.rec?.id} onSel={p.setSel} label={(r) => r.data.name} onNew={() => setCreating(true)} newLabel={T('হিমাগার যোগ', 'Add a store')} canWrite={p.canWrite} />
      {(creating || (!p.loading && !p.records.length)) && (p.canWrite ? (
        <Card className="p-5">
          <h2 className="text-[17px] font-bold">{T('আপনার হিমাগারের তথ্য', 'Your store’s details')}</h2>
          <div className="mt-3 grid gap-3 sm:grid-cols-4">
            <Field label={T('নাম', 'Name')}><Input value={form.name} onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} /></Field>
            <Field label={T('ধারণক্ষমতা (টন)', 'Capacity (tonnes)')}><Input type="number" min="1" value={form.capT} onChange={(e) => setForm((f) => ({ ...f, capT: e.target.value }))} /></Field>
            <Field label={T('ভাড়া (৳/kg/মৌসুম)', 'Rent (৳/kg/season)')}><Input type="number" min="0.1" step="0.1" value={form.rent} onChange={(e) => setForm((f) => ({ ...f, rent: e.target.value }))} /></Field>
            <div className="flex items-end"><Button loading={p.busy} disabled={form.name.trim().length < 2 || !(Number(form.capT) > 0) || !(Number(form.rent) > 0)} onClick={create}><Save size={16} />{T('সংরক্ষণ', 'Save')}</Button></div>
          </div>
        </Card>
      ) : <EmptyState icon={Inbox} title={T('এখনো কোনো হিমাগার নেই', 'No store yet')} text={T('অ্যাকাউন্ট চালু হলে এখানে আপনার হিমাগার যোগ করবেন।', 'Once your account is active, add your store here.')} />)}
      {p.err && <Note tone="warn">{p.err}</Note>}
      {d && occ && (
        <>
          <Card className="p-5">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div><p className="text-[13px] text-muted">{T('খালি জায়গা', 'Free space')}</p><p className="text-[28px] font-bold">{n(occ.freeKg / 1000, 1)} {T('টন', 't')}</p></div>
              <p className="text-[14px] text-muted">{T('মোট', 'Of')} {n(d.capacityKg / 1000)} {T('টন', 't')} · {T('ভাড়া', 'Rent')} ৳{n(d.rentBdtPerKgSeason, 2)}/kg/{T('মৌসুম', 'season')}</p>
            </div>
            <ProgressBar value={occ.share * 100} className="mt-3" color={occ.share > 0.9 ? 'bg-red-500' : 'bg-primary-500'} />
          </Card>
          <Card className="p-5">
            <h2 className="text-[17px] font-bold">{T('জায়গা ধরে রাখুন', 'Hold space')}</h2>
            <div className="mt-3 grid gap-3 sm:grid-cols-5">
              <Input aria-label={T('কার নামে', 'In whose name')} placeholder={T('কার নামে', 'In whose name')} value={hold.by} onChange={(e) => setHold((h) => ({ ...h, by: e.target.value }))} />
              <Input aria-label={T('ফসল', 'Crop')} placeholder={T('ফসল', 'Crop')} value={hold.crop} onChange={(e) => setHold((h) => ({ ...h, crop: e.target.value }))} />
              <Input aria-label="kg" type="number" min="1" placeholder="kg" value={hold.kg} onChange={(e) => setHold((h) => ({ ...h, kg: e.target.value }))} />
              <Select aria-label={T('দিন', 'Days')} value={hold.days} onChange={(e) => setHold((h) => ({ ...h, days: e.target.value }))}>{Array.from({ length: MAX_SPACE_HOLD_DAYS }, (_, i) => i + 1).map((x) => <option key={x} value={x}>{T(`${bnDigits(x)} দিন`, `${x} days`)}</option>)}</Select>
              <Button disabled={!p.canWrite || !hold.by.trim() || !hold.crop.trim() || !(Number(hold.kg) > 0)} loading={p.busy} onClick={() => p.step((s) => holdSpace(s, { id: rid('bk'), by: hold.by.trim(), crop: hold.crop.trim(), kg: Number(hold.kg), days: Number(hold.days), at: nowIso() }))}><Lock size={16} />{T('ধরে রাখুন', 'Hold')}</Button>
            </div>
          </Card>
          {d.bookings.length === 0 ? <EmptyState icon={Inbox} title={T('এখনো কোনো বুকিং নেই', 'No bookings yet')} /> : (
            <Card className="divide-y divide-border p-0">
              {d.bookings.slice().reverse().map((b) => (
                <div key={b.id} className="flex flex-wrap items-center gap-3 p-4 text-[14px]">
                  <span className="min-w-0 flex-1"><b>{b.by}</b> · {n(b.kg)} kg {b.crop}</span>
                  {b.state === 'held' && <><span className="inline-flex items-center gap-1 text-amber-800"><Clock3 size={14} />{T('ধরে রাখা', 'Held until')} {new Date(b.holdUntil).toLocaleDateString()}</span><Input aria-label={T('গেটের ওজন', 'Gate weight')} type="number" className="w-28" placeholder="kg" value={weigh[b.id] ?? ''} onChange={(e) => setWeigh((w) => ({ ...w, [b.id]: e.target.value }))} /><Button variant="secondary" disabled={!p.canWrite || !(Number(weigh[b.id]) > 0)} onClick={() => p.step((s) => checkIn(s, b.id, { weighedKg: Number(weigh[b.id]), at: nowIso() }))}><Scale size={16} />{T('ওজন দিয়ে ঢোকান', 'Check in by weight')}</Button></>}
                  {b.state === 'in' && b.receipt && <span className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-50 px-2 py-1 text-[12.5px] text-emerald-900 ring-1 ring-emerald-200"><ReceiptText size={14} />{b.receipt.no} · {tk(n, b.receipt.rentBdt)} · <span className="font-mono">{b.receipt.hash.slice(0, 10)}…</span> {receiptIntact(b.receipt) ? '✓' : '✗'}</span>}
                  {b.state === 'in' && <Button variant="ghost" disabled={!p.canWrite} onClick={() => p.step((s) => checkOut(s, b.id, { at: nowIso() }))}><CheckOutIcon size={16} />{T('বের করুন', 'Check out')}</Button>}
                  {b.state === 'out' && <span className="text-muted">{T('বের হয়েছে', 'Checked out')}</span>}
                </div>
              ))}
            </Card>
          )}
          {p.canWrite && <Button variant="ghost" onClick={p.drop}><Trash2 size={16} />{T('এই হিমাগার মুছুন', 'Delete this store')}</Button>}
        </>
      )}
    </>
  );
}

// ---- Trucks ---------------------------------------------------------------------------------------------------------
function DriverPanel() {
  const { T } = useStore();
  const n = useN();
  const p = useRecordPanel('trip');
  const [creating, setCreating] = useState(false);
  const capDefault = p.me?.details?.capacityT ? String(Math.round(p.me.details.capacityT * 1000)) : '';
  const [form, setForm] = useState({ cap: capDefault, fare: '' });
  const [lot, setLot] = useState({ farmer: '', kg: '', to: '' });
  const [codes, setCodes] = useState({}); // shown once, never saved
  const [code, setCode] = useState('');
  const d = p.rec?.data;
  const trips = useMemo(() => { try { return d?.lots?.length ? poolTrucks(d.lots, { capacityKg: d.capacityKg }) : []; } catch { return []; } }, [d]);
  const saving = d?.lots?.length ? poolSaving(d.lots, trips, d.fareBdt) : null;
  const create = async () => { const r = await p.commit({ capacityKg: Number(form.cap), fareBdt: Number(form.fare), lots: [], jobs: [] }, undefined); if (r) setCreating(false); };
  const startJob = (i) => {
    const seed = Array.from(crypto.getRandomValues(new Uint8Array(12)), (b) => b.toString(16).padStart(2, '0')).join('');
    const id = rid('J');
    setCodes((c) => ({ ...c, [id]: deliveryCode(seed) }));
    p.step((s) => ({ ...s, jobs: [...(s.jobs ?? []), { ...newJob({ id, trip: trips[i], fareBdt: s.fareBdt, codeSeed: seed }), tripNo: i + 1 }] }));
  };
  const move = (jobId, to) => p.step((s) => ({ ...s, jobs: s.jobs.map((j) => (j.id === jobId ? advanceJob(j, { to, driverId: p.me.id, code, at: nowIso() }) : j)) }));
  return (
    <>
      <PageHeader eyebrow={T('ট্রাক', 'Trucks')} title={T('একই পথের ছোট লট এক ট্রাকে', 'Small lots going the same way, on one truck')} subtitle={T('গন্তব্য অনুযায়ী ভাগ, তারপর বড় লট আগে (first-fit decreasing)। ভাড়া ওজন অনুযায়ী ভাগ, টাকায় মেলে। ডেলিভারি গ্রহীতার ৬ অঙ্কের কোডে।', 'Grouped by destination, then largest lot first (first-fit decreasing). The fare is shared by weight, to the taka. Delivery is confirmed by the receiver’s 6-digit code.')} tags={['OWN', 'RULE']} />
      <RecordPicker records={p.records} sel={p.rec?.id} onSel={p.setSel} label={(r) => T(`${n(r.data.capacityKg)} kg · ৳${n(r.data.fareBdt)}`, `${r.data.capacityKg} kg · ৳${r.data.fareBdt}`)} onNew={() => setCreating(true)} newLabel={T('নতুন ট্রিপের পরিকল্পনা', 'Plan a new run')} canWrite={p.canWrite} />
      {(creating || (!p.loading && !p.records.length)) && (p.canWrite ? (
        <Card className="p-5">
          <h2 className="text-[17px] font-bold">{T('ট্রাক ও ভাড়া', 'Truck and fare')}</h2>
          <div className="mt-3 grid gap-3 sm:grid-cols-3">
            <Field label={T('ধারণক্ষমতা (kg)', 'Capacity (kg)')}><Input type="number" min="100" value={form.cap} onChange={(e) => setForm((f) => ({ ...f, cap: e.target.value }))} /></Field>
            <Field label={T('আপনার ভাড়া (৳/ট্রিপ)', 'Your fare (৳/trip)')}><Input type="number" min="1" value={form.fare} onChange={(e) => setForm((f) => ({ ...f, fare: e.target.value }))} /></Field>
            <div className="flex items-end"><Button loading={p.busy} disabled={!(Number(form.cap) > 0) || !(Number(form.fare) > 0)} onClick={create}><Save size={16} />{T('সংরক্ষণ', 'Save')}</Button></div>
          </div>
        </Card>
      ) : <EmptyState icon={Inbox} title={T('এখনো কোনো ট্রিপ নেই', 'No runs yet')} text={T('অ্যাকাউন্ট চালু হলে এখানে ট্রিপ পরিকল্পনা করবেন।', 'Once your account is active, plan runs here.')} />)}
      {p.err && <Note tone="warn">{p.err}</Note>}
      {d && (
        <>
          <Card className="p-5">
            <h2 className="text-[17px] font-bold">{T('বুক হওয়া লট যোগ করুন', 'Add a booked lot')}</h2>
            <div className="mt-3 grid gap-3 sm:grid-cols-4">
              <Input aria-label={T('কার লট', 'Whose lot')} placeholder={T('কার লট', 'Whose lot')} value={lot.farmer} onChange={(e) => setLot((l) => ({ ...l, farmer: e.target.value }))} />
              <Input aria-label="kg" type="number" min="1" placeholder="kg" value={lot.kg} onChange={(e) => setLot((l) => ({ ...l, kg: e.target.value }))} />
              <Input aria-label={T('গন্তব্য', 'Destination')} placeholder={T('গন্তব্য (বাজার)', 'Destination (market)')} value={lot.to} onChange={(e) => setLot((l) => ({ ...l, to: e.target.value }))} />
              <Button disabled={!p.canWrite || !lot.farmer.trim() || !lot.to.trim() || !(Number(lot.kg) > 0)} loading={p.busy} onClick={async () => { const r = await p.commit({ ...d, lots: [...d.lots, { id: rid('L'), farmer: lot.farmer.trim(), kg: Number(lot.kg), to: lot.to.trim() }] }); if (r) setLot({ farmer: '', kg: '', to: lot.to }); }}><Plus size={16} />{T('যোগ করুন', 'Add')}</Button>
            </div>
          </Card>
          {saving && (
            <div className="grid gap-3 sm:grid-cols-2">
              <StatCard icon={Truck} label={T('ট্রাক লাগবে (একসাথে / আলাদা)', 'Trucks needed (pooled / alone)')} value={`${n(saving.trucksPooled)} / ${n(saving.trucksAlone)}`} />
              <StatCard icon={Banknote} label={T('কৃষকদের বাঁচবে', 'Farmers save')} value={tk(n, saving.savedBdt)} tone="mint" />
            </div>
          )}
          <div className="grid gap-3 lg:grid-cols-2">
            {trips.map((t, i) => (
              <Card key={i} className="p-5">
                <h2 className="flex items-center gap-2 text-[17px] font-bold"><Route size={18} />{T(`ট্রিপ ${bnDigits(i + 1)}`, `Trip ${i + 1}`)} → {t.to}</h2>
                <ProgressBar value={(t.kg / d.capacityKg) * 100} className="mt-2" />
                <p className="mt-1 text-[13px] text-muted">{n(t.kg)} / {n(d.capacityKg)} kg</p>
                <ul className="mt-2 space-y-1 text-[14px]">{shareFare(t, d.fareBdt).map((s, k) => <li key={k} className="flex justify-between gap-2"><span>{d.lots.find((l) => l.id === s.lotId)?.farmer ?? s.lotId} · {n(s.kg)} kg</span><b>{tk(n, s.fareBdt)}</b></li>)}</ul>
                {p.canWrite && <Button className="mt-3" variant="secondary" onClick={() => startJob(i)}><KeyRound size={16} />{T('এই ট্রিপে কাজ শুরু (কোড তৈরি)', 'Start this trip’s job (make the code)')}</Button>}
              </Card>
            ))}
          </div>
          {(d.jobs ?? []).map((job) => (
            <Card key={job.id} className="p-5">
              <h2 className="text-[17px] font-bold">{T(`কাজ · ট্রিপ ${bnDigits(job.tripNo ?? '')}`, `Job · trip ${job.tripNo ?? ''}`)}</h2>
              {codes[job.id] && <Note tone="gold" className="mt-2">{T('গ্রহীতার কোড, এখনই তাকে দিন (এসএমএস বা ফোনে); এটি আর দেখানো হবে না, সংরক্ষণও হয় না:', 'The receiver’s code: give it to them now (SMS or phone). It is not shown again and is not saved:')} <span className="font-mono text-[18px] font-bold">{codes[job.id]}</span></Note>}
              <ol className="mt-3 flex flex-wrap gap-2">{JOB_STEPS.map((st) => <li key={st} className={`rounded-full px-3 py-1 text-[12.5px] font-bold ${JOB_STEPS.indexOf(st) <= JOB_STEPS.indexOf(job.step) ? 'bg-primary-700 text-white' : 'bg-border text-muted'}`}>{st.replace('_', ' ')}</li>)}</ol>
              {p.canWrite && (
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  {job.step === 'offered' && <Button onClick={() => move(job.id, 'accepted')}>{T('কাজ নিন', 'Accept job')}</Button>}
                  {job.step === 'accepted' && <Button onClick={() => move(job.id, 'loaded')}>{T('মাল তোলা হয়েছে', 'Loaded')}</Button>}
                  {job.step === 'loaded' && <Button onClick={() => move(job.id, 'on_road')}>{T('রওনা', 'On the road')}</Button>}
                  {job.step === 'on_road' && <><Input aria-label={T('গ্রহীতার কোড', 'Receiver’s code')} className="w-36" inputMode="numeric" placeholder="000000" value={code} onChange={(e) => setCode(e.target.value)} /><Button onClick={() => move(job.id, 'delivered')}><KeyRound size={16} />{T('কোড দিয়ে বুঝিয়ে দিন', 'Deliver with the code')}</Button></>}
                  {job.step === 'delivered' && <Note tone="ok">{T('গ্রহীতার কোড মিলেছে: ডেলিভারি নিশ্চিত।', 'The receiver’s code matched: delivery confirmed.')}</Note>}
                </div>
              )}
            </Card>
          ))}
          {p.canWrite && <Button variant="ghost" onClick={p.drop}><Trash2 size={16} />{T('এই পরিকল্পনা মুছুন', 'Delete this plan')}</Button>}
        </>
      )}
    </>
  );
}

// ---- Money ----------------------------------------------------------------------------------------------------------
// The rail finder is the published rules only (no account needed); escrows are the owner's records.
function RailFinder() {
  const { T, L } = useStore();
  const [amt, setAmt] = useState('');
  const [has, setHas] = useState({ bank: false, wallet: [], card: false });
  const [urgent, setUrgent] = useState(false);
  const a = Number(amt);
  const sug = a > 0 ? suggestRails(a, { has, urgent }) : [];
  return (
    <>
      <Card className="p-5">
        <p className="text-[11px] font-bold uppercase tracking-wider text-primary-700">{T('টাকা', 'Money')}</p>
        <h2 className="mt-1 text-[22px] font-bold text-ink">{T('কোন পথে টাকা যাবে', 'Which way the money should go')}</h2>
        <p className="mt-1 text-[13.5px] text-muted">{T(`নিয়ম উৎসসহ (যাচাই ${CHECKED}); ফি ও সীমা প্রদানকারী ঠিক করে, অ্যাপ বলে না। মার্চেন্ট অ্যাকাউন্ট যুক্ত না হওয়া পর্যন্ত অ্যাপ টাকা পাঠায় না।`, `Rules with their source (checked ${CHECKED}); fees and limits are the provider’s, the app does not state them. Until a merchant account is connected the app moves no money.`)}</p>
      </Card>
      <Card className="grid gap-3 p-5 sm:grid-cols-[1fr_auto_auto_auto_auto] sm:items-end">
        <Field label={T('অঙ্ক (৳)', 'Amount (৳)')}><Input type="number" min="1" value={amt} onChange={(e) => setAmt(e.target.value)} /></Field>
        {[['bank', T('ব্যাংক হিসাব', 'Bank account')], ['card', T('কার্ড', 'Card')]].map(([k, lab]) => <label key={k} className="flex items-center gap-2 text-[14px]"><input type="checkbox" className="h-4 w-4 accent-primary-700" checked={!!has[k]} onChange={(e) => setHas((h) => ({ ...h, [k]: e.target.checked }))} />{lab}</label>)}
        <label className="flex items-center gap-2 text-[14px]"><input type="checkbox" className="h-4 w-4 accent-primary-700" checked={has.wallet.length > 0} onChange={(e) => setHas((h) => ({ ...h, wallet: e.target.checked ? ['bkash', 'nagad', 'rocket', 'upay'] : [] }))} />{T('মোবাইল ওয়ালেট', 'Mobile wallet')}</label>
        <label className="flex items-center gap-2 text-[14px]"><input type="checkbox" className="h-4 w-4 accent-primary-700" checked={urgent} onChange={(e) => setUrgent(e.target.checked)} />{T('আজই লাগবে', 'Needed today')}</label>
      </Card>
      {a > 0 && (
        <div className="grid gap-3 md:grid-cols-2">
          {sug.length === 0 ? <Note tone="gold">{T('এই অঙ্কে আপনার কাছে থাকা কোনো পথ চলে না, বা কোনো পথ বাছা হয়নি।', 'None of the ways you ticked can carry this amount, or none is ticked.')}</Note> : sug.map((s, i) => (
            <Card key={s.rail} className={`p-4 ${i === 0 ? 'ring-2 ring-primary-500' : ''}`}>
              <p className="flex items-center gap-2 text-[16px] font-bold">{i === 0 && <CheckCircle2 size={17} className="text-primary-700" />}{L(RAILS[s.rail])}</p>
              <p className="mt-1 text-[13.5px] text-muted">{L(s.why)}</p>
            </Card>
          ))}
        </div>
      )}
      <p className="text-[12.5px] text-muted">{L(RAIL_FACTS.rtgs.note)} <a className="underline" href={RAIL_FACTS.rtgs.source} target="_blank" rel="noreferrer">bb.org.bd</a> <Tags list={['RECORD']} /></p>
    </>
  );
}

function EscrowPanel() {
  const { T, L } = useStore();
  const n = useN();
  const p = useRecordPanel('escrow');
  const [form, setForm] = useState({ orderId: '', amount: '', rail: 'bkash' });
  const [confirmDelivered, setConfirmDelivered] = useState(false);
  const d = p.rec?.data;
  const okRail = Number(form.amount) > 0 ? railAllows(form.rail, Math.round(Number(form.amount))) : { ok: false };
  const create = async () => {
    try { const e = holdEscrow({ id: rid('E'), orderId: form.orderId.trim(), amountBdt: Number(form.amount), payRail: form.rail, at: nowIso() }); const r = await p.commit(e, undefined); if (r) setForm({ orderId: '', amount: '', rail: form.rail }); } catch (e) { p.setErr(e.message); }
  };
  return (
    <>
      <Card className="p-5">
        <h2 className="flex items-center gap-2 text-[17px] font-bold"><ShieldCheck size={18} />{T('এসক্রো: ডেলিভারির আগে টাকা আটকে থাকে', 'Escrow: the money waits for delivery')}</h2>
        <p className="mt-1 text-[13px] text-muted">{T('এটি আপনার অর্ডারের খাতা; মার্চেন্ট অ্যাকাউন্ট যুক্ত না হওয়া পর্যন্ত অ্যাপ নিজে টাকা ধরে রাখে না বা পাঠায় না।', 'This is your orders’ ledger; until a merchant account is connected the app itself neither holds nor sends money.')}</p>
        {p.canWrite && (
          <div className="mt-3 grid gap-3 sm:grid-cols-4">
            <Input aria-label={T('অর্ডার নম্বর', 'Order number')} placeholder={T('অর্ডার নম্বর', 'Order number')} value={form.orderId} onChange={(e) => setForm((f) => ({ ...f, orderId: e.target.value }))} />
            <Input aria-label="৳" type="number" min="1" placeholder="৳" value={form.amount} onChange={(e) => setForm((f) => ({ ...f, amount: e.target.value }))} />
            <Select aria-label={T('পথ', 'Rail')} value={form.rail} onChange={(e) => setForm((f) => ({ ...f, rail: e.target.value }))}>{Object.keys(RAILS).map((k) => <option key={k} value={k}>{L(RAILS[k])}</option>)}</Select>
            <Button disabled={!form.orderId.trim() || !okRail.ok} loading={p.busy} onClick={create}><Lock size={16} />{T('এসক্রো খুলুন', 'Open escrow')}</Button>
          </div>
        )}
        {Number(form.amount) > 0 && !okRail.ok && <Note tone="gold" className="mt-3">{T('এই পথে এই অঙ্ক যায় না; অন্য পথ বাছুন।', 'This rail cannot carry this amount; choose another.')}</Note>}
      </Card>
      {p.err && <Note tone="warn">{p.err}</Note>}
      {!p.loading && !p.records.length ? <EmptyState icon={Inbox} title={T('এখনো কোনো এসক্রো নেই', 'No escrows yet')} /> : (
        <>
          <RecordPicker records={p.records} sel={p.rec?.id} onSel={p.setSel} label={(r) => `${r.data.orderId} · ${tk(n, r.data.amountBdt)} · ${L(STATE_WORD[r.data.state] ?? { bn: r.data.state, en: r.data.state })}`} canWrite={false} />
          {d && (
            <Card className="p-5">
              <p className="text-[16px] font-bold">{d.orderId} · {tk(n, d.amountBdt)} · {L(RAILS[d.payRail] ?? { bn: d.payRail, en: d.payRail })}</p>
              <ol className="mt-2 space-y-1 text-[13.5px]">{d.history.map((h, i) => <li key={i} className="flex items-center gap-2"><ArrowRight size={13} />{L(STATE_WORD[h.to] ?? { bn: h.to, en: h.to })} · {new Date(h.at).toLocaleString()}{h.to === 'split' && ` (${T('বিক্রেতা', 'seller')} ${tk(n, d.releasedBdt)} · ${T('ক্রেতা', 'buyer')} ${tk(n, d.refundedBdt)})`}</li>)}</ol>
              {p.canWrite && d.state === 'held' && (
                <div className="mt-3 space-y-2">
                  <label className="flex items-center gap-2 text-[14px]"><input type="checkbox" className="h-4 w-4 accent-primary-700" checked={confirmDelivered} onChange={(e) => setConfirmDelivered(e.target.checked)} />{T('ট্রাকের কাজে গ্রহীতার কোড মিলেছে (ডেলিভারি নিশ্চিত)', 'The truck job shows the receiver’s code matched (delivered)')}</label>
                  <div className="flex flex-wrap gap-2"><Button disabled={!confirmDelivered} onClick={() => p.step((e) => moveEscrow(e, 'release', { at: nowIso(), codeOk: true }))}>{T('বিক্রেতাকে ছাড়ুন', 'Release to the seller')}</Button><Button variant="secondary" onClick={() => p.step((e) => moveEscrow(e, 'dispute', { at: nowIso() }))}>{T('বিরোধ', 'Dispute')}</Button></div>
                </div>
              )}
              {d.state === 'disputed' && <Note tone="gold" className="mt-3">{T('বিরোধ: ছাড়, ফেরত বা ভাগের সিদ্ধান্ত শুধু উপজেলা অফিসের। অফিসের এই পর্দা এখনো তৈরি হয়নি; রেকর্ডটি নিয়ে অফিসে যান।', 'Disputed: only the upazila office decides release, refund or a split. The office’s screen for this is not built yet; take this record to the office.')}</Note>}
              {p.canWrite && !['held', 'disputed'].includes(d.state) && <Button className="mt-3" variant="ghost" onClick={p.drop}><Trash2 size={16} />{T('রেকর্ড মুছুন', 'Delete record')}</Button>}
            </Card>
          )}
        </>
      )}
    </>
  );
}

// ---- Sales, bids, holds and disputes ---------------------------------------------------------------------------------
function DealsPanel() {
  const { T, L } = useStore();
  const n = useN();
  const p = useRecordPanel('lot');
  const [creating, setCreating] = useState(false);
  const [form, setForm] = useState({ crop: '', qty: '', min: '', ask: '' });
  const [bid, setBid] = useState({ buyer: '', price: '', qty: '' });
  const [hold, setHold] = useState({ buyer: '', hours: 24 });
  const [disp, setDisp] = useState({ reason: 'short_weight', claimKg: '', note: '' });
  const d = p.rec?.data;
  const at = nowIso();
  const ranked = d?.bids?.length ? rankBids(d, { marketBdtPerKg: null }) : [];
  const hs = d ? holdState(d, at) : null;
  const create = async () => {
    const r = await p.commit({ crop: form.crop.trim(), qtyKg: Number(form.qty), minQtyKg: Number(form.min) || Number(form.qty), askBdtPerKg: Number(form.ask), upazila: p.me.upazila, status: 'open', bids: [] }, undefined);
    if (r) { setCreating(false); setForm({ crop: '', qty: '', min: '', ask: '' }); }
  };
  return (
    <>
      <PageHeader eyebrow={T('বিক্রি, দর, দর আটকানো, বিরোধ', 'Sales, bids, holds, disputes')} title={d ? T(`${d.crop}: ${n(d.qtyKg)} kg, চাওয়া ৳${n(d.askBdtPerKg)}/kg`, `${d.crop}: ${d.qtyKg} kg, asking ৳${d.askBdtPerKg}/kg`) : T('আপনার বিক্রির লট', 'Your lots for sale')} subtitle={T(`দর বাছেন আপনি, অ্যাপ নয়। ক্রেতা জমা (${n(DEPOSIT_SHARE * 100)}%) দিয়ে সর্বোচ্চ ${n(MAX_HOLD_H)} ঘণ্টা লট আটকাতে পারেন; সময় পেরোলে জমা আপনার। বিরোধের সিদ্ধান্ত লটের উপজেলা অফিসের।`, `You pick the bid, not the app. A buyer can hold the lot for up to ${MAX_HOLD_H} hours with a ${DEPOSIT_SHARE * 100}% deposit; if time runs out the deposit is yours. Disputes are decided by the lot’s upazila office.`)} tags={['OWN', 'RULE']} />
      <RecordPicker records={p.records} sel={p.rec?.id} onSel={p.setSel} label={(r) => `${r.data.crop} · ${n(r.data.qtyKg)} kg · ${L(STATE_WORD[r.data.status] ?? { bn: r.data.status, en: r.data.status })}`} onNew={() => setCreating(true)} newLabel={T('নতুন লট', 'New lot')} canWrite={p.canWrite} />
      {(creating || (!p.loading && !p.records.length)) && (p.canWrite ? (
        <Card className="p-5">
          <h2 className="text-[17px] font-bold">{T('বিক্রির জন্য লট', 'A lot for sale')}</h2>
          <div className="mt-3 grid gap-3 sm:grid-cols-5">
            <Field label={T('ফসল', 'Crop')}><Input value={form.crop} onChange={(e) => setForm((f) => ({ ...f, crop: e.target.value }))} /></Field>
            <Field label={T('পরিমাণ (kg)', 'Quantity (kg)')}><Input type="number" min="1" value={form.qty} onChange={(e) => setForm((f) => ({ ...f, qty: e.target.value }))} /></Field>
            <Field label={T('সর্বনিম্ন কেনা (kg)', 'Smallest sale (kg)')}><Input type="number" min="1" value={form.min} onChange={(e) => setForm((f) => ({ ...f, min: e.target.value }))} /></Field>
            <Field label={T('চাওয়া দাম (৳/kg)', 'Asking (৳/kg)')}><Input type="number" min="0.1" step="0.1" value={form.ask} onChange={(e) => setForm((f) => ({ ...f, ask: e.target.value }))} /></Field>
            <div className="flex items-end"><Button loading={p.busy} disabled={!form.crop.trim() || !(Number(form.qty) > 0) || !(Number(form.ask) > 0)} onClick={create}><Save size={16} />{T('সংরক্ষণ', 'Save')}</Button></div>
          </div>
        </Card>
      ) : <EmptyState icon={Inbox} title={T('এখনো কোনো লট নেই', 'No lots yet')} text={T('অ্যাকাউন্ট চালু হলে এখানে বিক্রির লট খুলবেন।', 'Once your account is active, put a lot up for sale here.')} />)}
      {p.err && <Note tone="warn">{p.err}</Note>}
      {d && d.status === 'open' && (
        <Card className="divide-y divide-border p-0">
          <div className="grid gap-2 p-4 sm:grid-cols-[1fr_8rem_8rem_auto]">
            <Input aria-label={T('ক্রেতা (নাম ও ফোন)', 'Buyer (name and phone)')} placeholder={T('ক্রেতা (নাম ও ফোন)', 'Buyer (name and phone)')} value={bid.buyer} onChange={(e) => setBid((b) => ({ ...b, buyer: e.target.value }))} />
            <Input aria-label="৳/kg" type="number" min="0.1" step="0.1" placeholder="৳/kg" value={bid.price} onChange={(e) => setBid((b) => ({ ...b, price: e.target.value }))} />
            <Input aria-label="kg" type="number" min="1" placeholder="kg" value={bid.qty} onChange={(e) => setBid((b) => ({ ...b, qty: e.target.value }))} />
            <Button variant="secondary" disabled={!p.canWrite || !bid.buyer.trim() || !(Number(bid.price) > 0) || !(Number(bid.qty) > 0)} onClick={async () => { await p.step((l) => placeBid(l, { id: rid('b'), buyerId: bid.buyer.trim(), priceBdtPerKg: Number(bid.price), qtyKg: Number(bid.qty), at: nowIso() })); setBid({ buyer: '', price: '', qty: '' }); }}><Plus size={16} />{T('পাওয়া দর লিখুন', 'Record a bid received')}</Button>
          </div>
          {ranked.map((b, i) => (
            <div key={b.id} className="flex flex-wrap items-center gap-3 p-4 text-[14px]">
              <span className="grid h-8 w-8 place-items-center rounded-full bg-primary-100 font-bold text-primary-800">{n(i + 1)}</span>
              <span className="min-w-0 flex-1"><b>{b.buyerId}</b> · ৳{n(b.priceBdtPerKg, 1)}/kg × {n(b.qtyKg)} kg = {tk(n, b.valueBdt)} <span className={b.vsAsk >= 0 ? 'text-emerald-700' : 'text-red-700'}>({b.vsAsk >= 0 ? '+' : ''}{n(b.vsAsk * 100, 1)}% {T('চাওয়ার চেয়ে', 'vs ask')})</span></span>
              {p.canWrite && <Button variant="secondary" onClick={() => p.step((l) => acceptBid(l, b.id, { at: nowIso() }))}><Gavel size={16} />{T('এই দর নিন', 'Accept this bid')}</Button>}
            </div>
          ))}
          {p.canWrite && (
            <div className="flex flex-wrap items-center gap-2 p-4">
              <span className="text-[14px] font-semibold">{T('কোনো ক্রেতা জমা দিয়ে আটকালে:', 'A buyer holds it with a deposit:')}</span>
              <Input aria-label={T('ক্রেতা', 'Buyer')} className="w-56" placeholder={T('ক্রেতা (নাম ও ফোন)', 'Buyer (name and phone)')} value={hold.buyer} onChange={(e) => setHold((h) => ({ ...h, buyer: e.target.value }))} />
              <Select aria-label={T('ঘণ্টা', 'Hours')} value={hold.hours} onChange={(e) => setHold((h) => ({ ...h, hours: Number(e.target.value) }))}>{[6, 12, 24, 48].map((h) => <option key={h} value={h}>{T(`${bnDigits(h)} ঘণ্টা`, `${h} hours`)}</option>)}</Select>
              <Button disabled={!hold.buyer.trim()} onClick={() => p.step((l) => holdLot(l, { buyerId: hold.buyer.trim(), priceBdtPerKg: l.askBdtPerKg, hours: hold.hours, at: nowIso() }))}><Lock size={16} />{T('আটকানো লিখুন', 'Record the hold')}</Button>
            </div>
          )}
        </Card>
      )}
      {d && d.status === 'held' && (
        <Card className="p-5">
          <p className="text-[16px] font-bold">{T('লট আটকানো', 'Lot held')}: {d.hold.buyerId} · {T('জমা', 'deposit')} {tk(n, d.hold.depositBdt)} · {hs?.state === 'active' ? T(`${n(hs.hoursLeft, 1)} ঘণ্টা বাকি`, `${n(hs.hoursLeft, 1)} h left`) : T('সময় শেষ: জমা আপনার', 'lapsed: the deposit is yours')}</p>
          {p.canWrite && <div className="mt-3 flex flex-wrap gap-2">
            {hs?.state === 'active' && <Button onClick={() => p.step((l) => endHold(l, 'complete', { at: nowIso() }))}>{T('কেনা সম্পূর্ণ', 'Purchase completed')}</Button>}
            {hs?.state === 'lapsed' && <Button onClick={() => p.step((l) => endHold(l, 'lapse', { at: nowIso() }))}>{T('আবার বিক্রির জন্য খুলুন', 'Open for sale again')}</Button>}
            <Button variant="secondary" onClick={() => p.step((l) => endHold(l, 'seller_withdraw', { at: nowIso() }))}>{T('আমি সরে গেলাম (জমা ফেরত)', 'I withdraw (deposit back)')}</Button>
          </div>}
        </Card>
      )}
      {d && ['sold', 'withdrawn'].includes(d.status) && (
        <Card className="p-5">
          <p className="text-[16px] font-bold">{d.status === 'sold' ? T(`বিক্রি: ${d.soldTo}, ৳${n(d.soldPriceBdtPerKg, 1)}/kg × ${n(d.soldQtyKg)} kg = ${tk(n, Math.round(d.soldPriceBdtPerKg * d.soldQtyKg))}`, `Sold to ${d.soldTo}, ৳${d.soldPriceBdtPerKg}/kg × ${d.soldQtyKg} kg = ৳${Math.round(d.soldPriceBdtPerKg * d.soldQtyKg)}`) : T('লট তুলে নেওয়া হয়েছে', 'The lot was withdrawn')}</p>
          {d.status === 'sold' && !d.dispute && p.canWrite && (
            <div className="mt-3 grid gap-2 sm:grid-cols-[12rem_8rem_1fr_auto]">
              <Select aria-label={T('কারণ', 'Reason')} value={disp.reason} onChange={(e) => setDisp((x) => ({ ...x, reason: e.target.value }))}>{Object.keys(DISPUTE_REASONS).map((k) => <option key={k} value={k}>{L(DISPUTE_REASONS[k])}</option>)}</Select>
              <Input aria-label={T('দাবি (kg)', 'Claim (kg)')} type="number" min="0" placeholder={T('দাবি kg', 'claim kg')} value={disp.claimKg} onChange={(e) => setDisp((x) => ({ ...x, claimKg: e.target.value }))} />
              <Input aria-label={T('কী হয়েছে', 'What happened')} placeholder={T('কী হয়েছে', 'What happened')} value={disp.note} onChange={(e) => setDisp((x) => ({ ...x, note: e.target.value }))} />
              <Button variant="secondary" onClick={() => p.step((l) => ({ ...l, dispute: openDispute({ id: rid('D'), orderId: p.rec.id, upazila: l.upazila, by: p.me.id, reason: disp.reason, claimKg: disp.claimKg || null, note: disp.note, at: nowIso() }) }))}>{T('বিরোধ খুলুন', 'Open a dispute')}</Button>
            </div>
          )}
          {d.dispute && (
            <div className="mt-3 rounded-xl bg-paper p-4 ring-1 ring-border text-[14px]">
              <b>{L(DISPUTE_REASONS[d.dispute.reason])}</b>{d.dispute.claimKg ? ` · ${T('দাবি', 'claim')} ${n(d.dispute.claimKg)} kg` : ''} · {T('অফিসের সিদ্ধান্তের শেষ দিন', 'office decides by')} {new Date(d.dispute.dueBy).toLocaleDateString()}
              {d.dispute.state === 'open'
                ? <Note tone="gold" className="mt-2">{T('সিদ্ধান্ত লটের উপজেলা অফিসের। অফিসের এই পর্দা এখনো তৈরি হয়নি; রেকর্ডটি নিয়ে অফিসে যান।', 'The decision is the lot’s upazila office’s. The office’s screen for this is not built yet; take this record to the office.')}</Note>
                : <Note tone="ok" className="mt-2">{T('সিদ্ধান্ত', 'Decided')}: {d.dispute.decision.outcome} · “{d.dispute.decision.reason}”</Note>}
            </div>
          )}
        </Card>
      )}
      {d && p.canWrite && <Button variant="ghost" onClick={p.drop}><Trash2 size={16} />{T('এই লট মুছুন', 'Delete this lot')}</Button>}
    </>
  );
}
