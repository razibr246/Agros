// Original Bengal Botanical & Precision Agronomy SVG art system for Agros.
// Every illustration is hand-crafted for Agros's paddy-green, river-teal, sunrise-gold and terracotta palette.
import { useEffect, useRef } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import { useStore } from '../../store';

// Seeded so the strip draws the same on every load and on the server.
const hzRand = (n) => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };

// The paddy along the strip, in three rows for depth: each plant is filled leaf blades, a stem and a ripe ear that
// droops under its grain. Back rows are smaller and hazier, the front row large and dark against the footer.
const hzRow = (n, seed, y, sc, tone) => Array.from({ length: n }, (_, i) => {
  const j = i + seed;
  const x = (i + 0.5) * (1440 / n) + (hzRand(j) - 0.5) * (900 / n);
  const h = 26 + hzRand(j + 50) * 22, lean = (hzRand(j + 90) - 0.42) * 16, dir = lean >= 0 ? 1 : -1;
  const nx = lean, ny = -h, tx = nx + dir * (9 + hzRand(j + 7) * 5), ty = ny + 12 + hzRand(j + 3) * 6;
  const grains = Array.from({ length: 11 }, (__, k) => {
    const t = 0.08 + k * 0.088, gx = (1 - t) ** 2 * nx + 2 * (1 - t) * t * (nx + dir * 8) + t * t * tx;
    const gy = (1 - t) ** 2 * ny + 2 * (1 - t) * t * (ny - 2) + t * t * ty;
    return { x: gx + (k % 2 ? 1.5 : -1.5) * dir, y: gy, r: 1.45 - k * 0.06, a: dir * (35 + k * 6) };
  });
  return { x, y, sc: sc * (0.9 + hzRand(j + 11) * 0.22), nx, ny, tx, ty, dir, grains, tone, d: -((x / 1440) * 6).toFixed(2) };
});
const HZ_ROWS = [
  hzRow(70, 0, 126, 0.32, { leaf: '#6f9c72', stem: '#5d8c63', op: 0.75 }),
  hzRow(62, 300, 141, 0.56, { leaf: '#3f7d52', stem: '#336f47', op: 0.92 }),
  hzRow(48, 700, 159, 0.9, { leaf: '#1f5a37', stem: '#174a2d', op: 1 }),
];
// A few large, dark plants right at the front, at the strip's two ends, to give it depth.
const HZ_NEAR = hzRow(14, 1500, 176, 1.75, { leaf: '#0f3a22', stem: '#0b2e1a', op: 1 }).filter((p) => p.x < 220 || p.x > 1230);
// Flooded plots catching the sky between the bunds.
const HZ_POOLS = [[150, 138, 70], [430, 141, 54], [690, 137, 80], [980, 140, 60], [1240, 136, 76]];
// The village on the horizon: clustered mango and jackfruit crowns, two tones and a sunlit edge, with gaps.
const HZ_TREES = Array.from({ length: 34 }, (_, i) => ({ x: i * 44 + hzRand(i + 200) * 30, r: 8 + hzRand(i + 300) * 10, y: 112 - hzRand(i + 400) * 4 }))
  .filter((t, i) => hzRand(i + 500) > 0.28 && (t.x < 700 || t.x > 790));
const HZ_HAZE = Array.from({ length: 22 }, (_, i) => ({ x: i * 70 + hzRand(i + 900) * 40, r: 14 + hzRand(i + 950) * 14 }));
const HZ_MOTES = Array.from({ length: 22 }, (_, i) => ({ x: hzRand(i + 1200) * 1440, y: 120 + hzRand(i + 1300) * 30, d: -(hzRand(i + 1400) * 9).toFixed(2), t: (6 + hzRand(i + 1500) * 6).toFixed(1) }));

