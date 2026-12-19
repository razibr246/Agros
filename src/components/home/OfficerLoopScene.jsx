// "Your agriculture officer, in the loop", acted out: a farmer's report leaves the field for the upazila office, the
// officer looks at it with the field's satellite pass and weather record, the advice travels back to the phone, and
// when neighbours report the same thing one advisory reaches them all. One 12-second loop, drawn in SVG: the two
// packets ride SMIL motion paths, everything else is CSS keyframes, so nothing runs in JavaScript each frame. The
// parent is told which phase is playing (onPhase) so the three step cards beside it light up in time. With reduced
// motion, or while scrolled out of view, the scene stands still at its finished state.
// 3 Dec 2026: drifting clouds, swaying paddy, a shimmering river and a waving flag keep the world alive; the phone sends
// signal rings, each packet trails a glow, a magnifier sweeps the satellite tiles during the review, the advice lands
// with a burst and the area alert reaches phones on the neighbours' plots. The alert line names no count (the card over
// the scene gives the real one from the demo data).
// 16 Dec 2026: more life in the village. The two neighbours stand on their plots and raise their phones when the area
// alert lands; a shower falls on the plot while the rain record is on screen; a child flies a ghuri (kite), a woman
// carries a basket along the bund, a cow grazes, a nouka rows down the river past ducks, butterflies cross the paddy,
// the birds beat their wings and the farmer and officer breathe. The ambient pieces run on their own clocks.
import { useEffect, useRef, useState } from 'react';
import { useStore } from '../../store';

export const PHASES = ['report', 'review', 'advice', 'alert'];
const CYCLE = 12; // seconds
const AT = { report: 0, review: 3.2, advice: 7, alert: 9.8 }; // when each phase starts, in seconds

// A tall picture (the figure beside the text is nearly square on a desktop, taller on a phone) with the action in the
// middle band, so "slice" cropping at any screen size only trims sky and land.
const W = 620, H = 660, TOP = 90; // the drawing below is laid out in a 620 × 480 band starting TOP px down
// the route between the farmer's phone and the office door
const ROUTE = 'M 216 268 C 262 214, 340 186, 468 220';
// the farmer's plot, the two neighbours' plots and the office, in scene pixels
const PLOT = [[70, 262], [214, 236], [262, 304], [122, 342]];
const NEAR = [[[246, 236], [340, 226], [372, 272], [284, 290]], [[20, 350], [112, 352], [96, 396], [8, 392]]];
const TILES = []; // the satellite's view of the plot, tile by tile
for (let r = 0; r < 4; r++) for (let c = 0; c < 6; c++) TILES.push([c, r]);

const pct = (sec) => `${((sec / CYCLE) * 100).toFixed(2)}%`;

// Keyframes for the whole loop. Every element animates for CYCLE seconds, so the percentages are moments in the loop.
const CSS = `
@keyframes ol-route { 0%,2% { stroke-dashoffset: 1; opacity: 0 } 6% { opacity: .9 } 22% { stroke-dashoffset: 0 } 56% { opacity: .9 } 60% { opacity: .35 } 100% { opacity: .35 } }
@keyframes ol-flash { 0% { opacity: 0 } 1.5% { opacity: .95 } 4% { opacity: 0 } 100% { opacity: 0 } }
@keyframes ol-phone { 0%,1% { transform: translateY(0) } 2.5% { transform: translateY(-6px) } 4% { transform: translateY(0) } 100% { transform: translateY(0) } }
@keyframes ol-spot { 0% { opacity: 0; transform: scale(.6) } 2% { opacity: 1; transform: scale(1) } 55% { opacity: 1 } 60% { opacity: 0 } 100% { opacity: 0 } }
@keyframes ol-pop { 0% { opacity: 0; transform: translateY(8px) scale(.92) } 100% { opacity: 1; transform: translateY(0) scale(1) } }
@keyframes ol-office { 0%,${pct(3)} { opacity: .15 } ${pct(3.6)} { opacity: 1 } ${pct(9.8)} { opacity: 1 } ${pct(10.6)} { opacity: .15 } 100% { opacity: .15 } }
@keyframes ol-sat { 0%,${pct(3.1)} { transform: translateX(-80px); opacity: 0 } ${pct(3.6)} { opacity: 1 } ${pct(6.6)} { opacity: 1 } ${pct(7)} { transform: translateX(700px); opacity: 0 } 100% { transform: translateX(700px); opacity: 0 } }
@keyframes ol-swath { 0%,${pct(3.3)} { transform: translateX(-130px); opacity: 0 } ${pct(3.7)} { opacity: .55 } ${pct(6.3)} { opacity: .55 } ${pct(6.7)} { transform: translateX(230px); opacity: 0 } 100% { transform: translateX(230px); opacity: 0 } }
@keyframes ol-tile { 0%,${pct(3.4)} { opacity: 0 } ${pct(3.9)} { opacity: .95 } ${pct(9.6)} { opacity: .95 } ${pct(10.4)} { opacity: 0 } 100% { opacity: 0 } }
@keyframes ol-chip { 0%,${pct(4.4)} { opacity: 0; transform: translateY(8px) } ${pct(4.9)} { opacity: 1; transform: translateY(0) } ${pct(9.1)} { opacity: 1; transform: translateY(0) } ${pct(9.5)} { opacity: 0; transform: translateY(-6px) } 100% { opacity: 0 } }
@keyframes ol-ring { 0%,${pct(3.4)} { stroke-dashoffset: 1 } ${pct(6.8)} { stroke-dashoffset: 0 } ${pct(9.8)} { stroke-dashoffset: 0 } ${pct(10.2)} { stroke-dashoffset: 1 } 100% { stroke-dashoffset: 1 } }
@keyframes ol-done { 0%,${pct(9.4)} { opacity: 0; transform: scale(.6) } ${pct(9.8)} { opacity: 1; transform: scale(1) } ${pct(11.6)} { opacity: 1 } 100% { opacity: 0 } }
@keyframes ol-bubble { 0%,${pct(9.5)} { opacity: 0; transform: translateY(10px) scale(.9) } ${pct(9.9)} { opacity: 1; transform: translateY(0) scale(1) } ${pct(11.7)} { opacity: 1 } 100% { opacity: 0 } }
@keyframes ol-near { 0%,${pct(9.9)} { opacity: 0 } ${pct(10.2)} { opacity: 1 } ${pct(10.5)} { opacity: .45 } ${pct(10.8)} { opacity: 1 } ${pct(11.8)} { opacity: 1 } 100% { opacity: 0 } }
@keyframes ol-wave { 0%,${pct(10.6)} { transform: scale(.2); opacity: 0 } ${pct(10.8)} { opacity: .7 } ${pct(11.9)} { transform: scale(1); opacity: 0 } 100% { opacity: 0 } }
@keyframes ol-bell { 0%,${pct(10.5)} { opacity: 0; transform: translateY(6px) } ${pct(10.8)} { opacity: 1; transform: translateY(0) } ${pct(11.8)} { opacity: 1 } 100% { opacity: 0 } }
@keyframes ol-badge { 0%,${pct(.6)} { opacity: 0 } ${pct(1)} { opacity: 1 } ${pct(2.8)} { opacity: 1 } ${pct(3.2)} { opacity: 0 } 100% { opacity: 0 } }
@keyframes ol-badge2 { 0%,${pct(7.2)} { opacity: 0 } ${pct(7.6)} { opacity: 1 } ${pct(9.4)} { opacity: 1 } ${pct(9.8)} { opacity: 0 } 100% { opacity: 0 } }
@keyframes ol-sun { 0% { transform: translateY(0) } 50% { transform: translateY(-3px) } 100% { transform: translateY(0) } }
@keyframes ol-glow { 0%, 100% { transform: scale(1); opacity: .9 } 50% { transform: scale(1.12); opacity: 1 } }
@keyframes ol-cloud { from { transform: translateX(0) } to { transform: translateX(-760px) } }
@keyframes ol-sway { 0%, 100% { transform: rotate(-3deg) } 50% { transform: rotate(3deg) } }
@keyframes ol-river { to { stroke-dashoffset: -60 } }
@keyframes ol-flag { 0%, 100% { transform: skewY(0) scaleX(1) } 50% { transform: skewY(-6deg) scaleX(.9) } }
@keyframes ol-signal { 0%,${pct(.3)} { opacity: 0; transform: scale(.3) } ${pct(.6)} { opacity: .9 } ${pct(2.2)} { opacity: 0; transform: scale(1.6) } 100% { opacity: 0; transform: scale(1.6) } }
@keyframes ol-lens { 0%,${pct(3.7)} { opacity: 0; transform: translate(0,0) } ${pct(4)} { opacity: 1; transform: translate(0,0) } ${pct(5)} { transform: translate(110px,10px) } ${pct(5.6)} { transform: translate(70px,48px) } ${pct(6.4)} { opacity: 1; transform: translate(86px,40px) } ${pct(6.8)} { opacity: 0; transform: translate(86px,40px) } 100% { opacity: 0 } }
@keyframes ol-burst { 0%,${pct(9.4)} { opacity: 0; transform: scale(.3) } ${pct(9.6)} { opacity: 1 } ${pct(10.2)} { opacity: 0; transform: scale(1.5) } 100% { opacity: 0; transform: scale(1.5) } }
@keyframes ol-nping { 0%,${pct(10.7)} { opacity: 0; transform: translateY(8px) scale(.6) } ${pct(11)} { opacity: 1; transform: translateY(0) scale(1.1) } ${pct(11.2)} { transform: scale(1) } ${pct(11.8)} { opacity: 1 } 100% { opacity: 0 } }
@keyframes ol-bird { 0% { transform: translate(0,0) } 100% { transform: translate(-700px,-40px) } }
@keyframes ol-blinkk { 0%, 93%, 100% { transform: scaleY(1) } 96% { transform: scaleY(.1) } }
@keyframes ol-bob { 0%, 100% { transform: translateY(0) } 50% { transform: translateY(-1.6px) } }
@keyframes ol-walk { from { transform: translateX(0) } to { transform: translateX(720px) } }
@keyframes ol-step { from { transform: rotate(-18deg) } to { transform: rotate(18deg) } }
@keyframes ol-graze { 0%, 35%, 100% { transform: rotate(0) } 50%, 85% { transform: rotate(-26deg) } }
@keyframes ol-tail { from { transform: rotate(-20deg) } to { transform: rotate(16deg) } }
@keyframes ol-kite { 0%, 100% { transform: rotate(-7deg) translate(0,0) } 30% { transform: rotate(5deg) translate(3px,-4px) } 65% { transform: rotate(-2deg) translate(-2px,2px) } }
@keyframes ol-ktail { 0%, 100% { transform: skewX(-12deg) } 50% { transform: skewX(14deg) } }
@keyframes ol-flap { from { transform: scaleY(1) } to { transform: scaleY(-.7) } }
@keyframes ol-flutter { from { transform: scaleX(1) } to { transform: scaleX(.2) } }
@keyframes ol-fly { 0% { transform: translate(0,0) } 25% { transform: translate(40px,-22px) } 50% { transform: translate(90px,-6px) } 75% { transform: translate(46px,14px) } 100% { transform: translate(0,0) } }
@keyframes ol-duck { 0%, 100% { transform: translateY(0) rotate(0) } 50% { transform: translateY(1.2px) rotate(-4deg) } }
@keyframes ol-row { from { transform: rotate(-24deg) } to { transform: rotate(20deg) } }
@keyframes ol-shower { 0%,${pct(4.1)} { opacity: 0; transform: translateX(-30px) } ${pct(4.6)} { opacity: 1; transform: translateX(0) } ${pct(6.5)} { opacity: 1; transform: translateX(18px) } ${pct(7)} { opacity: 0; transform: translateX(24px) } 100% { opacity: 0; transform: translateX(24px) } }
@keyframes ol-drop { from { transform: translateY(0); opacity: 0 } 20% { opacity: .85 } to { transform: translateY(44px); opacity: 0 } }
@keyframes ol-look { 0%,${pct(10.5)} { opacity: 0; transform: translateY(5px) } ${pct(10.9)} { opacity: 1; transform: translateY(0) } ${pct(11.8)} { opacity: 1; transform: translateY(0) } 100% { opacity: 0; transform: translateY(5px) } }
@keyframes ol-palm { 0%, 100% { transform: rotate(-3deg) } 50% { transform: rotate(4deg) } }
.ol * { transform-box: fill-box; transform-origin: center; }
.ol-run * { animation-duration: ${CYCLE}s; animation-timing-function: cubic-bezier(.22,1,.36,1); animation-iteration-count: infinite; }
.ol-still .ol-show { opacity: 1 !important; transform: none !important; stroke-dashoffset: 0 !important; }
`;

