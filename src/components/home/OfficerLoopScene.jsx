// "Your agriculture officer, in the loop", as a short 3D film made in Blender (scripts/build/film/shots.py): a farmer
// photographs a leaf in the paddy, a satellite passes and the fields lie below it, the officer works before the upazila
// office, the village by its river gets the message. What the app does is drawn over it: a report leaves the field; the
// satellite grid lies down over the fields while the officer reviews; the signed advice comes back; one advisory reaches
// the neighbours. The film's own clock drives everything (onTime), so the drawing can never drift from the picture, and
// the parent is told which phase is playing so its step cards light up. The people, the office and the figures on the
// cards are made up, and the picture says so.
import { useCallback, useRef, useState } from 'react';
import { BellRing, Camera, Check, CloudRain, Leaf, MapPin, MessageSquareText, Phone, Satellite, ShieldCheck, Smartphone } from 'lucide-react';
import { useStore } from '../../store';
import Film, { film, calm } from '../media/Film';

export const PHASES = ['report', 'review', 'advice', 'alert'];
const { starts, seconds, shots = PHASES } = film('officer'), PART_OF = { orbit: 'review', fields: 'review' }; // the review is two shots: the satellite, then the land under it
const phaseAt = (t) => { let i = 0; starts.forEach((s, k) => { if (t >= s) i = k; }); return t > seconds - 0.3 ? PHASES[0] : PART_OF[shots[i]] ?? shots[i]; };
const GROUND = +(starts[shots.indexOf('fields')] - starts[shots.indexOf('orbit')] || 0).toFixed(2); // seconds into the review when the fields appear

const CSS = `
@keyframes of-in{from{opacity:0;transform:translate3d(0,14px,0) scale(.96)}to{opacity:1;transform:none}}
@keyframes of-side{from{opacity:0;transform:perspective(700px) translate3d(40px,0,-80px) rotateY(-28deg)}to{opacity:1;transform:perspective(700px) rotateY(-7deg)}}
@keyframes of-flash{0%{opacity:0}4%{opacity:.85}22%,100%{opacity:0}}
@keyframes of-frame{0%{opacity:0;transform:scale(1.35)}100%{opacity:1;transform:none}}
@keyframes of-lock{0%,55%{border-color:rgba(255,255,255,.95)}65%,100%{border-color:#ffd76a}}
@keyframes of-shot{0%{opacity:0;transform:perspective(700px) translate3d(0,60px,0) scale(.5)}22%{opacity:1;transform:perspective(700px) rotateX(8deg) rotateY(-10deg) scale(1)}58%{opacity:1;transform:perspective(700px) rotateX(8deg) rotateY(-6deg) scale(1)}100%{opacity:0;transform:perspective(700px) translate3d(150px,-210px,-420px) rotateY(24deg) scale(.55)}}
@keyframes of-grid{from{opacity:0}to{opacity:1}}
@keyframes of-scan{0%{transform:translateY(-12%);opacity:0}8%{opacity:1}92%{opacity:1}100%{transform:translateY(108%);opacity:0}}
@keyframes of-cell{0%{opacity:0;transform:scale(.4)}60%{opacity:1;transform:scale(1.12)}100%{opacity:1;transform:none}}
@keyframes of-breathe{0%,100%{opacity:.55}50%{opacity:1}}
@keyframes of-ring{0%{transform:scale(.15);opacity:.95}100%{transform:scale(1);opacity:0}}
@keyframes of-pin{0%{opacity:0;transform:translateY(-26px) scale(.5)}60%{opacity:1;transform:translateY(3px) scale(1.06)}100%{opacity:1;transform:none}}
@keyframes of-line{to{stroke-dashoffset:0}}
@keyframes of-bubble{0%{opacity:0;transform:perspective(800px) translate3d(120px,-120px,-300px) rotateY(-30deg)}100%{opacity:1;transform:perspective(800px) rotateX(3deg) rotateY(-3deg)}}
@media (prefers-reduced-motion:reduce){.of *{animation:none!important}}
`;
const anim = (name, sec, delay = 0, ease = 'cubic-bezier(.2,.9,.25,1)') => ({ animation: `${name} ${sec}s ${ease} ${delay}s both` });
const GLASS = 'rounded-2xl bg-white/90 text-ink shadow-[0_10px_30px_-8px_rgba(5,25,12,.55)] ring-1 ring-white/60 backdrop-blur-md';
const DARK = 'inline-flex items-center gap-2 rounded-full px-3.5 py-2 text-[13px] font-semibold text-white shadow-[0_10px_30px_-8px_rgba(5,25,12,.6)] ring-1 ring-white/20 backdrop-blur-md';

