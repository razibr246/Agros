// Proves a mobile number (or email) with a one-time code. The code travels by the best way this server has: SMS, the
// Agros Telegram bot, or email; on a developer's computer it is shown on the page and marked DEMO, and proves nothing.
import { useEffect, useRef, useState } from 'react';
import { CheckCircle2, Send, MessageSquareText, RotateCcw } from 'lucide-react';
import { Button } from '../ui';
import { FieldErr } from './roleUi';
import { useStore } from '../../store';
import { useAccounts } from '../../accounts/AccountsProvider';
import { normDigits } from '../../engine/landIds';
import { num } from '../../engine/dates';

const DIGITS = 6;

/** value: the number or address as typed. proof: { proof, confirmed, for } once done. onProof(p) reports it. */
export default function OtpBox({ kind = 'phone', value, valid, purpose = 'signup', proof, onProof }) {
  const { T, L, s } = useStore();
  const { channels, otpStart, otpVerify } = useAccounts();
  const [sent, setSent] = useState(null);
  const [code, setCode] = useState('');
  const [left, setLeft] = useState(0);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState(null);
  const input = useRef(null);
  const done = proof && proof.for === value;
  const pending = !done && sent && sent.for === value;

  useEffect(() => {
    if (!pending) return undefined;
    const tick = () => setLeft(Math.max(0, Math.ceil((sent.until - Date.now()) / 1000)));
    tick();
    const t = setInterval(tick, 1000);
    return () => clearInterval(t);
  }, [pending, sent?.until]);

  const ways = kind === 'email'
    ? [channels.email && 'email', channels.screen && 'screen']
    : [channels.sms && 'sms', channels.telegram && 'telegram', channels.screen && purpose !== 'reset' && 'screen'];
  const on = ways.filter(Boolean);
  const LABEL = {
    sms: T('এসএমএসে কোড নিন', 'Get the code by SMS'), telegram: T('টেলিগ্রামে কোড নিন', 'Get the code on Telegram'),
    email: T('ইমেইলে কোড নিন', 'Get the code by email'), screen: T('পর্দায় কোড দেখুন (ডেমো)', 'Show the code here (demo)'),
  };

  const start = async (channel) => {
    // Telegram opens in its own tab. The tab must open in the tap itself, or the browser blocks it as a pop-up.
    const tab = channel === 'telegram' ? window.open('', '_blank') : null;
    setBusy(true); setErr(null); setCode('');
    const r = await otpStart({ kind, value, channel, purpose });
    setBusy(false);
    if (!r.ok) { tab?.close(); setErr(L(r.message ?? { bn: 'কোড পাঠানো যায়নি', en: 'The code could not be sent' })); return; }
    if (tab && r.link) { tab.opener = null; tab.location.href = r.link; }
    setSent({ id: r.id, channel, link: r.link, demoCode: r.demoCode, for: value, until: Date.now() + (r.expiresIn ?? 300) * 1000 });
    setTimeout(() => input.current?.focus(), 60);
  };
  const check = async (typed) => {
    setBusy(true); setErr(null);
    const r = await otpVerify({ id: sent.id, code: typed, kind, value });
    setBusy(false);
    if (r.ok) { setSent(null); onProof({ proof: r.proof, confirmed: r.confirmed, for: value }); return; }
    setCode('');
    setErr(`${L(r.message ?? { bn: 'কোড মেলেনি', en: 'The code does not match' })}${r.left != null ? T(` আর ${num(r.left, 'bn')} বার চেষ্টা করা যাবে।`, ` ${r.left} tries left.`) : ''}`);
    input.current?.focus();
  };
  const type = (e) => {
    const v = normDigits(e.target.value).replace(/\D/g, '').slice(0, DIGITS);
    setCode(v);
    if (v.length === DIGITS && !busy) check(v);
  };

  if (done) {
    return <p className="flex items-center gap-1.5 text-[14px] font-semibold text-emerald-800" role="status"><CheckCircle2 size={17} />{proof.confirmed ? T('নিশ্চিত হয়েছে', 'Confirmed') : T('ডেমো কোড মিলেছে। নম্বরটি অফিস ফোন করে নিশ্চিত করবে।', 'The demo code matched. The office will confirm the number by phone.')}</p>;
  }
  if (!pending) {
    if (!on.length) return <p className="text-[13px] leading-5 text-muted">{purpose === 'reset' ? T('এখান থেকে এখন কোড পাঠানো যায় না। আপনার উপজেলা কৃষি অফিসে বলুন।', 'A code cannot be sent from here now. Ask your upazila agriculture office.') : kind === 'email' ? T('ইমেইলে কোড পাঠানো এখনো চালু হয়নি; ঠিকানাটি "নিশ্চিত নয়" লেখা থাকবে।', 'Codes by email are not on yet; the address is kept as "not confirmed".') : T('উপজেলা অফিস ফোন করে নম্বরটি নিশ্চিত করবে।', 'The upazila office will confirm the number by phone.')}</p>;
    return (
      <div>
        <div className="flex flex-wrap gap-2">
          {on.map((c, i) => <Button key={c} variant={i ? 'secondary' : 'primary'} disabled={!valid} loading={busy && i === 0} onClick={() => start(c)}><Send size={16} />{LABEL[c]}</Button>)}
        </div>
        {on[0] === 'telegram' && <p className="mt-2 text-[13px] leading-5 text-muted">{T('Agros-এর টেলিগ্রাম বট খুলবে। সেখানে "নিজের নম্বর দিন" চাপলে কোড আসবে। নম্বরটি এই মোবাইলেরই হতে হবে।', 'The Agros Telegram bot opens. Share your own number there and the code arrives. It must be this same mobile number.')}</p>}
        <FieldErr>{err}</FieldErr>
      </div>
    );
  }
  return (
    <div className="rounded-2xl bg-primary-50 p-4 ring-1 ring-primary-200">
      <label className="block">
        <span className="flex items-center gap-2 text-[14.5px] font-bold text-primary-950"><MessageSquareText size={17} />{{
          sms: T('এসএমএসে আসা ৬ অঙ্কের কোড লিখুন', 'Type the 6-digit code from the SMS'), telegram: T('টেলিগ্রামে আসা ৬ অঙ্কের কোড লিখুন', 'Type the 6-digit code from Telegram'),
          email: T('ইমেইলে আসা ৬ অঙ্কের কোড লিখুন', 'Type the 6-digit code from the email'), screen: T('নিচের কোডটি লিখুন', 'Type the code below'),
        }[sent.channel]}</span>
        {sent.demoCode && <span className="mt-2 block text-[13px] text-amber-950"><b className="mr-1.5 rounded bg-amber-300 px-1.5 py-0.5 text-[11px]">DEMO</b><b className="font-mono text-[17px] tracking-[.2em]" data-demo-code>{sent.demoCode}</b></span>}
        <input ref={input} value={code} onChange={type} inputMode="numeric" autoComplete="one-time-code" aria-label={T('৬ অঙ্কের কোড', '6-digit code')} disabled={left === 0}
          className="mt-2.5 h-14 w-full max-w-[250px] rounded-xl border-2 border-primary-300 bg-white px-4 font-mono text-[26px] font-bold tracking-[.34em] text-ink outline-none focus:border-primary-600 focus:ring-4 focus:ring-primary-500/15 disabled:opacity-50" />
      </label>
      <div className="mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[13px] text-muted">
        <span className="tabular">{left > 0 ? T(`${num(Math.floor(left / 60), 'bn')} মিনিট ${num(left % 60, 'bn')} সেকেন্ড বাকি`, `${Math.floor(left / 60)}m ${left % 60}s left`) : T('কোডের সময় শেষ', 'The code has expired')}</span>
        {sent.link && <a href={sent.link} target="_blank" rel="noopener noreferrer" className="font-bold text-primary-800 underline">{T('টেলিগ্রাম আবার খুলুন', 'Open Telegram again')}</a>}
        <button type="button" onClick={() => { setSent(null); setErr(null); }} className="inline-flex min-h-8 items-center gap-1 font-bold text-primary-800 underline"><RotateCcw size={13} />{T('নতুন কোড', 'New code')}</button>
      </div>
      <FieldErr>{err}</FieldErr>
    </div>
  );
}