const HZ_CSS = `
.hz-art *{transform-box:fill-box}
.hz-plant{transform-origin:50% 100%;animation:hzSway 6s ease-in-out infinite}
.hz-ear{transform-origin:0% 0%;animation:hzNod 6s ease-in-out infinite}
.hz-boat{transform-box:view-box!important;animation:hzRow 60s ease-in-out infinite alternate}
.hz-bob{animation:hzBobB 3.4s ease-in-out infinite}
.hz-pole{transform-origin:50% 0%;animation:hzPole 3.4s ease-in-out infinite}
.hz-ripple{stroke-dasharray:14 22;animation:hzFlow 7s linear infinite}
.hz-glint{animation:hzGlint 2.6s ease-in-out infinite}
.hz-smoke{transform-origin:50% 100%;animation:hzSmoke 6s ease-out infinite}
.hz-fly{transform-box:view-box!important;animation:hzCross var(--t) linear var(--d) infinite}
.hz-cloud{transform-box:view-box!important;animation:hzDrift var(--t) linear var(--d) infinite}
.hz-flock{transform-box:view-box!important;animation:hzFlock 70s linear -20s infinite}
.hz-v{transform-origin:50% 100%;animation:hzV 1.1s ease-in-out infinite}
.hz-tail{transform-origin:100% 80%;animation:hzFlick 4.6s ease-in-out infinite}
.hz-perch{transform-origin:50% 100%;animation:hzPerch 4.6s ease-in-out infinite}
.hz-sun{animation:hzGlow 7s ease-in-out infinite}
.hz-rays{transform-origin:50% 50%;animation:hzSpin 90s linear infinite}
.hz-frond{transform-origin:50% 100%;animation:hzFrond 5s ease-in-out infinite}
.hz-walk{transform-box:view-box!important;animation:hzWalk 80s linear -30s infinite}
.hz-sheen{transform-box:view-box!important;animation:hzSheen 12s ease-in-out infinite}
.hz-mote{animation:hzMote var(--t) ease-in-out var(--d) infinite}
.hz-dfly{transform-box:view-box!important;animation:hzDart 16s ease-in-out infinite}
.hz-dwing{transform-origin:50% 50%;animation:hzBuzz .08s linear infinite alternate}
@keyframes hzSway{0%,100%{transform:rotate(-1.4deg)}45%{transform:rotate(3.8deg)}70%{transform:rotate(-.4deg)}}
@keyframes hzNod{0%,100%{transform:rotate(0)}45%{transform:rotate(6deg)}}
@keyframes hzRow{0%{transform:translateX(0)}100%{transform:translateX(250px)}}
@keyframes hzBobB{0%,100%{transform:translateY(0) rotate(0)}50%{transform:translateY(.8px) rotate(-1.2deg)}}
@keyframes hzPole{0%,100%{transform:rotate(-14deg)}50%{transform:rotate(8deg)}}
@keyframes hzFlow{to{stroke-dashoffset:-72}}
@keyframes hzGlint{0%,100%{opacity:.25}50%{opacity:.9}}
@keyframes hzSmoke{0%{opacity:0;transform:translateY(0) scale(.6)}30%{opacity:.45}100%{opacity:0;transform:translate(8px,-18px) scale(1.7)}}
@keyframes hzCross{0%{transform:translateX(-120px)}100%{transform:translateX(1580px)}}
@keyframes hzDrift{0%{transform:translateX(-260px)}100%{transform:translateX(1700px)}}
@keyframes hzFlock{0%{transform:translate(1500px,0)}100%{transform:translate(-200px,-14px)}}
@keyframes hzV{0%,100%{transform:scaleY(1)}50%{transform:scaleY(-.5)}}
@keyframes hzFlick{0%,22%,100%{transform:rotate(0)}6%{transform:rotate(-26deg) scaleY(1.15)}12%{transform:rotate(-12deg)}}
@keyframes hzPerch{0%,22%,100%{transform:none}6%{transform:translateY(-.6px) rotate(-3deg)}}
@keyframes hzGlow{0%,100%{opacity:.6}50%{opacity:.9}}
@keyframes hzSpin{to{transform:rotate(360deg)}}
@keyframes hzFrond{0%,100%{transform:rotate(-3deg)}50%{transform:rotate(4deg)}}
@keyframes hzWalk{0%{transform:translateX(-80px)}100%{transform:translateX(1520px)}}
@keyframes hzSheen{0%{transform:translateX(-400px)}60%,100%{transform:translateX(1700px)}}
@keyframes hzMote{0%,100%{opacity:0;transform:translate(0,0)}30%{opacity:.95}60%{opacity:.4;transform:translate(6px,-14px)}80%{opacity:.9;transform:translate(-3px,-22px)}}
@keyframes hzDart{0%{transform:translate(380px,112px)}18%{transform:translate(520px,104px)}22%{transform:translate(520px,104px)}45%{transform:translate(690px,116px)}50%{transform:translate(690px,116px)}75%{transform:translate(560px,98px)}100%{transform:translate(380px,112px)}}
@keyframes hzBuzz{from{transform:scaleY(1)}to{transform:scaleY(.3)}}
.hz-j{transform-box:view-box!important;transform-origin:0 0!important}
.hz-beat{animation:hzBeat 2.4s ease-in-out infinite}
.hz-bound2{transform-origin:50% 50%;animation:hzBound2 2.4s ease-in-out infinite}
.hz-look{animation:hzLook 6.5s ease-in-out infinite}
.hz-pitch{animation:hzPitch 9s ease-in-out infinite}
.hz-neck{animation:hzNeck 9s ease-in-out infinite}
.hz-ring{animation:hzRing 9s ease-out infinite}
.hz-thigh{animation:hzThigh 1s ease-in-out infinite}
.hz-shin{animation:hzShin 1s ease-in-out infinite}
.hz-gait{animation:hzGait .5s ease-in-out infinite}
.hz-load{transform-origin:50% 100%;animation:hzLoad 1s ease-in-out infinite}
.hz-bend{animation:hzBend 2.8s ease-in-out infinite}
.hz-cut{animation:hzCut 2.8s ease-in-out infinite}
.hz-push{animation:hzPush 3.4s ease-in-out infinite}
.hz-cloth{transform-origin:50% 0%;animation:hzCloth 1s ease-in-out infinite}
.hz-gust{transform-box:view-box!important;transform-origin:50% 100%;transform:skewX(calc(var(--wind,0) * var(--k,1) * 1deg))}
.hz-rise{transform-box:view-box!important;transition:transform 1.1s cubic-bezier(.2,.9,.25,1.15),opacity .9s ease;transition-delay:var(--rd,0s)}
.hz-art[data-seen='false'] .hz-rise{transform:translateY(34px);opacity:0}
@keyframes hzBeat{0%,14%,28%{transform:rotate(-8deg) scaleY(1)}7%,21%,35%{transform:rotate(10deg) scaleY(-.72)}44%,90%{transform:rotate(16deg) scaleY(.14)}100%{transform:rotate(-8deg) scaleY(1)}}
@keyframes hzBound2{0%,100%{transform:translateY(0) rotate(0)}38%{transform:translateY(-3.6px) rotate(-4deg)}88%{transform:translateY(2.6px) rotate(3deg)}}
@keyframes hzLook{0%,30%,74%,100%{transform:rotate(0)}34%,50%{transform:rotate(-16deg)}54%,70%{transform:rotate(8deg)}}
@keyframes hzPitch{0%,55%,82%,100%{transform:rotate(0)}60%,64%{transform:rotate(10deg)}66%,71%{transform:rotate(30deg)}}
@keyframes hzNeck{0%,16%,32%,55%,82%,100%{transform:rotate(0)}22%,26%{transform:rotate(-8deg)}60%,64%{transform:rotate(22deg)}66%,71%{transform:rotate(60deg)}}
@keyframes hzRing{0%,66%{transform:scale(0);opacity:0}67%{transform:scale(.15);opacity:.9}84%,100%{transform:scale(1);opacity:0}}
@keyframes hzThigh{0%,100%{transform:rotate(-24deg)}50%{transform:rotate(20deg)}}
@keyframes hzShin{0%,100%{transform:rotate(3deg)}45%{transform:rotate(10deg)}66%{transform:rotate(50deg)}86%{transform:rotate(12deg)}}
@keyframes hzGait{0%,100%{transform:translateY(.5px)}50%{transform:translateY(-.5px)}}
@keyframes hzLoad{0%,100%{transform:rotate(-1.6deg)}50%{transform:rotate(1.6deg)}}
@keyframes hzBend{0%,100%{transform:rotate(34deg)}42%,60%{transform:rotate(56deg)}}
@keyframes hzCut{0%,38%{transform:rotate(-28deg)}50%{transform:rotate(44deg)}60%{transform:rotate(30deg)}100%{transform:rotate(-28deg)}}
@keyframes hzPush{0%,100%{transform:rotate(-7deg)}50%{transform:rotate(6deg)}}
@keyframes hzCloth{0%,100%{transform:skewX(-3deg)}50%{transform:skewX(3deg)}}
@media (prefers-reduced-motion:reduce){.hz-art *{animation:none!important}.hz-gust{transform:none}.hz-art[data-seen='false'] .hz-rise{transform:none;opacity:1}.hz-fly,.hz-flock,.hz-dfly,.hz-sheen,.hz-mote{display:none}}
`;

// A doyel's wing from the shoulder: covert, then the primaries fanned with a notched trailing edge.
const HZ_WING = 'M-1.2 .6 C-3.6 -2.4 -7 -6.6 -9.4 -12.6 C-8 -12.2 -7 -12 -6.2 -12.2 L-6 -10.8 C-5 -11.4 -4 -11.6 -3.2 -11.2 L-3.2 -9.6 C-2.2 -10 -1.2 -9.8 -.6 -9.2 L-.9 -7.6 C-.2 -7.6 .6 -7.2 1 -6.6 C1.4 -4.2 2 -1.6 1.6 .6 Z';
const HZ_SKIN = '#7a4a2c', HZ_SKIN_DARK = '#5e3820';

// One doyel (Oriental magpie-robin) in bounding flight, as the bird really flies: a burst of wingbeats that lifts it,
// then wings tucked for a short dip. Glossy blue-black above, white belly, white wing patch and outer tail feathers.
function HzDoyel({ y, s, t, d }) {
  return (
    <g className="hz-fly" style={{ '--t': t, '--d': d }}>
      <g transform={`translate(0 ${y}) scale(${s})`}>
        <g className="hz-bound2" style={{ animationDelay: d }}>
          <g transform="translate(1.4 -1.8)"><g className="hz-j hz-beat" style={{ animationDelay: d }}>
            <path d={HZ_WING} fill="#27334a" transform="scale(.8) rotate(-14)" />
          </g></g>
          <path d="M-5.6 .2 L-14.2 -1.4 L-14.8 .7 L-14 2.6 L-5.4 1.5 Z" fill="url(#hz-ink)" />
          <path d="M-6 1.4 L-14 2.6" stroke="#f4efe3" strokeWidth=".6" strokeLinecap="round" />
          <path d="M-6.2 .1 C-3 -3.3 4.2 -3.7 7.2 -1.7 C8.8 -.6 8.5 1.3 6.6 1.9 C3 3.1 -3.2 2.5 -6.2 .1 Z" fill="url(#hz-ink)" />
          <path d="M-1.2 1.7 C2 3.4 5.4 2.7 6.9 1.4 C5 .7 1.8 .9 -1.2 1.7 Z" fill="#f6f1e6" />
          <path d="M-2 -2 C1 -3.2 4.6 -3.2 6.6 -2" stroke="#5f7aa3" strokeWidth=".5" fill="none" opacity=".6" />
          <circle cx="8.3" cy="-1.7" r="2.35" fill="url(#hz-ink)" />
          <circle cx="9.15" cy="-2.15" r=".55" fill="#2a2418" /><circle cx="9.3" cy="-2.3" r=".18" fill="#fff" />
          <path d="M10.3 -2.1 L13.4 -1.5 L10.3 -.9 Z" fill="#191713" />
          <path d="M3.2 2.4 L3.6 3.6 M4.4 2.2 L4.8 3.4" stroke="#2b2b2b" strokeWidth=".35" />
          <g transform="translate(1.8 -2)"><g className="hz-j hz-beat" style={{ animationDelay: d }}>
            <path d={HZ_WING} fill="url(#hz-ink)" />
            <path d="M-1 -1.4 C-1.9 -3.2 -2.9 -4.9 -4 -6.6" stroke="#f6f1e6" strokeWidth="1.3" strokeLinecap="round" fill="none" />
            <path d="M-4.6 -7.4 L-7.8 -11.8 M-2.6 -6.6 L-4.4 -10.6 M-.6 -5.6 L-1.4 -8.8" stroke="#3d5072" strokeWidth=".3" />
          </g></g>
        </g>
      </g>
    </g>
  );
}

