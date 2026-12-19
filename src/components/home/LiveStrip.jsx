// Public home, redesign step 5: a live strip for the three demo places (Barind, haor, coast), each run through the
// same hazard list a farmer sees, with one tap into that sample farmer's home; an "April heat at flowering" switch
// that replaces the live forecast with a SIMULATED one and marks every number it changed; the calculated → cited →
// AI chain the app keeps apart; and the sources behind the strip. Logic in engine/demoPlaces.js.
import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowRight, Calculator, BookOpenCheck, Sparkles, FlaskConical, ExternalLink, Thermometer, Snowflake, CloudRain, Waves, ShieldCheck, AlertTriangle } from 'lucide-react';
import { useStore } from '../../store';
import { Tags } from '../ui';
import { DEMO_PLACES, seasonPlantT, placeBrief, simulateFloweringHeat } from '../../engine/demoPlaces';
import { HAZARD_NAMES } from '../../engine/farmerHome';
import { RABI_CROPS, cropName } from '../../engine/crops';
import { fetchLiveWeather } from '../../engine/water';
import { fetchRiverForecast } from '../../engine/riverFlood';
import { withSavedCopy, rebaseWeather } from '../../engine/savedCopy';
import { num, bnDigits, iso, fmtDate, todayDhaka } from '../../engine/dates';
import { UPAZILAS } from '../../data/upazilas';
import { STORAGE_PREFIX } from '../../config/brand';
import glofasCells from '../../data/water/glofas_cells.json';

const CROP = RABI_CROPS.boro; // all three demo farmers grow Boro in the dry season
// 16 Dec 2026: each card now opens on a small moving picture of its landscape (dry Barind, haor water, tidal coast:
// illustration only), shows how old the forecast is, and draws the 16 days it checked: each day's high and low as a
// bar, the rain under it, and Boro's heat limit at flowering (36 °C, crops.js boro_heat) as a dashed line.
const HEAT_LIMIT = CROP.rules?.find((r) => r.id === 'boro_heat')?.thr ?? null;
const LS_CSS = `
.ls-a{transform-box:fill-box;will-change:transform,opacity}
.ls-v{will-change:transform,opacity}
@keyframes ls-wave{from{transform:translateX(0)}to{transform:translateX(-80px)}}
@keyframes ls-wave-rev{from{transform:translateX(-80px)}to{transform:translateX(0)}}
@keyframes ls-bob{0%,100%{transform:translateY(0) rotate(-2.2deg)}50%{transform:translateY(2.2px) rotate(2.4deg)}}
@keyframes ls-cruise{0%{transform:translateX(-38px)}100%{transform:translateX(342px)}}
@keyframes ls-oar{0%,100%{transform:rotate(-22deg)}50%{transform:rotate(18deg)}}
@keyframes ls-row-body{0%,100%{transform:rotate(-7deg)}50%{transform:rotate(8deg)}}
@keyframes ls-head-nod{0%,100%{transform:rotate(-4deg) translateY(0)}50%{transform:rotate(4deg) translateY(.8px)}}
@keyframes ls-blink{0%,42%,46%,90%,94%,100%{transform:scaleY(1)}44%,92%{transform:scaleY(.12)}}
@keyframes ls-smile{0%,100%{transform:scaleY(1)}50%{transform:scaleY(1.25)}}
@keyframes ls-arm-wave{0%,100%{transform:rotate(-6deg)}50%{transform:rotate(10deg)}}
@keyframes ls-shimmer{0%,100%{opacity:.22;transform:scale(.92)}50%{opacity:.95;transform:scale(1.18)}}
@keyframes ls-glint{0%,100%{opacity:.1;transform:scaleX(.7)}50%{opacity:.85;transform:scaleX(1.25)}}
@keyframes ls-sun{0%,100%{transform:scale(1)}50%{transform:scale(1.07)}}
@keyframes ls-sun-spin{from{transform:rotate(0deg)}to{transform:rotate(360deg)}}
@keyframes ls-halo{0%{transform:scale(.85);opacity:.48}100%{transform:scale(1.75);opacity:0}}
@keyframes ls-sway{0%,100%{transform:rotate(-4deg)}50%{transform:rotate(4deg)}}
@keyframes ls-sway-wide{0%,100%{transform:rotate(-6deg)}50%{transform:rotate(5deg)}}
@keyframes ls-cloud{from{transform:translateX(-70px)}to{transform:translateX(360px)}}
@keyframes ls-cloud-slow{from{transform:translateX(350px)}to{transform:translateX(-90px)}}
@keyframes ls-mist{0%,100%{transform:translateX(-12px);opacity:.28}50%{transform:translateX(14px);opacity:.56}}
@keyframes ls-heat{0%{transform:translateY(8px) scaleX(.92);opacity:0}35%{opacity:.42}100%{transform:translateY(-22px) scaleX(1.1);opacity:0}}
@keyframes ls-dust{0%{transform:translate(0,0);opacity:0}25%{opacity:.75}75%{opacity:.55}100%{transform:translate(42px,-16px);opacity:0}}
@keyframes ls-bird-fly{0%{transform:translateX(-30px) translateY(0)}25%{transform:translateX(60px) translateY(-4px)}50%{transform:translateX(155px) translateY(2px)}75%{transform:translateX(245px) translateY(-3px)}100%{transform:translateX(340px) translateY(1px)}}
@keyframes ls-flap{0%,100%{transform:scaleY(1)}50%{transform:scaleY(-.55)}}
@keyframes ls-rain{0%{transform:translate(0,-12px);opacity:0}20%{opacity:.5}80%{opacity:.38}100%{transform:translate(-14px,74px);opacity:0}}
@keyframes ls-ripple{0%{transform:scale(.25);opacity:.65}100%{transform:scale(1.9);opacity:0}}
@keyframes ls-ping{0%{transform:scale(1);opacity:.72}100%{transform:scale(2.6);opacity:0}}
@keyframes ls-grow{from{transform:scaleY(0)}to{transform:scaleY(1)}}
@keyframes ls-dash{to{stroke-dashoffset:-16}}
@keyframes ls-flow{0%{transform:translateX(-6px);opacity:0}30%,70%{opacity:1}100%{transform:translateX(6px);opacity:0}}
@keyframes ls-wake{0%,100%{opacity:.2;transform:scaleX(.8)}50%{opacity:.65;transform:scaleX(1.15)}}
@keyframes ls-breeze{0%{transform:translate(0,0);opacity:0}25%{opacity:.6}75%{opacity:.45}100%{transform:translate(-48px,-6px);opacity:0}}
.ls-card{transition:transform .38s cubic-bezier(.2,.8,.2,1),box-shadow .38s}
.ls-card:hover{transform:translateY(-4px);box-shadow:0 24px 44px -24px rgba(15,55,28,.46)}
.ls-scene::after{content:"";position:absolute;inset:0;pointer-events:none;background:linear-gradient(120deg,transparent 30%,rgba(255,255,255,.22) 50%,transparent 70%);transform:translateX(-110%);transition:transform .75s cubic-bezier(.2,.8,.2,1)}
.ls-card:hover .ls-scene::after{transform:translateX(110%)}
@media (prefers-reduced-motion:reduce){.ls-a,.ls-v,.ls-bar,.ls-ping{animation:none!important}.ls-scene::after{display:none}}
`;

// Seamless horizontal wave path wider than the 300px viewBox so -80px loops cleanly with no edge seam.
const wavePath = (y, amp = 3.2, bottom = 114) => {
  const segs = [];
  for (let x = 0; x < 480; x += 40) segs.push(`q10 ${-amp} 20 0 t20 0`);
  return `M0 ${y} ${segs.join(' ')} V${bottom} H0 Z`;
};

