// Animated covers for the three games on /games, drawn in SVG (no photos): Season Showdown's winter mustard morning with
// its two choices, Harvest Horizon's low-poly farm under passing clouds, and Tara the little satellite bringing rain to
// the fields at dawn. Painted for depth: layered distance with atmospheric haze, light from the sun, cast shadows,
// depth-of-field blur in the foreground, film grain and a vignette. Each scene fills its box (xMidYMid slice) and is
// decorative (aria-hidden). Motion is CSS only and stops under prefers-reduced-motion. Animated groups sit inside a
// positioning <g>, because a CSS transform replaces an element's own transform attribute.
import { useId } from 'react';

const rand = (seed) => () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
const f1 = (n) => n.toFixed(1);

const CSS = `
.ga [class*="ga-"]{transform-box:fill-box}
.ga-drift{animation:ga-drift var(--d,60s) linear var(--dl,0s) infinite}
@keyframes ga-drift{from{transform:translateX(-140px)}to{transform:translateX(560px)}}
.ga-fog{animation:ga-fog var(--d,20s) ease-in-out var(--dl,0s) infinite alternate}
@keyframes ga-fog{from{transform:translateX(-30px)}to{transform:translateX(30px)}}
.ga-spin{transform-origin:50% 50%;animation:ga-spin 90s linear infinite}
@keyframes ga-spin{to{transform:rotate(360deg)}}
.ga-sway{transform-origin:50% 100%;animation:ga-sway var(--d,3.6s) ease-in-out var(--dl,0s) infinite alternate}
@keyframes ga-sway{from{transform:rotate(-3.5deg) skewX(-2deg)}to{transform:rotate(3.5deg) skewX(2deg)}}
.ga-wave{animation:ga-wave 7s ease-in-out infinite}
@keyframes ga-wave{from{transform:translateX(-260px)}to{transform:translateX(420px)}}
.ga-bob{animation:ga-bob var(--d,4s) ease-in-out var(--dl,0s) infinite}
@keyframes ga-bob{0%,100%{transform:translateY(0)}50%{transform:translateY(-5px)}}
.ga-pulse{animation:ga-pulse var(--d,5s) ease-in-out infinite}
@keyframes ga-pulse{0%,100%{opacity:.6}50%{opacity:1}}
.ga-card{transform-origin:50% 50%;animation:ga-card 6s ease-in-out var(--dl,0s) infinite}
@keyframes ga-card{0%,100%{transform:translateY(0) rotate(var(--r,0deg))}50%{transform:translateY(-6px) rotate(calc(var(--r,0deg) * -.6))}}
.ga-check{stroke-dasharray:40;animation:ga-check 6s ease-in-out infinite}
@keyframes ga-check{0%,22%{stroke-dashoffset:40}40%,86%{stroke-dashoffset:0}100%{stroke-dashoffset:40}}
.ga-ring{transform-origin:50% 50%;animation:ga-ring 6s ease-out infinite}
@keyframes ga-ring{0%,38%{transform:scale(.7);opacity:0}46%{opacity:.7}82%,100%{transform:scale(1.7);opacity:0}}
.ga-bee{animation:ga-bee var(--d,10s) ease-in-out var(--dl,0s) infinite}
@keyframes ga-bee{0%{transform:translate(0,0)}20%{transform:translate(40px,-16px)}40%{transform:translate(90px,-4px)}60%{transform:translate(120px,12px)}80%{transform:translate(52px,20px)}100%{transform:translate(0,0)}}
.ga-rise{animation:ga-rise var(--d,9s) linear var(--dl,0s) infinite}
@keyframes ga-rise{0%{transform:translate(0,0);opacity:0}15%{opacity:.9}100%{transform:translate(22px,-70px);opacity:0}}
.ga-grow{transform-origin:50% 100%;animation:ga-grow 10s cubic-bezier(.3,.7,.3,1) var(--dl,0s) infinite}
@keyframes ga-grow{0%{transform:scale(.1)}50%,93%{transform:scale(1)}100%{transform:scale(.1)}}
.ga-walk{animation:ga-walk 18s ease-in-out infinite alternate}
@keyframes ga-walk{from{transform:translateX(0)}to{transform:translateX(150px)}}
.ga-step{transform-origin:50% 0;animation:ga-step .6s ease-in-out infinite alternate}
@keyframes ga-step{from{transform:rotate(-16deg)}to{transform:rotate(16deg)}}
.ga-rain{animation:ga-rain .9s linear var(--dl,0s) infinite}
@keyframes ga-rain{from{transform:translate(0,-4px);opacity:0}20%{opacity:.8}to{transform:translate(-8px,60px);opacity:0}}
.ga-shower{animation:ga-shower 26s linear infinite}
@keyframes ga-shower{from{transform:translateX(-200px)}to{transform:translateX(560px)}}
.ga-shadow{animation:ga-shadow 30s linear var(--dl,0s) infinite}
@keyframes ga-shadow{from{transform:translateX(-260px)}to{transform:translateX(560px)}}
.ga-smoke{transform-origin:50% 50%;animation:ga-smoke 6s ease-out var(--dl,0s) infinite}
@keyframes ga-smoke{from{transform:translate(0,0) scale(.5);opacity:.75}to{transform:translate(14px,-40px) scale(2);opacity:0}}
.ga-boat{animation:ga-boat 34s ease-in-out infinite alternate}
@keyframes ga-boat{from{transform:translateX(0)}to{transform:translateX(170px)}}
.ga-rock{transform-origin:50% 100%;animation:ga-rock 2.6s ease-in-out infinite alternate}
@keyframes ga-rock{from{transform:rotate(-2deg)}to{transform:rotate(2deg)}}
.ga-shimmer{stroke-dasharray:10 16;animation:ga-shimmer 3s linear var(--dl,0s) infinite}
@keyframes ga-shimmer{to{stroke-dashoffset:-52}}
.ga-graze{transform-origin:85% 20%;animation:ga-graze 7s ease-in-out infinite}
@keyframes ga-graze{0%,40%,100%{transform:rotate(0)}55%,85%{transform:rotate(24deg)}}
.ga-tail{transform-origin:50% 0;animation:ga-tail 1.8s ease-in-out infinite alternate}
@keyframes ga-tail{from{transform:rotate(-18deg)}to{transform:rotate(14deg)}}
.ga-bird{animation:ga-bird 24s linear var(--dl,0s) infinite}
@keyframes ga-bird{from{transform:translate(-80px,0)}to{transform:translate(500px,-36px)}}
.ga-flap{transform-origin:50% 100%;animation:ga-flap .45s ease-in-out infinite alternate}
@keyframes ga-flap{from{transform:scaleY(1)}to{transform:scaleY(-.5)}}
.ga-twinkle{animation:ga-twinkle var(--d,3s) ease-in-out var(--dl,0s) infinite}
@keyframes ga-twinkle{0%,100%{opacity:.15}50%{opacity:1}}
.ga-shoot{animation:ga-shoot 9s ease-in var(--dl,0s) infinite}
@keyframes ga-shoot{0%,82%{transform:translate(0,0);opacity:0}84%{opacity:1}96%,100%{transform:translate(-150px,70px);opacity:0}}
.ga-tilt{transform-origin:50% 50%;animation:ga-tilt 8s ease-in-out infinite}
@keyframes ga-tilt{0%,100%{transform:translateY(0) rotate(-5deg)}50%{transform:translateY(-9px) rotate(4deg)}}
.ga-sheen{animation:ga-sheen 4.5s ease-in-out infinite}
@keyframes ga-sheen{0%,30%{transform:translateX(-40px)}70%,100%{transform:translateX(40px)}}
.ga-blink{transform-origin:50% 50%;animation:ga-blink 5s infinite}
@keyframes ga-blink{0%,92%,100%{transform:scaleY(1)}95%{transform:scaleY(.1)}}
.ga-beam{animation:ga-beam 3.4s ease-in-out infinite}
@keyframes ga-beam{0%,100%{opacity:.2}50%{opacity:.55}}
.ga-drop{animation:ga-drop 2.2s cubic-bezier(.55,0,1,1) var(--dl,0s) infinite}
@keyframes ga-drop{0%{transform:translateY(0) scaleY(.8);opacity:0}10%{opacity:1}88%{opacity:1}100%{transform:translateY(var(--fall,60px)) scaleY(1.3);opacity:0}}
.ga-splash{transform-origin:50% 50%;animation:ga-splash 2.2s ease-out var(--dl,0s) infinite}
@keyframes ga-splash{0%,84%{transform:scale(.2);opacity:0}90%{opacity:.9}100%{transform:scale(2);opacity:0}}
.ga-orbit{stroke-dasharray:3 8;animation:ga-orbit 7s linear infinite}
@keyframes ga-orbit{to{stroke-dashoffset:-110}}
.ga-earthcloud{animation:ga-earthcloud 50s linear var(--dl,0s) infinite}
@keyframes ga-earthcloud{from{transform:translateX(-120px)}to{transform:translateX(220px)}}
@media (prefers-reduced-motion:reduce){.ga *{animation:none!important}}
`;