// A great egret wading: S-necked, yellow bill, black legs. It stands, looks round, crouches to aim and strikes at a
// fish; a ring spreads on the water where the bill went in.
function HzEgret({ x, y, s, d = '0s' }) {
  const del = { animationDelay: d };
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      <ellipse cx="1" cy=".6" rx="8" ry="1.1" fill="#dbe9e2" opacity=".35" />
      <g transform="translate(19 .2)"><g className="hz-j hz-ring" style={del}>
        <ellipse cx="0" cy="0" rx="6" ry="1.4" fill="none" stroke="#f3f8f4" strokeWidth=".6" />
      </g></g>
      <path d="M-1 -10 L-1.5 -5 L-1 0 L-3 .4 M-1 0 L1 .4 M1.6 -10 L2.5 -5 L2.1 0 L4 .4" stroke="#1f201b" strokeWidth=".7" fill="none" strokeLinejoin="round" strokeLinecap="round" />
      <g transform="translate(0 -10)"><g className="hz-j hz-pitch" style={del}><g transform="translate(0 10)">
        <path d="M-8.6 -12.4 C-11 -12 -13 -11 -14.4 -9.4 C-12.2 -10.4 -10.4 -10.8 -8.4 -11 Z" fill="#f2f3ec" />
        <path d="M-9 -12.4 C-6 -16.4 2.4 -17.4 5.2 -14.4 C6.6 -12.8 5 -10.2 2 -9.8 C-2.4 -9.2 -6.6 -9.8 -9 -12.4 Z" fill="url(#hz-egretg)" />
        <path d="M-7 -12.8 C-3 -14.8 1.6 -15 4 -13.8" stroke="#cfd5cc" strokeWidth=".5" fill="none" />
        <g transform="translate(4 -14)"><g className="hz-j hz-neck" style={del}><g transform="translate(-4 14)">
          <path d="M4 -14 C6.8 -16.4 3.6 -19.8 5.8 -23 C7 -24.8 8.6 -25.4 9.8 -25.2" stroke="#fbfbf5" strokeWidth="1.9" fill="none" strokeLinecap="round" />
          <path d="M5 -15.2 C6.2 -17 4.6 -19.4 5.6 -21.6" stroke="#dfe3da" strokeWidth=".45" fill="none" />
          <ellipse cx="10.4" cy="-25.2" rx="1.75" ry="1.25" fill="#fbfbf5" />
          <path d="M11.6 -25.8 L17.6 -24.8 L11.6 -24.4 Z" fill="#e4b02a" />
          <path d="M10.8 -25.6 L12 -25.4" stroke="#b9c48a" strokeWidth=".4" />
          <circle cx="10.9" cy="-25.6" r=".34" fill="#e8c03c" /><circle cx="10.95" cy="-25.6" r=".16" fill="#111" />
        </g></g></g>
      </g></g></g>
    </g>
  );
}

// One leg of a walking person: the thigh swings from the hip and the knee bends on the forward swing.
function HzLeg({ skin, delay }) {
  const st = { animationDelay: delay };
  return (
    <g className="hz-j hz-thigh" style={st}>
      <path d="M0 0 L0 7" stroke={skin} strokeWidth="2.1" strokeLinecap="round" />
      <g transform="translate(0 7)"><g className="hz-j hz-shin" style={st}>
        <path d="M0 0 L0 6.6" stroke={skin} strokeWidth="1.6" strokeLinecap="round" />
        <path d="M-.4 6.9 L2.2 7" stroke={skin} strokeWidth="1.2" strokeLinecap="round" />
      </g></g>
    </g>
  );
}

// A paddy sheaf for a head load: the bound straw with the ripe ears falling over both ends.
const HZ_SHEAF = Array.from({ length: 16 }, (_, k) => {
  const side = k % 2 ? 1 : -1, j = Math.floor(k / 2);
  return { x: side * (8 + j * 0.9), y: -1 + j * 0.85 + hzRand(k + 2000) * 0.6, a: side * (40 + j * 7) };
});
function HzSheaf() {
  return (
    <g>
      <path d="M-10.6 -.4 Q0 -4.4 10.6 -.4 Q0 1.6 -10.6 -.4 Z" fill="#c99a3e" />
      {[-7, -4, -1, 2, 5, 8].map((dx) => <path key={dx} d={`M${dx} -1.8 q2 -2.4 4.4 -1.6`} stroke="#e8be55" strokeWidth=".8" fill="none" />)}
      {HZ_SHEAF.map((g, k) => <ellipse key={k} cx={g.x} cy={g.y} rx=".7" ry="1.4" transform={`rotate(${g.a} ${g.x} ${g.y})`} fill="url(#hz-grain)" />)}
      <path d="M-1.2 -2.2 V1.2 M1.4 -2.2 V1.2" stroke="#7a521a" strokeWidth=".9" />
    </g>
  );
}

// A farmer walking the bund home, both hands steadying a paddy sheaf on the head: checked lungi, white fotua, red
// gamchha over the shoulder. Each step is a hip and knee swing, with the body rising and falling as he walks.
function HzFarmer() {
  return (
    <g className="hz-walk"><g transform="translate(0 131) scale(1.35)">
      <ellipse cx="0" cy=".6" rx="5.5" ry=".9" fill="#0b2213" opacity=".35" />
      <g className="hz-gait">
        <g transform="translate(-.6 -14)"><HzLeg skin={HZ_SKIN_DARK} delay="-.5s" /></g>
        <g transform="translate(.8 -14)"><HzLeg skin={HZ_SKIN} delay="0s" /></g>
        <path d="M-2.4 -26 L-5.2 -29.6 L-3.4 -33.6" stroke={HZ_SKIN_DARK} strokeWidth="1.4" fill="none" strokeLinecap="round" strokeLinejoin="round" />
        <g className="hz-cloth"><path d="M-3.4 -17.4 L3.8 -17.4 L5.2 -6.4 L-4.8 -6.4 Z" fill="url(#hz-check)" /></g>
        <path d="M-3.6 -17.4 L3.9 -17.4" stroke="#24476e" strokeWidth=".9" />
        <path d="M-3.2 -26.6 C-3.7 -22.4 -3.7 -19.4 -3.5 -16.8 L3.7 -16.8 C3.9 -19.6 3.7 -23 3.1 -26.6 C1.2 -27.4 -1.4 -27.4 -3.2 -26.6 Z" fill="#efe8da" />
        <path d="M1.6 -26.8 C2.6 -23 2.6 -20 2.4 -17" stroke="#d7cdb8" strokeWidth=".6" fill="none" />
        <path d="M-2.8 -26.8 L1.6 -18 L2.8 -18.8 L-1.4 -27.2 Z" fill="#b8352c" />
        <path d="M-2 -25.4 L-1 -23.6 M-.4 -22.4 L.6 -20.6" stroke="#f2e6d6" strokeWidth=".35" />
        <rect x="-.6" y="-28.4" width="1.8" height="2" fill={HZ_SKIN} />
        <circle cx=".4" cy="-30" r="2.55" fill={HZ_SKIN} />
        <path d="M2.8 -30.4 L3.5 -29.6 L2.8 -29.2" fill={HZ_SKIN} />
        <circle cx="-.9" cy="-29.8" r=".55" fill={HZ_SKIN_DARK} />
        <path d="M-2.1 -31 C-1.8 -33 2.5 -33.2 3 -31 C1.8 -31.9 -.6 -32 -2.1 -31 Z" fill="#17110c" />
        <path d="M.6 -28.2 Q1.8 -27.8 2.6 -28.6" stroke="#2b1a10" strokeWidth=".3" fill="none" />
        <path d="M2.6 -26 L5.6 -29.8 L3.8 -33.6" stroke={HZ_SKIN} strokeWidth="1.5" fill="none" strokeLinecap="round" strokeLinejoin="round" />
        <g transform="translate(.4 -33.6)"><g className="hz-load"><HzSheaf /></g></g>
      </g>
    </g></g>
  );
}

