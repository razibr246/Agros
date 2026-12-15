import { useEffect, useMemo, useRef, useState } from 'react';
import { FileText, Send, CheckCircle2, XCircle, ExternalLink, Bug, Coins, Wheat, HandCoins, Copy, Download, Printer, History, ListChecks, Sparkles, RotateCcw, AlertTriangle, TrendingUp, TrendingDown, Minus } from 'lucide-react';
import { useStore } from '../../store';
import { PageHeader, Card, Badge, Button, Tags, Note } from '../../components/ui';
import { num, bnDigits } from '../../engine/dates';
import { briefCrops, briefCropName } from '../../engine/weeklyBrief';
import { briefFacts, factSheet, briefAsText } from '../../engine/briefPreview';
import { STORAGE_PREFIX } from '../../config/brand';

// The officer's weekly upazila brief: pick up to four crops, see the facts at a glance (engine/briefPreview.js, the same
// facts the AI is given), then either have api/brief.js's Deep Agent draft it, every line checked against those facts
// (engine/weeklyBrief.js), or lay the facts out as a fact sheet with no AI wording. Either stays a draft until the
// officer approves it here; nothing is sent from this page. Approved briefs are kept on this device only.
const MAX = 4;
const KEEP = 8;
const FAIL = {
  'brief not configured': ['সারসংক্ষেপ চালু নেই (সার্ভারে GEMINI_API_KEYS দরকার)।', 'The brief is not switched on (the server needs GEMINI_API_KEYS).'],
  'too many requests': ['এই ঘণ্টায় অনেকবার চাওয়া হয়েছে। পরে আবার চেষ্টা করুন।', 'Too many briefs this hour. Try again later.'],
  'timeout': ['খসড়া লিখতে বেশি সময় লেগেছে। কম ফসল বেছে আবার চেষ্টা করুন।', 'The draft took too long. Try again with fewer crops.'],
};
const RULE = {
  WB1_UNSOURCED_NUMBER: ['কোনো সংখ্যার পাশে উৎস নেই', 'A number has no source beside it'],
  WB2_NO_TOOLS: ['কোনো তথ্যসূত্র ব্যবহার হয়নি', 'No data source was used'],
  WB3_EMPTY: ['লেখা খালি', 'The draft is empty'],
  WB4_UNKNOWN_FACT: ['অজানা উৎস উল্লেখ করা হয়েছে', 'Cites a source this run did not give'],
  WB5_PRICE_AGE: ['বাজারদর কত পুরোনো তা বলা নেই', 'Prices are used without saying how old they are'],
  WB7_LANGUAGE: ['কোনো লাইন অন্য ভাষায় লেখা', 'A line is in the other language'],
  WB6_PROGRAMME_STATUS: ['ঘোষিত বা পাইলট কর্মসূচিকে চালু বলে লেখা হয়েছে', 'An announced or pilot programme is written as if it were running'],
};
// What the agent does, in order. Shown while it works; the server does not report which step it is on.
const STEPS = [
  { icon: Bug, bn: 'ডিএই-র রোগ-পোকা ও দমন', en: 'DAE diseases, pests and control' },
  { icon: Coins, bn: 'ঢাকার বাজারদর', en: 'Dhaka market prices' },
  { icon: Wheat, bn: 'জাতীয় ফলনের রেকর্ড', en: 'National harvest record' },
  { icon: HandCoins, bn: 'সরকারি সহায়তা', en: 'Government support' },
  { icon: Sparkles, bn: 'খসড়া লেখা', en: 'Writing the draft' },
  { icon: ListChecks, bn: 'প্রতিটি লাইন যাচাই', en: 'Checking every line' },
];

const histKey = (upz) => `${STORAGE_PREFIX}:brief:${upz}`;
const readHist = (upz) => { try { const v = JSON.parse(localStorage.getItem(histKey(upz)) ?? '[]'); return Array.isArray(v) ? v : []; } catch { return []; } };

