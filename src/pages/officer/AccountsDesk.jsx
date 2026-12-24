// The upazila office's account desk: new buyers, cold stores, drivers and bank branches who signed up in this
// upazila wait here until an officer checks them (engine/accounts.js). Oldest first. Every decision needs a reason
// when it is a no, and goes into the chained log, which this page checks.
import { useEffect, useMemo, useState } from 'react';
import { UserCheck, UserX, PauseCircle, PlayCircle, ShieldCheck, ShieldAlert, Inbox, History, Phone, QrCode, MapPin, IdCard } from 'lucide-react';
import { useStore } from '../../store';
import { Card, Button, Textarea, Note, PageHeader, Tags, Segmented, StatCard, EmptyState } from '../../components/ui';
import { useAccounts } from '../../accounts/AccountsProvider';
import { ROLES, STATUS, FIELD_RULES, GENDERS, PAPER_LABEL, approvalNote } from '../../engine/accounts';
import { canonicalUpazila, upazilaName } from '../../engine/upazilaIds';
import { ROLE_ICON, STATUS_TONE as TONE } from '../../components/accounts/roleUi';
import ConnectPanel from '../../components/accounts/ConnectPanel';
import { LogCard } from '../../components/accounts/AccountSections';
import AgentReply from '../../components/accounts/AgentReply';
import { HOLDINGS, LAND_FIELDS } from '../../engine/accounts';
import { SURVEY_TYPES } from '../../engine/landIds';
import { bnDigits } from '../../engine/dates';


