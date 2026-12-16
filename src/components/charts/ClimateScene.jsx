// The picture beside "The weather is not what it used to be": drought on one side, flood on the other, in the
// Bangladesh's paddy and palms, as an original animated illustration: a rain curtain and ripples over the flooded
// half, a pulsing sun and heat shimmer over the cracked half, storm clouds drifting, birds crossing, the crop swaying,
// the two weathers blended softly across the middle. The pointer
// moves the layers a little (parallax). It is decoration: the numbers beside it come from the data, not from this.
// Everything holds still under "reduced motion".
// 16 Dec 2026: the split follows the data. Given `rain` (one Rabi season's NASA POWER rain and the 25-season range),
// the line between the two weathers slides: a wet season widens the flood, a dry one the drought, and a chip names
// the season and its rain. People in it: a farmer under an umbrella in the downpour, a woman carrying water across
// the cracked field, a heron fishing in the flood, a boat where the paddy should be, a dead tree on the dry side.
import { useEffect, useRef, useState } from 'react';
import { useStore } from '../../store';
import { hash } from '../../engine/motion';

const W = 800, H = 450, HZ = 250;
const f1 = (n) => n.toFixed(1);

const CSS = `
.cs-root{--px:0;--py:0}
.cs-par{transition:transform .25s ease-out}
@keyframes cs-rain{from{transform:translate(0,-80px)}to{transform:translate(-38px,480px)}}
@keyframes cs-drift{from{transform:translateX(-30px)}to{transform:translateX(30px)}}
@keyframes cs-pulse{0%,100%{opacity:.5}50%{opacity:.95}}
@keyframes cs-sway{0%,100%{transform:rotate(-2.5deg)}50%{transform:rotate(3.2deg)}}
@keyframes cs-ripple{0%{transform:scale(.3);opacity:.65}100%{transform:scale(1.5);opacity:0}}
@keyframes cs-shimmer{0%{transform:translateX(-16px);opacity:0}50%{opacity:.55}100%{transform:translateX(16px);opacity:0}}
@keyframes cs-enter{from{clip-path:inset(0 0 0 100%);transform:scale(1.07)}to{clip-path:inset(0 0 0 0);transform:scale(1)}}
@keyframes cs-kb{from{transform:scale(1)}to{transform:scale(1.07) translate(-1.5%,-1%)}}
@keyframes cs-fly{from{transform:translateX(0)}to{transform:translateX(900px)}}
@keyframes cs-cap{from{opacity:0;transform:translateY(8px)}to{opacity:1;transform:none}}
@keyframes cs-flash{0%,92%,100%{opacity:0}94%{opacity:.35}96%{opacity:0}98%{opacity:.2}}
.cs-sway{transform-box:fill-box;transform-origin:50% 100%;animation:cs-sway 3.4s ease-in-out infinite}
.cs-ripple{transform-box:fill-box;transform-origin:center;animation:cs-ripple 3.2s ease-out infinite}
.cs-split{transition:transform 1.5s cubic-bezier(.65,0,.25,1)}
@keyframes cs-bob{0%,100%{transform:translateY(0)}50%{transform:translateY(-2px)}}
@keyframes cs-heron{0%,55%,100%{transform:rotate(0)}65%,80%{transform:rotate(38deg)}}
@keyframes cs-rock{0%,100%{transform:rotate(-3deg) translateY(0)}50%{transform:rotate(3deg) translateY(2px)}}
@keyframes cs-walk{from{transform:translateX(0)}to{transform:translateX(120px)}}
@keyframes cs-step{from{transform:rotate(-16deg)}to{transform:rotate(16deg)}}
@keyframes cs-splash{0%{transform:translateY(0) scale(.4);opacity:0}30%{opacity:.9}100%{transform:translateY(-8px) scale(1.2);opacity:0}}
@keyframes cs-chip{from{opacity:0;transform:translateY(-4px)}to{opacity:1;transform:none}}
.cs-anim{transform-box:fill-box}
@media (prefers-reduced-motion:reduce){.cs-root *{animation:none!important;transition:none!important}}
`;

// ---------- weather layers shared by every scene ----------

function Rain({ id, n = 70 }) {
  return (
    <g mask={`url(#wet${id})`} stroke="#dbe8f6" strokeLinecap="round" opacity=".75">
      {Array.from({ length: n }, (_, i) => {
        const x = 330 + hash(i * 3.1) * 530, len = 14 + hash(i * 7.3) * 16;
        return <line key={i} x1={f1(x)} y1="0" x2={f1(x - 5)} y2={f1(len)} strokeWidth={f1(0.8 + hash(i * 5.1) * 0.9)} style={{ animation: `cs-rain ${f1(0.55 + hash(i * 9.7) * 0.5)}s linear ${f1(-hash(i * 2.3) * 1.5)}s infinite` }} />;
      })}
    </g>
  );
}

function Shimmer({ id }) {
  return (
    <g mask={`url(#dry${id})`} fill="none" stroke="#fff6d8" strokeWidth="1.6" strokeLinecap="round">
      {[0, 1, 2, 3, 4].map((i) => <path key={i} d={`M${40 + i * 70} ${HZ + 10 + i * 9}q30 -6 60 0t60 0`} style={{ animation: `cs-shimmer ${f1(2.4 + i * 0.5)}s ease-in-out ${f1(-i * 0.7)}s infinite` }} />)}
    </g>
  );
}