export default function Brief() {
  const { s, T, officerUpazila: upz, toast } = useStore();
  const lang = s.lang;
  const crops = useMemo(() => briefCrops(), []);
  const [pick, setPick] = useState(['rice']);
  const [busy, setBusy] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [error, setError] = useState(null);
  const [draft, setDraft] = useState(null); // { kind: 'ai' | 'sheet', display, check, model, lang, crops }
  const [decision, setDecision] = useState(null); // { approved: bool, at }
  const [lit, setLit] = useState(null); // the source number the officer tapped
  const [hist, setHist] = useState(() => readHist(upz.id));
  const sourcesRef = useRef(null);
  useEffect(() => { setHist(readHist(upz.id)); }, [upz.id]);
  useEffect(() => {
    if (!busy) return undefined;
    const t0 = Date.now(); setElapsed(0);
    const t = setInterval(() => setElapsed(Math.round((Date.now() - t0) / 1000)), 1000);
    return () => clearInterval(t);
  }, [busy]);

  const glance = useMemo(() => briefFacts(pick, { lang }), [pick, lang]);
  // the chip's number is the same count the glance card and the facts give: written advice plus picture-only
  const counts = useMemo(() => Object.fromEntries(briefFacts(crops.map((c) => c.crop)).map((g) => [g.crop, g.glance.problems + g.glance.pictureOnly])), [crops]);
  const label = (k) => briefCropName(k, lang);
  const n = (x, dp = 0) => num(x, lang, { dp });
  const say = (t) => (draft?.lang === 'bn' ? bnDigits(t) : t); // a Bangla draft in Bangla digits; the check ran on the original
  const toggle = (k) => setPick((p) => (p.includes(k) ? p.filter((x) => x !== k) : p.length < MAX ? [...p, k] : p));
  const title = T(`${upz.name.bn} উপজেলা · সাপ্তাহিক সারসংক্ষেপ`, `${upz.name.en} upazila · weekly brief`);

  const start = () => { setError(null); setDraft(null); setDecision(null); setLit(null); };
  const ask = async () => {
    if (!pick.length) return;
    start(); setBusy(true);
    try {
      const r = await fetch('/api/brief', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ upazila: upz.id, crops: pick, lang }) });
      const j = await r.json().catch(() => ({}));
      if (r.ok && typeof j.display?.text !== 'string') { setError(T('সার্ভারের উত্তর পড়া যায়নি। আবার চেষ্টা করুন।', 'The server’s answer could not be read. Try again.')); return; }
      if (!r.ok) { const m = FAIL[j.error] ?? (r.status === 429 ? FAIL['too many requests'] : r.status === 504 ? FAIL.timeout : null); setError(m ? T(m[0], m[1]) : T('সারসংক্ষেপ তৈরি হয়নি। আবার চেষ্টা করুন।', 'The brief could not be drafted. Try again.')); return; }
      setDraft({ ...j, kind: 'ai', lang, crops: pick });
    } catch {
      setError(T('সার্ভারে পৌঁছানো যায়নি। ইন্টারনেট দেখে আবার চেষ্টা করুন।', 'Could not reach the server. Check the connection and try again.'));
    } finally { setBusy(false); }
  };
  const sheet = () => {
    if (!pick.length) return;
    start();
    setDraft({ kind: 'sheet', display: factSheet(glance, lang), check: { ok: true, problems: [] }, lang, crops: pick });
  };

  const text = () => briefAsText({ title, text: say(draft.display.text), notes: (draft.display.notes ?? []).map((x) => ({ ...x, text: say(x.text) })) }, draft.lang);
  const decide = (approved) => {
    setDecision({ approved, at: Date.now() });
    toast(approved ? 'খসড়া অনুমোদিত হয়েছে' : 'খসড়া বাদ দেওয়া হয়েছে', approved ? 'Draft approved' : 'Draft discarded');
    if (approved) {
      const entry = { id: `b${Date.now()}`, at: Date.now(), kind: draft.kind, model: draft.model ?? null, lang: draft.lang, crops: draft.crops, display: draft.display, ok: Boolean(draft.check?.ok) };
      const next = [entry, ...readHist(upz.id)].slice(0, KEEP);
      try { localStorage.setItem(histKey(upz.id), JSON.stringify(next)); } catch { /* full */ }
      setHist(next);
    }
  };
  const copy = async () => { try { await navigator.clipboard.writeText(text()); toast('কপি হয়েছে', 'Copied'); } catch { toast('কপি করা গেল না', 'Could not copy'); } };
  const download = () => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([text()], { type: 'text/plain;charset=utf-8' }));
    a.download = `brief-${upz.id}-${new Date().toISOString().slice(0, 10)}.txt`;
    a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  };
  const print = () => {
    const w = window.open('', '_blank', 'width=800,height=900');
    if (!w) return;
    w.document.title = title;
    const pre = w.document.createElement('pre');
    pre.style.cssText = 'font:15px/1.6 system-ui,sans-serif;white-space:pre-wrap;margin:32px';
    pre.textContent = text();
    w.document.body.appendChild(pre);
    w.focus(); w.print();
  };
  const reopen = (h) => { setDraft({ kind: h.kind, model: h.model, lang: h.lang, crops: h.crops, display: h.display, check: { ok: h.ok, problems: [] } }); setDecision({ approved: true, at: h.at }); setLit(null); window.scrollTo({ top: 0, behavior: 'smooth' }); };
  const removeHist = (id) => { const next = hist.filter((h) => h.id !== id); try { localStorage.setItem(histKey(upz.id), JSON.stringify(next)); } catch { /* */ } setHist(next); };
  const light = (k) => { setLit(k); sourcesRef.current?.querySelector(`[data-n="${k}"]`)?.scrollIntoView({ behavior: 'smooth', block: 'nearest' }); };

  // a failing line as the draft shows it: [f:id] markers become the [n] of the sources list, no leading "- "
  const noteN = new Map((draft?.display?.notes ?? []).map((x) => [x.id, x.n]));
  const shown = (line) => String(line ?? '').replace(/\[(?:f|ফ)\s*:\s*([^\]\n]+)\]/g, (_m, ids) => ids.split(/[,\s]+/).filter(Boolean).map((id) => (noteN.has(id) ? `[${noteN.get(id)}]` : '')).join('')).replace(/^\s*-\s*/, '').trim();
  // one entry per rule, with the lines it found (each once), so the officer knows where to look
  const problems = Object.values((draft?.check?.problems ?? []).filter((p) => p.level !== 'note').reduce((acc, p) => {
    const w = acc[p.id] ??= { id: p.id, where: [] };
    const line = shown(p.line); // only a line is quoted; an internal fact id (WB4's value) is never shown
    if (line && !w.where.includes(line)) w.where.push(line);
    return acc;
  }, {}));
  const flagged = new Set(problems.flatMap((p) => p.where));
  const lines = String(draft?.display?.text ?? '').split('\n');
  // a line's text with its [n] markers as buttons that light up the source
  const withCites = (t) => t.split(/(\[\d+\])/g).map((part, i) => {
    const m = /^\[(\d+)\]$/.exec(part);
    if (!m) return <span key={i}>{say(part)}</span>;
    const k = Number(m[1]);
    return <button key={i} type="button" onClick={() => light(k)} className={`mx-0.5 rounded px-1 align-baseline text-[12px] font-bold tabular transition ${lit === k ? 'bg-primary-700 text-white' : 'bg-primary-50 text-primary-800 hover:bg-primary-100'}`}>{num(k, draft.lang)}</button>;
  });

  return (
    <div>
      <PageHeader eyebrow={T('আজকের কাজ', 'Today’s work')} title={T('সাপ্তাহিক উপজেলা সারসংক্ষেপ', 'Weekly upazila brief')}
        subtitle={T('ফসল বেছে নিন। এআই ডিএই-র রোগ-পোকার তালিকা, ঢাকার বাজারদর, ফলনের রেকর্ড আর সরকারি সহায়তা থেকে একটা খসড়া লেখে; প্রতিটি সংখ্যার পাশে তার উৎস থাকে। আপনি অনুমোদন না করা পর্যন্ত এটা খসড়াই থাকে।', 'Pick the crops. The AI drafts a brief from the DAE list of diseases and pests, Dhaka market prices, the harvest record and government support; every number carries its source. It stays a draft until you approve it.')}
        tags={['AI', 'RULE']} />

      <div className="grid gap-6 lg:grid-cols-[1.4fr_1fr]">
        <div className="space-y-4">
          {/* 1. crops */}
          <Card className="p-5">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h2 className="text-[17px] font-bold">{n(1)}. {T('কোন ফসল?', 'Which crops?')}</h2>
              <div className="flex items-center gap-2 text-[13px]">
                <span className="font-semibold text-muted">{T(`${n(pick.length)}/${n(MAX)} বাছা`, `${pick.length}/${MAX} chosen`)}</span>
                <button type="button" className="rounded-full px-2.5 py-1 font-semibold text-primary-700 hover:bg-primary-50" onClick={() => setPick(crops.slice(0, MAX).map((c) => c.crop))}>{T('সেরা ৪টি', 'Top 4')}</button>
                <button type="button" className="rounded-full px-2.5 py-1 font-semibold text-muted hover:bg-black/5" onClick={() => setPick([])}>{T('মুছুন', 'Clear')}</button>
              </div>
            </div>
            <p className="mt-1 text-[13px] text-muted">{T(`${upz.name.bn} উপজেলা · সর্বোচ্চ ${n(MAX)}টি ফসল। শুধু যেসব ফসলের রোগ-পোকার তথ্য ডিএই দিয়েছে সেগুলোই দেখানো হচ্ছে; পাশের সংখ্যা ডিএই-র তালিকার রোগ-পোকা।`, `${upz.name.en} upazila · up to ${MAX} crops. Only crops the DAE pages list problems for are shown; the number is how many DAE lists.`)}</p>
            <div className="mt-3 flex flex-wrap gap-2">
              {crops.map(({ crop }) => {
                const count = counts[crop] ?? 0;
                const on = pick.includes(crop);
                return (
                  <button key={crop} type="button" onClick={() => toggle(crop)} aria-pressed={on} disabled={!on && pick.length >= MAX}
                    className={`inline-flex min-h-9 items-center gap-2 rounded-full border px-3.5 py-1.5 text-[13.5px] font-semibold transition disabled:opacity-45 ${on ? 'border-primary-600 bg-primary-600 text-white shadow-sm' : 'border-border bg-white text-ink/70 hover:border-primary-300'}`}>
                    {on && <CheckCircle2 size={14} />}{label(crop)}
                    <span className={`rounded-full px-1.5 text-[11.5px] tabular ${on ? 'bg-white/20' : 'bg-primary-50 text-primary-800'}`}>{n(count)}</span>
                  </button>
                );
              })}
            </div>
          </Card>

          {/* 2. draft */}
          <Card className="p-5">
            <h2 className="text-[17px] font-bold">{n(2)}. {T('খসড়া তৈরি করুন', 'Make the draft')}</h2>
            <p className="mt-1 text-[13px] text-muted">{T('এআই খসড়া: লেখা এআই-এর, সংখ্যা উৎসের, প্রতিটি লাইন যাচাই করা। তথ্যপত্র: এআই ছাড়া, শুধু উৎসের কথা, সাথে সাথে।', 'AI draft: the AI writes, the numbers are the sources’, every line checked. Fact sheet: no AI, only the sources’ own words, at once.')}</p>
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <Button onClick={ask} loading={busy} disabled={!pick.length}><Send size={16} />{T('এআই দিয়ে খসড়া', 'Draft with AI')}</Button>
              <Button variant="ghost" onClick={sheet} disabled={!pick.length || busy}><ListChecks size={16} />{T('তথ্যপত্র (এআই ছাড়া)', 'Fact sheet (no AI)')}</Button>
            </div>
            {busy && (
              <div className="mt-4 rounded-2xl bg-primary-50/70 p-4 ring-1 ring-primary-100" role="status">
                <p className="flex items-center justify-between text-[13px] font-semibold text-primary-800"><span>{T('এআই যা যা করছে:', 'What the AI does:')}</span><span className="tabular">{T(`${n(elapsed)} সেকেন্ড`, `${elapsed} s`)}</span></p>
                <ol className="mt-2 grid gap-1.5 sm:grid-cols-2">
                  {STEPS.map(({ icon: Icon, bn, en }, i) => (
                    <li key={en} className="brief-step flex items-center gap-2 rounded-xl bg-white/80 px-3 py-2 text-[13px]" style={{ animationDelay: `${i * 0.35}s` }}><Icon size={15} className="text-primary-700" />{T(bn, en)}</li>
                  ))}
                </ol>
                <p className="mt-2 text-[12px] text-muted">{T('সাধারণত আধা মিনিট থেকে দুই মিনিট লাগে। সার্ভার কোন ধাপে আছে তা জানায় না।', 'Usually half a minute to two minutes. The server does not say which step it is on.')}</p>
              </div>
            )}
            {error && (
              <Note tone="warn" className="mt-3">
                {error}
                <button type="button" onClick={sheet} className="ml-1 font-bold underline">{T('এর বদলে এআই ছাড়া তথ্যপত্র বানান', 'Make the fact sheet without AI instead')}</button>
              </Note>
            )}
          </Card>

          {/* 3. the draft */}
          {draft && (
            <Card className="p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-[17px] font-bold">{n(3)}. {T('খসড়া দেখুন', 'Check the draft')}</h2>
                {draft.kind === 'ai'
                  ? <span className="flex items-center gap-2 text-[13px] text-muted">{draft.model} <Tags list={['AI']} /></span>
                  : <span className="flex items-center gap-2 text-[13px] text-muted">{T('তথ্যপত্র, এআই ছাড়া', 'Fact sheet, no AI')} <Tags list={['RULE', 'RECORD']} /></span>}
              </div>
              <p className="mt-1 text-[12.5px] text-muted">{T(`${draft.crops.map(label).join(', ')} · উৎস দেখতে নম্বরে চাপুন`, `${draft.crops.map(label).join(', ')} · tap a number to see its source`)}</p>
              {draft.check?.ok
                ? <p className="mt-2 flex items-center gap-2 text-[13px] font-semibold text-primary-700"><CheckCircle2 size={16} />{draft.kind === 'ai' ? T('প্রতিটি সংখ্যা উৎসের সাথে মিলেছে', 'Every number matches its source') : T('প্রতিটি লাইন উৎসের নিজের কথা', 'Every line is a source’s own words')} <Tags list={['RULE']} /></p>
                : (
                  <Note tone="warn" className="mt-3">
                    {T('খসড়াটি যাচাইয়ে পুরো পাস করেনি; হলুদ লাইনগুলো হাতে দেখে নিন:', 'The draft did not fully pass the checks; check the lines marked in amber by hand:')} <Tags list={['RULE']} />
                    <ul className="mt-1 space-y-1 text-[13px]">
                      {problems.map((p) => (
                        <li key={p.id}><b>{T(RULE[p.id]?.[0] ?? p.id, RULE[p.id]?.[1] ?? p.id)}</b>{p.where.length > 0 && <>: {p.where.slice(0, 3).map((w) => `“${say(w)}”`).join(', ')}{p.where.length > 3 ? ' …' : ''}</>}</li>
                      ))}
                    </ul>
                  </Note>
                )}
              <div className="mt-3 space-y-1 text-[15px] leading-relaxed">
                {lines.map((l, i) => {
                  const t = l.trim();
                  if (!t) return null;
                  if (!t.startsWith('- ')) return <h3 key={i} className="border-b border-border/70 pb-1 pt-4 text-[15px] font-bold text-primary-900">{say(t)}</h3>;
                  const body = t.slice(2);
                  const bad = flagged.has(shown(t));
                  return <p key={i} className={`rounded-lg py-0.5 pl-4 -indent-3 ${bad ? 'bg-amber-50 ring-1 ring-amber-200' : ''}`}>{bad ? <AlertTriangle size={13} className="mr-1 inline text-amber-600" /> : '• '}{withCites(body)}</p>;
                })}
              </div>
              {decision
                ? (
                  <>
                    <Note tone={decision.approved ? 'ok' : 'gold'} className="mt-4">{decision.approved ? T('আপনি খসড়াটি অনুমোদন করেছেন। এখান থেকে কিছু পাঠানো হয় না; প্রয়োজনে কপি, ডাউনলোড বা প্রিন্ট করে ব্যবহার করুন। এই ফোনে রাখা আছে।', 'You approved the draft. Nothing is sent from this page; copy, download or print it where you need it. It is kept on this device.') : T('খসড়াটি বাদ দেওয়া হয়েছে।', 'The draft was discarded.')}</Note>
                    {decision.approved && (
                      <div className="mt-3 flex flex-wrap gap-2">
                        <Button variant="ghost" onClick={copy}><Copy size={16} />{T('কপি', 'Copy')}</Button>
                        <Button variant="ghost" onClick={download}><Download size={16} />{T('ডাউনলোড', 'Download')}</Button>
                        <Button variant="ghost" onClick={print}><Printer size={16} />{T('প্রিন্ট', 'Print')}</Button>
                        <Button variant="ghost" onClick={start}><RotateCcw size={16} />{T('নতুন খসড়া', 'New draft')}</Button>
                      </div>
                    )}
                  </>
                )
                : (
                  <div className="mt-4 flex flex-wrap gap-2">
                    <Button onClick={() => decide(true)}><CheckCircle2 size={16} />{T('অনুমোদন করুন', 'Approve')}</Button>
                    <Button variant="ghost" onClick={() => decide(false)}><XCircle size={16} />{T('বাদ দিন', 'Discard')}</Button>
                  </div>
                )}
            </Card>
          )}
        </div>

        <div className="space-y-4">
          {draft ? (
            <Card className="p-5" ref={sourcesRef}>
              <h2 className="text-[17px] font-bold">{T('উৎস', 'Sources')} <Badge tone="blue">{num(draft.display?.notes?.length ?? 0, lang)}</Badge></h2>
              <p className="mt-1 text-[13px] text-muted">{T('খসড়ার [১], [২] … এই তালিকার নম্বর।', 'The [1], [2] … in the draft are the numbers in this list.')}</p>
              <ol className="mt-2 space-y-1 text-[13px]">
                {(draft.display?.notes ?? []).map((x) => (
                  <li key={x.id} data-n={x.n} className={`flex gap-2 rounded-lg p-1.5 transition ${lit === x.n ? 'bg-primary-50 ring-1 ring-primary-300' : ''}`}>
                    <span className="tabular font-semibold">[{num(x.n, draft.lang)}]</span>
                    <span>{say(x.text)}{x.url && <a href={x.url} target="_blank" rel="noreferrer" className="ml-1 inline-flex items-center gap-0.5 text-primary-700 underline"><ExternalLink size={12} />{T('উৎস', 'source')}</a>}</span>
                  </li>
                ))}
              </ol>
            </Card>
          ) : (
            <Card className="p-5">
              <h2 className="flex items-center gap-2 text-[17px] font-bold"><FileText size={18} className="text-primary-700" />{T('এক নজরে', 'At a glance')} <Tags list={['RECORD']} /></h2>
              <p className="mt-1 text-[13px] text-muted">{T('এআই যে তথ্য পাবে, তার মূল সংখ্যা। এআই ছাড়াই, এখনই।', 'The key numbers from the facts the AI will be given. No AI needed, right now.')}</p>
              {!glance.length && <p className="mt-4 text-[13.5px] text-muted">{T('বাঁ দিক থেকে ফসল বাছুন।', 'Pick crops on the left.')}</p>}
              <div className="mt-3 space-y-3">
                {glance.map(({ crop, glance: g }) => (
                  <div key={crop} className="rounded-2xl border border-border/80 bg-white/80 p-3.5">
                    <p className="text-[15px] font-bold">{label(crop)}</p>
                    <dl className="mt-2 grid grid-cols-2 gap-2 text-[12.5px]">
                      <Glance icon={Bug} k={T('ডিএই রোগ-পোকা', 'DAE problems')} v={n(g.problems)} sub={g.pictureOnly ? T(`আরো ${n(g.pictureOnly)}টি শুধু ছবিতে`, `+${g.pictureOnly} picture only`) : T('লিখিত পরামর্শসহ', 'with written advice')} />
                      <Glance icon={Coins} k={T('ঢাকার দাম', 'Dhaka price')}
                        v={g.price ? T(`৳${n(g.price.tk, g.price.tk % 1 ? 1 : 0)}/কেজি`, `৳${n(g.price.tk, g.price.tk % 1 ? 1 : 0)}/kg`) : '—'}
                        sub={g.price ? <span className="inline-flex items-center gap-1">{g.price.pctWeek > 0 ? <TrendingUp size={12} /> : g.price.pctWeek < 0 ? <TrendingDown size={12} /> : <Minus size={12} />}{T(`সপ্তাহে ${n(g.price.pctWeek)}%`, `${g.price.pctWeek > 0 ? '+' : ''}${g.price.pctWeek}% on the week`)}</span> : T('এই ফসলের দাম ডিএএম দেয় না', 'DAM does not price this crop')}
                        warn={g.price && !g.priceCurrent ? T(`${n(g.priceAgeDays)} দিন পুরোনো`, `${g.priceAgeDays} days old`) : null} />
                      <Glance icon={Wheat} k={T('জাতীয় ফলন', 'National yield')} v={g.harvest ? T(`${n(g.harvest.yieldTHa, 1)} টন/হে.`, `${n(g.harvest.yieldTHa, 1)} t/ha`) : '—'} sub={g.harvest ? T(`${bnDigits(String(g.harvest.year))} · ${n(g.harvest.years)} বছরে ${n(g.harvest.bad)}টি খারাপ`, `${g.harvest.year} · ${g.harvest.bad} bad of ${g.harvest.years} yrs`) : T('রেকর্ড নেই', 'no record')} />
                      <Glance icon={HandCoins} k={T('সহায়তা কর্মসূচি', 'Support programmes')} v={n(g.support)} sub={g.supportNotRunning ? T(`${n(g.supportNotRunning)}টি এখনো পুরো চালু নয়`, `${g.supportNotRunning} not fully running`) : g.support ? T('সব চালু', 'all running') : T('মেলেনি', 'none matched')} />
                    </dl>
                  </div>
                ))}
              </div>
            </Card>
          )}

          {hist.length > 0 && (
            <Card className="p-5">
              <h2 className="flex items-center gap-2 text-[17px] font-bold"><History size={18} className="text-primary-700" />{T('অনুমোদিত সারসংক্ষেপ', 'Approved briefs')} <Badge tone="slate">{n(hist.length)}</Badge></h2>
              <p className="mt-1 text-[12.5px] text-muted">{T('শুধু এই ফোনে রাখা।', 'Kept on this device only.')}</p>
              <ul className="mt-2 space-y-2">
                {hist.map((h) => (
                  <li key={h.id} className="flex items-center gap-2 rounded-xl border border-border/70 bg-white/80 p-2.5 text-[13px]">
                    <button type="button" onClick={() => reopen(h)} className="flex-1 text-left">
                      <p className="font-semibold">{h.crops.map(label).join(', ')}</p>
                      <p className="text-muted">{new Date(h.at).toLocaleString(lang === 'bn' ? 'bn-BD' : 'en-GB', { dateStyle: 'medium', timeStyle: 'short' })} · {h.kind === 'ai' ? T('এআই খসড়া', 'AI draft') : T('তথ্যপত্র', 'Fact sheet')}</p>
                    </button>
                    <button type="button" onClick={() => removeHist(h.id)} className="rounded-full p-1.5 text-muted hover:bg-black/5" aria-label={T('মুছুন', 'Remove')}><XCircle size={16} /></button>
                  </li>
                ))}
              </ul>
            </Card>
          )}
        </div>
      </div>
    </div>
  );
}

function Glance({ icon: Icon, k, v, sub, warn }) {
  return (
    <div className="rounded-xl bg-primary-50/50 p-2.5">
      <dt className="flex items-center gap-1 font-semibold text-muted"><Icon size={13} className="text-primary-700" />{k}</dt>
      <dd className="mt-0.5 text-[17px] font-bold leading-tight text-ink">{v}</dd>
      <dd className="text-[11.5px] text-muted">{sub}</dd>
      {warn && <dd className="mt-1 inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-bold text-amber-800"><AlertTriangle size={11} />{warn}</dd>}
    </div>
  );
}
