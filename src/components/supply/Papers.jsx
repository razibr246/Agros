// Papers a cold store owner or a truck driver gives, and the upazila office's check of them. The list of papers and why
// each is asked for is data/support/verification_docs.js; the rules are engine/verification.js. A photo never leaves
// the phone: only its SHA-256 is kept, so the office can later see the same picture was shown.
import { useState } from 'react';
import { FileCheck2, Upload, CheckCircle2, XCircle, Clock3, AlertTriangle, ExternalLink, ShieldCheck } from 'lucide-react';
import { useStore } from '../../store';
import { Card, Button, Input, Tags, ProgressBar } from '../ui';
import { docsFor, paperStatus, STATUS_WORD, canOperate, paperQueue, docOf } from '../../engine/verification';
import { SOURCES, CHECKED } from '../../data/support/verification_docs';
import { useSupply } from '../../supply/SupplyProvider';
import { useFmt } from '../../supply/useFmt';

const TONE = {
  missing: 'bg-black/[.04] text-muted', submitted: 'bg-sky-50 text-sky-800 ring-sky-200', verified: 'bg-emerald-50 text-emerald-800 ring-emerald-200',
  expiring: 'bg-amber-50 text-amber-900 ring-amber-200', expired: 'bg-red-50 text-red-800 ring-red-200', rejected: 'bg-red-50 text-red-800 ring-red-200',
};
const ICON = { missing: FileCheck2, submitted: Clock3, verified: CheckCircle2, expiring: AlertTriangle, expired: XCircle, rejected: XCircle };
const ERR = {
  nid: { bn: 'এনআইডি ১০, ১৩ বা ১৭ অঙ্কের হয়', en: 'An NID has 10, 13 or 17 digits' },
  format: { bn: 'নম্বরটি ঠিক লেখা হয়নি', en: 'The number is not in a known form' },
  date: { bn: 'মেয়াদ শেষের তারিখ দিন', en: 'Give the end date' },
  past: { bn: 'মেয়াদ ইতিমধ্যে শেষ', en: 'It has already ended' },
  missing: { bn: 'কাগজের ছবি দিন', en: 'Add a photo of the paper' },
  hash: { bn: 'ছবি পড়া যায়নি', en: 'The photo could not be read' },
};