// Expressive flying bird with streamlined body, beak, flared tail & articulated flapping wings
const Bird = ({ scale = 1, dur = 0.72, delay = 0, color = '#4c3a28', opacity = 0.75 }) => (
  <g transform={`scale(${scale})`}>
    <g className="ls-a" style={{ transformOrigin: '0px 0px', animation: `ls-bob ${dur}s ease-in-out ${delay}s infinite` }}>
      {/* Far wing */}
      <path
        className="ls-a"
        d="M-1 -.5 Q-5 -6.5 -10 -5 Q-6.5 -1.5 -1 .8 Z"
        fill={color}
        opacity={opacity * 0.72}
        style={{ transformOrigin: '-1px 0px', animation: `ls-flap ${dur}s ease-in-out ${delay + 0.06}s infinite` }}
      />
      {/* Streamlined body, head, beak & notched tail */}
      <path
        d="M-8.5 .6 Q-5 -1.2 -1 -1 Q3 -1.6 6 -1 L9 -.4 L6 .5 Q3 1.5 -2 1.2 Q-6 1.4 -9 2.4 L-7.6 .8 Z"
        fill={color}
        opacity={opacity}
      />
      {/* Near wing */}
      <path
        className="ls-a"
        d="M-.5 .3 Q-2.2 -5.8 -8.2 -7.8 Q-7.2 -3.4 -3.6 -1 Q-2 0 -.5 .8 Z"
        fill={color}
        opacity={Math.min(1, opacity + 0.12)}
        style={{ transformOrigin: '-0.5px 0.3px', animation: `ls-flap ${dur}s ease-in-out ${delay}s infinite` }}
      />
    </g>
  </g>
);

