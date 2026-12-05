// The farmer's field assistant, two ways: as a phone call (call button, hands-free talk, keypad menu) or as a chat
// (mic and typing). One voice agent serves both, so switching keeps the conversation.
import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Phone, MessagesSquare, MapPin, Sprout, Droplets, Wheat, Send, ListChecks, Languages, SignalLow, Radio } from 'lucide-react';
import { useStore, soilData, demo } from '../../store';
import { PageHeader, Card, Note, Segmented, LABEL_STYLE, WATER_STYLE, Tags } from '../../components/ui';
import AiDisclosure, { ProvenanceBadges } from '../../components/compliance/AiDisclosure';
import { VoiceChat } from '../../voice/VoiceAssistant';
import PhoneCall, { KEY_MENU } from '../../voice/PhoneCall';
import { useVoiceAgent } from '../../voice/useVoiceAgent';
import { WATER_COLORS } from '../../engine/water';
import { fmtRange, bnDigits } from '../../engine/dates';
import { STORAGE_PREFIX } from '../../config/brand';
import { DIALECTS, DIALECT_META, normalizeDialect } from '../../voice/bn';
import { setLowBandwidthMode, detectNetworkProfile } from '../../voice/speech';
import { IVR_SHORTCODE, simulateBridgeTurn } from '../../voice/keymenu';
import { createSession } from '../../voice/brain';
import { farmerSnapshot } from '../../voice/snapshot';

const DIALECT_SAMPLES = {
  dhaka: 'আইজকা জমিতে সেচ লাগবো?',
  sylheti: 'আইজকু ক্ষেতত ফানি দেওন লাগবো?',
  rangpuri: 'হামার জমিতে কবে বিষ্টি হবে?',
  barishal: 'মোগো ধান ক্ষেত কিয়া লাগামু?',
  chittagonian: 'আঁর জমিনত পোঅ লাগছে, খিতা গইজ্জুম?',
};

const MODE_KEY = `${STORAGE_PREFIX}.voiceMode`;
const savedMode = () => { try { return localStorage.getItem(MODE_KEY) || 'phone'; } catch { return 'phone'; } };

// What the call is about, from the farmer's own plan, field and today's water, plus what was asked on this call.
function CallSummary({ v }) {
  const { T, L, farmer, chosen, decision, water, activeParcel, s } = useStore();
  const asked = v.messages.filter((m) => m.who === 'user');
  const sent = v.messages.filter((m) => m.who === 'bot' && m.effects > 0).length;
  const mine = s.requests.filter((r) => r.farmerId === farmer.id && r.status === 'open').length;
  const rows = [
    [MapPin, T('জমি', 'Field'), `${activeParcel ? `${L(activeParcel.name)}, ` : ''}${T(`${bnDigits(farmer.area_dec)} শতক`, `${farmer.area_dec} decimal`)}`],
    [Sprout, T('এই রবির পরামর্শ', 'This Rabi’s advice'), `${L(LABEL_STYLE[decision.label].short)}: ${L(chosen.crop.name)}`],
    [Droplets, T('আজকের সেচ', 'Water today'), `${L(WATER_STYLE[water.color])}, ${L(WATER_COLORS[water.color])}`],
    [Wheat, T('ফসল তোলা', 'Harvest'), fmtRange(chosen.hw.start, chosen.hw.end, s.lang)],
    [Send, T('খোলা অনুরোধ', 'Open requests'), T(`${bnDigits(mine)}টি${sent ? `, এই কলে পাঠানো ${bnDigits(sent)}টি` : ''}`, `${mine}${sent ? `, ${sent} sent on this call` : ''}`)],
  ];
  return (
    <Card className="p-5">
      <h2 className="text-[17px] font-bold">{T(`${L(farmer.name)}-এর কলের সারাংশ`, `Call summary for ${L(farmer.name)}`)}</h2>
      <p className="text-[13px] text-muted">{T('সহকারী এই তথ্য দেখেই উত্তর দেয়, নিজে কিছু বানায় না।', 'The assistant answers from exactly this; it makes nothing up.')}</p>
      <dl className="mt-3 grid gap-2 sm:grid-cols-2">
        {rows.map(([Icon, k, val]) => (
          <div key={k} className="rounded-xl bg-canvas px-3 py-2.5"><dt className="flex items-center gap-1.5 text-[12.5px] text-muted"><Icon size={14} className="text-primary-600" />{k}</dt><dd className="mt-0.5 text-[14.5px] font-semibold leading-5">{val}</dd></div>
        ))}
      </dl>
      <h3 className="mt-4 flex items-center gap-1.5 text-[14px] font-bold"><ListChecks size={15} className="text-primary-600" />{T('এই কলে যা জিজ্ঞেস করেছেন', 'Asked on this call')}</h3>
      {asked.length ? <ol className="mt-1.5 space-y-0.5 pl-5 text-[14px] text-ink/80" style={{ listStyleType: s.lang === 'bn' ? 'bengali' : 'decimal' }}>{asked.slice(-6).map((m) => <li key={m.id}>{m.text}</li>)}</ol>
        : <p className="mt-1 text-[13.5px] text-muted">{T('এখনো কিছু না। কল শুরু করে বলুন বা নম্বর চাপুন।', 'Nothing yet. Start the call and speak or press a key.')}</p>}
    </Card>
  );
}

