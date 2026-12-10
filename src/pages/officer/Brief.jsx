import { useMemo, useState } from 'react';
import { FileText, Send, CheckCircle2, XCircle, ExternalLink } from 'lucide-react';
import { useStore } from '../../store';
import { PageHeader, Card, Badge, Button, Tags, Note, EmptyState } from '../../components/ui';
import { num, bnDigits } from '../../engine/dates';
import { briefCrops, briefCropName } from '../../engine/weeklyBrief';

// The officer's weekly upazila brief: pick up to four crops, api/brief.js has a Deep Agent draft it from the Agros tools
// (DAE problems and control, Dhaka prices, harvest record, support programmes), every line checked against the tools'
// own facts (engine/weeklyBrief.js). It stays a draft until the officer approves it here; nothing is sent from this page.
const MAX = 4;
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

export default function Brief() {
  const { s, T, officerUpazila: upz, toast } = useStore();
  const lang = s.lang;
  const crops = useMemo(() => briefCrops(), []);
  const [pick, setPick] = useState(['rice']);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [draft, setDraft] = useState(null); // the API's answer
  const [decision, setDecision] = useState(null); // { approved: bool, at }

  const label = (k) => briefCropName(k, lang);
  const say = (t) => (draft?.lang === 'bn' ? bnDigits(t) : t); // a Bangla draft in Bangla digits; the check ran on the original
  const toggle = (k) => setPick((p) => (p.includes(k) ? p.filter((x) => x !== k) : p.length < MAX ? [...p, k] : p));

  const ask = async () => {
    if (!pick.length) return;
    setBusy(true); setError(null); setDraft(null); setDecision(null);
    try {
      const r = await fetch('/api/brief', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ upazila: upz.id, crops: pick, lang }) });
      const j = await r.json().catch(() => ({}));
      if (r.ok && typeof j.display?.text !== 'string') { setError(T('সার্ভারের উত্তর পড়া যায়নি। আবার চেষ্টা করুন।', 'The server’s answer could not be read. Try again.')); return; }
      if (!r.ok) { const m = FAIL[j.error] ?? (r.status === 429 ? FAIL['too many requests'] : r.status === 504 ? FAIL.timeout : null); setError(m ? T(m[0], m[1]) : T('সারসংক্ষেপ তৈরি হয়নি। আবার চেষ্টা করুন।', 'The brief could not be drafted. Try again.')); return; }
      setDraft({ ...j, lang });
    } catch {
      setError(T('সার্ভারে পৌঁছানো যায়নি। ইন্টারনেট দেখে আবার চেষ্টা করুন।', 'Could not reach the server. Check the connection and try again.'));
    } finally { setBusy(false); }
  };

  const decide = (approved) => {
    setDecision({ approved, at: Date.now() });
    toast(approved ? 'খসড়া অনুমোদিত হয়েছে' : 'খসড়া বাদ দেওয়া হয়েছে', approved ? 'Draft approved' : 'Draft discarded');
  };

  // a failing line as the draft shows it: [f:id] markers become the [n] of the sources list, no leading "- "
  const noteN = new Map((draft?.display?.notes ?? []).map((n) => [n.id, n.n]));
  const shown = (line) => String(line ?? '').replace(/\[(?:f|ফ)\s*:\s*([^\]\n]+)\]/g, (_m, ids) => ids.split(/[,\s]+/).filter(Boolean).map((id) => (noteN.has(id) ? `[${noteN.get(id)}]` : '')).join('')).replace(/^\s*-\s*/, '').trim();
  // one entry per rule, with the lines it found (each once), so the officer knows where to look
  const problems = Object.values((draft?.check?.problems ?? []).filter((p) => p.level !== 'note').reduce((acc, p) => {
    const w = acc[p.id] ??= { id: p.id, where: [] };
    const line = shown(p.line); // only a line is quoted; an internal fact id (WB4's value) is never shown
    if (line && !w.where.includes(line)) w.where.push(line);
    return acc;
  }, {}));
  const lines = String(draft?.display?.text ?? '').split('\n');

  return (
    <div>
      <PageHeader eyebrow={T('আজকের কাজ', 'Today’s work')} title={T('সাপ্তাহিক উপজেলা সারসংক্ষেপ', 'Weekly upazila brief')}
        subtitle={T('ফসল বেছে নিন। এআই ডিএই-র রোগ-পোকার তালিকা, ঢাকার বাজারদর, ফলনের রেকর্ড আর সরকারি সহায়তা থেকে একটা খসড়া লেখে; প্রতিটি সংখ্যার পাশে তার উৎস থাকে। আপনি অনুমোদন না করা পর্যন্ত এটা খসড়াই থাকে।', 'Pick the crops. The AI drafts a brief from the DAE list of diseases and pests, Dhaka market prices, the harvest record and government support; every number carries its source. It stays a draft until you approve it.')}
        tags={['AI', 'RULE']} />

      <div className="grid gap-6 lg:grid-cols-[1.4fr_1fr]">
        <div className="space-y-4">
          <Card className="p-5">
            <h2 className="text-[17px] font-bold">{num(1, lang)}. {T('কোন ফসল?', 'Which crops?')}</h2>
            <p className="mt-1 text-[13px] text-muted">{T(`${upz.name.bn} উপজেলা · সর্বোচ্চ ${num(MAX, 'bn')}টি ফসল। শুধু যেসব ফসলের রোগ-পোকার তথ্য ডিএই দিয়েছে সেগুলোই দেখানো হচ্ছে।`, `${upz.name.en} upazila · up to ${MAX} crops. Only crops the DAE pages list problems for are shown.`)}</p>
            <div className="mt-3 flex flex-wrap gap-2">
              {crops.map(({ crop }) => {
                const on = pick.includes(crop);
                return (
                  <button key={crop} type="button" onClick={() => toggle(crop)} aria-pressed={on} disabled={!on && pick.length >= MAX}
                    className={`min-h-9 rounded-full border px-3.5 py-1.5 text-[13.5px] font-semibold transition disabled:opacity-45 ${on ? 'border-primary-600 bg-primary-600 text-white' : 'border-border bg-white text-ink/70 hover:border-primary-300'}`}>{label(crop)}</button>
                );
              })}
            </div>
          </Card>

          <Card className="p-5">
            <h2 className="text-[17px] font-bold">{num(2, lang)}. {T('খসড়া লেখান', 'Draft the brief')}</h2>
            <div className="mt-3 flex flex-wrap items-center gap-3">
              <Button onClick={ask} loading={busy} disabled={!pick.length}><Send size={16} />{T('খসড়া লিখুন', 'Draft it')}</Button>
              {busy && <p className="text-[13px] font-semibold text-primary-700" role="status">{T('এআই তথ্য খুঁজে লিখছে… আধা মিনিট থেকে দুই মিনিট লাগতে পারে।', 'The AI is looking up the facts and writing… this can take half a minute to two minutes.')}</p>}
            </div>
            {error && <Note tone="warn" className="mt-3">{error}</Note>}
          </Card>

          {draft && (
            <Card className="p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-[17px] font-bold">{num(3, lang)}. {T('খসড়া দেখুন', 'Check the draft')}</h2>
                <span className="flex items-center gap-2 text-[13px] text-muted">{draft.model} <Tags list={['AI']} /></span>
              </div>
              {draft.check?.ok
                ? <p className="mt-2 flex items-center gap-2 text-[13px] font-semibold text-primary-700"><CheckCircle2 size={16} />{T('প্রতিটি সংখ্যা উৎসের সাথে মিলেছে', 'Every number matches its source')} <Tags list={['RULE']} /></p>
                : (
                  <Note tone="warn" className="mt-3">
                    {T('খসড়াটি যাচাইয়ে পুরো পাস করেনি; হাতে দেখে নিন:', 'The draft did not fully pass the checks; check these by hand:')} <Tags list={['RULE']} />
                    <ul className="mt-1 space-y-1 text-[13px]">
                      {problems.map((p) => (
                        <li key={p.id}><b>{T(RULE[p.id]?.[0] ?? p.id, RULE[p.id]?.[1] ?? p.id)}</b>{p.where.length > 0 && <>: {p.where.slice(0, 3).map((w) => `“${say(w)}”`).join(', ')}{p.where.length > 3 ? ' …' : ''}</>}</li>
                      ))}
                    </ul>
                  </Note>
                )}
              <div className="mt-3 space-y-1 text-[15px] leading-relaxed">
                {lines.map((l, i) => (l.trim().startsWith('- ')
                  ? <p key={i} className="pl-4 -indent-3">• {say(l.trim().slice(2))}</p>
                  : l.trim() ? <h3 key={i} className="pt-3 text-[15px] font-bold">{say(l.trim())}</h3> : null))}
              </div>
              {decision
                ? <Note tone={decision.approved ? 'ok' : 'gold'} className="mt-4">{decision.approved ? T('আপনি খসড়াটি অনুমোদন করেছেন। এখান থেকে কিছু পাঠানো হয় না; প্রয়োজনে কপি করে ব্যবহার করুন।', 'You approved the draft. Nothing is sent from this page; copy it where you need it.') : T('খসড়াটি বাদ দেওয়া হয়েছে।', 'The draft was discarded.')}</Note>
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
          {!draft ? (
            <EmptyState icon={FileText} title={T('এখনো কোনো খসড়া নেই', 'No draft yet')} text={T('ফসল বেছে খসড়া লেখালে এখানে তার উৎসগুলো দেখাবে।', 'Pick crops and draft the brief; its sources appear here.')} />
          ) : (
            <Card className="p-5">
              <h2 className="text-[17px] font-bold">{T('উৎস', 'Sources')} <Badge tone="blue">{num(draft.display?.notes?.length ?? 0, lang)}</Badge></h2>
              <p className="mt-1 text-[13px] text-muted">{T('খসড়ার [১], [২] … এই তালিকার নম্বর।', 'The [1], [2] … in the draft are the numbers in this list.')}</p>
              <ol className="mt-2 space-y-1 text-[13px]">
                {(draft.display?.notes ?? []).map((n) => (
                  <li key={n.id} className="flex gap-2">
                    <span className="tabular font-semibold">[{num(n.n, lang)}]</span>
                    <span>{say(n.text)}{n.url && <a href={n.url} target="_blank" rel="noreferrer" className="ml-1 inline-flex items-center gap-0.5 text-primary-700 underline"><ExternalLink size={12} />{T('উৎস', 'source')}</a>}</span>
                  </li>
                ))}
              </ol>
            </Card>
          )}
        </div>
      </div>
    </div>
  );
}
