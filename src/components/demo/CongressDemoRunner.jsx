// 180-second Congress Day Judge Demo & Offline Failover Simulation Toggle.
// Accessible from PublicLayout, OfficerLayout, and TestKit.jsx.
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate, useLocation } from 'react-router-dom';
import {
  Play, Pause, RotateCcw, WifiOff, Wifi, Clock, ArrowRight, X, Sparkles, ShieldAlert, CheckCircle2,
} from 'lucide-react';
import { useStore } from '../../store';
import { Card, Button } from '../ui';
import { ProvenanceBadges } from '../compliance/AiDisclosure';
import { num } from '../../engine/dates';
import { STORAGE_PREFIX } from '../../config/brand';
import JudgeSmsQrDemo from './JudgeSmsQrDemo';

const CHAPTERS = [
  {
    id: 'offline',
    window: '0:00–0:30',
    startSec: 0,
    endSec: 30,
    route: '/farmer',
    title: { bn: '১. অফলাইন ফেইলওভার ও ২৫ মৌসুমের ভিত্তি', en: '1. Offline Failover & 25-Season NASA Baseline' },
    desc: {
      bn: 'অফলাইন ফেইলওভার চালু করুন — নেটওয়ার্ক বন্ধ থাকলেও সংরক্ষিত পূর্বাভাস ও লোকাল ইঞ্জিন চলবে।',
      en: 'Toggle Offline Failover below — weather/river saved copy and deterministic engines keep running with zero network.',
    },
  },
  {
    id: 'awd',
    window: '0:30–1:00',
    startSec: 30,
    endSec: 60,
    route: '/farmer/today',
    title: { bn: '২. বোরো AWD ১৫ সেমি পানি-পাইপ ও FRG-2024', en: '2. Boro AWD 15cm Pani-Pipe & BARC FRG-2024' },
    desc: {
      bn: 'ভার্চুয়াল মাটি-পানি এস্টিমেটর, পানি-পাইপ লগ ও ডিএপি ১৮% নাইট্রোজেন ক্রেডিট দেখুন।',
      en: 'Inspect Virtual Soil-Water Estimator, 15 cm pani-pipe logs, and DAP 18% N credit unit converter.',
    },
  },
  {
    id: 'chokh',
    window: '1:00–1:30',
    startSec: 60,
    endSec: 90,
    route: '/farmer/doctor',
    title: { bn: '৩. চোখ প্রাক-নেতিয়ে পড়া (LRI+VPD) ও কনফর্মাল অ্যাবস্টেনশন', en: '3. Chokh Pre-Wilting (LRI+VPD) & Conformal Abstention' },
    desc: {
      bn: '২-ধাপ ভিশন, VPD ≥ ১.৫ kPa সতর্কতা ও অনিশ্চিত হলে কীটনাশক লুকিয়ে SAAO প্রেরণ।',
      en: '2-stage vision diagnosis, VPD >= 1.5 kPa pre-wilting alert, and SAAO escalation on low confidence.',
    },
  },
  {
    id: 'haor',
    window: '1:30–2:00',
    startSec: 90,
    endSec: 120,
    route: '/officer/alerts',
    title: { bn: '৪. হাওর ৭২ঘণ্টা SAR ফলব্যাক ও সুরক্ষা-এফএল', en: '4. 72h Haor SAR Fallback & Surakkha-FL (ε ≤ 0.5)' },
    desc: {
      bn: 'FFWC অফলাইন হলে S1 SAR + বরাক বৃষ্টি সতর্কতা এবং গোপনীয়তা-সুরক্ষিত পেস্ট রাডার।',
      en: 'FFWC->SAR flash-flood fallback, coastal salinity cultivars, and Surakkha-FL DP pest radar.',
    },
  },
  {
    id: 'chakra',
    window: '2:00–2:30',
    startSec: 120,
    endSec: 150,
    route: '/farmer/voice',
    openChakra: true, // the dialect picker and trace viewer live in the Chakra agent
    title: { bn: '৫. ৫ বাংলা উপভাষা, Red-Line গার্ড ও ১৮০-দিন ট্রেস', en: '5. 5 Bangla Dialects, Red-Line Guard & 180d Traces' },
    desc: {
      bn: 'আঞ্চলিক বাংলা, ২জি অপাস মোড, এবং চক্র এজেন্টের Langfuse-শৈলী ট্রেস দর্শক দেখুন।',
      en: 'Regional Bangla dialects, 2G Opus mode, 16123 IVR parity, and Chakra Trace & Latency Viewer.',
    },
  },
  {
    id: 'institutional',
    window: '2:30–3:00',
    startSec: 150,
    endSec: 180,
    route: '/officer/institutional',
    title: { bn: '৬. উপজেলা এক্সচেঞ্জ → সরাসরি ক্রেতা এসক্রো → QR পাসপোর্ট', en: '6. Upazila Exchange → Direct Buyer Escrow → QR Passport' },
    desc: {
      bn: 'উদ্বৃত্ত-ঘাটতি মানচিত্র, ৩-স্তর পুলড ট্রাক, bKash/Nagad এসক্রো ও SHA-256 QR পাসপোর্ট।',
      en: 'Surplus-deficit exchange, 3-tier pooled truck logistics, bKash/Nagad escrow & SHA-256 QR passport + Verra dMRV.',
    },
  },
];