// Film grain + vignette shared by every scene.
function Finish({ p, dark = false }) {
  return (
    <>
      <rect width="400" height="260" fill={`url(#${p}vig)`} />
      <rect width="400" height="260" filter={`url(#${p}grain)`} opacity={dark ? 0.1 : 0.07} style={{ mixBlendMode: 'overlay' }} />
    </>
  );
}
function FinishDefs({ p, vig = '#1a2a14' }) {
  return (
    <>
      <radialGradient id={`${p}vig`} cx="50%" cy="48%" r="75%"><stop offset=".55" stopColor={vig} stopOpacity="0" /><stop offset="1" stopColor={vig} stopOpacity=".42" /></radialGradient>
      <filter id={`${p}grain`} x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency=".9" numOctaves="2" stitchTiles="stitch" /><feColorMatrix type="saturate" values="0" /></filter>
      <filter id={`${p}soft`} x="-30%" y="-60%" width="160%" height="220%"><feGaussianBlur stdDeviation="4" /></filter>
      <filter id={`${p}soft2`} x="-30%" y="-60%" width="160%" height="220%"><feGaussianBlur stdDeviation="1.4" /></filter>
      <filter id={`${p}drop`} x="-40%" y="-40%" width="180%" height="190%"><feDropShadow dx="0" dy="5" stdDeviation="5" floodColor="#1d2a12" floodOpacity=".35" /></filter>
    </>
  );
}

function Svg({ children, className }) {
  return (
    <svg className={`ga ${className}`} viewBox="0 0 400 260" preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false">
      <style>{CSS}</style>
      {children}
    </svg>
  );
}

// God rays: thin wedges from the sun, turning slowly.
function Rays({ cx, cy, color, n = 14, len = 230, op = 0.16 }) {
  const w = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2, b = a + 0.07;
    w.push(`M${cx} ${cy} L${f1(cx + Math.cos(a) * len)} ${f1(cy + Math.sin(a) * len)} L${f1(cx + Math.cos(b) * len)} ${f1(cy + Math.sin(b) * len)}Z`);
  }
  return <g className="ga-spin" opacity={op}><path d={w.join(' ')} fill={color} /></g>;
}