// A woman cutting ripe paddy with a kaste (sickle), in a green sari with a red border drawn over her head. She bends,
// gathers a fistful of stalks and cuts low; her legs are hidden in the crop.
function HzHarvester({ x, y, s = 1 }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      <path d="M-1 -12 L-1.4 0 M1.4 -12 L1.9 0" stroke={HZ_SKIN_DARK} strokeWidth="1.5" strokeLinecap="round" />
      <path d="M-3.8 -14.4 L3.8 -14.4 L4.8 -2.6 L-5 -2.6 Z" fill="#2f7a55" />
      <path d="M-5 -3.2 L4.8 -3.2" stroke="#c0392b" strokeWidth="1.1" />
      <g transform="translate(0 -13.6)"><g className="hz-j hz-bend">
        <path d="M-1 -8 L-2 -3.4 L-.2 -.2" stroke={HZ_SKIN_DARK} strokeWidth="1.2" fill="none" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M-.6 -.6 L-2.4 2.6 M.2 -.6 L-.8 2.8 M.8 -.4 L.6 3" stroke="#c99a3e" strokeWidth=".6" />
        <path d="M-2.6 .4 C-2.9 -4 -2.5 -7.6 -1.9 -9.8 L2.1 -9.8 C2.7 -7 2.9 -3.6 2.7 .4 Z" fill="#2f7a55" />
        <path d="M-2.6 -.4 L2 -9.8 L3 -8.4 L-1.2 .4 Z" fill="#c0392b" opacity=".9" />
        <circle cx=".2" cy="-12.2" r="2.25" fill={HZ_SKIN} />
        <path d="M-2.5 -11.4 C-2.6 -15 2.9 -15.2 2.9 -11.8 L2.7 -10.4 C1 -11.6 -1 -11.6 -2.5 -10.4 Z" fill="#2f7a55" />
        <path d="M-2.5 -10.6 C-2.6 -14.6 2.9 -14.8 2.9 -11.8" stroke="#c0392b" strokeWidth=".55" fill="none" />
        <g transform="translate(1.6 -8.6)"><g className="hz-j hz-cut">
          <path d="M0 0 L1.2 4.4 L3 7.4" stroke={HZ_SKIN} strokeWidth="1.2" fill="none" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M3 7.4 L3.9 9" stroke="#5a3a1c" strokeWidth="1" strokeLinecap="round" />
          <path d="M3.9 9 C6.6 8.6 8.2 11 7.3 13.4 C7.1 11.4 5.7 10.2 4 10.2 Z" fill="#a9b1b4" />
        </g></g>
      </g></g>
    </g>
  );
}

// A paddy plant: two filled blades, a stem and the drooping ear of grain.
function HzPlant({ p }) {
  const { leaf, stem, op } = p.tone;
  return (
    <g transform={`translate(${p.x.toFixed(1)} ${p.y}) scale(${p.sc.toFixed(2)})`} opacity={op}>
      <g className="hz-plant" style={{ animationDelay: `${p.d}s` }}>
        <path d="M0 2 Q-8 -8 -17 -20 Q-6 -10 2 2 Z" fill={leaf} />
        <path d="M0 2 Q9 -8 15 -17 Q6 -7 -1 2 Z" fill={leaf} />
        <path d="M0 2 Q-3 -6 -7 -11 Q-2 -6 1 2 Z" fill={stem} />
        <path d={`M0 2 Q${p.nx * 0.4} ${p.ny * 0.6} ${p.nx} ${p.ny}`} stroke={stem} strokeWidth="1.6" fill="none" strokeLinecap="round" />
        <g transform={`translate(${p.nx} ${p.ny})`}><g className="hz-ear" style={{ animationDelay: `${p.d}s` }}>
          <path d={`M0 0 Q${p.dir * 8} -2 ${p.tx - p.nx} ${p.ty - p.ny}`} stroke="#b07a18" strokeWidth="1" fill="none" />
          {p.grains.map((g, k) => (
            <ellipse key={k} cx={g.x - p.nx} cy={g.y - p.ny} rx={g.r * 0.95} ry={g.r * 1.6} transform={`rotate(${g.a} ${g.x - p.nx} ${g.y - p.ny})`} fill="url(#hz-grain)" />
          ))}
        </g></g>
      </g>
    </g>
  );
}

// A coconut palm with fronds that move in the wind.
function HzPalm({ x, top, s = 1, d = 0 }) {
  return (
    <g transform={`translate(${x} 0)`} strokeLinecap="round" fill="none">
      <path d={`M0 118 Q${3 * s} ${top + 30} ${6 * s} ${top}`} stroke="#4a3b28" strokeWidth={2.2 * s} />
      <g transform={`translate(${6 * s} ${top})`}><g className="hz-frond" style={{ animationDelay: `${d}s` }}>
        {[[-20, 4], [-14, -6], [-4, -13], [8, -12], [18, -4], [21, 6], [-22, 12], [14, 12]].map(([dx, dy], k) => (
          <path key={k} d={`M0 0 Q${dx * 0.5 * s} ${(dy - 8) * s} ${dx * s} ${(dy + 6) * s}`} stroke={k % 2 ? '#2f6b45' : '#3d7d51'} strokeWidth={1.8 * s} />
        ))}
        <circle cx="0" cy="2" r={2 * s} fill="#5a4024" />
      </g></g>
    </g>
  );
}

/**
 * Wide panoramic delta horizon bridging the light page into the dark emerald footer: sun with turning rays, drifting
 * clouds, a far flock, a hazy village tree line with huts, haystacks and palms, a river with a sailing nouka and its
 * boatman, a farmer walking the bund with a sheaf on his head, egrets fishing, three rows of ripe Aman paddy with a wind
 * wave and a sunlit sheen passing over, dragonflies, pollen in the light, and the doyel crossing and perched.
 * Everything stops for reduced motion. Decoration only: no data.
 */
// A gust: the pointer moving over (or near) the strip bends the paddy the way it moves, then it springs back.
function useGust(svgRef) {
  useEffect(() => {
    const el = svgRef.current;
    if (!el || typeof window === 'undefined') return undefined;
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) { el.dataset.seen = 'true'; return undefined; }
    let wind = 0, last = null, raf = 0, near = false;
    const io = typeof IntersectionObserver !== 'undefined'
      ? new IntersectionObserver(([e]) => { near = e.isIntersecting; if (near) el.dataset.seen = 'true'; }, { threshold: 0.2 })
      : null;
    if (io) io.observe(el); else el.dataset.seen = 'true';
    const tick = () => {
      wind *= 0.93;
      el.style.setProperty('--wind', wind.toFixed(2));
      raf = Math.abs(wind) > 0.05 ? requestAnimationFrame(tick) : 0;
    };
    const move = (e) => {
      if (!near) return;
      const r = el.getBoundingClientRect();
      if (e.clientY < r.top - 80 || e.clientY > r.bottom + 40) { last = null; return; }
      if (last != null) wind = Math.max(-9, Math.min(9, wind + (e.clientX - last) * 0.12));
      last = e.clientX;
      if (!raf) raf = requestAnimationFrame(tick);
    };
    window.addEventListener('pointermove', move, { passive: true });
    return () => { window.removeEventListener('pointermove', move); io?.disconnect(); cancelAnimationFrame(raf); };
  }, [svgRef]);
}