// The run's clock lives outside React so jumping to a screen (which closes the dialog) does not reset it.
const TOTAL = 180;
let clock = { elapsed: 0, running: false };
let ticker = null;
const subs = new Set();
const emit = () => subs.forEach((f) => f());
const setClock = (patch) => { clock = { ...clock, ...patch }; emit(); };
function startTicker() {
  if (ticker) return;
  ticker = setInterval(() => {
    if (!clock.running) return;
    if (clock.elapsed + 1 >= TOTAL) { clearInterval(ticker); ticker = null; setClock({ elapsed: TOTAL, running: false }); return; }
    setClock({ elapsed: clock.elapsed + 1 });
  }, 1000);
}
const demoClock = {
  play() { if (clock.elapsed >= TOTAL) clock = { ...clock, elapsed: 0 }; setClock({ running: true }); startTicker(); },
  pause() { setClock({ running: false }); },
  reset() { if (ticker) { clearInterval(ticker); ticker = null; } setClock({ elapsed: 0, running: false }); },
  seek(sec) { setClock({ elapsed: Math.max(0, Math.min(TOTAL, sec)) }); },
};
const useClock = () => useSyncExternalStore((f) => { subs.add(f); return () => subs.delete(f); }, () => clock, () => clock);
const chapterAt = (sec) => Math.min(CHAPTERS.length - 1, Math.floor(sec / 30));
const fmt = (sec) => { const r = Math.max(0, TOTAL - sec); return `${String(Math.floor(r / 60)).padStart(2, '0')}:${String(r % 60).padStart(2, '0')}`; };
// The first-visit tour chooser would cover the demo screens, so a demo run marks both tours as already offered.
function quietTours() {
  try { localStorage.setItem('fs-farmer-tour-seen', '1'); localStorage.setItem(`${STORAGE_PREFIX}.officerTourSeen`, '1'); } catch { /* storage blocked */ }
}
function showChapter(ch, navigate) {
  quietTours();
  navigate(ch.route);
  if (ch.openChakra) setTimeout(() => window.dispatchEvent(new CustomEvent('open-chakra')), 700);
}

export const openCongressDemo = () => {
  if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent('open-congress-demo'));
};

