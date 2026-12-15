// The drawn evening scene behind "Sell my crop": no photos, only SVG. Layers, far to near: sky and a low red sun with
// haze and slow light rays, clouds lit from below, blue hills in the haze, a tree line with palms and tin-roofed huts,
// mist on a river that carries the sun's reflection and a loaded boat, a golden Boro field with egrets, the bund with a
// bullock cart taking the harvest to market (walking legs, swishing tails, a rolling wheel and the dust behind it),
// near paddy heads swaying, and a few out-of-focus stalks in front. Animation classes live in index.css ("Sell my crop
// hero film"); the parent pauses them. Everything is laid out from fixed numbers, so it draws the same every time.

// A small deterministic random, so the hay, paddy and stars look hand-made but never change between renders.
const rnd = (i, k = 1) => { const x = Math.sin(i * 127.1 + k * 311.7) * 43758.5453; return x - Math.floor(x); };

const HAY = Array.from({ length: 70 }, (_, i) => {
  const x = -250 + rnd(i) * 225;
  const top = -96 - Math.sin(((x + 250) / 225) * Math.PI) * 70 * (0.75 + rnd(i, 2) * 0.3);
  return { x, top, dx: (rnd(i, 3) - 0.5) * 26, tone: ['#e2b04a', '#c99331', '#f0c565', '#b9842a'][i % 4] };
});
const NEAR = Array.from({ length: 64 }, (_, i) => {
  const row = i % 3;
  return { x: rnd(i, 5) * 1640 - 20, base: 506 + row * 20, h: 74 + rnd(i, 6) * 46 - row * 10, delay: (rnd(i, 7) * 3).toFixed(2), row };
});
const FAR = Array.from({ length: 150 }, (_, i) => ({ x: rnd(i, 8) * 1620, base: 402 + (i % 5) * 7, h: 18 + rnd(i, 9) * 16, delay: (rnd(i, 10) * 3).toFixed(2) }));

function Stalk({ x, base, h, delay, row }) {
  const tip = [x + 12, base - h];
  const grain = ['#f2c35a', '#e2ad3e', '#cf9a30'][row];
  const grains = Array.from({ length: 7 }, (_, g) => {
    const t = g / 6;
    return [tip[0] + 2 + t * 9 + Math.sin(t * 2.4) * 3, tip[1] + 2 + t * 30];
  });
  return (
    <g className="sell-sway" style={{ animationDelay: `-${delay}s`, transformOrigin: `${x}px ${base}px` }}>
      <path d={`M${x - 3} ${base} q-20 -${h * 0.5} -30 -${h * 0.42}`} stroke="#6f8a2e" strokeWidth="2.4" fill="none" strokeLinecap="round" opacity="0.85" />
      <path d={`M${x} ${base} Q${x + 3} ${base - h * 0.6} ${tip[0]} ${tip[1]}`} stroke="#8a9a3a" strokeWidth="2.6" fill="none" strokeLinecap="round" />
      <path d={`M${tip[0]} ${tip[1]} q10 12 8 32`} stroke="#9a8a34" strokeWidth="1.4" fill="none" />
      {grains.map(([gx, gy], g) => <ellipse key={g} cx={gx} cy={gy} rx="2.6" ry="4.2" fill={grain} transform={`rotate(${20 + g * 6} ${gx} ${gy})`} />)}
    </g>
  );
}