async function sha256File(file) {
  const buf = await file.arrayBuffer();
  const h = await crypto.subtle.digest('SHA-256', buf);
  return [...new Uint8Array(h)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

export function StatusChip({ status }) {
  const { L } = useStore();
  const Icon = ICON[status] ?? FileCheck2;
  return <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[12px] font-semibold ring-1 ring-transparent ${TONE[status] ?? TONE.missing}`}><Icon size={13} />{L(STATUS_WORD[status] ?? STATUS_WORD.missing)}</span>;
}

// How far along the papers are; used on desks and the officer's queue.
export function PaperMeter({ role, papers }) {
  const { T } = useStore();
  const f = useFmt();
  const c = canOperate(role, papers);
  return (
    <div>
      <div className="flex items-center justify-between text-[13px] font-semibold"><span>{c.ok ? T('সব কাগজ যাচাই হয়েছে', 'Every paper checked') : T('কাগজ যাচাই', 'Papers checked')}</span><span className="tabular">{f.n(c.done)}/{f.n(c.total)}</span></div>
      <ProgressBar value={(c.done / Math.max(1, c.total)) * 100} className="mt-1.5" color={c.ok ? 'bg-emerald-500' : 'bg-amber-500'} />
    </div>
  );
}

// The owner's / driver's list: each paper, why it is asked for, its state, and a form to give or replace it.
export function PaperForm({ accountId, role, papers = {}, readOnly = false }) {
  const { T, L } = useStore();
  const sup = useSupply();
  const f = useFmt();
  const [open, setOpen] = useState(null);
  const [form, setForm] = useState({});
  const [errs, setErrs] = useState({});
  const [busy, setBusy] = useState(false);
  const list = docsFor(role);
  const begin = (id) => { setOpen(open === id ? null : id); setForm({ number: '', expiresOn: '', photoHash: null, photoName: '' }); setErrs({}); };
  const pick = async (file) => { if (!file) return; setBusy(true); try { const h = await sha256File(file); setForm((x) => ({ ...x, photoHash: h, photoName: file.name })); } finally { setBusy(false); } };
  const send = (d) => {
    const r = sup.givePaper(accountId, role, d.id, { number: form.number, expiresOn: form.expiresOn, photoHash: form.photoHash });
    if (r.ok) { setOpen(null); return; }
    const fields = Object.fromEntries(String(r.message).split(',').map((k) => [k, true]));
    setErrs(fields);
  };
  return (
    <Card className="p-4 sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h3 className="flex items-center gap-2 text-[17px] font-bold"><ShieldCheck size={19} className="text-primary-700" />{T('যাচাইয়ের কাগজ', 'Papers for the check')}</h3>
          <p className="mt-0.5 text-[13px] text-muted">{T(`অফিস যা দেখে যাচাই করে। ছবি ফোনেই থাকে, শুধু তার হ্যাশ যায়। তালিকা যাচাই: ${f.date(CHECKED)}`, `What the office checks. The photo stays on the phone; only its hash goes. List checked: ${f.date(CHECKED)}`)}</p>
        </div>
        <Tags list={['RULE', 'OWN']} />
      </div>
      <div className="mt-3"><PaperMeter role={role} papers={papers} /></div>
      <ul className="mt-4 divide-y divide-border/70">
        {list.map((d) => {
          const p = papers[d.id];
          const st = paperStatus(p);
          const src = SOURCES[d.source];
          return (
            <li key={d.id} className="py-3">
              <div className="flex flex-wrap items-center gap-2">
                <span className="min-w-0 flex-1 text-[15px] font-semibold">{L(d)}{d.basis === 'law' ? <span className="ml-1.5 rounded bg-primary-50 px-1.5 py-0.5 text-[11px] font-bold text-primary-800">{T('আইনে', 'by law')}</span> : <span className="ml-1.5 rounded bg-black/[.04] px-1.5 py-0.5 text-[11px] font-bold text-muted">{T('অ্যাগ্রোসের নিয়ম', 'Agros rule')}</span>}</span>
                <StatusChip status={st} />
                {!readOnly && <Button variant="ghost" className="!h-8 !px-3 text-[13px]" onClick={() => begin(d.id)}>{p ? T('বদলান', 'Replace') : T('দিন', 'Give')}</Button>}
              </div>
              {d.help && <p className="mt-1 text-[13px] text-muted">{L(d.help)}</p>}
              {p && <p className="mt-1 text-[12.5px] text-muted tabular">{p.number && <>{T('নম্বর', 'No.')} {p.number} · </>}{p.expiresOn && <>{T('মেয়াদ', 'Ends')} {f.date(p.expiresOn)} · </>}{p.photoHash && <>SHA-256 {p.photoHash.slice(0, 10)}…</>}{p.state === 'rejected' && p.note && <span className="text-red-700"> · {p.note}</span>}</p>}
              {src && <a href={src.url} target="_blank" rel="noreferrer" className="mt-1 inline-flex items-center gap-1 text-[12px] font-semibold text-primary-800 underline-offset-2 hover:underline">{L(src.title)}<ExternalLink size={11} /></a>}
              {open === d.id && (
                <div className="mt-3 grid gap-2.5 rounded-xl bg-primary-50/50 p-3 ring-1 ring-primary-100 sm:grid-cols-3">
                  {(d.nid || d.number) && <label className="text-[13px] font-semibold">{d.nid ? T('এনআইডি নম্বর', 'NID number') : T('নম্বর', 'Number')}<Input value={form.number} onChange={(e) => setForm({ ...form, number: e.target.value })} inputMode={d.nid ? 'numeric' : 'text'} />{errs.number && <span className="text-[12px] text-red-700">{L(ERR[d.nid ? 'nid' : 'format'])}</span>}</label>}
                  {d.expires && <label className="text-[13px] font-semibold">{T('মেয়াদ শেষ', 'Ends on')}<Input type="date" value={form.expiresOn} onChange={(e) => setForm({ ...form, expiresOn: e.target.value })} />{errs.expiresOn && <span className="text-[12px] text-red-700">{L(ERR.date)}</span>}</label>}
                  {d.photo && <label className="text-[13px] font-semibold">{T('ছবি (শুধু হ্যাশ যায়)', 'Photo (only its hash goes)')}<span className="mt-0.5 flex h-11 cursor-pointer items-center gap-2 rounded-xl border border-dashed border-primary-300 bg-white px-3 text-[13px] text-primary-800"><Upload size={15} />{busy ? T('পড়া হচ্ছে…', 'Reading…') : form.photoName || T('ছবি বাছুন', 'Choose a photo')}<input type="file" accept="image/*,application/pdf" capture="environment" className="sr-only" onChange={(e) => pick(e.target.files?.[0])} /></span>{errs.photo && <span className="text-[12px] text-red-700">{L(ERR.missing)}</span>}</label>}
                  <div className="flex items-end gap-2 sm:col-span-3"><Button onClick={() => send(d)} disabled={busy}>{T('অফিসে পাঠান', 'Send to the office')}</Button><Button variant="ghost" onClick={() => setOpen(null)}>{T('থাক', 'Cancel')}</Button></div>
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </Card>
  );
}

// The office's queue: every paper waiting, with yes / send back (a reason is needed to send back).
export function PaperReview({ officerId, upazilaName }) {
  const { T, L } = useStore();
  const sup = useSupply();
  const f = useFmt();
  const q = paperQueue(sup.st.papers);
  const [why, setWhy] = useState({});
  const owner = (accountId) => sup.stores.find((s) => s.accountId === accountId) ?? sup.drivers.find((d) => d.accountId === accountId);
  return (
    <Card className="p-4 sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h3 className="flex items-center gap-2 text-[17px] font-bold"><ShieldCheck size={19} className="text-primary-700" />{T('কাগজ যাচাইয়ের সারি', 'Papers waiting for a check')}</h3>
          <p className="mt-0.5 text-[13px] text-muted">{T(`${upazilaName ?? ''} অফিস কাগজ দেখে হ্যাঁ বা ফেরত দেয়। এর মানে DAM বা BRTA নিশ্চিত করেছে এমন নয়।`, `The ${upazilaName ?? ''} office looks at each paper and says yes or sends it back. That does not mean DAM or BRTA confirmed it.`)}</p>
        </div>
        <Tags list={['OWN', 'RULE']} />
      </div>
      {!q.length ? <p className="mt-4 rounded-xl bg-black/[.03] p-4 text-center text-[14px] text-muted">{T('এখন কোনো কাগজ অপেক্ষায় নেই।', 'No paper is waiting now.')}</p> : (
        <ul className="mt-3 space-y-2.5">
          {q.map((x) => {
            const p = sup.st.papers[x.accountId].papers[x.docId];
            const d = docOf(x.role, x.docId);
            const o = owner(x.accountId);
            const k = `${x.accountId}:${x.docId}`;
            return (
              <li key={k} className="rounded-xl bg-white p-3 ring-1 ring-border">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="min-w-0 flex-1"><span className="block text-[14.5px] font-bold">{L(d)}</span><span className="block text-[12.5px] text-muted">{o ? L(o.name) : x.accountId} · {x.role === 'driver' ? T('ট্রাক চালক', 'Truck driver') : T('হিমাগার', 'Cold store')} · {f.ago(x.submittedAt)}</span></span>
                  <StatusChip status="submitted" />
                </div>
                <p className="mt-1 text-[12.5px] text-muted tabular">{p.number && <>{T('নম্বর', 'No.')} {p.number} · </>}{p.expiresOn && <>{T('মেয়াদ', 'Ends')} {f.date(p.expiresOn)} · </>}{p.photoHash ? <>SHA-256 {p.photoHash.slice(0, 12)}…</> : T('ছবি নেই', 'no photo')}</p>
                <div className="mt-2 flex flex-wrap items-center gap-2">
                  <Button className="!h-9 !px-3 text-[13px]" onClick={() => sup.checkPaper(x.accountId, x.docId, 'verify', officerId)}><CheckCircle2 size={15} />{T('দেখেছি, ঠিক আছে', 'Seen, correct')}</Button>
                  <Input className="!h-9 max-w-xs text-[13px]" placeholder={T('ফেরতের কারণ', 'Why it goes back')} value={why[k] ?? ''} onChange={(e) => setWhy({ ...why, [k]: e.target.value })} />
                  <Button variant="ghost" className="!h-9 !px-3 text-[13px]" onClick={() => sup.checkPaper(x.accountId, x.docId, 'reject', officerId, why[k] ?? '')}><XCircle size={15} />{T('ফেরত', 'Send back')}</Button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
      {sup.error && <p className="mt-2 text-[13px] text-red-700">{sup.error}</p>}
    </Card>
  );
}