export function CongressDemoTrigger({ className = '', dark = false }) {
  const { T, offlineFailover } = useStore();
  return (
    <button
      type="button"
      onClick={openCongressDemo}
      className={`inline-flex h-9 sm:h-10 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 sm:px-3 text-[12.5px] font-bold transition cursor-pointer active:scale-95 ${
        dark
          ? 'border-paddy-300/40 bg-paddy-400/15 text-paddy-200 hover:bg-paddy-400/25'
          : offlineFailover
            ? 'border-amber-300 bg-amber-50 text-amber-900 hover:bg-amber-100'
            : 'border-primary-200 bg-primary-50/90 text-primary-900 hover:bg-primary-100'
      } ${className}`}
      title={T('১৮০-সেকেন্ডের কংগ্রেস বিচারক ডেমো ও অফলাইন ফেইলওভার', '180s Congress Judge Demo & Offline Failover')}
      aria-label={T('১৮০-সেকেন্ডের কংগ্রেস বিচারক ডেমো ও অফলাইন ফেইলওভার', '180s Congress Judge Demo & Offline Failover')}
    >
      {offlineFailover ? <WifiOff size={14} className="text-amber-700" /> : <Sparkles size={14} />}
      <span className="hidden md:inline">{T('কংগ্রেস ডেমো (১৮০সে)', 'Judge Demo (180s)')}</span>
      <span className="hidden sm:inline md:hidden">{T('ডেমো', 'Demo')}</span>
    </button>
  );
}

