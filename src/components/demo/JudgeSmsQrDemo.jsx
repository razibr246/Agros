import { useEffect, useMemo, useRef, useState } from 'react';
import QRCode from 'qrcode';
import { QrCode, Smartphone, MessageCircle, Copy, Check, Send } from 'lucide-react';
import { useStore } from '../../store';
import { createSession, respond } from '../../voice/brain';
import { farmerSnapshot } from '../../voice/snapshot';
import { smsParts, smsSplit } from '../../engine/text';
import { num } from '../../engine/dates';

const PRESETS = [
  { id: 'water', bn: 'আজ কি জমিতে সেচ দেব?', en: 'Should I irrigate today?' },
  { id: 'banglish', bn: 'Aaj ki jomite sech dibo?', en: 'Aaj ki jomite sech dibo?' },
  { id: 'plan', bn: 'এই রবিতে কী লাগাব?', en: 'What should I plant this Rabi?' },
  { id: 'problem', bn: 'পাতায় কালো দাগ, কী করব?', en: 'Dark spots on leaves, what to do?' },
];

export default function JudgeSmsQrDemo() {
  const store = useStore();
  const { s, T, dialect } = store;
  const lang = s.lang;
  const session = useRef(createSession({ role: 'farmer', lang: 'bn', dialect }));

  const [query, setQuery] = useState(PRESETS[0].bn);
  const [phone, setPhone] = useState('');
  const [channel, setChannel] = useState('whatsapp'); // 'whatsapp' | 'sms'
  const [qrSvg, setQrSvg] = useState('');
  const [copied, setCopied] = useState(false);

  const replyText = useMemo(() => {
    try {
      const snap = farmerSnapshot(store);
      const out = respond(query, snap, session.current);
      return out?.reply || out?.text || 'Agros: আপনার জমির তথ্যের জন্য ধন্যবাদ। কৃষি অফিসের সাথে যোগাযোগ করুন।';
    } catch {
      return 'Agros: আপনার জমিতে সেচ ও আবহাওয়া অনুযায়ী পরামর্শ তৈরি হয়েছে।';
    }
  }, [query, store]);

  const parts = useMemo(() => smsSplit(replyText), [replyText]);
  const stats = useMemo(() => smsParts(replyText), [replyText]);

  const formattedMessage = useMemo(() => {
    const header = `Agros (${query.slice(0, 28)})`;
    return parts.length > 1
      ? parts.map((p, i) => `(${num(i + 1, 'bn')}/${num(parts.length, 'bn')}) ${p}`).join('\n')
      : `${header}: ${parts[0]}`;
  }, [parts, query]);

  const cleanPhone = phone.replace(/[^0-9+]/g, '');
  const targetUrl = useMemo(() => {
    const encoded = encodeURIComponent(formattedMessage);
    if (channel === 'whatsapp') {
      return cleanPhone ? `https://wa.me/${cleanPhone.replace(/^\+/, '')}?text=${encoded}` : `https://wa.me/?text=${encoded}`;
    }
    return cleanPhone ? `sms:${cleanPhone}?body=${encoded}` : `sms:?body=${encoded}`;
  }, [channel, cleanPhone, formattedMessage]);

  useEffect(() => {
    let alive = true;
    QRCode.toString(targetUrl, { type: 'svg', margin: 1, width: 144, color: { dark: '#0f291c', light: '#ffffff' } })
      .then((svg) => { if (alive) setQrSvg(svg); })
      .catch(() => { if (alive) setQrSvg(''); });
    return () => { alive = false; };
  }, [targetUrl]);

  const copyText = async () => {
    try {
      await navigator.clipboard.writeText(formattedMessage);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  return (
    <div className="rounded-2xl border border-primary-200 bg-primary-50/50 p-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="grid h-8 w-8 place-items-center rounded-xl bg-primary-700 text-white">
            <QrCode size={16} />
          </span>
          <div>
            <h3 className="text-[14.5px] font-bold text-ink">
              {T('বিচারকের ফোনে লাইভ বাংলা SMS / QR ডেমো', 'Interactive "Ping the Judge\'s Phone" SMS / QR Demo')}
            </h3>
            <p className="text-[11.5px] text-muted">
              {T('বাংলা বা বাংলিশ প্রশ্ন বেছে নিন — ফোনের ক্যামেরায় QR স্ক্যান করে আসল ৭০-অক্ষরের বাংলা পরামর্শ দেখুন।', 'Tap a Bangla/Banglish preset or type a query — scan the QR or tap Send to open the formatted 70-char Bangla advisory on your phone.')}
            </p>
          </div>
        </div>
        <div className="inline-flex rounded-full border border-border bg-white p-0.5 text-[11.5px] font-bold">
          <button
            type="button"
            onClick={() => setChannel('whatsapp')}
            className={`rounded-full px-2.5 py-1 cursor-pointer ${channel === 'whatsapp' ? 'bg-emerald-700 text-white' : 'text-muted'}`}
          >
            WhatsApp
          </button>
          <button
            type="button"
            onClick={() => setChannel('sms')}
            className={`rounded-full px-2.5 py-1 cursor-pointer ${channel === 'sms' ? 'bg-primary-700 text-white' : 'text-muted'}`}
          >
            SMS
          </button>
        </div>
      </div>

      <div className="grid gap-3 md:grid-cols-[1fr_auto]">
        <div className="space-y-2.5">
          <div className="flex flex-wrap gap-1.5">
            {PRESETS.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => setQuery(p.bn)}
                className={`rounded-full border px-2.5 py-1 text-[11.5px] font-semibold transition cursor-pointer ${
                  query === p.bn
                    ? 'border-primary-700 bg-primary-700 text-white'
                    : 'border-border bg-white text-ink hover:border-primary-300'
                }`}
              >
                {lang === 'bn' ? p.bn : p.en}
              </button>
            ))}
          </div>

          <div className="grid gap-2 sm:grid-cols-[1fr_180px]">
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              aria-label={T('বাংলা বা বাংলিশ প্রশ্ন', 'Bangla or Banglish query')}
              placeholder={T('প্রশ্ন লিখুন…', 'Type Bangla / Banglish…')}
              className="h-9 rounded-xl border border-border bg-white px-3 text-[13px] outline-none focus:border-primary-500"
            />
            <input
              type="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              aria-label={T('ফোন নম্বর (ঐচ্ছিক)', 'Phone number (optional)')}
              placeholder={T('+88017... (ঐচ্ছিক)', '+88017... (optional)')}
              className="h-9 rounded-xl border border-border bg-white px-3 text-[13px] outline-none focus:border-primary-500"
            />
          </div>

          <div className="rounded-xl border border-border bg-white p-3 text-[12.5px] space-y-1.5">
            <div className="flex items-center justify-between text-[11px] font-mono text-muted">
              <span>{T(`ইউনিকোড SMS ভাগ: ${num(parts.length, 'bn')} টি (${num(stats.units, 'bn')} অক্ষর)`, `Unicode UCS-2: ${parts.length} SMS part(s) · ${stats.units} chars`)}</span>
              <button type="button" onClick={copyText} className="inline-flex items-center gap-1 font-sans font-semibold text-primary-700 hover:underline cursor-pointer">
                {copied ? <><Check size={12} />{T('কপি হয়েছে', 'Copied')}</> : <><Copy size={12} />{T('কপি', 'Copy')}</>}
              </button>
            </div>
            <div className="space-y-1">
              {parts.map((part, i) => (
                <div key={i} className="rounded-lg bg-primary-50/70 px-2.5 py-1.5 text-ink leading-5">
                  {parts.length > 1 && <span className="mr-1.5 font-mono text-[11px] font-bold text-primary-700">({num(i + 1, 'bn')}/{num(parts.length, 'bn')})</span>}
                  {part}
                </div>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            <a
              href={targetUrl}
              target={channel === 'whatsapp' ? '_blank' : undefined}
              rel={channel === 'whatsapp' ? 'noopener noreferrer' : undefined}
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl bg-emerald-700 px-3.5 py-1.5 text-[12.5px] font-bold text-white hover:bg-emerald-800"
            >
              {channel === 'whatsapp' ? <MessageCircle size={14} /> : <Smartphone size={14} />}
              {channel === 'whatsapp' ? T('হোয়াটসঅ্যাপে পাঠান', 'Send via WhatsApp') : T('SMS অ্যাপে খুলুন', 'Open in SMS App')}
              <Send size={12} />
            </a>
          </div>
        </div>

        <div className="flex flex-col items-center justify-center rounded-2xl border border-border bg-white p-3 text-center">
          {qrSvg ? (
            <div
              aria-label={T('ফোনে খোলার QR কোড', 'QR code to open advisory on phone')}
              className="h-[144px] w-[144px]"
              dangerouslySetInnerHTML={{ __html: qrSvg }}
            />
          ) : (
            <div className="grid h-[144px] w-[144px] place-items-center text-[11px] text-muted">QR…</div>
          )}
          <span className="mt-1.5 text-[11px] font-semibold text-primary-900">
            {T('ফোনের ক্যামেরায় স্ক্যান করুন', 'Scan with phone camera')}
          </span>
        </div>
      </div>
    </div>
  );
}