function Ripples({ id }) {
  return (
    <g mask={`url(#wet${id})`} fill="none" stroke="#e6f0f6" strokeWidth="1.2">
      {Array.from({ length: 12 }, (_, i) => {
        const y = HZ + 22 + hash(i * 4.4) * 160, x = 440 + hash(i * 6.1) * 350, rx = 10 + (y - HZ) * 0.12;
        return <ellipse key={i} className="cs-ripple" cx={f1(x)} cy={f1(y)} rx={f1(rx)} ry={f1(rx * 0.28)} style={{ animationDelay: `${f1(-hash(i * 8.8) * 3.2)}s` }} />;
      })}
    </g>
  );
}

function Sun({ cx = 120, cy = 92 }) {
  return (
    <g>
      <g opacity=".22" fill="#fff4c8" style={{ animation: 'cs-pulse 6s ease-in-out infinite' }}>
        {[-58, -40, -22, -4, 14].map((a) => <path key={a} d={`M${cx} ${cy}L${f1(cx + 420 * Math.cos((a + 70) * Math.PI / 180) - 14)} ${f1(cy + 420 * Math.sin((a + 70) * Math.PI / 180))}h28Z`} />)}
      </g>
      <circle cx={cx} cy={cy} r="64" fill="#ffd77a" opacity=".22" style={{ animation: 'cs-pulse 5s ease-in-out infinite' }} />
      <circle cx={cx} cy={cy} r="34" fill="#ffe7a0" opacity=".5" style={{ animation: 'cs-pulse 5s ease-in-out -1.6s infinite' }} />
      <circle cx={cx} cy={cy} r="17" fill="#fffbe8" />
    </g>
  );
}

function Storm({ id }) {
  return (
    <g style={{ animation: 'cs-drift 16s ease-in-out infinite alternate' }}>
      <g filter={`url(#soft${id})`}>
        <path d="M330 -20H900V92c-40 26-80 4-120 18-40 14-70-8-110 6-40 12-80-6-120 10-34 12-60-2-90 4-20-30-20-60 0-78Z" fill={`url(#storm${id})`} />
        <path d="M430 36c50-22 90 2 140-10 50-12 100 12 150-2 50-12 90 6 140 0V120c-50 14-90-6-140 6-50 12-100-8-150 6-50 12-80-8-120 2-30-14-40-30-20-8Z" fill="#6f7b90" opacity=".75" />
      </g>
      <g fill="#fff" style={{ animation: 'cs-flash 7s linear infinite' }}><path d="M560 20H820V130H560Z" opacity=".5" /><path d="M650 60l-12 34h10l-10 30 26-40h-11l9-24Z" opacity="1" /></g>
    </g>
  );
}

function Birds() {
  return (
    <g fill="none" stroke="#33404a" strokeWidth="1.6" strokeLinecap="round" opacity=".7">
      {[0, 1, 2, 3, 4].map((i) => (
        <path key={i} d={`M${-20 - i * 18} ${70 + (i % 2) * 10 + i * 4}q5 -5 10 0q5 -5 10 0`} style={{ animation: `cs-fly ${22 + i}s linear ${-i * 3}s infinite` }} />
      ))}
    </g>
  );
}

// ---------- people and animals ----------