export function PaddyHorizonArt({ className = '' }) {
  const svgRef = useRef(null);
  useGust(svgRef);
  return (
    <div className={`pointer-events-none relative w-full overflow-hidden select-none ${className}`} aria-hidden="true">
      <style>{HZ_CSS}</style>
      <svg ref={svgRef} data-seen="false" viewBox="0 0 1440 160" preserveAspectRatio="xMidYMax slice" className="hz-art block h-[110px] w-full sm:h-[170px]">
        <defs>
          <linearGradient id="hz-sky" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#f3f6f0" stopOpacity="0" />
            <stop offset="70%" stopColor="#f6d98a" stopOpacity="0.16" />
            <stop offset="100%" stopColor="#e8a84a" stopOpacity="0.26" />
          </linearGradient>
          <radialGradient id="hz-sunglow"><stop offset="0" stopColor="#ffe29a" stopOpacity=".9" /><stop offset=".45" stopColor="#f6c445" stopOpacity=".28" /><stop offset="1" stopColor="#f6c445" stopOpacity="0" /></radialGradient>
          <radialGradient id="hz-sundisc"><stop offset="0" stopColor="#fff3c4" /><stop offset=".7" stopColor="#f8b94a" /><stop offset="1" stopColor="#e8892c" /></radialGradient>
          <linearGradient id="hz-ground" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#7d8b33" /><stop offset=".18" stopColor="#4f6b2c" /><stop offset=".5" stopColor="#1e4227" /><stop offset="1" stopColor="#0d2614" /></linearGradient>
          <linearGradient id="hz-river" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#b9dcd2" stopOpacity=".75" /><stop offset="1" stopColor="#5e9a8c" stopOpacity=".45" /></linearGradient>
          <linearGradient id="hz-grain" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#ffe9a0" /><stop offset=".6" stopColor="#f0b43a" /><stop offset="1" stopColor="#c98612" /></linearGradient>
          <linearGradient id="hz-sheen" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stopColor="#fff3c4" stopOpacity="0" /><stop offset=".5" stopColor="#fff3c4" stopOpacity=".32" /><stop offset="1" stopColor="#fff3c4" stopOpacity="0" /></linearGradient>
          <pattern id="hz-tex" width="5" height="7" patternUnits="userSpaceOnUse">
            <path d="M1 7 V2 M3.5 7 V3.5" stroke="#d6b04a" strokeWidth=".7" opacity=".55" />
            <circle cx="1" cy="1.6" r=".7" fill="#f2c95a" opacity=".7" />
          </pattern>
          <linearGradient id="hz-texfade" x2="0" y2="1"><stop stopColor="#fff" stopOpacity=".9" /><stop offset="1" stopColor="#fff" stopOpacity="0" /></linearGradient>
          <mask id="hz-texmask"><rect x="0" y="118" width="1440" height="26" fill="url(#hz-texfade)" /></mask>
          <linearGradient id="hz-ray" x1="1" y1="0" x2="0" y2="1"><stop stopColor="#ffe7a3" stopOpacity=".45" /><stop offset="1" stopColor="#ffe7a3" stopOpacity="0" /></linearGradient>
          <linearGradient id="hz-pool" x2="0" y2="1"><stop stopColor="#fdf3d0" stopOpacity=".4" /><stop offset="1" stopColor="#9fc8be" stopOpacity=".12" /></linearGradient>
          <linearGradient id="hz-ink" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#33476a" /><stop offset=".45" stopColor="#141b28" /><stop offset="1" stopColor="#07090e" /></linearGradient>
          <linearGradient id="hz-egretg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#ffffff" /><stop offset=".7" stopColor="#f1f2ea" /><stop offset="1" stopColor="#d3d8cf" /></linearGradient>
          <pattern id="hz-check" width="2.4" height="2.4" patternUnits="userSpaceOnUse"><rect width="2.4" height="2.4" fill="#3f6e9e" /><path d="M0 .6 H2.4 M.6 0 V2.4" stroke="#2a4f78" strokeWidth=".7" /><path d="M0 1.8 H2.4" stroke="#9fc0de" strokeWidth=".25" /></pattern>
          <filter id="hz-soft" x="-20%" y="-50%" width="140%" height="200%"><feGaussianBlur stdDeviation="1.2" /></filter>
          <filter id="hz-blur3" x="-30%" y="-80%" width="160%" height="260%"><feGaussianBlur stdDeviation="3" /></filter>
        </defs>
        <rect width="1440" height="160" fill="url(#hz-sky)" />

        {/* Low sun, turning rays and its glow */}
        <circle className="hz-sun" cx="1160" cy="100" r="96" fill="url(#hz-sunglow)" />
        <g transform="translate(1160 100)"><g className="hz-rays" opacity=".12">
          {Array.from({ length: 16 }, (_, k) => <path key={k} d="M-2 -24 L0 -80 L2 -24 Z" fill="#f8c55a" transform={`rotate(${k * 22.5})`} />)}
        </g></g>
        <circle cx="1160" cy="102" r="15" fill="url(#hz-sundisc)" opacity=".85" />

        {/* Clouds drifting slowly, and a far flock in a loose V */}
        {[[22, 1, '140s', '-30s', .55], [40, 1.4, '190s', '-120s', .4], [14, .8, '160s', '-80s', .45]].map(([y, s, t, d, o], k) => (
          <g key={k} className="hz-cloud" style={{ '--t': t, '--d': d }}>
            <g transform={`translate(0 ${y}) scale(${s})`} fill="#ffffff" opacity={o} filter="url(#hz-soft)">
              <ellipse cx="40" cy="10" rx="40" ry="8" /><ellipse cx="26" cy="4" rx="18" ry="9" /><ellipse cx="54" cy="2" rx="16" ry="10" />
            </g>
          </g>
        ))}
        <g className="hz-flock"><g transform="translate(0 30)" stroke="#33413a" strokeWidth="1.1" fill="none" opacity=".55" strokeLinecap="round">
          {[[0, 0], [12, -5], [12, 5], [24, -10], [24, 10], [38, -3]].map(([x, y], k) => (
            <g key={k} transform={`translate(${x} ${y})`}><g className="hz-v" style={{ animationDelay: `${-k * 0.17}s` }}><path d="M-4 0 Q-2 -2.4 0 0 Q2 -2.4 4 0" /></g></g>
          ))}
        </g></g>

        {/* Far haze, then the village tree line */}
        <g fill="#8fae94" opacity=".35" filter="url(#hz-blur3)">
          {HZ_HAZE.map((t, i) => <ellipse key={i} cx={t.x} cy={112} rx={t.r * 1.5} ry={t.r * 0.6} />)}
        </g>
        <g>
          {HZ_TREES.map((t, i) => (
            <g key={i} transform={`translate(${t.x.toFixed(1)} ${t.y.toFixed(1)})`}>
              <path d={`M0 8 V${-t.r * 0.2}`} stroke="#3f3424" strokeWidth="1.6" opacity=".55" />
              <ellipse cx={-t.r * 0.45} cy={-t.r * 0.25} rx={t.r * 0.75} ry={t.r * 0.55} fill="#2f5d3e" opacity=".5" />
              <ellipse cx={t.r * 0.4} cy={-t.r * 0.3} rx={t.r * 0.7} ry={t.r * 0.6} fill="#3b6b48" opacity=".5" />
              <ellipse cx={0} cy={-t.r * 0.62} rx={t.r * 0.6} ry={t.r * 0.5} fill="#4c7d55" opacity=".5" />
              <ellipse cx={t.r * 0.35} cy={-t.r * 0.8} rx={t.r * 0.32} ry={t.r * 0.22} fill="#d9c27a" opacity=".28" />
            </g>
          ))}
          <rect x="0" y="113" width="1440" height="8" fill="#2c5a3d" opacity=".38" />
        </g>

        {/* Village: two chala huts with smoke, haystacks, palms */}
        <g>
          {[[236, 1], [740, .85]].map(([x, s], k) => (
            <g key={k} transform={`translate(${x} 118) scale(${s})`}>
              <path d="M2 0 V-15 H34 V0 Z" fill="#7a5634" opacity=".85" />
              <path d="M14 0 V-9 H21 V0 Z" fill="#3b2a1a" opacity=".8" />
              <path d="M-6 -14 Q18 -34 42 -14 Q18 -22 -6 -14 Z" fill="#a8823e" />
              <path d="M-6 -14 Q18 -30 42 -14" stroke="#7a5a2a" strokeWidth=".8" fill="none" />
              <circle className="hz-smoke" cx="30" cy="-24" r="3.2" fill="#dfe4da" style={{ animationDelay: `${-k * 2}s` }} />
              <circle className="hz-smoke" cx="30" cy="-24" r="2.6" fill="#dfe4da" style={{ animationDelay: `${-3 - k * 2}s` }} />
            </g>
          ))}
          {[[200, 1], [288, .8], [790, .9]].map(([x, s], k) => (
            <g key={k} transform={`translate(${x} 119) scale(${s})`}>
              <path d="M-10 0 Q-9 -12 0 -18 Q9 -12 10 0 Z" fill="#c99a3e" />
              <path d="M-6 -6 Q0 -10 6 -6 M-8 -2 Q0 -6 8 -2" stroke="#9c7426" strokeWidth=".7" fill="none" />
              <path d="M0 -18 V-24" stroke="#5a4024" strokeWidth="1.2" />
            </g>
          ))}
          <HzPalm x={312} top={66} s={1.1} d={0} />
          <HzPalm x={334} top={78} s={.9} d={-1.6} />
          <HzPalm x={706} top={72} s={1} d={-0.8} />
          <HzPalm x={1012} top={64} s={1.15} d={-2.4} />
          <HzPalm x={1290} top={76} s={.95} d={-1.2} />
        </g>

        {/* River with ripples, sun glints and a nouka under sail, its boatman poling */}
        <path d="M30 119 Q220 112 470 118 Q700 124 980 117 L980 124 Q700 130 470 125 Q220 119 30 125 Z" fill="url(#hz-river)" />
        <path className="hz-ripple" d="M60 121 Q240 116 460 121 Q700 126 960 120" fill="none" stroke="#fff" strokeOpacity=".7" strokeWidth=".9" />
        {[880, 905, 930, 955].map((x, k) => <path key={x} className="hz-glint" d={`M${x} 121 h10`} stroke="#ffe7a8" strokeWidth="1.2" strokeLinecap="round" style={{ animationDelay: `${-k * 0.6}s` }} />)}
        <g className="hz-boat"><g className="hz-bob">
          <path d="M70 121 Q94 128 124 121 Q108 117 86 117 Z" fill="#3b2a1a" />
          <path d="M84 117 Q96 108 108 117 Z" fill="#7a5a3a" opacity=".9" />
          <path d="M112 118 V88" stroke="#4a3b28" strokeWidth="1.1" />
          <path d="M112 89 L128 93 L126 113 L112 115 Z" fill="#e7d3a6" />
          <path d="M112 97 L127 100 M112 105 L126.5 107" stroke="#c9a96a" strokeWidth=".7" />
          <g transform="translate(78 117)">
            <g className="hz-pole"><path d="M0 -12 L-12 10" stroke="#6b5233" strokeWidth=".9" /></g>
            <g className="hz-j hz-push">
              <path d="M-1.2 -7 L-1.7 0 M1.1 -7 L1.6 0" stroke={HZ_SKIN_DARK} strokeWidth="1.3" strokeLinecap="round" />
              <path d="M-2.7 -11.6 L2.7 -11.6 L3.2 -6 L-3.2 -6 Z" fill="url(#hz-check)" />
              <path d="M-2.4 -18.6 C-2.8 -16 -2.8 -14 -2.6 -11.6 L2.6 -11.6 C2.8 -14 2.6 -16.6 2.2 -18.6 C.8 -19.2 -1 -19.2 -2.4 -18.6 Z" fill={HZ_SKIN} />
              <path d="M.4 -17.6 C1.4 -16 1.4 -14 1 -12.4" stroke={HZ_SKIN_DARK} strokeWidth=".5" fill="none" />
              <circle cx=".2" cy="-21" r="2.05" fill={HZ_SKIN} />
              <path d="M-1.9 -21.8 C-1.6 -23.6 2 -23.6 2.2 -21.8 Z" fill="#b8352c" />
              <path d="M-1.9 -21.6 L-3.4 -20.6" stroke="#b8352c" strokeWidth=".6" />
              <path d="M2 -18 L1.2 -14.4 L-.6 -12.6 M-2 -17.8 L-3 -14.8 L-1.4 -13.2" stroke={HZ_SKIN} strokeWidth="1.1" fill="none" strokeLinecap="round" strokeLinejoin="round" />
            </g>
          </g>
        </g></g>

        {/* Ground and its bunds */}
        <path d="M0 126 Q180 118 360 124 T720 121 T1080 125 T1440 119 L1440 160 L0 160 Z" fill="url(#hz-ground)" />
        <path d="M0 131 Q300 125 620 130 T1440 127" stroke="#4d7a4d" strokeWidth="1.2" fill="none" opacity=".5" />
        <rect x="0" y="118" width="1440" height="26" fill="url(#hz-tex)" mask="url(#hz-texmask)" />
        <g stroke="#c9d58f" strokeWidth=".7" fill="none" opacity=".13">
          {[-520, -260, 0, 260, 520, 780, 1040, 1300, 1560, 1820].map((x) => <path key={x} d={`M${720 + (x - 720) * 0.18} 124 L${x} 160`} />)}
        </g>
        {HZ_POOLS.map(([x, y, w], k) => (
          <g key={k}>
            <ellipse cx={x} cy={y} rx={w} ry="2.6" fill="url(#hz-pool)" />
            <path className="hz-glint" d={`M${x - w * 0.4} ${y} h${w * 0.25}`} stroke="#fff6d6" strokeWidth=".9" strokeLinecap="round" style={{ animationDelay: `${-k * 0.7}s` }} />
          </g>
        ))}
        <g style={{ mixBlendMode: 'screen' }} className="hz-sun">
          {[[-120, 30], [-260, 22], [-420, 26], [-600, 18]].map(([dx, w], k) => <path key={k} d={`M1160 100 L${1160 + dx - w} 160 L${1160 + dx + w} 160 Z`} fill="url(#hz-ray)" />)}
        </g>

        {/* Back row of paddy */}
        <g className="hz-rise" style={{ '--rd': '.1s' }}><g className="hz-gust" style={{ '--k': 0.45 }}>{HZ_ROWS[0].map((p, i) => <HzPlant key={i} p={p} />)}</g></g>

        {/* Great egrets wading in the field, each striking at fish on its own time */}
        <HzEgret x={560} y={131} s={1} d="0s" />
        <HzEgret x={614} y={133} s={.82} d="-4.1s" />
        <HzEgret x={1222} y={130} s={.9} d="-6.7s" />

        {/* A farmer walking the bund home with a paddy sheaf on his head */}
        <HzFarmer />

        {/* Middle row, the sunlit sheen passing over the field, then the front row */}
        <g className="hz-rise" style={{ '--rd': '.3s' }}><g className="hz-gust" style={{ '--k': 0.75 }}>{HZ_ROWS[1].map((p, i) => <HzPlant key={i} p={p} />)}</g></g>
        <rect className="hz-sheen" x="0" y="88" width="320" height="72" fill="url(#hz-sheen)" style={{ mixBlendMode: 'screen' }} />
        <HzHarvester x={1104} y={143} s={1.7} />
        <g transform="translate(1080 147)">
          {[[0, 0, -8], [5, .6, 6], [2.4, -1.6, -2]].map(([dx, dy, a], k) => (
            <g key={k} transform={`translate(${dx} ${dy}) rotate(${a}) scale(.6)`}><HzSheaf /></g>
          ))}
        </g>
        <g className="hz-rise" style={{ '--rd': '.5s' }}><g className="hz-gust" style={{ '--k': 1 }}>{HZ_ROWS[2].filter((p) => Math.abs(p.x - 470) > 14).map((p, i) => <HzPlant key={i} p={p} />)}</g></g>
        <g className="hz-rise" style={{ '--rd': '.7s' }}><g className="hz-gust" style={{ '--k': 1.4 }}>{HZ_NEAR.map((p, i) => <HzPlant key={i} p={p} />)}</g></g>

        {/* The bund post with a perched doyel: tail cocked, flicking it now and then */}
        <path d="M470 150 L470 116" stroke="#4a3a28" strokeWidth="3" strokeLinecap="round" />
        <g transform="translate(470 116) scale(1.7)">
          <g className="hz-perch">
            <g className="hz-tail"><path d="M-2 -3 L-6 -16 L-3.6 -16.4 L0 -4 Z" fill="url(#hz-ink)" /><path d="M-5.8 -15.6 L-2.2 -4.4" stroke="#fff7e6" strokeWidth=".6" /></g>
            <path d="M-3 -2 C-4 -8 0 -12 3 -11 C5 -8 4 -3 1 0 Z" fill="url(#hz-ink)" />
            <path d="M-1.4 -1 C-1.6 -4 1 -6 3.4 -6 C3.6 -3 2.4 -1 0.6 0 Z" fill="#f6f1e6" />
            <path d="M-2.4 -8 C-1.6 -6.6 -1.4 -5.4 -1.6 -4" stroke="#fff7e6" strokeWidth="1.1" strokeLinecap="round" fill="none" />
            <path d="M-2.2 -9.6 C-1 -10.4 .8 -10.6 2 -10.2" stroke="#5f7aa3" strokeWidth=".35" fill="none" opacity=".7" />
            <path d="M-.6 0 L-1 1 M-1.8 1.1 L.2 1.1 M1 0 L1.2 1 M.2 1.2 L2.2 1.2" stroke="#2c2c2c" strokeWidth=".4" strokeLinecap="round" />
            <g transform="translate(2.4 -10.6)"><g className="hz-j hz-look">
              <circle cx=".6" cy="-1.4" r="2.25" fill="url(#hz-ink)" />
              <circle cx="1.5" cy="-1.8" r=".5" fill="#2a2418" /><circle cx="1.65" cy="-1.95" r=".17" fill="#fff" />
              <path d="M2.4 -2 L5.6 -1.4 L2.4 -.7 Z" fill="#191713" />
            </g></g>
          </g>
        </g>

        {/* Pollen and motes rising in the low light */}
        {HZ_MOTES.map((m, i) => <circle key={i} className="hz-mote" cx={m.x.toFixed(1)} cy={m.y.toFixed(1)} r={i % 3 ? 1 : 1.5} fill="#ffe39a" style={{ '--t': `${m.t}s`, '--d': `${m.d}s` }} />)}

        {/* A dragonfly darting and hovering over the paddy */}
        <g className="hz-dfly"><g>
          <path d="M0 0 L14 0" stroke="#1f6e7a" strokeWidth="1.4" strokeLinecap="round" />
          <circle cx="15" cy="0" r="1.5" fill="#1f6e7a" />
          <g className="hz-dwing" fill="#d8f1f5" opacity=".75"><ellipse cx="10" cy="-3" rx="6" ry="1.6" /><ellipse cx="10" cy="3" rx="6" ry="1.6" /></g>
        </g></g>

        {/* Two doyel crossing on their own schedules */}
        <HzDoyel y={44} s={1.7} t="34s" d="-6s" />
        <HzDoyel y={66} s={1.25} t="47s" d="-27s" />
      </svg>
    </div>
  );
}

