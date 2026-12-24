// The parts of /me that follow an account: where the application stands and what to bring, the farmer's land details,
// and the account's own log entries with their Bitcoin seal (api/_anchor.js), checked here in the browser.
import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Check, Circle, Undo2, MapPin, Phone, Navigation, RefreshCw, Link2, Download, ShieldCheck, ShieldAlert, Hourglass } from 'lucide-react';
import { Card, Button, Note, Tags } from '../ui';
import { useStore } from '../../store';
import { useAccounts } from '../../accounts/AccountsProvider';
import { papersFor, landPapersFor, PAPER_LABEL, HOLDINGS, LAND_FIELDS, LAND_STATE, validateLand } from '../../engine/accounts';
import { SURVEY_TYPES } from '../../engine/landIds';
import { officeOf, directionsUrl, CALL_CENTRE } from '../../engine/agriOffices';
import { upazilaName } from '../../engine/upazilaIds';
import { checkProof } from '../../engine/merkle';
import { num, bnDigits } from '../../engine/dates';
import AgentReply from './AgentReply';
import LandFields, { EMPTY_LAND } from './LandFields';

const PERIOD = (h) => (h < 4 ? 'রাত' : h < 6 ? 'ভোর' : h < 12 ? 'সকাল' : h < 15 ? 'দুপুর' : h < 18 ? 'বিকাল' : h < 20 ? 'সন্ধ্যা' : 'রাত');
/** A moment in Dhaka time, the way each language says it. */
export function when(iso, lang) {
  if (!iso) return '';
  const o = { timeZone: 'Asia/Dhaka' }, d = new Date(iso);
  if (lang === 'en') return d.toLocaleString('en-GB', { ...o, day: 'numeric', month: 'long', year: 'numeric', hour: 'numeric', minute: '2-digit', hour12: true });
  const [h, m] = d.toLocaleTimeString('en-GB', { ...o, hour: '2-digit', minute: '2-digit' }).split(':').map(Number);
  return `${d.toLocaleDateString('bn-BD', { ...o, day: 'numeric', month: 'long', year: 'numeric' })}, ${PERIOD(h)} ${bnDigits(`${h % 12 || 12}:${String(m).padStart(2, '0')}`)}`;
}
export const dayText = (ymd, lang) => new Date(`${ymd}T00:00:00Z`).toLocaleDateString(lang === 'en' ? 'en-GB' : 'bn-BD', { timeZone: 'UTC', day: 'numeric', month: 'long', year: 'numeric' });
// The log keeps the office's note in English ("Seen: …", engine/accounts.js approvalNote); a Bangla reader sees Bangla.
export function noteText(note, lang) {
  if (lang === 'en' || !note?.startsWith('Seen: ')) return note;
  return Object.values(PAPER_LABEL).sort((a, b) => b.en.length - a.en.length).reduce((t, p) => t.replaceAll(p.en, p.bn), note.replace('Seen: ', 'দেখা হয়েছে: '));
}

