// Messages between the customer and the truck driver for one trip, plus the driver's turn-by-turn directions. Quick
// messages show in the reader's own language; a typed note is kept as typed. The delivery code can never be sent
// (TT1_CODE). Rules: engine/tripTalk.js (tested). Transport: supply/trackBus.js (one browser in this build; a server
// route is needed between two phones, said on the panel).
import { useEffect, useMemo, useRef, useState } from 'react';
import { MessageCircle, Send, ChevronDown, Navigation, Bot, ShieldAlert } from 'lucide-react';
import { useStore } from '../../store';
import { useFmt } from '../../supply/useFmt';
import { Tags } from '../ui';
import { readTalk, publishTalk, subscribeTalk, readAt, markRead } from '../../supply/trackBus';
import { QUICK, SAMPLE_REPLY, makeMessage, mergeMessages, quickById, talkOpen, unread, directionsUrl, MAX_CHARS } from '../../engine/tripTalk';

const RULE_WORD = {
  TT1_CODE: { bn: 'ডেলিভারি কোড বার্তায় পাঠানো যায় না। মাল পেয়ে মুখে বলুন।', en: 'The delivery code cannot be sent in a message. Say it in person once the crop arrives.' },
  TT2_OPEN: { bn: 'এই ট্রিপের বার্তা বন্ধ।', en: 'Messages are closed for this trip.' },
  TT3_SIZE: { bn: `১–${MAX_CHARS} অক্ষর লিখুন।`, en: `Write 1–${MAX_CHARS} characters.` },
  TT4_WHO: { bn: 'শুধু এই ট্রিপের গ্রাহক ও চালক লিখতে পারেন।', en: 'Only this trip’s customer and driver can write here.' },
};