function Report({ T }) {
  const corner = 'absolute h-6 w-6 border-white/95';
  return (
    <>
      <div className="absolute inset-0 bg-white" style={anim('of-flash', 1.6, .95, 'ease-out')} />
      {/* the phone's viewfinder settling on the crop in front of the farmer */}
      <div className="absolute left-[11%] top-[44%] h-[24%] w-[32%]" style={anim('of-frame', .8, .25)}>
        {['left-0 top-0 rounded-tl-lg border-l-[3px] border-t-[3px]', 'right-0 top-0 rounded-tr-lg border-r-[3px] border-t-[3px]', 'bottom-0 left-0 rounded-bl-lg border-b-[3px] border-l-[3px]', 'bottom-0 right-0 rounded-br-lg border-b-[3px] border-r-[3px]'].map((c) => <span key={c} className={`${corner} ${c}`} style={anim('of-lock', 1.3, .3, 'linear')} />)}
      </div>
      {/* the photo that was taken, on its way to the office */}
      <div className="absolute left-[15%] top-[42%] w-[150px] origin-center" style={anim('of-shot', 2.5, 1.1, 'cubic-bezier(.4,0,.3,1)')}>
        <div className={`${GLASS} overflow-hidden p-1.5`}>
          <div className="relative h-[84px] overflow-hidden rounded-xl bg-cover" style={{ backgroundImage: `url(${import.meta.env.BASE_URL || '/'}film/officer.webp)`, backgroundSize: '330%', backgroundPosition: '18% 58%' }}>
            <Leaf size={16} className="absolute bottom-1.5 left-1.5 text-white drop-shadow" />
          </div>
          <div className="flex items-center gap-1 px-1 pt-1.5 text-[11px] font-semibold"><MapPin size={12} className="text-coral-500" />{T('ছবি + জায়গা', 'Photo + location')}</div>
        </div>
      </div>
      <span className={`${DARK} absolute left-4 top-[92px] bg-primary-900/80`} style={anim('of-in', .6, 1.2)}><Camera size={15} />{T('ছবি + জায়গা পাঠানো হচ্ছে', 'Photo + location sent')}</span>
    </>
  );
}