// A farmer standing ankle-deep in the flood under a black umbrella: lungi folded up to the knee, a gamcha over the
// shoulder, the umbrella held close with a bent arm, its ribs and scalloped rim dripping, swaying in the wind.
function UmbrellaFarmer({ x, y }) {
  const sk = '#8a5a3a', skD = '#6e4428';
  return (
    <g transform={`translate(${x} ${y}) scale(1.18)`}>
      {[0, 1].map((i) => <ellipse key={i} className="cs-ripple" cx="0" cy="60" rx="20" ry="4" fill="none" stroke="#e6f0f6" strokeWidth="1" style={{ animationDelay: `${-i * 1.6}s` }} />)}
      <g className="cs-anim" style={{ animation: 'cs-bob 3s ease-in-out infinite' }}>
        {/* legs in the water */}
        <path d="M-4 44 L-5 58 M4 44 L5 58" stroke={sk} strokeWidth="4.2" strokeLinecap="round" />
        <path d="M-9 59 H9" stroke="#7fa7b8" strokeWidth="3" opacity=".7" />
        {/* lungi folded to the knee, with checks */}
        <path d="M-10 30 L10 30 L11 45 Q0 48 -11 45 Z" fill="#2f5f8a" />
        <path d="M-10.5 36 H10.5 M-11 41 H11 M-3 30 L-3.4 46 M4 30 L4.4 46" stroke="#fff" strokeOpacity=".18" strokeWidth=".9" />
        <path d="M-11 45 Q0 48 11 45" fill="none" stroke="#1d3f60" strokeWidth="1.4" />
        {/* shirt, wet and darker at the hem */}
        <path d="M-10 12 Q-10 7 -5 6.5 L5 6.5 Q10 7 10 12 L11 31 L-11 31 Z" fill="#ece5d2" />
        <path d="M1 7 L5 6.5 Q10 7 10 12 L11 31 L3 31 Z" fill="#000" opacity=".1" />
        <path d="M-11 27 H11 V31 H-11 Z" fill="#9fb2bd" opacity=".35" />
        {/* gamcha over the left shoulder */}
        <path d="M-9 8 Q-3 18 4 31 L1 32 Q-6 20 -11 11 Z" fill="#c23b36" /><path d="M-8 10 Q-3 19 2 29" fill="none" stroke="#fff" strokeOpacity=".5" strokeWidth=".7" strokeDasharray="2 1.5" />
        {/* free arm hanging, hand by the thigh */}
        <path d="M-9.5 10 Q-14 18 -13 28" fill="none" stroke="#ece5d2" strokeWidth="5.6" strokeLinecap="round" /><path d="M-13 26 L-13.4 33" stroke={sk} strokeWidth="3.6" strokeLinecap="round" /><circle cx="-13.4" cy="34" r="2.4" fill={sk} />
        {/* head in three-quarter view */}
        <rect x="-2.4" y="3" width="4.8" height="5" fill={skD} />
        <ellipse cx="0" cy="-2" rx="6.2" ry="7" fill={sk} /><ellipse cx="-5.6" cy="-1" rx="1.4" ry="2" fill={sk} />
        <path d="M-6.4 -2.6 Q-6.8 -10 0 -9.6 Q6.6 -10 6.2 -3.4 Q4 -6.4 0 -6 Q-3.6 -6 -6.4 -2.6 Z" fill="#1f1a17" />
        <ellipse cx="2.4" cy="-2.2" rx=".8" ry="1" fill="#1b1410" /><path d="M5.6 -1 q1.4 1.2 .2 2.2" fill="none" stroke={skD} strokeWidth=".8" /><path d="M1 2.6 q2 1 3.6 -.2" fill="none" stroke="#4a2a1c" strokeWidth=".8" />
        {/* umbrella, swaying, held with a bent arm */}
        <g className="cs-anim" style={{ animation: 'cs-sway 4.2s ease-in-out infinite', transformOrigin: '50% 100%' }}>
          <path d="M6 -34 V20" stroke="#2a2a2a" strokeWidth="1.3" />
          <path d="M6 20 q0 4 -3 4" fill="none" stroke="#6b4a2c" strokeWidth="1.8" strokeLinecap="round" />
          <path d="M-26 -22 Q6 -56 38 -22 Q32 -26 27 -22 Q22 -27 16.5 -22 Q11 -27 6 -22 Q1 -27 -4.5 -22 Q-10 -27 -15 -22 Q-20 -26 -26 -22 Z" fill="#20262e" />
          <path d="M6 -48 L-15 -22 M6 -48 L-4.5 -22 M6 -48 L16.5 -22 M6 -48 L27 -22" stroke="#3a434e" strokeWidth=".8" />
          <path d="M-18 -30 Q6 -52 30 -30" fill="none" stroke="#fff" strokeOpacity=".16" strokeWidth="2.2" />
          <circle cx="6" cy="-49" r="1.4" fill="#2a2a2a" />
          {[-26, -15, -4.5, 6, 16.5, 27, 38].map((dx, i) => <path key={i} className="cs-anim" d={`M${dx} -21 l-.6 3`} stroke="#dbe8f6" strokeWidth="1.2" strokeLinecap="round" style={{ animation: `cs-rain ${0.9 + (i % 3) * .2}s linear ${-i * .3}s infinite` }} />)}
          {[-16, 0, 14, 28].map((dx, i) => <circle key={i} className="cs-anim" cx={dx} cy={-40 + Math.abs(dx - 6) * .45} r="1.6" fill="#e6f0f8" style={{ animation: `cs-splash .7s ease-out ${-i * .17}s infinite` }} />)}
        </g>
        <path d="M9 11 Q14 16 9 21 Q7 22 6 21" fill="none" stroke="#ece5d2" strokeWidth="5.6" strokeLinecap="round" />
        <circle cx="6" cy="20.5" r="2.6" fill={sk} />
      </g>
    </g>
  );
}

