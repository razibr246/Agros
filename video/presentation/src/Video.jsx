import React from 'react';
import {
  AbsoluteFill, Audio, Img, OffthreadVideo, Sequence, interpolate, interpolateColors, spring, staticFile, useCurrentFrame, useVideoConfig, Easing,
} from 'remotion';
import { loadFont as loadBaloo } from '@remotion/google-fonts/Baloo2';
import { loadFont as loadInter } from '@remotion/google-fonts/Inter';
import scenes from './script.json';
import timing from './timing.json';

const { fontFamily: DISPLAY } = loadBaloo('normal', { weights: ['600', '700', '800'] });
const { fontFamily: BODY } = loadInter('normal', { weights: ['400', '500', '600', '700'] });

export const FPS = 30;
const LEAD = 0.4;   // seconds before the voice starts in each scene
const TAIL = 0.6;   // seconds after it ends
const FADE = 12;    // frames

// Colours of the Agros mark: the flag's bottle green and red sun, gold paddy.
const C = {
  green: '#006a4e', deep: '#0b3d2c', leaf: '#2e9e5b', sun: '#e8333f', gold: '#f2b632',
  cream: '#fbf7ec', ink: '#14281d', mist: '#e6f2ea', sky: '#dff1f7',
};

const CAST = {
  farmer: { label: 'Rahim', role: 'Farmer' },
  officer: { label: 'Nusrat', role: 'Agriculture officer' },
  driver: { label: 'Truck driver', role: 'Live tracking' },
  coldstore: { label: 'Cold store owner', role: 'Stock & loans' },
  buyer: { label: 'Buyer', role: 'Market' },
  bank: { label: 'Bank officer', role: 'Escrow & loans' },
};

const isPitch = (id) => scenes.find((s) => s.id === id)?.set === 'pitch';
const leadOf = (id) => (isPitch(id) ? 0.25 : LEAD);   // the pitch runs tighter between scenes
const tailOf = (id) => (isPitch(id) ? 0.35 : TAIL);
export const sceneFrames = (id) => Math.ceil((leadOf(id) + timing[id].seconds + tailOf(id)) * FPS);
export const setScenes = (set = 'long') => scenes.filter((s) => (s.set || 'long') === set);
export const setFrames = (set = 'long') => setScenes(set).reduce((a, s) => a + sceneFrames(s.id), 0);
export const totalFrames = setFrames('long');

// ---------- small pieces ----------
// When each shot of a scene starts (frames from the scene's start): at the sentence that mentions its cue. Shots that
// share a sentence split that sentence's time; shots with no cue split the scene evenly.
const shotStarts = (s, dur) => {
  const caps = timing[s.id].captions;
  const idx = s.shots.map((sh) => (sh.cue ? caps.findIndex((c) => c.text.toLowerCase().includes(sh.cue.toLowerCase())) : -1));
  if (idx.slice(1).some((i) => i < 0)) return s.shots.map((_, i) => Math.round((dur * i) / s.shots.length));   // the first shot needs no cue
  return s.shots.map((_, i) => {
    if (i === 0) return 0;
    const same = idx.map((v, j) => (v === idx[i] ? j : -1)).filter((j) => j >= 0);
    const c = caps[idx[i]];
    const k = same.indexOf(i);
    return Math.round((leadOf(s.id) + c.start + ((c.end - c.start) * k) / same.length) * FPS);
  });
};
const shotAt = (starts, f) => { let k = 0; starts.forEach((st, i) => { if (f >= st) k = i; }); return k; };

// "1,364" counts up from 0; "24 / 24" counts its first number; words stay as they are.
const countUp = (big, p) => big.replace(/^[\d,]+/, (m) => {
  const n = Number(m.replace(/,/g, ''));
  return Math.round(n * p).toLocaleString('en-US');
});

const pop = (frame, fps, delay = 0, damping = 13) => spring({ frame: frame - delay, fps, config: { damping, mass: 0.7 } });

// ---------- nature: doyel birds and rice plants ----------
const Doyel = ({ f, i, dark }) => {
  const span = 2500;
  const speed = 2.3 + i * 0.55;
  const bx = ((f * speed + i * 830) % span) - 260;
  const by = 26 + i * 42 + Math.sin((f + i * 40) / 28) * 14;
  // side view: flap for ~1.3 s, then glide with wings held level
  const cyc = (f + i * 23) % 66;
  const flapping = cyc < 40;
  const ang = flapping ? -25 + Math.sin((cyc / 40) * Math.PI * 6) * 48 : -12;   // degrees, negative = up
  const scale = 0.8 - i * 0.13;
  const ink = dark ? '#e9f3ec' : '#141b17';
  const white = dark ? '#0b3d2c' : '#f4f4f0';
  // a pointed wing with fingered primaries, drawn pointing back from the shoulder, then rotated
  const WING = 'M0 0 C 6 -5, 18 -8, 32 -7 L 29 -4 L 33 -2 L 28 -1 L 31 2 L 24 2 C 16 4, 7 4, 0 3 Z';
  const shoulder = 'translate(4 -1)';
  return (
    <svg width="110" height="80" viewBox="-55 -40 110 80" style={{ position: 'absolute', left: bx, top: by, opacity: dark ? 0.8 : 0.95,
      transform: `scale(${scale}) rotate(${Math.sin((f + i * 9) / 30) * 3}deg)`, overflow: 'visible' }}>
      {/* far wing, a little lighter and lagging */}
      <path d={WING} fill={ink} opacity="0.55" transform={`${shoulder} scale(-1 1) rotate(${ang * 0.85 - 8})`} />
      {/* long tail */}
      <path d="M-8 1 L -32 -3 L -32 2 L -9 5 Z" fill={ink} />
      <path d="M-26 -2 L -32 -3 L -32 2 L -26 1.5 Z" fill={white} />
      {/* body, white belly, head and beak (flying right) */}
      <ellipse cx="2" cy="2" rx="13" ry="6" fill={ink} />
      <ellipse cx="4" cy="5" rx="8.5" ry="2.8" fill={white} />
      <circle cx="15" cy="-0.5" r="5" fill={ink} />
      <path d="M19 -1 L 26 0.6 L 19 1.8 Z" fill={ink} />
      {/* near wing with its white bar */}
      <g transform={`${shoulder} scale(-1 1) rotate(${ang})`}>
        <path d={WING} fill={ink} />
        <path d="M3 0 C 9 -2, 15 -3, 21 -3" stroke={white} strokeWidth="2.4" fill="none" strokeLinecap="round" />
      </g>
    </svg>
  );
};