// The live animated landscape at the top of each card. Illustration only: it shows the kind of place, not today's weather.
function PlaceScene({ id }) {
  if (id === 'godagari') return (
    <svg viewBox="0 0 300 112" preserveAspectRatio="xMidYMid slice" className="h-full w-full">
      <defs>
        <linearGradient id="ls-g1" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#fde3a8" />
          <stop offset="55%" stopColor="#f9cf85" />
          <stop offset="100%" stopColor="#efb66d" />
        </linearGradient>
        <radialGradient id="ls-g1-sun" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#fff7d6" stopOpacity="1" />
          <stop offset="55%" stopColor="#f59e0b" stopOpacity=".85" />
          <stop offset="100%" stopColor="#f59e0b" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="ls-g1-hill1" x1="0" y1="0" x2="0" y2="1">
          <stop stopColor="#cf8142" />
          <stop offset="100%" stopColor="#b1622b" />
        </linearGradient>
        <linearGradient id="ls-g1-hill2" x1="0" y1="0" x2="0" y2="1">
          <stop stopColor="#a95c29" />
          <stop offset="100%" stopColor="#7f3f19" />
        </linearGradient>
      </defs>
      <rect width="300" height="112" fill="url(#ls-g1)" />

      {/* Sun with expanding halos & slowly rotating delicate rays */}
      <g transform="translate(238 34)">
        <circle className="ls-a" r="26" fill="#f59e0b" opacity=".28" style={{ transformOrigin: 'center', animation: 'ls-halo 3.8s ease-out infinite' }} />
        <circle className="ls-a" r="26" fill="#f59e0b" opacity=".22" style={{ transformOrigin: 'center', animation: 'ls-halo 3.8s ease-out 1.9s infinite' }} />
        <g className="ls-a" style={{ transformOrigin: '0px 0px', animation: 'ls-sun-spin 28s linear infinite' }}>
          {Array.from({ length: 12 }).map((_, i) => (
            <line key={i} x1="0" y1="-21" x2="0" y2="-28" transform={`rotate(${i * 30})`} stroke="#f59e0b" strokeWidth="1.6" strokeLinecap="round" opacity=".5" />
          ))}
        </g>
        <circle r="30" fill="url(#ls-g1-sun)" opacity=".45" />
        <circle className="ls-a" r="14.5" fill="#f59e0b" style={{ transformOrigin: 'center', animation: 'ls-sun 3.6s ease-in-out infinite' }} />
        <circle className="ls-a" r="10.5" fill="#fef08a" opacity=".7" style={{ transformOrigin: 'center', animation: 'ls-sun 3.6s ease-in-out .3s infinite' }} />
      </g>

      {/* Drifting warm sunlit clouds */}
      <g className="ls-v" style={{ animation: 'ls-cloud 26s linear -6s infinite' }} opacity=".55">
        <path d="M0 24 Q10 15 24 19 Q34 11 48 18 Q58 17 62 24 Z" fill="#fff7e2" />
      </g>
      <g className="ls-v" style={{ animation: 'ls-cloud-slow 34s linear -12s infinite' }} opacity=".4">
        <path d="M0 38 Q12 31 26 34 Q36 28 48 35 Q56 34 60 38 Z" fill="#fff2cc" />
      </g>

      {/* Soaring birds across the Barind sky */}
      <g className="ls-v" style={{ animation: 'ls-bird-fly 14s linear -2s infinite' }}>
        <g transform="translate(0 28)"><Bird scale={0.95} dur={0.55} color="#6b3e1f" opacity={0.68} /></g>
        <g transform="translate(-14 34)"><Bird scale={0.75} dur={0.48} delay={0.18} color="#6b3e1f" opacity={0.52} /></g>
      </g>

      {/* Rising warm heat-haze ribbons */}
      {[42, 128, 206].map((x, i) => (
        <path
          key={x}
          className="ls-a"
          d={`M${x} 64 Q${x + 12} 57 ${x + 24} 64 T${x + 48} 64`}
          fill="none"
          stroke="#fff6d6"
          strokeWidth="2.2"
          strokeLinecap="round"
          style={{ animation: `ls-heat ${3.6 + i * 0.7}s ease-in-out ${i * 1.1}s infinite` }}
        />
      ))}

      {/* Distant terracotta ridge */}
      <path d="M0 64 Q75 54 150 61 T300 58 V112 H0 Z" fill="#d99352" opacity=".75" />
      {/* Mid Barind terrace */}
      <path d="M0 72 Q82 62 168 70 T300 66 V112 H0 Z" fill="url(#ls-g1-hill1)" />
      {/* Foreground cracked red-earth terrace */}
      <path d="M0 84 Q92 77 184 84 T300 79 V112 H0 Z" fill="url(#ls-g1-hill2)" />
      <path d="M26 92 l12 6 l-5 7 M86 89 l-7 8 l9 6 M148 93 l13 4 l-4 7 M208 88 l-6 9 l8 6 M262 94 l10 -4 l5 8" stroke="#5b2c10" strokeWidth="1.2" fill="none" strokeLinecap="round" opacity=".8" />

      {/* Swaying palm tree (তাল/খেজুর গাছ) */}
      <g transform="translate(114 48)">
        <path d="M0 28 Q-1 13 2 0" stroke="#593a1d" strokeWidth="2.8" fill="none" strokeLinecap="round" />
        <g className="ls-a" style={{ transformOrigin: '2px 0px', animation: 'ls-sway 3.8s ease-in-out infinite' }}>
          <path d="M2 0 Q-12 -8 -18 -2 M2 0 Q-8 -13 -14 -14 M2 0 Q13 -10 19 -4 M2 0 Q10 -15 16 -14 M2 0 Q0 -13 6 -16" stroke="#3f6212" strokeWidth="2.2" fill="none" strokeLinecap="round" />
          <path d="M2 0 Q-10 -2 -14 5 M2 0 Q10 -1 14 6" stroke="#4d7c0f" strokeWidth="1.8" fill="none" strokeLinecap="round" />
        </g>
      </g>

      {/* Swaying dry-terrace paddy & grass tufts */}
      {[46, 78, 174, 212, 256].map((x, i) => (
        <g key={x} transform={`translate(${x} ${70 + (i % 2) * 3})`}>
          <g className="ls-a" style={{ transformOrigin: '50% 100%', animation: `ls-sway-wide ${2.8 + i * 0.35}s ease-in-out ${i * 0.2}s infinite` }}>
            <path d="M0 0 V-14 M0 -5 l-5 -7 M0 -8 l5 -6" stroke={i % 2 === 0 ? '#748831' : '#85963c'} strokeWidth="1.5" fill="none" strokeLinecap="round" />
            <circle cx="-5" cy="-12" r="1.2" fill="#eab308" />
            <circle cx="5" cy="-14" r="1.2" fill="#eab308" />
          </g>
        </g>
      ))}

      {/* Expressive Barind farmer with mathal, blinking eyes, smile & gamchha */}
      <g transform="translate(86 73)">
        {/* Legs & lungi */}
        <path d="M-4 0 L-5 12 M4 0 L5 12" stroke="#5b3a22" strokeWidth="2.4" strokeLinecap="round" />
        <path d="M-6 -2 H6 L7 8 H-7 Z" fill="#1e5c45" />
        <path d="M-7 3 H7" stroke="#f59e0b" strokeWidth="1" opacity=".65" />
        <g className="ls-a" style={{ transformOrigin: '0px 0px', animation: 'ls-head-nod 3.4s ease-in-out infinite' }}>
          {/* Kurta torso */}
          <path d="M-6.5 -15 Q0 -17 6.5 -15 L7 -1 H-7 Z" fill="#f8fafc" stroke="#cbd5e1" strokeWidth=".6" />
          {/* Red gamchha scarf */}
          <path d="M-5 -15 Q0 -11 5 -15 L4 -8 Q0 -6 -4 -8 Z" fill="#dc2626" opacity=".88" />
          <path d="M-3 -12 L-4 -5" stroke="#dc2626" strokeWidth="2" strokeLinecap="round" />
          {/* Waving/tending arm holding paddy stalk */}
          <g transform="translate(6 -13)">
            <g className="ls-a" style={{ transformOrigin: '0px 0px', animation: 'ls-arm-wave 2.6s ease-in-out infinite' }}>
              <path d="M0 0 Q6 2 8 -4" stroke="#8d5524" strokeWidth="2.2" fill="none" strokeLinecap="round" />
              <path d="M8 -4 L12 -13" stroke="#748831" strokeWidth="1.2" strokeLinecap="round" />
              <circle cx="12" cy="-13" r="1.5" fill="#eab308" />
            </g>
          </g>
          {/* Other arm resting */}
          <path d="M-6 -13 Q-10 -8 -8 -2" stroke="#8d5524" strokeWidth="2.2" fill="none" strokeLinecap="round" />
          {/* Expressive face */}
          <circle cx="0" cy="-21.5" r="6" fill="#9c6234" />
          {/* Rosy cheeks */}
          <circle cx="-3" cy="-20.2" r="1.1" fill="#e11d48" opacity=".28" />
          <circle cx="3" cy="-20.2" r="1.1" fill="#e11d48" opacity=".28" />
          {/* Brows */}
          <path d="M-3.4 -23.6 Q-2 -24.4 -0.8 -23.6 M0.8 -23.6 Q2 -24.4 3.4 -23.6" stroke="#2d1b0e" strokeWidth=".8" fill="none" strokeLinecap="round" />
          {/* Blinking eyes */}
          <g className="ls-a" style={{ transformOrigin: '0px -21.8px', animation: 'ls-blink 4.6s ease-in-out infinite' }}>
            <ellipse cx="-2.1" cy="-21.8" rx="1.15" ry="1.25" fill="#ffffff" />
            <circle cx="-1.9" cy="-21.8" r=".68" fill="#1e120a" />
            <ellipse cx="2.1" cy="-21.8" rx="1.15" ry="1.25" fill="#ffffff" />
            <circle cx="2.3" cy="-21.8" r=".68" fill="#1e120a" />
          </g>
          {/* Warm smiling mouth */}
          <path className="ls-a" d="M-2.2 -18.7 Q0 -16.8 2.2 -18.7" stroke="#3b1d0d" strokeWidth=".95" fill="#f87171" fillOpacity=".35" strokeLinecap="round" style={{ transformOrigin: '0px -18.7px', animation: 'ls-smile 3.4s ease-in-out infinite' }} />
          {/* Woven bamboo mathal hat (মাথাল) */}
          <path d="M-11 -25 Q0 -34 11 -25 Z" fill="#d9a556" stroke="#926323" strokeWidth=".8" />
          <path d="M-10.5 -25 H10.5" stroke="#b47e2f" strokeWidth="1" />
        </g>
      </g>

      {/* Golden dust motes drifting on the dry wind */}
      {[[24, 74, 0], [88, 66, 1.2], [156, 72, 2.1], [218, 62, 0.7], [130, 82, 2.8]].map(([x, y, d], i) => (
        <circle
          key={i}
          className="ls-v"
          cx={x}
          cy={y}
          r={i % 2 === 0 ? 1.5 : 1.1}
          fill="#fef08a"
          style={{ animation: `ls-dust ${4.6 + (i % 3) * 0.9}s ease-in-out ${d}s infinite` }}
        />
      ))}
    </svg>
  );

  if (id === 'gowainghat') return (
    <svg viewBox="0 0 300 112" preserveAspectRatio="xMidYMid slice" className="h-full w-full">
      <defs>
        <linearGradient id="ls-g2" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#cde6f8" />
          <stop offset="60%" stopColor="#aed7f0" />
          <stop offset="100%" stopColor="#94c6e5" />
        </linearGradient>
        <linearGradient id="ls-g2-mtn" x1="0" y1="0" x2="0" y2="1">
          <stop stopColor="#6f90a8" />
          <stop offset="100%" stopColor="#89a8be" />
        </linearGradient>
        <linearGradient id="ls-g2-sunbeam" x1="0" y1="0" x2="0" y2="1">
          <stop stopColor="#ffffff" stopOpacity=".45" />
          <stop offset="100%" stopColor="#ffffff" stopOpacity="0" />
        </linearGradient>
      </defs>
      <rect width="300" height="112" fill="url(#ls-g2)" />

      {/* Soft sunbeams peeking over the Meghalaya hills */}
      <polygon points="75,0 112,0 156,72 92,72" fill="url(#ls-g2-sunbeam)" opacity=".35" />
      <polygon points="182,0 208,0 242,72 195,72" fill="url(#ls-g2-sunbeam)" opacity=".28" />

      {/* Drifting monsoon clouds */}
      <g className="ls-v" style={{ animation: 'ls-cloud 22s linear -4s infinite' }} opacity=".78">
        <path d="M0 20 Q12 9 28 14 Q40 5 56 13 Q68 12 74 20 Z" fill="#f1f8fd" />
      </g>
      <g className="ls-v" style={{ animation: 'ls-cloud-slow 30s linear -9s infinite' }} opacity=".62">
        <path d="M0 32 Q14 23 30 27 Q42 19 56 26 Q66 25 70 32 Z" fill="#e2eff8" />
      </g>

      {/* Meghalaya foothills */}
      <path d="M0 48 L36 28 L68 41 L110 18 L152 38 L192 22 L234 40 L272 21 L300 35 V62 H0 Z" fill="url(#ls-g2-mtn)" opacity=".68" />
      <path d="M0 54 L48 39 L92 49 L136 33 L180 48 L228 34 L274 47 L300 38 V64 H0 Z" fill="#5b7f92" opacity=".48" />

      {/* Gently drifting hill mist / fog ribbons */}
      <ellipse className="ls-v" cx="95" cy="48" rx="68" ry="6" fill="#eef7fc" style={{ animation: 'ls-mist 7.5s ease-in-out infinite' }} />
      <ellipse className="ls-v" cx="220" cy="44" rx="58" ry="5" fill="#eef7fc" style={{ animation: 'ls-mist 9s ease-in-out 2s infinite' }} />

      {/* Soaring white egrets */}
      <g className="ls-v" style={{ animation: 'ls-bird-fly 16s linear -5s infinite' }}>
        <g transform="translate(0 24)"><Bird scale={0.9} dur={0.5} color="#ffffff" opacity={0.9} /></g>
        <g transform="translate(-14 29)"><Bird scale={0.78} dur={0.44} delay={0.2} color="#f1f5f9" opacity={0.8} /></g>
        <g transform="translate(-26 23)"><Bird scale={0.68} dur={0.52} delay={0.35} color="#f1f5f9" opacity={0.75} /></g>
      </g>

      {/* Green haor bank & swaying paddy tufts */}
      <path d="M0 58 Q150 51 300 58 V66 H0 Z" fill="#467c56" />
      {[18, 40, 66, 224, 250, 276].map((x, i) => (
        <g key={x} transform={`translate(${x} 60)`}>
          <g className="ls-a" style={{ transformOrigin: '50% 100%', animation: `ls-sway-wide ${2.5 + i * 0.25}s ease-in-out ${i * 0.2}s infinite` }}>
            <path d="M0 0 v-11 M0 -4 l-4 -7 M0 -6 l4 -6" stroke="#2f6b43" strokeWidth="1.4" strokeLinecap="round" />
          </g>
        </g>
      ))}

      {/* Back seamless haor water layer */}
      <path className="ls-v" d={wavePath(66, 2.8)} fill="#56a6d4" opacity=".68" style={{ animation: 'ls-wave 5.5s linear infinite' }} />
      {/* Raindrop ripples expanding on the water */}
      {[[62, 74, 0], [218, 79, 1.3], [116, 94, 0.7], [254, 96, 2.1]].map(([x, y, d], i) => (
        <ellipse
          key={i}
          className="ls-a"
          cx={x}
          cy={y}
          rx="11"
          ry="3"
          fill="none"
          stroke="#e0f2fe"
          strokeWidth="1.1"
          style={{ transformOrigin: 'center', animation: `ls-ripple 2.8s ease-out ${d}s infinite` }}
        />
      ))}

      {/* Mid seamless water layer */}
      <path className="ls-v" d={wavePath(76, 3.2)} fill="#3b8dc2" opacity=".72" style={{ animation: 'ls-wave-rev 4.4s linear infinite' }} />

      {/* Iconic wooden haor boat with expressive rowing boatman (মাঝি), passenger, chhoi & animated oar */}
      <g transform="translate(148 73)">
        <g className="ls-a" style={{ transformOrigin: '0px 4px', animation: 'ls-bob 2.8s ease-in-out infinite' }}>
          {/* Soft trailing wake */}
          <ellipse className="ls-a" cx="-31" cy="4" rx="15" ry="2.3" fill="#e0f2fe" style={{ transformOrigin: 'center', animation: 'ls-wake 2.2s ease-in-out infinite' }} />

          {/* Passenger peeking inside the bamboo chhoi (with blinking eyes & smile) */}
          <g transform="translate(-12 -4)">
            <g className="ls-a" style={{ transformOrigin: '0px 0px', animation: 'ls-head-nod 3.6s ease-in-out .6s infinite' }}>
              <path d="M-5 2 Q0 -5 5 2 Z" fill="#0f766e" />
              <circle cx="0" cy="-6" r="4.6" fill="#a86d3d" />
              {/* Hair / headscarf */}
              <path d="M-4.8 -6 Q0 -12 4.8 -6 Q3 -9.5 0 -9.5 Q-3 -9.5 -4.8 -6 Z" fill="#1e1b18" />
              <circle cx="-2.1" cy="-5.2" r=".85" fill="#f43f5e" opacity=".28" />
              <circle cx="2.1" cy="-5.2" r=".85" fill="#f43f5e" opacity=".28" />
              <g className="ls-a" style={{ transformOrigin: '0px -6.3px', animation: 'ls-blink 5.2s ease-in-out 1.4s infinite' }}>
                <ellipse cx="-1.6" cy="-6.3" rx=".95" ry="1.05" fill="#ffffff" />
                <circle cx="-1.5" cy="-6.3" r=".55" fill="#1e120a" />
                <ellipse cx="1.6" cy="-6.3" rx=".95" ry="1.05" fill="#ffffff" />
                <circle cx="1.7" cy="-6.3" r=".55" fill="#1e120a" />
              </g>
              <path d="M-1.5 -4 Q0 -2.6 1.5 -4" stroke="#3b1d0d" strokeWidth=".75" fill="none" strokeLinecap="round" />
            </g>
          </g>

          {/* Expressive Boatman / Majhi (মাঝি) seated & rowing the boat */}
          <g transform="translate(18 -2)">
            <g className="ls-a" style={{ transformOrigin: '0px 0px', animation: 'ls-row-body 2.1s ease-in-out infinite' }}>
              {/* Torso (white kurta) */}
              <path d="M-5.5 -14 Q0 -16 5.5 -14 L6.5 1 H-6.5 Z" fill="#f8fafc" stroke="#cbd5e1" strokeWidth=".6" />
              {/* Red-checkered gamchha over shoulder */}
              <path d="M-5 -13.5 L-1 -3 L2 -4 L-2 -14 Z" fill="#dc2626" opacity=".9" />
              {/* Boatman head with blinking eyes, brows, smile & nose */}
              <g className="ls-a" style={{ transformOrigin: '0px -15px', animation: 'ls-head-nod 2.1s ease-in-out infinite' }}>
                <circle cx="0" cy="-20.5" r="6.2" fill="#995d2f" />
                {/* Ears */}
                <circle cx="-6.1" cy="-20.2" r="1.2" fill="#8b5227" />
                <circle cx="6.1" cy="-20.2" r="1.2" fill="#8b5227" />
                {/* Hair peeking under gamchha/mathal */}
                <path d="M-6 -22 Q0 -27.5 6 -22 Z" fill="#1c1917" />
                {/* Warm cheeks */}
                <circle cx="-3.1" cy="-19.1" r="1.15" fill="#fb7185" opacity=".3" />
                <circle cx="3.1" cy="-19.1" r="1.15" fill="#fb7185" opacity=".3" />
                {/* Eyebrows */}
                <path d="M-3.4 -22.7 Q-2 -23.6 -.7 -22.7 M.7 -22.7 Q2 -23.6 3.4 -22.7" stroke="#24160b" strokeWidth=".85" fill="none" strokeLinecap="round" />
                {/* Blinking eyes with catchlights */}
                <g className="ls-a" style={{ transformOrigin: '0px -20.8px', animation: 'ls-blink 4s ease-in-out infinite' }}>
                  <ellipse cx="-2.1" cy="-20.8" rx="1.25" ry="1.35" fill="#ffffff" />
                  <circle cx="-1.75" cy="-20.8" r=".72" fill="#1c1008" />
                  <circle cx="-1.5" cy="-21.1" r=".25" fill="#ffffff" />
                  <ellipse cx="2.1" cy="-20.8" rx="1.25" ry="1.35" fill="#ffffff" />
                  <circle cx="2.45" cy="-20.8" r=".72" fill="#1c1008" />
                  <circle cx="2.7" cy="-21.1" r=".25" fill="#ffffff" />
                </g>
                {/* Small nose */}
                <path d="M0 -20.2 Q.7 -19.2 0 -18.8" stroke="#6b3e1f" strokeWidth=".65" fill="none" strokeLinecap="round" />
                {/* Animated warm smiling mouth */}
                <path className="ls-a" d="M-2.4 -17.5 Q0 -15.3 2.4 -17.5" stroke="#3b1d0d" strokeWidth=".9" fill="#fca5a5" fillOpacity=".45" strokeLinecap="round" style={{ transformOrigin: '0px -17.5px', animation: 'ls-smile 2.1s ease-in-out infinite' }} />
                {/* Woven mathal bamboo hat */}
                <path d="M-11.5 -23.8 Q0 -33 11.5 -23.8 Z" fill="#daa453" stroke="#926323" strokeWidth=".85" />
                <path d="M-11 -23.8 H11" stroke="#b47e2f" strokeWidth="1" />
                <path d="M-6 -27.5 Q0 -26 6 -27.5" stroke="#a66f25" strokeWidth=".7" fill="none" />
              </g>

              {/* Animated arms actually gripping & rowing the oar (বৈঠা) */}
              <g transform="translate(2 -10)">
                <g className="ls-a" style={{ transformOrigin: '0px 0px', animation: 'ls-oar 2.1s ease-in-out infinite' }}>
                  {/* Oar shaft & wide paddle blade */}
                  <line x1="2" y1="6" x2="-9" y2="-13" stroke="#4a2e1a" strokeWidth="1.45" strokeLinecap="round" />
                  <line x1="2" y1="6" x2="10" y2="18" stroke="#4a2e1a" strokeWidth="1.75" strokeLinecap="round" />
                  <ellipse cx="11.5" cy="20" rx="2.6" ry="5" transform="rotate(-32 11.5 20)" fill="#5c3921" />
                  {/* Front arm & hand gripping oar */}
                  <path d="M2 -1 Q-2 -4 -6 -8" stroke="#995d2f" strokeWidth="2.3" fill="none" strokeLinecap="round" />
                  <circle cx="-6" cy="-8" r="1.4" fill="#8b5227" />
                  {/* Lower arm & hand gripping oar */}
                  <path d="M-2 1 Q1 3 3 6" stroke="#8b5227" strokeWidth="2.3" fill="none" strokeLinecap="round" />
                  <circle cx="3" cy="6" r="1.4" fill="#995d2f" />
                </g>
              </g>
            </g>
          </g>

          {/* Hull */}
          <path d="M-32 0 Q0 12 32 0 Q10 -4 -14 -4 Z" fill="#5b3920" />
          <path d="M-26 0 Q0 7 26 0" stroke="#855834" strokeWidth="1" fill="none" />
          {/* Bamboo curved roof (ছই) leaving front open so passenger peeks out */}
          <path d="M-20 -3 Q-6 -18 8 -3 Z" fill="#c0955a" />
          <path d="M-15 -3 Q-6 -14 3 -3" stroke="#8c6738" strokeWidth=".9" fill="none" />
        </g>
      </g>

      {/* Front seamless haor wave layer */}
      <path className="ls-v" d={wavePath(90, 3.6)} fill="#2872a6" opacity=".82" style={{ animation: 'ls-wave 3.4s linear infinite' }} />
      {/* Sunlit water-glint sparkles */}
      {[[42, 86, 0], [96, 98, 0.8], [184, 88, 1.4], [244, 102, 0.4], [134, 104, 1.9]].map(([x, y, d], i) => (
        <rect
          key={i}
          className="ls-a"
          x={x}
          y={y}
          width="14"
          height="1.6"
          rx="1"
          fill="#e0f2fe"
          style={{ transformOrigin: 'center', animation: `ls-glint ${2.2 + (i % 3) * 0.4}s ease-in-out ${d}s infinite` }}
        />
      ))}

      {/* Delicate falling monsoon rain streaks */}
      {[28, 72, 118, 166, 212, 260, 290].map((x, i) => (
        <line
          key={x}
          className="ls-v"
          x1={x}
          y1="0"
          x2={x - 5}
          y2="14"
          stroke="#e8f5fd"
          strokeWidth="1"
          strokeLinecap="round"
          style={{ animation: `ls-rain ${1.45 + (i % 3) * 0.28}s linear ${(i * 0.23) % 1.4}s infinite` }}
        />
      ))}
    </svg>
  );

  // Dacope — Tidal Coast & Sundarbans
  return (
    <svg viewBox="0 0 300 112" preserveAspectRatio="xMidYMid slice" className="h-full w-full">
      <defs>
        <linearGradient id="ls-g3" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#d9f1ec" />
          <stop offset="62%" stopColor="#bce4dc" />
          <stop offset="100%" stopColor="#9ed5cb" />
        </linearGradient>
        <radialGradient id="ls-g3-sun" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#fffbe8" stopOpacity="1" />
          <stop offset="60%" stopColor="#fde68a" stopOpacity=".55" />
          <stop offset="100%" stopColor="#fde68a" stopOpacity="0" />
        </radialGradient>
      </defs>
      <rect width="300" height="112" fill="url(#ls-g3)" />

      {/* Warm coastal sun glow */}
      <g transform="translate(216 32)">
        <circle className="ls-a" r="24" fill="#fef3c7" opacity=".32" style={{ transformOrigin: 'center', animation: 'ls-halo 4.2s ease-out infinite' }} />
        <circle r="30" fill="url(#ls-g3-sun)" opacity=".75" />
        <circle className="ls-a" r="11.5" fill="#fef08a" opacity=".92" style={{ transformOrigin: 'center', animation: 'ls-sun 4s ease-in-out infinite' }} />
      </g>

      {/* Drifting coastal clouds */}
      <g className="ls-v" style={{ animation: 'ls-cloud 28s linear -10s infinite' }} opacity=".7">
        <path d="M0 22 Q12 13 26 17 Q38 10 52 17 Q62 16 66 22 Z" fill="#f3fbf9" />
      </g>
      <g className="ls-v" style={{ animation: 'ls-cloud-slow 36s linear -14s infinite' }} opacity=".48">
        <path d="M0 36 Q10 30 22 33 Q32 27 44 33 Q52 32 56 36 Z" fill="#e6f6f2" />
      </g>

      {/* Coastal soaring gulls */}
      <g className="ls-v" style={{ animation: 'ls-bird-fly 18s linear -8s infinite' }}>
        <g transform="translate(0 22)"><Bird scale={0.95} dur={0.62} color="#1f4e45" opacity={0.62} /></g>
        <g transform="translate(-16 28)"><Bird scale={0.75} dur={0.56} delay={0.22} color="#1f4e45" opacity={0.48} /></g>
      </g>

      {/* Distant cruising coastal fishing boat with tiny expressive fisher */}
      <g className="ls-v" style={{ animation: 'ls-cruise 22s linear -6s infinite' }}>
        <g transform="translate(0 64)">
          <g className="ls-a" style={{ transformOrigin: '0px 2px', animation: 'ls-bob 2.4s ease-in-out infinite' }}>
            {/* Tiny fisher at the stern with gamchha & blinking face */}
            <g transform="translate(-7 -2)">
              <path d="M-2.2 -5 H2.2 L2.5 0 H-2.5 Z" fill="#f8fafc" />
              <circle cx="0" cy="-7.6" r="2.6" fill="#9c6234" />
              <path d="M-2.6 -8.4 Q0 -10.8 2.6 -8.4 Z" fill="#dc2626" />
              <circle cx="-.8" cy="-7.6" r=".4" fill="#1e120a" />
              <circle cx=".9" cy="-7.6" r=".4" fill="#1e120a" />
              <path d="M-.9 -6.5 Q0 -5.9 .9 -6.5" stroke="#3b1d0d" strokeWidth=".45" fill="none" />
            </g>
            <path d="M-15 0 Q0 5 15 0 L10 -2.4 H-10 Z" fill="#29524c" opacity=".9" />
            <path d="M2 -2.4 V-12 L10 -3.5 Z" fill="#fbfaf5" opacity=".92" />
          </g>
        </g>
      </g>

      {/* Sundarbans mangrove clusters swaying in the coastal breeze */}
      {[[28, 1.05], [64, 0.82], [246, 1.12], [280, 0.86]].map(([x, s], i) => (
        <g key={x} transform={`translate(${x} 67) scale(${s})`}>
          {/* Stilt roots */}
          <path d="M0 0 l-7 13 M0 0 l7 13 M0 0 l-2.5 13 M0 0 l2.5 13" stroke="#4f3d2d" strokeWidth="1.35" strokeLinecap="round" />
          <g className="ls-a" style={{ transformOrigin: '0px 2px', animation: `ls-sway ${3.2 + i * 0.35}s ease-in-out ${i * 0.25}s infinite` }}>
            <ellipse cx="-3" cy="-8" rx="14" ry="10.5" fill="#256244" />
            <ellipse cx="5" cy="-12" rx="10" ry="7.5" fill="#327c57" />
            <ellipse cx="2" cy="-14" rx="6" ry="4.5" fill="#46966d" opacity=".7" />
          </g>
        </g>
      ))}

      {/* Coastal salt-pan embankment & glistening salt heaps */}
      <path d="M84 72 H214 V82 H84 Z" fill="#d8c69d" />
      <path d="M84 72 H214" stroke="#f5ebd1" strokeWidth="1.2" opacity=".8" />
      {[96, 120, 144, 168, 192].map((x, i) => (
        <g key={x} transform={`translate(${x} 72)`}>
          <path
            className="ls-a"
            d="M0 0 l7 -6.5 l7 6.5 Z"
            fill="#fdfcf8"
            style={{ transformOrigin: '50% 100%', animation: `ls-shimmer ${2.1 + i * 0.32}s ease-in-out ${i * 0.25}s infinite` }}
          />
        </g>
      ))}

      {/* Multi-layer looping tidal waves */}
      <path className="ls-v" d={wavePath(76, 3.0)} fill="#54b1a3" opacity=".62" style={{ animation: 'ls-wave 5.2s linear infinite' }} />
      <path className="ls-v" d={wavePath(84, 3.3)} fill="#399789" opacity=".72" style={{ animation: 'ls-wave-rev 4.1s linear infinite' }} />
      <path className="ls-v" d={wavePath(94, 3.6)} fill="#267d71" opacity=".84" style={{ animation: 'ls-wave 3.3s linear infinite' }} />

      {/* Sparkling tidal glints */}
      {[[36, 86, 0.2], [108, 92, 0.9], [174, 88, 1.5], [228, 98, 0.4], [64, 102, 1.2], [148, 104, 2.0]].map(([x, y, d], i) => (
        <rect
          key={i}
          className="ls-a"
          x={x}
          y={y}
          width="15"
          height="1.6"
          rx="1"
          fill="#d9fbf5"
          style={{ transformOrigin: 'center', animation: `ls-glint ${2.3 + (i % 3) * 0.45}s ease-in-out ${d}s infinite` }}
        />
      ))}

      {/* Soft coastal breeze particles drifting over the embankment */}
      {[[244, 52, 0], [202, 60, 1.4], [140, 56, 2.6], [88, 48, 0.8]].map(([x, y, d], i) => (
        <circle
          key={i}
          className="ls-v"
          cx={x}
          cy={y}
          r={i % 2 === 0 ? 1.4 : 1.0}
          fill="#ecfdf5"
          style={{ animation: `ls-breeze ${4.8 + i * 0.6}s ease-in-out ${d}s infinite` }}
        />
      ))}
    </svg>
  );
}