export function OfficeLine({ upazila }) {
  const { T, L } = useStore();
  const o = officeOf(upazila), tel = o?.officer?.officePhone || o?.officer?.mobile;
  return (
    <div className="text-[14.5px] leading-7">
      <p className="flex items-start gap-2"><MapPin size={17} className="mt-1.5 shrink-0 text-primary-700" /><span><b>{T(`${upazilaName(upazila, 'bn')} উপজেলা কৃষি অফিস`, `${upazilaName(upazila, 'en')} upazila agriculture office`)}</b>{o?.officer?.name && <span className="block text-muted">{o.officer.name}{o.read ? T(` (ওয়েবসাইটে দেখা ${o.read})`, ` (read from its website ${o.read})`) : ''}</span>}</span></p>
      <p className="mt-1 flex flex-wrap gap-x-5 gap-y-1">
        {tel && <a href={`tel:${tel}`} className="inline-flex min-h-9 items-center gap-1.5 font-bold text-primary-800 underline"><Phone size={15} />{tel}</a>}
        <a href={`tel:${CALL_CENTRE.phone}`} className="inline-flex min-h-9 items-center gap-1.5 font-bold text-primary-800 underline"><Phone size={15} />{L(CALL_CENTRE.name)} {CALL_CENTRE.phone}</a>
        {o?.at && <a href={directionsUrl(o.at)} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-9 items-center gap-1.5 font-bold text-primary-800 underline"><Navigation size={15} />{T('পথ দেখুন', 'Directions')}</a>}
      </p>
    </div>
  );
}

export function Application({ me }) {
  const { T, L, s } = useStore();
  const { refresh, mode } = useAccounts();
  const [busy, setBusy] = useState(false);
  // The office may have answered while this page was open in the background.
  useEffect(() => { const f = () => { if (document.visibilityState === 'visible') refresh(); }; document.addEventListener('visibilitychange', f); return () => document.removeEventListener('visibilitychange', f); }, [refresh]);
  const back = me.status === 'rejected';
  const steps = [
    [T('আবেদন পৌঁছেছে', 'Application received'), true],
    [T('এজেন্ট তথ্যের গঠন দেখেছে', 'The agent read the details'), !!me.agent],
    [back ? T('অফিস ঠিক করতে ফেরত দিয়েছে', 'The office sent it back to fix') : T('অফিস আসল কাগজ দেখবে', 'The office sees the original papers'), me.status === 'active', back],
    [T('অ্যাকাউন্ট চালু', 'Account open'), me.status === 'active'],
  ];
  const nowAt = steps.findIndex(([, ok]) => !ok);
  return (
    <Card className="p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-[19px] font-bold">{T('আবেদনের অবস্থা', 'Where your application is')}</h2>
        {mode === 'live' && <Button variant="secondary" loading={busy} onClick={async () => { setBusy(true); await refresh(); setBusy(false); }}><RefreshCw size={15} />{T('আবার দেখুন', 'Check again')}</Button>}
      </div>
      <ol className="mt-4">
        {steps.map(([t, ok, bad], i) => (
          <li key={t} className="relative flex gap-3 pb-4 last:pb-0">
            {i < steps.length - 1 && <span className={`absolute left-[13px] top-7 h-[calc(100%-26px)] w-0.5 ${ok ? 'bg-primary-600' : 'bg-border'}`} />}
            <span className={`relative grid h-7 w-7 shrink-0 place-items-center rounded-full ${ok ? 'bg-primary-700 text-white' : bad ? 'bg-red-600 text-white' : i === nowAt ? 'bg-paddy-300 text-primary-950' : 'bg-border text-muted'}`}>{ok ? <Check size={16} /> : bad ? <Undo2 size={15} /> : <Circle size={9} fill="currentColor" />}</span>
            <span className={`pt-0.5 text-[15.5px] leading-6 ${i === nowAt ? 'font-bold' : ok ? '' : 'text-muted'}`}>{t}</span>
          </li>
        ))}
      </ol>
      {me.reviewNote && <Note tone={back ? 'warn' : 'ok'} className="mt-3">{T('অফিস লিখেছে', 'The office wrote')}: “{noteText(me.reviewNote, s.lang)}”</Note>}
      {back && <Button to={`/join?role=${me.role}&again=1`} className="mt-3">{T('ঠিক করে আবার পাঠান', 'Fix it and send it again')}</Button>}
      <AgentReply agent={me.agent} className="mt-4" />
      {me.status === 'pending' && (
        <div className="mt-4 grid gap-4 border-t border-border pt-4 sm:grid-cols-2">
          <div><h3 className="text-[15.5px] font-bold">{T('অফিসে সঙ্গে নিয়ে যান', 'Bring these to the office')}</h3><ul className="mt-1.5 space-y-1 text-[15px] leading-7">{papersFor(me).map((k) => <li key={k} className="flex items-start gap-2"><Check size={17} className="mt-1.5 shrink-0 text-primary-700" />{L(PAPER_LABEL[k])}</li>)}</ul></div>
          <OfficeLine upazila={me.upazila} />
        </div>
      )}
    </Card>
  );
}

export function LandCard({ me }) {
  const { T, L, s } = useStore();
  const { sendLand } = useAccounts();
  const l = me.land;
  const [edit, setEdit] = useState(false);
  const [v, setV] = useState(EMPTY_LAND);
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);
  const [fail, setFail] = useState(null);
  const open = () => { setV(l ? { ...EMPTY_LAND, ...Object.fromEntries(Object.entries(l).filter(([k, x]) => k in EMPTY_LAND && x != null)), area: String(l.areaDec), unit: 'decimal' } : EMPTY_LAND); setTried(false); setFail(null); setEdit(true); };
  const send = async (e) => {
    e.preventDefault(); setTried(true); setFail(null);
    if (!validateLand(v).ok) return;
    setBusy(true); const r = await sendLand(v); setBusy(false);
    if (r.ok) setEdit(false); else setFail(L(r.message ?? { bn: 'পাঠানো যায়নি', en: 'It could not be sent' }));
  };
  return (
    <Card className="p-5">
      <div className="flex flex-wrap items-center justify-between gap-2"><h2 className="text-[19px] font-bold">{T('আমার জমি', 'My land')}</h2><Tags list={['OWN']} /></div>
      {edit ? (
        <form onSubmit={send} className="mt-4">
          <LandFields value={v} onChange={setV} show={tried} errors={validateLand(v).errors} />
          {fail && <Note tone="warn" className="mt-3">{fail}</Note>}
          <div className="mt-5 flex flex-wrap gap-2"><Button type="submit" loading={busy}>{T('অফিসে পাঠান', 'Send to the office')}</Button><Button variant="secondary" onClick={() => setEdit(false)}>{T('বাদ দিন', 'Cancel')}</Button></div>
        </form>
      ) : l ? (
        <>
          <p className={`mt-2 inline-block rounded-full px-3 py-1 text-[13.5px] font-bold ${l.state === 'seen' ? 'bg-emerald-100 text-emerald-900' : l.state === 'back' ? 'bg-red-100 text-red-800' : 'bg-amber-100 text-amber-900'}`}>{L(LAND_STATE[l.state])}</p>
          <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-2.5 text-[15px] sm:grid-cols-4">
            {[[L(LAND_FIELDS.holding), L(HOLDINGS[l.holding])], [L(LAND_FIELDS.area), T(`${num(l.areaDec, 'bn')} শতক`, `${l.areaDec} decimals`)], [L(LAND_FIELDS.mouza), l.mouza], [L(LAND_FIELDS.khatian), l.khatian], [L(LAND_FIELDS.dag), l.dag], [L(LAND_FIELDS.survey), l.survey && L(SURVEY_TYPES[l.survey])]].filter(([, x]) => x).map(([k, x]) => <div key={k}><dt className="text-[13.5px] text-muted">{k}</dt><dd className="font-semibold">{x}</dd></div>)}
          </dl>
          {l.note && <Note tone={l.state === 'back' ? 'warn' : 'ok'} className="mt-3">{T('অফিস লিখেছে', 'The office wrote')}: “{noteText(l.note, s.lang)}”</Note>}
          {me.agent && <AgentReply agent={{ ...me.agent, items: me.agent.items.filter((i) => i.id.startsWith('land')) }} className="mt-4" />}
          {l.state === 'submitted' && <p className="mt-3 text-[14.5px] leading-6">{T('অফিসে গেলে সঙ্গে নিন', 'When you visit the office, bring')}: <b>{landPapersFor(l).map((k) => L(PAPER_LABEL[k])).join(', ')}</b></p>}
          <Button variant="secondary" className="mt-4" onClick={open}>{l.state === 'back' ? T('ঠিক করে আবার পাঠান', 'Fix it and send it again') : T('তথ্য বদলান', 'Change the details')}</Button>
        </>
      ) : (
        <>
          <p className="mt-2 text-[15px] leading-7 text-ink/80">{T('খতিয়ান হাতে নিয়ে মৌজা, খতিয়ান ও দাগ নম্বর দিন। এজেন্ট সঙ্গে সঙ্গে দেখে উত্তর দেবে, তারপর অফিস কাগজের সঙ্গে মেলাবে।', 'With the khatian in hand, give the mouza, khatian and dag numbers. The agent answers at once, then the office compares them with the paper.')}</p>
          <Button className="mt-3" onClick={open}>{T('জমির তথ্য দিন', 'Add land details')}</Button>
        </>
      )}
      <p className="mt-4 text-[13px] leading-5 text-muted">{T('এই তথ্য মালিকানার প্রমাণ নয়।', 'These details are not proof of ownership.')} <Link to="/farmer/land" className="font-semibold underline">{T('মাঠের সীমানা এঁকে আবেদন করতে চান?', 'Want to apply with a drawn boundary?')}</Link></p>
    </Card>
  );
}