// A woman in a sari carrying a kolshi (water pot) on her hip across the cracked field: the sari's end over her head,
// one arm around the pot, the other swinging, bare feet kicking up dust.
function WaterCarrier({ x, y }) {
  const sk = '#9a6235';
  return (
    <g transform={`translate(${x} ${y}) scale(1.12)`}>
      <g className="cs-anim" style={{ animation: 'cs-walk 26s ease-in-out infinite alternate' }}>
        <ellipse cx="2" cy="62" rx="14" ry="3" fill="#5d4426" opacity=".35" />
        {[0, 1].map((i) => <circle key={i} className="cs-anim" cx={-8 + i * 6} cy="60" r="3" fill="#d9bf8a" opacity=".6" style={{ animation: `cs-splash 1.4s ease-out ${-i * .7}s infinite` }} />)}
        <g className="cs-anim" style={{ animation: 'cs-bob .7s ease-in-out infinite' }}>
          <g className="cs-anim" style={{ animation: 'cs-step .7s ease-in-out infinite alternate', transformOrigin: '50% 0%' }}><path d="M-3 44 L-4 60 l-3 1" stroke={sk} strokeWidth="3.6" strokeLinecap="round" fill="none" /></g>
          <g className="cs-anim" style={{ animation: 'cs-step .7s ease-in-out infinite alternate-reverse', transformOrigin: '50% 0%' }}><path d="M3 44 L4 60 l3 1" stroke={sk} strokeWidth="3.6" strokeLinecap="round" fill="none" /></g>
          {/* sari: skirt with pleats and a border */}
          <path d="M-10 26 Q0 22 10 26 L13 54 Q0 57 -13 54 Z" fill="#2f8a6f" />
          <path d="M-4 27 L-6 55 M1 26 L1 56 M6 27 L8 55" stroke="#000" strokeOpacity=".12" strokeWidth="1" />
          <path d="M-13 54 Q0 57 13 54 L13 51 Q0 54 -13 51 Z" fill="#e2433a" /><path d="M-13 52.4 Q0 55.4 13 52.4" fill="none" stroke="#f6c453" strokeWidth=".8" />
          {/* blouse and the pallu across the body and over the head */}
          <path d="M-9 12 Q-9 7 -4 6.5 L4 6.5 Q9 7 9 12 L10 27 L-10 27 Z" fill="#e2433a" />
          <path d="M-10 5 Q-2 -9 8 -2 L10 10 Q6 18 -2 28 L-8 27 Q-2 16 2 8 Q-4 2 -10 5 Z" fill="#35997b" />
          <path d="M8 -2 L10 10 Q6 18 -2 28" fill="none" stroke="#f6c453" strokeWidth="1.1" />
          {/* swinging arm */}
          <g className="cs-anim" style={{ animation: 'cs-step .7s ease-in-out infinite alternate-reverse', transformOrigin: '50% 0%' }}><path d="M8 11 Q12 19 11 28" fill="none" stroke={sk} strokeWidth="3.4" strokeLinecap="round" /><circle cx="11" cy="29" r="2.2" fill={sk} /></g>
          {/* head under the pallu */}
          <ellipse cx="0" cy="0" rx="5.8" ry="6.6" fill={sk} />
          <path d="M-7 1 Q-6 -10 1 -9 Q8 -9 7.6 0 L6 -1 Q5 -6 0 -6 Q-5 -6 -5.6 1 Z" fill="#35997b" />
          <path d="M-5.4 -3 Q0 -6.4 5.2 -3" fill="none" stroke="#1f1a17" strokeWidth="1.6" />
          <ellipse cx="2.2" cy=".2" rx=".8" ry="1" fill="#1b1410" /><circle cx="0" cy="-3.6" r=".8" fill="#c23b36" /><path d="M.6 3.6 q1.8 .8 3 -.4" fill="none" stroke="#5a2a1c" strokeWidth=".7" />
          {/* the kolshi on her hip, her arm around it */}
          <ellipse cx="-14" cy="27" rx="9.5" ry="8.6" fill="#c9733a" /><ellipse cx="-16.5" cy="24" rx="3.2" ry="2.2" fill="#fff" opacity=".25" />
          <path d="M-19.5 19 h11 v-2.4 h-11 z" fill="#a8582a" /><path d="M-23 27 Q-14 31 -5 27" fill="none" stroke="#8a4520" strokeWidth=".8" />
          <path d="M-8 11 Q-14 16 -20 22 Q-22 26 -18 29" fill="none" stroke={sk} strokeWidth="3.4" strokeLinecap="round" />
        </g>
      </g>
    </g>
  );
}

// An egret standing in the flood on jointed legs, its neck in an S; it strikes, comes up with a fish, and its
// reflection wavers below.
function Heron({ x, y }) {
  const bird = (
    <>
      <path d="M-4 0 L-3 -9 L-5 -18 M3 0 L4 -9 L2 -18" stroke="#2a2a22" strokeWidth="1.3" fill="none" strokeLinejoin="round" />
      <path d="M-14 -22 Q-4 -30 8 -26 Q12 -22 6 -18 Q-4 -15 -14 -22 Z" fill="#fbfbf6" />
      <path d="M-14 -22 L-22 -18 M-12 -21 L-20 -15 M-10 -20 L-17 -13" stroke="#e8e8de" strokeWidth="1.6" strokeLinecap="round" />
      <path d="M-6 -25 Q0 -28 5 -26" fill="none" stroke="#dcdcd0" strokeWidth=".8" />
      <g className="cs-anim" style={{ animation: 'cs-heron 6s ease-in-out infinite', transformOrigin: '0% 100%' }}>
        <path d="M6 -25 Q14 -30 8 -37 Q3 -43 9 -48" fill="none" stroke="#fbfbf6" strokeWidth="3.4" strokeLinecap="round" />
        <ellipse cx="10" cy="-49" rx="3.4" ry="2.8" fill="#fbfbf6" /><path d="M8 -50 q-6 -2 -9 1" fill="none" stroke="#fbfbf6" strokeWidth=".8" />
        <path d="M12.6 -50 L23 -48 L12.6 -47.6 Z" fill="#e0a52a" /><circle cx="11" cy="-50" r=".8" fill="#222" />
        <path className="cs-anim" d="M19 -48.4 q3 -1.6 5 0 q-2 1.6 -5 0 Z M24 -48.4 l2 -1.4 v2.8 Z" fill="#b8c8d4" style={{ animation: 'cs-pulse 6s ease-in-out infinite' }} />
      </g>
    </>
  );
  return (
    <g transform={`translate(${x} ${y}) scale(1.2)`}>
      {bird}
      <g transform="scale(1 -.55)" opacity=".22">{bird}</g>
      <ellipse className="cs-ripple" cx="0" cy="0" rx="14" ry="2.2" fill="none" stroke="#e6f0f6" strokeWidth="1" />
    </g>
  );
}

