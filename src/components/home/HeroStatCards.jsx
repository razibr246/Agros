// The four key numbers under the home hero. Each number counts up when it comes into view and carries a small motion
// that shows what it measures, not a chart: households as homes lighting up, the sources as points joining a ring,
// the daily NASA years (from the provenance register) as a sweep along their rail, and the 10-year rotation as a wheel of seasons turning. The numbers
// themselves come from their records (BBS census, the provenance register); the pictures hold no other data.
import { useEffect, useRef, useState } from 'react';
import { Users, Database, CloudSun, RefreshCcw } from 'lucide-react';
import { useStore } from '../../store';
import { num } from '../../engine/dates';
import census from '../../data/region/census.json';
import { DATASETS } from '../../engine/provenance';

const CSS = `
.hs-card{--rx:0deg;--ry:0deg;--mx:50%;--my:50%;transform:perspective(900px) rotateX(var(--rx)) rotateY(var(--ry));transition:transform .35s cubic-bezier(.2,.7,.2,1),box-shadow .35s;transform-style:preserve-3d}
.hs-card:hover{box-shadow:0 22px 40px -18px rgba(22,60,30,.35),0 0 0 1px rgba(255,255,255,.9) inset}
.hs-card::before{content:"";position:absolute;inset:0;border-radius:inherit;background:radial-gradient(240px circle at var(--mx) var(--my),rgba(255,255,255,.75),transparent 45%);opacity:0;transition:opacity .3s;pointer-events:none}
.hs-card:hover::before{opacity:1}
.hs-card::after{content:"";position:absolute;inset:-1px;border-radius:inherit;padding:1px;background:conic-gradient(from var(--a,0deg),rgba(201,162,39,.0),rgba(201,162,39,.65),rgba(34,120,70,.55),rgba(201,162,39,.0) 40%);-webkit-mask:linear-gradient(#000 0 0) content-box,linear-gradient(#000 0 0);-webkit-mask-composite:xor;mask-composite:exclude;opacity:0;transition:opacity .4s;animation:hsSpin 5s linear infinite;pointer-events:none}
.hs-card:hover::after,.hs-card.in::after{opacity:1}
.hs-card.in::after{animation:hsSpin 5s linear infinite,hsFade 2.4s ease forwards}
@property --a{syntax:'<angle>';inherits:false;initial-value:0deg}
@keyframes hsSpin{to{--a:360deg}}
@keyframes hsFade{0%,60%{opacity:1}100%{opacity:0}}
.hs-rise{opacity:0;transform:translateY(14px);transition:opacity .45s cubic-bezier(.2,.7,.2,1) var(--d),transform .45s cubic-bezier(.2,.7,.2,1) var(--d)}
.hs-card.in .hs-rise{opacity:1;transform:none}
.hs-ic{animation:hsBob 4.5s ease-in-out infinite}
@keyframes hsBob{0%,100%{transform:translateY(0)}50%{transform:translateY(-2px)}}
.hs-home{transition:fill .5s,transform .5s;transform-origin:center bottom;transform-box:fill-box}
.hs-dot{transition:opacity .4s,transform .4s;transform-box:fill-box;transform-origin:center}
.hs-sweep{animation:hsSweep 3.6s cubic-bezier(.45,0,.55,1) infinite}
@keyframes hsSweep{0%{transform:translateX(0)}50%{transform:translateX(100%)}100%{transform:translateX(0)}}
.hs-wheel{animation:hsTurn 16s linear infinite;transform-origin:50% 50%;transform-box:fill-box}
@keyframes hsTurn{to{transform:rotate(360deg)}}
@media (prefers-reduced-motion: reduce){.hs-card,.hs-rise,.hs-home,.hs-dot{transition:none}.hs-card::after,.hs-ic,.hs-sweep,.hs-wheel{animation:none}.hs-rise{opacity:1;transform:none;filter:none}}
`;

const ease = (x) => 1 - (1 - x) ** 3;

// Counts 0 → target once `on`, over `ms`; reduced motion jumps straight there.
function useCount(target, on, ms = 1600) {
  const [v, setV] = useState(0);
  useEffect(() => {
    if (!on) return undefined;
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) { setV(target); return undefined; }
    let raf = 0; const t0 = performance.now();
    const tick = (now) => { const k = Math.min(1, (now - t0) / ms); setV(target * ease(k)); if (k < 1) raf = requestAnimationFrame(tick); };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [on, target, ms]);
  return v;
}