// One bullock, facing right, hooves on y=0. `coat` picks the colouring; `far` the darker one on the far side of the pair.
// Each leg swings at the hip and bends at the knee (front) or hock (hind), half a stride apart, as a walk does.
function Bullock({ coat = 'white', far = false, phase = 0 }) {
  const id = `${coat}${far ? '-far' : ''}`;
  const body = `url(#sell-ox-${id})`;
  const dark = { white: far ? '#6d655b' : '#8a8073', brown: far ? '#3a2416' : '#4e3020' }[coat];
  const hoof = '#1b1612';
  const legs = [
    { x: -40, hind: true, lag: 0 }, { x: -26, hind: true, lag: 0.45 },
    { x: 36, hind: false, lag: 0.22 }, { x: 48, hind: false, lag: 0.67 },
  ];
  return (
    <g>
      {/* far-side legs first and darker, near-side legs drawn after the body */}
      {legs.map((l, k) => k % 2 === 0 && <Leg key={k} {...l} fill={dark} hoof={hoof} delay={phase + l.lag} shade />)}
      <g className="sell-tail" style={{ transformOrigin: '-58px -76px', animationDelay: `-${phase}s` }}>
        <path d="M-58 -76 C-68 -60 -68 -40 -64 -18" stroke={dark} strokeWidth="3.2" fill="none" strokeLinecap="round" />
        <path d="M-64 -20 q-6 8 -1 16 q6 -8 1 -16z" fill="#1c1712" />
      </g>
      {/* body: back, hump, belly */}
      <path d="M-60 -66 C-62 -86 -46 -94 -20 -92 C0 -92 14 -96 22 -102 C28 -110 42 -110 46 -100 C52 -94 60 -86 64 -76 L66 -60 C64 -48 56 -42 42 -42 C20 -38 -10 -38 -32 -42 C-48 -44 -58 -52 -60 -66Z" fill={body} />
      {/* light along the back and hump, shade under the belly, hip bone, ribs */}
      <path d="M-50 -86 C-30 -92 -4 -92 18 -98 C26 -106 38 -108 44 -100" stroke="#fff3d8" strokeOpacity={far ? 0.12 : 0.4} strokeWidth="4" fill="none" strokeLinecap="round" />
      <path d="M-44 -44 C-14 -38 22 -38 50 -46" stroke="#000" strokeOpacity="0.22" strokeWidth="7" fill="none" strokeLinecap="round" />
      <path d="M-46 -82 q6 -6 12 0" stroke="#000" strokeOpacity="0.15" strokeWidth="2" fill="none" />
      {[-6, 4, 14].map((x) => <path key={x} d={`M${x} -78 q4 14 2 28`} stroke="#000" strokeOpacity="0.08" strokeWidth="2" fill="none" />)}
      {/* dewlap */}
      <path d="M58 -52 C60 -38 70 -30 80 -36 C74 -42 68 -48 64 -56Z" fill={body} />
      {/* neck and lowered head */}
      <path d="M50 -94 C66 -90 76 -80 82 -68 C88 -60 98 -54 104 -48 C108 -42 104 -33 96 -34 C86 -35 74 -44 62 -52 C56 -60 52 -70 50 -94Z" fill={body} />
      <path d="M58 -90 C70 -86 78 -76 84 -66" stroke="#fff3d8" strokeOpacity={far ? 0.1 : 0.35} strokeWidth="3" fill="none" strokeLinecap="round" />
      {/* muzzle, nostril, eye, ear, horns */}
      <ellipse cx="99" cy="-39" rx="8" ry="6" fill={coat === 'white' ? '#5a4d44' : '#2a1b12'} />
      <ellipse cx="103" cy="-40" rx="1.6" ry="1.2" fill="#0f0c0a" />
      <ellipse cx="86" cy="-60" rx="2.4" ry="2" fill="#120e0b" /><circle cx="86.8" cy="-60.7" r="0.7" fill="#fff" />
      <path d="M80 -70 q-16 -8 -22 2 q12 6 22 -2z" fill={dark} />
      <path d="M84 -72 C80 -84 86 -94 98 -96" stroke="#d9ccb2" strokeWidth="3.6" fill="none" strokeLinecap="round" />
      <path d="M84 -72 C80 -84 86 -94 98 -96" stroke="#2c241c" strokeWidth="3.6" strokeDasharray="0 22 8" fill="none" strokeLinecap="round" />
      <path d="M78 -72 C72 -82 74 -92 82 -96" stroke="#b9ab90" strokeWidth="3" fill="none" strokeLinecap="round" opacity="0.8" />
      {/* nose rope */}
      <path d="M100 -42 q-4 6 -12 4" stroke="#7a5a3a" strokeWidth="1.4" fill="none" />
      {legs.map((l, k) => k % 2 === 1 && <Leg key={k} {...l} fill={body} hoof={hoof} delay={phase + l.lag} />)}
    </g>
  );
}