// The 16 days the card checked: high–low bars, rain below, and the flowering heat limit.
function ForecastBars({ days, sim, lang, T }) {
  if (!days?.length) return null;
  const W = 300, H = 92, top = 6, tH = 52, rainTop = 66, rH = 20;
  const hi = Math.max(38, ...days.map((d) => d.tmax ?? 0)), lo = Math.min(...days.map((d) => d.tmin ?? d.tmax ?? 20)) - 2;
  const y = (t) => top + tH - ((t - lo) / (hi - lo)) * tH;
  const maxRain = Math.max(10, ...days.map((d) => d.rain ?? 0));
  const bw = W / days.length;
  const tone = (t) => (t >= (HEAT_LIMIT ?? 99) ? '#dc2626' : t >= 33 ? '#f59e0b' : t >= 26 ? '#eab308' : '#38bdf8');
  return (
    <figure className="mt-3 rounded-xl bg-canvas px-2 pb-1.5 pt-2">
      <figcaption className="flex items-center justify-between px-1 text-[11px] text-muted">
        <span>{T('১৬ দিন: সর্বোচ্চ–সর্বনিম্ন তাপ, বৃষ্টি', '16 days: high–low, rain')}</span>
        {HEAT_LIMIT && <span className="inline-flex items-center gap-1"><span className="inline-block h-0 w-3 border-t-2 border-dashed border-red-500" />{T(`ফুলের সময় তাপসীমা ${bnDigits(HEAT_LIMIT)}°`, `Flowering limit ${HEAT_LIMIT}°`)}</span>}
      </figcaption>
      <svg viewBox={`0 0 ${W} ${H}`} className="mt-1 h-auto w-full" role="img" aria-label={T('আগামী ১৬ দিনের তাপ ও বৃষ্টির চার্ট', 'Chart of the next 16 days of temperature and rain')}>
        {HEAT_LIMIT && HEAT_LIMIT <= hi && <path d={`M0 ${y(HEAT_LIMIT)} H${W}`} stroke="#ef4444" strokeWidth="1.2" strokeDasharray="4 4" className="ls-a" style={{ animation: 'ls-dash 1.6s linear infinite' }} />}
        {days.map((d, i) => {
          const x = i * bw + bw * 0.22, w = bw * 0.56;
          const a = y(d.tmax ?? lo), b = y(d.tmin ?? (d.tmax ?? lo) - 8);
          const r = ((d.rain ?? 0) / maxRain) * rH;
          return (
            <g key={d.d}>
              <title>{`${d.d}: ${d.tmax ?? '–'}° / ${d.tmin ?? '–'}°, ${d.rain ?? 0} mm${sim ? ' (simulated)' : ''}`}</title>
              <rect className="ls-bar ls-a" x={x} y={a} width={w} height={Math.max(2, b - a)} rx={w / 2} fill={tone(d.tmax ?? 0)} style={{ transformOrigin: '50% 100%', animation: `ls-grow .7s cubic-bezier(.2,.8,.2,1) ${i * 35}ms both` }} />
              {r > 0.3 && <rect className="ls-bar ls-a" x={x} y={rainTop} width={w} height={r} rx="1.5" fill="#3b82f6" opacity=".75" style={{ transformOrigin: '50% 0%', animation: `ls-grow .7s ease-out ${300 + i * 35}ms both` }} />}
            </g>
          );
        })}
        <path d={`M0 ${rainTop - 1} H${W}`} stroke="#cbd5d1" strokeWidth=".6" />
        {days.every((d) => !(d.rain > 0.3)) && <text x={W / 2} y={rainTop + 12} fontSize="8.5" fill="#6b7a72" textAnchor="middle">{T('এই ১৬ দিনে বৃষ্টির পূর্বাভাস নেই', 'No rain in these 16 days')}</text>}
        <text x="2" y={H - 1} fontSize="8" fill="#6b7a72">{fmtDate(parseD(days[0].d), lang)}</text>
        <text x={W - 2} y={H - 1} fontSize="8" fill="#6b7a72" textAnchor="end">{fmtDate(parseD(days[days.length - 1].d), lang)}</text>
      </svg>
    </figure>
  );
}
const parseD = (s) => { const [Y, M, D] = s.split('-').map(Number); return new Date(Y, M - 1, D); };
const HZ_ICON = { heat: Thermometer, cold: Snowflake, rain: CloudRain, flood: Waves, haor_flash_flood: Waves, water: AlertTriangle };

