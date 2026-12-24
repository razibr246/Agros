// 180-second Congress Day Judge Demo & Offline Failover Simulation Toggle.
// Accessible from PublicLayout, OfficerLayout, and TestKit.jsx.
import { lazy, Suspense, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate, useLocation } from 'react-router-dom';
import {
  Play, Pause, RotateCcw, WifiOff, Wifi, Clock, ArrowRight, X, Sparkles, ShieldAlert, CheckCircle2,
} from 'lucide-react';
import { useStore } from '../../store';
import { Card, Button } from '../ui';
import { ProvenanceBadges } from '../compliance/AiDisclosure';
import { num } from '../../engine/dates';

// Loaded when the panel opens: it brings Chakra's offline brain and its 1.4 MB knowledge base, which no first visit needs.
const JudgeSmsQrDemo = lazy(() => import('./JudgeSmsQrDemo'));

// The same story as docs/DEMO_SCRIPT.md: one farmer, one field, one decision. Say only what the screen shows.
const CHAPTERS = [
  {
    id: 'today',
    window: '0:00–0:30',
    startSec: 0,
    endSec: 30,
    route: '/farmer',
    title: { bn: '১. রহিম আর তাঁর একটা জমি', en: '1. Rahim and his one field' },
    desc: {
      bn: 'আজ জমিতে কী করবেন: ফসল, সেচ, আবহাওয়ার ঝুঁকি। কৃষক নমুনা, আবহাওয়া আসল।',
      en: 'What to do on the field today: crop, water, weather risk. The farmer is a sample; the weather is real.',
    },
  },
  {
    id: 'decision',
    window: '0:30–1:00',
    startSec: 30,
    endSec: 60,
    route: '/farmer/plan',
    title: { bn: '২. কী লাগাবেন, কবে, কেন', en: '2. What to plant, when, and why' },
    desc: {
      bn: '২৫ মৌসুমের আবহাওয়ায় প্রতিটি ফসল আর তারিখ চালিয়ে একটা সিদ্ধান্ত, পাশে কারণ।',
      en: 'Every crop and date run through 25 seasons of weather, then one decision with its reasons.',
    },
  },
  {
    id: 'check',
    window: '1:00–1:30',
    startSec: 60,
    endSec: 90,
    route: '/docs',
    section: 'answer-check',
    title: { bn: '৩. AI-কে ভুল বলান', en: '3. Make the AI wrong' },
    desc: {
      bn: 'ভুল তারিখ বা কীটনাশকের মাত্রা বসান: কৃষকের কাছে যাওয়ার আগেই আটকায়।',
      en: 'Put in a wrong date or a spray dose: it is stopped before the farmer sees it.',
    },
  },
  {
    id: 'unsure',
    window: '1:30–2:00',
    startSec: 90,
    endSec: 120,
    route: '/farmer/doctor',
    title: { bn: '৪. ছবি দেখে নিশ্চিত না হলে', en: '4. When a photo is not clear' },
    desc: {
      bn: 'রোগ আন্দাজ করে না; "নিশ্চিত নই" বলে কৃষি কর্মকর্তার কাছে পাঠায়।',
      en: 'It does not guess a disease. It says “not sure” and sends the photo to the agriculture officer.',
    },
  },
  {
    id: 'officer',
    window: '2:00–2:30',
    startSec: 120,
    endSec: 150,
    route: '/officer/triage',
    title: { bn: '৫. কর্মকর্তা আগে কোন জমি দেখবেন', en: '5. Which farms the officer sees first' },
    desc: {
      bn: 'ঝুঁকির জমি ওপরে। কর্মকর্তা অনুমোদন না দিলে অফিসের নামে কোনো বার্তা যায় না।',
      en: 'Farms at risk come first. No message goes out in the office’s name until the officer approves it.',
    },
  },
  {
    id: 'cost',
    window: '2:30–3:00',
    startSec: 150,
    endSec: 180,
    route: '/business',
    title: { bn: '৬. খরচ কত, টাকা দেবে কে', en: '6. What it costs and who pays' },
    desc: {
      bn: 'কৃষকের জন্য বিনা মূল্যে। একটি AI উত্তরের খরচ মাপা; বাকিটা পাইলটে যাচাই হবে।',
      en: 'Free for farmers. The cost of one AI answer is measured; the rest is for the pilot to test.',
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
function showChapter(ch, navigate) {
  navigate(ch.route);
  if (!ch.section) return;
  let tries = 0; // the page loads on its own, so look until the part is there
  const look = () => {
    const el = document.getElementById(ch.section);
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    else if (++tries < 25) setTimeout(look, 200);
  };
  setTimeout(look, 400);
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
      className={`inline-flex h-9 sm:h-10 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 text-[12.5px] font-bold transition cursor-pointer active:scale-95 ${
        dark
          ? 'border-paddy-300/40 bg-paddy-400/15 text-paddy-200 hover:bg-paddy-400/25'
          : offlineFailover
            ? 'border-amber-300 bg-amber-50 text-amber-900 hover:bg-amber-100'
            : 'border-primary-200 bg-primary-50/90 text-primary-900 hover:bg-primary-100'
      } ${className}`}
      title={T('তিন মিনিটের ডেমো', 'Three-minute demo')}
      aria-label={T('তিন মিনিটের ডেমো', 'Three-minute demo')}
    >
      {offlineFailover ? <WifiOff size={14} className="text-amber-700" /> : <Sparkles size={14} />}
      <span className="hidden sm:inline">{T('ডেমো', 'Demo')}</span>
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
      !offlineFailover ? 'নেট বন্ধের অনুকরণ চালু: সংরক্ষিত কপি দেখাচ্ছে' : 'লাইভ নেটওয়ার্ক মোড চালু',
      !offlineFailover ? 'Offline simulation on: showing saved copies' : 'Live network mode restored',
    );
  };

  const toggleFfwc = () => {
    dispatch({ type: 'toggleFfwcOffline' });
    toast(
      !ffwcOfflineSim ? 'হাওরের বন্যার মহড়া চালু' : 'মহড়া বন্ধ',
      !ffwcOfflineSim ? 'Haor flood practice on' : 'Practice off',
    );
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Clock size={18} className="text-primary-700" />
          <h2 className="text-[18px] font-bold">{T('তিন মিনিটের ডেমো', 'The three-minute demo')}</h2>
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
            {offlineFailover ? T('নেট বন্ধ ধরে চলছে (অনুকরণ)', 'Running as if offline (simulated)') : T('নেট বন্ধ ধরে দেখুন', 'Try it as if offline')}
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
            {ffwcOfflineSim ? T('হাওরের বন্যার মহড়া চলছে (অনুকরণ)', 'Haor flood practice is on (simulated)') : T('হাওরের বন্যার মহড়া দেখুন', 'Practise a haor flood')}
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
      <Suspense fallback={null}><JudgeSmsQrDemo /></Suspense>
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
