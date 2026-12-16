// A farm job, animated step by step (season ribbon on the farmer's plan): the tomato harvest, mung-bean sowing or
// Aman transplanting. Each scene is a pure function of loop time (tomato.js, mungbean.js, aman.js): it plays on a loop
// by itself, with no player controls, and the line under it names the stage and date. The frame is painted straight
// into the SVG without a React render. It runs only while it is on screen, and holds still for "reduced motion"
// (the checkbox above it, or the device setting).
import { useEffect, useRef, useState } from 'react';
import { Wind } from 'lucide-react';
import { clampProgress, dateAtProgress, stageAtProgress } from '../../engine/farmTimeline';
import { fmtBangla, fmtDate, num } from '../../engine/dates';
import { smooth } from '../../engine/motion';
import { SCENES } from './scenes';
import CinemaLayer from './CinemaLayer';

function useReducedMotion() {
  const [reduced, setReduced] = useState(() => typeof window !== 'undefined' && (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false));
  useEffect(() => {
    const media = window.matchMedia?.('(prefers-reduced-motion: reduce)');
    if (!media) return undefined;
    const update = () => setReduced(media.matches);
    media.addEventListener?.('change', update);
    return () => media.removeEventListener?.('change', update);
  }, []);
  return [reduced, setReduced];
}

