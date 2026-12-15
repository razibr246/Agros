// The "field band" hero: a deep flag-green panel, the title and the page's main action on the left, and on the right
// a Bengal dawn drawn in the brand's colours (brand/mark.js): the red sun rising behind a village tree line with its
// palms, its light caught in the flooded paddy plots, ripe rows running to the horizon, two doyel in flight and paddy
// ears close in front. motif="seal" turns the sun into a signed seal for the receipt pages. One sun-rise on load;
// none when the phone asks for reduced motion.
import { useId } from 'react';
import { COLORS as C, BIRD } from './mark';
import './FieldHero.css';

const W = 400, H = 240, HZ = 138; // canvas and horizon
const VX = 262; // vanishing point of the rows, under the sun
const SUN = { cx: 262, cy: 112, r: 46 };

// A point and its angle along a quadratic Bézier.
const qp = (a, c, b, t) => [(1 - t) ** 2 * a[0] + 2 * (1 - t) * t * c[0] + t ** 2 * b[0], (1 - t) ** 2 * a[1] + 2 * (1 - t) * t * c[1] + t ** 2 * b[1]];
const qa = (a, c, b, t) => (Math.atan2(2 * (1 - t) * (c[1] - a[1]) + 2 * t * (b[1] - c[1]), 2 * (1 - t) * (c[0] - a[0]) + 2 * t * (b[0] - c[0])) * 180) / Math.PI;

// The village on the horizon: rounded mango and jackfruit crowns, bamboo, two palms and a tin roof.
function Village({ fill, rim }) {
  const crowns = [[96, 9], [112, 13], [130, 10], [150, 15], [172, 11], [196, 8], [312, 12], [334, 16], [356, 11], [378, 14], [398, 10]];
  return (
    <g>
      <path d={`M80 ${HZ} ${crowns.map(([x, r]) => `Q ${x - r} ${HZ - r * 2.1} ${x} ${HZ - r * 1.7} Q ${x + r} ${HZ - r * 2.2} ${x + r * 1.1} ${HZ - r * 0.6}`).join(' ')} L ${W} ${HZ} Z`} fill={fill} />
      <path d={`M292 ${HZ} L 300 ${HZ - 9} L 318 ${HZ - 9} L 326 ${HZ} Z`} fill={fill} />
      <path d={`M297 ${HZ - 9} L 309 ${HZ - 17} L 321 ${HZ - 9} Z`} fill={rim} opacity="0.55" />
      {[[214, 40, -4], [236, 31, 5]].map(([x, h, lean], i) => (
        <g key={i}>
          <path d={`M${x} ${HZ} Q ${x + lean * 0.4} ${HZ - h * 0.5} ${x + lean} ${HZ - h}`} stroke={fill} strokeWidth="2.2" fill="none" />
          {[-150, -115, -70, -30, 10, 40].map((a) => {
            const r = (a * Math.PI) / 180, L = 13;
            const tx = x + lean + Math.cos(r) * L, ty = HZ - h + Math.sin(r) * L * 0.75 + 4;
            return <path key={a} d={`M${x + lean} ${HZ - h} Q ${x + lean + Math.cos(r) * L * 0.6} ${HZ - h + Math.sin(r) * L * 0.5 - 3} ${tx} ${ty}`} stroke={fill} strokeWidth="2.6" strokeLinecap="round" fill="none" />;
          })}
        </g>
      ))}
      {[176, 181, 186].map((x, i) => <path key={x} d={`M${x} ${HZ} Q ${x + 4} ${HZ - 22} ${x + 12 - i * 3} ${HZ - 36 + i * 4}`} stroke={fill} strokeWidth="1.6" fill="none" />)}
      <path d={`M80 ${HZ} L ${W} ${HZ}`} stroke={rim} strokeWidth="1.2" opacity="0.8" />
    </g>
  );
}

// Plots running to the horizon: ripe rows in gold, two flooded ones holding the sun's light, bunds across them.
function Plots({ u }) {
  const n = 11, out = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * W * 2.2 - W * 0.55, b = ((i + 1) / n) * W * 2.2 - W * 0.55;
    const wet = i === 5 || i === 7;
    out.push(<polygon key={i} points={`${VX},${HZ} ${a},${H} ${b},${H}`} fill={wet ? `url(#${u}w)` : i % 2 ? C.goldDeep : C.gold} />);
  }
  for (let k = 1; k <= 5; k++) {
    const y = HZ + (H - HZ) * (k / 5) ** 1.9;
    out.push(<line key={`b${k}`} x1="0" x2={W} y1={y} y2={y} stroke={C.goldEdge} strokeOpacity={0.25 + k * 0.08} strokeWidth={0.6 + k * 0.35} />);
  }
  return out;
}

// One paddy ear: a stem and a drooping ear of paired grains.
function Ear({ stem, ear, nodes = 7, s = 1 }) {
  const [a, c, b] = ear, grains = [];
  for (let i = 0; i < nodes; i++) {
    for (const [side, dt] of [[-1, 0], [1, 0.05]]) {
      const t = 0.12 + (0.8 * i) / (nodes - 1) + dt, [x, y] = qp(a, c, b, t), ang = qa(a, c, b, t), nrm = ((ang + 90) * Math.PI) / 180, k = (1 - 0.3 * t) * s;
      const gx = x + Math.cos(nrm) * 2.4 * side * k, gy = y + Math.sin(nrm) * 2.4 * side * k;
      grains.push(<ellipse key={`${i}${side}`} cx={gx} cy={gy} rx={2.5 * k} ry={5 * k} transform={`rotate(${ang + 90 - side * 30} ${gx} ${gy})`} fill={i % 3 === 0 ? C.goldLight : C.gold} stroke={C.goldEdge} strokeWidth="0.5" />);
    }
  }
  return (
    <g>
      <path d={`M${stem[0].join(' ')} Q ${stem[1].join(' ')} ${a.join(' ')}`} stroke={C.goldDeep} strokeWidth={2.2 * s} fill="none" strokeLinecap="round" />
      <path d={`M${a.join(' ')} Q ${c.join(' ')} ${b.join(' ')}`} stroke={C.goldEdge} strokeWidth={1.2 * s} fill="none" />
      {grains}
    </g>
  );
}

