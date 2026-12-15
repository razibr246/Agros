// The moving backdrop of the "Sell my crop" hero: the drawn evening scene (SellScene.jsx, no photos) with a film look,
// the four steps of a sale and the crop's own price chips. All SVG + CSS (index.css "Sell my crop hero film"), so it costs no
// download. It pauses on the button and when the tab is hidden, and stands still for anyone who asks for reduced motion.
import { useEffect, useState } from 'react';
import { Pause, Play } from 'lucide-react';
import { useStore } from '../../store';
import SellScene, { SellForeground } from './SellScene';

const STEPS = [
  { bn: 'ফসল পাকছে', en: 'The crop ripens' },
  { bn: 'কাটা ও মাড়াই', en: 'Cut and threshed' },
  { bn: 'গাড়িতে তোলা', en: 'Loaded on the cart' },
  { bn: 'ন্যায্য দামে বিক্রি', en: 'Sold at a fair price' },
];
const STEP_MS = 5000;

const reducedMotion = () => typeof window !== 'undefined' && Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);

// chips: [{ label, value }] floating on the right on wide screens (the numbers come from the page, with its tags).
export default function SellHeroFilm({ chips = [] }) {
  const { T } = useStore();
  const [still] = useState(reducedMotion);
  const [paused, setPaused] = useState(false);
  const [hidden, setHidden] = useState(false);
  const [step, setStep] = useState(0);

  useEffect(() => {
    const vis = () => setHidden(document.hidden);
    document.addEventListener('visibilitychange', vis);
    return () => document.removeEventListener('visibilitychange', vis);
  }, []);
  const run = !paused && !hidden && !still;
  // The active step's progress bar is the clock, so a pause holds both.
  const next = () => setStep((i) => (i + 1) % STEPS.length);

  return (
    <div className={`sell-film absolute inset-0 ${run ? '' : 'is-paused'}`}>
      <SellScene />
      <SellForeground />
      {/* Film look: a warm grade, grain and a vignette, each a still layer */}
      <div className="sell-grade pointer-events-none absolute inset-0" />
      <div className="sell-grain pointer-events-none absolute inset-0" />
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_60%_45%,transparent_45%,rgb(5_20_12/0.55)_100%)]" />

      {/* Shade for the text */}
      <div className="absolute inset-0 bg-gradient-to-r from-primary-950/85 via-primary-950/45 to-transparent" />

      {chips.length > 0 && (
        <div className="pointer-events-none absolute right-6 top-6 hidden flex-col items-end gap-2 lg:flex">
          {chips.map((c, k) => (
            <div key={c.label} className="sell-chip rounded-2xl bg-white/90 px-3.5 py-2 text-right text-primary-950 shadow-lg ring-1 ring-white/60 backdrop-blur" style={{ animationDelay: `${0.25 + k * 0.18}s, ${k * 0.9}s` }}>
              <p className="text-[11.5px] font-bold uppercase tracking-wide text-primary-700">{c.label}</p>
              <p className="text-[19px] font-bold leading-tight">{c.value}</p>
            </div>
          ))}
        </div>
      )}

      <div className="absolute inset-x-0 bottom-0 flex items-center gap-3 px-6 pb-4 sm:px-9">
        <div className="flex flex-1 gap-1.5">
          {STEPS.map((sc, i) => (
            <button key={sc.en} type="button" onClick={() => setStep(i)} className="flex-1 py-2" aria-label={T(sc.bn, sc.en)} aria-current={i === step}>
              <span className="block h-1 overflow-hidden rounded-full bg-white/30">
                <span key={`${step}-${i}`} className={`block h-full rounded-full bg-white ${i < step ? 'w-full' : i === step ? (still ? 'w-full' : 'sell-progress') : 'w-0'}`} style={i === step && !still ? { animationDuration: `${STEP_MS}ms` } : undefined} onAnimationEnd={i === step && !still ? next : undefined} />
              </span>
            </button>
          ))}
        </div>
        <span key={step} className="sell-caption hidden rounded-full bg-primary-950/70 ring-1 ring-white/25 px-3 py-1 text-[13px] font-bold text-white backdrop-blur sm:inline">{T(`${['১', '২', '৩', '৪'][step]}. ${STEPS[step].bn}`, `${step + 1}. ${STEPS[step].en}`)}</span>
        {!still && (
          <button type="button" onClick={() => setPaused((p) => !p)} className="grid h-8 w-8 place-items-center rounded-full bg-white/20 text-white ring-1 ring-white/40 backdrop-blur" aria-label={paused ? T('চালু করুন', 'Play') : T('থামান', 'Pause')} aria-pressed={paused}>
            {paused ? <Play size={14} /> : <Pause size={14} />}
          </button>
        )}
      </div>
    </div>
  );
}