const ageText = (t, T) => { const m = Math.max(0, Math.round((Date.now() - t) / 60000)); return m < 60 ? T(`${bnDigits(m)} মি আগে`, `${m} min ago`) : T(`${bnDigits(Math.round(m / 60))} ঘণ্টা আগে`, `${Math.round(m / 60)} h ago`); };
const store = () => { try { return window.localStorage; } catch { return null; } };

function Sim() {
  const { T } = useStore();
  return <span className="ml-1 rounded border border-dashed border-clay-300 bg-clay-50 px-1 py-px align-middle text-[10.5px] font-bold uppercase tracking-wide text-clay-700">{T('অনুকরণ', 'Simulated')}</span>;
}

function usePlace(p, lat, lon) {
  const [st, setSt] = useState({ wx: undefined, river: null });
  const cell = glofasCells.upazilas[p.id] ?? null;
  useEffect(() => {
    let alive = true;
    if (!Number.isFinite(lat)) return undefined;
    const todayISO = iso(todayDhaka());
    withSavedCopy(() => fetchLiveWeather(lat, lon), store(), `${STORAGE_PREFIX}.wx.${lat.toFixed(2)},${lon.toFixed(2)}`, { rebase: (w) => rebaseWeather(w, todayISO) })
      .then((wx) => { if (alive) setSt((x) => ({ ...x, wx: wx || null })); });
    if (cell?.applies) withSavedCopy(() => fetchRiverForecast(cell.cell[0], cell.cell[1]), store(), `${STORAGE_PREFIX}.river.${cell.cell.join(',')}`)
      .then((r) => { if (alive) setSt((x) => ({ ...x, river: r })); });
    return () => { alive = false; };
  }, [lat, lon, cell]);
  return { ...st, cell };
}

