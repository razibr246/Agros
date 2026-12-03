// Officer: every land application filed for this upazila office, in one place. Queue, live map, the verifier's
// evidence-backed score, the actions (review, ask for information, field visit, confirm farming details, refer to the
// land office, reject with reason) and the application's audit log. Other upazilas' applications are never shown.
import { useMemo, useState } from 'react';
import { ShieldCheck, AlertTriangle, CircleSlash, CheckCircle2, CircleHelp, History, Inbox } from 'lucide-react';
import { useStore } from '../../store';
import { Card, Button, Textarea, Note, PageHeader, Tags, Segmented, StatCard, ScoreRing } from '../../components/ui';
import { ApplicationsMap } from '../../components/land/LandMap';
import { StatusBadge, useLandSession } from '../farmer/LandApply';
import { UNIONS } from '../../data/demo';
import { GEO } from '../../data/geo';
import { verifyApplication, allowedActions, ACTIONS, BAND, OPEN, officeStats, auditIntact } from '../../engine/landApplication';

const ICON = { pass: [CheckCircle2, 'text-primary-700'], warn: [AlertTriangle, 'text-amber-600'], fail: [CircleSlash, 'text-red-600'], unavailable: [CircleHelp, 'text-slate-400'] };
const RING = { consistent: '#16a34a', check: '#d97706', weak: '#dc2626', conflict: '#dc2626', none: '#94a3b8' };

export default function LandDesk() {
  const { T, L, officerUpazila, farmers } = useStore();
  const land = useLandSession();
  const upz = officerUpazila.id;
  const officer = { id: `UAO-${upz}`, role: 'officer', upazila: upz };
  const mine = useMemo(() => land.apps.filter((a) => a.officeUpazila === upz), [land.apps, upz]);
  const [filter, setFilter] = useState('open');
  const shown = mine.filter((a) => (filter === 'open' ? OPEN.has(a.status) : true));
  const [sel, setSel] = useState(null);
  const app = mine.find((a) => a.id === sel) ?? shown[0] ?? null;
  const verdicts = useMemo(() => Object.fromEntries(mine.map((a) => {
    const un = UNIONS.find((u) => u.id === a.union);
    return [a.id, verifyApplication(a, { upazilaRing: GEO[a.officeUpazila]?.boundary?.ring, unionCentre: un ? { lat: un.lat, lon: un.lon } : null, others: land.apps })];
  })), [mine, land.apps]);
  const st = officeStats(mine);
  const nameOf = (a) => a.applicantName ?? (farmers.find((f) => f.id === a.applicantId) ? L(farmers.find((f) => f.id === a.applicantId).name) : a.applicantId);

  return (
    <div className="space-y-5">
      <PageHeader eyebrow={T('জমির আবেদন', 'Land applications')} title={T(`${officerUpazila.name.bn} উপজেলা অফিসের আবেদন`, `${officerUpazila.name.en} upazila office applications`)}
        subtitle={T('শুধু এই উপজেলার আবেদন। যাচাইয়ের স্কোর শুধু যা মেলানো গেছে তার উপর; সরকারি ভূমি রেকর্ড সংযুক্ত নেই। মালিকানার প্রশ্ন ভূমি অফিসে পাঠান।', 'Only this upazila’s applications. The score covers only what could be checked; no government land records are connected. Send ownership questions to the land office.')} />
      {!land.live && <Note tone="gold">{T('ডেমো: আবেদনগুলো এই ব্রাউজারে রাখা; "নমুনা" লেখা আবেদন বানানো, আসল মানুষের নয়।', 'Demo: applications are kept in this browser; those marked "sample" are made up, not real people’s.')}</Note>}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <StatCard icon={Inbox} label={T('খোলা আবেদন', 'Open')} value={st.open} tag="DEMO" />
        <StatCard icon={CircleHelp} label={T('তথ্য চাওয়া', 'Waiting on farmer')} value={st.info} tone="amber" tag="DEMO" />
        <StatCard icon={ShieldCheck} label={T('নিশ্চিত', 'Confirmed')} value={st.confirmed} tag="DEMO" />
        <StatCard icon={History} label={T('ভূমি অফিসে', 'Referred')} value={st.referred} tag="DEMO" />
      </div>

      <div className="grid gap-5 xl:grid-cols-[minmax(0,380px)_1fr]">
        <Card className="p-3">
          <Segmented className="mb-2 grid w-full grid-cols-2" value={filter} onChange={setFilter} options={[{ value: 'open', label: T('খোলা', 'Open') }, { value: 'all', label: T('সব', 'All') }]} />
          <ul className="max-h-[640px] space-y-1.5 overflow-auto">
            {shown.map((a) => { const v = verdicts[a.id]; return (
              <li key={a.id}><button type="button" onClick={() => setSel(a.id)} className={`flex w-full items-center gap-3 rounded-xl border p-2.5 text-left transition ${app?.id === a.id ? 'border-primary-400 bg-primary-50' : 'border-border bg-white hover:border-primary-300'}`}>
                <ScoreRing value={v.score ?? 0} size={40} color={RING[v.band]} />
                <span className="min-w-0 flex-1"><span className="block font-mono text-[13px] font-bold">{a.id}{a.sample && <span className="ml-1.5 rounded bg-slate-100 px-1.5 text-[10.5px] font-sans text-slate-600">{T('নমুনা', 'sample')}</span>}</span>
                  <span className="block truncate text-[13px]">{nameOf(a)} · {L(UNIONS.find((u) => u.id === a.union) ?? { bn: a.union, en: a.union })}</span>
                  <span className="mt-0.5 block"><StatusBadge status={a.status} /></span></span>
              </button></li>
            ); })}
            {!shown.length && <li className="p-3 text-[14px] text-muted">{T('কোনো আবেদন নেই।', 'No applications.')}</li>}
          </ul>
        </Card>
        <div className="space-y-4">
          <ApplicationsMap apps={mine} selected={app?.id} onPick={setSel} center={officerUpazila.center} />
          {app && <Detail key={app.id} app={app} v={verdicts[app.id]} officer={officer} name={nameOf(app)} />}
        </div>
      </div>
    </div>
  );
}