/**
 * Delicate watercolor-wash + ink-line botanical sprig for section & card corners.
 */
export function BotanicalSprig({ className = '', tone = 'green' }) {
  const stroke = tone === 'gold' ? '#a66b12' : tone === 'teal' ? '#1f6a6f' : '#215a36';
  const wash = tone === 'gold' ? '#f6d58e' : tone === 'teal' ? '#9ee5dc' : '#a7e3bd';
  return (
    <svg viewBox="0 0 180 140" className={`pointer-events-none select-none ${className}`} aria-hidden="true">
      <g opacity="0.32">
        <ellipse cx="118" cy="48" rx="34" ry="18" transform="rotate(-24 118 48)" fill={wash} />
        <ellipse cx="78" cy="76" rx="28" ry="14" transform="rotate(18 78 76)" fill={wash} />
        <circle cx="136" cy="88" r="14" fill="#f7b29c" opacity="0.55" />
      </g>
      <g fill="none" stroke={stroke} strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" opacity="0.65">
        <path d="M16 124 Q68 88 148 26" />
        <path d="M62 94 Q42 74 52 54 Q74 62 62 94 Z" />
        <path d="M92 70 Q114 48 134 58 Q122 80 92 70 Z" />
        <path d="M116 52 Q110 28 128 18 Q138 38 116 52 Z" />
        <circle cx="148" cy="26" r="3" fill={stroke} />
        <circle cx="156" cy="34" r="2.2" fill="#e8593a" stroke="none" />
      </g>
    </svg>
  );
}