const ACTION = {
  signup: { bn: 'আবেদন করা', en: 'Applied' }, signup_active: { bn: 'অ্যাকাউন্ট খোলা', en: 'Account opened' }, resubmit: { bn: 'আবার আবেদন', en: 'Applied again' }, land_sent: { bn: 'জমির তথ্য পাঠানো', en: 'Land details sent' },
  approve: { bn: 'অফিস চালু করেছে', en: 'Opened by the office' }, reject: { bn: 'অফিস ফেরত দিয়েছে', en: 'Sent back by the office' }, suspend: { bn: 'অফিস স্থগিত করেছে', en: 'Suspended by the office' }, reinstate: { bn: 'আবার চালু', en: 'Reinstated' },
  land_ok: { bn: 'অফিস জমির কাগজ দেখেছে', en: 'The office saw the land papers' }, land_back: { bn: 'জমির তথ্য ফেরত', en: 'Land details sent back' }, password_reset: { bn: 'পাসওয়ার্ড বদল', en: 'Password changed' }, appointed: { bn: 'নিয়োগ', en: 'Appointed' },
};
const save = (name, blob) => { const u = URL.createObjectURL(blob), a = Object.assign(document.createElement('a'), { href: u, download: name }); a.click(); setTimeout(() => URL.revokeObjectURL(u), 5000); };
async function saveProof(n) {
  const r = await fetch(`/api/anchor?n=${n}`); if (!r.ok) return;
  const j = await r.json();
  save(`agros-seal-${n}.txt`, new Blob([j.text]));
  save(`agros-seal-${n}.txt.ots`, new Blob([Uint8Array.from(atob(j.ots), (c) => c.charCodeAt(0))]));
}

