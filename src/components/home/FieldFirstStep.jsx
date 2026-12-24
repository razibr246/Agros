// The public home's "First step" section: the aerial photo with the example field acted out on it (FieldPinDemo), and
// beside it the three steps it acts out. While the section is in view the steps play in turn, 1 → 2 → 3, hold, then
// start over; the step being shown is lit in the list, with a bar that fills while it plays. Tapping a step shows that
// step and pauses the loop for a while. Off screen, or in a hidden tab, it waits; with reduced motion it shows all three
// at once, still. The card's className must stay fixed: Motion.jsx adds `is-in` to it (data-reveal), so the
// section's own state goes in data-on. The photo drifts in very slowly; the drawing moves with it, so it stays on the plot.
import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { ArrowRight, Layers, MapPinned, Ruler } from 'lucide-react';
import { Button, Tags } from '../ui';
import Photo from '../Photo';
import { useStore } from '../../store';
import { num } from '../../engine/dates';
import './FieldFirstStep.css';

const FieldPinDemo = lazy(() => import('./FieldPinDemo'));

// How long each step plays (ms); after step 3 the whole picture holds a little longer before the loop starts over.
const PLAY = [2800, 3300, 4200];
const HOLD = 3500, PAUSE_ON_TAP = 12000;

export default function FieldFirstStep() {
  const { s, T } = useStore();
  const lang = s.lang;
  const box = useRef(null);
  const [stage, setStage] = useState(0);
  const [cycle, setCycle] = useState(0);
  const [still, setStill] = useState(false);
  const [inView, setInView] = useState(false);
  const [pausedUntil, setPausedUntil] = useState(0);
  const [hovered, setHovered] = useState(false);
  const [visible, setVisible] = useState(() => typeof document === 'undefined' || !document.hidden);
  useEffect(() => {
    const on = () => setVisible(!document.hidden);
    document.addEventListener('visibilitychange', on);
    return () => document.removeEventListener('visibilitychange', on);
  }, []);

  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) { setStill(true); setStage(3); return undefined; }
    const el = box.current;
    if (!el) return undefined;
    const io = new IntersectionObserver(([e]) => setInView(e.isIntersecting), { threshold: 0.2 });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  // The loop: one timer per step, so a tap or leaving the screen simply stops the next one being set.
  useEffect(() => {
    if (still || !inView || hovered) return undefined;
    const wait = pausedUntil - Date.now();
    if (wait > 0) { const id = setTimeout(() => setPausedUntil(0), wait); return () => clearTimeout(id); }
    if (!visible) return undefined;
    if (stage === 0) { const id = setTimeout(() => { setStage(1); }, 250); return () => clearTimeout(id); }
    const ms = stage === 3 ? PLAY[2] + HOLD : PLAY[stage - 1];
    const id = setTimeout(() => {
      if (stage === 3) { setStage(0); setCycle((c) => c + 1); } else setStage(stage + 1);
    }, ms);
    return () => clearTimeout(id);
  }, [stage, inView, still, pausedUntil, visible, hovered]);

  const show = useCallback((n) => {
    if (still) return;
    setStage(n);
    setCycle((c) => c + 1);
    setPausedUntil(Date.now() + PAUSE_ON_TAP);
  }, [still]);

  const steps = [
    [MapPinned, T('জমিতে পিন বসান', 'Drop a pin on your field'), T('পিন টেনে সরান বা মানচিত্রে চাপ দিন; গ্রামের নাম বা ফোনের লোকেশন দিয়েও খোঁজা যায়।', 'Drag it or tap the map; or search a village, or use your phone’s location.')],
    [Ruler, T('জমির মাপ দিন', 'Enter the size'), T('শতক বা বিঘায়, যেটা আপনি জানেন।', 'In decimal or bigha, whichever you know.')],
    [Layers, T('বাকিটা অ্যাপ বের করে', 'The app works out the rest'), <>{T('কোন ইউনিয়ন, সেখানকার মাটি আর ২৫ বছরের নাসার আবহাওয়া।', 'Your union, its soil and 25 years of NASA weather.')} <Tags list={['MODEL']} /></>],
  ];
  const paused = pausedUntil > Date.now() || hovered;

  return (
    <section id="land" className="scroll-mt-20 py-16 sm:py-20">
      <div className="page-shell">
        <div ref={box} data-reveal data-on={inView || still ? '' : undefined} className="fs-card relative overflow-hidden rounded-[26px] bg-primary-950 shadow-[0_30px_60px_-30px_rgba(13,38,20,.55)]">
          <div className="relative aspect-[16/11] overflow-hidden sm:aspect-[16/8] lg:aspect-auto lg:h-[max(600px,50vw)] lg:max-h-[680px]">
            {/* photo and drawing drift together, so the outline stays on the plot */}
            <div className={`absolute inset-0 ${still ? '' : 'fs-drift'}`}>
              <Photo name="landParcels" fill focus="50% 50%" sizes="(min-width: 1200px) 1200px, 100vw" />
              <Suspense fallback={null}><FieldPinDemo stage={stage} cycle={cycle} still={still} /></Suspense>
            </div>
            <div className="pointer-events-none absolute inset-0 bg-[linear-gradient(180deg,rgba(13,38,20,0)_55%,rgba(13,38,20,.7)_100%)] lg:bg-[linear-gradient(270deg,rgba(13,38,20,0)_45%,rgba(13,38,20,.78)_100%)]" />
          </div>

          <div className="relative bg-primary-950 p-6 text-white sm:p-8 lg:absolute lg:inset-y-6 lg:left-6 lg:flex lg:w-[35%] lg:flex-col lg:justify-center lg:rounded-[24px] lg:border lg:border-white/15 lg:bg-primary-950/55 lg:p-7 lg:shadow-[inset_0_1px_0_rgba(255,255,255,.22),0_20px_50px_-20px_rgba(0,0,0,.6)] lg:backdrop-blur-xl xl:p-8">
            <p className="fs-in inline-flex w-fit items-center gap-1.5 rounded-full bg-white/12 px-3 py-1 text-[12.5px] font-semibold text-amber-200 ring-1 ring-white/15" style={{ '--i': 0 }}>
              <MapPinned size={14} />{T('প্রথম ধাপ', 'First step')}
            </p>
            <h2 className="fs-in mt-3 text-[28px] font-bold leading-tight sm:text-[34px]" style={{ '--i': 1 }}>{T('আগে নিজের জমিটা দেখিয়ে দিন', 'Start by showing us your field')}</h2>
            <p className="fs-in mt-2 text-[15.5px] leading-7 text-white/80" style={{ '--i': 2 }}>{T('উপগ্রহের ছবিতে জমিতে একটা পিন — বাকি হিসাব সেখান থেকেই।', 'One pin on the satellite map — the rest is worked out from there.')}</p>

            <ol onMouseEnter={() => setHovered(true)} onMouseLeave={() => setHovered(false)} className="fs-steps relative mt-5 space-y-1.5" aria-label={T('তিনটি ধাপ', 'Three steps')}>
              {/* the rail joining the three step icons, filled up to the step being shown */}
              <span aria-hidden="true" className="fs-rail" style={{ '--fill': still ? 1 : Math.max(0, stage - 1) / 2 }} />
              {steps.map(([Icon, head, body], i) => {
                const n = i + 1, active = !still && stage === n, done = still || stage > n;
                return (
                  <li key={i} className="fs-in" style={{ '--i': 3 + i }}>
                    <button type="button" onClick={() => show(n)} aria-pressed={active}
                      className={`fs-step group relative flex w-full gap-3 rounded-2xl px-2 py-2 text-left transition-colors duration-300 ${active ? 'bg-white/[.09]' : 'hover:bg-white/[.05]'}`}>
                      <span className={`fs-dot relative z-[1] grid h-9 w-9 shrink-0 place-items-center rounded-full ring-1 transition-all duration-500 ${active ? 'scale-110 bg-amber-300 text-primary-950 ring-amber-200 shadow-[0_0_0_6px_rgba(246,196,69,.18)]' : done ? 'bg-primary-700 text-amber-200 ring-white/25' : 'bg-primary-900 text-amber-200/80 ring-white/20'}`}>
                        <Icon size={17} />
                        <span className={`absolute -right-1 -top-1 grid h-4 w-4 place-items-center rounded-full text-[10px] font-bold transition-colors ${active ? 'bg-white text-primary-950' : 'bg-amber-400 text-primary-950'}`}>{num(n, lang)}</span>
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className={`block text-[15.5px] font-semibold leading-6 transition-colors ${active || done ? 'text-white' : 'text-white/85'}`}>{head}</span>
                        <span className={`block text-[14px] leading-6 transition-colors ${active ? 'text-white/85' : 'text-white/65'}`}>{body}</span>
                        {/* how far through this step the picture is */}
                        <span aria-hidden="true" className="mt-1.5 block h-[3px] overflow-hidden rounded-full bg-white/10" style={{ opacity: active ? 1 : 0 }}>
                          {active && <span key={`${cycle}-${n}`} className={`fs-bar block h-full rounded-full ${paused ? 'is-paused' : ''}`} style={{ animationDuration: `${n === 3 ? PLAY[2] + HOLD : PLAY[n - 1]}ms` }} />}
                        </span>
                      </span>
                    </button>
                  </li>
                );
              })}
            </ol>
            <p className="fs-in mt-2 pl-2 text-[12px] text-white/50" style={{ '--i': 6 }}>{still ? T('ছবিতে একটি উদাহরণ জমি', 'The photo shows an example field') : T('ছবিতে উদাহরণ চলছে · কোনো ধাপে চাপ দিয়ে দেখুন', 'Example playing on the photo · tap a step to see it')}</p>

            <div className="fs-in mt-5" style={{ '--i': 7 }}>
              <Button to="/farmer/farm" variant="light" className="fs-cta group/cta relative overflow-hidden px-5 py-3">
                <MapPinned size={18} />{T('মানচিত্রে জমি বাছাই করুন', 'Mark my field on the map')}
                <ArrowRight size={17} className="transition-transform duration-300 group-hover/cta:translate-x-1" />
              </Button>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