// A nouka with a high curved prow and a bamboo canopy, a boatman standing at the stern pushing with a long pole.
function Boat({ x, y }) {
  return (
    <g transform={`translate(${x} ${y}) scale(1.15)`}>
      <g className="cs-anim" style={{ animation: 'cs-rock 3.4s ease-in-out infinite', transformOrigin: '50% 100%' }}>
        <path d="M-34 -10 Q-30 4 0 5 Q30 4 36 -12 Q30 -6 22 -4 L-22 -4 Q-30 -5 -34 -10 Z" fill="#5a3418" />
        <path d="M-30 -6 Q0 -2 32 -8" fill="none" stroke="#8a5a2a" strokeWidth="1.4" />
        <path d="M-14 -4 Q-12 -18 2 -19 Q14 -18 14 -4 Z" fill="#a8823e" /><path d="M-10 -4 Q-9 -15 2 -16 M-4 -4 Q-3 -14 2 -16 M4 -4 Q4 -14 2 -16 M10 -4 Q9 -14 2 -16" fill="none" stroke="#7a5a26" strokeWidth=".8" />
        <g transform="translate(26 -4)">
          <path d="M-2 0 L-1 -11 M2 0 L1 -11" stroke="#7a4a2a" strokeWidth="2" />
          <path d="M-4 -11 Q0 -13 4 -11 L4 -22 L-4 -22 Z" fill="#e9e2cc" /><circle cx="0" cy="-25.5" r="3.2" fill="#7a4a2a" /><path d="M-3.4 -27 Q0 -30 3.4 -27" fill="none" stroke="#c23b36" strokeWidth="1.6" />
          <path d="M3 -19 L8 -14" stroke="#7a4a2a" strokeWidth="1.8" strokeLinecap="round" />
          <path d="M-6 -40 L14 26" stroke="#c9b27a" strokeWidth="1.4" />
        </g>
      </g>
      <ellipse cx="0" cy="6" rx="40" ry="3" fill="none" stroke="#e6f0f6" strokeWidth="1" opacity=".6" />
    </g>
  );
}

// A dead tree, bare branches, on the drought side.
function DeadTree({ x, y }) {
  return (
    <g transform={`translate(${x} ${y})`} stroke="#6a4c2e" strokeLinecap="round" fill="none">
      <path d="M0 0 Q2 -30 -2 -58" strokeWidth="5" />
      <path d="M-1 -30 Q-16 -38 -22 -52 M0 -42 Q12 -50 16 -64 M-2 -50 Q-10 -60 -8 -70 M10 -54 l8 -4" strokeWidth="2.6" />
    </g>
  );
}

// ---------- the ground ----------

// The crop in perspective: bands of small plants from the horizon to the foot of the picture, each band nearer, bigger
// and sparser; on the dry side they lean and are straw-coloured, on the wet side they stand green in the water.
const BANDS = Array.from({ length: 15 }, (_, j) => {
  const y = HZ + 5 + (H - HZ) * (j / 14) ** 1.7, sc = 0.12 + 0.88 * (y - HZ) / (H - HZ);
  const step = 4 + 24 * sc;
  return { y, sc, step };
});
function bandPath({ y, sc, step }, j, dry) {
  let d = '';
  for (let x = -10 + hash(j * 7.1) * step; x < W + 10; x += step) {
    const h = (10 + hash(x * 0.37 + j) * 6) * sc * 1.6, lean = dry ? (5 + hash(x + j) * 6) * sc : (hash(x * 1.3 + j) - 0.5) * 2 * sc;
    const yy = y + (hash(x * 0.71 + j * 3) - 0.5) * 3 * sc;
    d += `M${f1(x - 2 * sc)} ${f1(yy)}l${f1(lean - 1 * sc)} ${f1(-h)}M${f1(x)} ${f1(yy)}l${f1(lean)} ${f1(-h * 1.15)}M${f1(x + 2 * sc)} ${f1(yy)}l${f1(lean + 1.5 * sc)} ${f1(-h * 0.9)}`;
  }
  return d;
}
const ROWS_DRY = BANDS.map((b, j) => bandPath(b, j, true));
const ROWS_WET = BANDS.map((b, j) => bandPath(b, j, false));

function cracks() {
  let d = '';
  for (let k = 0; k < 26; k++) {
    let x = 10 + hash(k * 3.7) * 400, y = HZ + 14 + hash(k * 5.9) * 180;
    d += `M${f1(x)} ${f1(y)}`;
    for (let s = 0; s < 4; s++) { x += (hash(k * 11 + s) - 0.4) * 26 * (1 + (y - HZ) / 120); y += (hash(k * 13 + s) - 0.25) * 12 * (1 + (y - HZ) / 140); d += `L${f1(x)} ${f1(y)}`; }
  }
  return d;
}
const CRACKS = cracks();