// Rice plants in three depth layers: blades in two greens and a drooping golden panicle of single grains.
const RicePlants = ({ f, dark, layer }) => {
  const L = [
    { n: 58, y: 965, h: 52, s: 0.55, o: dark ? 0.35 : 0.55, blur: 1.2 },
    { n: 46, y: 1008, h: 74, s: 0.8, o: dark ? 0.5 : 0.85, blur: 0.4 },
    { n: 30, y: 1075, h: 112, s: 1.15, o: dark ? 0.65 : 1, blur: 0 },
  ][layer];
  const leaf = dark ? ['#1f6a49', '#2f7f58'] : ['#5f8f2a', '#7aa83a'];
  const grain = dark ? '#c9a74a' : '#e3a91f';
  const grainHi = dark ? '#e6c76a' : '#f6cf52';
  return (
    <g opacity={L.o} style={{ filter: L.blur ? `blur(${L.blur}px)` : undefined }}>
      {Array.from({ length: L.n }, (_, i) => {
        const seed = (i * 7919 + layer * 131) % 997;
        const x = (i / L.n) * 1990 - 30 + (seed % 23);
        const base = L.y + (seed % 11);
        const h = L.h * (0.85 + (seed % 30) / 100);
        const wind = Math.sin(f / 30 + i * 0.37 + layer) * 7 * L.s + Math.sin(f / 11 + i * 1.3) * 1.6 * L.s;
        const blades = [-0.55, -0.2, 0.15, 0.5];
        const tipX = x + wind + 6 * L.s; const tipY = base - h;
        // panicle bends over and hangs down
        const pc = { x: tipX + 14 * L.s + wind * 0.4, y: tipY + 4 * L.s };
        const pe = { x: tipX + 20 * L.s + wind * 0.6, y: tipY + 34 * L.s };
        const grains = Array.from({ length: 9 }, (_, k) => {
          const t = (k + 1) / 10;
          const gx = (1 - t) * (1 - t) * tipX + 2 * (1 - t) * t * pc.x + t * t * pe.x;
          const gy = (1 - t) * (1 - t) * tipY + 2 * (1 - t) * t * pc.y + t * t * pe.y;
          const side = k % 2 ? 1 : -1;
          return <ellipse key={k} cx={gx + side * 2.4 * L.s} cy={gy} rx={1.6 * L.s} ry={3.3 * L.s} fill={k % 3 ? grain : grainHi}
            transform={`rotate(${side * 25 + 20} ${gx + side * 2.4 * L.s} ${gy})`} />;
        });
        return (
          <g key={i}>
            {blades.map((b, k) => {
              const bh = h * (0.7 + ((seed + k * 13) % 25) / 100);
              const bx = x + b * 26 * L.s + wind * (0.8 + k * 0.1);
              return <path key={k} d={`M${x + b * 3} ${base} Q ${x + b * 12 * L.s + wind * 0.3} ${base - bh * 0.6} ${bx} ${base - bh}`}
                stroke={leaf[k % 2]} strokeWidth={2.6 * L.s + 0.6} fill="none" strokeLinecap="round" />;
            })}
            <path d={`M${x} ${base} Q ${x + wind * 0.3} ${base - h * 0.6} ${tipX} ${tipY}`} stroke={leaf[0]} strokeWidth={1.8 * L.s + 0.5} fill="none" />
            <path d={`M${tipX} ${tipY} Q ${pc.x} ${pc.y} ${pe.x} ${pe.y}`} stroke={dark ? '#9c8340' : '#b8862a'} strokeWidth={1.2 * L.s + 0.3} fill="none" />
            {grains}
          </g>
        );
      })}
    </g>
  );
};