export default function AccountsDesk() {
  const { T, L, s, officerUpazila } = useStore();
  const acc = useAccounts();
  const upz = canonicalUpazila(officerUpazila.id);
  const reviewer = useMemo(() => (acc.mode === 'live' && acc.me ? { id: acc.me.id, role: acc.me.role, upazila: acc.me.upazila } : { id: `UAO-${officerUpazila.id}`, role: 'officer', upazila: upz }), [acc.mode, acc.me, officerUpazila.id, upz]);
  // A signed-in officer works for their own upazila, whatever place the sample menu shows.
  const place = acc.mode === 'live' ? acc.me?.upazila : null;
  const placeBn = place ? upazilaName(place, 'bn') : officerUpazila.name.bn, placeEn = place ? upazilaName(place, 'en') : officerUpazila.name.en;
  const [queue, setQueue] = useState([]);
  const [tab, setTab] = useState('queue');
  const [note, setNote] = useState({});
  const [seen, setSeen] = useState({});
  const [msg, setMsg] = useState(null);
  const [tick, setTick] = useState(0);

  useEffect(() => { let off = false; acc.queueFor(reviewer).then((q) => { if (!off) setQueue(q); }); return () => { off = true; }; }, [acc, reviewer, tick]);
  const newAccounts = queue.filter((a) => a.status === 'pending'), landWaiting = queue.filter((a) => a.status === 'active' && a.land?.state === 'submitted');
  const mine = acc.all.filter((a) => a.upazila === upz);
  const decided = mine.filter((a) => a.status !== 'pending').sort((a, b) => String(b.reviewedAt ?? b.createdAt).localeCompare(String(a.reviewedAt ?? a.createdAt)));
  const n = (x) => (s.lang === 'bn' ? bnDigits(x) : x);
  const ageDays = (iso) => Math.max(0, Math.floor((Date.now() - Date.parse(iso)) / 864e5));

  const decide = async (a, decision) => {
    // An approval records which original papers the officer saw, so "checked" in the log says what was checked.
    const text = ['approve', 'land_ok'].includes(decision) && a.papers ? approvalNote(a.papers, seen[a.id] ?? {}, note[a.id]) : (note[a.id] ?? '');
    const r = await acc.review(a.id, decision, text, reviewer, a.status === 'active' && a.land ? a.land.at : undefined);
    setMsg(r.ok ? { tone: 'ok', text: T('সিদ্ধান্ত সংরক্ষিত ও লগে যুক্ত হয়েছে', 'Decision saved and added to the log') } : { tone: 'warn', text: L(r.message ?? { bn: 'হয়নি', en: 'Did not work' }) });
    setTick((x) => x + 1);
  };

  const liveNoOfficer = acc.mode === 'live' && !['officer', 'admin'].includes(acc.me?.role);

  return (
    <div className="space-y-5">
      <PageHeader eyebrow={T('অ্যাকাউন্ট যাচাই', 'Account checks')} title={T(`${placeBn} উপজেলার অ্যাকাউন্ট যাচাই`, `Account checks in ${placeEn} upazila`)}
        subtitle={T('ক্রেতা, বিক্রেতা, হিমাগার, চালক ও ব্যাংক শাখা এই উপজেলায় নিবন্ধন করলে এখানে আসে। যাচাই মানে আপনি দেওয়া তথ্য দেখেছেন; অন্য সংস্থার রেকর্ডের সঙ্গে মেলানো নয়।', 'Buyers, sellers, cold stores, drivers and bank branches who sign up in this upazila come here. A check means you looked at what they gave; it is not a match against another agency’s records.')}
        tags={acc.mode === 'live' ? ['RULE'] : ['RULE', 'DEMO']} />
      {liveNoOfficer && <Note tone="warn"><span>{T('এই পাতা দেখতে কর্মকর্তা অ্যাকাউন্টে সাইন ইন করুন। কর্মকর্তার অ্যাকাউন্ট নিয়োগের পর তৈরি হয়, নিবন্ধনে নয়।', 'Sign in with an officer account to use this page. Officer accounts are made on appointment, never by sign-up.')}</span><span className="mt-2 flex flex-wrap gap-2"><Button to="/login?role=officer">{T('কর্মকর্তা হিসেবে সাইন ইন', 'Sign in as an officer')}</Button>{acc.localServer && <Button variant="secondary" onClick={() => acc.openSampleOfficer(officerUpazila.id).then(() => setTick((x) => x + 1))}>{T('নমুনা কর্মকর্তা হয়ে দেখুন (শুধু এই কম্পিউটারে)', 'Try as a sample officer (this computer only)')}</Button>}</span></Note>}
      <div className="grid gap-3 sm:grid-cols-3">
        <StatCard icon={Inbox} label={T('অপেক্ষায়', 'Waiting')} value={n(newAccounts.length)} tone="amber" />
        <StatCard icon={MapPin} label={T('জমির তথ্য অপেক্ষায়', 'Land details waiting')} value={n(landWaiting.length)} tone="amber" />
        <StatCard icon={acc.intact?.ok === false ? ShieldAlert : ShieldCheck} label={T('লগের শৃঙ্খল', 'Log chain')} value={acc.mode === 'live' ? T('সার্ভারে', 'On server') : acc.intact?.ok ? T('অক্ষত', 'Intact') : T(`ভাঙা #${n(acc.intact?.brokenAt)}`, `Broken at #${acc.intact?.brokenAt}`)} tone={acc.intact?.ok === false ? 'red' : 'green'} />
      </div>
      {msg && <Note tone={msg.tone}>{msg.text}</Note>}
      <Segmented value={tab} onChange={setTab} options={[{ value: 'queue', icon: Inbox, label: T('নতুন অ্যাকাউন্ট', 'New accounts') }, { value: 'land', icon: MapPin, label: T('জমির তথ্য', 'Land details') }, { value: 'decided', icon: History, label: T('সিদ্ধান্ত হয়েছে', 'Decided') }]} />

      {(tab === 'queue' || tab === 'land') && ((tab === 'land' ? landWaiting : newAccounts).length === 0 ? <EmptyState icon={Inbox} title={tab === 'land' ? T('কোনো জমির তথ্য অপেক্ষায় নেই', 'No land details waiting') : T('কেউ অপেক্ষায় নেই', 'Nobody waiting')} text={T('এই উপজেলায় নতুন আবেদন এলে এখানে দেখা যাবে।', 'New sign-ups in this upazila will appear here.')} /> : (
        <div className="grid gap-3 lg:grid-cols-2">
          {(tab === 'land' ? landWaiting : newAccounts).map((a) => {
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
                {a.memberCode && <p className="mt-2 inline-flex items-center gap-1.5 rounded-lg bg-primary-50 px-2 py-1 font-mono text-[12.5px] font-bold text-primary-900 ring-1 ring-primary-200"><QrCode size={13} />{a.memberCode}</p>}
                {a.profile && (
                  <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-1.5 text-[13.5px]">
                    <div><dt className="text-muted">{T('ইংরেজিতে নাম', 'Name in English')}</dt><dd className="font-semibold">{a.profile.nameEn || '—'}</dd></div>
                    <div><dt className="text-muted">{T('পিতা / স্বামী', 'Father / husband')}</dt><dd className="font-semibold">{a.profile.guardian}</dd></div>
                    <div><dt className="text-muted">{T('জন্মতারিখ', 'Born')}</dt><dd className="font-semibold">{a.profile.dob}{a.profile.age != null ? T(` (${n(a.profile.age)} বছর)`, ` (${a.profile.age} y)`) : ''}</dd></div>
                    <div><dt className="text-muted">{T('লিঙ্গ', 'Gender')}</dt><dd className="font-semibold">{GENDERS[a.profile.gender] ? L(GENDERS[a.profile.gender]) : '—'}</dd></div>
                    <div><dt className="flex items-center gap-1 text-muted"><IdCard size={12} />{T('এনআইডি', 'NID')}</dt><dd className="font-mono font-semibold">{a.nidTail ? T(`${n(a.nidLength)} অঙ্ক, শেষ ${a.nidTail}`, `${a.nidLength} digits, ends ${a.nidTail}`) : T('দেওয়া হয়নি', 'Not given')}</dd></div>
                    {a.profile.email && <div><dt className="text-muted">{T('ইমেইল', 'Email')}</dt><dd className="truncate font-semibold">{a.profile.email}</dd></div>}
                    <div className="col-span-2"><dt className="flex items-center gap-1 text-muted"><MapPin size={12} />{T('ঠিকানা', 'Address')}</dt><dd className="font-semibold">{a.profile.address}, {a.profile.union} {a.profile.postCode}</dd></div>
                  </dl>
                )}
                <dl className="mt-2 grid grid-cols-2 gap-x-4 gap-y-1.5 border-t border-border pt-2 text-[13.5px]">
                  {Object.entries(a.details ?? {}).map(([k, v]) => <div key={k}><dt className="text-muted">{L(FIELD_RULES[k] ?? { bn: k, en: k })}</dt><dd className="font-semibold">{String(v)}</dd></div>)}
                  {!a.profile && <div><dt className="text-muted">{T('এনআইডি', 'NID')}</dt><dd className="font-semibold">{a.hasNid ? T('দেওয়া হয়েছে (দেখানো হয় না)', 'Given (not shown)') : T('দেওয়া হয়নি', 'Not given')}</dd></div>}
                  <div><dt className="text-muted">{T('অ্যাকাউন্ট নম্বর', 'Account no.')}</dt><dd className="font-mono font-semibold">{a.id}</dd></div>
                </dl>
                {tab === 'land' && (
                  <dl className="mt-2 grid grid-cols-2 gap-x-4 gap-y-1.5 border-t border-border pt-2 text-[13.5px]">
                    {[['holding', L(HOLDINGS[a.land.holding])], ['area', T(`${n(a.land.areaDec)} শতক`, `${a.land.areaDec} decimals`)], ['mouza', a.land.mouza], ['jl', a.land.jl], ['khatian', a.land.khatian], ['dag', a.land.dag], ['survey', a.land.survey && L(SURVEY_TYPES[a.land.survey])], ['deedNo', a.land.deedNo], ['owner', a.land.owner]].filter(([, x]) => x).map(([k, x]) => <div key={k}><dt className="text-muted">{L(LAND_FIELDS[k])}</dt><dd className="font-semibold">{x}</dd></div>)}
                    {a.land.photos?.length > 0 && <div className="col-span-2"><dt className="text-muted">{T('কাগজের ছবির আঙুলের ছাপ', 'Fingerprint of the paper’s photo')}</dt><dd className="break-all font-mono text-[12px]">{a.land.photos.join(' ')}</dd></div>}
                  </dl>
                )}
                <AgentReply agent={a.agent} reply={false} className="mt-3" />
                {a.papers && (
                  <fieldset className="mt-3 rounded-xl bg-paper p-3 ring-1 ring-border">
                    <legend className="px-1 text-[12.5px] font-bold text-ink">{T('আসল কাগজ দেখেছি', 'Original papers I have seen')}</legend>
                    <div className="grid gap-1.5 sm:grid-cols-2">
                      {a.papers.map((k) => (
                        <label key={k} className="flex items-center gap-2 text-[13.5px]">
                          <input type="checkbox" className="h-4 w-4 accent-primary-700" checked={!!seen[a.id]?.[k]} onChange={(e) => setSeen((p) => ({ ...p, [a.id]: { ...(p[a.id] ?? {}), [k]: e.target.checked } }))} />
                          {L(PAPER_LABEL[k] ?? { bn: k, en: k })}
                        </label>
                      ))}
                    </div>
                  </fieldset>
                )}
                <Textarea className="mt-3" rows={2} value={note[a.id] ?? ''} onChange={(e) => setNote((p) => ({ ...p, [a.id]: e.target.value }))} placeholder={T('ফেরত দিলে কারণ লিখুন (যেমন: ট্রেড লাইসেন্সের মেয়াদ শেষ)', 'If you send it back, say why (e.g. trade licence expired)')} />
                <div className="mt-3 flex flex-wrap gap-2">
                  <Button onClick={() => decide(a, tab === 'land' ? 'land_ok' : 'approve')} disabled={liveNoOfficer || (a.papers ?? []).some((k) => !seen[a.id]?.[k]) || (tab === 'queue' && (a.checks ?? []).some((c) => c.state === 'bad'))} title={T('সব কাগজ দেখা হলে ও কোনো লাল সমস্যা না থাকলে চালু করা যায়', 'Approve once every paper is seen and nothing is red')}><UserCheck size={16} />{tab === 'land' ? T('কাগজ দেখেছি', 'Papers seen') : T('চালু করুন', 'Approve')}</Button>
                  <Button variant="secondary" onClick={() => decide(a, tab === 'land' ? 'land_back' : 'reject')} disabled={liveNoOfficer || (note[a.id] ?? '').trim().length < 5}><UserX size={16} />{T('কারণসহ ফেরত', 'Send back with reason')}</Button>
                </div>
              </Card>
            );
          })}
        </div>
      ))}

      {acc.mode === 'live' && acc.me?.role === 'officer' && <ConnectPanel me={acc.me} />}
      {acc.mode === 'live' && <LogCard />}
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