// A tuft of the crop in the foreground: dry and bent on the left, green and upright on the right.
function Tuft({ x, y, k, kind, dry, c }) {
  const h = (kind === 'corn' ? 92 : kind === 'wheat' ? 70 : 62) + hash(k * 3.3) * 22;
  const lean = dry ? 14 + hash(k) * 12 : (hash(k * 2.2) - 0.5) * 6;
  const col = dry ? c.dry : c.green;
  const d = [-7, -3, 1, 5, 8].map((o, i) => `M${o} 0Q${f1(o + lean * 0.3)} ${f1(-h * 0.6)} ${f1(o * 1.6 + lean)} ${f1(-h * (0.78 + (i % 3) * 0.1))}`).join('');
  return (
    <g transform={`translate(${f1(x)} ${f1(y)})`}>
      <g className="cs-sway" style={{ animationDelay: `${f1(-hash(k * 6.1) * 3)}s`, animationDuration: `${f1(2.8 + hash(k) * 1.6)}s` }}>
        <path d={d} stroke={col} strokeWidth={kind === 'corn' ? 4.5 : 2.6} fill="none" strokeLinecap="round" />
        {kind === 'wheat' && <ellipse cx={f1(lean + 1)} cy={f1(-h - 6)} rx="3" ry="8" fill={dry ? '#b99a52' : '#c9b04e'} transform={`rotate(${f1(lean * 1.2)} ${f1(lean)} ${f1(-h)})`} />}
        {kind === 'corn' && <path d={`M-12 ${f1(-h * 0.5)}Q${f1(-2 + lean)} ${f1(-h * 0.6)} ${f1(lean)} ${f1(-h)}M12 ${f1(-h * 0.45)}Q${f1(lean * 0.6)} ${f1(-h * 0.6)} ${f1(lean)} ${f1(-h)}`} stroke={col} strokeWidth="3" fill="none" strokeLinecap="round" />}
        {kind === 'soy' && [0, 1, 2].map((i) => <ellipse key={i} cx={f1(lean * 0.4 + (i - 1) * 7)} cy={f1(-h * (0.5 + i * 0.12))} rx="6" ry="3.2" fill={col} />)}
      </g>
    </g>
  );
}

function Shrub({ x, y, k, dry, c }) {
  const r = dry ? 12 + hash(k) * 4 : 15 + hash(k) * 5;
  return (
    <g transform={`translate(${f1(x)} ${f1(y)})`}>
      <path d="M0 0v-9" stroke="#6a5237" strokeWidth="3" />
      <g className="cs-sway" style={{ animationDelay: `${f1(-hash(k * 6.1) * 3)}s` }}>
        <ellipse cx="0" cy={f1(-9 - r * 0.7)} rx={f1(r * 1.15)} ry={f1(r * 0.8)} fill={dry ? c.dry : c.green} />
        <ellipse cx={f1(-r * 0.3)} cy={f1(-11 - r * 0.8)} rx={f1(r * 0.6)} ry={f1(r * 0.4)} fill="#fff" opacity=".14" />
      </g>
    </g>
  );
}

// ---------- landmarks on the horizon ----------

function Landmark({ kind, x }) {
  const g = (children) => <g transform={`translate(${x} ${HZ + 2})`}>{children}</g>;
  switch (kind) {
    case 'palm': return g(<><path d="M0 0Q6 -30 2 -62" stroke="#6b4a2c" strokeWidth="4" fill="none" /><g stroke="#3f7a3c" strokeWidth="3" fill="none" strokeLinecap="round"><path d="M2 -62q-20 -8 -32 4M2 -62q-10 -16 -26 -14M2 -62q10 -16 26 -12M2 -62q20 -6 32 6M2 -62q0 -14 4 -22" /></g><g transform="translate(60 0) scale(.8)"><path d="M0 0Q-5 -26 0 -54" stroke="#6b4a2c" strokeWidth="4" fill="none" /><g stroke="#3f7a3c" strokeWidth="3" fill="none" strokeLinecap="round"><path d="M0 -54q-18 -6 -28 6M0 -54q-8 -14 -24 -12M0 -54q8 -14 24 -10M0 -54q18 -4 28 8" /></g></g></>);
    default: return null;
  }
}

// ---------- the scene ----------

const COUNTRY = {
  bangladesh: { sky: ['#cfe6ec', '#f8e6bc'], far: '#a9c08e', near: '#86a86a', dryG: ['#c9a46a', '#946f42'], wetG: '#6e98a4', dry: '#b99a4c', green: '#4c9a38', crop: 'paddy', hills: 'flat', mark: 'palm', markX: 560, treeline: true },
};

const HILLS = {
  flat: ['M0 250Q200 236 400 246T800 242V252H0Z', 'M0 250Q220 242 420 249T800 246V252H0Z'],
  rolling: ['M0 250Q110 196 260 226T520 214T800 224V252H0Z', 'M0 252Q140 222 300 240T620 232T800 240V252H0Z'],
  jagged: ['M0 250L60 168L110 204L190 112L250 188L320 138L400 208L480 104L560 194L640 146L720 200L800 156V252H0Z', 'M0 252L90 206L170 232L260 198L360 232L470 200L580 234L690 206L800 232V252H0Z'],
  terraces: ['M0 250L70 176L130 206L200 124L270 192L340 148L420 208L500 116L580 198L660 154L740 204L800 170V252H0Z', 'M0 252Q140 206 300 234T620 222T800 232V252H0Z'],
};
const SNOW = [[190, 112], [480, 104], [320, 138], [200, 124], [500, 116]];

