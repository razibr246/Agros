// Ask and answer between accounts (engine/connect.js, api/_connect.js): a farmer asks a truck driver, a cold store, a
// shop, a buyer, a bank or the office; they answer with a price or a yes; both write to each other. Real accounts only.
import { useCallback, useEffect, useRef, useState, lazy, Suspense } from 'react';
import { Truck, Snowflake, Wheat, Store, Landmark, LifeBuoy, PenLine, ChevronRight, ChevronLeft, Phone, Send, MapPin, MessagesSquare } from 'lucide-react';
import { Card, Button, Input, Select, Textarea, Note, Tags } from '../ui';
import { useStore } from '../../store';
import { useAccounts } from '../../accounts/AccountsProvider';
import { KINDS, FIELDS, kindsFor, receivers, statusOf, nextAsk } from '../../engine/connect';
import { SELL_KINDS, ROLES } from '../../engine/accounts';
import { upazilaName } from '../../engine/upazilaIds';
import { num, todayDhaka, iso } from '../../engine/dates';
import { useInbox } from '../../accounts/InboxProvider';
import { FieldErr } from './roleUi';
import { when, dayText } from './AccountSections';

const RealTrip = lazy(() => import('../truck/RealTrip')); // the live map of an agreed truck trip

const ICON = { truck: Truck, storage: Snowflake, crop: Wheat, supply: Store, loan: Landmark, help: LifeBuoy, notice: PenLine };
const TONE = { sent: 'bg-amber-100 text-amber-900', offered: 'bg-paddy-300 text-primary-950', accepted: 'bg-emerald-100 text-emerald-900', done: 'bg-primary-100 text-primary-900', declined: 'bg-slate-200 text-slate-800', cancelled: 'bg-slate-200 text-slate-800' };
const DOWN = { bn: 'সার্ভার সাড়া দেয়নি। আবার চেষ্টা করুন।', en: 'The server did not answer. Try again.' };
async function api(path, body) {
  try {
    const r = await fetch(`/api/connect${path}`, body ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, credentials: 'same-origin', body: JSON.stringify(body) } : { credentials: 'same-origin', cache: 'no-store' });
    const j = await r.json().catch(() => ({}));
    return { ...j, ok: r.ok, error: r.ok ? null : j.error ?? DOWN };
  } catch { return { ok: false, error: DOWN }; }
}

