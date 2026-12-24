// The picture beside "The weather is not what it used to be": one village in two weathers, cracked earth and flood, seen
// from the same camera and melting into each other along a slanting line. Both are 3D films made in Blender
// (scripts/build/film/shots.py, "drought" and "flood"), and the chip says so. The line follows the data: given `rain` (one
// Rabi season's NASA POWER rain and the 25-season range), a wet season widens the flood and a dry one the drought, and a
// chip names the season and its rain. The numbers come from the data, never from the picture. Everything holds still
// under "reduced motion".
import { useRef } from 'react';
import { useStore } from '../../store';
import Film from '../media/Film';

const CSS = `
@property --cs-x{syntax:'<percentage>';inherits:true;initial-value:50%}
.cs-root{--cs-x:50%;--px:0;--py:0;transition:--cs-x 1.6s cubic-bezier(.65,0,.25,1)}
.cs-wet{-webkit-mask-image:linear-gradient(102deg,transparent calc(var(--cs-x) - 4.5%),#000 calc(var(--cs-x) + 4.5%));mask-image:linear-gradient(102deg,transparent calc(var(--cs-x) - 4.5%),#000 calc(var(--cs-x) + 4.5%))}
.cs-far{transform:scale(1.05) translate3d(calc(var(--px) * -10px),calc(var(--py) * -6px),0);transition:transform .35s ease-out}
@keyframes cs-heat{0%,100%{opacity:.55;transform:scale(1)}50%{opacity:.9;transform:scale(1.08)}}
@keyframes cs-flash{0%,91%,100%{opacity:0}92%{opacity:.55}93.5%{opacity:.05}95%{opacity:.4}97%{opacity:0}}
@keyframes cs-chip{from{opacity:0;transform:translateY(-4px)}to{opacity:1;transform:none}}
@media (prefers-reduced-motion:reduce){.cs-root,.cs-root *{animation:none!important;transition:none!important}}
`;

export default function ClimateScene({ className = 'aspect-[16/9]', rain = null, paused = false }) {
  const { T } = useStore();
  const box = useRef(null);
  const onMove = (e) => {
    const r = box.current?.getBoundingClientRect(); if (!r) return;
    box.current.style.setProperty('--px', (((e.clientX - r.left) / r.width) - 0.5).toFixed(3));
    box.current.style.setProperty('--py', (((e.clientY - r.top) / r.height) - 0.5).toFixed(3));
  };
  const onLeave = () => { box.current?.style.setProperty('--px', '0'); box.current?.style.setProperty('--py', '0'); };
  // wetter season → the flood side widens (the line moves left); drier → the drought side widens
  const t = rain && rain.max > rain.min ? (rain.value - rain.min) / (rain.max - rain.min) : 0.5;
  return (
    <div ref={box} onPointerMove={onMove} onPointerLeave={onLeave} style={{ '--cs-x': `${(50 + (0.5 - t) * 52).toFixed(1)}%` }} className={`cs-root relative isolate w-full overflow-hidden bg-[#5b4a35] ${className}`}>
      <style>{CSS}</style>
      <div className="absolute inset-0" aria-hidden="true">
        <div className="cs-far absolute inset-0"><Film name="drought" paused={paused} /></div>
        <div className="absolute -left-[18%] -top-[45%] h-[120%] w-[75%] rounded-full mix-blend-screen" style={{ background: 'radial-gradient(closest-side,rgba(255,214,130,.75),rgba(255,180,80,.28) 45%,transparent)', animation: 'cs-heat 7s ease-in-out infinite' }} />
        <div className="cs-wet absolute inset-0">
          <div className="cs-far absolute inset-0"><Film name="flood" paused={paused} /></div>
          <div className="absolute inset-0" style={{ background: 'linear-gradient(rgba(28,38,56,.30),transparent 45%)' }} />
          <div className="absolute inset-0 mix-blend-screen" style={{ background: 'radial-gradient(60% 55% at 78% 0%,#dfe8ff,transparent)', opacity: 0, animation: paused ? 'none' : 'cs-flash 11s linear 3s infinite' }} />
        </div>
      </div>
      <div className="absolute bottom-3 left-3 max-w-[calc(100%-4.75rem)] rounded-2xl bg-black/50 px-3 py-1.5 text-[12px] leading-4 text-white/80 backdrop-blur-md">
        <span className="font-semibold text-white">{T('খরা ← → বন্যা', 'Drought ← → flood')}</span> · {T('3D চিত্র, সংখ্যাগুলো আসল', '3D illustration, real numbers')}
      </div>
      {rain && (
        <div className="absolute right-3 top-3 min-w-[150px] rounded-2xl bg-black/50 px-3 py-2 text-white backdrop-blur-md">
          <div className="text-[11px] font-semibold uppercase tracking-wide text-white/75">{T('রবি মৌসুম', 'Rabi season')} {rain.label}</div>
          <div key={rain.label} className="font-display text-[20px] font-bold leading-tight tabular" style={{ animation: 'cs-chip .5s both' }}>{rain.text}</div>
          <div className="mt-1.5 flex gap-[2px]" aria-hidden="true">{Array.from({ length: rain.n }, (_, i) => <span key={i} className={`h-1 flex-1 rounded-full ${i === rain.i ? 'bg-white' : i < rain.i ? 'bg-white/55' : 'bg-white/20'}`} />)}</div>
          <div className="mt-1 text-[10px] text-white/70">{T('নাসা পাওয়ার · সাত উপজেলার গড়', 'NASA POWER · seven-upazila average')}</div>
        </div>
      )}
    </div>
  );
}