// 1 · Season Showdown: a Rabi morning in the mustard, fog lifting, and the two choices (old habit ✕, right tool ✓).
export function ShowdownArt({ className = '' }) {
  const p = useId().replace(/:/g, '');
  const r = rand(11);
  const speck = Array.from({ length: 260 }, () => { const t = Math.pow(r(), 1.7); return { x: r() * 400, y: 150 + t * 70, s: 0.5 + t * 1.8, c: r() }; });
  const near = Array.from({ length: 34 }, (_, i) => ({ x: r() * 430 - 15, y: 214 + r() * 50, s: 0.9 + r() * 0.8, d: 3 + r() * 2.4, dl: -r() * 5, n: 3 + Math.floor(r() * 4), i })).sort((a, b) => a.y - b.y);
  const pollen = Array.from({ length: 14 }, (_, i) => ({ x: r() * 400, y: 190 + r() * 60, d: 7 + r() * 6, dl: -r() * 10, i }));
  const furrows = Array.from({ length: 15 }, (_, i) => { const bx = -240 + i * 63; return `M200 150 L${bx} 270`; }).join(' ');
  const stem = (n) => Array.from({ length: n }, (_, k) => { const a = (k / n - 0.5) * 1.6; return { x: Math.sin(a) * 6, y: -26 - Math.cos(a) * 5 - (k % 2) * 3 }; });
  return (
    <Svg className={className}>
      <defs>
        <FinishDefs p={p} vig="#3a2a08" />
        <linearGradient id={`${p}sky`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#8fb9d6" /><stop offset=".45" stopColor="#d9e1d3" /><stop offset=".85" stopColor="#f9e6b0" /><stop offset="1" stopColor="#fde7a0" /></linearGradient>
        <radialGradient id={`${p}sun`}><stop offset="0" stopColor="#fffbea" /><stop offset=".18" stopColor="#fff1b8" /><stop offset=".45" stopColor="#ffd77a" stopOpacity=".55" /><stop offset="1" stopColor="#ffd77a" stopOpacity="0" /></radialGradient>
        <linearGradient id={`${p}field`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#f3e27a" /><stop offset=".25" stopColor="#ecd23a" /><stop offset=".7" stopColor="#c9ad16" /><stop offset="1" stopColor="#7d7414" /></linearGradient>
        <linearGradient id={`${p}haze`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#fff8df" stopOpacity="0" /><stop offset=".5" stopColor="#fff8df" stopOpacity=".85" /><stop offset="1" stopColor="#fff8df" stopOpacity="0" /></linearGradient>
        <linearGradient id={`${p}wave`} x1="0" y1="0" x2="1" y2="0"><stop offset="0" stopColor="#fff6b0" stopOpacity="0" /><stop offset=".5" stopColor="#fff6b0" stopOpacity=".45" /><stop offset="1" stopColor="#fff6b0" stopOpacity="0" /></linearGradient>
        <linearGradient id={`${p}glass`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#ffffff" stopOpacity=".95" /><stop offset="1" stopColor="#f1ece0" stopOpacity=".88" /></linearGradient>
        <linearGradient id={`${p}green`} x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#2f9e5a" /><stop offset="1" stopColor="#155a30" /></linearGradient>
        <clipPath id={`${p}fieldclip`}><rect y="150" width="400" height="110" /></clipPath>
      </defs>
      <rect width="400" height="260" fill={`url(#${p}sky)`} />
      <Rays cx={300} cy={112} color="#fff4c8" op={0.22} />
      <circle className="ga-pulse" cx="300" cy="112" r="95" fill={`url(#${p}sun)`} />
      <circle cx="300" cy="112" r="13" fill="#fffdf2" />
      {[[0, 40, 1.1, '80s'], [-40, 66, 0.8, '110s']].map(([dl, y, s, d], i) => (
        <g key={i} className="ga-drift" style={{ '--d': d, '--dl': `${dl}s` }}><g transform={`translate(0 ${y}) scale(${s})`} filter={`url(#${p}soft)`} opacity=".8"><ellipse cx="30" cy="0" rx="46" ry="8" fill="#fff" /><ellipse cx="60" cy="-4" rx="30" ry="7" fill="#fff" /></g></g>
      ))}
      {/* three layers of distance, fading into the haze */}
      <path d="M0 140 Q30 128 60 136 Q90 122 122 134 Q160 120 196 132 Q232 118 270 130 Q310 120 350 132 Q378 124 400 130 L400 152 L0 152Z" fill="#a9bcb0" opacity=".7" />
      <path d="M0 146 Q24 134 46 143 L52 128 L58 143 Q90 132 120 144 Q140 136 158 145 L164 130 L170 145 Q210 138 240 146 Q262 132 286 145 L292 127 L298 145 Q340 136 372 146 Q388 140 400 144 L400 154 L0 154Z" fill="#7f9a80" />
      {[[52, 128], [164, 130], [292, 127]].map(([x, y], i) => <path key={i} d={`M${x} ${y} q-9 -2 -14 3 M${x} ${y} q8 -4 14 0 M${x} ${y} q-4 -8 -11 -9 M${x} ${y} q5 -8 12 -8`} stroke="#7f9a80" strokeWidth="2.6" fill="none" strokeLinecap="round" />)}
      <g fill="#6d886c">{[[96, 146], [226, 147], [340, 147]].map(([x, y], i) => <path key={i} d={`M${x - 9} ${y} V${y - 6} L${x} ${y - 12} L${x + 9} ${y - 6} V${y}Z`} />)}</g>
      <rect y="132" width="400" height="34" fill={`url(#${p}haze)`} />
      {/* the field */}
      <rect y="150" width="400" height="110" fill={`url(#${p}field)`} />
      <g clipPath={`url(#${p}fieldclip)`}>
        <path d={furrows} stroke="#8f7f16" strokeWidth="2" opacity=".25" />
        {speck.map((s, i) => <circle key={i} cx={f1(s.x)} cy={f1(s.y)} r={f1(s.s)} fill={s.c < 0.6 ? '#ffe347' : s.c < 0.85 ? '#f5c816' : '#8aa52a'} />)}
        <rect className="ga-wave" x="0" y="150" width="220" height="110" fill={`url(#${p}wave)`} />
      </g>
      <g className="ga-fog" style={{ '--d': '18s' }} filter={`url(#${p}soft)`}><ellipse cx="110" cy="158" rx="160" ry="10" fill="#fffdf0" opacity=".75" /><ellipse cx="320" cy="166" rx="130" ry="8" fill="#fffdf0" opacity=".6" /></g>
      {/* the two choices, floating in the morning light */}
      <g transform="translate(150 80)"><g className="ga-card" style={{ '--r': '-7deg' }} filter={`url(#${p}drop)`}>
        <rect x="-30" y="-38" width="60" height="76" rx="11" fill={`url(#${p}glass)`} stroke="#fff" />
        <circle cx="0" cy="-7" r="16" fill="#ebe4d4" />
        <path d="M-7.5 -14.5 L7.5 0.5 M7.5 -14.5 L-7.5 0.5" stroke="#a5987d" strokeWidth="4" strokeLinecap="round" />
        <rect x="-18" y="17" width="36" height="5" rx="2.5" fill="#e2dac8" /><rect x="-12" y="26" width="24" height="4" rx="2" fill="#ece5d6" />
      </g></g>
      <g transform="translate(244 84)"><g className="ga-card" style={{ '--r': '5deg', '--dl': '-3s' }}>
        <circle className="ga-ring" cx="0" cy="-7" r="22" fill="none" stroke="#e9ffe9" strokeWidth="2.5" />
        <g filter={`url(#${p}drop)`}><rect x="-32" y="-40" width="64" height="80" rx="12" fill={`url(#${p}green)`} /></g>
        <path d="M-28 -36 H24 Q30 -36 30 -30 V-20 Q0 -26 -30 -14 V-30 Q-30 -36 -28 -36Z" fill="#fff" opacity=".12" />
        <circle cx="0" cy="-7" r="17" fill="#3fb36b" />
        <path className="ga-check" d="M-9 -7 L-2 1 L11 -14" fill="none" stroke="#fff" strokeWidth="4.5" strokeLinecap="round" strokeLinejoin="round" />
        <rect x="-19" y="19" width="38" height="5" rx="2.5" fill="#9fdcb4" /><rect x="-13" y="28" width="26" height="4" rx="2" fill="#5fae7c" />
      </g></g>
      {/* near mustard: stems with leaves and flower heads, the closest softly out of focus */}
      {near.map((f) => (
        <g key={f.i} transform={`translate(${f1(f.x)} ${f1(f.y)}) scale(${f.s.toFixed(2)})`} filter={f.y > 250 ? `url(#${p}soft2)` : undefined}>
          <g className="ga-sway" style={{ '--d': `${f.d.toFixed(1)}s`, '--dl': `${f.dl.toFixed(1)}s` }}>
            <path d="M0 0 Q1 -14 0 -26" stroke="#6e8f2c" strokeWidth="1.8" fill="none" />
            <path d="M0 -8 Q-9 -12 -11 -6 Q-5 -4 0 -8Z M0 -14 Q8 -18 10 -12 Q5 -10 0 -14Z" fill="#7da33a" />
            {stem(f.n).map((q, k) => (
              <g key={k} transform={`translate(${f1(q.x)} ${f1(q.y)})`}>
                <path d={`M0 0 L${f1(-q.x * 0.6)} 6`} stroke="#6e8f2c" strokeWidth=".9" />
                <circle r="3.1" fill="#ffd92e" /><circle cx="-1" cy="-1" r="1.5" fill="#fff2a0" /><circle cx="1.4" cy="1" r="1.6" fill="#e9b90e" />
              </g>
            ))}
          </g>
        </g>
      ))}
      {pollen.map((q) => <circle key={q.i} className="ga-rise" style={{ '--d': `${f1(q.d)}s`, '--dl': `${f1(q.dl)}s` }} cx={f1(q.x)} cy={f1(q.y)} r="1.1" fill="#fff6c0" />)}
      {[0, 1].map((i) => (
        <g key={i} transform={`translate(${70 + i * 140} ${200 - i * 18})`}><g className="ga-bee" style={{ '--d': `${10 + i * 3}s`, '--dl': `${-i * 4}s` }}>
          <ellipse cx="0" cy="0" rx="4.2" ry="3" fill="#3b2a12" /><path d="M-1 -2.8 V2.8 M1.7 -2.5 V2.5" stroke="#f7cf1c" strokeWidth="1.2" />
          <ellipse className="ga-flap" cx="-1" cy="-4.2" rx="3.4" ry="2.2" fill="#fff" opacity=".8" />
        </g></g>
      ))}
      <Finish p={p} />
    </Svg>
  );
}

// 2 · Harvest Horizon: a low-poly farm in sunlight, crops sprouting plot by plot, cloud shadows sliding over the land,
// a cow grazing, a farmer walking the bund, a shower passing.
export function FarmArt({ className = '' }) {
  const p = useId().replace(/:/g, '');
  const plots = [];
  for (let row = 0; row < 3; row++) for (let col = 0; col < 4; col++) plots.push({ row, col });
  const plant = (x, y, kind, dl, k, sc) => (
    <g key={k} transform={`translate(${f1(x)} ${f1(y)}) scale(${sc})`}><g className="ga-grow" style={{ '--dl': `${f1(dl)}s` }}>
      <ellipse cx="1.5" cy="0.5" rx="5" ry="1.4" fill="#2a1a0e" opacity=".35" />
      {kind === 0
        ? <><path d="M0 0 Q-4 -6 -5 -11 M0 0 Q0 -8 0 -13 M0 0 Q4 -6 5 -11" stroke="#58b23a" strokeWidth="1.7" fill="none" strokeLinecap="round" /><path d="M0 -13 q1.5 2 0 4" stroke="#e3c445" strokeWidth="2" /></>
        : <><path d="M-6 -3 L-1 -10 L5 -8 L6 -2 L0 1Z" fill="#348c32" /><path d="M-1 -10 L5 -8 L1 -4Z" fill="#5fcb4c" /><path d="M-6 -3 L-1 -10 L1 -4Z" fill="#46a83e" /></>}
    </g></g>
  );
  const tree = (x, y, s, k) => (
    <g key={k} transform={`translate(${x} ${y}) scale(${s})`}>
      <ellipse cx="8" cy="2" rx="13" ry="3" fill="#1f4a1d" opacity=".35" />
      <rect x="-1.6" y="-8" width="3.2" height="10" fill="#6d4c2e" />
      <path d="M0 -32 L13 -12 L5 -6 L-7 -7 L-12 -14Z" fill="#2c7334" /><path d="M0 -32 L13 -12 L5 -6 L2 -18Z" fill="#3f9644" /><path d="M0 -32 L2 -18 L-12 -14Z" fill="#35823a" />
    </g>
  );
  return (
    <Svg className={className}>
      <defs>
        <FinishDefs p={p} vig="#0f2410" />
        <linearGradient id={`${p}sky`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#5aa8e0" /><stop offset=".7" stopColor="#bfe2f0" /><stop offset="1" stopColor="#e8f4ec" /></linearGradient>
        <radialGradient id={`${p}sun`}><stop offset="0" stopColor="#fffbe0" /><stop offset=".3" stopColor="#fff2b0" stopOpacity=".7" /><stop offset="1" stopColor="#fff2b0" stopOpacity="0" /></radialGradient>
        <linearGradient id={`${p}grass`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#8ccc5c" /><stop offset=".5" stopColor="#5fa844" /><stop offset="1" stopColor="#2f7a32" /></linearGradient>
        <linearGradient id={`${p}river`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#9fdcef" /><stop offset="1" stopColor="#4f9fc4" /></linearGradient>
        <linearGradient id={`${p}soil`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#7a5636" /><stop offset="1" stopColor="#523621" /></linearGradient>
        <linearGradient id={`${p}tin`} x1="0" y1="0" x2="1" y2="0"><stop offset="0" stopColor="#8a9aa6" /><stop offset=".5" stopColor="#d8e2ea" /><stop offset="1" stopColor="#8fa0ad" /></linearGradient>
        <linearGradient id={`${p}raincloud`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#c9d4de" /><stop offset="1" stopColor="#7d8d9c" /></linearGradient>
        <linearGradient id={`${p}haze`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#e8f4ec" stopOpacity="0" /><stop offset=".6" stopColor="#e8f4ec" stopOpacity=".7" /><stop offset="1" stopColor="#e8f4ec" stopOpacity="0" /></linearGradient>
      </defs>
      <rect width="400" height="260" fill={`url(#${p}sky)`} />
      <Rays cx={62} cy={40} color="#fffbe0" op={0.18} n={12} />
      <circle className="ga-pulse" cx="62" cy="40" r="60" fill={`url(#${p}sun)`} />
      <circle cx="62" cy="40" r="12" fill="#fffdf0" />
      {[[0, 30, 1, '70s'], [-35, 58, 0.75, '95s'], [-70, 22, 0.6, '120s']].map(([dl, y, s, d], i) => (
        <g key={i} className="ga-drift" style={{ '--d': d, '--dl': `${dl}s` }}><g transform={`translate(0 ${y}) scale(${s})`}>
          <ellipse cx="30" cy="10" rx="38" ry="6" fill="#b9cfdc" />
          <circle cx="12" cy="4" r="10" fill="#f4f8fb" /><circle cx="28" cy="-3" r="14" fill="#fff" /><circle cx="46" cy="3" r="11" fill="#f4f8fb" /><circle cx="58" cy="8" r="7" fill="#eef3f7" />
          <path d="M2 10 H66" stroke="#c9d8e2" strokeWidth="4" strokeLinecap="round" />
        </g></g>
      ))}
      {/* faceted hills, far to near */}
      <path d="M0 116 L50 92 L95 108 L150 86 L210 104 L270 84 L330 102 L400 88 L400 130 L0 130Z" fill="#8fb4a4" />
      <path d="M50 92 L95 108 L70 112Z M150 86 L210 104 L178 108Z M270 84 L330 102 L300 106Z" fill="#7da393" />
      <path d="M0 126 L70 104 L140 120 L220 98 L300 118 L400 100 L400 146 L0 146Z" fill="#6aa85a" />
      <path d="M70 104 L140 120 L100 124Z M220 98 L300 118 L256 122Z" fill="#5a9650" />
      {[[30, 120, 0.9], [56, 114, 0.75], [182, 118, 0.7], [350, 112, 0.85], [374, 118, 0.7]].map(([x, y, s], i) => tree(x, y, s, i))}
      <rect y="108" width="400" height="34" fill={`url(#${p}haze)`} />
      {/* river with moving glints */}
      <path d="M0 144 Q100 134 200 142 T400 136 L400 158 Q300 166 200 158 T0 162Z" fill={`url(#${p}river)`} />
      {[0, 1.2, 2.1].map((dl, i) => <path key={i} className="ga-shimmer" style={{ '--dl': `${-dl}s` }} d={`M${10 + i * 40} ${148 + i * 4} Q120 ${142 + i * 4} 220 ${150 + i * 3} T400 ${146 + i * 3}`} stroke="#fff" strokeOpacity=".7" strokeWidth=".9" fill="none" />)}
      <g transform="translate(60 153)"><g className="ga-boat"><g className="ga-rock">
        <path d="M-16 0 L16 0 L10 5 L-10 5Z" fill="#6b3f1e" /><path d="M-16 0 L16 0" stroke="#9a6234" strokeWidth="1.2" />
        <path d="M-7 0 Q0 -9 7 0Z" fill="#c9733a" /><path d="M-7 0 Q0 -9 7 0" stroke="#e39a5a" strokeWidth=".8" fill="none" />
        <circle cx="10" cy="-6" r="2" fill="#5a3a22" /><path d="M10 -4 V0" stroke="#e8e0c8" strokeWidth="2.4" /><path d="M12 -3 L18 6" stroke="#3a2a1a" strokeWidth=".9" />
        <ellipse cx="0" cy="6" rx="18" ry="1.2" fill="#fff" opacity=".35" />
      </g></g></g>
      <rect y="158" width="400" height="102" fill={`url(#${p}grass)`} />
      {/* house with a shining tin roof, banana plants and smoke */}
      <g transform="translate(332 152)">
        <ellipse cx="6" cy="15" rx="30" ry="4" fill="#1f4a1d" opacity=".35" />
        <rect x="-18" y="-6" width="36" height="20" fill="#e2d2ad" /><rect x="-18" y="-6" width="10" height="20" fill="#cdbb92" />
        <path d="M-25 -5 L0 -25 L25 -5Z" fill={`url(#${p}tin)`} /><path d="M-15 -13 L10 -13 M-20 -9 L18 -9" stroke="#fff" strokeOpacity=".5" strokeWidth=".7" />
        <rect x="-4" y="2" width="9" height="12" fill="#5d3e22" />
        {[-34, 30].map((x) => <g key={x} transform={`translate(${x} 14)`}><path d="M0 0 V-16" stroke="#6e8a3a" strokeWidth="2" /><path d="M0 -16 Q-12 -20 -14 -10 M0 -16 Q12 -22 14 -12 M0 -14 Q-4 -26 2 -28" stroke="#4f9a3a" strokeWidth="3.2" fill="none" strokeLinecap="round" /></g>)}
        {[0, 2, 4].map((dl) => <circle key={dl} className="ga-smoke" style={{ '--dl': `${-dl}s` }} cx="12" cy="-26" r="4" fill="#f4f4f0" />)}
      </g>
      {/* plots with furrows, crops sprouting one after another */}
      <g transform="translate(36 168)">
        {plots.map(({ row, col }) => {
          const x = col * 72 + row * 20, y = row * 28, sc = 0.85 + row * 0.12;
          return (
            <g key={`${row}${col}`}>
              <path d={`M${x - 2} ${y - 2} L${x + 64} ${y - 2} L${x + 73} ${y + 24} L${x + 6} ${y + 24}Z`} fill="#88b464" />
              <path d={`M${x} ${y} L${x + 62} ${y} L${x + 70} ${y + 22} L${x + 8} ${y + 22}Z`} fill={`url(#${p}soil)`} />
              <path d={`M${x + 2} ${y + 7} H${x + 64} M${x + 4} ${y + 14} H${x + 67}`} stroke="#3d2616" strokeOpacity=".45" strokeWidth=".9" />
              {[0, 1, 2].map((k) => plant(x + 14 + k * 19 + row * 1.5, y + 18, (row + col) % 2, -((row * 4 + col) * 0.75 + k * 0.3), k, sc))}
            </g>
          );
        })}
      </g>
      {/* a cow grazing by the field */}
      <g transform="translate(26 196)">
        <ellipse cx="2" cy="12" rx="16" ry="2.5" fill="#1f4a1d" opacity=".4" />
        <path d="M-10 -2 V10 M-6 -2 V11 M6 -2 V10 M10 -2 V11" stroke="#8a6a4a" strokeWidth="2.2" />
        <path d="M-13 -8 Q-12 -14 0 -13 Q12 -14 13 -7 Q13 0 0 0 Q-13 0 -13 -8Z" fill="#c9b08a" /><path d="M-4 -12 Q2 -8 0 -2 Q-6 -4 -4 -12Z" fill="#f2e8d4" />
        <g className="ga-tail"><path d="M-13 -8 Q-16 0 -15 6" stroke="#8a6a4a" strokeWidth="1.2" fill="none" /></g>
        <g transform="translate(11 -11)"><g className="ga-graze"><path d="M0 0 L9 3 L12 9 L7 11 L2 6Z" fill="#b89a74" /><path d="M1 -1 L-2 -4 M3 -1 L4 -5" stroke="#efe3c8" strokeWidth="1.2" /><circle cx="6" cy="4" r=".9" fill="#222" /></g></g>
      </g>
      {/* cloud shadows sliding over the land */}
      {[0, 15].map((dl) => <ellipse key={dl} className="ga-shadow" style={{ '--dl': `${-dl}s` }} cx="0" cy={dl ? 230 : 190} rx="90" ry="20" fill="#0d2a10" opacity=".16" filter={`url(#${p}soft)`} />)}
      {/* farmer walking the bund, with his shadow */}
      <g transform="translate(64 248)"><g className="ga-walk">
        <ellipse cx="3" cy="1" rx="8" ry="1.8" fill="#14321a" opacity=".45" />
        <g className="ga-bob" style={{ '--d': '.6s' }}>
          <g className="ga-step"><path d="M-2 -11 L-4 0" stroke="#3a2a1c" strokeWidth="2.8" strokeLinecap="round" /></g>
          <g className="ga-step" style={{ animationDirection: 'alternate-reverse' }}><path d="M2 -11 L4 0" stroke="#3a2a1c" strokeWidth="2.8" strokeLinecap="round" /></g>
          <path d="M-6 -16 L6 -16 L7 -9 L-7 -9Z" fill="#e9e2cc" />
          <path d="M-6 -16 L6 -16 L5 -30 L-5 -30Z" fill="#2f6fb3" /><path d="M1 -30 L5 -30 L6 -16 L3 -16Z" fill="#245a94" />
          <path d="M-6 -26 L6 -23" stroke="#d84636" strokeWidth="2.4" />
          <circle cx="0" cy="-35" r="5" fill="#8a5a3a" /><path d="M-10 -38 Q0 -49 10 -38Z" fill="#e8c46a" /><path d="M-11 -38 L11 -38" stroke="#b8913a" strokeWidth="1.6" />
          <path d="M5 -26 L13 -18" stroke="#8a5a3a" strokeWidth="2.2" strokeLinecap="round" /><path d="M13 -30 L15 0" stroke="#6b4a2a" strokeWidth="1.5" />
        </g>
      </g></g>
      {/* a passing shower */}
      <g className="ga-shower">
        <g transform="translate(0 30)">
          <circle cx="16" cy="6" r="11" fill={`url(#${p}raincloud)`} /><circle cx="34" cy="-2" r="15" fill={`url(#${p}raincloud)`} /><circle cx="54" cy="4" r="12" fill={`url(#${p}raincloud)`} />
          <rect x="6" y="4" width="58" height="12" rx="6" fill="#8797a6" />
          {Array.from({ length: 12 }, (_, i) => <path key={i} className="ga-rain" style={{ '--dl': `${-i * 0.08}s` }} d={`M${8 + i * 5} 18 l-2 8`} stroke="#a9c8e8" strokeWidth="1.1" strokeLinecap="round" />)}
        </g>
      </g>
      {[0, 5, 9].map((dl, i) => (
        <g key={dl} className="ga-bird" style={{ '--dl': `${-dl}s` }}><g transform={`translate(${i * 12} ${62 + i * 6})`}><path className="ga-flap" d="M-6 0 Q-3 -4 0 0 Q3 -4 6 0" fill="none" stroke="#2c3a2c" strokeWidth="1.3" /></g></g>
      ))}
      <Finish p={p} />
    </Svg>
  );
}

// 3 · Tara and the Dream Fields: dawn over the curve of the Earth; a smiling little satellite sends a rain cloud to
// dry fields, drops land and sprouts appear.
export function TaraArt({ className = '' }) {
  const p = useId().replace(/:/g, '');
  const r = rand(29);
  const stars = Array.from({ length: 46 }, (_, i) => ({ x: r() * 400, y: r() * 130, s: 0.4 + r() * 1.2, d: 2 + r() * 3, dl: -r() * 4, i }));
  const cloudPuff = [[0, 12, 13], [16, 2, 17], [36, -2, 19], [56, 4, 15], [72, 12, 11], [24, 14, 14], [48, 15, 14]];
  return (
    <Svg className={className}>
      <defs>
        <FinishDefs p={p} vig="#0a0c26" />
        <linearGradient id={`${p}sky`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#141a4a" /><stop offset=".42" stopColor="#4b3f8f" /><stop offset=".68" stopColor="#c27aa0" /><stop offset=".85" stopColor="#f6a77c" /><stop offset="1" stopColor="#ffd59a" /></linearGradient>
        <radialGradient id={`${p}earth`} cx="50%" cy="10%" r="70%"><stop offset="0" stopColor="#7cc268" /><stop offset=".5" stopColor="#3f8a4a" /><stop offset="1" stopColor="#173d2c" /></radialGradient>
        <radialGradient id={`${p}glow`}><stop offset="0" stopColor="#c8ecff" stopOpacity=".85" /><stop offset="1" stopColor="#c8ecff" stopOpacity="0" /></radialGradient>
        <linearGradient id={`${p}beam`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#c8ecff" stopOpacity=".85" /><stop offset="1" stopColor="#c8ecff" stopOpacity="0" /></linearGradient>
        <linearGradient id={`${p}metal`} x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#ffffff" /><stop offset=".45" stopColor="#d6deea" /><stop offset="1" stopColor="#8592a8" /></linearGradient>
        <linearGradient id={`${p}panel`} x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#3a6ee0" /><stop offset="1" stopColor="#1b3a8f" /></linearGradient>
        <linearGradient id={`${p}sheen`} x1="0" y1="0" x2="1" y2="0"><stop offset="0" stopColor="#fff" stopOpacity="0" /><stop offset=".5" stopColor="#fff" stopOpacity=".55" /><stop offset="1" stopColor="#fff" stopOpacity="0" /></linearGradient>
        <linearGradient id={`${p}cloud`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#ffe3e6" /><stop offset=".55" stopColor="#e6e3f2" /><stop offset="1" stopColor="#9aa2c4" /></linearGradient>
        <linearGradient id={`${p}drop`} x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#e4f6ff" /><stop offset="1" stopColor="#5fb4f0" /></linearGradient>
        <clipPath id={`${p}eclip`}><circle cx="200" cy="600" r="440" /></clipPath>
        <clipPath id={`${p}panelL`}><rect x="-60" y="-10" width="32" height="20" rx="2" /></clipPath>
        <clipPath id={`${p}panelR`}><rect x="28" y="-10" width="32" height="20" rx="2" /></clipPath>
      </defs>
      <rect width="400" height="260" fill={`url(#${p}sky)`} />
      <g filter={`url(#${p}soft)`} opacity=".55"><ellipse cx="90" cy="60" rx="80" ry="22" fill="#9a6fd6" /><ellipse cx="140" cy="44" rx="50" ry="14" fill="#e07ab0" opacity=".6" /><ellipse cx="330" cy="40" rx="70" ry="16" fill="#6a7ae0" opacity=".7" /></g>
      {stars.map((s) => <circle key={s.i} className="ga-twinkle" style={{ '--d': `${f1(s.d)}s`, '--dl': `${f1(s.dl)}s` }} cx={f1(s.x)} cy={f1(s.y)} r={s.s.toFixed(2)} fill="#fff" />)}
      <g className="ga-shoot" style={{ '--dl': '-2s' }}><path d="M360 18 L392 4" stroke="#fff" strokeWidth="1.4" strokeLinecap="round" opacity=".9" /><circle cx="360" cy="18" r="1.6" fill="#fff" /></g>
      <ellipse className="ga-orbit" cx="200" cy="80" rx="160" ry="36" fill="none" stroke="#fff" strokeOpacity=".4" strokeWidth="1.1" />
      {/* the Earth's curve with its atmosphere */}
      <circle cx="200" cy="600" r="452" fill="#9ad8ff" opacity=".22" filter={`url(#${p}soft)`} />
      <circle cx="200" cy="600" r="444" fill="none" stroke="#bde8ff" strokeOpacity=".7" strokeWidth="3" filter={`url(#${p}soft2)`} />
      <circle cx="200" cy="600" r="440" fill={`url(#${p}earth)`} />
      <g clipPath={`url(#${p}eclip)`}>
        {[[60, 196, '#a9c75a'], [110, 182, '#6fb85a'], [160, 176, '#c8a95a'], [236, 176, '#8fcf62'], [290, 184, '#b9a24e'], [340, 196, '#7cc060'], [96, 214, '#c8b25e'], [200, 200, '#5fa852'], [300, 214, '#a9c75a']].map(([x, y, c], i) => (
          <path key={i} d={`M${x - 22} ${y} L${x + 20} ${y - 6} L${x + 26} ${y + 8} L${x - 16} ${y + 14}Z`} fill={c} opacity=".7" />
        ))}
        <path d="M20 260 Q80 220 160 212 Q230 206 280 188 Q320 176 380 178" fill="none" stroke="#a9e2ff" strokeWidth="6" strokeLinecap="round" opacity=".85" />
        <path d="M20 260 Q80 220 160 212 Q230 206 280 188 Q320 176 380 178" fill="none" stroke="#fff" strokeWidth="1.2" strokeLinecap="round" opacity=".6" />
        {[[318, 188], [336, 192], [352, 186]].map(([x, y], i) => <g key={i} transform={`translate(${x} ${y})`}><rect x="-5" y="-4" width="10" height="7" fill="#efe3c8" /><path d="M-7 -4 L0 -9 L7 -4Z" fill="#c0563d" /></g>)}
        {[0, 25].map((dl) => <g key={dl} className="ga-earthcloud" style={{ '--dl': `${-dl}s` }}><ellipse cx={dl ? 60 : 140} cy={dl ? 226 : 196} rx="30" ry="5" fill="#fff" opacity=".45" filter={`url(#${p}soft2)`} /></g>)}
      </g>
      {/* rain cloud over the dry patch, drops falling, splashes and sprouts */}
      <g transform="translate(92 92) scale(1.25)">
        <g className="ga-bob" style={{ '--d': '6s' }}>
          <ellipse cx="38" cy="30" rx="44" ry="6" fill="#6a6fa0" opacity=".35" filter={`url(#${p}soft2)`} />
          {cloudPuff.map(([x, y, rr], i) => <circle key={i} cx={x} cy={y} r={rr} fill={`url(#${p}cloud)`} />)}
          <circle cx="30" cy="-6" r="7" fill="#fff" opacity=".55" filter={`url(#${p}soft2)`} />
        </g>
        {[10, 24, 38, 52, 64].map((x, i) => (
          <g key={x}>
            <path className="ga-drop" style={{ '--dl': `${-i * 0.45}s`, '--fall': '58px' }} d={`M${x} 28 q-3.2 5.5 0 7.5 q3.2 -2 0 -7.5Z`} fill={`url(#${p}drop)`} />
            <ellipse className="ga-splash" style={{ '--dl': `${-i * 0.45}s` }} cx={x} cy={92} rx="5" ry="1.6" fill="none" stroke="#d4f0ff" strokeWidth="1.1" />
            <g transform={`translate(${x} 94)`}><g className="ga-grow" style={{ '--dl': `${-i * 1.6}s` }}><path d="M0 0 V-9 M0 -5 Q-6 -9 -8 -5 M0 -7 Q6 -12 8 -7" stroke="#9cf07a" strokeWidth="1.5" fill="none" strokeLinecap="round" /></g></g>
          </g>
        ))}
      </g>
      {/* Tara */}
      <g transform="translate(252 72) scale(1.3)">
        <circle className="ga-pulse" r="48" fill={`url(#${p}glow)`} />
        <path className="ga-beam" d="M-8 14 L-80 58 L-40 70 L6 18Z" fill={`url(#${p}beam)`} />
        <g className="ga-tilt">
          {[['L', -60], ['R', 28]].map(([k, x]) => (
            <g key={k}>
              <rect x={x} y="-10" width="32" height="20" rx="2" fill={`url(#${p}panel)`} stroke="#c8dcff" strokeWidth=".9" />
              <path d={`M${x + 8} -10 V10 M${x + 16} -10 V10 M${x + 24} -10 V10 M${x} 0 H${x + 32}`} stroke="#86aaf0" strokeWidth=".6" />
              <g clipPath={`url(#${p}panel${k})`}><rect className="ga-sheen" x={x} y="-10" width="18" height="20" fill={`url(#${p}sheen)`} /></g>
            </g>
          ))}
          <path d="M-28 0 H-19 M19 0 H28" stroke="#cfd8e6" strokeWidth="2.6" />
          <path d="M0 -21 V-31" stroke="#cfd8e6" strokeWidth="1.8" /><circle className="ga-twinkle" style={{ '--d': '1.3s' }} cx="0" cy="-33" r="3" fill="#7fe7ff" />
          <circle r="21" fill={`url(#${p}metal)`} stroke="#aab6ca" strokeWidth="1" />
          <path d="M-14 15 Q0 22 14 15 L12 19 Q0 25 -12 19Z" fill="#d8a83a" opacity=".85" />
          <circle r="14.5" fill="#1d2944" /><ellipse cx="-5" cy="-9" rx="7" ry="3" fill="#fff" opacity=".18" />
          <g className="ga-blink"><ellipse cx="-5" cy="-2" rx="3" ry="3.9" fill="#a6f2ff" /><ellipse cx="5" cy="-2" rx="3" ry="3.9" fill="#a6f2ff" /><circle cx="-4" cy="-3.5" r="1.1" fill="#fff" /><circle cx="6" cy="-3.5" r="1.1" fill="#fff" /></g>
          <path d="M-5 5 Q0 9.5 5 5" stroke="#a6f2ff" strokeWidth="1.6" fill="none" strokeLinecap="round" />
          <circle cx="-10.5" cy="4" r="2.2" fill="#ff9fb3" opacity=".55" /><circle cx="10.5" cy="4" r="2.2" fill="#ff9fb3" opacity=".55" />
          <circle className="ga-pulse" style={{ '--d': '1.2s' }} cx="0" cy="24" r="3" fill="#8fe8ff" opacity=".8" filter={`url(#${p}soft2)`} />
        </g>
      </g>
      {[[52, 70], [118, 36], [368, 132], [200, 30]].map(([x, y], i) => <path key={i} className="ga-twinkle" style={{ '--d': '2.6s', '--dl': `${-i * 0.7}s` }} d={`M${x} ${y - 5} L${x + 1.2} ${y - 1.2} L${x + 5} ${y} L${x + 1.2} ${y + 1.2} L${x} ${y + 5} L${x - 1.2} ${y + 1.2} L${x - 5} ${y} L${x - 1.2} ${y - 1.2}Z`} fill="#fff6c4" />)}
      <Finish p={p} dark />
    </Svg>
  );
}

export const GAME_ART = { play: ShowdownArt, farm: FarmArt, kids: TaraArt };