export default function LiveStrip() {
  const { T, s } = useStore();
  const [sim, setSim] = useState(false);
  return (
    <section aria-labelledby="live-strip-h" className="page-shell py-12 sm:py-16">
      <style>{LS_CSS}</style>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="inline-flex items-center gap-2 text-[13px] font-bold uppercase tracking-wide text-primary-700"><span className="relative inline-flex h-2.5 w-2.5"><span className="ls-ping absolute inset-0 rounded-full bg-emerald-500" style={{ animation: 'ls-ping 1.6s ease-out infinite' }} /><span className="relative h-2.5 w-2.5 rounded-full bg-emerald-500" /></span>{T('এখনকার পূর্বাভাস, তিন জায়গায়', 'Live now, in three places')}</p>
          <h2 id="live-strip-h" className="mt-1 font-display text-[28px] font-bold leading-tight sm:text-[36px]">{T('কৃষক নিজের জমিতে যা দেখেন', 'What a farmer sees on their own field')}</h2>
          <p className="mt-1 max-w-2xl text-[14.5px] text-muted">{T('আগামী ১৬ দিনের পূর্বাভাস প্রতিটি নমুনা কৃষকের বোরো জমির নিয়মে চালানো। কৃষক নমুনা; আবহাওয়া আর নদী আসল।', 'The next 16 days of forecast run through each sample farmer’s Boro field rules. The farmers are sample; the weather and river are real.')}</p>
        </div>
        <button type="button" aria-pressed={sim} onClick={() => setSim(!sim)}
          className={`inline-flex min-h-[44px] items-center gap-2 rounded-full px-4 text-[14px] font-semibold ring-1 transition ${sim ? 'bg-clay-700 text-white ring-clay-700' : 'bg-white text-ink ring-border hover:ring-clay-300'}`}>
          <FlaskConical size={16} aria-hidden />{sim ? T('অনুকরণ চলছে: বন্ধ করুন', 'Simulation on: turn off') : T('এপ্রিলের গরম, ফুল আসার সময়', 'April heat at flowering')}
        </button>
      </div>
      {sim && <p className="mt-3 rounded-xl border border-dashed border-clay-300 bg-clay-50 px-3 py-2 text-[13.5px] text-clay-700">{T(
        'অনুকরণ: "আজ" ধরা হয়েছে বোরোর ফুল আসার ৩ দিন আগে, আর তিন দিন তাপমাত্রা ফসলের সীমার ওপরে বসানো। এটি পূর্বাভাস নয়; বদলানো প্রতিটি সংখ্যায় "অনুকরণ" লেখা।',
        'Simulated: "today" is set 3 days before Boro flowering, and three days are lifted above the crop’s heat limit. This is not a forecast; every number it changed is marked Simulated.')}</p>}
      <div className="mt-5 grid gap-4 md:grid-cols-3">
        {DEMO_PLACES.map((p) => <PlaceCard key={p.id} p={p} sim={sim} lang={s.lang} />)}
      </div>
      <TrustChain />
      <p className="mt-4 text-[12.5px] leading-5 text-muted">
        {T('উৎস: ', 'Sources: ')}
        <a className="underline underline-offset-2" href="https://open-meteo.com/" target="_blank" rel="noreferrer">Open-Meteo {T('পূর্বাভাস', 'forecast')}<ExternalLink size={10} className="ml-0.5 inline" aria-hidden /></a>
        {' · '}<a className="underline underline-offset-2" href="https://www.globalfloods.eu/" target="_blank" rel="noreferrer">GloFAS v4 {T('নদীর প্রবাহ', 'river flow')}<ExternalLink size={10} className="ml-0.5 inline" aria-hidden /></a>
        {' · '}{T('বাংলাদেশ আবহাওয়া অধিদপ্তরের ভারী বৃষ্টি ও তাপপ্রবাহের সীমা', 'BMD heavy-rain and heatwave limits')}
        {' · '}{T('ফসলের তাপ-সীমা: BRRI / FAO-56 মানদণ্ড', 'crop heat limits: BRRI / FAO-56 standards')}
      </p>
    </section>
  );
}