function Leg({ x, hind, fill, hoof, delay, shade }) {
  const joint = hind ? -26 : -22;
  return (
    <g className="sell-leg" style={{ animationDelay: `-${delay}s`, transformOrigin: `${x}px ${hind ? -56 : -50}px` }}>
      {hind
        ? <path d={`M${x - 11} -58 L${x + 9} -58 Q${x + 7} -36 ${x + 3} ${joint} L${x - 3} ${joint} Q${x - 11} -38 ${x - 11} -58Z`} fill={fill} />
        : <path d={`M${x - 7} -50 L${x + 7} -50 L${x + 5} ${joint} L${x - 5} ${joint}Z`} fill={fill} />}
      <g className={hind ? 'sell-hock' : 'sell-knee'} style={{ animationDelay: `-${delay}s`, transformOrigin: `${x}px ${joint}px` }}>
        <circle cx={x} cy={joint} r="4.6" fill={fill} />
        <path d={`M${x - 3.6} ${joint} L${x + 3.6} ${joint} L${x + 3} -6 L${x - 3} -6Z`} fill={fill} />
        <path d={`M${x - 4.5} -6 h9 l1.6 6 h-12.2z`} fill={hoof} />
        <path d={`M${x} -5 v5`} stroke="#000" strokeOpacity="0.5" strokeWidth="0.8" />
        {shade && <path d={`M${x - 4} ${joint} L${x + 3} -6`} stroke="#000" strokeOpacity="0.2" strokeWidth="3" />}
      </g>
    </g>
  );
}

function Driver() {
  return (
    <g transform="translate(-36 -112)">
      {/* lungi (checked), legs hanging over the front */}
      <path d="M-14 6 q14 -6 28 0 l4 22 q-18 6 -34 0z" fill="url(#sell-lungi)" />
      <path d="M8 26 l6 18 h6 l-4 -20z" fill="#6b4a33" />
      {/* vest and arms */}
      <path d="M-12 -24 q12 -6 24 0 l2 30 h-28z" fill="#f3efe6" />
      <path d="M-12 -22 q-8 14 -2 26" stroke="#6b4a33" strokeWidth="5" fill="none" strokeLinecap="round" />
      <g className="sell-flick" style={{ transformOrigin: '10px -18px' }}>
        <path d="M10 -18 q12 6 18 0" stroke="#6b4a33" strokeWidth="5" fill="none" strokeLinecap="round" />
        <path d="M26 -16 L92 -64" stroke="#3b2a1c" strokeWidth="2" strokeLinecap="round" />
      </g>
      {/* head and gamchha */}
      <circle cx="0" cy="-34" r="10" fill="#6b4a33" />
      <path d="M-11 -38 q11 -14 22 0 q-11 -4 -22 0z" fill="url(#sell-gamchha)" />
      <path d="M-11 -38 q-6 4 -4 10" stroke="#c0392b" strokeWidth="3" fill="none" />
    </g>
  );
}

// A Bengal bullock cart (gorur gari): two big spoked wheels with iron tyres, a bamboo bed on a wooden frame, the hay
// roped down, a water pot swinging underneath, and a shaft out to the yoke on the bullocks' necks.
function Wheel({ far = false }) {
  const wood = far ? '#4a3220' : 'url(#sell-felloe)';
  return (
    <g className="sell-wheel">
      <circle r="50" fill="none" stroke="#1e1710" strokeWidth="3.5" />
      <circle r="45.5" fill="none" stroke={wood} strokeWidth="8" />
      {Array.from({ length: 12 }, (_, k) => (
        <path key={k} d="M-2.4 -10 L-1.4 -42 L1.4 -42 L2.4 -10Z" fill={far ? '#3e2a1a' : '#6b4a2c'} transform={`rotate(${k * 30})`} />
      ))}
      <circle r="12" fill={far ? '#2e2014' : 'url(#sell-hub)'} />
      <circle r="4" fill="#1e1710" />
      {!far && <path d="M-44 -18 A48 48 0 0 1 -18 -44" stroke="#f5c983" strokeOpacity="0.45" strokeWidth="2.4" fill="none" />}
    </g>
  );
}