// me: 'customer' | 'driver'; meId: the customer's or the driver's id; sampleDriver: the driver is a sample (auto replies).
export default function TripTalk({ b, me, meId, sampleDriver = false, otherName }) {
  const { T, L } = useStore();
  const f = useFmt();
  const [msgs, setMsgs] = useState(() => readTalk(b.id));
  const [open, setOpen] = useState(false);
  const [text, setText] = useState('');
  const [err, setErr] = useState(null);
  const [seen, setSeen] = useState(() => readAt(b.id, me));
  const list = useRef(null);
  useEffect(() => subscribeTalk(b.id, (m) => setMsgs((x) => mergeMessages(x, [m]))), [b.id]);
  useEffect(() => {
    if (!open) return;
    const last = msgs.at(-1)?.at;
    if (last) { markRead(b.id, me, last); setSeen(last); }
    list.current?.scrollTo?.({ top: list.current.scrollHeight, behavior: 'smooth' });
  }, [open, msgs.length]); // eslint-disable-line react-hooks/exhaustive-deps
  const now = new Date().toISOString();
  const canWrite = talkOpen(b, now);
  const fresh = unread(msgs, me, seen);
  const dir = me === 'driver' ? directionsUrl(b) : null;
  const quick = QUICK[me];
  const clock = (iso) => new Date(iso).toLocaleTimeString(f.lang === 'bn' ? 'bn-BD' : 'en-GB', { hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Dhaka' });
  const words = (m) => (m.quick ? L(quickById(m.quick) ?? { bn: m.quick, en: m.quick }) : m.text);

  const send = (input) => {
    setErr(null);
    try {
      const at = new Date().toISOString();
      const m = makeMessage(b, { from: me, byId: meId, at, id: `${at}-${me}-${Math.random().toString(36).slice(2, 6)}`, ...input });
      publishTalk(b.id, m);
      setText('');
      // a sample driver answers a quick message after a moment (simulated)
      const reply = me === 'customer' && sampleDriver && input.quick && SAMPLE_REPLY[input.quick];
      if (reply) setTimeout(() => { const t2 = new Date().toISOString(); publishTalk(b.id, { id: `${t2}-driver-auto`, from: 'driver', quick: reply, at: t2, auto: true }); }, 2500);
    } catch (e) {
      const rule = String(e.message).match(/^(TT\d_[A-Z]+)/)?.[1];
      setErr(rule ? L(RULE_WORD[rule]) : e.message);
    }
  };
  const shown = useMemo(() => msgs.slice(-60), [msgs]);

  if (!b.driverId) return null;
  return (
    <div className="rounded-xl bg-white ring-1 ring-border">
      <div className="flex flex-wrap items-center gap-2 px-3 py-2">
        <button type="button" onClick={() => setOpen((v) => !v)} aria-expanded={open} className="inline-flex min-w-0 flex-1 items-center gap-2 text-left text-[14px] font-semibold">
          <MessageCircle size={17} className="shrink-0 text-primary-700" />
          <span className="truncate">{me === 'customer' ? T(`চালকের সঙ্গে বার্তা${otherName ? ` · ${otherName}` : ''}`, `Messages with the driver${otherName ? ` · ${otherName}` : ''}`) : T(`গ্রাহকের সঙ্গে বার্তা${otherName ? ` · ${otherName}` : ''}`, `Messages with the customer${otherName ? ` · ${otherName}` : ''}`)}</span>
          {fresh > 0 && <span className="shrink-0 rounded-full bg-coral-500 px-2 py-0.5 text-[11.5px] font-bold text-white">{f.n(fresh)} {T('নতুন', 'new')}</span>}
          {!fresh && msgs.length > 0 && !open && <span className="truncate text-[12.5px] font-normal text-muted">{words(msgs.at(-1))}</span>}
          <ChevronDown size={16} className={`ml-auto shrink-0 text-muted transition-transform ${open ? 'rotate-180' : ''}`} />
        </button>
        {dir && <a href={dir} target="_blank" rel="noopener noreferrer" className="inline-flex h-8 items-center gap-1 rounded-full bg-sky-600 px-3 text-[12.5px] font-semibold text-white hover:bg-sky-700"><Navigation size={14} />{['paid', 'at_pickup'].includes(b.state) ? T('তোলার জায়গার পথ', 'Directions to pickup') : T('নামানোর জায়গার পথ', 'Directions to drop')}</a>}
      </div>
      {open && (
        <div className="border-t border-border/60">
          <ol ref={list} className="max-h-64 space-y-1.5 overflow-y-auto bg-black/[.015] p-3" aria-live="polite">
            {!shown.length && <li className="py-4 text-center text-[13px] text-muted">{T('এখনো কোনো বার্তা নেই। নিচের দ্রুত বার্তা দিয়ে শুরু করুন।', 'No messages yet. Start with a quick message below.')}</li>}
            {shown.map((m) => {
              const mine = m.from === me;
              return (
                <li key={m.id} className={`flex ${mine ? 'justify-end' : 'justify-start'}`}>
                  <span className={`max-w-[80%] rounded-2xl px-3 py-1.5 text-[13.5px] leading-5 shadow-sm ${mine ? 'rounded-br-md bg-primary-700 text-white' : 'rounded-bl-md bg-white text-ink ring-1 ring-border'}`}>
                    {words(m)}
                    <span className={`mt-0.5 flex items-center gap-1 text-[10.5px] ${mine ? 'justify-end text-white/70' : 'text-muted'}`}>{m.auto && <><Bot size={11} />{T('স্বয়ংক্রিয় (নমুনা)', 'auto (sample)')} · </>}{clock(m.at)}</span>
                  </span>
                </li>
              );
            })}
          </ol>
          {canWrite ? (
            <div className="space-y-2 p-3">
              <div className="flex gap-1.5 overflow-x-auto pb-1">
                {quick.map((q) => <button key={q.id} type="button" onClick={() => send({ quick: q.id })} className="shrink-0 rounded-full bg-primary-50 px-3 py-1.5 text-[12.5px] font-medium text-primary-800 ring-1 ring-primary-100 transition hover:bg-primary-100">{L(q)}</button>)}
              </div>
              <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); if (text.trim()) send({ text }); }}>
                <input value={text} onChange={(e) => setText(e.target.value)} maxLength={MAX_CHARS} placeholder={T('বার্তা লিখুন…', 'Write a message…')} aria-label={T('বার্তা', 'Message')} className="h-10 min-w-0 flex-1 rounded-full bg-white px-4 text-[14px] ring-1 ring-border focus:outline-none focus:ring-2 focus:ring-primary-500" />
                <button type="submit" disabled={!text.trim()} aria-label={T('পাঠান', 'Send')} className="grid size-10 shrink-0 place-items-center rounded-full bg-primary-700 text-white transition hover:bg-primary-800 disabled:opacity-40"><Send size={16} /></button>
              </form>
              {err && <p className="flex items-start gap-1.5 text-[12.5px] text-red-700"><ShieldAlert size={14} className="mt-0.5 shrink-0" />{err}</p>}
              <p className="flex flex-wrap items-center gap-1.5 text-[11.5px] text-muted">
                {sampleDriver && me === 'customer' && <Tags list={['DEMO']} />}
                {sampleDriver && me === 'customer' ? T('নমুনা চালক কিছু দ্রুত বার্তার উত্তর নিজে দেন (সিমুলেশন)।', 'The sample driver answers some quick messages by itself (simulated).') : ''}
                {T(' ডেলিভারি কোড কখনো বার্তায় নয়। এই সংস্করণে বার্তা একই ব্রাউজারের ট্যাবে যায়; দুই ফোনে সার্ভার পথ লাগবে (এখনো নেই)।', ' Never the delivery code in a message. In this build messages travel between tabs of one browser; two phones need a server route (not built yet).')}
              </p>
            </div>
          ) : <p className="p-3 text-[12.5px] text-muted">{L(RULE_WORD.TT2_OPEN)}</p>}
        </div>
      )}
    </div>
  );
}