function RunnerBody({ onClose }) {
  const { s, dispatch, T, L, offlineFailover, ffwcOfflineSim, toast } = useStore();
  const navigate = useNavigate();
  const lang = s.lang === 'bn' ? 'bn' : 'en';
  const { elapsed, running } = useClock();
  const activeIdx = chapterAt(elapsed);

  const goChapter = (ch) => {
    demoClock.seek(ch.startSec);
    showChapter(ch, navigate);
    if (onClose) onClose();
  };
  // Start runs the demo: it opens the current chapter's screen and closes this panel; the floating timer takes over.
  const start = () => {
    if (running) { demoClock.pause(); return; }
    demoClock.play();
    showChapter(CHAPTERS[chapterAt(clock.elapsed)], navigate);
    if (onClose) onClose();
  };

  const toggleOffline = () => {
    dispatch({ type: 'toggleOfflineFailover' });
    toast(
      !offlineFailover ? 'অফলাইন ফেইলওভার সিমুলেশন চালু (সংরক্ষিত কপি ব্যবহার হচ্ছে)' : 'লাইভ নেটওয়ার্ক মোড চালু',
      !offlineFailover ? 'Offline failover simulation ON (using saved copies)' : 'Live network mode restored',
    );
  };

  const toggleFfwc = () => {
    dispatch({ type: 'toggleFfwcOffline' });
    toast(
      !ffwcOfflineSim ? 'FFWC অফলাইন সিমুলেশন চালু (S1 SAR + বরাক ফলব্যাক সক্রিয়)' : 'FFWC গেজ অনলাইন মোড',
      !ffwcOfflineSim ? 'FFWC offline simulation ON (S1 SAR + Barak fallback active)' : 'FFWC gauge online mode restored',
    );
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Clock size={18} className="text-primary-700" />
          <h2 className="text-[18px] font-bold">{T('১৮০-সেকেন্ড কংগ্রেস ডে জাজ ডেমো রানার', '180-Second Congress Day Judge Demo')}</h2>
          <ProvenanceBadges list={['DEMO', 'SIMULATED']} />
        </div>
        {onClose && (
          <button type="button" onClick={onClose} aria-label={T('বন্ধ করুন', 'Close')} className="grid h-9 w-9 place-items-center rounded-full bg-black/5 hover:bg-black/10 cursor-pointer">
            <X size={17} />
          </button>
        )}
      </div>

      {/* Timer & Failover Controls */}
      <div className="grid gap-3 lg:grid-cols-[auto_1fr]">
        <div className="flex items-center gap-3 rounded-2xl border border-border bg-canvas px-4 py-3">
          <span className="font-mono text-[28px] font-bold tabular text-primary-900">
            {fmt(elapsed)}
          </span>
          <div className="flex gap-1.5">
            <Button onClick={start} className="!px-3 !py-2 text-[13px]">
              {running ? <><Pause size={15} />{T('বিরতি', 'Pause')}</> : <><Play size={15} />{T('চালু', 'Start')}</>}
            </Button>
            <Button variant="secondary" onClick={demoClock.reset} className="!px-3 !py-2 text-[13px]" aria-label={T('রিসেট', 'Reset')}>
              <RotateCcw size={15} />
            </Button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-amber-200 bg-amber-50/70 px-4 py-3">
          <button
            type="button"
            onClick={toggleOffline}
            aria-pressed={offlineFailover}
            className={`inline-flex min-h-[40px] items-center gap-2 rounded-xl px-3.5 py-2 text-[13px] font-bold transition cursor-pointer ${
              offlineFailover ? 'bg-amber-700 text-white shadow-sm' : 'bg-white text-ink ring-1 ring-border hover:bg-amber-100'
            }`}
          >
            {offlineFailover ? <WifiOff size={15} /> : <Wifi size={15} className="text-emerald-700" />}
            {offlineFailover ? T('অফলাইন ফেইলওভার: চালু (SIMULATED)', 'Offline Failover: ON (SIMULATED)') : T('অফলাইন ফেইলওভার টেস্ট করুন', 'Simulate Offline Failover')}
          </button>
          <button
            type="button"
            onClick={toggleFfwc}
            aria-pressed={ffwcOfflineSim}
            className={`inline-flex min-h-[40px] items-center gap-2 rounded-xl px-3.5 py-2 text-[13px] font-bold transition cursor-pointer ${
              ffwcOfflineSim ? 'bg-red-700 text-white shadow-sm' : 'bg-white text-ink ring-1 ring-border hover:bg-red-50'
            }`}
          >
            <ShieldAlert size={15} />
            {ffwcOfflineSim ? T('FFWC অফলাইন: S1 SAR সক্রিয়', 'FFWC Offline: S1 SAR Active') : T('FFWC->SAR ফলব্যাক টেস্ট', 'Simulate FFWC->SAR Fallback')}
          </button>
        </div>
      </div>

      <p className="text-[12.5px] leading-5 text-muted">{T('চালু চাপলে প্রতি ৩০ সেকেন্ডে পরের পাতা নিজে খুলবে; নিচে ভাসমান ঘড়ি থেকে থামানো বা এগোনো যায়। দুটি সুইচ শুধু অনুকরণ: নেটওয়ার্ক বা FFWC সত্যিই বন্ধ হয় না।', 'Start opens each screen in turn, 30 seconds each; pause or skip from the floating timer. The two switches only simulate: the network and FFWC are not really cut.')}</p>

      {/* 6 Timed Judge Chapters */}
      <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
        {CHAPTERS.map((ch, idx) => {
          const active = idx === activeIdx;
          const done = elapsed >= ch.endSec;
          return (
            <div
              key={ch.id}
              className={`flex flex-col justify-between rounded-2xl border p-3.5 transition ${
                active ? 'border-primary-500 bg-primary-50/70 shadow-sm' : 'border-border bg-white'
              }`}
            >
              <div>
                <div className="flex items-center justify-between gap-2 text-[11.5px] font-mono font-bold text-primary-800">
                  <span>{ch.window}</span>
                  {done && <CheckCircle2 size={14} className="text-emerald-700" />}
                </div>
                <h3 className="mt-1 text-[14.5px] font-bold text-ink">{ch.title[lang]}</h3>
                <p className="mt-1 text-[12.5px] leading-5 text-muted">{ch.desc[lang]}</p>
              </div>
              <button
                type="button"
                onClick={() => goChapter(ch)}
                className="mt-3 inline-flex min-h-[38px] items-center justify-between gap-1.5 rounded-xl bg-primary-700 px-3 py-1.5 text-[12.5px] font-bold text-white hover:bg-primary-800 cursor-pointer"
              >
                <span>{T('এই পাতায় যান', 'Jump to screen')}</span>
                <ArrowRight size={14} />
              </button>
            </div>
          );
        })}
      </div>
      <JudgeSmsQrDemo />
    </div>
  );
}