const Backdrop = ({ tone = 'day' }) => {
  const f = useCurrentFrame();
  const sunY = interpolate(f, [0, 400], [40, 0], { extrapolateRight: 'clamp', easing: Easing.out(Easing.quad) });
  const drift = (f * 0.25) % 1920;
  const dark = tone === 'dark';
  return (
    <AbsoluteFill style={{ background: dark
      ? `radial-gradient(ellipse at 70% 20%, #11563f 0%, ${C.deep} 55%, #06231a 100%)`
      : `linear-gradient(180deg, ${C.sky} 0%, ${C.cream} 55%, #f3ecd6 100%)` }}>
      {/* sun rays, turning slowly */}
      <div style={{ position: 'absolute', right: 170 - 245, top: 90 + sunY - 245, width: 700, height: 700, borderRadius: '50%', opacity: dark ? 0.18 : 0.32,
        background: `repeating-conic-gradient(from ${f * 0.15}deg, ${dark ? '#ffd27a' : '#fff4c9'} 0deg 6deg, transparent 6deg 18deg)`,
        maskImage: 'radial-gradient(circle, #000 18%, transparent 68%)', WebkitMaskImage: 'radial-gradient(circle, #000 18%, transparent 68%)' }} />
      <div style={{ position: 'absolute', right: 170, top: 90 + sunY, width: 210, height: 210, borderRadius: '50%',
        background: `radial-gradient(circle at 40% 40%, #ff5c66, ${C.sun})`, boxShadow: `0 0 120px ${C.sun}55`, opacity: dark ? 0.9 : 0.85 }} />
      {/* clouds */}
      {[0, 1, 2].map((i) => (
        <div key={i} style={{ position: 'absolute', top: 70 + i * 70, left: ((i * 700 + drift) % 2300) - 300, width: 220 - i * 30, height: 46,
          borderRadius: 40, background: dark ? '#ffffff10' : '#ffffffcc', filter: 'blur(1px)' }} />
      ))}
      {/* doyel (magpie-robin) crossing the sky: flaps, then glides */}
      {[0, 1, 2].map((i) => <Doyel key={i} f={f} i={i} dark={dark} />)}
      {/* paddy hills */}
      <svg width="1920" height="1080" style={{ position: 'absolute', inset: 0 }}>
        <defs>
          <linearGradient id={`h1${tone}`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor={dark ? '#145c42' : '#cfe8c2'} /><stop offset="1" stopColor={dark ? '#0d4431' : '#9fd08f'} /></linearGradient>
          <linearGradient id={`h3${tone}`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor={dark ? '#0a3526' : '#f7cf5a'} /><stop offset="1" stopColor={dark ? '#062519' : '#e0a92a'} /></linearGradient>
        </defs>
        <path d={`M0 900 C 300 ${840 + Math.sin(f / 60) * 6} 520 880 820 860 S 1400 820 1920 870 L1920 1080 L0 1080 Z`} fill={`url(#h1${tone})`} opacity="0.95" />
        <path d="M0 960 C 380 920 700 980 1100 950 S 1640 930 1920 960 L1920 1080 L0 1080 Z" fill={dark ? '#0a3a29' : '#7fc06f'} />
        <path d="M0 1010 C 400 990 900 1030 1300 1005 S 1750 995 1920 1010 L1920 1080 L0 1080 Z" fill={`url(#h3${tone})`} opacity={dark ? 1 : 0.8} />
        <RicePlants f={f} dark={dark} layer={0} />
        <RicePlants f={f} dark={dark} layer={1} />
        <RicePlants f={f} dark={dark} layer={2} />
      </svg>
      {/* pollen and light motes */}
      {Array.from({ length: 22 }, (_, i) => {
        const px = (i * 173 + f * (0.4 + (i % 5) * 0.15)) % 1920;
        const py = 200 + ((i * 97) % 700) + Math.sin((f + i * 30) / 35) * 30;
        const s = 3 + (i % 4) * 2;
        return <div key={i} style={{ position: 'absolute', left: px, top: py, width: s, height: s, borderRadius: '50%',
          background: dark ? '#f2d27a' : '#ffffff', opacity: (dark ? 0.35 : 0.55) * (0.5 + 0.5 * Math.sin((f + i * 17) / 20)), boxShadow: `0 0 ${s * 3}px ${dark ? '#f2b632' : '#fff'}` }} />;
      })}
      {/* vignette */}
      <AbsoluteFill style={{ background: 'radial-gradient(ellipse at 50% 45%, transparent 60%, #0b3d2c22 100%)', pointerEvents: 'none' }} />
    </AbsoluteFill>
  );
};

const Character = ({ role, x, y, h = 520, delay = 0, talking = false, flip = false, showName = true }) => {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  const enter = pop(f, fps, delay, 11);
  const t = (f + delay * 7) / fps;
  const bob = Math.sin(t * (talking ? 5.2 : 2.4)) * (talking ? 9 : 5);
  const sway = Math.sin(t * 1.6) * (talking ? 2.4 : 1.2);
  const breathe = 1 + Math.sin(t * 2.4) * 0.012;
  const c = CAST[role];
  return (
    <div style={{ position: 'absolute', left: x, top: y, width: h, height: h, transformOrigin: '50% 100%',
      transform: `translateY(${(1 - enter) * 240 + bob}px) rotate(${sway}deg) scale(${enter * 1}, ${enter * breathe})`, opacity: Math.min(1, enter * 1.5) }}>
      <div style={{ position: 'absolute', left: '18%', right: '18%', bottom: 6, height: 26, borderRadius: '50%', background: '#00000022', filter: 'blur(6px)' }} />
      <Img src={staticFile(`cast/${role}.png`)} style={{ width: '100%', height: '100%', objectFit: 'contain', transform: flip ? 'scaleX(-1)' : undefined }} />
      {showName && (
        <div style={{ position: 'absolute', left: '50%', bottom: -18, transform: 'translateX(-50%)', whiteSpace: 'nowrap',
          background: C.deep, color: 'white', borderRadius: 999, padding: '6px 18px', fontFamily: BODY, fontWeight: 600, fontSize: Math.max(16, h * 0.042),
          boxShadow: '0 6px 18px #0003' }}>
          {c.label}<span style={{ color: C.gold, fontWeight: 500 }}>{c.label !== c.role ? `  ·  ${c.role}` : ''}</span>
        </div>
      )}
    </div>
  );
};

const Heading = ({ kicker, title, x = 110, y = 70, light = false, max = 1100 }) => {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  const a = pop(f, fps, 4);
  const line = interpolate(f, [16, 40], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: Easing.out(Easing.cubic) });
  const words = String(title).split(' ');
  return (
    <div style={{ position: 'absolute', left: x, top: y, maxWidth: max }}>
      <div style={{ display: 'inline-flex', alignItems: 'center', gap: 10, fontFamily: BODY, fontWeight: 700, fontSize: 24, color: light ? C.deep : 'white',
        background: light ? C.gold : C.green, borderRadius: 999, padding: '6px 18px', opacity: a, transform: `translateX(${(1 - a) * -40}px)` }}>
        <span style={{ width: 10, height: 10, borderRadius: '50%', background: light ? C.sun : C.gold }} />{kicker}
      </div>
      <div style={{ fontFamily: DISPLAY, fontWeight: 800, fontSize: 76, lineHeight: 1.02, color: light ? 'white' : C.ink, marginTop: 10 }}>
        {words.map((w, i) => {
          const b = pop(f, fps, 8 + i * 3, 12);
          return <span key={i} style={{ display: 'inline-block', marginRight: '0.24em', opacity: b,
            transform: `translateY(${(1 - b) * 46}px) rotate(${(1 - b) * 6}deg)`, transformOrigin: '0% 100%' }}>{w}</span>;
        })}
      </div>
      <div style={{ height: 7, width: 180 * line, borderRadius: 4, marginTop: 8, background: `linear-gradient(90deg, ${C.sun}, ${C.gold})` }} />
    </div>
  );
};

const Captions = ({ id }) => {
  const f = useCurrentFrame();
  const t = f / FPS - leadOf(id);
  const found = timing[id].captions.find((c) => t >= c.start - 0.05 && t <= c.end + 0.25);
  if (!found) return null;
  // Long sentences are shown in pieces (split at ; or ,), each for its share of the sentence's time by length.
  let cap = found, capStart = found.start;
  if (found.text.length > 105) {
    const parts = found.text.split(/(?<=[;:,])\s+/).reduce((acc, p) => {
      if (acc.length && (acc[acc.length - 1].length + p.length < 95)) acc[acc.length - 1] += ' ' + p; else acc.push(p);
      return acc;
    }, []);
    const total = parts.reduce((a, p) => a + p.length, 0);
    let at = found.start;
    for (const p of parts) {
      const d = ((found.end - found.start) * p.length) / total;
      if (t <= at + d || p === parts[parts.length - 1]) { cap = { text: p }; capStart = at; break; }
      at += d;
    }
  }
  return (
    <div style={{ position: 'absolute', left: 0, right: 0, bottom: 36, display: 'flex', justifyContent: 'center' }}>
      <div key={cap.text} style={{ maxWidth: 1500, background: '#0b1f17e6', color: 'white', fontFamily: BODY, fontWeight: 500, fontSize: 30, lineHeight: 1.35,
        padding: '12px 26px', borderRadius: 16, textAlign: 'center', boxShadow: '0 10px 30px #0006',
        opacity: interpolate(t - capStart, [-0.05, 0.12], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' }),
        transform: `translateY(${interpolate(t - capStart, [-0.05, 0.2], [14, 0], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: Easing.out(Easing.cubic) })}px)` }}>{cap.text}</div>
    </div>
  );
};

const Browser = ({ shots, x, y, w, h, dur, starts }) => {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  const enter = pop(f, fps, 6, 15);
  const st = starts || shots.map((_, i) => Math.round((dur * i) / shots.length));
  const idx = shotAt(st, f);
  const local = f - st[idx];
  const tiltY = -16 * (1 - enter) - 4 + Math.sin(f / 70) * 1.6;
  const tiltX = 4 * (1 - enter) + 2 + Math.sin(f / 90) * 0.8;
  const sheen = interpolate(local, [0, 26], [-40, 140], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
  return (
    <div style={{ position: 'absolute', left: x, top: y, width: w, height: h, perspective: 2200 }}>
    <div style={{ position: 'absolute', inset: 0, borderRadius: 22, overflow: 'hidden', background: 'white',
      boxShadow: '0 40px 90px #0b3d2c55, 0 0 0 1px #ffffff80, 0 0 0 8px #ffffff30',
      transform: `translateY(${(1 - enter) * 80 + Math.sin(f / 40) * 4}px) rotateY(${tiltY}deg) rotateX(${tiltX}deg) scale(${0.94 + enter * 0.06})`,
      transformOrigin: '50% 50%', opacity: enter }}>
      <div style={{ height: 44, background: '#f1f4f2', display: 'flex', alignItems: 'center', gap: 9, padding: '0 18px', borderBottom: '1px solid #e2e8e4' }}>
        {['#ff5f57', '#febc2e', '#28c840'].map((c) => <div key={c} style={{ width: 13, height: 13, borderRadius: '50%', background: c }} />)}
        <div style={{ marginLeft: 16, flex: 1, height: 26, borderRadius: 8, background: 'white', fontFamily: BODY, fontSize: 15, color: '#5b6b62',
          display: 'flex', alignItems: 'center', padding: '0 12px' }}>agroscongress.vercel.app</div>
      </div>
      <div style={{ position: 'relative', width: '100%', height: h - 44, overflow: 'hidden' }}>
        {shots.map((s, i) => {
          if (Math.abs(i - idx) > 1) return null;
          const lf = f - st[i];
          const per = (st[i + 1] ?? dur) - st[i];
          const T = 16;   // frames of the push between shots
          const ease = Easing.bezier(0.22, 1, 0.36, 1);
          const k = interpolate(local, [0, T], [0, 1], { extrapolateRight: 'clamp', easing: ease });
          const first = i === 0 && idx === 0;
          const o = first ? 1 : i === idx ? k : i < idx ? 1 - k : 0;
          const push = first ? '' : i === idx ? `translateY(${(1 - k) * 6}%) scale(${1.035 - 0.035 * k})` : i < idx ? `translateY(${-k * 4}%) scale(${1 - 0.03 * k})` : '';
          const zoom = interpolate(lf, [0, per], [1.0, 1.09], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
          const pan = interpolate(lf, [0, per], [0, -3], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
          return (
            s.video ? (
              // a real screen recording of the app: plays from the moment its shot starts, no Ken Burns zoom
              <Sequence key={s.file} from={st[i]} layout="none">
                <OffthreadVideo src={staticFile(s.video)} startFrom={Math.round((s.from || 0) * 30)} muted
                  style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover', objectPosition: 'top center', opacity: o,
                    transform: push, transformOrigin: '50% 30%', filter: `blur(${(1 - o) * 6}px)` }} />
              </Sequence>
            ) : (
            <Img key={s.file} src={staticFile(`shots/${s.file}.png`)} style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover',
              objectPosition: 'top center', opacity: o, transform: `${push} scale(${zoom}) translateY(${pan}%)`, transformOrigin: '50% 0%', filter: `blur(${(1 - o) * 6}px)` }} />
            )
          );
        })}
        <div style={{ position: 'absolute', top: 0, bottom: 0, left: `${sheen}%`, width: '30%', transform: 'skewX(-18deg)',
          background: 'linear-gradient(90deg, transparent, #ffffff66, transparent)', pointerEvents: 'none' }} />
      </div>
    </div>
    </div>
  );
};

const FeatureList = ({ shots, x, y, w, starts, dur }) => {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  const idx = shotAt(starts, f);
  const prog = interpolate(f, [starts[idx], (starts[idx + 1] ?? dur ?? starts[idx] + 90)], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
  return (
    <div style={{ position: 'absolute', left: x, top: y, width: w, display: 'flex', flexDirection: 'column', gap: 12 }}>
      {shots.map((s, i) => {
        const a = pop(f, fps, 14 + i * 5);
        const on = i === idx;
        const g = on ? spring({ frame: f - starts[i], fps, config: { damping: 18 } }) : 0;
        return (
          <div key={s.file + i} style={{ position: 'relative', overflow: 'hidden', display: 'flex', alignItems: 'center', gap: 14, padding: '13px 18px', borderRadius: 16,
            background: interpolateColors(g, [0, 1], ['#ffffffd9', C.green]), color: g > 0.5 ? 'white' : C.ink, fontFamily: BODY, fontWeight: on ? 700 : 500, fontSize: 24,
            boxShadow: on ? `0 ${4 + 8 * g}px ${14 + 14 * g}px #006a4e55` : '0 4px 14px #0001', opacity: a,
            transform: `translateX(${(1 - a) * -60 + 10 * g}px) scale(${1 + 0.03 * g})` }}>
            {on && <div style={{ position: 'absolute', left: 0, bottom: 0, height: 4, width: `${prog * 100}%`, background: C.gold, opacity: g }} />}
            <div style={{ width: 34, height: 34, borderRadius: 10, background: on ? C.gold : C.mist, color: on ? C.deep : C.green,
              display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 800, fontSize: 18 }}>{i + 1}</div>
            {s.label}
          </div>
        );
      })}
    </div>
  );
};

const Cards = ({ cards, x, y, w, cols = 2, tone = 'light', icon = '✓' }) => {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  return (
    <div style={{ position: 'absolute', left: x, top: y, width: w, display: 'grid', gridTemplateColumns: `repeat(${cols}, 1fr)`, gap: 18 }}>
      {cards.map((c, i) => {
        const a = pop(f, fps, 18 + i * 9);
        return (
          <div key={c} style={{ display: 'flex', gap: 16, alignItems: 'center', padding: '20px 22px', borderRadius: 20,
            background: tone === 'dark' ? '#ffffff14' : 'white', border: tone === 'dark' ? '1px solid #ffffff22' : '1px solid #e3ece6',
            color: tone === 'dark' ? 'white' : C.ink, fontFamily: BODY, fontWeight: 600, fontSize: 27, lineHeight: 1.25,
            boxShadow: tone === 'dark' ? 'none' : '0 10px 26px #0b3d2c14', opacity: a, transform: `translateY(${(1 - a) * 40}px) rotate(${(1 - a) * -2}deg)` }}>
            <div style={{ flex: 'none', width: 46, height: 46, borderRadius: 14, background: tone === 'dark' ? C.gold : C.green, color: tone === 'dark' ? C.deep : 'white',
              display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 24, fontWeight: 800 }}>{typeof icon === 'function' ? icon(i) : icon}</div>
            {c}
          </div>
        );
      })}
    </div>
  );
};

// ---------- scene layouts ----------
const TitleScene = ({ s }) => {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  const a = pop(f, fps, 6, 10);
  const b = pop(f, fps, 18);
  const order = ['coldstore', 'driver', 'farmer', 'officer', 'buyer', 'bank'];
  return (
    <AbsoluteFill>
      <Backdrop />
      <div style={{ position: 'absolute', top: 90, width: '100%', textAlign: 'center' }}>
        <div style={{ fontFamily: BODY, fontWeight: 700, fontSize: 26, color: C.green, opacity: b }}>{s.kicker}</div>
        <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', gap: 24, marginTop: 10, transform: `scale(${0.6 + a * 0.4})`, opacity: a }}>
          <Img src={staticFile('brand/icon.svg')} style={{ width: 132, height: 132 }} />
          <div style={{ fontFamily: DISPLAY, fontWeight: 800, fontSize: 170, color: C.deep, lineHeight: 1 }}>{s.title}</div>
        </div>
        <div style={{ fontFamily: DISPLAY, fontWeight: 600, fontSize: 46, color: C.ink, opacity: b, marginTop: 6 }}>{s.subtitle}</div>
      </div>
      {order.map((r, i) => (
        <Character key={r} role={r} x={40 + i * 305} y={520} h={420} delay={24 + i * 6} talking={r === 'farmer'} />
      ))}
    </AbsoluteFill>
  );
};

const ProblemScene = ({ s }) => {
  const f = useCurrentFrame();
  const worry = Math.sin(f / 9) * 3;
  return (
    <AbsoluteFill>
      <Backdrop tone="dark" />
      <Heading kicker={s.kicker} title={s.title} light />
      <div style={{ position: 'absolute', left: 40, top: 300, transform: `rotate(${worry}deg)` }}>
        <Character role="farmer" x={0} y={0} h={640} talking />
      </div>
      {['?', '?', '!'].map((q, i) => (
        <div key={i} style={{ position: 'absolute', left: 520 + i * 60, top: 330 - i * 30 + Math.sin(f / 10 + i) * 12, fontFamily: DISPLAY, fontWeight: 800,
          fontSize: 80 + i * 10, color: i === 2 ? C.sun : C.gold, opacity: interpolate(f, [20 + i * 8, 34 + i * 8], [0, 1], { extrapolateRight: 'clamp', extrapolateLeft: 'clamp' }) }}>{q}</div>
      ))}
      <Cards cards={s.cards} x={760} y={290} w={1060} cols={2} tone="dark" icon={(i) => ['☔', '🌡', '💨', '📉', '🚚', '👩‍🌾'][i] ?? '!'} />
      <Captions id={s.id} />
    </AbsoluteFill>
  );
};

const PeopleScene = ({ s, dur }) => {
  const order = ['farmer', 'officer', 'driver', 'coldstore', 'buyer', 'bank'];
  return (
    <AbsoluteFill>
      <Backdrop />
      <Heading kicker={s.kicker} title={s.title} />
      <Browser shots={s.shots} x={1200} y={60} w={640} h={400} dur={dur} />
      {order.map((r, i) => (
        <Character key={r} role={r} x={30 + i * 310} y={520} h={400} delay={20 + i * 10} talking={i === Math.floor((useCurrentFrame() / dur) * 6)} />
      ))}
      <Captions id={s.id} />
    </AbsoluteFill>
  );
};

const StackScene = ({ s, dur }) => {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  const colW = 520;
  return (
    <AbsoluteFill>
      <Backdrop />
      <Heading kicker={s.kicker} title={s.title} />
      {s.columns.map((col, ci) => {
        const start = (dur * ci) / s.columns.length * 0.85;
        const a = pop(f, fps, 10 + start);
        const x = 110 + ci * (colW + 80);
        return (
          <React.Fragment key={col.head}>
            <div style={{ position: 'absolute', left: x, top: 270, width: colW, borderRadius: 28, padding: 28, background: ci === 1 ? C.deep : 'white',
              color: ci === 1 ? 'white' : C.ink, boxShadow: '0 20px 50px #0b3d2c22', opacity: a, transform: `translateY(${(1 - a) * 60}px)` }}>
              <div style={{ fontFamily: DISPLAY, fontWeight: 800, fontSize: 40, color: ci === 1 ? C.gold : C.green, marginBottom: 14 }}>{col.head}</div>
              {col.items.map((it, ii) => {
                const b = pop(f, fps, 18 + start + ii * 6);
                return (
                  <div key={it} style={{ display: 'flex', gap: 12, alignItems: 'center', padding: '9px 0', fontFamily: BODY, fontSize: 25, fontWeight: 500,
                    borderTop: ii ? `1px solid ${ci === 1 ? '#ffffff1a' : '#e6eee9'}` : 'none', opacity: b, transform: `translateX(${(1 - b) * 30}px)` }}>
                    <div style={{ width: 10, height: 10, borderRadius: 3, background: ci === 1 ? C.gold : C.leaf, flex: 'none' }} />{it}
                  </div>
                );
              })}
            </div>
            {ci < s.columns.length - 1 && (
              <div style={{ position: 'absolute', left: x + colW + 12, top: 520, fontSize: 56, color: C.sun, fontWeight: 800, fontFamily: DISPLAY,
                opacity: pop(f, fps, 30 + start), transform: `translateX(${Math.sin(f / 8) * 6}px)` }}>→</div>
            )}
          </React.Fragment>
        );
      })}
      <Captions id={s.id} />
    </AbsoluteFill>
  );
};

const FeatureScene = ({ s, dur }) => {
  const main = s.cast[0];
  const second = s.cast[1];
  return (
    <AbsoluteFill>
      <Backdrop />
      <Heading kicker={s.kicker} title={s.title} max={600} />
      <FeatureList shots={s.shots} x={110} y={290} w={600} starts={shotStarts(s, dur)} dur={dur} />
      <Browser shots={s.shots} x={760} y={70} w={1080} h={700} dur={dur} starts={shotStarts(s, dur)} />
      {main && (s.shots.length > 5
        ? <Character role={main} x={1560} y={640} h={300} delay={12} talking />
        : <Character role={main} x={second ? 400 : 260} y={620} h={320} delay={12} talking />)}
      {second && <Character role={second} x={90} y={640} h={300} delay={20} />}
      <Captions id={s.id} />
    </AbsoluteFill>
  );
};

const ListScene = ({ s, dark = false }) => (
  <AbsoluteFill>
    <Backdrop tone={dark ? 'dark' : 'day'} />
    <Heading kicker={s.kicker} title={s.title} light={dark} />
    <Cards cards={s.cards} x={110} y={280} w={1150} cols={2} tone={dark ? 'dark' : 'light'} icon={(i) => (s.type === 'roadmap' ? String(i + 1) : '✓')} />
    {s.cast.map((r, i) => <Character key={r} role={r} x={1300 + i * 190 - (s.cast.length - 1) * 60} y={500 + (i % 2) * 40} h={430 - i * 30} delay={14 + i * 8} talking={i === 0} />)}
    <Captions id={s.id} />
  </AbsoluteFill>
);

const StatsScene = ({ s }) => {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  return (
    <AbsoluteFill>
      <Backdrop tone="dark" />
      <Heading kicker={s.kicker} title={s.title} light />
      <div style={{ position: 'absolute', left: 110, top: 300, width: 1700, display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 26 }}>
        {s.stats.map((st, i) => {
          const a = pop(f, fps, 16 + i * 14);
          return (
            <div key={st.big} style={{ borderRadius: 28, padding: '40px 30px', background: '#ffffff12', border: '1px solid #ffffff26', opacity: a,
              transform: `translateY(${(1 - a) * 60}px) scale(${0.9 + a * 0.1})` }}>
              <div style={{ fontFamily: DISPLAY, fontWeight: 800, fontSize: st.big.length > 8 ? 62 : 92, color: C.gold, lineHeight: 1, minHeight: 92,
                display: 'flex', alignItems: 'flex-end', textShadow: '0 0 30px #f2b63255' }}>{countUp(st.big, interpolate(f, [16 + i * 14, 60 + i * 14], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: Easing.out(Easing.cubic) }))}</div>
              <div style={{ fontFamily: BODY, fontWeight: 500, fontSize: 26, color: 'white', marginTop: 16, lineHeight: 1.3 }}>{st.small}</div>
            </div>
          );
        })}
      </div>
      <div style={{ position: 'absolute', left: 110, top: 690, fontFamily: BODY, fontSize: 26, color: '#cfe6da', maxWidth: 1500, opacity: pop(f, fps, 90) }}>
        Measured by <b style={{ color: 'white' }}>npm test</b> and <b style={{ color: 'white' }}>npm run evidence</b> · Field tests in Dhamrai, Nov 2026 · Data sizes from Hugging Face
      </div>
      <Captions id={s.id} />
    </AbsoluteFill>
  );
};

const TeamScene = ({ s, dur }) => {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  const caps = timing[s.id].captions;
  const many = s.members.length > 5;
  const cardW = many ? 274 : 320;
  // each card lifts on a spring when its name is spoken, and settles back when the next one is
  const cueAt = s.members.map((m) => { const c = caps.find((x) => x.text.includes(m.cue)); return c ? Math.round((leadOf(s.id) + c.start) * FPS) : null; });
  const hiAmt = cueAt.map((at, i) => {
    if (at === null) return 0;
    const up = spring({ frame: f - at, fps, config: { damping: 16, mass: 0.8 } });
    const nxt = cueAt.slice(i + 1).find((v) => v !== null);
    const down = nxt == null ? 0 : spring({ frame: f - nxt, fps, config: { damping: 18, mass: 0.8 } });
    return Math.max(0, up - down);
  });
  return (
    <AbsoluteFill>
      <Backdrop />
      <Heading kicker={s.kicker} title={s.title} />
      <div style={{ position: 'absolute', left: 60, right: 60, top: 260, display: 'flex', gap: many ? 18 : 26, justifyContent: 'center' }}>
        {s.members.map((m, i) => {
          const a = pop(f, fps, 14 + i * 8);
          const h = hiAmt[i];
          const hi = h > 0.5;
          const bg = interpolateColors(h, [0, 1], ['#ffffff', C.deep]);
          return (
            <div key={m.photo} style={{ width: cardW, borderRadius: 28, overflow: 'hidden', background: bg,
              boxShadow: `0 ${14 + 12 * h}px ${34 + 26 * h}px ${h > 0.05 ? '#006a4e55' : '#0b3d2c22'}, 0 0 0 ${5 * h}px ${C.gold}`, opacity: a,
              transform: `translateY(${(1 - a) * 80 - 18 * h}px) scale(${1 + 0.04 * h}) rotate(${(1 - a) * (i % 2 ? 3 : -3)}deg)` }}>
              <div style={{ height: many ? 340 : 360, overflow: 'hidden', background: C.mist }}>
                <Img src={staticFile(`team/${m.photo}.webp`)} style={{ width: '100%', height: '100%', objectFit: 'cover', objectPosition: '50% 22%',
                  transform: `scale(${1.02 + 0.06 * h})` }} />
              </div>
              <div style={{ padding: '18px 20px 22px', background: bg }}>
                <div style={{ fontFamily: DISPLAY, fontWeight: 800, fontSize: many ? 27 : 31, lineHeight: 1.05, color: hi ? 'white' : C.ink }}>{m.name}</div>
                <div style={{ fontFamily: BODY, fontWeight: 700, fontSize: 19, lineHeight: 1.3, marginTop: 8, color: hi ? C.gold : C.green }}>{m.roles}</div>
                <div style={{ fontFamily: BODY, fontWeight: 500, fontSize: 17, lineHeight: 1.4, marginTop: 10, paddingTop: 10, color: hi ? '#d7ebe0' : '#3d5247',
                  borderTop: `1px solid ${hi ? '#ffffff22' : '#e3ece6'}` }}>{m.work}</div>
              </div>
            </div>
          );
        })}
      </div>
      <Captions id={s.id} />
    </AbsoluteFill>
  );
};

const PhotosScene = ({ s, dur }) => {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  const tilt = [-3, 2, -1.5, 2.5];
  return (
    <AbsoluteFill>
      <Backdrop tone="dark" />
      <Heading kicker={s.kicker} title={s.title} light />
      <div style={{ position: 'absolute', left: 110, top: 245, display: 'flex', gap: 14 }}>
        {s.steps.map((st, i) => {
          const a = pop(f, fps, 10 + i * 6);
          return (
            <div key={st} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '9px 18px', borderRadius: 999, background: '#ffffff16',
              border: '1px solid #ffffff2a', color: 'white', fontFamily: BODY, fontWeight: 600, fontSize: 21, opacity: a }}>
              <span style={{ color: C.gold, fontWeight: 800 }}>{i + 1}</span>{st}
            </div>
          );
        })}
      </div>
      {s.photos.map((p, i) => {
        const a = pop(f, fps, 24 + i * 12, 12);
        const wide = p.photo === 'dhamrai-office';
        const w = wide ? 560 : 330;
        const x = [110, 720, 1100, 1480][i];
        const drift = interpolate(f, [0, dur], [1, 1.07]);
        return (
          <div key={p.photo} style={{ position: 'absolute', left: x, top: 340, width: w, background: 'white', padding: 14, paddingBottom: 18, borderRadius: 10,
            boxShadow: '0 30px 60px #0007', opacity: a, transform: `translateY(${(1 - a) * 120}px) rotate(${tilt[i] * a}deg)` }}>
            {p.grid ? (
              <div style={{ width: '100%', height: 440, display: 'grid', gridTemplateColumns: '1fr 1fr', gridTemplateRows: '1fr 1fr', gap: 6 }}>
                {p.grid.map((g, k) => {
                  const b = pop(f, fps, 34 + i * 12 + k * 7, 12);
                  return (
                    <div key={g.photo} style={{ position: 'relative', overflow: 'hidden', borderRadius: 4, opacity: b, transform: `scale(${0.85 + 0.15 * b})` }}>
                      <Img src={staticFile(`team/${g.photo}.webp`)} style={{ width: '100%', height: '100%', objectFit: 'cover', objectPosition: '50% 25%', transform: `scale(${drift})` }} />
                      <div style={{ position: 'absolute', left: 0, right: 0, bottom: 0, padding: '18px 6px 5px', background: 'linear-gradient(transparent, #000c)',
                        color: 'white', fontFamily: BODY, fontWeight: 700, fontSize: 13.5, lineHeight: 1.15, textAlign: 'center' }}>{g.name}</div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div style={{ width: '100%', height: 440, overflow: 'hidden', borderRadius: 4 }}>
                <Img src={staticFile(`team/${p.photo}.webp`)} style={{ width: '100%', height: '100%', objectFit: 'cover', objectPosition: '50% 30%', transform: `scale(${drift})` }} />
              </div>
            )}
            <div style={{ fontFamily: BODY, fontWeight: 600, fontSize: 18, color: C.ink, marginTop: 12, lineHeight: 1.3 }}>{p.caption}</div>
          </div>
        );
      })}
      <Captions id={s.id} />
    </AbsoluteFill>
  );
};

// The pitch's five parts, shown top right so the judges always know where we are.
const SEGMENTS = ['Problem', 'Solution', 'Demo', 'AI approach', 'Impact'];
const SegmentBar = ({ seg }) => {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  const a = spring({ frame: f - 8, fps, config: { damping: 18 } });
  return (
    <div style={{ position: 'absolute', right: 40, top: 26, display: 'flex', gap: 6, padding: 6, borderRadius: 999, background: '#0b1f17b3',
      backdropFilter: 'blur(6px)', boxShadow: '0 8px 24px #0004', opacity: a, transform: `translateY(${(1 - a) * -20}px)` }}>
      {SEGMENTS.map((t, i) => {
        const on = i === seg;
        const done = i < seg;
        return (
          <div key={t} style={{ display: 'flex', alignItems: 'center', gap: 7, padding: '7px 14px', borderRadius: 999, fontFamily: BODY, fontWeight: 700, fontSize: 17,
            background: on ? C.gold : 'transparent', color: on ? C.deep : done ? '#cfe7d9' : '#ffffff80' }}>
            <span style={{ width: 8, height: 8, borderRadius: '50%', background: on ? C.deep : done ? C.green : '#ffffff40' }} />{t}
          </div>
        );
      })}
    </div>
  );
};

const Scene = ({ s }) => {
  const f = useCurrentFrame();
  const dur = sceneFrames(s.id);
  const o = interpolate(f, [0, FADE, dur - FADE, dur], [0, 1, 1, 0], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
  const body = {
    title: <TitleScene s={s} />, problem: <ProblemScene s={s} />, people: <PeopleScene s={s} dur={dur} />, stack: <StackScene s={s} dur={dur} />,
    features: <FeatureScene s={s} dur={dur} />, list: <ListScene s={s} dark={s.id === 'ethics'} />, roadmap: <ListScene s={s} />, stats: <StatsScene s={s} />,
    team: <TeamScene s={s} dur={dur} />, photos: <PhotosScene s={s} dur={dur} />,
  }[s.type];
  return (
    <AbsoluteFill style={{ opacity: o, background: C.cream }}>
      {body}
      {/* wipe in: a green panel and a gold edge slide away diagonally */}
      {(() => {
        const w = interpolate(f, [0, 18], [0, 1], { extrapolateRight: 'clamp', easing: Easing.inOut(Easing.cubic) });
        if (w >= 1) return null;
        return (
          <AbsoluteFill style={{ pointerEvents: 'none' }}>
            <div style={{ position: 'absolute', top: -200, bottom: -200, left: `${w * 140 - 20}%`, width: '140%', background: C.deep, transform: 'skewX(-14deg)' }} />
            <div style={{ position: 'absolute', top: -200, bottom: -200, left: `${w * 140 - 24}%`, width: '4%', background: C.gold, transform: 'skewX(-14deg)' }} />
          </AbsoluteFill>
        );
      })()}
      <Sequence from={Math.round(leadOf(s.id) * FPS)}><Audio src={staticFile(`voice/${s.id}.wav`)} /></Sequence>
      {s.set === 'pitch' && <SegmentBar seg={s.seg} />}
    </AbsoluteFill>
  );
};

const Progress = ({ only, total }) => {
  const f = useCurrentFrame();
  if (only) return null;
  return (
    <div style={{ position: 'absolute', left: 0, top: 0, height: 6, width: `${(f / total) * 100}%`, background: `linear-gradient(90deg, ${C.green}, ${C.gold})` }} />
  );
};

export const Video = ({ only, set = 'long' }) => {
  const list = only ? scenes.filter((s) => s.id === only) : setScenes(set);
  let at = 0;
  return (
    <AbsoluteFill style={{ background: C.cream }}>
      {list.map((s) => {
        const d = sceneFrames(s.id);
        const el = <Sequence key={s.id} from={at} durationInFrames={d}><Scene s={s} /></Sequence>;
        at += d;
        return el;
      })}
      <Progress only={only} total={setFrames(set)} />
    </AbsoluteFill>
  );
};