function Card({ i, on, icon: Icon, label, value, note, update, title, children }) {
  const ref = useRef(null);
  const move = (e) => {
    const el = ref.current; if (!el || e.pointerType === 'touch') return;
    const r = el.getBoundingClientRect(), x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height;
    el.style.setProperty('--ry', `${((x - 0.5) * 9).toFixed(2)}deg`); el.style.setProperty('--rx', `${((0.5 - y) * 9).toFixed(2)}deg`);
    el.style.setProperty('--mx', `${(x * 100).toFixed(1)}%`); el.style.setProperty('--my', `${(y * 100).toFixed(1)}%`);
  };
  const leave = () => { const el = ref.current; if (!el) return; el.style.setProperty('--rx', '0deg'); el.style.setProperty('--ry', '0deg'); };
  return (
    <div ref={ref} onPointerMove={move} onPointerLeave={leave} title={title}
      className={`hs-card glass surface-card relative overflow-hidden rounded-2xl px-4 pb-3.5 pt-3 text-center ${on ? 'in' : ''}`}>
      <div className="hs-rise flex items-center justify-center gap-1.5" style={{ '--d': `${i * 110}ms` }}>
        <Icon size={13} className="hs-ic text-paddy-600" style={{ animationDelay: `${i * 0.6}s` }} />
        <span className="font-mono text-[10px] font-bold uppercase tracking-widest text-paddy-700">{label}</span>
      </div>
      <span className="hs-rise font-display mt-0.5 block text-[26px] font-bold leading-tight text-primary-900 tabular" style={{ '--d': `${i * 110 + 80}ms` }}>{value}</span>
      <span className="hs-rise mt-0.5 block text-[12px] font-medium leading-snug text-muted" style={{ '--d': `${i * 110 + 160}ms` }}>{note}</span>
      <div className="hs-rise mx-auto mt-2 h-7 w-full max-w-[170px]" style={{ '--d': `${i * 110 + 240}ms` }} aria-hidden="true">{children}</div>
      {update && <span className="hs-rise mx-auto mt-2 block rounded-lg bg-paddy-50/80 px-2 py-1 text-[11px] font-medium leading-snug text-paddy-800 ring-1 ring-paddy-200/70" style={{ '--d': `${i * 110 + 320}ms` }}>{update}</span>}
    </div>
  );
}

