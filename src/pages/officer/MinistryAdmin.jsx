// কৃষি মন্ত্রণালয় / DAE প্রধান কার্যালয় (ministry admin). Above farmers and upazila officers: appoints upazila officers
// (the account is created here and taken up with a one-time code), verifies postings people ask to have recorded,
// transfers, suspends and relieves, and sees which of the 495 upazilas have their upazila agriculture officer.
// Rules and the SHA-256 chained log are in engine/officerRegistry.js. In this browser demo the admin accounts and
// every officer are samples kept on this device; officers are never self-registered into a post.
import { useEffect, useMemo, useState } from 'react';
import { ShieldCheck, UserPlus, CheckCircle2, XCircle, ArrowLeftRight, PauseCircle, PlayCircle, LogOut, KeyRound, ScrollText, Landmark } from 'lucide-react';
import { useStore } from '../../store';
import { PageHeader, Card, Badge, Button, Tags, Note, Select, Input, ProgressBar } from '../../components/ui';
import { num } from '../../engine/dates';
import { STORAGE_PREFIX } from '../../config/brand';
import { emptyRegistry, registryReduce, registryIntact, coverage, maskPhone, DESIGNATIONS, ADMIN_OFFICES } from '../../engine/officerRegistry';

const KEY = `${STORAGE_PREFIX}.ministryRegistry.v1`;
const ADMINS = [
  { id: 'MOA-ADMIN-1', office: 'MoA', label: { bn: 'নমুনা প্রশাসক (মন্ত্রণালয়)', en: 'Sample admin (Ministry)' } },
  { id: 'DAE-ADMIN-1', office: 'DAE-HQ', label: { bn: 'নমুনা প্রশাসক (DAE)', en: 'Sample admin (DAE)' } },
];
const DESIG = { UAO: ['উপজেলা কৃষি অফিসার', 'Upazila agriculture officer'], AAO: ['অতিরিক্ত কৃষি অফিসার', 'Additional agriculture officer'], AEO: ['কৃষি সম্প্রসারণ অফিসার', 'Agriculture extension officer'] };
const STATUS_TONE = { active: 'green', appointed: 'blue', requested: 'amber', suspended: 'red', rejected: 'slate', relieved: 'slate' };
const STATUS = { active: ['কর্মরত', 'Active'], appointed: ['কোডের অপেক্ষায়', 'Waiting for code'], requested: ['যাচাই বাকি', 'To verify'], suspended: ['সাময়িক বরখাস্ত', 'Suspended'], rejected: ['বাতিল', 'Rejected'], relieved: ['অব্যাহতি', 'Relieved'] };

const load = () => { try { const v = JSON.parse(localStorage.getItem(KEY)); if (v?.admins) return v; } catch { /* fresh */ } return emptyRegistry(ADMINS); };

