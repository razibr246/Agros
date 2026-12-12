// The upazila office's account desk: new buyers, co-ops, cold stores, drivers and bank branches who signed up in this
// upazila wait here until an officer checks them (engine/accounts.js). Oldest first. Every decision needs a reason
// when it is a no, and goes into the chained log, which this page checks.
import { useEffect, useMemo, useState } from 'react';
import { UserCheck, UserX, PauseCircle, PlayCircle, ShieldCheck, ShieldAlert, Inbox, History, Phone } from 'lucide-react';
import { useStore } from '../../store';
import { Card, Button, Textarea, Note, PageHeader, Tags, Segmented, StatCard, EmptyState } from '../../components/ui';
import { useAccounts } from '../../accounts/AccountsProvider';
import { ROLES, STATUS, FIELD_RULES } from '../../engine/accounts';
import { canonicalUpazila } from '../../engine/upazilaIds';
import { ROLE_ICON } from '../public/Join';
import { bnDigits } from '../../engine/dates';

const TONE = { pending: 'bg-amber-100 text-amber-900', active: 'bg-emerald-100 text-emerald-800', rejected: 'bg-red-100 text-red-800', suspended: 'bg-slate-200 text-slate-800' };

export default function AccountsDesk() {
  const { T, L, s, officerUpazila } = useStore();
  const acc = useAccounts();
  const upz = canonicalUpazila(officerUpazila.id);
  const reviewer = useMemo(() => (acc.mode === 'live' && acc.me ? { id: acc.me.id, role: acc.me.role, upazila: acc.me.upazila } : { id: `UAO-${officerUpazila.id}`, role: 'officer', upazila: upz }), [acc.mode, acc.me, officerUpazila.id, upz]);
  const [queue, setQueue] = useState([]);
  const [tab, setTab] = useState('queue');
  const [note, setNote] = useState({});
  const [msg, setMsg] = useState(null);
  const [tick, setTick] = useState(0);

  useEffect(() => { let off = false; acc.queueFor(reviewer).then((q) => { if (!off) setQueue(q); }); return () => { off = true; }; }, [acc, reviewer, tick]);
  const mine = acc.all.filter((a) => a.upazila === upz);
  const decided = mine.filter((a) => a.status !== 'pending').sort((a, b) => String(b.reviewedAt ?? b.createdAt).localeCompare(String(a.reviewedAt ?? a.createdAt)));
  const n = (x) => (s.lang === 'bn' ? bnDigits(x) : x);
  const ageDays = (iso) => Math.max(0, Math.floor((Date.now() - Date.parse(iso)) / 864e5));

  const decide = async (a, decision) => {
    const r = await acc.review(a.id, decision, note[a.id] ?? '', reviewer);
    setMsg(r.ok ? { tone: 'ok', text: T('সিদ্ধান্ত সংরক্ষিত ও লগে যুক্ত হয়েছে', 'Decision saved and added to the log') } : { tone: 'warn', text: L(r.message ?? { bn: 'হয়নি', en: 'Did not work' }) });
    setTick((x) => x + 1);
  };

  const liveNoOfficer = acc.mode === 'live' && !['officer', 'admin'].includes(acc.me?.role);

  return (
    <div className="space-y-5">
      <PageHeader eyebrow={T('অ্যাকাউন্ট যাচাই', 'Account checks')} title={T(`${officerUpazila.name.bn} উপজেলার নতুন অ্যাকাউন্ট`, `New accounts in ${officerUpazila.name.en} upazila`)}
        subtitle={T('ক্রেতা, সমিতি, হিমাগার, চালক ও ব্যাংক শাখা এই উপজেলায় নিবন্ধন করলে এখানে আসে। যাচাই মানে আপনি দেওয়া তথ্য দেখেছেন; অন্য সংস্থার রেকর্ডের সঙ্গে মেলানো নয়।', 'Buyers, co-ops, cold stores, drivers and bank branches who sign up in this upazila come here. A check means you looked at what they gave; it is not a match against another agency’s records.')}
        tags={acc.mode === 'live' ? ['RULE'] : ['RULE', 'DEMO']} />
      {liveNoOfficer && <Note tone="warn">{T('এই পাতা দেখতে কর্মকর্তা অ্যাকাউন্টে সাইন ইন করুন। কর্মকর্তা অ্যাকাউন্ট মন্ত্রণালয় তৈরি করে, নিবন্ধনে নয়।', 'Sign in with an officer account to use this page. Officer accounts are made by the ministry, never by sign-up.')}</Note>}
      <div className="grid gap-3 sm:grid-cols-3">
        <StatCard icon={Inbox} label={T('অপেক্ষায়', 'Waiting')} value={n(queue.length)} tone="amber" />
        <StatCard icon={UserCheck} label={T('চালু', 'Active')} value={n(mine.filter((a) => a.status === 'active').length)} />
        <StatCard icon={acc.intact?.ok === false ? ShieldAlert : ShieldCheck} label={T('লগের শৃঙ্খল', 'Log chain')} value={acc.mode === 'live' ? T('সার্ভারে', 'On server') : acc.intact?.ok ? T('অক্ষত', 'Intact') : T(`ভাঙা #${n(acc.intact?.brokenAt)}`, `Broken at #${acc.intact?.brokenAt}`)} tone={acc.intact?.ok === false ? 'red' : 'green'} />
      </div>
      {msg && <Note tone={msg.tone}>{msg.text}</Note>}
      <Segmented value={tab} onChange={setTab} options={[{ value: 'queue', icon: Inbox, label: T('অপেক্ষায়', 'Waiting') }, { value: 'decided', icon: History, label: T('সিদ্ধান্ত হয়েছে', 'Decided') }]} />

      {tab === 'queue' && (queue.length === 0 ? <EmptyState icon={Inbox} title={T('কেউ অপেক্ষায় নেই', 'Nobody waiting')} text={T('এই উপজেলায় নতুন আবেদন এলে এখানে দেখা যাবে।', 'New sign-ups in this upazila will appear here.')} /> : (
        <div className="grid gap-3 lg:grid-cols-2">
          {queue.map((a) => {
            const Icon = ROLE_ICON[a.role] ?? Inbox;
            return (
              <Card key={a.id} className="p-5">
                <div className="flex items-start gap-3">
                  <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-primary-100 text-primary-800"><Icon size={20} /></span>
                  <div className="min-w-0 flex-1">
                    <h2 className="text-[17px] font-bold">{a.name}</h2>
                    <p className="text-[13.5px] text-muted">{L(ROLES[a.role])} · <span className="inline-flex items-center gap-1"><Phone size={12} />{a.phone}</span> · {T(`${n(ageDays(a.createdAt))} দিন অপেক্ষা`, `waiting ${ageDays(a.createdAt)} days`)}</p>
                  </div>
                </div>
                <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-1.5 text-[13.5px]">
                  {Object.entries(a.details ?? {}).map(([k, v]) => <div key={k}><dt className="text-muted">{L(FIELD_RULES[k] ?? { bn: k, en: k })}</dt><dd className="font-semibold">{String(v)}</dd></div>)}
                  <div><dt className="text-muted">{T('এনআইডি', 'NID')}</dt><dd className="font-semibold">{a.hasNid ? T('দেওয়া হয়েছে (দেখানো হয় না)', 'Given (not shown)') : T('দেওয়া হয়নি', 'Not given')}</dd></div>
                  <div><dt className="text-muted">{T('অ্যাকাউন্ট নম্বর', 'Account no.')}</dt><dd className="font-mono font-semibold">{a.id}</dd></div>
                </dl>
                <Textarea className="mt-3" rows={2} value={note[a.id] ?? ''} onChange={(e) => setNote((p) => ({ ...p, [a.id]: e.target.value }))} placeholder={T('ফেরত দিলে কারণ লিখুন (যেমন: ট্রেড লাইসেন্সের মেয়াদ শেষ)', 'If you send it back, say why (e.g. trade licence expired)')} />
                <div className="mt-3 flex flex-wrap gap-2">
                  <Button onClick={() => decide(a, 'approve')} disabled={liveNoOfficer}><UserCheck size={16} />{T('চালু করুন', 'Approve')}</Button>
                  <Button variant="secondary" onClick={() => decide(a, 'reject')} disabled={liveNoOfficer || (note[a.id] ?? '').trim().length < 5}><UserX size={16} />{T('কারণসহ ফেরত', 'Send back with reason')}</Button>
                </div>
              </Card>
            );
          })}
        </div>
      ))}

      {tab === 'decided' && (decided.length === 0 ? <EmptyState icon={History} title={T('এখনো কোনো সিদ্ধান্ত নেই', 'No decisions yet')} text={acc.mode === 'live' ? T('সার্ভারের সিদ্ধান্ত নিরীক্ষা লগে আছে।', 'Decisions on the server are in the audit log.') : ''} /> : (
        <Card className="divide-y divide-border p-0">
          {decided.map((a) => (
            <div key={a.id} className="flex flex-wrap items-center gap-3 p-4">
              <div className="min-w-0 flex-1">
                <p className="font-bold">{a.name} <span className="font-normal text-muted">· {L(ROLES[a.role])}</span></p>
                {a.reviewNote && <p className="text-[13px] text-muted">“{a.reviewNote}”</p>}
              </div>
              <span className={`rounded-full px-2.5 py-0.5 text-[12px] font-bold ${TONE[a.status]}`}>{L(STATUS[a.status])}</span>
              {a.status === 'active' && <Button variant="ghost" onClick={() => decide(a, 'suspend')} disabled={(note[a.id] ?? '').trim().length < 5} title={T('কারণ লিখে স্থগিত করুন', 'Write a reason to suspend')}><PauseCircle size={16} />{T('স্থগিত', 'Suspend')}</Button>}
              {a.status === 'suspended' && <Button variant="ghost" onClick={() => decide(a, 'reinstate')} disabled={(note[a.id] ?? '').trim().length < 5}><PlayCircle size={16} />{T('আবার চালু', 'Reinstate')}</Button>}
              {['active', 'suspended'].includes(a.status) && <input aria-label={T('কারণ', 'Reason')} value={note[a.id] ?? ''} onChange={(e) => setNote((p) => ({ ...p, [a.id]: e.target.value }))} placeholder={T('কারণ', 'Reason')} className="h-9 w-40 rounded-lg border border-border px-2 text-[13px]" />}
            </div>
          ))}
        </Card>
      ))}
    </div>
  );
}