function Cart() {
  return (
    <g className="sell-cart">
      {/* shadow on the bund and dust from the wheels */}
      <ellipse cx="-40" cy="4" rx="250" ry="13" fill="url(#sell-shadow)" />
      {[0, 1, 2, 3].map((k) => <circle key={k} className="sell-dust" style={{ animationDelay: `-${k * 0.55}s` }} cx={-206} cy={-6} r="10" fill="#d9b884" />)}

      {/* far wheel, behind everything */}
      <g transform="translate(-140 -56)"><Wheel far /></g>

      <g className="sell-cart-bob">
        {/* frame from axle to bed, water pot */}
        <path d="M-186 -96 L-150 -54 L-112 -96" stroke="#4c311a" strokeWidth="6" fill="none" strokeLinejoin="round" />
        <g className="sell-pot" style={{ transformOrigin: '-80px -92px' }}>
          <path d="M-80 -92 v14" stroke="#7a5a3a" strokeWidth="1.2" />
          <path d="M-90 -66 q0 -14 10 -14 q10 0 10 14 q0 10 -10 10 q-10 0 -10 -10z" fill="#a4582e" />
          <path d="M-86 -78 h12" stroke="#7a3d1e" strokeWidth="2" />
        </g>
        {/* hay load and the ropes holding it */}
        <path d="M-266 -98 C-254 -156 -204 -182 -144 -178 C-94 -186 -44 -166 -28 -126 L-22 -98Z" fill="url(#sell-hay)" />
        {HAY.map((h, k) => <path key={k} d={`M${h.x} -100 Q${h.x + h.dx * 0.5} ${(h.top - 100) / 2} ${h.x + h.dx} ${h.top - 6}`} stroke={h.tone} strokeWidth="1.6" fill="none" opacity="0.9" />)}
        <path d="M-244 -156 q44 -30 104 -26 q52 -2 100 28" stroke="#fff1c4" strokeOpacity="0.45" strokeWidth="4" fill="none" strokeLinecap="round" />
        <path d="M-250 -98 C-230 -150 -160 -176 -110 -168 M-200 -98 C-160 -160 -80 -170 -40 -116" stroke="#6e5232" strokeWidth="1.8" fill="none" />
        {/* bamboo bed: two long poles, slat ends and side posts */}
        <rect x="-274" y="-104" width="258" height="8" rx="4" fill="url(#sell-bamboo)" />
        <rect x="-274" y="-96" width="258" height="6" rx="3" fill="#7d5a2c" />
        {Array.from({ length: 14 }, (_, k) => <path key={k} d={`M${-268 + k * 18.5} -96 v6`} stroke="#5a3e1c" strokeWidth="1.2" />)}
        {[-266, -226, -186, -146, -106, -66, -28].map((x) => <g key={x}><rect x={x} y="-122" width="4.5" height="22" rx="2" fill="url(#sell-bamboo)" /><path d={`M${x} -118 h4.5 M${x} -108 h4.5`} stroke="#6e5232" strokeWidth="1" /></g>)}
        {/* shaft to the yoke */}
        <path d="M-24 -96 C30 -100 80 -104 146 -108" stroke="url(#sell-wood)" strokeWidth="7" fill="none" strokeLinecap="round" />
        <path d="M-24 -98 C30 -102 80 -106 146 -110" stroke="#c49a66" strokeOpacity="0.5" strokeWidth="1.5" fill="none" />
        <Driver />
        {/* reins from the driver's hand to the near bullock's nose */}
        <path d="M-24 -128 Q70 -70 162 -48" stroke="#4a3522" strokeWidth="1.3" fill="none" />
      </g>

      {/* the pair: far (brown) first, then the shaft end and yoke, then the near (white) one */}
      <g transform="translate(96 -10) scale(0.95)"><Bullock coat="brown" far phase={0.3} /></g>
      <g transform="translate(66 0)"><Bullock coat="white" phase={0} /></g>
      <g>
        <path d="M112 -100 L176 -112" stroke="url(#sell-wood)" strokeWidth="7" strokeLinecap="round" />
        <path d="M120 -102 v14 M134 -104 v14 M154 -108 v14 M168 -110 v14" stroke="#4c311a" strokeWidth="2.6" strokeLinecap="round" />
      </g>

      {/* near wheel, in front of the bed */}
      <g transform="translate(-150 -50)"><Wheel /></g>
    </g>
  );
}

