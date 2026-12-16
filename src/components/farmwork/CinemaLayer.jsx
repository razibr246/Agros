// The film look laid over every farm-work scene: light, weather and depth that the drawn farmer stands in. It sits on
// top of the scene's own SVG (screen space, so it does not move with the scene's camera) and is pure CSS animation, so
// it costs no React render per frame; `paused` stops it with the scene (off screen, or reduced motion).
// Moods follow the season the work happens in:
//   harvest  (wheat, mustard, lentil): low warm sun, god rays, chaff and dust drifting in the light, birds crossing
//   monsoon  (Aman transplanting): grey-green sky, slanting rain in two depths, rings opening on the water, mist
//   sowing   (mung bean, sesame): hot pre-monsoon light, heat shimmer, a kite circling high
//   winter   (tomato): a cool morning, mist lifting off the field, soft sun
// Nothing here is data: it is atmosphere. The scene underneath stays the record of the work.
import { useMemo } from 'react';
import { hash } from '../../engine/motion';

export const MOOD = { wheat: 'harvest', mustard: 'harvest', lentil: 'harvest', aman: 'monsoon', mungbean: 'sowing', sesame: 'sowing', tomato: 'winter' };

const GRADE = {
  harvest: { top: 'rgba(255,214,150,.34)', mid: 'rgba(255,190,110,.10)', low: 'rgba(120,70,20,.20)', sun: 'rgba(255,226,160,.85)', sunAt: ['82%', '8%'], blend: 'soft-light' },
  monsoon: { top: 'rgba(90,110,120,.38)', mid: 'rgba(120,150,150,.10)', low: 'rgba(20,50,50,.22)', sun: 'rgba(235,245,240,.35)', sunAt: ['70%', '0%'], blend: 'soft-light' },
  sowing: { top: 'rgba(255,236,190,.34)', mid: 'rgba(255,210,140,.08)', low: 'rgba(110,60,20,.16)', sun: 'rgba(255,240,190,.9)', sunAt: ['18%', '6%'], blend: 'soft-light' },
  winter: { top: 'rgba(225,235,245,.40)', mid: 'rgba(240,240,235,.12)', low: 'rgba(40,60,50,.14)', sun: 'rgba(255,245,220,.7)', sunAt: ['24%', '14%'], blend: 'soft-light' },
};