// A small figure, drawn with care: sandals, a checked lungi (or trousers), a collared shirt shaded on one side, sleeves
// and forearms, a neck, ears, hair with volume, eyes that blink, brows, nose and a smile; `wrap` adds a gamcha
// headband. Origin at the top of the head, feet at y 62; hands at (±20, 39) as before, so props still line up.
let personSeq = 0;
function Person({ x, y, scale = 1, cloth = '#e9eef2', lower = '#5b4636', skin = '#a8713f', wrap = '#b23b3b', hair = '#2b2420', flip = false, lungi = true, children }) {
  const blink = `${((personSeq++ * 1.37) % 3).toFixed(2)}s`;
  return (
    <g transform={`translate(${x} ${y}) scale(${flip ? -scale : scale} ${scale})`}>
      <ellipse cx="0" cy="62" rx="15" ry="3.5" fill="#0d2614" opacity=".22" />
      {/* sandals and feet */}
      <ellipse cx="-4.5" cy="61" rx="4" ry="1.8" fill="#3a2a1c" /><ellipse cx="4.5" cy="61" rx="4" ry="1.8" fill="#3a2a1c" />
      <rect x="-7" y="55" width="4.4" height="6" rx="2" fill={skin} /><rect x="2.6" y="55" width="4.4" height="6" rx="2" fill={skin} />
      {/* lungi or trousers */}
      {lungi
        ? <><path d="M-10 38 L10 38 L12 57 L-12 57 Z" fill={lower} />
          <path d="M-10.6 44 H10.6 M-11.2 50 H11.2 M-4 38 L-4.6 57 M3 38 L3.6 57" stroke="#000" strokeOpacity=".18" strokeWidth="1" />
          <path d="M-12 57 L12 57" stroke="#000" strokeOpacity=".25" strokeWidth="1.2" /><path d="M2 38 L5 57" stroke="#fff" strokeOpacity=".15" strokeWidth="1.4" /></>
        : <><rect x="-9" y="38" width="8.4" height="19" rx="2" fill={lower} /><rect x="0.6" y="38" width="8.4" height="19" rx="2" fill={lower} /><path d="M0 38 V56" stroke="#000" strokeOpacity=".25" /></>}
      {/* shirt with collar, buttons and shade */}
      <path d="M-11 19 Q-11 14 -6 13.5 L6 13.5 Q11 14 11 19 L12 40 L-12 40 Z" fill={cloth} />
      <path d="M2 14 L6 13.5 Q11 14 11 19 L12 40 L3 40 Z" fill="#000" opacity=".1" />
      <path d="M-4 13.5 L0 19.5 L4 13.5" fill={skin} /><path d="M-5 13.5 L0 20 L-1.6 14 Z M5 13.5 L0 20 L1.6 14 Z" fill={cloth} stroke="#000" strokeOpacity=".15" strokeWidth=".5" />
      {[24, 29, 34].map((cy) => <circle key={cy} cx="0" cy={cy} r=".7" fill="#000" opacity=".25" />)}
      <path d="M-12 39 H12" stroke="#000" strokeOpacity=".12" />
      {/* arms: sleeve to the elbow, then forearm and hand */}
      <path d="M-10 17 q-6 5 -8 13" fill="none" stroke={cloth} strokeWidth="6.5" strokeLinecap="round" />
      <path d="M10 17 q6 5 8 13" fill="none" stroke={cloth} strokeWidth="6.5" strokeLinecap="round" />
      <path d="M10 17 q6 5 8 13" fill="none" stroke="#000" strokeOpacity=".1" strokeWidth="6.5" strokeLinecap="round" />
      <path d="M-18 30 q-2 5 -2 9 M18 30 q2 5 2 9" fill="none" stroke={skin} strokeWidth="4" strokeLinecap="round" />
      <circle cx="-20" cy="39.5" r="3" fill={skin} /><circle cx="20" cy="39.5" r="3" fill={skin} />
      {/* neck, ears, head */}
      <rect x="-2.8" y="11" width="5.6" height="5" rx="1" fill={skin} /><rect x="-2.8" y="13" width="5.6" height="2" fill="#000" opacity=".12" />
      <ellipse cx="-7" cy="7.5" rx="1.7" ry="2.4" fill={skin} /><ellipse cx="7" cy="7.5" rx="1.7" ry="2.4" fill={skin} />
      <ellipse cx="0" cy="6.5" rx="7.2" ry="8" fill={skin} />
      <ellipse cx="2.5" cy="8" rx="4" ry="6" fill="#000" opacity=".07" />
      {/* hair with a little volume and a parting */}
      <path d="M-7.6 6 Q-8.6 -3.4 -1 -2.6 Q7.8 -3.4 7.8 5 Q6.6 1 2 0.8 Q-1 0.4 -3 2.2 Q-5.6 2.4 -7.6 6 Z" fill={hair} />
      <path d="M-2.8 -1.6 Q0 0.2 3.6 -1.2" fill="none" stroke="#fff" strokeOpacity=".18" strokeWidth=".8" />
      {/* face */}
      <path d="M-4.8 3.8 q1.6 -1 3 0 M1.8 3.8 q1.6 -1 3 0" fill="none" stroke={hair} strokeWidth=".9" strokeLinecap="round" />
      <g style={{ animation: `ol-blinkk 4.2s ${blink} infinite`, transformBox: 'fill-box', transformOrigin: 'center' }}>
        <ellipse cx="-2.6" cy="6.4" rx="1.05" ry="1.3" fill="#1b1410" /><ellipse cx="2.6" cy="6.4" rx="1.05" ry="1.3" fill="#1b1410" />
        <circle cx="-2.3" cy="6" r=".35" fill="#fff" /><circle cx="2.9" cy="6" r=".35" fill="#fff" />
      </g>
      <path d="M0 7.2 q.9 2 -.6 2.4" fill="none" stroke="#000" strokeOpacity=".3" strokeWidth=".7" strokeLinecap="round" />
      <path d="M-2.4 11 q2.4 1.8 4.8 0" fill="none" stroke="#5a2a1c" strokeWidth=".9" strokeLinecap="round" />
      <circle cx="-4.4" cy="9.6" r="1.3" fill="#e07a62" opacity=".25" /><circle cx="4.4" cy="9.6" r="1.3" fill="#e07a62" opacity=".25" />
      {wrap && <><path d="M-8 2.6 Q0 -3.6 8 2.6 L7.6 5 Q0 -0.6 -7.6 5 Z" fill={wrap} /><path d="M-7.6 4 Q0 -1.4 7.6 4" fill="none" stroke="#fff" strokeOpacity=".35" strokeWidth=".7" strokeDasharray="1.6 1.2" /><path d="M7.4 3.6 q3 1 3.4 5" fill="none" stroke={wrap} strokeWidth="1.8" strokeLinecap="round" /></>}
      {children}
    </g>
  );
}