export default function HeroStatCards() {
  const { T, s } = useStore();
  const lang = s.lang;
  const box = useRef(null);
  const [on, setOn] = useState(false);
  useEffect(() => {
    const el = box.current;
    if (!el || typeof IntersectionObserver === 'undefined') { setOn(true); return undefined; }
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { setOn(true); io.disconnect(); } }, { threshold: 0.35 });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  const hh = census.bangladesh.farmHouseholds;
  // the daily NASA POWER years, read from the provenance register so the card moves on with each data refresh
  const [y0, y1] = (DATASETS.find((x) => x.id === 'power')?.years ?? '2001–2025').split(/[–-]/).map(Number);
  const years = y1 - y0 + 1;
  const sources = DATASETS.filter((x) => x.kind !== 'DEMO' && x.id !== 'soiltest').length;
  const hhN = useCount(hh, on, 1800), srcN = useCount(sources, on, 1400), yrN = useCount(years, on, 1500), rotN = useCount(10, on, 1300);
  const lit = Math.round((hhN / hh) * 12), dots = Math.round(srcN), sweep = Math.round(yrN), turned = rotN / 10;

  return (
    <div ref={box} className="grid max-w-[920px] grid-cols-2 gap-3 sm:grid-cols-4">
      <style>{CSS}</style>
      <Card i={0} on={on} icon={Users} label={T('বিবিএস শুমারি', 'BBS CENSUS')} title={T('বিবিএস কৃষি শুমারি ২০১৯-এর চূড়ান্ত প্রতিবেদন (প্রকাশ ডিসেম্বর ২০২২): এখনো দেশের সর্বশেষ কৃষি শুমারি। নতুন: বিবিএস ক্ষুদ্র খাদ্য উৎপাদকের আয় ও উৎপাদনশীলতা জরিপ ২০২৫ (প্রকাশ ৪ আগস্ট ২০২৬, ১২,৮৭৯ পরিবারের নমুনা): খাদ্য উৎপাদকদের ৫৩.৬৫% ক্ষুদ্র', 'BBS Agriculture Census 2019, final report (released December 2022): still the latest agriculture census of the country. Newer: BBS Survey on Income and Productivity of Small-Scale Food Producers 2025 (published 4 Aug 2026, 12,879 households sampled): 53.65% of food producers are small-scale')}
        value={T(`${num(hhN / 1e7, 'bn', { dp: 2 })} কোটি`, `${num(hhN / 1e6, 'en', { dp: 1 })} million`)} note={T('কৃষক পরিবার · সর্বশেষ শুমারি (২০১৯)', 'farm households · latest census (2019)')}
        update={T('নতুন · বিবিএস জরিপ ২০২৫ (প্রকাশ আগস্ট ২০২৬): খাদ্য উৎপাদকদের ৫৩.৬৫% ক্ষুদ্র কৃষক', 'New · BBS survey 2025 (out Aug 2026): 53.65% of food producers are small-scale')}>
        <svg viewBox="0 0 170 28" className="h-full w-full">{Array.from({ length: 12 }, (_, k) => (
          <path key={k} className="hs-home" d={`M${4 + k * 14} 24v-8l5-5 5 5v8z`} fill={k < lit ? '#c9a227' : 'rgba(34,90,50,.15)'} style={{ transform: k < lit ? 'scale(1)' : 'scale(.85)' }} />
        ))}</svg>
      </Card>
      <Card i={1} on={on} icon={Database} label={T('উৎসের তালিকা', 'PROVENANCE')} title={T('প্রতিটি সংখ্যার উৎসের তালিকা', 'The register of where every number comes from')}
        value={num(Math.round(srcN), lang)} note={T('আসল তথ্যের উৎস, নাসাসহ', 'real data sources, NASA included')}>
        <svg viewBox="0 0 170 28" className="h-full w-full"><g className="hs-wheel" style={{ animationDuration: '40s' }}>{Array.from({ length: sources }, (_, k) => {
          const a = (k / sources) * Math.PI * 2;
          return <circle key={k} className="hs-dot" cx={85 + Math.cos(a) * 11} cy={14 + Math.sin(a) * 11} r="1.9" fill={k < dots ? '#227846' : 'rgba(34,90,50,.15)'} style={{ transform: k < dots ? 'scale(1)' : 'scale(.5)' }} />;
        })}</g><circle cx="85" cy="14" r="4" fill="#c9a227" /></svg>
      </Card>
      <Card i={2} on={on} icon={CloudSun} label="NASA POWER" title={T('নাসা পাওয়ার: প্রতিটি উপজেলার দৈনিক আবহাওয়া', 'NASA POWER: daily weather for each upazila')}
        value={T(`${num(Math.round(yrN), 'bn')} বছর`, `${Math.round(yrN)} years`)} note={T(`নাসার দৈনিক আবহাওয়া, ${num(y0, 'bn')}–${num(y1, 'bn')}`, `of daily NASA weather, ${y0}–${y1}`)}>
        <svg viewBox="0 0 170 28" className="h-full w-full">
          {Array.from({ length: years }, (_, k) => <rect key={k} x={6 + k * (154 / years)} y={k % 5 === 0 ? 6 : 10} width="2.4" height={k % 5 === 0 ? 12 : 8} rx="1" fill={k < sweep ? '#227846' : 'rgba(34,90,50,.15)'} style={{ transition: 'fill .3s' }} />)}
          <g className={on ? 'hs-sweep' : ''}><rect x="4" y="4" width="10" height="16" rx="3" fill="rgba(201,162,39,.35)" /></g>
          <text x="6" y="27" fontSize="5.5" fill="#7a6a3a" fontFamily="monospace">{y0}</text><text x="150" y="27" fontSize="5.5" fill="#7a6a3a" fontFamily="monospace">{y1}</text>
        </svg>
      </Card>
      <Card i={3} on={on} icon={RefreshCcw} label="ICBM + CMIP6" title={T('মাটির কার্বন (ICBM) আর জলবায়ু ভবিষ্যৎ (CMIP6) ধরে ১০ বছরের ফসলচক্র', 'Ten years of rotation with soil carbon (ICBM) and climate futures (CMIP6)')}
        value={T(`${num(Math.round(rotN), 'bn')} বছর`, `${Math.round(rotN)} years`)} note={T('ফসলচক্র আগে থেকে হিসাব', 'of crop rotation, worked out ahead')}>
        <svg viewBox="0 0 170 28" className="h-full w-full"><g className={on ? 'hs-wheel' : ''}>{Array.from({ length: 10 }, (_, k) => {
          const a0 = (k / 10) * Math.PI * 2 - Math.PI / 2, a1 = ((k + 0.82) / 10) * Math.PI * 2 - Math.PI / 2, R = 12;
          const p = (a) => `${(85 + Math.cos(a) * R).toFixed(2)} ${(14 + Math.sin(a) * R).toFixed(2)}`;
          return <path key={k} d={`M${p(a0)}A${R} ${R} 0 0 1 ${p(a1)}`} stroke={k / 10 < turned ? ['#c9a227', '#227846', '#5f9e6e'][k % 3] : 'rgba(34,90,50,.15)'} strokeWidth="4" fill="none" strokeLinecap="round" style={{ transition: 'stroke .3s' }} />;
        })}</g></svg>
      </Card>
    </div>
  );
}