const CSS = `
.fw-cine{position:absolute;inset:0;pointer-events:none;overflow:hidden;border-radius:inherit}
.fw-cine.paused *,.fw-cine.paused{animation-play-state:paused!important}
.fw-cine .grade{position:absolute;inset:0}
.fw-cine .sun{position:absolute;width:46%;aspect-ratio:1;border-radius:50%;transform:translate(-50%,-50%);filter:blur(6px);animation:fwBreathe 7s ease-in-out infinite}
.fw-cine .rays{position:absolute;inset:-40% -20%;transform-origin:var(--ox) var(--oy);animation:fwRays 18s ease-in-out infinite;mix-blend-mode:screen}
.fw-cine .vig{position:absolute;inset:0;background:radial-gradient(120% 95% at 50% 45%,transparent 55%,rgba(20,24,12,.34) 100%)}
.fw-cine .grain{position:absolute;inset:-50%;opacity:.07;mix-blend-mode:overlay;animation:fwGrain .9s steps(6) infinite;background-image:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='160' height='160'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='.9' numOctaves='2' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)'/%3E%3C/svg%3E")}
.fw-cine .mote{position:absolute;border-radius:50%;background:rgba(255,236,190,.9);box-shadow:0 0 6px rgba(255,220,150,.9);animation:fwMote var(--d) linear infinite;animation-delay:var(--dl);opacity:0}
.fw-cine .chaff{position:absolute;width:7px;height:2px;border-radius:2px;background:rgba(214,170,90,.85);animation:fwChaff var(--d) linear infinite;animation-delay:var(--dl);opacity:0}
.fw-cine .rain{position:absolute;inset:-20% -10%;background-repeat:repeat;animation:fwRain var(--d) linear infinite}
.fw-cine .ring{position:absolute;width:26px;height:8px;margin:-4px 0 0 -13px;border-radius:50%;border:1.4px solid rgba(235,250,250,.75);animation:fwRing var(--d) ease-out infinite;animation-delay:var(--dl);opacity:0}
.fw-cine .mist{position:absolute;left:-30%;width:160%;height:38%;filter:blur(14px);border-radius:50%;animation:fwMist var(--d) ease-in-out infinite alternate}
.fw-cine .cloud{position:absolute;filter:blur(3px);animation:fwCloud var(--d) linear infinite;animation-delay:var(--dl)}
.fw-cine .bird{position:absolute;width:22px;height:10px;animation:fwFly var(--d) linear infinite;animation-delay:var(--dl)}
.fw-cine .bird svg{width:100%;height:100%;animation:fwFlap .42s ease-in-out infinite alternate;transform-origin:50% 60%}
.fw-cine .kite{position:absolute;left:58%;top:16%;width:34px;height:12px;animation:fwCircle 14s linear infinite}
.fw-cine .shimmer{position:absolute;left:0;right:0;bottom:16%;height:22%;backdrop-filter:blur(.6px);animation:fwShimmer 2.6s ease-in-out infinite}
.fw-cine .flash{position:absolute;inset:0;background:rgba(240,248,255,.0);animation:fwFlash 23s linear infinite}
.fw-cine .letter{position:absolute;left:0;right:0;height:0;background:#0d120b;animation:fwLetter 1.6s cubic-bezier(.2,.7,.2,1) forwards}
@keyframes fwBreathe{0%,100%{opacity:.85;transform:translate(-50%,-50%) scale(1)}50%{opacity:1;transform:translate(-50%,-50%) scale(1.08)}}
@keyframes fwRays{0%,100%{transform:rotate(-3deg);opacity:.55}50%{transform:rotate(3deg);opacity:.9}}
@keyframes fwGrain{0%{transform:translate(0,0)}20%{transform:translate(-4%,3%)}40%{transform:translate(3%,-5%)}60%{transform:translate(-6%,-2%)}80%{transform:translate(5%,4%)}100%{transform:translate(0,0)}}
@keyframes fwMote{0%{transform:translate(0,0);opacity:0}15%{opacity:.9}85%{opacity:.7}100%{transform:translate(var(--dx),var(--dy));opacity:0}}
@keyframes fwChaff{0%{transform:translate(0,0) rotate(0);opacity:0}10%{opacity:.9}90%{opacity:.8}100%{transform:translate(var(--dx),var(--dy)) rotate(var(--r));opacity:0}}
@keyframes fwRain{from{transform:translate(0,-12%)}to{transform:translate(-6%,12%)}}
@keyframes fwRing{0%{transform:scale(.2);opacity:0}12%{opacity:.85}100%{transform:scale(2.4);opacity:0}}
@keyframes fwMist{from{transform:translateX(-4%)}to{transform:translateX(6%)}}
@keyframes fwCloud{from{transform:translateX(0)}to{transform:translateX(var(--dx))}}
@keyframes fwFly{0%{transform:translate(0,0)}50%{transform:translate(calc(var(--dx) * .5),var(--dy))}100%{transform:translate(var(--dx),0)}}
@keyframes fwFlap{from{transform:scaleY(1)}to{transform:scaleY(-.55)}}
@keyframes fwCircle{0%{transform:translate(0,0) rotate(0)}25%{transform:translate(60px,10px) rotate(8deg)}50%{transform:translate(0,18px) rotate(0)}75%{transform:translate(-60px,8px) rotate(-8deg)}100%{transform:translate(0,0) rotate(0)}}
@keyframes fwShimmer{0%,100%{transform:skewX(0) scaleY(1)}50%{transform:skewX(.6deg) scaleY(1.02)}}
@keyframes fwFlash{0%,93%,100%{background:rgba(240,248,255,0)}94%{background:rgba(240,248,255,.32)}95%{background:rgba(240,248,255,.04)}96%{background:rgba(240,248,255,.22)}97.5%{background:rgba(240,248,255,0)}}
@keyframes fwLetter{from{height:9%}to{height:0}}
@keyframes fwTitleIn{0%{opacity:0;transform:translateY(10px);filter:blur(6px);letter-spacing:.18em}60%{opacity:1;filter:blur(0)}100%{opacity:1;transform:none;letter-spacing:.02em}}
@keyframes fwTitleOut{0%,70%{opacity:1}100%{opacity:0;transform:translateY(-6px)}}
@keyframes fwBar{from{transform:scaleX(0)}to{transform:scaleX(1)}}
@media (prefers-reduced-motion: reduce){.fw-cine *,.fw-cine{animation:none!important}}
`;

