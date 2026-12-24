// The harvest landscape between the home page and its footer: a delta village at golden hour, drawn on a canvas by
// art/paddy/scene.js. This file only runs it: it is laid out when it comes near the screen, plays only while it can be
// seen, bends to the pointer, and is a still picture for reduced motion. It always has one canvas pixel to each screen pixel (up
// to 2 a CSS pixel): a slow device redraws the crop less often instead of drawing it blurred. Decoration only: no data.
import { useEffect, useRef } from 'react';
import { makeSway } from './paddy/motion.js';
import { H, makeScene, drawScene } from './paddy/scene.js';
import { loadCrew, loadLand, release } from './paddy/crew.js';

const STILL = 9; // the instant shown when nothing may move
const INTRO = 2.6; // seconds the crop takes to rise when first seen

export function PaddyHorizonArt({ className = '' }) {
  const ref = useRef(null);
  useEffect(() => {
    const cv = ref.current, g = cv?.getContext('2d');
    if (!g) return undefined;
    const still = window.matchMedia('(prefers-reduced-motion: reduce)'), sway = makeSway();
    let scene = null, crew = null, land = null, every = 2, turn = 0, raf = 0, near = false, seen = false, last = 0, t = STILL, age = 0, par = 0, aim = 0, px = null, slow = 0, frames = 0, wait = 0, gone = false, asked = false;

    const build = () => {
      const { width: w, height: h } = cv.getBoundingClientRect(), dpr = window.devicePixelRatio || 1, d = dpr > 2 ? 2 : dpr;
      if (!w || !h || !land) return;
      const pw = Math.round(w * d), ph = Math.round(h * d), k = ph / H;
      if (scene && cv.width === pw && cv.height === ph) return;
      cv.width = pw; cv.height = ph; scene = makeScene(pw / k, k, land);
      if (!crew) loadCrew(k, { narrow: pw / k < 900 }).then((c) => { if (gone) release(c); else { crew = c; if (!raf) paint(); } }, () => {}); // without them it is an empty field, still whole
    };
    // redraw: which of the scene's three sheets (far, middle, near) to paint again; all of them unless told otherwise.
    const paint = (redraw) => drawScene(g, scene, t, { sway: sway.at, par, crew, redraw, grow: still.matches ? 1 : Math.min(1, age / INTRO) });
    const frame = (now) => {
      const ms = last ? now - last : 16; last = now;
      const dt = Math.min(0.05, ms / 1000);
      t += dt; age += dt; sway.step(dt); par += (aim - par) * Math.min(1, dt * 2.4);
      turn++; paint([turn % every === 0, turn % every === 1, turn % every === 1]);
      // Judge the speed over 45 frames, leaving out pauses such as a hidden tab.
      if (ms < 250) { slow += ms; frames++; }
      if (frames === 45) { if (slow / frames > 22 && every < 5) every++; slow = 0; frames = 0; }
      raf = requestAnimationFrame(frame);
    };
    const play = () => { if (!raf && seen && scene && !still.matches) { last = 0; paint(); raf = requestAnimationFrame(frame); } };
    const stop = () => { cancelAnimationFrame(raf); raf = 0; };
    const ready = () => {
      if (gone || scene) return;
      if (!land) { // the country first: without its pictures there is nothing to lay out
        if (!asked) { asked = true; const h = cv.getBoundingClientRect().height, d = Math.min(2, window.devicePixelRatio || 1); loadLand((h * d) / H).then((l) => { if (gone) release(l); else { land = l; ready(); } }); }
        return;
      }
      build(); if (scene) { if (still.matches) paint(); play(); }
    };

    const close = new IntersectionObserver(([e]) => { near = e.isIntersecting; if (near) ready(); }, { rootMargin: '500px 0px' });
    const view = new IntersectionObserver(([e]) => { seen = e.isIntersecting; if (seen) { ready(); play(); } else stop(); }, { threshold: 0.02 });
    close.observe(cv); view.observe(cv);
    const size = new ResizeObserver(() => { clearTimeout(wait); wait = setTimeout(() => { if (scene) { build(); paint(); } else if (near) ready(); }, 140); });
    size.observe(cv);

    const move = (e) => {
      if (!raf || e.pointerType === 'touch') return;
      const r = cv.getBoundingClientRect();
      aim = -((e.clientX - r.left) / r.width - 0.5) * 2;
      if (e.clientY < r.top || e.clientY > r.bottom + 30) { px = null; return; }
      if (px != null) sway.push((e.clientX - r.left) / r.width, Math.max(-1.3, Math.min(1.3, (e.clientX - px) * 0.05)));
      px = e.clientX;
    };
    const motion = () => { stop(); if (scene) paint(); play(); };
    window.addEventListener('pointermove', move, { passive: true });
    still.addEventListener?.('change', motion);
    return () => { gone = true; stop(); release(crew); release(land); clearTimeout(wait); close.disconnect(); view.disconnect(); size.disconnect(); window.removeEventListener('pointermove', move); still.removeEventListener?.('change', motion); };
  }, []);
  return (
    <div className={`pointer-events-none relative z-10 w-full overflow-hidden select-none ${className}`} aria-hidden="true">
      <canvas ref={ref} className="hz-art block h-[210px] w-full sm:h-[270px] lg:h-[clamp(300px,23.5vw,430px)]" />
    </div>
  );
}