/** `start`: { kind, details } opens a new request already filled in (from an agreed sale, for example). */
export default function ConnectPanel({ me, start }) {
  const { T, L, s } = useStore();
  const { mode } = useAccounts();
  const { reload } = useInbox();
  const [list, setList] = useState(null);
  const [err, setErr] = useState(null);
  const [view, setView] = useState(start?.kind && kindsFor(me.role).includes(start.kind) ? { at: 'ask', ...start } : { at: 'list' }); // list | ask {kind, details} | thread {id}
  const load = useCallback(async () => { const r = await api(''); if (r.ok) { setList(r.requests); setErr(null); reload(); } else setErr(r.error); }, [reload]);
  useEffect(() => {
    if (mode !== 'live') return undefined;
    load();
    // New answers arrive while the page is open and in front.
    const t = setInterval(() => { if (document.visibilityState === 'visible') load(); }, 15000);
    return () => clearInterval(t);
  }, [mode, load]);
  if (mode !== 'live') return null;
  const kinds = kindsFor(me.role);
  const unread = (list ?? []).filter((r) => r.fresh).length;
  return (
    <Card className="p-5" id="connect">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 text-[19px] font-bold"><MessagesSquare size={20} className="text-primary-700" />{T('অনুরোধ ও বার্তা', 'Requests and messages')}{unread > 0 && <span className="rounded-full bg-coral-500 px-2 text-[13px] text-white">{num(unread, s.lang)}</span>}</h2>
        <Tags list={['OWN']} />
      </div>
      {view.at === 'thread' ? <Thread id={view.id} me={me} onAsk={(a) => setView({ at: 'ask', ...a })} onBack={() => { setView({ at: 'list' }); load(); }} /> : view.at === 'ask' ? <Ask key={view.kind} kind={view.kind} details={view.details} me={me} onBack={() => setView({ at: 'list' })} onSent={(id) => { load(); setView({ at: 'thread', id }); }} /> : (
        <>
          {kinds.length > 0 && (
            <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-3">
              {kinds.map((k) => { const Icon = ICON[k]; return <button key={k} type="button" onClick={() => setView({ at: 'ask', kind: k })} className="flex min-h-[64px] items-center gap-2.5 rounded-xl border-2 border-border bg-white px-3 py-2 text-left text-[14.5px] font-bold leading-snug hover:border-primary-400 hover:bg-primary-50"><Icon size={22} className="shrink-0 text-primary-700" />{L(KINDS[k])}</button>; })}
            </div>
          )}
          {err && <Note tone="warn" className="mt-3">{L(err)}</Note>}
          {list && (list.length === 0 ? <p className="mt-4 text-[14.5px] leading-7 text-muted">{kinds.length > 1 ? T('এখনো কোনো অনুরোধ নেই। উপরে যা দরকার তা চাপুন।', 'No requests yet. Tap what you need above.') : T('এখনো কোনো অনুরোধ আসেনি। কেউ পাঠালে এখানে দেখবেন।', 'No requests yet. They appear here when someone sends one.')}</p> : (
            <ul className="mt-4 divide-y divide-border">
              {list.map((r) => {
                const Icon = ICON[r.kind];
                return (
                  <li key={r.id}><button type="button" onClick={() => setView({ at: 'thread', id: r.id })} className="flex w-full items-center gap-3 rounded-lg py-3 text-left hover:bg-primary-50">
                    <Icon size={22} className="shrink-0 text-primary-700" />
                    <span className="min-w-0 flex-1"><span className="block truncate text-[15.5px] font-bold">{r.other?.business ?? r.other?.name ?? T('অ্যাকাউন্ট বন্ধ', 'Account closed')}</span><span className="block truncate text-[14px] text-muted">{[r.details.goods, r.details.weightKg && T(`${num(r.details.weightKg, 'bn')} কেজি`, `${num(r.details.weightKg, 'en')} kg`), r.details.text, r.details.amountBdt && `৳${num(r.details.amountBdt, s.lang)}`].filter(Boolean).join(', ')}</span></span>
                    {r.fresh && <span className="shrink-0 rounded-full bg-coral-500 px-2 py-0.5 text-[13px] font-bold text-white">{r.unread > 0 ? T(`${num(r.unread, 'bn')} বার্তা`, `${r.unread} new`) : T('নতুন', 'New')}</span>}
                    <span className={`shrink-0 rounded-full px-2.5 py-0.5 text-[13px] font-bold ${TONE[r.status]}`}>{L(statusOf(r))}</span>
                    <ChevronRight size={18} className="shrink-0 text-primary-600" />
                  </button></li>
                );
              })}
            </ul>
          ))}
        </>
      )}
    </Card>
  );
}

const Back = ({ onBack }) => { const { T } = useStore(); return <button type="button" onClick={onBack} className="mt-3 inline-flex min-h-10 items-center gap-1 text-[14.5px] font-semibold text-primary-800"><ChevronLeft size={17} />{T('সব অনুরোধ', 'All requests')}</button>; };