/**
 * Original Hat-Bazar / Rural Pavilion ink-line vignette with hanging brass scale & produce sacks.
 */
export function HatBazarShedArt({ className = '' }) {
  return (
    <svg viewBox="0 0 280 130" className={`pointer-events-none select-none ${className}`} aria-hidden="true">
      <defs>
        <radialGradient id="ag-haat-glow" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#fde68a" stopOpacity="0.45" />
          <stop offset="100%" stopColor="#fde68a" stopOpacity="0" />
        </radialGradient>
      </defs>
      <ellipse cx="140" cy="74" rx="115" ry="48" fill="url(#ag-haat-glow)" />
      <g fill="none" stroke="#1b472d" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round">
        {/* Ground line */}
        <path d="M16 112 Q140 109 264 112" opacity="0.55" />
        {/* Bamboo & tin chala roof */}
        <path d="M44 48 L72 24 L208 24 L238 48 Z" fill="#d9eadc" fillOpacity="0.45" />
        <path d="M72 24 L98 48 M112 24 L132 48 M152 24 L172 48" opacity="0.45" />
        {/* Timber posts */}
        <path d="M62 48 L62 111 M104 48 L104 111 M178 48 L178 111 M218 48 L218 111" />
        {/* Hanging brass balance scale */}
        <path d="M140 48 L140 60 M120 64 Q140 58 160 64" stroke="#a66b12" strokeWidth="1.8" />
        <path d="M120 64 L112 82 M120 64 L128 82 M110 82 Q120 88 130 82 Z" stroke="#a66b12" />
        <path d="M160 64 L152 82 M160 64 L168 82 M150 82 Q160 88 170 82 Z" stroke="#a66b12" />
        {/* Produce sacks */}
        <path d="M72 111 Q68 92 78 86 L92 86 Q100 92 98 111 Z" fill="#f5e6c8" fillOpacity="0.7" />
        <path d="M78 86 L74 80 M92 86 L96 80" />
        <path d="M184 111 Q180 94 190 88 L204 88 Q212 94 210 111 Z" fill="#f5e6c8" fillOpacity="0.7" />
        <circle cx="194" cy="87" r="3" fill="#e8593a" stroke="none" />
        <circle cx="201" cy="87" r="3" fill="#22863a" stroke="none" />
      </g>
    </svg>
  );
}

/**
 * Interactive 3-Stage Botanical Crop Lifecycle Strip for Farmer Dashboard:
 * Before Sowing (Soil & Seed) -> While It Grows (Leaf & Sun) -> Harvest & Market (Sheaf & Scale).
 */