// One bird, a doyel-like silhouette: two wings that flap (the flap is the svg's own animation).
const Bird = ({ style }) => (
  <span className="bird" style={style}><svg viewBox="0 0 22 10"><path d="M0 6Q5 0 11 6Q17 0 22 6Q17 3 11 8Q5 3 0 6Z" fill="rgba(35,40,30,.78)" /></svg></span>
);

export default function CinemaLayer({ kind, paused, stageKey, stageLabel, stageNo }) {
  const mood = MOOD[kind] ?? 'harvest';
  const g = GRADE[mood];
  const bits = useMemo(() => {
    const R = (i, k = 1) => hash(i * 7.31 + k * 13.7 + kind.length * 3);
    return {
      motes: Array.from({ length: 18 }, (_, i) => ({ left: `${8 + R(i) * 84}%`, top: `${18 + R(i, 2) * 60}%`, size: 1.5 + R(i, 3) * 2.6, d: `${7 + R(i, 4) * 9}s`, dl: `${-R(i, 5) * 14}s`, dx: `${20 + R(i, 6) * 60}px`, dy: `${-20 - R(i, 7) * 40}px` })),
      chaff: Array.from({ length: 10 }, (_, i) => ({ left: `${30 + R(i, 8) * 60}%`, top: `${45 + R(i, 9) * 35}%`, d: `${3.5 + R(i, 10) * 3}s`, dl: `${-R(i, 11) * 6}s`, dx: `${-60 - R(i, 12) * 140}px`, dy: `${-10 - R(i, 13) * 40}px`, r: `${360 + R(i, 14) * 540}deg` })),
      rings: Array.from({ length: 14 }, (_, i) => ({ left: `${4 + R(i, 15) * 92}%`, top: `${80 + R(i, 16) * 17}%`, d: `${1.6 + R(i, 17) * 1.4}s`, dl: `${-R(i, 18) * 3}s` })),
      clouds: Array.from({ length: 3 }, (_, i) => ({ left: `${-30 + i * 35}%`, top: `${2 + R(i, 19) * 12}%`, w: 110 + R(i, 20) * 90, d: `${60 + R(i, 21) * 40}s`, dl: `${-R(i, 22) * 60}s` })),
      birds: Array.from({ length: 3 }, (_, i) => ({ left: '-8%', top: `${10 + i * 5 + R(i, 23) * 6}%`, d: `${16 + R(i, 24) * 6}s`, dl: `${-(i * 0.6) - R(i, 25) * 2}s`, dx: '125vw', dy: `${-6 + R(i, 26) * 12}px`, scale: 0.7 + R(i, 27) * 0.5 })),
    };
  }, [kind]);
  const rain = (w, h, a, op) => `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='${w}' height='${h}'%3E%3Cpath d='M${w * 0.3} 0l-${h * 0.14} ${h * 0.4}M${w * 0.8} ${h * 0.45}l-${h * 0.14} ${h * 0.4}' stroke='rgba(235,245,250,${op})' stroke-width='${a}' stroke-linecap='round'/%3E%3C/svg%3E")`;
  return (
    <div className={`fw-cine ${paused ? 'paused' : ''}`} aria-hidden="true">
      <style>{CSS}</style>
      {/* light: the sun and its rays */}
      <div className="sun" style={{ left: g.sunAt[0], top: g.sunAt[1], background: `radial-gradient(circle, ${g.sun} 0%, transparent 62%)` }} />
      {mood !== 'monsoon' && (
        <div className="rays" style={{ '--ox': g.sunAt[0], '--oy': g.sunAt[1], background: `repeating-conic-gradient(from 200deg at ${g.sunAt[0]} ${g.sunAt[1]}, rgba(255,235,190,.16) 0deg 4deg, transparent 4deg 13deg)`, maskImage: `radial-gradient(70% 90% at ${g.sunAt[0]} ${g.sunAt[1]}, #000 0%, transparent 75%)`, WebkitMaskImage: `radial-gradient(70% 90% at ${g.sunAt[0]} ${g.sunAt[1]}, #000 0%, transparent 75%)` }} />
      )}
      {/* sky life */}
      {bits.clouds.map((c, i) => (
        <span key={`c${i}`} className="cloud" style={{ left: c.left, top: c.top, width: c.w, height: c.w * 0.28, '--d': c.d, '--dl': c.dl, '--dx': '60%', background: mood === 'monsoon' ? 'radial-gradient(closest-side, rgba(120,135,140,.55), transparent)' : 'radial-gradient(closest-side, rgba(255,255,255,.75), transparent)' }} />
      ))}
      {(mood === 'harvest' || mood === 'winter') && bits.birds.map((b, i) => <Bird key={`b${i}`} style={{ left: b.left, top: b.top, '--d': b.d, '--dl': b.dl, '--dx': b.dx, '--dy': b.dy, scale: b.scale }} />)}
      {mood === 'sowing' && <span className="kite"><svg viewBox="0 0 34 12"><path d="M0 7Q8 1 17 6Q26 1 34 7Q26 5 17 9Q8 5 0 7Z" fill="rgba(60,45,30,.7)" /></svg></span>}
      {/* weather */}
      {mood === 'monsoon' && <>
        <div className="rain" style={{ '--d': '.9s', backgroundImage: rain(46, 70, 0.9, 0.35), opacity: 0.7 }} />
        <div className="rain" style={{ '--d': '.55s', backgroundImage: rain(80, 120, 1.6, 0.5), opacity: 0.8 }} />
        {bits.rings.map((r, i) => <span key={`r${i}`} className="ring" style={{ left: r.left, top: r.top, '--d': r.d, '--dl': r.dl }} />)}
        <div className="mist" style={{ top: '48%', '--d': '16s', background: 'radial-gradient(closest-side, rgba(220,235,235,.45), transparent)' }} />
        <div className="flash" />
      </>}
      {mood === 'winter' && <>
        <div className="mist" style={{ top: '52%', '--d': '20s', background: 'radial-gradient(closest-side, rgba(255,255,255,.6), transparent)' }} />
        <div className="mist" style={{ top: '70%', '--d': '13s', background: 'radial-gradient(closest-side, rgba(250,252,255,.5), transparent)' }} />
      </>}
      {mood === 'sowing' && <div className="shimmer" />}
      {(mood === 'harvest' || mood === 'sowing') && bits.motes.map((m, i) => <span key={`m${i}`} className="mote" style={{ left: m.left, top: m.top, width: m.size, height: m.size, '--d': m.d, '--dl': m.dl, '--dx': m.dx, '--dy': m.dy }} />)}
      {mood === 'harvest' && bits.chaff.map((m, i) => <span key={`h${i}`} className="chaff" style={{ left: m.left, top: m.top, '--d': m.d, '--dl': m.dl, '--dx': m.dx, '--dy': m.dy, '--r': m.r }} />)}
      {/* the grade: sky tint, ground weight, vignette and a fine moving grain */}
      <div className="grade" style={{ background: `linear-gradient(180deg, ${g.top} 0%, ${g.mid} 45%, ${g.low} 100%)`, mixBlendMode: g.blend }} />
      <div className="vig" />
      <div className="grain" />
      {/* a step changes: letterbox bars close in without covering the animation with a text pill */}
      <div key={`lt${stageKey}`}>
        <span className="letter" style={{ top: 0 }} />
        <span className="letter" style={{ bottom: 0 }} />
      </div>
    </div>
  );
}