export default function OfficerLoopScene({ onPhase }) {
  const { T, s } = useStore();
  const bn = s.lang === 'bn';
  const ref = useRef(null);
  const [still, setStill] = useState(() => typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  const [seen, setSeen] = useState(false);

  // start when the scene scrolls into view, stand still when it leaves (also stops the SMIL packets)
  useEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    const io = new IntersectionObserver(([e]) => setSeen(e.isIntersecting), { threshold: 0.3 });
    io.observe(el);
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const onMq = () => setStill(mq.matches);
    mq.addEventListener?.('change', onMq);
    return () => { io.disconnect(); mq.removeEventListener?.('change', onMq); };
  }, []);
  const running = seen && !still;
  useEffect(() => {
    const svg = ref.current;
    if (!svg) return;
    if (running) { svg.setCurrentTime(0); svg.unpauseAnimations(); } else svg.pauseAnimations();
  }, [running]);
  // tell the parent which step is playing, from the same clock as the loop
  useEffect(() => {
    if (!running) { onPhase?.(null); return undefined; }
    const t0 = performance.now();
    let raf = 0, last = null;
    const tick = () => {
      const t = ((performance.now() - t0) / 1000) % CYCLE;
      const ph = PHASES.filter((p) => t >= AT[p]).at(-1);
      if (ph !== last) { last = ph; onPhase?.(ph); }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [running, onPhase]);

  const pts = (poly) => poly.map((p) => p.join(',')).join(' ');
  // CSS animations start the moment their name is set, so they are given it only while running: that keeps the CSS
  // clock, the SMIL packets (setCurrentTime(0)) and the phase timer above on the same zero. Standing still, the
  // "ol-show" parts stay at their finished state instead.
  const a = (name) => (running ? { animationName: name } : undefined);
  const cls = `ol ${running ? 'ol-run' : 'ol-still'}`;
  const font = bn ? '"Noto Sans Bengali Variable", "Noto Sans Bengali", sans-serif' : '"Inter Variable", Inter, system-ui, sans-serif';

  return (
    <svg ref={ref} viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="xMidYMid slice" className={`${cls} absolute inset-0 h-full w-full select-none`} role="img"
      aria-label={T('একজন কৃষকের সমস্যা উপজেলা কৃষি অফিসে যায়, কর্মকর্তা উপগ্রহ আর আবহাওয়ার তথ্যসহ দেখেন, পরামর্শ ফোনে ফিরে আসে', 'A farmer’s problem goes to the upazila agriculture office, the officer reviews it with satellite and weather data, and advice comes back to the phone')}
      style={{ fontFamily: font }}>
      <style>{CSS}</style>
      <defs>
        <linearGradient id="ol-sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#f6e3c3" /><stop offset=".55" stopColor="#dfe9cf" /><stop offset="1" stopColor="#b9d49f" /></linearGradient>
        <linearGradient id="ol-land" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#9cc47c" /><stop offset="1" stopColor="#5f9a4a" /></linearGradient>
        <linearGradient id="ol-paddy" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#7fb85f" /><stop offset="1" stopColor="#4f8f3c" /></linearGradient>
        <linearGradient id="ol-glass" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#ffffff" stopOpacity=".98" /><stop offset="1" stopColor="#f3f7ef" stopOpacity=".98" /></linearGradient>
        <radialGradient id="ol-sunglow"><stop offset="0" stopColor="#ffd98a" stopOpacity=".9" /><stop offset="1" stopColor="#ffd98a" stopOpacity="0" /></radialGradient>
        <filter id="ol-soft" x="-20%" y="-20%" width="140%" height="140%"><feDropShadow dx="0" dy="4" stdDeviation="4" floodColor="#0d2614" floodOpacity=".18" /></filter>
        <filter id="ol-blur" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="5" /></filter>
        <clipPath id="ol-plot"><polygon points={pts(PLOT)} /></clipPath>
        <path id="ol-route" d={ROUTE} />
        <path id="ol-riverpath" d="M-60 450 C 120 420, 230 470, 360 440 S 560 400, 700 432" />
      </defs>

      {/* ---- the land at dusk ---- */}
      <rect width={W} height={H} fill="url(#ol-sky)" />
      <rect y={TOP + 200} width={W} height={H - TOP - 200} fill="url(#ol-land)" />
      <g transform={`translate(0 ${TOP})`}>
      <g style={{ ...a('ol-glow'), animationDuration: '6s', animationTimingFunction: 'ease-in-out' }}><circle cx="420" cy="80" r="80" fill="url(#ol-sunglow)" /></g>
      {/* two clouds drifting slowly left */}
      {[[560, 40, 1, 0], [860, 96, .75, -38]].map(([x, y, k, d], i) => (
        <g key={i} style={{ ...a('ol-cloud'), animationDuration: `${70 + i * 30}s`, animationTimingFunction: 'linear', animationDelay: `${d}s` }}>
          <g transform={`translate(${x} ${y}) scale(${k})`} opacity=".75"><ellipse cx="0" cy="0" rx="34" ry="11" fill="#fffaf0" /><ellipse cx="-14" cy="-7" rx="16" ry="11" fill="#fffaf0" /><ellipse cx="10" cy="-10" rx="19" ry="13" fill="#fffaf0" /></g>
        </g>
      ))}
      <g style={{ ...a('ol-sun'), animationDuration: '6s', animationTimingFunction: 'ease-in-out' }}><circle cx="420" cy="80" r="22" fill="#ffcf6b" /></g>
      <path d="M0 150 Q 90 110 180 142 T 360 136 T 540 128 T 620 140 V 200 H 0 Z" fill="#a9c99a" opacity=".55" />
      <path d="M0 176 Q 120 150 240 170 T 470 160 T 620 168 V 230 H 0 Z" fill="#8fb97f" opacity=".6" />
      {/* a flight of articulated birds gliding slowly across the dusk sky */}
      <g transform="translate(640 70)"><g style={{ ...a('ol-bird'), animationDuration: '42s', animationTimingFunction: 'linear' }}>
        {[[0, 0, 1.05], [26, 10, 0.85], [52, -4, 0.72], [74, 14, 0.62]].map(([dx, dy, s], i) => (
          <g key={i} transform={`translate(${dx} ${dy}) scale(${s})`}>
            <g style={{ ...a('ol-bob'), animationDuration: `${0.85 + (i % 2) * 0.14}s`, animationTimingFunction: 'ease-in-out', animationDelay: `${-i * 0.18}s` }}>
              <path style={{ ...a('ol-flap'), animationDuration: `${0.52 + (i % 2) * 0.1}s`, animationDirection: 'alternate', animationTimingFunction: 'ease-in-out', animationDelay: `${-i * 0.15}s`, transformOrigin: '80% 80%' }}
                d="M-1 -.5 Q-5 -6.5 -11 -5.2 Q-7 -1.5 -1 .8 Z" fill="#6b6856" opacity=".58" />
              <path d="M-9 .7 Q-5 -1.4 -1 -1 Q3 -1.8 6.5 -1 L10 -.3 L6.2 .6 Q3 1.6 -2.2 1.2 Q-6 1.5 -9.5 2.5 L-7.8 .8 Z" fill="#4f4d3f" opacity=".76" />
              <path style={{ ...a('ol-flap'), animationDuration: `${0.52 + (i % 2) * 0.1}s`, animationDirection: 'alternate', animationTimingFunction: 'ease-in-out', animationDelay: `${-i * 0.15}s`, transformOrigin: '85% 85%' }}
                d="M-.4 .3 Q-2.2 -6 -8.6 -8.2 Q-7.5 -3.6 -3.8 -1 Q-2 0 -.4 .8 Z" fill="#3f3d31" opacity=".82" />
            </g>
          </g>
        ))}
      </g></g>
      {/* field rows */}
      {Array.from({ length: 14 }, (_, i) => <path key={i} d={`M-20 ${216 + i * 20} Q 310 ${206 + i * 20} 640 ${220 + i * 20}`} fill="none" stroke="#3f7a32" strokeWidth="1" opacity=".16" />)}
      {/* the river */}
      <path d="M-10 452 C 120 420, 230 470, 360 440 S 560 400, 640 430" fill="none" stroke="#8ec5dc" strokeWidth="18" opacity=".8" strokeLinecap="round" />
      <path d="M-10 452 C 120 420, 230 470, 360 440 S 560 400, 640 430" fill="none" stroke="#cfe9f3" strokeWidth="4" opacity=".7" strokeLinecap="round" strokeDasharray="22 14" style={{ ...a('ol-river'), animationDuration: '3s', animationTimingFunction: 'linear' }} />
      {/* ducks on the water */}
      {[[150, 444], [168, 448], [184, 445]].map(([x, y], i) => (
        <g key={i} transform={`translate(${x} ${y})`}><g style={{ ...a('ol-duck'), animationDuration: `${2 + i * .4}s`, animationTimingFunction: 'ease-in-out', animationDelay: `${-i * .5}s` }}>
          <ellipse cx="0" cy="0" rx="5.5" ry="3" fill="#fffaf0" /><circle cx="4.5" cy="-3" r="2.2" fill="#fffaf0" /><path d="M6.5 -3 l2.5 .6 l-2.5 .8z" fill="#f0a030" /><path d="M-6 0 q4 3 11 0" fill="none" stroke="#8ec5dc" strokeWidth="1" />
        </g></g>
      ))}
      {/* a nouka rowing down the river with an expressive boatman (মাঝি), mathal hat, gamchha & wake */}
      <g transform={running ? undefined : 'translate(300 446)'}>
        <g transform="translate(0 -6)">
          <ellipse cx="-24" cy="3" rx="10" ry="1.8" fill="#e0f2fe" opacity=".58" />
          {/* Expressive boatman at the bow */}
          <g transform="translate(14 -2)">
            <path d="M-3.5 -9 Q0 -10.5 3.5 -9 L4 0 H-4 Z" fill="#f8fafc" stroke="#cbd5e1" strokeWidth=".4" />
            <path d="M-3 -8.5 L0 -3 L1.5 -3.5 L-1 -9 Z" fill="#dc2626" opacity=".9" />
            <circle cx="0" cy="-12.5" r="3.6" fill="#9c6234" />
            <g style={{ ...a('ol-blinkk'), animationDuration: '4.2s', animationTimingFunction: 'ease-in-out', transformOrigin: 'center' }}>
              <circle cx="-1.2" cy="-12.7" r=".55" fill="#1e120a" />
              <circle cx="1.2" cy="-12.7" r=".55" fill="#1e120a" />
            </g>
            <path d="M-1.2 -10.9 Q0 -9.9 1.2 -10.9" stroke="#3b1d0d" strokeWidth=".55" fill="none" strokeLinecap="round" />
            <path d="M-6.4 -14.4 Q0 -19.5 6.4 -14.4 Z" fill="#daa453" stroke="#926323" strokeWidth=".5" />
            <g style={{ ...a('ol-row'), animationDuration: '1.6s', animationDirection: 'alternate', animationTimingFunction: 'ease-in-out', transformOrigin: '0% 0%' }}>
              <path d="M2 -6 L11 9" stroke="#4a2e1a" strokeWidth="1.35" strokeLinecap="round" />
              <ellipse cx="11.5" cy="9.5" rx="1.6" ry="3.2" transform="rotate(-28 11.5 9.5)" fill="#5c3921" />
              <path d="M2 -6 L-2 -8" stroke="#9c6234" strokeWidth="1.6" strokeLinecap="round" />
            </g>
          </g>
          {/* Wooden hull & bamboo curved chhoi with woven ribs */}
          <path d="M-24 0 Q0 10 24 0 L18 -3.2 L-18 -3.2 Z" fill="#6b3f1e" />
          <path d="M-19 0 Q0 5.5 19 0" stroke="#9a643c" strokeWidth=".8" fill="none" />
          <path d="M-14 -3 Q-3 -17 8 -3 Z" fill="#c9854a" />
          <path d="M-10 -3 Q-3 -13 4 -3" stroke="#8a5426" strokeWidth=".7" fill="none" />
        </g>
        {running && <animateMotion dur="44s" repeatCount="indefinite" rotate="auto"><mpath href="#ol-riverpath" /></animateMotion>}
      </g>
      {/* paddy tufts in the foreground, swaying */}
      {[[30, 398], [176, 384], [330, 392], [520, 380], [596, 398], [262, 412]].map(([x, y], i) => (
        <g key={i} transform={`translate(${x} ${y})`}>
          <g style={{ ...a('ol-sway'), animationDuration: `${3 + (i % 3) * .7}s`, animationTimingFunction: 'ease-in-out', animationDelay: `${-i * .6}s`, transformOrigin: '50% 100%' }}>
            {[-6, -2, 2, 6].map((dx, j) => <path key={j} d={`M0 0 q${dx * .6} -10 ${dx * 1.6} ${-18 - (j % 2) * 5}`} fill="none" stroke={j % 2 ? '#3f7a32' : '#5f9a4a'} strokeWidth="1.8" strokeLinecap="round" />)}
          </g>
        </g>
      ))}
      {/* a village cow grazing at the edge of the paddy: hump, horns, ears, patches, tail with a tuft */}
      <g transform="translate(386 398) scale(-1.15 1.15)">
        <ellipse cx="2" cy="15" rx="22" ry="3" fill="#0d2614" opacity=".22" />
        <path d="M-12 1 L-13 14 M-8 2 L-7 15 M8 2 L7 14 M12 1 L13 15" stroke="#e8dcc6" strokeWidth="3.2" strokeLinecap="round" />
        <path d="M-13 14 v1.6 M-7 15 v1.4 M7 14 v1.6 M13 15 v1.4" stroke="#3a2a1c" strokeWidth="3.2" />
        <path d="M-17 -6 Q-16 -14 -4 -13 Q4 -18 9 -13 Q17 -13 17 -5 Q17 4 2 4 Q-17 4 -17 -6 Z" fill="#f1e8d8" />
        <path d="M-17 -6 Q-16 -2 -6 -1 Q-1 -7 -9 -12 Q-16 -12 -17 -6 Z" fill="#a8774a" />
        <path d="M2 4 Q-17 4 -17 -2 Q-8 3 6 1 Z" fill="#000" opacity=".08" />
        <path d="M3 -15 Q6 -20 10 -14 Z" fill="#e6dac4" />
        <g style={{ ...a('ol-tail'), animationDuration: '1.9s', animationDirection: 'alternate', animationTimingFunction: 'ease-in-out', transformOrigin: '50% 0%' }}><path d="M-17 -6 Q-20 2 -19 9" stroke="#d8c8ac" strokeWidth="1.4" fill="none" /><ellipse cx="-19" cy="10.5" rx="1.6" ry="2.6" fill="#3a2a1c" /></g>
        <g transform="translate(15 -11)"><g style={{ ...a('ol-graze'), animationDuration: '7s', animationTimingFunction: 'ease-in-out', transformOrigin: '0% 0%' }}>
          <path d="M0 0 Q8 1 11 6 L13 12 Q10 15 7 13 L2 7 Z" fill="#efe5d2" /><ellipse cx="11.6" cy="12.6" rx="2.6" ry="1.8" fill="#d8a89a" />
          <path d="M2 0 Q-1 -5 1 -7 M5 0 Q7 -5 10 -5" stroke="#d6c29a" strokeWidth="1.5" fill="none" strokeLinecap="round" />
          <path d="M1 2 Q-4 1 -5 4 Q-2 5 2 4 Z" fill="#e2d2b8" />
          <circle cx="7.4" cy="4.6" r="1" fill="#1b1410" /><circle cx="7.7" cy="4.3" r=".3" fill="#fff" />
        </g></g>
      </g>
      {/* butterflies over the paddy */}
      {[[210, 372, '#f6c453'], [470, 360, '#ffffff']].map(([x, y, c], i) => (
        <g key={i} transform={`translate(${x} ${y})`}><g style={{ ...a('ol-fly'), animationDuration: `${11 + i * 3}s`, animationTimingFunction: 'ease-in-out', animationDelay: `${-i * 4}s` }}>
          <g style={{ ...a('ol-flutter'), animationDuration: '.22s', animationDirection: 'alternate', animationTimingFunction: 'ease-in-out' }}><path d="M0 0 q-6 -7 -7 -1 q1 4 7 1 q6 -7 7 -1 q-1 4 -7 1z" fill={c} stroke="#8a6a2a" strokeWidth=".4" /></g>
        </g></g>
      ))}
      {/* trees along the road, swaying gently in the dusk breeze */}
      {[[388, 268], [416, 262], [596, 262], [40, 230], [70, 224]].map(([x, y], i) => (
        <g key={i} transform={`translate(${x} ${y})`}>
          <rect x="-2" y="0" width="4" height="18" fill="#6b4a2b" />
          <g style={{ ...a('ol-sway'), animationDuration: `${4.6 + (i % 3) * 0.8}s`, animationTimingFunction: 'ease-in-out', animationDelay: `${-i * 0.7}s`, transformOrigin: '50% 100%' }}>
            <circle cx="0" cy="-6" r="13" fill="#3f7a32" />
            <circle cx="-7" cy="-1" r="9" fill="#4c8a3c" />
            <circle cx="8" cy="-2" r="9" fill="#4c8a3c" />
            <circle cx="-3" cy="-11" r="5" fill="#6ca852" opacity=".45" />
          </g>
        </g>
      ))}

      {/* palms on the horizon, their crowns moving in the breeze */}
      {[[236, 196, .8], [548, 188, .9]].map(([x, y, k], i) => (
        <g key={i} transform={`translate(${x} ${y}) scale(${k})`}>
          <path d="M0 40 Q3 18 0 0" fill="none" stroke="#7a5a36" strokeWidth="3" />
          <g style={{ ...a('ol-palm'), animationDuration: `${4 + i}s`, animationTimingFunction: 'ease-in-out', transformOrigin: '50% 100%' }}>
            {[[-22, 4], [-16, -8], [0, -14], [16, -8], [22, 4]].map(([dx, dy], j) => <path key={j} d={`M0 0 Q${dx / 2} ${dy - 6} ${dx} ${dy}`} fill="none" stroke={j % 2 ? '#3f7a32' : '#4c8a3c'} strokeWidth="3.2" strokeLinecap="round" />)}
          </g>
        </g>
      ))}
      {/* a child flying a ghuri (kite) */}
      <path d="M248 372 Q 262 220 300 94" fill="none" stroke="#5b5b4e" strokeWidth=".8" opacity=".55" />
      <g transform="translate(300 76)"><g style={{ ...a('ol-kite'), animationDuration: '5s', animationTimingFunction: 'ease-in-out', transformOrigin: '50% 100%' }}>
        <path d="M0 -14 L11 0 L0 18 L-11 0 Z" fill="#e2433a" /><path d="M0 -14 L11 0 L0 2 Z" fill="#f6c453" /><path d="M0 -14 V18 M-11 0 H11" stroke="#7a2a20" strokeWidth=".7" />
        <g style={{ ...a('ol-ktail'), animationDuration: '1.4s', animationTimingFunction: 'ease-in-out', transformOrigin: '50% 0%' }}><path d="M0 18 q-4 6 0 12 q4 6 0 12" fill="none" stroke="#e2433a" strokeWidth="1.4" /><path d="M-3 28 l6 2 M-3 38 l6 2" stroke="#f6c453" strokeWidth="2" /></g>
      </g></g>
      <g style={{ ...a('ol-bob'), animationDuration: '1.6s', animationTimingFunction: 'ease-in-out' }}>
        <Person x="240" y="348" scale=".5" cloth="#f6c453" lower="#3f6f8f" wrap={null} skin="#9a6235" lungi={false} />
      </g>

      {/* ---- the neighbours' plots (they light up for the area alert) ---- */}
      {NEAR.map((poly, i) => (
        <g key={i}>
          <polygon points={pts(poly)} fill="#86b864" stroke="#2f6e2f" strokeWidth="1.5" strokeOpacity=".5" />
          <polygon points={pts(poly)} fill="#f6c453" style={{ ...a('ol-near'), animationDelay: `${i * 0.25}s` }} opacity="0" />
        </g>
      ))}

      {/* the two neighbours, who raise their phones when the area alert reaches them */}
      {[[352, 268, '#d9c49a', '#6b4a2b', '#2f6e2f'], [84, 342, '#cfe0f0', '#5b4636', '#b23b3b']].map(([x, y, cloth, lower, wrap], i) => (
        <g key={i} style={{ ...a('ol-bob'), animationDuration: `${2.6 + i * .5}s`, animationTimingFunction: 'ease-in-out' }}>
          <Person x={x} y={y} scale=".62" cloth={cloth} lower={lower} wrap={wrap} flip={i === 0}>
            <g style={{ ...a('ol-look'), animationDelay: `${i * .25}s` }} opacity="0">
              <rect x="17" y="14" width="9" height="15" rx="2" fill="#1f2937" /><rect x="18.5" y="16" width="6" height="10" fill="#f6c453" />
            </g>
          </Person>
        </g>
      ))}

      {/* ---- the farmer's plot ---- */}
      <polygon points={pts(PLOT)} fill="url(#ol-paddy)" stroke="#245a28" strokeWidth="2" />
      {Array.from({ length: 6 }, (_, i) => <line key={i} x1={78 + i * 24} y1={262 - i * 4} x2={128 + i * 24} y2={338 - i * 4} stroke="#2f6e2f" strokeWidth="1" opacity=".35" clipPath="url(#ol-plot)" />)}
      {/* the trouble spot the farmer photographs */}
      <g transform="translate(150 300)"><g style={a('ol-spot')} opacity="0">
        <circle r="18" fill="#c98a12" opacity=".35" filter="url(#ol-blur)" />
        <circle r="9" fill="#e0a52a" stroke="#fff" strokeWidth="2" />
        <circle r="3" fill="#fff" />
      </g></g>
      {/* the satellite's view: tiles over the plot, then the review ring */}
      <g clipPath="url(#ol-plot)">
        {TILES.map(([c, r], i) => {
          const sick = (c === 3 && r === 2) || (c === 2 && r === 2) || (c === 3 && r === 1);
          return <rect key={i} x={66 + c * 34} y={234 + r * 28} width="33" height="27" fill={sick ? '#e0a52a' : c % 3 === 1 ? '#6fb352' : '#8fcf6c'} stroke="#ffffff" strokeWidth="1.2" strokeOpacity=".8"
            className="ol-show" style={{ ...a('ol-tile'), animationDelay: `${(r * 6 + c) * 0.045}s` }} opacity="0" />;
        })}
        <rect x="40" y="220" width="46" height="140" fill="#dff7ff" style={a('ol-swath')} opacity="0" />
      </g>
      <polygon points={pts(PLOT)} fill="none" stroke="#ffffff" strokeWidth="3" pathLength="1" strokeDasharray="1" className="ol-show" style={a('ol-ring')} strokeDashoffset="1" strokeLinejoin="round" />
      {/* the officer's magnifier going over the satellite tiles, stopping on the yellowed ones */}
      <g transform="translate(96 262)"><g style={a('ol-lens')} opacity="0" filter="url(#ol-soft)">
        <circle r="15" fill="#ffffff" fillOpacity=".25" stroke="#1c2b1f" strokeWidth="3" /><circle r="15" fill="none" stroke="#fff" strokeWidth="1" />
        <path d="M11 11 l12 12" stroke="#1c2b1f" strokeWidth="5" strokeLinecap="round" />
      </g></g>

      {/* the farmer at the edge of the plot, phone up */}
      <g style={{ ...a('ol-bob'), animationDuration: '2.4s', animationTimingFunction: 'ease-in-out' }}>
      <Person x="196" y="252" scale=".9" wrap="#b23b3b" lower="#3f6f8f">
        <g style={a('ol-phone')}>
          <path d="M20 39 q6 -8 4 -18" fill="none" stroke="#e9eef2" strokeWidth="6" strokeLinecap="round" />
          <rect x="19" y="12" width="9" height="15" rx="2" fill="#1f2937" stroke="#9ca3af" strokeWidth="1" />
          <rect x="20.5" y="14" width="6" height="10" fill="#9fd3ff" />
          <circle cx="23.5" cy="19" r="8" fill="#fff" style={a('ol-flash')} opacity="0" />
          {[0, .35, .7].map((d, i) => <circle key={i} cx="23.5" cy="10" r="10" fill="none" stroke="#fff" strokeWidth="1.6" style={{ ...a('ol-signal'), animationDelay: `${d}s` }} opacity="0" />)}
        </g>
      </Person>
      </g>
      <g style={a('ol-badge')} opacity="0" filter="url(#ol-soft)">
        <rect x="130" y="212" width={bn ? 172 : 176} height="26" rx="13" fill="url(#ol-glass)" />
        <circle cx="146" cy="225" r="6" fill="#e0a52a" />
        <text x="158" y="229.5" fontSize="12.5" fontWeight="600" fill="#1c2b1f">{T('ছবি + জায়গা পাঠানো হচ্ছে', 'Photo + location sent')}</text>
      </g>

      {/* a woman carrying a basket of vegetables along the bund */}
      <g transform="translate(-70 352)"><g style={{ ...a('ol-walk'), animationDuration: '38s', animationTimingFunction: 'linear' }}>
        <g style={{ ...a('ol-bob'), animationDuration: '.6s', animationTimingFunction: 'ease-in-out' }}>
          <g transform="scale(.66)">
            <ellipse cx="0" cy="62" rx="14" ry="3.2" fill="#0d2614" opacity=".22" />
            <g style={{ ...a('ol-step'), animationDuration: '.6s', animationDirection: 'alternate', animationTimingFunction: 'ease-in-out', transformOrigin: '50% 0%' }}><rect x="-5" y="40" width="5" height="22" rx="2" fill="#8a4a6a" /></g>
            <g style={{ ...a('ol-step'), animationDuration: '.6s', animationDirection: 'alternate-reverse', animationTimingFunction: 'ease-in-out', transformOrigin: '50% 0%' }}><rect x="0" y="40" width="5" height="22" rx="2" fill="#7a3a5a" /></g>
            <path d="M-12 16 Q0 10 12 16 L14 50 L-14 50 Z" fill="#c2386b" /><path d="M-12 18 L12 34" stroke="#f6c453" strokeWidth="3" />
            <path d="M10 20 q8 -10 2 -26" fill="none" stroke="#a8713f" strokeWidth="4" strokeLinecap="round" />
            <circle cx="0" cy="7" r="8" fill="#a8713f" /><path d="M-9 8 q9 -14 18 0 q-2 -11 -9 -11 q-7 0 -9 11z" fill="#c2386b" />
            <path d="M-14 -6 L14 -6 L10 -16 L-10 -16 Z" fill="#b88a4a" /><circle cx="-5" cy="-18" r="4" fill="#e2433a" /><circle cx="3" cy="-19" r="4.5" fill="#5fae3a" /><circle cx="9" cy="-17" r="3" fill="#7a4aa0" />
          </g>
        </g>
      </g></g>

      {/* ---- the upazila office ---- */}
      <g transform="translate(420 150)">
        <ellipse cx="68" cy="94" rx="90" ry="10" fill="#0d2614" opacity=".14" />
        <rect x="0" y="36" width="136" height="58" rx="4" fill="#f7f3e8" stroke="#c9b99a" strokeWidth="1.5" />
        <path d="M-6 38 L68 6 L142 38 Z" fill="#b9553a" />
        <path d="M-6 38 L68 6 L142 38 L136 44 L68 14 L0 44 Z" fill="#9a4330" />
        <rect x="56" y="58" width="24" height="36" rx="2" fill="#245a28" />
        <rect x="66" y="74" width="3" height="3" fill="#ffd98a" />
        {[12, 100].map((x) => <g key={x}><rect x={x} y="52" width="22" height="18" rx="2" fill="#9fd3ff" stroke="#c9b99a" /><rect x={x} y="52" width="22" height="18" rx="2" fill="#ffe29a" style={a('ol-office')} opacity=".15" /></g>)}
        <rect x="128" y="-4" width="2" height="42" fill="#6b4a2b" /><g style={{ ...a('ol-flag'), animationDuration: '1.8s', animationTimingFunction: 'ease-in-out', transformOrigin: '0% 50%' }}><path d="M130 -4 L152 2 L130 8 Z" fill="#2f6e2f" /><circle cx="140" cy="2" r="2.4" fill="#d33" /></g>
        <rect x="-4" y="20" width="144" height="15" rx="4" fill="#245a28" />
        <text x="68" y="31" textAnchor="middle" fontSize={bn ? 9.5 : 7.6} fontWeight="700" letterSpacing=".1" fill="#fff">{T('উপজেলা কৃষি অফিস', 'UPAZILA AGRICULTURE OFFICE')}</text>
      </g>
      {/* the officer at the door, with the review chips beside her */}
      <g style={{ ...a('ol-bob'), animationDuration: '3s', animationTimingFunction: 'ease-in-out' }}>
      <Person x="470" y="196" scale=".85" cloth="#245a28" lower="#1f2937" wrap={null} flip skin="#8a5a33" hair="#1f1a17" lungi={false}>
        <rect x="-14" y="22" width="8" height="11" rx="1.5" fill="#f3e9d2" stroke="#c9b99a" strokeWidth=".8" />
      </Person>
      </g>
      <g className="ol-show" style={a('ol-chip')} opacity="0" filter="url(#ol-soft)">
        <rect x="404" y="258" width="190" height="32" rx="10" fill="url(#ol-glass)" />
        <path d="M416 277 q-6 0 -6 -6 q0 -6 6 -6 q2 -6 9 -5 q7 1 7 7 q5 0 5 5 q0 5 -5 5 z" fill="#8ec5dc" />
        <text x="440" y="273" fontSize="11.5" fontWeight="700" fill="#1c2b1f">{T('৩ দিনে ৪২ মিমি বৃষ্টি', '42 mm rain in 3 days')}</text>
        <text x="440" y="285" fontSize="9" fill="#5b6b5e">{T('নাসা পাওয়ার · মডেল', 'NASA POWER · MODEL')}</text>
      </g>
      <g className="ol-show" style={{ ...a('ol-chip'), animationDelay: '.5s' }} opacity="0" filter="url(#ol-soft)">
        <rect x="404" y="296" width="190" height="32" rx="10" fill="url(#ol-glass)" />
        <rect x="414" y="305" width="14" height="14" rx="3" fill="#e0a52a" /><rect x="417" y="308" width="8" height="8" fill="#fff" opacity=".8" />
        <text x="440" y="311" fontSize="11.5" fontWeight="700" fill="#1c2b1f">{T('সবুজ কমেছে ২ সপ্তাহে', 'Greenness down, 2 weeks')}</text>
        <text x="440" y="323" fontSize="9" fill="#5b6b5e">{T('সেন্টিনেল-২ · উপগ্রহ', 'Sentinel-2 · SAT')}</text>
      </g>
      <g className="ol-show" style={{ ...a('ol-chip'), animationDelay: '1s' }} opacity="0" filter="url(#ol-soft)">
        <rect x="404" y="334" width="190" height="32" rx="10" fill="url(#ol-glass)" />
        <circle cx="421" cy="350" r="7" fill="#245a28" />
        <path d="M417.5 350 l2.5 2.5 l4.5 -5" fill="none" stroke="#fff" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
        <text x="440" y="349" fontSize="11" fontWeight="700" fill="#1c2b1f">{T('ট্রায়াজ ও সাপ্তাহিক ব্রিফ', 'Triage & Deep AI Brief')}</text>
        <text x="440" y="361" fontSize="9" fill="#5b6b5e">{T('W3C VC 2.0 · স্বাক্ষর প্রস্তুত', 'W3C VC 2.0 · Ready to sign')}</text>
      </g>
      <g className="ol-show" style={a('ol-badge2')} opacity="0" filter="url(#ol-soft)">
        <rect x="372" y="118" width={bn ? 140 : 134} height="26" rx="13" fill="#245a28" />
        <path d="M382 131 l5 5 l9 -10" fill="none" stroke="#fff" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
        <text x="402" y="135.5" fontSize="12.5" fontWeight="600" fill="#fff">{T('পরামর্শ পাঠানো হলো', 'Advice sent back')}</text>
      </g>

      {/* ---- the satellite pass ---- */}
      <g transform="translate(0 48)"><g style={a('ol-sat')} opacity="0">
        <g transform="translate(0 0)">
          <rect x="-26" y="-4" width="20" height="9" fill="#9fd3ff" stroke="#1f2937" strokeWidth="1" />
          <rect x="6" y="-4" width="20" height="9" fill="#9fd3ff" stroke="#1f2937" strokeWidth="1" />
          <rect x="-6" y="-7" width="12" height="15" rx="2" fill="#e5e7eb" stroke="#1f2937" strokeWidth="1" />
          <circle cx="0" cy="12" r="3" fill="#f6c453" />
          <path d="M-12 14 L0 190 L12 14 Z" fill="#dff7ff" opacity=".35" />
        </g>
      </g></g>

      {/* the rain the record shows: a shower over the plot while the weather card is up */}
      <g transform="translate(150 182)"><g style={a('ol-shower')} opacity="0">
        <ellipse cx="34" cy="10" rx="40" ry="11" fill="#8fa3b4" /><ellipse cx="18" cy="2" rx="18" ry="13" fill="#a7b8c6" /><ellipse cx="44" cy="-2" rx="22" ry="15" fill="#b8c7d3" />
        {Array.from({ length: 9 }, (_, i) => <path key={i} d={`M${4 + i * 8} 22 l-2 7`} stroke="#6fa3d6" strokeWidth="1.6" strokeLinecap="round" style={{ ...a('ol-drop'), animationDuration: '.8s', animationTimingFunction: 'linear', animationDelay: `${-i * .09}s` }} />)}
      </g></g>

      {/* ---- the route and the two packets ---- */}
      <path d={ROUTE} fill="none" stroke="#ffffff" strokeWidth="2.5" strokeDasharray="1" pathLength="1" strokeLinecap="round" className="ol-show" style={a('ol-route')} strokeDashoffset="1" opacity=".35" />
      <path d={ROUTE} fill="none" stroke="#245a28" strokeWidth="1" strokeDasharray="4 6" opacity=".35" />
      {/* glowing trails that follow the two packets */}
      {running && [['0;0;1;1', '0;0.03;0.25;1', '0;.8;.8;0;0', '0;0.04;0.24;0.27;1', '#fff2b8'], ['1;1;0;0', '0;0.585;0.8;1', '0;0;.8;.8;0;0', '0;0.585;0.6;0.79;0.82;1', '#bfe3b0']].map(([kp, kt, ov, okt, c], i) => (
        <g key={i} opacity="0">
          <circle r="16" fill={c} filter="url(#ol-blur)" />
          <animateMotion dur={`${CYCLE}s`} begin="-0.12s" repeatCount="indefinite" keyPoints={kp} keyTimes={kt} calcMode="linear"><mpath href="#ol-route" /></animateMotion>
          <animate attributeName="opacity" dur={`${CYCLE}s`} begin="-0.12s" repeatCount="indefinite" values={ov} keyTimes={okt} />
        </g>
      ))}
      {/* the report: a photo card going to the office */}
      <g filter="url(#ol-soft)">
        <g>
          <rect x="-22" y="-16" width="44" height="32" rx="7" fill="url(#ol-glass)" stroke="#c9d6c4" />
          <rect x="-17" y="-11" width="18" height="14" rx="2" fill="#7fb85f" /><circle cx="-6" cy="-5" r="3" fill="#e0a52a" />
          <rect x="4" y="-10" width="14" height="3" rx="1.5" fill="#9ca3af" /><rect x="4" y="-4" width="10" height="3" rx="1.5" fill="#9ca3af" />
          <path d="M11 4 c-3 0 -5 2 -5 5 c0 4 5 7 5 7 s5 -3 5 -7 c0 -3 -2 -5 -5 -5 z" fill="#b23b3b" />
          {running && <animateMotion dur={`${CYCLE}s`} repeatCount="indefinite" keyPoints="0;0;1;1" keyTimes="0;0.03;0.25;1" calcMode="linear" rotate="0"><mpath href="#ol-route" /></animateMotion>}
          {running ? <animate attributeName="opacity" dur={`${CYCLE}s`} repeatCount="indefinite" values="0;1;1;0;0" keyTimes="0;0.03;0.25;0.28;1" /> : null}
          {!running && <set attributeName="opacity" to="0" />}
        </g>
      </g>
      {/* the advice: a green card coming back to the phone */}
      <g filter="url(#ol-soft)">
        <g>
          <rect x="-22" y="-16" width="44" height="32" rx="7" fill="#245a28" />
          <path d="M-13 1 l5 5 l10 -11" fill="none" stroke="#fff" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
          <rect x="4" y="-9" width="14" height="3" rx="1.5" fill="#bfe3b0" /><rect x="4" y="-3" width="12" height="3" rx="1.5" fill="#bfe3b0" /><rect x="4" y="3" width="8" height="3" rx="1.5" fill="#bfe3b0" />
          {running && <animateMotion dur={`${CYCLE}s`} repeatCount="indefinite" keyPoints="1;1;0;0" keyTimes="0;0.585;0.8;1" calcMode="linear" rotate="0"><mpath href="#ol-route" /></animateMotion>}
          {running ? <animate attributeName="opacity" dur={`${CYCLE}s`} repeatCount="indefinite" values="0;0;1;1;0;0" keyTimes="0;0.585;0.6;0.8;0.83;1" /> : null}
          {!running && <set attributeName="opacity" to="0" />}
        </g>
      </g>

      {/* ---- advice arrives: the phone's bubble, then the area alert ---- */}
      <g transform="translate(228 258)"><g style={a('ol-burst')} opacity="0">{Array.from({ length: 8 }, (_, i) => { const t = (i / 8) * Math.PI * 2; return <line key={i} x1={Math.cos(t) * 13} y1={Math.sin(t) * 13} x2={Math.cos(t) * 21} y2={Math.sin(t) * 21} stroke={i % 2 ? '#f6c453' : '#ffffff'} strokeWidth="2.4" strokeLinecap="round" />; })}</g></g>
      <g className="ol-show" style={a('ol-done')} opacity="0"><circle cx="228" cy="258" r="9" fill="#245a28" stroke="#fff" strokeWidth="2" /><path d="M223.5 258 l3 3 l6 -7" fill="none" stroke="#fff" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></g>
      <g className="ol-show" style={a('ol-bubble')} opacity="0" filter="url(#ol-soft)">
        <path d="M236 206 h226 a10 10 0 0 1 10 10 v34 a10 10 0 0 1 -10 10 h-194 l-14 10 v-10 h-18 a10 10 0 0 1 -10 -10 v-34 a10 10 0 0 1 10 -10 z" fill="url(#ol-glass)" stroke="#c9d6c4" />
        <text x="248" y="226" fontSize="12.5" fontWeight="700" fill="#1c2b1f">{T('পাতার দাগ: ব্লাস্ট নয়, ছত্রাক', 'Leaf spots: a fungus, not blast')}</text>
        <text x="248" y="244" fontSize="10.5" fill="#3f4f43">{T('স্বাক্ষরিত রসিদ · অ্যাপ, ৭০-অক্ষর SMS, কল', 'Signed W3C VC · App, 70-char SMS, call')}</text>
        <g transform="translate(436 236)"><rect x="0" y="-9" width="12" height="18" rx="2" fill="#1f2937" /><circle cx="22" cy="0" r="7" fill="#245a28" /><path d="M19 -2 q3 5 7 5" fill="none" stroke="#fff" strokeWidth="1.6" strokeLinecap="round" /></g>
      </g>
      {/* the alert ring from the office over the neighbours */}
      <g transform="translate(488 246)"><g style={a('ol-wave')} opacity="0"><circle r="460" fill="none" stroke="#f6c453" strokeWidth="4" /><circle r="380" fill="none" stroke="#f6c453" strokeWidth="2.5" opacity=".6" /><circle r="300" fill="none" stroke="#fff" strokeWidth="1.5" opacity=".5" /></g></g>
      {[[312, 240], [60, 362]].map(([x, y], i) => (
        <g key={i} transform={`translate(${x} ${y})`}><g style={{ ...a('ol-nping'), animationDelay: `${i * .25}s` }} opacity="0" filter="url(#ol-soft)">
          <circle r="13" fill="#1c2b1f" /><rect x="-4" y="-7" width="8" height="13" rx="1.6" fill="#f6c453" /><rect x="-2.6" y="-5" width="5.2" height="8" fill="#1c2b1f" />
        </g></g>
      ))}
      <g style={a('ol-bell')} opacity="0" filter="url(#ol-soft)">
        <rect x="40" y="150" width={bn ? 262 : 300} height="28" rx="14" fill="#1c2b1f" />
        <path d="M56 170 a6 6 0 0 0 6 -6 v-3 a6 6 0 0 0 -12 0 v3 a6 6 0 0 0 6 6 z M54 171 h4" fill="#f6c453" />
        <text x="70" y="168.5" fontSize="12" fontWeight="600" fill="#fff">{T('কাছেই একই সমস্যা · একটাই পরামর্শ সবাইকে', 'Same problem nearby · one advisory to all')}</text>
      </g>
      </g>
      <g transform={`translate(24 ${TOP + 112})`}>
        <rect width={bn ? 188 : 222} height="20" rx="10" fill="#ffffff" fillOpacity=".55" />
        <text x="10" y="13.5" fontSize="10.5" fontWeight="600" fill="#1c2b1f" opacity=".72">{T('দৃশ্যটি উদাহরণ · তথ্যের ধরন লেবেলে', 'An illustration · data kinds as labelled')}</text>
      </g>
    </svg>
  );
}