/** The account's own entries in the office log, each proved in this browser to sit under a root written to Bitcoin. */
export function SealCard() {
  const { T, L, s } = useStore();
  const { mode, me } = useAccounts();
  const [st, setSt] = useState({ entries: null });
  const [busy, setBusy] = useState(false);
  const load = useCallback(async () => {
    try { const r = await fetch('/api/anchor?mine=1', { credentials: 'same-origin', cache: 'no-store' }); setSt(r.ok ? await r.json() : { entries: null, off: true }); } catch { setSt({ entries: null, off: true }); }
  }, []);
  useEffect(() => { if (mode === 'live') load(); }, [mode, load, me?.status, me?.land?.at]);
  if (mode !== 'live' || st.off) return null;
  const sealNow = async () => { setBusy(true); try { await fetch('/api/anchor?op=tick', { cache: 'no-store' }); await load(); } finally { setBusy(false); } };
  const loose = st.entries?.some((e) => !e.seal);
  return (
    <Card className="p-5">
      <div className="flex flex-wrap items-center justify-between gap-2"><h2 className="flex items-center gap-2 text-[19px] font-bold"><Link2 size={19} className="text-primary-700" />{T('ব্লকচেইনে সিল করা হিসাব', 'Record sealed on a blockchain')}</h2><Tags list={['RULE']} /></div>
      <p className="mt-1.5 max-w-2xl text-[14.5px] leading-7 text-ink/80">{T('আপনার অ্যাকাউন্টে যা যা হয়েছে তার তালিকা। প্রতিদিন পুরো লগের একটি আঙুলের ছাপ বিটকয়েনে লেখা হয়, তাই পরে কেউ, আমরাও, চুপচাপ তা বদলাতে পারি না। আপনার নাম বা নম্বর সেখানে যায় না।', 'Everything that has happened to your account. Once a day a fingerprint of the whole log is written to Bitcoin, so nobody, us included, can quietly change it later. Your name and numbers never go there.')}</p>
      {!st.entries ? <p className="mt-3 text-muted">{T('দেখা হচ্ছে…', 'Loading…')}</p> : (
        <ul className="mt-3 divide-y divide-border">
          {st.entries.map((e) => {
            const good = e.seal ? checkProof(e, e.path, e.seal) : null;
            const [Icon, tone, text] = good === false ? [ShieldAlert, 'text-red-700', T('মেলেনি! অফিসকে জানান', 'Does not match! Tell the office')]
              : !e.seal ? [Hourglass, 'text-amber-700', T('পরের সিলের অপেক্ষায়', 'Waiting for the next seal')]
                : e.seal.state === 'bitcoin' ? [ShieldCheck, 'text-emerald-700', T(`বিটকয়েন ব্লক ${num(e.seal.height, 'bn')}`, `Bitcoin block ${e.seal.height}`)]
                  : [Hourglass, 'text-sky-700', T('সিল হয়েছে, বিটকয়েনে উঠছে (কয়েক ঘণ্টা)', 'Sealed, on its way into Bitcoin (a few hours)')];
            return (
              <li key={e.seq} className="flex flex-wrap items-center gap-x-4 gap-y-1 py-2.5 text-[15px]">
                <span className="min-w-0 flex-1 basis-48"><b>{L(ACTION[e.action] ?? { bn: e.action, en: e.action })}</b><span className="block text-[13.5px] text-muted">{when(e.at ?? e.created_at, s.lang)}</span></span>
                <span className={`inline-flex items-center gap-1.5 text-[14px] font-semibold ${tone}`}><Icon size={16} />{e.seal?.blockUrl ? <a href={e.seal.blockUrl} target="_blank" rel="noopener noreferrer" className="underline">{text}</a> : text}</span>
                {e.seal && e.seal.state !== 'new' && <button type="button" onClick={() => saveProof(e.seal.n)} className="inline-flex min-h-9 items-center gap-1.5 text-[13.5px] font-bold text-primary-800 underline"><Download size={14} />{T('প্রমাণ নামান', 'Get the proof')}</button>}
              </li>
            );
          })}
        </ul>
      )}
      {loose && <Button variant="secondary" className="mt-3" loading={busy} onClick={sealNow}>{T('এখনই সিল করুন', 'Seal it now')}</Button>}
      <p className="mt-3 text-[13px] leading-5 text-muted">{T('প্রমাণ ফাইল দুটি opentimestamps.org-এ দিলে যে কেউ নিজে যাচাই করতে পারবে। সিল বলে লেখা বদলায়নি; লেখা সত্য কি না তা বলে না।', 'Anyone can check the two proof files at opentimestamps.org. A seal says the record was not changed; it does not say the record is true.')}</p>
    </Card>
  );
}