export default function FarmworkScene({ kind, from, to, lang, T, onDateChange, standInFor = null }) {
  const sc = SCENES[kind];
  const { Art } = sc;
  const boxRef = useRef(null), artRef = useRef(null), seamRef = useRef(null), seamBox = useRef(null);
  const paint = useRef(null), paintSeam = useRef(null);
  const [reduced, setReduced] = useReducedMotion();
  const clock = useRef({ t: reduced ? sc.poster : 0, w: 0, loops: 0 });
  const [visible, setVisible] = useState(false);
  const [progress, setProgress] = useState(clock.current.t / sc.T);
  const stages = sc.stages;
  const stageIndex = stageAtProgress(progress, stages);
  const stage = stages[stageIndex];
  const selectedDate = dateAtProgress(from, to, progress);
  const date = lang === 'bn' ? fmtBangla(selectedDate, 'bn') : fmtDate(selectedDate, 'en');

  const draw = () => {
    const c = clock.current;
    paint.current?.(c.t, c.w, c.loops);
    // Scenes that cannot run on into their next loop (days pass between sowing and sprouting) dissolve into it.
    if (sc.seam && seamBox.current) {
      const k = smooth((c.t - (sc.T - sc.seam)) / sc.seam);
      seamBox.current.style.opacity = k.toFixed(3);
      if (k > 0) paintSeam.current?.(0, c.w, c.loops + 1);
    }
  };

  useEffect(() => {
    paint.current = sc.painter(artRef.current);
    paintSeam.current = sc.seam ? sc.painter(seamRef.current) : null;
    draw();
    if (import.meta.env.DEV) {
      (window.__fsFarmwork ||= {})[kind] = { T: sc.T, svg: () => artRef.current, seek: (t, w = t) => { clock.current.t = t; clock.current.w = w; draw(); } };
    }
    return () => { if (import.meta.env.DEV && window.__fsFarmwork) delete window.__fsFarmwork[kind]; };
  }, [kind]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const box = boxRef.current;
    if (!box || !('IntersectionObserver' in window)) { setVisible(true); return undefined; }
    const io = new IntersectionObserver(([e]) => setVisible(e.isIntersecting), { rootMargin: '80px' });
    io.observe(box);
    return () => io.disconnect();
  }, []);

  useEffect(() => {
    if (reduced || !visible) return undefined;
    let raf = 0, prev = performance.now(), lastUi = 0;
    const tick = (now) => {
      const dt = Math.min(0.1, (now - prev) / 1000);
      prev = now;
      const c = clock.current;
      c.t += dt; c.w += dt;
      if (c.t >= sc.T) { c.t -= sc.T; c.loops += 1; }
      draw();
      if (now - lastUi > 100) { lastUi = now; setProgress((old) => { const p = clampProgress(c.t / sc.T); return Math.abs(old - p) > 0.004 ? p : old; }); }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [reduced, visible, kind]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { onDateChange?.(selectedDate); }, [onDateChange, selectedDate]);


  return (
    <section ref={boxRef} className="overflow-hidden rounded-[22px] border border-primary-100 bg-[#f6f8ef]" aria-label={T(sc.title.bn, sc.title.en)}>
      <div className="flex flex-wrap items-center justify-between gap-3 px-4 pb-3 pt-4 sm:px-5">
        <div className="min-w-0">
          <h3 className="flex items-center gap-2 text-[16px] font-bold text-primary-950"><Wind size={17} className="text-primary-700" />{T(sc.action.bn, sc.action.en)}</h3>
          <p className="mt-0.5 text-[12.5px] text-muted">{T(`আজকের কাজ · ${stage.label.bn} · ${date}`, `Today’s action · ${stage.label.en} · ${date}`)}</p>
        </div>
        <label className="inline-flex items-center gap-2 text-[12px] font-medium text-muted">
          <input type="checkbox" checked={reduced} onChange={(e) => setReduced(e.target.checked)} className="accent-primary-700" />
          {T('কম নড়াচড়া', 'Reduced motion')}
        </label>
      </div>
      <div className="relative mx-3 overflow-hidden rounded-[17px] border border-white/80 bg-white shadow-inner sm:mx-4">
        <Art lang={lang} svgRef={artRef} />
        {sc.seam ? <div ref={seamBox} aria-hidden="true" className="pointer-events-none absolute inset-0" style={{ opacity: 0 }}><Art lang={lang} svgRef={seamRef} /></div> : null}
        <CinemaLayer kind={kind} paused={reduced || !visible} stageKey={stageIndex} stageLabel={T(stage.label.bn, stage.label.en)} stageNo={num(stageIndex + 1, lang)} />
      </div>
      <div className="px-4 pb-4 pt-3 sm:px-5">
        {/* the window's dates on one side, the step on the other; the row wraps on a narrow card instead of cutting words */}
        <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5 text-[10.5px] text-muted">
          <span>{T(`${sc.range.bn} · ${fmtBangla(from, 'bn')}`, `${sc.range.en} · ${fmtDate(from, 'en')}`)}{from === to ? '' : ` – ${lang === 'bn' ? fmtBangla(to, 'bn') : fmtDate(to, 'en')}`}</span>
          <span className="font-semibold text-primary-800">{T(stage.label.bn, stage.label.en)} · {num(stageIndex + 1, lang)}/{num(stages.length, lang)}</span>
        </div>
        <div className="mt-1.5 flex gap-1" aria-hidden="true">
          {stages.map((s, i) => {
            // the current step fills as it plays; done steps are full, later ones empty
            const end = stages[i + 1]?.at ?? 1;
            const k = i < stageIndex ? 1 : i > stageIndex ? 0 : Math.max(0, Math.min(1, (progress - s.at) / Math.max(0.001, end - s.at)));
            return (
              <span key={i} className={`relative h-1.5 flex-1 overflow-hidden rounded-full ${i === stageIndex ? 'bg-primary-100 shadow-[0_0_0_2px_rgba(22,101,52,.12)]' : 'bg-primary-100'}`}>
                <span className="absolute inset-y-0 left-0 rounded-full bg-gradient-to-r from-primary-600 to-primary-500 transition-[width] duration-150 ease-linear motion-reduce:transition-none" style={{ width: `${(k * 100).toFixed(1)}%` }} />
              </span>
            );
          })}
        </div>
        {standInFor && <p className="mt-1.5 text-[11px] text-muted">{T(`${standInFor.bn}-এর নিজস্ব অ্যানিমেশন এখনো নেই; সবচেয়ে কাছের কাজটি দেখানো হচ্ছে।`, `${standInFor.en} has no animation of its own yet; the closest work is shown.`)}</p>}
      </div>
    </section>
  );
}