function PlaceCard({ p, sim, lang }) {
  const { T, L, farmerOf, dispatch } = useStore();
  const navigate = useNavigate();
  const f = farmerOf(p.farmerId);
  const upz = UPAZILAS[p.id];
  const { wx, river, cell } = usePlace(p, f?.lat, f?.lon);
  const today = todayDhaka();
  const plantT = seasonPlantT(CROP, today);
  const view = useMemo(() => {
    if (!wx) return null;
    const next16 = (w, t) => (w.days ?? []).filter((x) => parseD(x.d) > t).slice(0, 16);
    if (!sim) return { ...placeBrief({ wx, river, riverCell: cell, today, crop: CROP, plantT, field: p.field }), today, changed: null, days: next16(wx, today) };
    const s = simulateFloweringHeat({ wx, crop: CROP, plantT });
    if (!s) return null;
    // The river is left out of the simulation: its live flow belongs to today, not to the simulated April day.
    return { ...placeBrief({ wx: s.wx, today: s.today, crop: CROP, plantT, field: p.field }), today: s.today, changed: s.changed, days: next16(s.wx, s.today) };
  }, [wx, river, cell, sim, today, plantT, p.field]);
  const open = () => { dispatch({ type: 'chooseFarmer', id: p.farmerId }); navigate('/farmer'); };
  const hz = view?.hz?.hazards ?? [];
  return (
    <article className={`ls-card flex flex-col overflow-hidden rounded-2xl bg-white shadow-xs ring-1 ${sim ? 'ring-clay-300' : 'ring-border/80'}`}>
      <div className="ls-scene relative h-[112px] overflow-hidden" aria-hidden="true">
        <PlaceScene id={p.id} />
        <span className="absolute left-3 top-2.5 inline-flex items-center gap-1.5 rounded-full bg-white/88 px-2.5 py-0.5 text-[10.5px] font-bold uppercase tracking-wide text-ink shadow-sm backdrop-blur-sm ring-1 ring-black/5">
          {sim ? <><FlaskConical size={11} className="text-clay-700" />{T('অনুকরণ', 'Simulated')}</>
            : wx ? <><span className="relative inline-flex h-2 w-2">{!wx.saved && <span className="ls-ping absolute inset-0 rounded-full bg-emerald-500" style={{ animation: 'ls-ping 1.8s ease-out infinite' }} />}<span className={`relative h-2 w-2 rounded-full ${wx.saved ? 'bg-amber-500' : 'bg-emerald-500'}`} /></span>{wx.saved ? T('রাখা কপি', 'Saved copy') : T('লাইভ', 'Live')}{wx.fetched ? ` · ${ageText(wx.fetched, T)}` : ''}</>
              : <><span className="ls-ping h-2 w-2 rounded-full bg-primary-500" style={{ animation: 'ls-ping 1.4s ease-out infinite' }} />{T('আসছে', 'Loading')}</>}
        </span>
        <span className="absolute bottom-1.5 right-2.5 rounded-full bg-black/30 px-2 py-0.5 text-[9.5px] font-medium text-white/95 backdrop-blur-[2px]">{T('চিত্র', 'Illustration')}</span>
      </div>
      <div className="flex flex-1 flex-col p-4">
      <div className="flex items-start justify-between gap-2">
        <div>
          <h3 className="text-[17px] font-bold">{L(upz?.name)}</h3>
          <p className="text-[13px] text-muted">{L(p.kind)}</p>
        </div>
        <Tags list={sim ? ['MODEL', 'RULE'] : ['MODEL', 'RULE', 'DEMO']} />
      </div>
      <p className="mt-1 text-[13px] text-muted">{T('নমুনা কৃষক', 'Sample farmer')}: {L(f?.name)} · {cropName('boro', lang)}</p>
      {wx === undefined ? <p className="mt-3 text-[14px] text-muted">{T('পূর্বাভাস আসছে…', 'Fetching the forecast…')}</p>
        : !view ? <p className="mt-3 text-[14px] text-muted">{T('পূর্বাভাস পাওয়া যায়নি, তাই এখন দেখা হয়নি।', 'The forecast could not be fetched, so it is not checked now.')}</p>
          : (
            <>
              <dl className="mt-3 grid grid-cols-3 gap-2 text-center">
                <div className="rounded-xl bg-canvas px-1.5 py-2"><dt className="text-[11.5px] text-muted">{T('আজ', 'Today')}</dt><dd className="text-[13px] font-bold">{fmtDate(view.today, lang)}{sim && <Sim />}</dd></div>
                <div className="rounded-xl bg-canvas px-1.5 py-2"><dt className="text-[11.5px] text-muted">{T('সর্বোচ্চ তাপ', 'Hottest day')}</dt><dd className="text-[15px] font-bold tabular">{view.maxT == null ? '–' : `${num(Math.round(view.maxT * 10) / 10, lang)}°`}{sim && <Sim />}</dd></div>
                <div className="rounded-xl bg-canvas px-1.5 py-2"><dt className="text-[11.5px] text-muted">{T('১৬ দিনে বৃষ্টি', 'Rain, 16 days')}</dt><dd className="text-[15px] font-bold tabular">{view.rain16 == null ? '–' : T(`${bnDigits(view.rain16)} মিমি`, `${view.rain16} mm`)}</dd></div>
              </dl>
              <ForecastBars days={view.days} sim={sim} lang={lang} T={T} />
              <ul className="mt-3 flex flex-wrap gap-1.5" aria-label={T('ঝুঁকি', 'Risks')}>
                {hz.length ? hz.map((h) => (
                  <li key={h.id} className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[12.5px] font-semibold ${h.severity === 'high' ? 'bg-red-100 text-red-800' : 'bg-amber-100 text-amber-900'}`}>
                    {(() => { const I = HZ_ICON[h.id] ?? AlertTriangle; return <I size={13} aria-hidden />; })()}{L(HAZARD_NAMES[h.id])}{h.daysAhead != null && h.daysAhead > 0 ? T(` · ${bnDigits(h.daysAhead)} দিনে`, ` · in ${h.daysAhead}d`) : ''}{sim && h.id === 'heat' && <Sim />}
                  </li>
                )) : <li className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 text-[12.5px] font-semibold text-emerald-900"><ShieldCheck size={13} aria-hidden />{T('দেখা কোনো ঝুঁকি নেই', 'No risk found')}</li>}
              </ul>
              {!sim && !cell?.applies && <p className="mt-2 text-[12px] text-muted">{T('নদীর প্রবাহ এখানে দেখা হয় না (জোয়ার-ভাটার এলাকা)।', 'River flow is not checked here (tidal).')}</p>}
              {wx?.saved && <p className="mt-2 text-[12px] text-muted">{T('ফোনে রাখা কপি থেকে।', 'From the saved copy on this device.')}</p>}
            </>
          )}
      <button type="button" onClick={open} className="mt-auto inline-flex min-h-[44px] items-center justify-center gap-1.5 self-start pt-3 text-[14.5px] font-semibold text-primary-800 hover:underline">
        {T('এই জমিটি খুলুন', 'Open this farm')}<ArrowRight size={16} aria-hidden />
      </button>
      </div>
    </article>
  );
}

// What the app calculates, what it cites, and what an AI writes, kept apart on every card.
function TrustChain() {
  const { T } = useStore();
  const steps = [
    [Calculator, T('হিসাব', 'Calculated'), T('পূর্বাভাস, নদীর প্রবাহ আর মাটির সংখ্যা নিয়মে চালানো: একই ইনপুটে একই উত্তর।', 'Forecast, river flow and soil numbers run through fixed rules: same input, same answer.'), ['MODEL', 'RULE']],
    [BookOpenCheck, T('উদ্ধৃতি', 'Cited'), T('পরামর্শের পাশে উৎসের নিজের কথা, পাতা আর লিংকসহ।', 'Advice sits next to the source’s own words, with page and link.'), ['RECORD']],
    [Sparkles, T('এআই', 'AI'), T('এআই শুধু সহজ ভাষায় বলে; প্রতিটি সংখ্যা হিসাবের সঙ্গে মিলিয়ে দেখা হয়।', 'AI only puts it in plain words; every number it writes is checked against the calculation.'), ['AI']],
  ];
  return (
    <ol className="mt-6 grid gap-2 sm:grid-cols-3" aria-label={T('হিসাব থেকে উদ্ধৃতি থেকে এআই', 'Calculated, then cited, then AI')}>
      {steps.map(([Icon, title, body, tags], i) => (
        <li key={title} className="ls-card relative rounded-2xl bg-canvas p-3.5 ring-1 ring-border/70">
          <div className="flex items-center gap-2">
            <span className="grid h-8 w-8 place-items-center rounded-full bg-white text-primary-800 ring-1 ring-border"><Icon size={16} aria-hidden /></span>
            <span className="text-[15px] font-bold">{title}</span>
            <span className="ml-auto"><Tags list={tags} /></span>
          </div>
          <p className="mt-1.5 text-[13px] leading-5 text-muted">{body}</p>
          {i < steps.length - 1 && <span className="absolute -right-3 top-1/2 z-10 hidden h-6 w-6 -translate-y-1/2 place-items-center rounded-full bg-white text-primary-700 shadow ring-1 ring-border sm:grid" aria-hidden><ArrowRight size={13} className="ls-a" style={{ animation: 'ls-flow 1.6s ease-in-out infinite' }} /></span>}
        </li>
      ))}
    </ol>
  );
}