/** The newest seals of the whole log, for the office and for anyone at /verify. No account is named. */
export function LogCard() {
  const { T, s } = useStore();
  const [d, setD] = useState(null);
  useEffect(() => { let off = false; fetch('/api/anchor', { cache: 'no-store' }).then((r) => (r.ok ? r.json() : null)).then((j) => { if (!off) setD(j); }).catch(() => {}); return () => { off = true; }; }, []);
  if (!d?.live) return null;
  return (
    <Card className="p-5">
      <h2 className="flex items-center gap-2 text-[19px] font-bold"><Link2 size={19} className="text-primary-700" />{T('পুরো লগের ব্লকচেইন সিল', 'Blockchain seals of the whole log')}</h2>
      <p className="mt-1.5 text-[14.5px] leading-7 text-ink/80">{T(`প্রতিটি অ্যাকাউন্ট, সিদ্ধান্ত ও চুক্তির হিসাব একটির সঙ্গে আরেকটি গাঁথা, আর তার আঙুলের ছাপ বিটকয়েনে যায়। পরের সিলের অপেক্ষায় ${num(d.waiting, 'bn')}টি।`, `Every account, decision and agreement is chained to the one before, and the fingerprint goes to Bitcoin. ${d.waiting} waiting for the next seal.`)}</p>
      {d.anchors.length > 0 && <ul className="mt-2 divide-y divide-border">{d.anchors.slice(0, 5).map((a) => (
        <li key={a.n} className="flex flex-wrap items-center gap-x-4 gap-y-1 py-2.5 text-[14.5px]">
          <span className="min-w-0 flex-1 basis-52"><b>{T(`সিল ${num(a.n, 'bn')}: ${num(a.count, 'bn')}টি লেখা`, `Seal ${a.n}: ${a.count} entries`)}</b><span className="block truncate font-mono text-[12.5px] text-muted">{a.root}</span></span>
          {a.blockUrl ? <a href={a.blockUrl} target="_blank" rel="noopener noreferrer" className="font-bold text-emerald-800 underline">{T(`বিটকয়েন ব্লক ${num(a.height, 'bn')}`, `Bitcoin block ${a.height}`)}</a> : <span className="font-semibold text-sky-700">{T('বিটকয়েনে উঠছে', 'On its way into Bitcoin')}</span>}
          {a.state !== 'new' && <button type="button" onClick={() => saveProof(a.n)} className="inline-flex min-h-9 items-center gap-1.5 text-[13.5px] font-bold text-primary-800 underline"><Download size={14} />{T('প্রমাণ নামান', 'Get the proof')}</button>}
        </li>))}</ul>}
      <p className="mt-2 text-[13px] text-muted">{when(d.anchors[0]?.at, s.lang)}</p>
    </Card>
  );
}