export default function MinistryAdmin() {
  const { s, T, dispatch } = useStore();
  const toast = (msg) => dispatch({ type: 'toast', toast: { bn: msg, en: msg } });
  const lang = s.lang, n = (x) => num(x, lang);
  const [reg, setReg] = useState(load);
  const [ups, setUps] = useState(null);
  const [admin, setAdmin] = useState(ADMINS[0].id);
  const [shown, setShown] = useState(null); // the one-time code, shown once
  useEffect(() => { import('../../data/region/upazilas_bd.json').then((m) => setUps(m.default.upazilas)); }, []);
  useEffect(() => { try { localStorage.setItem(KEY, JSON.stringify(reg)); } catch { /* full storage: keep in memory */ } }, [reg]);

  const byCode = useMemo(() => Object.fromEntries((ups ?? []).map((u) => [u.code, u])), [ups]);
  const label = (u) => (lang === 'bn' && u.bn ? `${u.bn} (${u.district.bn})` : `${u.en} (${u.district.en})`);
  const codeOf = (txt) => (ups ?? []).find((u) => u.kind === 'upazila' && (label(u) === txt || `${u.en} (${u.district.en})` === txt))?.code;
  const place = (code) => (byCode[code] ? label(byCode[code]) : code);
  const run = (a, ok) => {
    const r = registryReduce(reg, { ...a, at: Date.now() }, { knownUpazila: (c) => byCode[c]?.kind === 'upazila' });
    if (r.error) { toast(r.error.msg); return null; }
    setReg(r.state); if (ok) toast(ok);
    return r;
  };
  const cov = useMemo(() => (ups ? coverage(reg, ups) : null), [reg, ups]);
  const intact = useMemo(() => registryIntact(reg.log), [reg.log]);
  const officers = Object.values(reg.officers).sort((a, b) => b.id.localeCompare(a.id));

  // forms
  const [ap, setAp] = useState({ upazila: '', name: '', phone: '', designation: 'UAO', orderNo: '' });
  const [rq, setRq] = useState({ upazila: '', name: '', phone: '', designation: 'AEO', orderNo: '' });
  const [act, setAct] = useState({ officerId: '', code: '' });
  const [edit, setEdit] = useState({}); // officerId -> { upazila, orderNo, note }

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow={T('কৃষি মন্ত্রণালয় · DAE প্রধান কার্যালয়', 'Ministry of Agriculture · DAE head office')}
        title={T('উপজেলা কর্মকর্তা নিয়োগ ও যাচাই', 'Appoint and verify upazila officers')}
        subtitle={T('কৃষক ও উপজেলা কর্মকর্তার উপরের স্তর। এখান থেকে কর্মকর্তার অ্যাকাউন্ট খোলা হয়; কেউ নিজে নিজে কোনো পদে বসতে পারেন না। এই নমুনায় সব তথ্য এই ডিভাইসেই থাকে।',
          'The level above farmers and upazila officers. Officer accounts are opened here; nobody can put themselves into a post. In this demo everything stays on this device.')}
        tags={['RECORD', 'RULE', 'DEMO']}
        action={(
          <label className="text-[13px] font-semibold">{T('প্রশাসক', 'Acting as')}
            <Select value={admin} onChange={(e) => setAdmin(e.target.value)} className="mt-1 min-w-[240px]">
              {ADMINS.map((a) => <option key={a.id} value={a.id}>{lang === 'bn' ? a.label.bn : a.label.en} — {lang === 'bn' ? ADMIN_OFFICES[a.office].bn : ADMIN_OFFICES[a.office].en}</option>)}
            </Select>
          </label>
        )}
      />

      <Note tone="gold">{T('নমুনা: প্রশাসক ও কর্মকর্তারা বানানো, কোনো আসল ব্যক্তি নন। উপজেলার তালিকা আসল (BBS কোড, OCHA COD-AB)। আসল ব্যবহারে প্রশাসকের পরিচয় যাচাই করা লগইন (Auth0) ও সার্ভারে রাখা নিবন্ধন লাগবে।',
        'Sample: the admins and officers are invented, not real people. The upazila list is real (BBS codes, OCHA COD-AB). Real use needs a verified admin login (Auth0) and the register kept on a server.')}</Note>

      {cov && (
        <Card className="p-5">
          <h2 className="mb-1 flex items-center gap-2 text-[17px] font-bold"><Landmark size={18} />{T('কোন উপজেলায় কর্মকর্তা আছেন', 'Which upazilas have their officer')}<Tags list={['DEMO']} /></h2>
          <p className="mb-4 text-[14px] text-muted">{T(`${n(cov.total)}টির মধ্যে ${n(cov.filled)}টি উপজেলায় কর্মরত উপজেলা কৃষি অফিসার · যাচাই বাকি ${n(cov.pending)} · কোডের অপেক্ষায় ${n(cov.awaitingActivation)}`,
            `${n(cov.filled)} of ${n(cov.total)} upazilas have an active upazila agriculture officer · ${n(cov.pending)} to verify · ${n(cov.awaitingActivation)} waiting for their code`)}</p>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {cov.byDivision.map((d) => (
              <div key={d.division.en} className="rounded-xl bg-black/[.03] p-3">
                <div className="flex justify-between text-[14px] font-semibold"><span>{lang === 'bn' ? d.division.bn : d.division.en}</span><span className="font-mono-label">{n(d.filled)}/{n(d.total)}</span></div>
                <ProgressBar value={d.total ? (d.filled / d.total) * 100 : 0} className="mt-2" />
              </div>
            ))}
          </div>
        </Card>
      )}

      <datalist id="mo-upazilas">{(ups ?? []).filter((u) => u.kind === 'upazila').map((u) => <option key={u.code} value={label(u)} />)}</datalist>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card className="p-5">
          <h2 className="mb-3 flex items-center gap-2 text-[17px] font-bold"><UserPlus size={18} />{T('কর্মকর্তা নিয়োগ (অ্যাকাউন্ট খোলা)', 'Appoint an officer (opens the account)')}</h2>
          <form className="grid gap-3 sm:grid-cols-2" onSubmit={(e) => {
            e.preventDefault();
            const r = run({ type: 'appoint', by: admin, ...ap, upazila: codeOf(ap.upazila) ?? ap.upazila }, T('নিয়োগ হয়েছে', 'Appointed'));
            if (r) { setShown({ id: r.id, code: r.code }); setAp({ upazila: '', name: '', phone: '', designation: ap.designation, orderNo: '' }); }
          }}>
            <label className="text-[13px] font-semibold sm:col-span-2">{T('উপজেলা', 'Upazila')}<Input list="mo-upazilas" value={ap.upazila} onChange={(e) => setAp({ ...ap, upazila: e.target.value })} required /></label>
            <label className="text-[13px] font-semibold">{T('নাম', 'Name')}<Input value={ap.name} onChange={(e) => setAp({ ...ap, name: e.target.value })} required /></label>
            <label className="text-[13px] font-semibold">{T('মোবাইল', 'Mobile')}<Input inputMode="tel" placeholder="01XXXXXXXXX" value={ap.phone} onChange={(e) => setAp({ ...ap, phone: e.target.value })} required /></label>
            <label className="text-[13px] font-semibold">{T('পদ', 'Post')}<Select value={ap.designation} onChange={(e) => setAp({ ...ap, designation: e.target.value })}>{DESIGNATIONS.map((d) => <option key={d} value={d}>{lang === 'bn' ? DESIG[d][0] : DESIG[d][1]}</option>)}</Select></label>
            <label className="text-[13px] font-semibold">{T('সরকারি আদেশ (স্মারক) নং', 'Government order (memo) no.')}<Input value={ap.orderNo} onChange={(e) => setAp({ ...ap, orderNo: e.target.value })} required /></label>
            <Button type="submit" className="sm:col-span-2"><ShieldCheck size={16} />{T('নিয়োগ দিন', 'Appoint')}</Button>
          </form>
          {shown && (
            <Note tone="ok" className="mt-4">
              {T('একবারই দেখানো হচ্ছে — কর্মকর্তাকে এই কোডটি দিন:', 'Shown once — give the officer this code:')} <b className="font-mono-label text-[16px]">{shown.code}</b> ({shown.id}).{' '}
              {T('কোডটি সংরক্ষিত হয় না, শুধু তার হ্যাশ।', 'The code is not stored, only its hash.')}
              <button type="button" className="ml-2 underline" onClick={() => setShown(null)}>{T('লুকান', 'Hide')}</button>
            </Note>
          )}
        </Card>

        <Card className="p-5">
          <h2 className="mb-3 flex items-center gap-2 text-[17px] font-bold"><KeyRound size={18} />{T('কর্মকর্তার দিক', 'The officer’s side')}<Tags list={['DEMO']} /></h2>
          <p className="mb-3 text-[13.5px] text-muted">{T('নিয়োগ পাওয়া কর্মকর্তা কোড দিয়ে অ্যাকাউন্ট চালু করেন। অথবা কেউ তাঁর পদায়নের আদেশ নথিভুক্ত করতে অনুরোধ পাঠান — মন্ত্রণালয় যাচাই না করা পর্যন্ত তা চালু হয় না।',
            'An appointed officer takes up the account with the code. Or a person asks for their posting order to be recorded — it is not active until the ministry verifies it.')}</p>
          <form className="grid gap-3 sm:grid-cols-[1fr_1fr_auto]" onSubmit={(e) => { e.preventDefault(); if (run({ type: 'activate', ...act, code: act.code.trim().toUpperCase() }, T('অ্যাকাউন্ট চালু হয়েছে', 'Account activated'))) setAct({ officerId: '', code: '' }); }}>
            <Select value={act.officerId} onChange={(e) => setAct({ ...act, officerId: e.target.value })} required>
              <option value="">{T('কর্মকর্তা', 'Officer')}</option>
              {officers.filter((o) => o.status === 'appointed').map((o) => <option key={o.id} value={o.id}>{o.id} · {o.name}</option>)}
            </Select>
            <Input placeholder="ABCD-EF23" value={act.code} onChange={(e) => setAct({ ...act, code: e.target.value })} required />
            <Button type="submit" variant="secondary">{T('চালু করুন', 'Activate')}</Button>
          </form>
          <details className="mt-4">
            <summary className="cursor-pointer text-[14px] font-semibold">{T('পদায়ন নথিভুক্তির অনুরোধ', 'Ask for a posting to be recorded')}</summary>
            <form className="mt-3 grid gap-3 sm:grid-cols-2" onSubmit={(e) => { e.preventDefault(); if (run({ type: 'request', ...rq, upazila: codeOf(rq.upazila) ?? rq.upazila }, T('অনুরোধ পাঠানো হয়েছে', 'Request sent'))) setRq({ upazila: '', name: '', phone: '', designation: rq.designation, orderNo: '' }); }}>
              <label className="text-[13px] font-semibold sm:col-span-2">{T('উপজেলা', 'Upazila')}<Input list="mo-upazilas" value={rq.upazila} onChange={(e) => setRq({ ...rq, upazila: e.target.value })} required /></label>
              <label className="text-[13px] font-semibold">{T('নাম', 'Name')}<Input value={rq.name} onChange={(e) => setRq({ ...rq, name: e.target.value })} required /></label>
              <label className="text-[13px] font-semibold">{T('মোবাইল', 'Mobile')}<Input inputMode="tel" placeholder="01XXXXXXXXX" value={rq.phone} onChange={(e) => setRq({ ...rq, phone: e.target.value })} required /></label>
              <label className="text-[13px] font-semibold">{T('পদ', 'Post')}<Select value={rq.designation} onChange={(e) => setRq({ ...rq, designation: e.target.value })}>{DESIGNATIONS.map((d) => <option key={d} value={d}>{lang === 'bn' ? DESIG[d][0] : DESIG[d][1]}</option>)}</Select></label>
              <label className="text-[13px] font-semibold">{T('আদেশ নং', 'Order no.')}<Input value={rq.orderNo} onChange={(e) => setRq({ ...rq, orderNo: e.target.value })} required /></label>
              <Button type="submit" variant="secondary" className="sm:col-span-2">{T('অনুরোধ পাঠান', 'Send request')}</Button>
            </form>
          </details>
        </Card>
      </div>

      <Card className="p-5">
        <h2 className="mb-3 text-[17px] font-bold">{T('কর্মকর্তারা', 'Officers')} ({n(officers.length)})</h2>
        {!officers.length && <p className="text-[14px] text-muted">{T('এখনো কেউ নেই। উপরে নিয়োগ দিন।', 'Nobody yet. Appoint someone above.')}</p>}
        <ul className="divide-y divide-border/60">
          {officers.map((o) => {
            const ed = edit[o.id] ?? {};
            const set = (p) => setEdit({ ...edit, [o.id]: { ...ed, ...p } });
            return (
              <li key={o.id} className="py-3">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-semibold">{o.name}</span>
                  <Badge tone={STATUS_TONE[o.status]}>{lang === 'bn' ? STATUS[o.status][0] : STATUS[o.status][1]}</Badge>
                  <span className="text-[13px] text-muted">{o.id} · {lang === 'bn' ? DESIG[o.designation][0] : DESIG[o.designation][1]} · {place(o.upazila)} · {maskPhone(o.phone)} · {T('আদেশ', 'order')} {o.orderNo}</span>
                </div>
                <div className="mt-2 flex flex-wrap items-center gap-2">
                  {o.status === 'requested' && <>
                    <Button variant="secondary" onClick={() => run({ type: 'verify', by: admin, officerId: o.id }, T('যাচাই হয়েছে', 'Verified'))}><CheckCircle2 size={15} />{T('যাচাই করুন', 'Verify')}</Button>
                    <Input className="h-9 max-w-[220px]" placeholder={T('বাতিলের কারণ', 'Reason to reject')} value={ed.note ?? ''} onChange={(e) => set({ note: e.target.value })} />
                    <Button variant="ghost" onClick={() => run({ type: 'reject', by: admin, officerId: o.id, note: ed.note }, T('বাতিল', 'Rejected'))}><XCircle size={15} />{T('বাতিল', 'Reject')}</Button>
                  </>}
                  {o.status === 'active' && <>
                    <Input list="mo-upazilas" className="h-9 max-w-[240px]" placeholder={T('নতুন উপজেলা', 'New upazila')} value={ed.upazila ?? ''} onChange={(e) => set({ upazila: e.target.value })} />
                    <Input className="h-9 max-w-[150px]" placeholder={T('আদেশ নং', 'Order no.')} value={ed.orderNo ?? ''} onChange={(e) => set({ orderNo: e.target.value })} />
                    <Button variant="secondary" onClick={() => run({ type: 'transfer', by: admin, officerId: o.id, upazila: codeOf(ed.upazila ?? '') ?? ed.upazila, orderNo: ed.orderNo }, T('বদলি হয়েছে', 'Transferred'))}><ArrowLeftRight size={15} />{T('বদলি', 'Transfer')}</Button>
                    <Input className="h-9 max-w-[180px]" placeholder={T('কারণ', 'Reason')} value={ed.note ?? ''} onChange={(e) => set({ note: e.target.value })} />
                    <Button variant="ghost" onClick={() => run({ type: 'suspend', by: admin, officerId: o.id, note: ed.note }, T('সাময়িক বরখাস্ত', 'Suspended'))}><PauseCircle size={15} />{T('বরখাস্ত', 'Suspend')}</Button>
                  </>}
                  {o.status === 'suspended' && <Button variant="secondary" onClick={() => run({ type: 'reinstate', by: admin, officerId: o.id }, T('পুনর্বহাল', 'Reinstated'))}><PlayCircle size={15} />{T('পুনর্বহাল', 'Reinstate')}</Button>}
                  {['active', 'suspended', 'appointed'].includes(o.status) && <Button variant="ghost" onClick={() => run({ type: 'relieve', by: admin, officerId: o.id, orderNo: ed.orderNo ?? '' }, T('অব্যাহতি', 'Relieved'))}><LogOut size={15} />{T('অব্যাহতি', 'Relieve')}</Button>}
                </div>
              </li>
            );
          })}
        </ul>
      </Card>

      <Card className="p-5">
        <h2 className="mb-1 flex items-center gap-2 text-[17px] font-bold"><ScrollText size={18} />{T('নিরীক্ষা লগ', 'Audit log')}</h2>
        <p className="mb-3 text-[13.5px]">
          <Badge tone={intact ? 'green' : 'red'}>{intact ? T('শৃঙ্খল অক্ষত (SHA-256)', 'Chain intact (SHA-256)') : T('লগ বদলানো হয়েছে', 'Log has been changed')}</Badge>
          <span className="ml-2 text-muted">{T('প্রতিটি লাইনে আগের লাইনের হ্যাশ যুক্ত, তাই পুরোনো লাইন বদলালে ধরা পড়ে।', 'Each line carries the previous line’s hash, so changing an old line shows.')}</span>
        </p>
        <ol className="max-h-72 space-y-1 overflow-y-auto font-mono-label text-[12.5px]">
          {[...reg.log].reverse().map((e) => (
            <li key={e.seq} className="truncate">#{e.seq} {new Date(e.at).toLocaleString(lang === 'bn' ? 'bn-BD' : 'en-GB')} · {e.action} · {e.officer ?? ''} · {e.upazila ? place(e.upazila) : ''} · {e.by} · {e.hash.slice(0, 10)}…</li>
          ))}
          {!reg.log.length && <li className="text-muted">{T('খালি', 'Empty')}</li>}
        </ol>
        <Button variant="ghost" className="mt-3" onClick={() => { if (window.confirm(T('নমুনা নিবন্ধন মুছে দেবেন?', 'Clear the sample register?'))) setReg(emptyRegistry(ADMINS)); }}>{T('নমুনা মুছুন', 'Clear sample')}</Button>
      </Card>
    </div>
  );
}