function Detail({ app, v, officer, name }) {
  const { T, L } = useStore();
  const land = useLandSession();
  const [reason, setReason] = useState('');
  const [error, setError] = useState(null);
  const can = allowedActions(app, officer);
  const act = async (action) => { const r = await land.act(app.id, action, officer, reason); setError(r.ok ? null : L(r.error)); if (r.ok) setReason(''); };
  const variant = (k) => (k === 'reject' ? 'danger' : k === 'confirm' ? 'primary' : 'secondary');
  return (
    <Card className="space-y-4 p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div><p className="font-mono text-[17px] font-bold">{app.id}</p><p className="text-[14px]">{name}{app.applicantPhone ? ` · ${app.applicantPhone}` : ''}</p>
          <p className="text-[13.5px] text-muted">{T('মৌজা', 'Mouza')} {app.claim.mouza} · JL {app.claim.jl} · {app.claim.survey} · {T('দাগ', 'Dag')} {app.claim.dag} · {T('খতিয়ান', 'Khatian')} {app.claim.khatian}{app.claim.sheet ? ` · ${T('শিট', 'Sheet')} ${app.claim.sheet}` : ''}</p>
          <p className="text-[13.5px] text-muted">{T('দাবি', 'Declared')} {app.declaredDec} {T('শতক', 'dec')} · {T('আঁকা', 'Drawn')} {app.measuredDec?.toFixed(1)} {T('শতক', 'dec')} · {app.docs?.length ?? 0} {T('নথি', 'documents')}</p></div>
        <StatusBadge status={app.status} />
      </div>

      <section className="rounded-2xl border border-border p-4">
        <div className="flex items-center gap-4">
          <ScoreRing value={v.score ?? 0} size={64} color={RING[v.band]} />
          <div><p className="text-[16px] font-bold">{T('যাচাইয়ের মিল', 'Verification match')}: {v.score ?? '—'}/100 <Tags list={['RULE']} /></p>
            <p className="text-[13.5px]">{L(BAND[v.band])} · {T(`যাচাই করা গেছে ${Math.round(v.coverage * 100)}%`, `${Math.round(v.coverage * 100)}% of the checks could run`)}</p>
            <p className="text-[12.5px] text-muted">{T('নিয়মভিত্তিক যাচাই, এআই নয়; সিদ্ধান্ত কর্মকর্তার।', 'Rule-based checks, not AI; the decision is the officer’s.')}</p></div>
        </div>
        <ul className="mt-3 space-y-1.5">
          {v.checks.map((c) => { const [Icon, cls] = ICON[c.status]; return (
            <li key={c.id} className="flex gap-2 text-[13.5px] leading-5"><Icon size={16} className={`mt-0.5 shrink-0 ${cls}`} /><span><span className="font-mono text-[11.5px] text-muted">{c.id}</span> {L(c.evidence)}</span></li>
          ); })}
        </ul>
      </section>

      {(app.messages ?? []).length > 0 && <section>{app.messages.map((m, i) => <p key={i} className="text-[13.5px]"><b>{m.by === 'officer' ? T('অফিস', 'Office') : T('কৃষক', 'Farmer')}:</b> {m.text}</p>)}</section>}

      {can.length > 0 ? (
        <section className="space-y-2">
          <Textarea rows={2} value={reason} onChange={(e) => setReason(e.target.value)} placeholder={T('কারণ বা কৃষকের জন্য বার্তা (প্রত্যাখ্যান, তথ্য চাওয়া, পরিদর্শন, ভূমি অফিসে পাঠাতে লাগবে)', 'Reason or note to the farmer (needed to reject, ask for information, schedule a visit or refer)')} />
          <div className="flex flex-wrap gap-2">{can.map((k) => <Button key={k} variant={variant(k)} onClick={() => act(k)}>{L(ACTIONS[k].label)}</Button>)}</div>
          {error && <p className="text-[13px] font-semibold text-red-700" role="alert">{error}</p>}
          <p className="text-[12.5px] text-muted">{T('"নিশ্চিত" মানে চাষের তথ্য নিশ্চিত, মালিকানা নয়।', '"Confirm" confirms the farming details, not ownership.')}</p>
        </section>
      ) : <p className="text-[13.5px] text-muted">{T('এই অবস্থায় আর কোনো কাজ নেই।', 'No further action in this status.')}</p>}

      <section>
        <h3 className="flex items-center gap-2 text-[15px] font-bold"><History size={16} />{T('হিসাবের খাতা', 'Audit log')} <span className={`text-[12px] font-semibold ${auditIntact(app.audit) ? 'text-primary-700' : 'text-red-700'}`}>{auditIntact(app.audit) ? T('শিকল অক্ষত', 'chain intact') : T('শিকল ভাঙা!', 'chain broken!')}</span></h3>
        <ol className="mt-1 space-y-1 text-[13px]">
          {app.audit.map((e) => <li key={e.seq} className="flex flex-wrap gap-x-2"><span className="font-mono text-muted">#{e.seq} {e.sum}</span><span>{new Date(e.at).toLocaleString()}</span><b>{e.role}</b><span>{e.action}</span>{e.reason && <span className="text-muted">“{e.reason}”</span>}</li>)}
        </ol>
      </section>
    </Card>
  );
}