// While a run is going and the panel is closed: a small timer at the bottom left, and the next screen opened at each
// chapter boundary.
function FloatingTimer({ onOpen }) {
  const { T, L } = useStore();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const { elapsed, running } = useClock();
  const idx = chapterAt(elapsed);
  const last = useRef(idx);
  const publicRoute = ['/', '/games', '/play', '/farm', '/kids', '/testkit', '/login'].includes(pathname);
  useEffect(() => {
    // If someone returns to a public page while a judge demo is running, leave them there.
    // The demo may continue its clock, but it must not unexpectedly take over public browsing.
    if (running && !publicRoute && idx !== last.current) showChapter(CHAPTERS[idx], navigate);
    last.current = idx;
  }, [idx, running, navigate, publicRoute]);
  if (!running && (elapsed === 0 || elapsed >= TOTAL)) return null;
  const ch = CHAPTERS[idx];
  const onScreen = pathname === ch.route;
  return createPortal(
    <div className="fixed bottom-24 left-3 z-[1700] flex max-w-[calc(100vw-1.5rem)] items-center gap-2 rounded-2xl bg-primary-950/92 px-3 py-2 text-white shadow-2xl backdrop-blur sm:bottom-5" role="region" aria-label={T('ডেমো ঘড়ি', 'Demo timer')}>
      <button type="button" onClick={onOpen} className="min-w-0 text-left" title={T('ডেমো প্যানেল খুলুন', 'Open the demo panel')}>
        <span className="block font-mono text-[18px] font-bold tabular leading-5">{fmt(elapsed)}</span>
        <span className="block max-w-[46vw] truncate text-[11.5px] text-white/80 sm:max-w-[260px]">{L(ch.title)}{!onScreen && ` · ${T('অন্য পাতায়', 'off screen')}`}</span>
      </button>
      <button type="button" onClick={() => (running ? demoClock.pause() : demoClock.play())} className="grid h-9 w-9 place-items-center rounded-xl bg-white/15 hover:bg-white/25" aria-label={running ? T('বিরতি', 'Pause') : T('চালু', 'Resume')}>{running ? <Pause size={16} /> : <Play size={16} />}</button>
      <button type="button" onClick={() => { const n = Math.min(CHAPTERS.length - 1, idx + 1); demoClock.seek(CHAPTERS[n].startSec); if (!running) showChapter(CHAPTERS[n], navigate); }} disabled={idx === CHAPTERS.length - 1} className="grid h-9 w-9 place-items-center rounded-xl bg-white/15 hover:bg-white/25 disabled:opacity-40" aria-label={T('পরের অংশ', 'Next chapter')}><ArrowRight size={16} /></button>
      <button type="button" onClick={demoClock.reset} className="grid h-9 w-9 place-items-center rounded-xl bg-white/15 hover:bg-white/25" aria-label={T('ডেমো বন্ধ', 'Stop the demo')}><X size={16} /></button>
    </div>,
    document.body,
  );
}

export default function CongressDemoRunner({ inline = false }) {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (inline) return undefined;
    const handler = () => setOpen(true);
    window.addEventListener('open-congress-demo', handler);
    return () => window.removeEventListener('open-congress-demo', handler);
  }, [inline]);
  useEffect(() => {
    if (!open) return undefined;
    const k = (e) => { if (e.key === 'Escape') setOpen(false); };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [open]);

  if (inline) {
    return (
      <Card className="p-5">
        <RunnerBody />
      </Card>
    );
  }

  if (!open) return <FloatingTimer onOpen={() => setOpen(true)} />;

  return createPortal(
    <div className="fixed inset-0 z-[1800] flex items-center justify-center p-3 sm:p-5" role="dialog" aria-modal="true" aria-label="Congress Day Judge Demo">
      <div className="sheet-fade absolute inset-0 bg-primary-950/55 backdrop-blur-xs" onClick={() => setOpen(false)} />
      <div className="relative max-h-[90vh] w-full max-w-5xl overflow-y-auto rounded-[28px] border border-border bg-white p-5 shadow-2xl sm:p-6">
        <RunnerBody onClose={() => setOpen(false)} />
      </div>
    </div>,
    document.body,
  );
}