function Ask({ kind, details, me, onBack, onSent }) {
  const { T, L, s } = useStore();
  const k = KINDS[kind];
  const roles = receivers(kind);
  const [role, setRole] = useState(roles[0]);
  const [q, setQ] = useState('');
  const [people, setPeople] = useState(null);
  const [to, setTo] = useState(null);
  const [f, setF] = useState(details ?? {});
  const [errs, setErrs] = useState({});
  const [fail, setFail] = useState(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => { let off = false; const t = setTimeout(() => api(`?op=find&role=${role}&q=${encodeURIComponent(q.trim())}`).then((r) => { if (off) return; if (r.ok) { setPeople(r.people); setTo(r.people.length === 1 ? r.people[0].id : null); } else { setPeople([]); setFail(L(r.error)); } }), q ? 300 : 0); return () => { off = true; clearTimeout(t); }; }, [role, q]); // eslint-disable-line react-hooks/exhaustive-deps
  const send = async (e) => {
    e.preventDefault(); setBusy(true); setFail(null);
    const r = await api('', { op: 'send', toId: to, kind, details: f });
    setBusy(false);
    if (r.ok) onSent(r.request.id); else { setErrs(r.fields ?? {}); setFail(L(r.error)); }
  };
  return (
    <>
      <Back onBack={onBack} />
      <h3 className="mt-1 text-[22px] font-bold">{L(k)}</h3>
      {roles.length > 1 && (
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          <label><span className="mb-1 block text-[15px] font-semibold">{T('কোন ধরনের অ্যাকাউন্ট', 'Kind of account')}</span><Select value={role} onChange={(e) => { setRole(e.target.value); setPeople(null); setTo(null); }} className="!h-12 w-full">{roles.map((x) => <option key={x} value={x}>{L(ROLES[x])}</option>)}</Select></label>
          <label><span className="mb-1 block text-[15px] font-semibold">{T('নাম দিয়ে খুঁজুন', 'Search by name')}</span><Input type="search" value={q} onChange={(e) => setQ(e.target.value)} className="!h-12" /></label>
        </div>
      )}
      {!people ? <p className="mt-3 text-muted">{T('খোঁজা হচ্ছে…', 'Looking…')}</p> : people.length === 0 ? (
        <Note className="mt-3">{fail ?? (roles.length > 1 ? T('আপনার উপজেলায় এমন চালু অ্যাকাউন্ট পাওয়া যায়নি।', 'No open account like this was found in your upazila.') : null) ?? T('এই কাজের কোনো যাচাই করা অ্যাকাউন্ট এখনো নেই। কেউ যোগ দিলে এখানে দেখা যাবে। জরুরি হলে কৃষি কল সেন্টারে ফোন করুন: ১৬১২৩।', 'There is no checked account for this yet. They appear here as people join. If it is urgent, call the Krishi Call Centre: 16123.')}</Note>
      ) : (
        <form onSubmit={send} className="mt-3 space-y-4">
          <fieldset>
            <legend className="mb-1.5 text-[15px] font-semibold">{T('কাকে পাঠাবেন?', 'Who to?')}</legend>
            <div className="max-h-72 space-y-2 overflow-y-auto pr-1">
              {people.map((p) => (
                <label key={p.id} className={`flex cursor-pointer items-center gap-3 rounded-xl border-2 p-3 has-[:focus-visible]:ring-4 has-[:focus-visible]:ring-primary-500/25 ${to === p.id ? 'border-primary-700 bg-primary-50' : 'border-border bg-white'}`}>
                  <input type="radio" name="to" checked={to === p.id} onChange={() => setTo(p.id)} className="h-4 w-4 shrink-0 accent-primary-700" />
                  <span className="min-w-0 flex-1"><span className="block text-[15.5px] font-bold">{p.business ?? p.name}{p.sample && <span className="ml-2 rounded bg-amber-300 px-1.5 text-[11.5px]">DEMO</span>}</span>
                    <span className="flex flex-wrap items-center gap-x-3 text-[14px] text-muted"><span className="inline-flex items-center gap-1"><MapPin size={13} />{[p.union, upazilaName(p.upazila, s.lang)].filter(Boolean).join(', ')}</span>{p.capacityT && <span>{T(`${num(p.capacityT, 'bn')} টন`, `${p.capacityT} tonnes`)}</span>}{p.sells && <span>{p.sells.split(',').map((x) => L(SELL_KINDS[x] ?? { bn: x, en: x })).join(', ')}</span>}</span></span>
                  {p.upazila === me.upazila && <span className="shrink-0 text-[13px] font-bold text-emerald-800">{T('একই উপজেলা', 'Same upazila')}</span>}
                </label>
              ))}
            </div>
          </fieldset>
          <div className="grid gap-4 sm:grid-cols-2">
            {k.fields.map((x) => {
              const F = FIELDS[x], set = (e) => { setF((o) => ({ ...o, [x]: e.target.value })); setErrs((o) => ({ ...o, [x]: undefined })); };
              return (
                <label key={x} className={F.type === 'long' ? 'sm:col-span-2' : ''}><span className="mb-1 block text-[15px] font-semibold">{L((x === 'text' && k.ask) || F)}</span>
                  {F.type === 'long' ? <Textarea value={f[x] ?? ''} onChange={set} rows={4} maxLength={500} /> : <Input value={f[x] ?? ''} onChange={set} type={F.type === 'date' ? 'date' : 'text'} min={F.type === 'date' ? iso(todayDhaka()) : undefined} inputMode={F.type === 'number' ? 'numeric' : undefined} className="!h-12" />}
                  <FieldErr>{errs[x] && T('এটি ঠিক করে লিখুন', 'Please correct this')}</FieldErr>
                </label>
              );
            })}
          </div>
          {fail && <Note tone="warn">{fail}</Note>}
          <Button type="submit" loading={busy} disabled={!to} className="!h-12 w-full sm:w-auto"><Send size={17} />{kind === 'notice' ? T('পাঠিয়ে দিন', 'Send') : T('অনুরোধ পাঠান', 'Send the request')}</Button>
          <p className="text-[13.5px] leading-6 text-muted">{T('দুজনে রাজি হলে তবেই একে অন্যের ফোন নম্বর দেখবেন। Agros এখানে টাকা নেয় না, পাঠায়ও না।', 'You see each other’s phone number only once you both agree. Agros takes and sends no money here.')}</p>
        </form>
      )}
    </>
  );
}