export function SeasonCycleBotanical() {
  const { T } = useStore();
  const stages = [
    {
      id: 'pre',
      step: '01',
      to: '/farmer/plan',
      badge: T('রোপণের আগে', 'Before sowing'),
      title: T('মাটি, বীজ ও তারিখ বাছাই', 'Soil, seed & sowing date'),
      desc: T('২৫ মৌসুমের আবহাওয়া ও মাটি দেখে সেরা ফসল ও রোপণের সপ্তাহ ঠিক করুন।', 'Pick the right crop and sowing week from 25 seasons of weather and soil.'),
      tone: 'from-emerald-50/90 to-paddy-50/70 border-emerald-200/80',
      svg: (
        <svg viewBox="0 0 88 76" className="h-16 w-20 shrink-0" aria-hidden="true">
          <path d="M8 46 Q44 42 80 46" fill="none" stroke="#8c5a2b" strokeWidth="1.6" strokeDasharray="3 3" />
          <path d="M44 46 L44 22" fill="none" stroke="#166534" strokeWidth="2" strokeLinecap="round" />
          <path d="M44 30 Q30 24 28 16 Q38 14 44 30 Z" fill="#86efac" stroke="#166534" strokeWidth="1.4" />
          <path d="M44 26 Q58 20 60 12 Q50 10 44 26 Z" fill="#4ade80" stroke="#166534" strokeWidth="1.4" />
          <path d="M44 46 Q34 56 26 62 M44 46 Q46 58 44 66 M44 46 Q56 56 62 62" fill="none" stroke="#9a6434" strokeWidth="1.5" strokeLinecap="round" />
          <circle cx="24" cy="63" r="4.5" fill="#fde68a" stroke="#9a6434" strokeWidth="1.3" />
          <circle cx="44" cy="67" r="5" fill="#fde68a" stroke="#9a6434" strokeWidth="1.3" />
          <circle cx="63" cy="63" r="4.5" fill="#fde68a" stroke="#9a6434" strokeWidth="1.3" />
        </svg>
      ),
    },
    {
      id: 'grow',
      step: '02',
      to: '/farmer/doctor',
      badge: T('ফসল বাড়ার সময়', 'Mid-season'),
      title: T('সেচ, তাপ সতর্কতা ও পাতার ডাক্তার', 'Irrigation, heat watch & leaf scan'),
      desc: T('১৬ দিনের সেচ সূচি, পাতার রোগ শনাক্তকরণ ও ৩ডি মাঠের অবস্থা দেখুন।', 'Follow the 16-day irrigation schedule, scan leaf spots, and inspect your 3D plot.'),
      tone: 'from-sky-50/90 to-emerald-50/60 border-sky-200/80',
      svg: (
        <svg viewBox="0 0 88 76" className="h-16 w-20 shrink-0" aria-hidden="true">
          <circle cx="66" cy="18" r="8" fill="#fcd34d" opacity="0.85" />
          <path d="M18 58 Q40 22 66 28 Q56 58 18 58 Z" fill="#bbf7d0" stroke="#15803d" strokeWidth="1.6" />
          <path d="M18 58 Q42 42 62 30" fill="none" stroke="#15803d" strokeWidth="1.4" />
          <rect x="33" y="34" width="22" height="18" rx="3" fill="none" stroke="#e8593a" strokeWidth="1.5" strokeDasharray="4 2" />
          <circle cx="44" cy="43" r="3" fill="#e8593a" opacity="0.8" />
          <path d="M22 20 Q20 27 24 28 Q28 27 26 20 Z" fill="#60a5fa" />
        </svg>
      ),
    },
    {
      id: 'sell',
      step: '03',
      to: '/farmer/hatbazar',
      badge: T('ফসল তোলা ও বাজার', 'Harvest & market'),
      title: T('দৈনিক হাট-বাজার, হিমাগার ও বিক্রি', 'Hat-Bazar prices, storage & sale'),
      desc: T('ফসল শুকানোর সময়, আজকের হাটের দর, যৌথ ট্রাক ও সরাসরি ক্রেতার অর্ডার।', 'Check grain drying, live Hat-Bazar prices, pooled trucks, and direct buyers.'),
      tone: 'from-amber-50/90 to-orange-50/60 border-amber-200/80',
      svg: (
        <svg viewBox="0 0 88 76" className="h-16 w-20 shrink-0" aria-hidden="true">
          <path d="M14 62 L74 62" stroke="#92400e" strokeWidth="1.5" strokeLinecap="round" />
          {/* Golden sheaf */}
          <path d="M26 62 Q24 40 18 24 M30 62 Q30 38 30 20 M34 62 Q36 40 42 24" fill="none" stroke="#d97706" strokeWidth="1.8" strokeLinecap="round" />
          <path d="M23 48 L37 48" stroke="#92400e" strokeWidth="2.4" strokeLinecap="round" />
          {/* Scale */}
          <path d="M58 22 L58 62 M46 28 L70 28" stroke="#166534" strokeWidth="1.6" strokeLinecap="round" />
          <path d="M46 28 L41 42 L51 42 Z M70 28 L65 42 L75 42 Z" fill="#fde68a" fillOpacity="0.65" stroke="#166534" strokeWidth="1.2" />
        </svg>
      ),
    },
  ];

  return (
    <section aria-label={T('মৌসুমের তিন ধাপ', 'Three stages of the season')} className="grid gap-3 md:grid-cols-3">
      {stages.map((st) => (
        <Link
          key={st.id}
          to={st.to}
          className={`group relative flex items-center gap-3.5 overflow-hidden rounded-2xl border bg-gradient-to-br p-4 shadow-xs transition-all duration-300 hover:-translate-y-0.5 hover:shadow-md ${st.tone}`}
        >
          {st.svg}
          <div className="min-w-0 flex-1">
            <div className="flex items-center justify-between gap-2">
              <span className="font-mono text-[10.5px] font-bold uppercase tracking-wider text-primary-800">
                {st.step} · {st.badge}
              </span>
              <ArrowRight size={14} className="shrink-0 text-primary-700 transition-transform group-hover:translate-x-0.5" />
            </div>
            <h3 className="mt-1 text-[15px] font-bold leading-snug text-ink">{st.title}</h3>
            <p className="mt-0.5 line-clamp-2 text-[12.5px] leading-5 text-muted">{st.desc}</p>
          </div>
        </Link>
      ))}
    </section>
  );
}

/**
 * Role-specific botanical & craft emblem for Supply portals (Cold Store, Truck Driver, Bank).
 */
export function SupplyCraftVignette({ role, className = '' }) {
  if (role === 'driver') {
    return (
      <svg viewBox="0 0 180 64" className={`pointer-events-none select-none ${className}`} aria-hidden="true">
        <path d="M6 54 Q90 48 174 54" fill="none" stroke="#166534" strokeWidth="1.4" opacity="0.35" />
        <g fill="none" stroke="#155e75" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" opacity="0.75">
          <rect x="38" y="20" width="58" height="26" rx="4" fill="#e0f2fe" fillOpacity="0.6" />
          <path d="M96 28 L116 28 L124 38 L124 46 L96 46 Z" fill="#bae6fd" fillOpacity="0.6" />
          <circle cx="56" cy="48" r="6" fill="#0f291c" />
          <circle cx="110" cy="48" r="6" fill="#0f291c" />
          <path d="M16 32 L32 32 M10 40 L28 40" stroke="#2f8a8f" strokeDasharray="3 3" />
        </g>
      </svg>
    );
  }
  if (role === 'bank') {
    return (
      <svg viewBox="0 0 180 64" className={`pointer-events-none select-none ${className}`} aria-hidden="true">
        <g fill="none" stroke="#854d0e" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" opacity="0.78">
          <path d="M44 26 L90 10 L136 26 Z" fill="#fef3c7" fillOpacity="0.7" />
          <path d="M56 26 L56 48 M78 26 L78 48 M102 26 L102 48 M124 26 L124 48" />
          <path d="M40 50 L140 50 M36 55 L144 55" />
          <circle cx="144" cy="24" r="10" fill="#dcfce7" stroke="#166534" />
          <path d="M140 24 L143 27 L149 20" stroke="#166534" />
        </g>
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 180 64" className={`pointer-events-none select-none ${className}`} aria-hidden="true">
      <g fill="none" stroke="#166534" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" opacity="0.75">
        <path d="M44 52 L44 26 Q90 8 136 26 L136 52 Z" fill="#dcfce7" fillOpacity="0.55" />
        <path d="M70 52 L70 32 L110 32 L110 52" />
        <path d="M90 16 L90 28 M84 22 L96 22 M86 18 L94 26 M94 18 L86 26" stroke="#0284c7" />
      </g>
    </svg>
  );
}