function SceneArt({ id, shift = 0 }) {
  const c = COUNTRY[id];
  const uid = id;
  const [hFar, hNear] = HILLS[c.hills];
  const tufts = Array.from({ length: 30 }, (_, i) => ({ x: 4 + i * 27 + hash(i * 3.3) * 10, y: 452 + hash(i * 5.7) * 6, k: i }));
  const shrubRows = c.crop === 'olive' ? [[HZ + 22, 0.5], [HZ + 60, 0.75], [HZ + 120, 1]] : null;
  return (
    <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="xMidYMid slice" className="absolute inset-0 h-full w-full" role="img" aria-hidden="true">
      <defs>
        <linearGradient id={`sky${uid}`} x2="0" y2="1"><stop stopColor={c.sky[0]} /><stop offset="1" stopColor={c.sky[1]} /></linearGradient>
        <linearGradient id={`dg${uid}`} x2="0" y2="1"><stop stopColor={c.dryG[0]} /><stop offset="1" stopColor={c.dryG[1]} /></linearGradient>
        <linearGradient id={`wg${uid}`} x2="0" y2="1"><stop stopColor={c.wetG} /><stop offset="1" stopColor="#4d7387" /></linearGradient>
        <linearGradient id={`split${uid}`} gradientUnits="userSpaceOnUse" x1="0" y1="0" x2={W} y2="190"><stop offset=".4" stopColor="#fff" /><stop offset=".6" stopColor="#000" /></linearGradient>
        <linearGradient id={`splitW${uid}`} gradientUnits="userSpaceOnUse" x1="0" y1="0" x2={W} y2="190"><stop offset=".4" stopColor="#000" /><stop offset=".6" stopColor="#fff" /></linearGradient>
        <mask id={`dry${uid}`} maskUnits="userSpaceOnUse" x="0" y="0" width={W} height={H}><g className="cs-split" style={{ transform: `translateX(${shift}px)` }}><rect x={-W} width={W * 3} height={H} fill={`url(#split${uid})`} /></g></mask>
        <mask id={`wet${uid}`} maskUnits="userSpaceOnUse" x="0" y="0" width={W} height={H}><g className="cs-split" style={{ transform: `translateX(${shift}px)` }}><rect x={-W} width={W * 3} height={H} fill={`url(#splitW${uid})`} /></g></mask>
        <linearGradient id={`storm${uid}`} x2="0" y2="1"><stop stopColor="#3c4658" /><stop offset="1" stopColor="#5c687c" /></linearGradient>
        <linearGradient id={`haze${uid}`} x2="0" y2="1"><stop stopColor="#fff" stopOpacity="0" /><stop offset=".5" stopColor="#fff" stopOpacity=".45" /><stop offset="1" stopColor="#fff" stopOpacity="0" /></linearGradient>
        <linearGradient id={`sheen${uid}`} x2="0" y2="1"><stop stopColor="#d9e8ee" stopOpacity=".55" /><stop offset=".35" stopColor="#d9e8ee" stopOpacity="0" /></linearGradient>
        <filter id={`soft${uid}`} x="-10%" y="-30%" width="120%" height="160%"><feGaussianBlur stdDeviation="5" /></filter>
      </defs>
      <rect width={W} height={H} fill={`url(#sky${uid})`} />
      <rect width={W} height={HZ + 10} fill="#45526a" opacity=".42" mask={`url(#wet${uid})`} />
      <g mask={`url(#dry${uid})`}><Sun /></g>
      <g className="cs-par" style={{ transform: 'translate(calc(var(--px) * -8px), calc(var(--py) * -3px))' }}>
        <path d={hFar} fill={c.far} opacity=".85" />
        {c.snow && SNOW.filter(([sx]) => c.hills === 'jagged' ? sx > 100 : true).map(([sx, sy]) => <path key={sx} d={`M${sx} ${sy}l-14 20q7 -5 14 2q7 -7 14 -2Z`} fill="#fff" />)}
        {c.hills === 'terraces' && [212, 222, 232, 242].map((y, i) => <path key={y} d={`M0 ${y}Q200 ${y - 14 - i * 2} 400 ${y}T800 ${y}`} stroke={i % 2 ? '#7fa874' : '#a6bf86'} strokeWidth="5" fill="none" opacity=".75" />)}
        {c.treeline && Array.from({ length: 64 }, (_, i) => { const x = i * 13 + hash(i * 1.9) * 8, rr = 6 + hash(i * 2.7) * 10 + (hash(i * 0.3) > 0.85 ? 8 : 0); return <circle key={i} cx={f1(x)} cy={f1(250 - rr * 0.55)} r={f1(rr)} fill={['#5c8a50', '#4f7d46', '#6a9659'][i % 3]} opacity=".85" />; })}
        <path d={hNear} fill={c.near} />
        {c.mark !== 'tree' && c.tree && <Landmark kind="tree" x={120} />}
        <Landmark kind={c.mark} x={c.markX} />
        {c.mark === 'tree' && <Landmark kind="palm" x={120} />}
      </g>
      <g mask={`url(#dry${uid})`}>
        <path d={`M0 ${HZ}H${W}V${H}H0Z`} fill={`url(#dg${uid})`} />
        <path d={CRACKS} stroke="#5d4426" strokeWidth="1.1" fill="none" opacity=".55" />
        <DeadTree x={92} y={HZ + 18} />
        {c.crop !== 'olive' && ROWS_DRY.map((d, j) => <path key={j} d={d} stroke={c.dry} strokeWidth={f1(0.5 + BANDS[j].sc * 2.2)} strokeLinecap="round" fill="none" opacity={f1(0.55 + BANDS[j].sc * 0.4)} />)}
      </g>
      <g mask={`url(#wet${uid})`}>
        <path d={`M0 ${HZ}H${W}V${H}H0Z`} fill={`url(#wg${uid})`} />
        <path d={`M0 ${HZ}H${W}V${H}H0Z`} fill={`url(#sheen${uid})`} />
        {c.crop !== 'olive' && ROWS_WET.map((d, j) => <path key={j} d={d} stroke={c.green} strokeWidth={f1(0.5 + BANDS[j].sc * 2.2)} strokeLinecap="round" fill="none" opacity={f1(0.6 + BANDS[j].sc * 0.4)} />)}
      </g>
      <rect y={HZ - 26} width={W} height="60" fill={`url(#haze${uid})`} />
      <g mask={`url(#wet${uid})`}><Storm id={uid} /></g>
      <Birds />
      <Rain id={uid} />
      <Ripples id={uid} />
      <Shimmer id={uid} />
      <g mask={`url(#wet${uid})`}><Boat x={690} y={HZ + 34} /><Heron x={500} y={HZ + 84} /></g>
      <WaterCarrier x={110} y={HZ + 74} />
      <UmbrellaFarmer x={632} y={HZ + 104} />
      <g className="cs-par" style={{ transform: 'translate(calc(var(--px) * 12px), calc(var(--py) * 4px))' }}>
        {shrubRows
          ? shrubRows.flatMap(([y, s], r) => Array.from({ length: 8 }, (_, i) => { const x = i * 112 + (r % 2) * 56; return <g key={`${r}-${i}`} transform={`translate(${x} 0)`}><Shrub x={20} y={y + 20 + r * 26} k={r * 9 + i} dry={x < 400} c={c} /></g>; }))
          : tufts.map((t) => <Tuft key={t.k} x={t.x} y={t.y} k={t.k} kind={c.crop} dry={t.x < 370 + hash(t.k * 9.1) * 40} c={c} />)}
      </g>
    </svg>
  );
}