function Bird({ x, y, s, r }) {
  return (
    <g transform={`translate(${x} ${y}) rotate(${r}) scale(${s})`}>
      <path d={BIRD.farWing} fill={C.ink} opacity="0.85" />
      <path d={BIRD.tail} fill={C.ink} />
      <path d={BIRD.body} fill={C.ink} />
      <path d={BIRD.belly} fill={C.cream} />
      <circle {...BIRD.head} fill={C.ink} />
      <path d={BIRD.beak} fill={C.ink} />
      <path d={BIRD.wing} fill={C.ink} />
      <path d={BIRD.bar} stroke={C.cream} strokeWidth="0.9" fill="none" strokeLinecap="round" />
    </g>
  );
}

function Art({ motif }) {
  const u = useId().replace(/:/g, '');
  const seal = motif === 'seal', cy = seal ? 78 : SUN.cy;
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="fh-art" aria-hidden="true" focusable="false" preserveAspectRatio="xMaxYMax slice">
      <defs>
        <radialGradient id={`${u}g`} cx={SUN.cx / W} cy={HZ / H} r="0.62">
          <stop offset="0" stopColor={C.goldLight} stopOpacity="0.55" />
          <stop offset="0.35" stopColor={C.goldDeep} stopOpacity="0.22" />
          <stop offset="1" stopColor={C.goldDeep} stopOpacity="0" />
        </radialGradient>
        <linearGradient id={`${u}s`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={C.redLight} />
          <stop offset="1" stopColor={C.redDeep} />
        </linearGradient>
        <linearGradient id={`${u}w`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={C.redLight} stopOpacity="0.95" />
          <stop offset="0.35" stopColor={C.goldLight} stopOpacity="0.9" />
          <stop offset="1" stopColor="#7fb7a3" stopOpacity="0.85" />
        </linearGradient>
        <clipPath id={`${u}k`}><rect width={W} height={HZ} /></clipPath>
        <clipPath id={`${u}f`}><rect y={HZ} width={W} height={H - HZ} /></clipPath>
      </defs>

      <rect width={W} height={H} fill={`url(#${u}g)`} />
      {/* the sun, half risen behind the village, with its haze */}
      <g clipPath={`url(#${u}k)`}>
        <g className="fh-sun">
          <circle cx={SUN.cx} cy={cy} r={SUN.r + 22} fill={C.red} opacity="0.08" />
          <circle cx={SUN.cx} cy={cy} r={SUN.r + 10} fill={C.red} opacity="0.14" />
          <circle cx={SUN.cx} cy={cy} r={SUN.r} fill={`url(#${u}s)`} />
        </g>
      </g>
      <Village fill="#00231a" rim={C.goldDeep} />
      {/* the seal stands clear of the village, so its tick is never hidden */}
      {seal && (
        <g className="fh-sun">
          <circle cx={SUN.cx} cy={cy} r={SUN.r - 8} fill="none" stroke={C.cream} strokeWidth="2.4" strokeDasharray="3 5" />
          <path d={`M${SUN.cx - 19} ${cy - 2} l13 13 l26 -28`} fill="none" stroke={C.gold} strokeWidth="8.5" strokeLinecap="round" strokeLinejoin="round" />
        </g>
      )}
      {/* the fields, and the sun caught in the water between them, broken into ripples */}
      <g clipPath={`url(#${u}f)`}>
        <Plots u={u} />
        {[0, 1, 2, 3, 4].map((i) => <rect key={i} x={SUN.cx - 22 + i * 3} y={HZ + 3 + i * 6} width={44 - i * 6} height={1.6} rx="0.8" fill={C.redLight} opacity={0.7 - i * 0.12} />)}
      </g>
      <Bird x={186} y={44} s={2.3} r={-12} />
      <Bird x={214} y={64} s={1.6} r={-5} />
      {/* ripe ears close in front, at the right edge */}
      <g transform="translate(-20 0)">
        <Ear stem={[[372, 240], [366, 190], [356, 158]]} ear={[[356, 158], [374, 140], [384, 176]]} s={1.25} />
        <Ear stem={[[384, 240], [384, 196], [392, 168]]} ear={[[392, 168], [408, 158], [410, 196]]} nodes={6} s={1.05} />
        <Ear stem={[[360, 240], [348, 200], [334, 184]]} ear={[[334, 184], [326, 170], [318, 200]]} nodes={5} s={0.95} />
      </g>
    </svg>
  );
}

export default function FieldHero({ title, sub, children, aside, motif = 'sun', id, level = 1 }) {
  const Hd = level === 1 ? 'h1' : 'h2';
  return (
    <section id={id} className="fh scroll-mt-24">
      <div className="fh-text">
        <Hd className="fh-title">{title}</Hd>
        {sub && <p className="fh-sub">{sub}</p>}
        {children && <div className="fh-actions">{children}</div>}
        {aside && <div className="fh-aside">{aside}</div>}
      </div>
      <Art motif={motif} />
    </section>
  );
}