function Thread({ id, me, onAsk, onBack }) {
  const { T, L, s } = useStore();
  const [d, setD] = useState(null);
  const [err, setErr] = useState(null);
  const [text, setText] = useState('');
  const [price, setPrice] = useState('');
  const [busy, setBusy] = useState(false);
  const end = useRef(null);
  const load = useCallback(async () => { const r = await api(`?op=thread&id=${id}`); if (r.ok) setD(r); else setErr(r.error); }, [id]);
  useEffect(() => { load(); const t = setInterval(() => { if (document.visibilityState === 'visible') load(); }, 5000); return () => clearInterval(t); }, [load]);
  const count = d?.messages.length ?? 0;
  useEffect(() => { if (count) end.current?.scrollIntoView({ block: 'nearest' }); }, [count]);
  if (!d) return <><Back onBack={onBack} />{err ? <Note tone="warn">{L(err)}</Note> : <p className="text-muted">{T('দেখা হচ্ছে…', 'Loading…')}</p>}</>;
  const r = d.request, next = nextAsk(r, me.role);
  const act = async (action, more = {}) => { setBusy(true); setErr(null); const x = await api('', { op: 'answer', id, action, seenPrice: r.priceBdt, ...more }); setBusy(false); if (!x.ok) setErr(x.error); setPrice(''); load(); };
  const write = async (e) => { e.preventDefault(); if (!text.trim()) return; setBusy(true); setErr(null); const x = await api('', { op: 'write', id, text }); setBusy(false); if (x.ok) setText(''); else setErr(x.error); load(); };
  const SAY = { accept: r.kind === 'notice' ? T('পড়েছি, বুঝেছি', 'Read and understood') : T('রাজি', 'Agree'), decline: T('রাজি নই', 'Decline'), cancel: T('বাতিল করুন', 'Cancel it'), done: T('কাজ শেষ হয়েছে', 'The work is done') };
  return (
    <>
      <Back onBack={onBack} />
      <div className="mt-1 flex flex-wrap items-center justify-between gap-2"><h3 className="text-[21px] font-bold">{r.other?.business ?? r.other?.name}</h3><span className={`rounded-full px-3 py-1 text-[14px] font-bold ${TONE[r.status]}`}>{L(statusOf(r))}</span></div>
      <p className="text-[14.5px] text-muted">{L(KINDS[r.kind])}, {when(r.createdAt, s.lang)}</p>
      <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-2 text-[15px] sm:grid-cols-3">{Object.entries(r.details).map(([k, v]) => <div key={k} className={k === 'text' ? 'col-span-full' : ''}><dt className="text-[13.5px] text-muted">{L((k === 'text' && KINDS[r.kind].ask) || FIELDS[k])}</dt><dd className="break-words font-semibold">{k === 'date' ? dayText(v, s.lang) : typeof v === 'number' ? num(v, s.lang) : v}</dd></div>)}{r.priceBdt && <div><dt className="text-[13.5px] text-muted">{L(KINDS[r.kind].price)}</dt><dd className="text-[19px] font-bold text-primary-800">৳{num(r.priceBdt, s.lang)}</dd></div>}</dl>
      {r.otherPhone && <a href={`tel:${r.otherPhone}`} className="mt-3 inline-flex min-h-12 items-center gap-2 rounded-xl bg-primary-700 px-5 text-[16px] font-bold text-white hover:bg-primary-800"><Phone size={18} />{T('ফোন করুন', 'Call')} {r.otherPhone}</a>}
      {r.kind === 'truck' && r.status === 'accepted' && <Suspense fallback={null}><RealTrip request={r} /></Suspense>}
      {next && <div className="mt-4 flex flex-wrap items-center gap-3 rounded-xl bg-primary-50 p-3.5"><p className="min-w-[180px] flex-1 text-[15px] font-semibold">{T('এবার মাল নেওয়ার ট্রাক লাগবে?', 'Need a truck to move it?')}</p><Button onClick={() => onAsk(next)}><Truck size={18} />{T('ট্রাক চাই', 'Ask for a truck')}</Button></div>}
      {r.actions.length > 0 && (
        <div className="mt-4 flex flex-wrap items-end gap-2 border-t border-border pt-4">
          {r.actions.includes('offer') && <form onSubmit={(e) => { e.preventDefault(); act('offer', { priceBdt: price }); }} className="flex items-end gap-2"><label><span className="mb-1 block text-[14px] font-semibold">{L(KINDS[r.kind].price)}</span><Input value={price} onChange={(e) => setPrice(e.target.value)} inputMode="numeric" className="!h-11 w-32" /></label><Button type="submit" disabled={busy || !price}>{r.status === 'offered' ? T('নতুন দর দিন', 'New price') : T('দর পাঠান', 'Send the price')}</Button></form>}
          {['accept', 'done', 'decline', 'cancel'].filter((a) => r.actions.includes(a) && !(r.kind === 'notice' && a === 'decline')).map((a) => <Button key={a} variant={['accept', 'done'].includes(a) ? 'primary' : 'secondary'} disabled={busy} onClick={() => act(a)}>{a === 'accept' && r.priceBdt ? T(`৳${num(r.priceBdt, 'bn')}-এ রাজি`, `Agree to ৳${num(r.priceBdt, 'en')}`) : SAY[a]}</Button>)}
        </div>
      )}
      {err && <Note tone="warn" className="mt-3">{L(err)}</Note>}
      <ul className="mt-4 max-h-80 space-y-2 overflow-y-auto rounded-xl bg-paper p-3 ring-1 ring-border" aria-label={T('বার্তা', 'Messages')}>
        {count === 0 && <li className="py-3 text-center text-[14.5px] text-muted">{T('এখনো কোনো বার্তা নেই', 'No messages yet')}</li>}
        {d.messages.map((m, i) => <li key={`${m.at}-${i}`} className={`flex ${m.mine ? 'justify-end' : ''}`}><span className={`max-w-[82%] whitespace-pre-wrap break-words rounded-2xl px-3.5 py-2 text-[15px] leading-6 ${m.mine ? 'bg-primary-700 text-white' : 'bg-white ring-1 ring-border'}`}>{m.text}<span className={`block text-[12px] ${m.mine ? 'text-white/70' : 'text-muted'}`}>{when(m.at, s.lang)}</span></span></li>)}
        <li ref={end} />
      </ul>
      {r.canWrite && <form onSubmit={write} className="mt-3 flex gap-2"><Input value={text} onChange={(e) => setText(e.target.value)} maxLength={500} placeholder={T('বার্তা লিখুন', 'Write a message')} aria-label={T('বার্তা', 'Message')} className="!h-12" /><Button type="submit" disabled={busy || !text.trim()} aria-label={T('পাঠান', 'Send')} className="!h-12"><Send size={18} /></Button></form>}
    </>
  );
}