// ---------- the figure ----------

let lastCountry = null; // the scene shown before this mount, so a change wipes the new one in

export default function ClimateScene({ country = 'bangladesh', className = 'aspect-[16/9]', rain = null }) {
  const { T } = useStore();
  const [prev, setPrev] = useState(() => (lastCountry && lastCountry !== country ? lastCountry : null));
  const [shown, setShown] = useState(country);
  const box = useRef(null);
  useEffect(() => {
    if (shown !== country) { setPrev(shown); setShown(country); }
    lastCountry = country;
  }, [country]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!prev) return undefined;
    const t = setTimeout(() => setPrev(null), 1000);
    return () => clearTimeout(t);
  }, [prev]);
  const onMove = (e) => {
    const r = box.current?.getBoundingClientRect();
    if (!r) return;
    box.current.style.setProperty('--px', (((e.clientX - r.left) / r.width) - 0.5).toFixed(3));
    box.current.style.setProperty('--py', (((e.clientY - r.top) / r.height) - 0.5).toFixed(3));
  };
  const onLeave = () => { box.current?.style.setProperty('--px', '0'); box.current?.style.setProperty('--py', '0'); };
  // wetter season → the flood side widens (the split moves left); drier → the drought side widens
  const t = rain && rain.max > rain.min ? (rain.value - rain.min) / (rain.max - rain.min) : 0.5;
  const shift = Math.round((0.5 - t) * 440);
  const layer = (id) => <SceneArt id={COUNTRY[id] ? id : 'bangladesh'} shift={shift} />;
  const meta = { flag: '🇧🇩', name: T('বাংলাদেশ', 'Bangladesh') };
  return (
    <div ref={box} onPointerMove={onMove} onPointerLeave={onLeave} className={`cs-root relative w-full overflow-hidden bg-primary-100/70 ${className}`}>
      <style>{CSS}</style>
      {prev && <div key={`p-${prev}`} className="absolute inset-0">{layer(prev)}</div>}
      <div key={shown} className="absolute inset-0" style={prev ? { animation: 'cs-enter .85s cubic-bezier(.65,0,.2,1) both' } : undefined}>{layer(shown)}</div>
      <div key={`c-${shown}`} className="absolute bottom-3 left-3 flex items-center gap-2 rounded-full bg-black/45 px-3 py-1.5 text-[12.5px] font-semibold text-white backdrop-blur-md" style={{ animation: 'cs-cap .6s .25s both' }}>
        <span aria-hidden="true">{meta.flag}</span>{meta.name}
        <span className="font-normal text-white/70">· {T('খরা ← → বন্যা', 'drought ← → flood')}{T(' · চিত্র', ' · illustration')}</span>
      </div>
      {rain && (
        <div className="absolute right-3 top-3 min-w-[150px] rounded-2xl bg-black/45 px-3 py-2 text-white backdrop-blur-md">
          <div className="text-[11px] font-semibold uppercase tracking-wide text-white/70">{T('রবি মৌসুম', 'Rabi season')} {rain.label}</div>
          <div key={rain.label} className="font-display text-[20px] font-bold leading-tight tabular" style={{ animation: 'cs-chip .5s both' }}>{rain.text}</div>
          <div className="mt-1.5 flex gap-[2px]" aria-hidden="true">{Array.from({ length: rain.n }, (_, i) => <span key={i} className={`h-1 flex-1 rounded-full ${i === rain.i ? 'bg-white' : i < rain.i ? 'bg-white/55' : 'bg-white/20'}`} />)}</div>
          <div className="mt-1 text-[10px] text-white/60">{T('নাসা পাওয়ার · সাত উপজেলার গড়', 'NASA POWER · seven-upazila average')}</div>
        </div>
      )}
    </div>
  );
}
