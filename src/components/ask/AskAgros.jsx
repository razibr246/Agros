import { useState } from 'react';
import { MessageCircleQuestion, Send, CheckCircle2, ExternalLink } from 'lucide-react';
import { useStore } from '../../store';
import { Card, Button, Tags, Note } from '../ui';
import { num, bnDigits } from '../../engine/dates';

// "Ask Agros": one question, answered on the server by a Google ADK agent from the Agros tools only (api/_ask.js,
// api/_adkAgent.js): DAE disease and pest advice, Dhaka market prices, the national harvest record and government
// support. Every number in the answer cites one of the facts those tools gave, checked by engine/weeklyBrief.js
// checkBrief; the [1], [2] … are the sources listed under it. Nothing is stored.
const MIN = 3, MAX = 400; // api/_ask.js QUESTION_MIN / QUESTION_MAX
const URL_RE = /(https?:\/\/[^\s\])]+[^\s\]).,;:!?।])/;
const EXAMPLES = [
  ['ঢাকায় আলুর দাম কত?', 'What does potato cost in Dhaka?'],
  ['আলুর নাবি ধ্বসা রোগে ডিএই কী বলে?', 'What does DAE say about late blight of potato?'],
  ['কৃষকদের জন্য কোন সরকারি সহায়তা আছে?', 'What government support is there for farmers?'],
];
const FAIL = {
  'ask not configured': ['প্রশ্নের উত্তর চালু নেই (সার্ভারে GEMINI_API_KEYS দরকার)।', 'Ask Agros is not switched on (the server needs GEMINI_API_KEYS).'],
  busy: ['এই মুহূর্তে অনেক প্রশ্ন আসছে। একটু পরে আবার চেষ্টা করুন।', 'Too many questions right now. Try again in a little while.'],
  timeout: ['উত্তর দিতে বেশি সময় লেগেছে। প্রশ্নটা ছোট করে আবার চেষ্টা করুন।', 'The answer took too long. Try a shorter question.'],
};