const SICK = ['47,50 53.2,49.6 53.6,54 47.2,54.6', '53.2,49.6 59,49.3 59.8,53.5 53.6,54', '47.2,54.6 53.6,54 54,59 47.5,59.7']; // squares of ground over the yellowed patch in the fields shot, % of the picture
function Review({ T }) {
  const chips = [
    [CloudRain, '#2f7fa8', T('৩ দিনে ৪২ মিমি বৃষ্টি', '42 mm rain in 3 days'), T('নাসা পাওয়ার · মডেল', 'NASA POWER · MODEL')],
    [Leaf, '#c98a12', T('সবুজ কমেছে ২ সপ্তাহে', 'Greenness down, 2 weeks'), T('সেন্টিনেল-২ · উপগ্রহ', 'Sentinel-2 · SAT')],
    [ShieldCheck, '#245a28', T('ট্রায়াজ ও সাপ্তাহিক ব্রিফ', 'Triage & Deep AI Brief'), T('W3C VC 2.0 · স্বাক্ষর প্রস্তুত', 'W3C VC 2.0 · Ready to sign')],
  ];
  return (
    <>
      {/* the satellite's grid, lying on the ground in the picture's own perspective */}
      <div className="absolute inset-x-0 bottom-0 top-[7%] overflow-hidden" style={{ perspective: '520px', perspectiveOrigin: '50% 0%', maskImage: 'linear-gradient(#0000,#000 22%,#000 80%,#0000)', WebkitMaskImage: 'linear-gradient(#0000,#000 22%,#000 80%,#0000)', ...anim('of-grid', .7, GROUND + .2, 'ease-out') }}>
        <div className="absolute -left-[45%] top-0 h-[190%] w-[190%] origin-top" style={{ transform: 'rotateX(52deg)', backgroundImage: 'linear-gradient(rgba(255,255,255,.5) 1.5px,transparent 1.5px),linear-gradient(90deg,rgba(255,255,255,.5) 1.5px,transparent 1.5px)', backgroundSize: '10% 10%' }}>
          <div className="absolute inset-0" style={anim('of-scan', 2.3, GROUND + .3, 'cubic-bezier(.45,.05,.55,.95)')}>
            <div className="h-[16%] w-full" style={{ background: 'linear-gradient(transparent,rgba(150,235,255,.5))' }} />
            <div className="h-[5px] w-full bg-cyan-100 shadow-[0_0_30px_10px_rgba(140,230,255,.8)]" />
          </div>
        </div>
      </div>
      <svg className="absolute inset-0 h-full w-full" viewBox="0 0 100 100" preserveAspectRatio="none">
        {SICK.map((p, i) => <polygon key={p} points={p} fill="rgba(251,191,36,.38)" stroke="#fcd34d" strokeWidth="2" vectorEffect="non-scaling-stroke" strokeLinejoin="round" style={{ transformBox: 'fill-box', transformOrigin: 'center', ...anim('of-cell', .6, GROUND + 1.2 + i * .15) }} />)}
      </svg>
      <span className={`${DARK} absolute left-4 top-[92px] bg-primary-900/80`} style={anim('of-in', .6, .4)}><Satellite size={15} />{T('উপজেলা কৃষি অফিস · কর্মকর্তা দেখছেন', 'Upazila agriculture office · officer reviewing')}</span>
      <div className="absolute right-4 top-[140px] grid gap-2">
        {chips.map(([I, col, h, d], i) => (
          <div key={i} className={`${GLASS} flex origin-right items-center gap-2.5 py-2 pl-2 pr-4`} style={anim('of-side', .8, .7 + i * .7)}>
            <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl text-white" style={{ background: col }}><I size={18} /></span>
            <span><span className="block text-[13.5px] font-bold leading-[18px]">{h}</span><span className="block text-[11px] leading-4 text-muted">{d}</span></span>
          </div>
        ))}
      </div>
    </>
  );
}

function Advice({ T }) {
  return (
    <>
      <span className={`${DARK} absolute left-4 top-[92px] bg-primary-800/90 sm:top-[146px]`} style={anim('of-in', .6, .4)}><Check size={16} strokeWidth={3} />{T('পরামর্শ পাঠানো হলো', 'Advice sent back')}</span>
      <div className="absolute bottom-[122px] left-4 w-[min(330px,calc(100%-2rem))] sm:bottom-auto sm:top-[194px]" style={anim('of-bubble', 1.1, .8)}>
        <div className={`${GLASS} p-3.5`}>
          <div className="flex items-start gap-3">
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-primary-700 text-white"><MessageSquareText size={19} /></span>
            <div>
              <p className="text-[14.5px] font-bold leading-5">{T('পাতার দাগ: ব্লাস্ট নয়, ছত্রাক', 'Leaf spots: a fungus, not blast')}</p>
              <p className="mt-0.5 flex items-center gap-1 text-[12px] font-semibold text-primary-800"><ShieldCheck size={13} />{T('স্বাক্ষরিত রসিদ (W3C VC)', 'Signed receipt (W3C VC)')}</p>
            </div>
          </div>
          <div className="mt-2.5 hidden flex-wrap gap-1.5 text-[11.5px] font-semibold text-muted sm:flex">
            {[[Smartphone, T('অ্যাপ', 'App')], [MessageSquareText, T('৭০-অক্ষর SMS', '70-char SMS')], [Phone, T('কল', 'Call')]].map(([I, w], i) => <span key={i} className="inline-flex items-center gap-1 rounded-full bg-primary-50 px-2 py-1 text-primary-800" style={anim('of-in', .5, 1.6 + i * .25)}><I size={12} />{w}</span>)}
          </div>
        </div>
      </div>
    </>
  );
}