function Egret({ x, y, s = 1, delay = 0 }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      <path d="M-2 0 l-2 14 M3 0 l2 14" stroke="#2b2b2b" strokeWidth="1.4" />
      <ellipse cx="0" cy="-6" rx="10" ry="6" fill="#f5f3ec" />
      <g className="sell-peck" style={{ animationDelay: `-${delay}s`, transformOrigin: '6px -8px' }}>
        <path d="M6 -8 q4 -10 2 -16" stroke="#f5f3ec" strokeWidth="3" fill="none" strokeLinecap="round" />
        <circle cx="8" cy="-24" r="3" fill="#f5f3ec" />
        <path d="M10 -24 l8 2" stroke="#e1b13a" strokeWidth="1.6" />
      </g>
    </g>
  );
}

export default function SellScene() {
  const sun = [1210, 262];
  return (
    <svg className="absolute inset-0 h-full w-full" viewBox="0 0 1600 560" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <defs>
        <linearGradient id="sell-sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#0a2b21" />
          <stop offset="0.32" stopColor="#21503a" />
          <stop offset="0.5" stopColor="#6a7f4c" />
          <stop offset="0.6" stopColor="#d8a861" />
          <stop offset="0.66" stopColor="#f2cf8a" />
        </linearGradient>
        <radialGradient id="sell-haze" cx="0.5" cy="0.5" r="0.5">
          <stop offset="0" stopColor="#ffd796" stopOpacity="0.85" />
          <stop offset="0.35" stopColor="#ffb867" stopOpacity="0.35" />
          <stop offset="1" stopColor="#ffb867" stopOpacity="0" />
        </radialGradient>
        <radialGradient id="sell-sun" cx="0.45" cy="0.42" r="0.6">
          <stop offset="0" stopColor="#ff7a4a" />
          <stop offset="0.7" stopColor="#e04a2c" />
          <stop offset="1" stopColor="#c23a25" />
        </radialGradient>
        <linearGradient id="sell-ray" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#ffe2a6" stopOpacity="0.5" />
          <stop offset="1" stopColor="#ffe2a6" stopOpacity="0" />
        </linearGradient>
        <linearGradient id="sell-cloud" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#5d7558" stopOpacity="0.7" />
          <stop offset="0.7" stopColor="#d9b57a" stopOpacity="0.75" />
          <stop offset="1" stopColor="#ffd59a" stopOpacity="0.9" />
        </linearGradient>
        <linearGradient id="sell-hills" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#7d9479" />
          <stop offset="1" stopColor="#9fae86" />
        </linearGradient>
        <linearGradient id="sell-trees" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#2c5a3a" />
          <stop offset="1" stopColor="#173826" />
        </linearGradient>
        <linearGradient id="sell-river" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#f0c77a" />
          <stop offset="0.5" stopColor="#9fa77a" />
          <stop offset="1" stopColor="#4c6f60" />
        </linearGradient>
        <linearGradient id="sell-mist" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#fff3d6" stopOpacity="0" />
          <stop offset="0.6" stopColor="#fff3d6" stopOpacity="0.45" />
          <stop offset="1" stopColor="#fff3d6" stopOpacity="0" />
        </linearGradient>
        <linearGradient id="sell-farfield" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#d8ac48" />
          <stop offset="1" stopColor="#b48a2a" />
        </linearGradient>
        <linearGradient id="sell-bund" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#b08a5a" />
          <stop offset="0.3" stopColor="#8a6a40" />
          <stop offset="1" stopColor="#5e4527" />
        </linearGradient>
        <linearGradient id="sell-field" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#c99a2e" />
          <stop offset="1" stopColor="#6e5216" />
        </linearGradient>
        <linearGradient id="sell-hay" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#f3cd72" />
          <stop offset="1" stopColor="#a8761f" />
        </linearGradient>
        <linearGradient id="sell-wood" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#8a5f36" />
          <stop offset="1" stopColor="#4c311a" />
        </linearGradient>
        {[['white', '#f1ebdf', '#bdb3a3', '#7a7064'], ['white-far', '#cfc7b8', '#978d7f', '#5e564c'], ['brown', '#b07a4e', '#7a4c2c', '#3e2616'], ['brown-far', '#8a5c38', '#5c3820', '#2c1a0f']].map(([k, a, b, c]) => (
          <linearGradient key={k} id={`sell-ox-${k}`} x1="0" y1="0" x2="0.2" y2="1"><stop offset="0" stopColor={a} /><stop offset="0.55" stopColor={b} /><stop offset="1" stopColor={c} /></linearGradient>
        ))}
        <linearGradient id="sell-felloe" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#9a6c40" /><stop offset="1" stopColor="#5a3a20" /></linearGradient>
        <radialGradient id="sell-hub" cx="0.35" cy="0.35"><stop offset="0" stopColor="#a77c4f" /><stop offset="1" stopColor="#3e2915" /></radialGradient>
        <linearGradient id="sell-bamboo" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#e2c07a" /><stop offset="0.5" stopColor="#b88f45" /><stop offset="1" stopColor="#7d5a2c" /></linearGradient>
        <radialGradient id="sell-shadow">
          <stop offset="0" stopColor="#1d1408" stopOpacity="0.5" />
          <stop offset="1" stopColor="#1d1408" stopOpacity="0" />
        </radialGradient>
        <pattern id="sell-lungi" width="6" height="6" patternUnits="userSpaceOnUse">
          <rect width="6" height="6" fill="#2f5d8a" /><path d="M0 3h6M3 0v6" stroke="#9cc0e0" strokeWidth="1" />
        </pattern>
        <pattern id="sell-gamchha" width="5" height="5" patternUnits="userSpaceOnUse">
          <rect width="5" height="5" fill="#d64a3a" /><path d="M0 2.5h5" stroke="#f2e2c8" strokeWidth="1" />
        </pattern>
      </defs>

      {/* sky, sun, light */}
      <rect width="1600" height="560" fill="url(#sell-sky)" />
      <g className="sell-rays" style={{ transformOrigin: `${sun[0]}px ${sun[1]}px` }} opacity="0.55">
        {Array.from({ length: 9 }, (_, k) => {
          const a = -170 + k * 18;
          return <path key={k} d={`M${sun[0]} ${sun[1]} l700 -26 l0 52z`} fill="url(#sell-ray)" transform={`rotate(${a} ${sun[0]} ${sun[1]})`} opacity={0.35 + (k % 3) * 0.15} />;
        })}
      </g>
      <circle className="sell-sun-glow" cx={sun[0]} cy={sun[1]} r="260" fill="url(#sell-haze)" />
      <circle className="sell-sun" cx={sun[0]} cy={sun[1]} r="62" fill="url(#sell-sun)" />

      {/* clouds lit from below */}
      <g className="sell-cloud-a" fill="url(#sell-cloud)">
        <path d="M180 132 q10 -34 50 -30 q16 -30 60 -24 q30 -22 64 4 q40 -6 50 26 q24 6 16 24 h-250 q-14 -4 10 0z" />
      </g>
      <g className="sell-cloud-b" fill="url(#sell-cloud)" opacity="0.8">
        <path d="M820 86 q12 -22 46 -20 q20 -24 60 -12 q30 -12 54 10 q30 2 30 22 h-200z" />
      </g>
      <g className="sell-cloud-c" fill="url(#sell-cloud)" opacity="0.6">
        <path d="M1380 160 q10 -18 36 -16 q16 -18 44 -8 q26 -6 36 14 h-120z" />
      </g>

      {/* birds */}
      <g className="sell-flock" stroke="#132a1f" strokeWidth="2.4" strokeLinecap="round" fill="none">
        {[[0, 170, 1], [34, 156, 0.8], [60, 178, 0.9], [88, 148, 0.7], [118, 166, 0.85], [150, 158, 0.6]].map(([x, y, s], k) => (
          <g key={k} transform={`translate(${x} ${y}) scale(${s})`}><path className="sell-wing" style={{ animationDelay: `${-k * 0.17}s` }} d="M0 6 Q6 0 12 6 Q18 0 24 6" /></g>
        ))}
      </g>

      {/* distant hills in the haze */}
      <path d="M0 300 C120 270 240 284 340 276 C460 262 560 286 700 278 C820 270 940 288 1060 280 C1180 270 1300 290 1440 276 C1520 270 1570 280 1600 278 V330 H0z" fill="url(#sell-hills)" opacity="0.55" />

      {/* tree line, palms, huts */}
      <path d="M0 322 q40 -34 82 -10 q28 -30 72 -6 q42 -38 94 -4 q30 -20 62 0 q52 -34 104 2 q40 -24 82 -2 q52 -38 114 0 q30 -18 62 0 q52 -30 104 0 q40 -34 92 -4 q42 -22 82 2 q62 -34 124 0 q40 -26 82 0 q52 -32 114 0 q40 -22 82 0 q40 -28 92 0 V344 H0z" fill="url(#sell-trees)" />
      {[[186, 318, '#b7b2a2'], [648, 322, '#a8a493'], [1428, 320, '#b7b2a2']].map(([x, y, roof]) => (
        <g key={x} transform={`translate(${x} ${y})`}>
          <rect x="-16" y="-2" width="32" height="18" fill="#6b5a3e" />
          <path d="M-22 0 L0 -18 L22 0z" fill={roof} /><path d="M0 -18 L22 0" stroke="#f3d9a0" strokeWidth="1.5" />
          <rect x="-4" y="6" width="7" height="10" fill="#2e2418" />
        </g>
      ))}
      {[[92, 326, 1], [530, 322, 1.15], [990, 326, 0.95], [1532, 322, 1.1]].map(([x, y, s], k) => (
        <g key={x} className="sell-palm" style={{ animationDelay: `-${k * 1.3}s`, transformOrigin: `${x}px ${y}px` }} stroke="#14321f" fill="none" strokeLinecap="round">
          <path d={`M${x} ${y} q${5 * s} -${55 * s} 0 -${100 * s}`} strokeWidth="4" />
          {[-150, -115, -70, -35, -10, 20].map((a) => <path key={a} d={`M${x} ${y - 100 * s} q${18 * s} -${14 * s} ${40 * s} -${2 * s}`} strokeWidth="3" transform={`rotate(${a + 90} ${x} ${y - 100 * s})`} />)}
        </g>
      ))}

      {/* river: reflection, ripples, mist, a loaded boat */}
      <rect x="0" y="340" width="1600" height="42" fill="url(#sell-river)" />
      <g fill="#ffe3a0">
        {Array.from({ length: 7 }, (_, k) => <rect key={k} className="sell-glitter" style={{ animationDelay: `-${k * 0.4}s` }} x={sun[0] - 50 + rnd(k, 11) * 30} y={344 + k * 5} width={100 - k * 8} height="1.8" rx="1" />)}
      </g>
      <g stroke="#fbe3a6" strokeWidth="1.6" strokeLinecap="round" opacity="0.6">
        {Array.from({ length: 8 }, (_, k) => <line key={k} className="sell-shimmer" style={{ animationDelay: `-${k * 0.5}s` }} x1={80 + k * 200} y1={352 + (k % 3) * 9} x2={130 + k * 200} y2={352 + (k % 3) * 9} />)}
      </g>
      <rect className="sell-mist" x="-200" y="326" width="2000" height="40" fill="url(#sell-mist)" />
      <g className="sell-boat">
        {/* hull with a dark waterline and a lit rim */}
        <path d="M-6 352 q76 20 152 0 l-18 16 h-116z" fill="#3b2a1c" />
        <path d="M-6 352 q76 20 152 0" stroke="#a97a4a" strokeWidth="2" fill="none" />
        <path d="M12 368 h116" stroke="#1d150d" strokeWidth="2" opacity="0.6" />
        {/* sacks of paddy */}
        <rect x="40" y="338" width="24" height="16" rx="6" fill="#e2cfa3" /><rect x="64" y="335" width="26" height="19" rx="6" fill="#d4bd8e" /><rect x="88" y="340" width="22" height="14" rx="6" fill="#e2cfa3" />
        <path d="M46 344 h12 M70 342 h14 M93 346 h12" stroke="#a88f60" strokeWidth="1" />
        {/* a man sitting at the bow, knees up */}
        <g transform="translate(20 352)">
          <path d="M-6 0 q4 -12 14 -12 l4 12z" fill="url(#sell-lungi)" />
          <path d="M-2 -12 q6 -4 12 0 l1 -14 q-6 -4 -12 0z" fill="#e9e3d6" />
          <circle cx="4" cy="-31" r="5" fill="#5e4130" />
          <path d="M-1 -33 q5 -6 10 0 q-5 -2 -10 0z" fill="#f1ede4" />
          <path d="M8 -22 q6 6 8 12" stroke="#5e4130" strokeWidth="2.6" fill="none" strokeLinecap="round" />
        </g>
        {/* the boatman standing at the stern, poling */}
        <g transform="translate(126 352)">
          <path d="M-5 0 l1 -16 h9 l1 16 h-3 l-2 -10 l-2 10z" fill="#5e4130" />
          <path d="M-7 -14 q8 4 16 0 l-2 -14 h-12z" fill="url(#sell-lungi)" />
          <path d="M-6 -28 q7 -4 14 0 l-1 -16 q-6 -4 -12 0z" fill="#f3efe6" />
          <circle cx="1" cy="-50" r="6" fill="#5e4130" />
          <path d="M-6 -53 q7 -9 14 0 q-7 -3 -14 0z" fill="url(#sell-gamchha)" />
          <path d="M-6 -53 q-5 3 -4 8" stroke="#c0392b" strokeWidth="2.2" fill="none" />
          <g className="sell-pole" style={{ transformOrigin: '0px -38px' }}>
            <path d="M-5 -42 q4 8 10 12 M6 -42 q4 6 6 16" stroke="#5e4130" strokeWidth="3" fill="none" strokeLinecap="round" />
            <path d="M-8 -72 L34 40" stroke="#3b2a1c" strokeWidth="2.4" strokeLinecap="round" />
          </g>
        </g>
        {/* wake behind the boat */}
        <path className="sell-shimmer" d="M150 366 q20 2 40 -2 M154 372 q24 2 50 -1" stroke="#fbe3a6" strokeWidth="1.4" fill="none" opacity="0.6" />
      </g>

      {/* far field with egrets */}
      <path d="M0 382 H1600 V448 H0z" fill="url(#sell-farfield)" />
      <g>{FAR.map((s, k) => <path key={k} className="sell-sway" style={{ animationDelay: `-${s.delay}s`, transformOrigin: `${s.x}px ${s.base}px` }} d={`M${s.x} ${s.base} q2 -${s.h / 2} 6 -${s.h}`} stroke={k % 3 ? '#e6b549' : '#c79a35'} strokeWidth="1.8" fill="none" />)}</g>
      <Egret x={420} y={410} s={0.9} delay={0} />
      <Egret x={470} y={416} s={0.8} delay={1.7} />
      <Egret x={1330} y={412} s={0.85} delay={0.9} />

      {/* bund and near field */}
      <path d="M0 440 q400 -12 800 0 t800 0 V470 H0z" fill="url(#sell-bund)" />
      <path d="M0 441 q400 -12 800 0 t800 0" stroke="#e2c08a" strokeOpacity="0.5" strokeWidth="2" fill="none" />
      <path d="M0 466 H1600 V560 H0z" fill="url(#sell-field)" />

      <g transform="translate(0 458)"><Cart /></g>

      <g>{NEAR.map((s, k) => <Stalk key={k} {...s} />)}</g>

      {/* chaff drifting up through the light */}
      <g fill="#ffdf94">
        {Array.from({ length: 18 }, (_, k) => (
          <rect key={k} className="sell-chaff" style={{ animationDelay: `-${(k * 0.7) % 9}s`, animationDuration: `${8 + (k % 5)}s` }} x={rnd(k, 12) * 1600} y="540" width="5" height="1.8" rx="1" />
        ))}
      </g>
    </svg>
  );
}

// Stalks very close to the lens, out of focus. A separate, still layer, so its blur is drawn once.
export function SellForeground() {
  return (
    <svg className="pointer-events-none absolute inset-0 h-full w-full" viewBox="0 0 1600 560" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <defs><filter id="sell-dof" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="5" /></filter></defs>
      <g filter="url(#sell-dof)" opacity="0.9">
        {[[1380, 560, 230, -8], [1440, 560, 290, 6], [1530, 560, 250, -4], [1580, 560, 200, 10], [60, 560, 160, 8]].map(([x, y, h, lean], k) => (
          <g key={k}>
            <path d={`M${x} ${y} Q${x + lean} ${y - h * 0.6} ${x + lean * 2 + 20} ${y - h}`} stroke="#5b6a22" strokeWidth="7" fill="none" strokeLinecap="round" />
            <path d={`M${x + lean * 2 + 20} ${y - h} q22 26 18 80`} stroke="#d9a63a" strokeWidth="12" strokeDasharray="6 7" strokeLinecap="round" fill="none" />
          </g>
        ))}
      </g>
    </svg>
  );
}