export default function AskAgros({ className = '' }) {
  const { s, T } = useStore();
  const lang = s.lang;
  const [q, setQ] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [res, setRes] = useState(null);

  // a Bangla answer in Bangla digits (the check ran on the original), but a link keeps its own digits and stays a link
  const say = (t) => String(t ?? '').split(URL_RE).map((part, i) => (i % 2
    ? <a key={i} href={part} target="_blank" rel="noreferrer" className="break-all text-primary-700 underline">{part}</a>
    : res?.lang === 'bn' ? bnDigits(part) : part));
  const ask = async (text = q) => {
    const question = text.trim();
    if (question.length < MIN || question.length > MAX || busy) return;
    setQ(question); setBusy(true); setError(null); setRes(null);
    try {
      const r = await fetch('/api/ask', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ question, lang }) });
      const j = await r.json().catch(() => ({}));
      if (r.ok && typeof j.display?.text !== 'string') { setError(T('সার্ভারের উত্তর পড়া যায়নি। আবার চেষ্টা করুন।', 'The server’s answer could not be read. Try again.')); return; }
      if (!r.ok) {
        const m = FAIL[j.error] ?? (r.status === 429 ? FAIL.busy : r.status === 504 ? FAIL.timeout : null);
        setError(m ? T(m[0], m[1]) : T('উত্তর পাওয়া যায়নি। আবার চেষ্টা করুন।', 'No answer came back. Try again.'));
        return;
      }
      setRes({ ...j, lang });
    } catch {
      setError(T('সার্ভারে পৌঁছানো যায়নি। ইন্টারনেট দেখে আবার চেষ্টা করুন।', 'Could not reach the server. Check the connection and try again.'));
    } finally { setBusy(false); }
  };

  const lines = String(res?.display?.text ?? '').split('\n').map((l) => l.replace(/^\s*[-•]\s*/, '').trim()).filter(Boolean);
  const notes = res?.display?.notes ?? [];
  const tooLong = q.trim().length > MAX;

  return (
    <Card className={`p-5 sm:p-6 ${className}`} data-tour="ask-agros">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 className="flex items-center gap-2 text-[17.5px] font-bold text-ink">
            <MessageCircleQuestion size={19} className="text-primary-700" />
            {T('এগ্রোসকে জিজ্ঞেস করুন', 'Ask Agros')}
          </h2>
          <p className="mt-0.5 text-[13px] text-muted">
            {T('রোগ-পোকায় ডিএই-র পরামর্শ, ঢাকার বাজারদর, ফলনের রেকর্ড আর সরকারি সহায়তা থেকে উত্তর; প্রতিটি সংখ্যার পাশে তার উৎস।', 'Answers from DAE pest and disease advice, Dhaka market prices, the harvest record and government support; every number shows its source.')}
          </p>
        </div>
        <Tags list={['AI', 'RECORD']} />
      </div>

      <form className="mt-3 flex flex-col gap-2 sm:flex-row" onSubmit={(e) => { e.preventDefault(); ask(); }}>
        <label htmlFor="ask-agros-q" className="sr-only">{T('আপনার প্রশ্ন', 'Your question')}</label>
        <input id="ask-agros-q" value={q} onChange={(e) => setQ(e.target.value)} maxLength={MAX + 50} disabled={busy}
          placeholder={T('যেমন: ঢাকায় আলুর দাম কত?', 'e.g. What does potato cost in Dhaka?')}
          className="min-h-[48px] flex-1 rounded-xl border border-border bg-white px-3.5 text-[15px] outline-none focus:border-primary-500 focus:ring-2 focus:ring-primary-500/25" />
        <Button type="submit" loading={busy} disabled={q.trim().length < MIN || tooLong} className="min-h-[48px]">
          <Send size={16} />{T('জিজ্ঞেস করুন', 'Ask')}
        </Button>
      </form>
      {tooLong && <p className="mt-1 text-[12.5px] text-amber-800">{T(`প্রশ্ন ${num(MAX, 'bn')} অক্ষরের মধ্যে রাখুন।`, `Keep the question under ${MAX} characters.`)}</p>}

      {!res && !busy && (
        <div className="mt-2.5 flex flex-wrap gap-2">
          {EXAMPLES.map(([bn, en]) => (
            <button key={en} type="button" onClick={() => ask(T(bn, en))}
              className="min-h-9 rounded-full border border-border bg-white px-3 py-1.5 text-left text-[13px] text-ink/75 transition hover:border-primary-300 hover:text-ink">
              {T(bn, en)}
            </button>
          ))}
        </div>
      )}

      {busy && <p className="mt-3 text-[13px] font-semibold text-primary-700" role="status">{T('তথ্য খুঁজে উত্তর লেখা হচ্ছে… কয়েক সেকেন্ড লাগতে পারে।', 'Looking up the facts and writing the answer… this can take a few seconds.')}</p>}
      {error && <Note tone="warn" className="mt-3">{error}</Note>}

      {res && (
        <div className="mt-4 rounded-2xl border border-primary-200/70 bg-primary-50/40 p-4" aria-live="polite">
          <div className="space-y-1.5 text-[15px] leading-relaxed text-ink">
            {lines.map((l, i) => <p key={i}>{say(l)}</p>)}
          </div>
          {res.check?.ok
            ? <p className="mt-3 flex items-center gap-1.5 text-[12.5px] font-semibold text-primary-700"><CheckCircle2 size={15} />{T('প্রতিটি সংখ্যা উৎসের সাথে মিলেছে', 'Every number matches its source')} <Tags list={['RULE']} /></p>
            : <Note tone="warn" className="mt-3">{T('উত্তরের কিছু সংখ্যা উৎসের সাথে মেলেনি। নিচের উৎস দেখে নিন, আর কৃষি কর্মকর্তাকে জিজ্ঞেস করুন।', 'Some numbers in this answer did not match a source. Check the sources below and ask your agriculture officer.')} <Tags list={['RULE']} /></Note>}
          {notes.length > 0 && (
            <ol className="mt-3 space-y-1 border-t border-primary-200/60 pt-3 text-[12.5px] text-ink/80">
              {notes.map((n) => (
                <li key={n.id} className="flex gap-2">
                  <span className="tabular font-semibold">[{num(n.n, lang)}]</span>
                  <span>{say(n.text)}{n.url && <a href={n.url} target="_blank" rel="noreferrer" className="ml-1 inline-flex items-center gap-0.5 text-primary-700 underline"><ExternalLink size={11} />{T('উৎস', 'source')}</a>}</span>
                </li>
              ))}
            </ol>
          )}
          <p className="mt-3 text-[12px] text-muted">
            {T('এটি এআই-এর লেখা প্রথম ধারণা। ওষুধ দেওয়ার আগে লেবেল পড়ুন ও কৃষি কর্মকর্তাকে জিজ্ঞেস করুন।', 'This is an AI-written first look. Read the label and ask your agriculture officer before any spray.')}
            {' '}<button type="button" onClick={() => { setRes(null); setQ(''); }} className="font-semibold text-primary-700 underline">{T('আরেকটি প্রশ্ন', 'Ask another')}</button>
          </p>
        </div>
      )}
    </Card>
  );
}