const HOMES = [[17, 43], [33, 43], [64, 43], [79, 43], [50, 53]]; // four roofs and the near bank in the village shot, % of the picture
function Alert({ T }) {
  return (
    <>
      <svg className="absolute inset-0 h-full w-full" viewBox="0 0 100 100" preserveAspectRatio="none">
        {HOMES.slice(0, 4).map(([x, y], i) => <path key={i} d={`M50 53Q${(x + 50) / 2} ${y - 13} ${x} ${y}`} fill="none" stroke="#ffe08a" strokeWidth="2" vectorEffect="non-scaling-stroke" pathLength="1" strokeDasharray="1" strokeDashoffset="1" strokeLinecap="round" style={{ animation: `of-line .9s ease-out ${.7 + i * .18}s forwards` }} />)}
      </svg>
      {HOMES.map(([x, y], i) => (
        <div key={i} className="absolute" style={{ left: `${x}%`, top: `${y}%` }}>
          {/* rings lying flat on the ground */}
          <div className="absolute -left-14 -top-14 h-28 w-28" style={{ transform: 'perspective(500px) rotateX(64deg)' }}>
            {[0, .55, 1.1].map((d) => <span key={d} className="absolute inset-0 rounded-full border-[3px] border-amber-300" style={{ animation: `of-ring 1.9s ease-out ${(i === 4 ? .3 : 1.3 + i * .18) + d}s infinite both` }} />)}
          </div>
          <span className={`absolute -left-4 -top-9 grid h-8 w-8 place-items-center rounded-full rounded-br-none rotate-45 shadow-lg ring-2 ring-white ${i === 4 ? 'bg-primary-800' : 'bg-amber-500'}`}><span className="-rotate-45" style={anim('of-pin', .6, i === 4 ? .3 : 1.2 + i * .18)}>{i === 4 ? <BellRing size={15} className="text-white" /> : <Smartphone size={15} className="text-white" />}</span></span>
        </div>
      ))}
      <span className={`${DARK} absolute left-4 top-[92px] bg-ink/85`} style={anim('of-in', .6, .5)}><BellRing size={15} className="text-amber-300" />{T('কাছেই একই সমস্যা · একটাই পরামর্শ সবাইকে', 'Same problem nearby · one advisory to all')}</span>
    </>
  );
}
const PARTS = { report: Report, review: Review, advice: Advice, alert: Alert };

export default function OfficerLoopScene({ onPhase }) {
  const { T } = useStore();
  const [phase, setPhase] = useState(null), last = useRef(null), tilt = useRef(null);
  const onTime = useCallback((t) => {
    const p = t == null ? null : phaseAt(t);
    if (p === last.current) return;
    last.current = p; setPhase(p); onPhase?.(p);
  }, [onPhase]);
  // the drawing sits a little in front of the film, so it moves against it as the pointer moves
  const move = (e) => {
    if (calm() || !tilt.current) return;
    const r = e.currentTarget.getBoundingClientRect(), x = (e.clientX - r.left) / r.width - .5, y = (e.clientY - r.top) / r.height - .5;
    tilt.current.style.transform = `translate3d(${(x * -14).toFixed(1)}px,${(y * -10).toFixed(1)}px,0)`;
  };
  const Part = PARTS[phase];
  return (
    <div className="of absolute inset-0 select-none overflow-hidden" onPointerMove={move} onPointerLeave={() => { if (tilt.current) tilt.current.style.transform = ''; }} role="img"
      aria-label={T('গ্রামবাংলার 3D ছবিতে গল্প: একজন কৃষকের সমস্যা উপজেলা কৃষি অফিসে যায়, কর্মকর্তা উপগ্রহ আর আবহাওয়ার তথ্যসহ দেখেন, পরামর্শ ফোনে ফিরে আসে', 'A story told in a 3D film of rural Bangladesh: a farmer’s problem goes to the upazila agriculture office, the officer reviews it with satellite and weather data, and advice comes back to the phone')}>
      <style>{CSS}</style>
      <Film name="officer" onTime={onTime} threshold={0.3} className="absolute inset-0" />
      <div className="absolute inset-0" style={{ background: 'radial-gradient(120% 90% at 50% 40%,transparent 55%,rgba(6,26,14,.42)),linear-gradient(rgba(6,26,14,.34),transparent 24%)' }} />
      <div ref={tilt} className="absolute inset-0 transition-transform duration-300 ease-out" aria-hidden="true">{Part && <Part key={phase} T={T} />}</div>
      <span className="absolute left-4 top-[60px] rounded-full bg-black/45 px-2.5 py-1 text-[10.5px] font-medium text-white/95 backdrop-blur-sm sm:top-[22px]">{T('3D চিত্র · গল্প ও মানুষগুলো উদাহরণ', '3D illustration · example story and people')}</span>
    </div>
  );
}