export default function Voice() {
  const store = useStore();
  const { T, L, s, dispatch, dialect, lowBandwidth2g, clim } = store;
  const v = useVoiceAgent('farmer');
  const [mode, setModeState] = useState(savedMode);
  const [bridgeChannel, setBridgeChannel] = useState('ivr_16123');
  const [bridgeOut, setBridgeOut] = useState(null);
  const net = useMemo(() => detectNetworkProfile(), []);

  useEffect(() => {
    setLowBandwidthMode(lowBandwidth2g ? '2g' : 'standard');
  }, [lowBandwidth2g]);

  const setMode = (m) => { setModeState(m); try { localStorage.setItem(MODE_KEY, m); } catch { /* fine */ } v.setHandsFree(false); v.silence(); };
  const testBridge = (key = '1') => {
    const snap = farmerSnapshot(store, { clim, soilData, unions: demo.unions });
    const session = createSession({ role: 'farmer', lang: s.lang, dialect });
    const res = simulateBridgeTurn({
      key: bridgeChannel === 'ivr_16123' ? key : null,
      text: bridgeChannel === 'ivr_16123' ? '' : DIALECT_SAMPLES[dialect] ?? DIALECT_SAMPLES.dhaka,
      snap,
      session,
      channel: bridgeChannel === 'whatsapp' ? 'sms' : bridgeChannel,
      lang: s.lang,
    });
    setBridgeOut({ ...res, displayChannel: bridgeChannel });
  };
  const ex = [
    T('এই রবিতে কী লাগাব?', 'What should I plant this Rabi?'), T('আজ সেচ লাগবে?', 'Do I need to water today?'), T('ফসল কবে উঠবে, কত মণ হবে?', 'When is my harvest and how many maund?'),
    T('সবাই একসঙ্গে লাগালে দাম পড়বে?', 'Will prices fall if everyone plants together?'), T('এরপর কোন ফসল করব?', 'What comes after this crop?'), T('টমেটোর পাতায় দাগ পড়ছে', 'Brown spots on my tomato leaves'), T('এই হিসাব কোথা থেকে এল?', 'Where do these numbers come from?'),
  ];
  return (
    <div className="farmer-voice-page">
      <PageHeader eyebrow={T('কথা বলে জানুন', 'Ask by voice')} title={T('মাঠের সহকারী', 'Field assistant')}
        subtitle={T('ফোনের মতো কল করে কথা বলুন বা নম্বর চাপুন, অথবা চ্যাটে মাইক চেপে বা লিখে জিজ্ঞেস করুন। উত্তর আসে আপনার জমি আর ২৫ বছরের নাসা আবহাওয়ার হিসাব থেকে; কিছু পাঠানোর আগে আমি আপনার অনুমতি নিই।', 'Call it like a phone and talk or press keys, or use the chat with the mic or typing. Answers come from your field and 25 years of NASA weather; I always ask before sending anything.')} tags={['RULE']} />

      <AiDisclosure surface="voice_ivr" purpose="advisory" compact className="mb-4" />

      {/* 5 Regional Bangla Dialects + 2G Low-Bandwidth Opus Toggle */}
      <Card className="mb-5 p-4 sm:p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2 text-[14.5px] font-bold text-ink">
              <Languages size={16} className="text-primary-700" />
              {T('৫টি আঞ্চলিক বাংলা উপভাষা', '5 Regional Bangla Dialects')}
              <Tags list={['RULE']} />
            </div>
            <div className="mt-2 flex flex-wrap gap-1.5" role="radiogroup" aria-label={T('বাংলা উপভাষা নির্বাচন', 'Select Bangla dialect')}>
              {DIALECTS.map((d) => (
                <button
                  key={d}
                  type="button"
                  role="radio"
                  aria-checked={dialect === d}
                  onClick={() => dispatch({ type: 'setDialect', dialect: d })}
                  className={`min-h-[48px] rounded-xl border px-3 py-2 text-[13px] font-semibold cursor-pointer ${dialect === d ? 'border-primary-700 bg-primary-700 text-white' : 'border-border bg-white text-ink hover:bg-primary-50'}`}
                >
                  {L(DIALECT_META[d])}
                </button>
              ))}
            </div>
            <p className="mt-2 text-[12.5px] text-muted">
              {T('নমুনা প্রশ্ন:', 'Sample:')}{' '}
              <button type="button" onClick={() => v.send(DIALECT_SAMPLES[dialect])} className="font-semibold text-primary-800 underline cursor-pointer">
                “{DIALECT_SAMPLES[dialect]}”
              </button>
              {' → '}
              <span className="text-ink/80">{normalizeDialect(DIALECT_SAMPLES[dialect], dialect)}</span>
            </p>
          </div>

          <div className="shrink-0">
            <button
              type="button"
              onClick={() => dispatch({ type: 'toggleLowBandwidth2g' })}
              aria-pressed={lowBandwidth2g}
              className={`min-h-[48px] inline-flex items-center gap-2 rounded-xl border px-4 py-2.5 text-[13.5px] font-bold cursor-pointer ${lowBandwidth2g ? 'border-emerald-700 bg-emerald-700 text-white' : 'border-border bg-white text-ink hover:bg-canvas'}`}
            >
              <SignalLow size={16} />
              {lowBandwidth2g
                ? T('২জি ওপাস (Opus ১৬ kbps) চালু ✓', '2G Low-Bandwidth Opus (16 kbps) ON ✓')
                : T('২জি লো-ব্যান্ডউইথ ওপাস মোড', '2G Low-Bandwidth Opus Mode')}
            </button>
            <div className="mt-1 text-[11.5px] text-muted">
              {T(`নেটওয়ার্ক: ${net.effectiveType ?? 'স্বাভাবিক'} · ${lowBandwidth2g ? '৮৪% কম অডিও ডেটা' : 'স্বাভাবিক অডিও'}`, `Network: ${net.effectiveType ?? 'standard'} · ${lowBandwidth2g ? '~84% smaller Opus audio' : 'standard audio'}`)}
            </div>
          </div>
        </div>
      </Card>

      <div data-tour="voice-mode" className="mb-5 w-full max-w-md"><Segmented value={mode} onChange={setMode} className="grid w-full grid-cols-2"
        options={[{ value: 'phone', icon: Phone, label: T('ফোনে কল', 'Phone call') }, { value: 'chat', icon: MessagesSquare, label: T('চ্যাট (ফোন ছাড়া)', 'Chat (no phone)') }]} /></div>
      {mode === 'phone' ? (
        <div className="grid gap-6 lg:grid-cols-[1fr_1.05fr]" data-tour="voice-main">
          <PhoneCall v={v} />
          <div className="space-y-4">
            <CallSummary v={v} />
            <Card className="p-5">
              <h2 className="text-[16px] font-bold">{T('নম্বরের মেনু', 'Key menu')}</h2>
              <ul className="mt-2 grid grid-cols-2 gap-x-4 gap-y-1 text-[14px] text-ink/80">
                {[1, 2, 3, 4, 5, 6, 7, 8, 9, 0, '#', '*'].map((k) => <li key={k}><b className="inline-block w-5 text-primary-700">{typeof k === 'number' ? T(bnDigits(k), String(k)) : k}</b> {L(KEY_MENU[k])}</li>)}
              </ul>
              <p className="mt-3 text-[12.5px] leading-5 text-muted">{T('সাধারণ ফোন থেকে কল করার লাইনেও একই মেনু ও একই সহকারী চলে (services/voice-agent); এখানে সেটাই ব্রাউজারে।', 'The phone line for ordinary phones runs the same menu and the same assistant (services/voice-agent); this is it in the browser.')}</p>
            </Card>
          </div>
        </div>
      ) : (
        <div className="grid gap-6 lg:grid-cols-[1.5fr_1fr]" data-tour="voice-main">
          <VoiceChat v={v} />
          <div className="space-y-4">
            <Card className="p-5">
              <h2 className="text-[17px] font-bold">{T('যেমন বলতে পারেন', 'Things you can say')}</h2>
              <ul className="mt-2 space-y-1.5 text-[15px] text-ink/80">{ex.map((e) => <li key={e}><button type="button" onClick={() => v.send(e)} className="text-left hover:text-primary-700">“{e}”</button></li>)}</ul>
            </Card>
            <Note>{T('ফোন ছাড়া: মাইক চেপে বলুন বা লিখুন। ফোনের মতো চালাতে ওপরে "ফোনে কল" বেছে নিন।', 'Without a phone: tap the mic or type. To use it like a phone, pick "Phone call" above.')}</Note>
            <Link to="/farmer/help" className="inline-block text-[14px] font-semibold text-primary-700">{T('লিখে জানাতে চান? সাহায্য পাতা', 'Prefer to write? Help page')}</Link>
          </div>
        </div>
      )}

      {/* Transparently labeled SIMULATED 16123 IVR / WhatsApp Parity Bridge */}
      <Card className="mt-6 p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="flex items-center gap-2 text-[17px] font-bold text-ink">
            <Radio size={18} className="text-violet-700" />
            {T(`সিমুলেটেড ${bnDigits(IVR_SHORTCODE)} IVR ও হোয়াটসঅ্যাপ প্যারিটি ভিউ`, `SIMULATED ${IVR_SHORTCODE} IVR & WhatsApp Parity View`)}
          </h2>
          <ProvenanceBadges list={['SIMULATED']} />
        </div>
        <p className="mt-1 text-[13px] text-muted">
          {T('লাইভ টেলকো বা WhatsApp গেটওয়ে ছাড়াই একই ভয়েস/এসএমএস ব্রেন (voice/keymenu.js) কীভাবে ১৬১২৩ শর্টকোড ও হোয়াটসঅ্যাপে এক উত্তর দেয় তার অনুকরণ।', 'Simulated parity preview showing the same voice/SMS brain (voice/keymenu.js) answering across 16123 IVR DTMF and WhatsApp without a live telco gateway.')}
        </p>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          {[
            ['ivr_16123', T(`১৬১২৩ IVR (কী ১)`, `16123 IVR (Key 1)`)],
            ['whatsapp', T('হোয়াটসঅ্যাপ বট প্যারিটি', 'WhatsApp Bot Parity')],
            ['sms', T('এসএমএস ব্রিজ', 'SMS Bridge')],
          ].map(([ch, lbl]) => (
            <button
              key={ch}
              type="button"
              onClick={() => setBridgeChannel(ch)}
              className={`min-h-[48px] rounded-xl border px-3 py-2 text-[13px] font-semibold cursor-pointer ${bridgeChannel === ch ? 'border-violet-600 bg-violet-50 text-violet-900' : 'border-border bg-white text-ink'}`}
            >
              {lbl}
            </button>
          ))}
          <button
            type="button"
            onClick={() => testBridge('1')}
            className="min-h-[48px] rounded-xl bg-primary-700 px-4 py-2 text-[13px] font-bold text-white hover:bg-primary-800 cursor-pointer"
          >
            {T('প্যারিটি উত্তর চালান', 'Run Parity Turn')}
          </button>
        </div>
        {bridgeOut && (
          <div className="mt-3 rounded-xl border border-violet-200 bg-violet-50/50 p-3 text-[13.5px] leading-6">
            <div className="flex flex-wrap items-center justify-between gap-2 text-[12px] font-bold text-violet-900">
              <span>{T(`চ্যানেল: ${bridgeOut.displayChannel.toUpperCase()} · শর্টকোড ${bnDigits(bridgeOut.shortcode)}`, `Channel: ${bridgeOut.displayChannel.toUpperCase()} · Shortcode ${bridgeOut.shortcode}`)}</span>
              <ProvenanceBadges list={['SIMULATED']} />
            </div>
            <p className="mt-1 text-ink">{bridgeOut.say}</p>
            {bridgeOut.ivrMenu && <p className="mt-1 text-[12px] text-muted">{bridgeOut.ivrMenu}</p>}
          </div>
        )}
      </Card>
    </div>
  );
}
