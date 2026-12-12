import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useStore } from '../../store';
import { num, bnDigits } from '../../engine/dates';
import './HeroLens.css';

/**
 * HeroOrbitalCore — the "field lens": a see-through glass circle laid over the hero photo (it used to be a dark disc that
 * hid it). Inside, a light dot globe and the satellite ring turn while a paddy-gold scan sweeps round, like a radar
 * reading the field behind the glass. Five chips around it say, in a farmer's words, what Agros reads in a field; each
 * opens the page that does it. Pointer tilt on desktop; still under reduced motion.
 * The lens reads the chips in turn (3 Dec 2026): a beam runs from the glass to one chip, a target box locks on inside
 * the lens, the chip lights and the readout under AGROS · LENS names it; hovering or focusing a chip takes over the
 * reading. Round it, a ring of telemetry ticks turns slowly and a small satellite circles on the dashed orbit.
 */
export default function HeroOrbitalCore() {
  const { s, T } = useStore();
  const lang = s.lang;
  const wrapRef = useRef(null);
  const canvasRef = useRef(null);

  // Subtle 3D perspective tilt following pointer (desktop fine pointer only)
  useEffect(() => {
    const wrap = wrapRef.current;
    if (!wrap) return undefined;
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const coarse = window.matchMedia?.('(hover: none)').matches;
    if (reduce || coarse) return undefined;

    let raf = 0;
    let tx = 0;
    let ty = 0;
    const onMove = (e) => {
      const r = wrap.getBoundingClientRect();
      const nx = ((e.clientX - r.left) / Math.max(1, r.width) - 0.5) * 2;
      const ny = ((e.clientY - r.top) / Math.max(1, r.height) - 0.5) * 2;
      tx = nx * 5.5;
      ty = -ny * 5.5;
      if (!raf) {
        raf = requestAnimationFrame(() => {
          raf = 0;
          wrap.style.transform = `perspective(1100px) rotateX(${ty.toFixed(2)}deg) rotateY(${tx.toFixed(2)}deg)`;
        });
      }
    };
    const onLeave = () => {
      wrap.style.transform = 'perspective(1100px) rotateX(0deg) rotateY(0deg)';
    };
    wrap.addEventListener('pointermove', onMove, { passive: true });
    wrap.addEventListener('pointerleave', onLeave, { passive: true });
    return () => {
      wrap.removeEventListener('pointermove', onMove);
      wrap.removeEventListener('pointerleave', onLeave);
      if (raf) cancelAnimationFrame(raf);
    };
  }, []);

  // 3D Fibonacci-lattice particle sphere + tilted orbital ring on <canvas>
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return undefined;
    const ctx = canvas.getContext('2d');
    if (!ctx) return undefined;

    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const size = 440;
    canvas.width = size * dpr;
    canvas.height = size * dpr;
    ctx.scale(dpr, dpr);

    // Build Fibonacci sphere points
    const pts = [];
    const N = 210;
    const golden = Math.PI * (3 - Math.sqrt(5));
    // Light dots (white, ripe-paddy gold, young-paddy green) read on the photo through the glass.
    const colors = ['#ffffff', '#ffe38f', '#c9f5dc', '#f6c445', '#ffffff'];
    for (let i = 0; i < N; i++) {
      const y = 1 - (i / (N - 1)) * 2;
      const r = Math.sqrt(1 - y * y);
      const theta = golden * i;
      pts.push({
        x: Math.cos(theta) * r,
        y,
        z: Math.sin(theta) * r,
        color: colors[i % colors.length],
        size: i % 7 === 0 ? 2.6 : 1.7,
      });
    }
    // Tilted orbital satellite ring points
    const ringPts = [];
    for (let i = 0; i < 64; i++) {
      const a = (i / 64) * Math.PI * 2;
      ringPts.push({
        x: Math.cos(a) * 1.32,
        y: Math.sin(a) * 0.28,
        z: Math.sin(a) * 1.32,
        color: i % 3 === 0 ? '#f42a41' : i % 2 === 0 ? '#ffffff' : '#f6c445',
      });
    }

    let angle = 0.4;
    let raf = 0;
    let visible = true;

    const draw = () => {
      ctx.clearRect(0, 0, size, size);
      const cx = size / 2;
      const cy = size / 2;
      const R = 132;
      const cosA = Math.cos(angle);
      const sinA = Math.sin(angle);
      const tilt = 0.28;
      const cosT = Math.cos(tilt);
      const sinT = Math.sin(tilt);

      const projected = [];
      for (const p of pts) {
        const x1 = p.x * cosA - p.z * sinA;
        const z1 = p.x * sinA + p.z * cosA;
        const y2 = p.y * cosT - z1 * sinT;
        const z2 = p.y * sinT + z1 * cosT;
        const depth = (z2 + 1.4) / 2.4;
        projected.push({
          px: cx + x1 * R,
          py: cy + y2 * R,
          z: z2,
          alpha: 0.12 + depth * 0.7,
          r: p.size * (0.6 + depth * 0.65),
          color: p.color,
        });
      }
      for (const p of ringPts) {
        const x1 = p.x * cosA - p.z * sinA;
        const z1 = p.x * sinA + p.z * cosA;
        const depth = (z1 + 1.5) / 3.0;
        projected.push({
          px: cx + x1 * R,
          py: cy + p.y * R,
          z: z1,
          alpha: 0.14 + depth * 0.72,
          r: 1.5 + depth * 0.8,
          color: p.color,
        });
      }
      projected.sort((a, b) => a.z - b.z);
      for (const d of projected) {
        ctx.globalAlpha = Math.max(0.08, Math.min(0.95, d.alpha));
        ctx.fillStyle = d.color;
        ctx.beginPath();
        ctx.arc(d.px, d.py, d.r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    };

    const loop = () => {
      if (!visible || document.visibilityState !== 'visible') {
        raf = 0;
        return;
      }
      angle += 0.0042;
      draw();
      raf = requestAnimationFrame(loop);
    };

    draw();
    if (!reduce) {
      const io = typeof IntersectionObserver !== 'undefined'
        ? new IntersectionObserver(([e]) => {
            visible = e.isIntersecting;
            if (visible && !raf) raf = requestAnimationFrame(loop);
          }, { rootMargin: '80px' })
        : null;
      io?.observe(canvas);
      raf = requestAnimationFrame(loop);
      return () => {
        if (raf) cancelAnimationFrame(raf);
        io?.disconnect();
      };
    }
    return undefined;
  }, []);

  // Which chip the lens is reading. It moves on every few seconds while the lens is on screen; a hovered or focused chip
  // holds it. Under reduced motion nothing cycles and no chip is singled out.
  const [active, setActive] = useState(0);
  const [hold, setHold] = useState(false);
  const [onScreen, setOnScreen] = useState(true);
  const [still, setStill] = useState(false);
  useEffect(() => {
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) { setStill(true); return undefined; }
    const el = wrapRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') return undefined;
    const io = new IntersectionObserver(([e]) => setOnScreen(e.isIntersecting), { threshold: 0.2 });
    io.observe(el);
    return () => io.disconnect();
  }, []);
  useEffect(() => {
    if (still || hold || !onScreen) return undefined;
    const id = setInterval(() => { if (document.visibilityState === 'visible') setActive((a) => (a + 1) % 5); }, 2800);
    return () => clearInterval(id);
  }, [still, hold, onScreen]);

  // What Agros reads in a field, in a farmer's words (the public page names no data sources: PUBLIC_SHOW_DATA).
  const nodes = [
    {
      idx: '01',
      label: T('বৃষ্টি ও গরম', 'Rain & heat'),
      sub: T(`${num(25, lang)} মৌসুমের রেকর্ড`, `${num(25, lang)} seasons on record`),
      dot: 'bg-[#4fc48a]',
      at: [19, 12],
      delay: '0s',
      to: '/farmer/signals',
    },
    {
      idx: '02',
      label: T('মেঘের নিচে রোপণ', 'Planting under cloud'),
      sub: T('সেন্টিনেল-১ রাডারে আমন রোপণ', 'Aman transplanting, Sentinel-1 radar'),
      dot: 'bg-[#4fa7a5]',
      at: [80, 17],
      delay: '-1.4s',
      to: '/officer/radar',
    },
    {
      idx: '03',
      label: T('নদীর পানি', 'River water'),
      sub: T(`${bnDigits(1997)} থেকে নিজের রেকর্ডে`, 'against its record since 1997'),
      dot: 'bg-[#e8475a]',
      at: [17, 77],
      delay: '-2.8s',
      to: '/farmer/today',
    },
    {
      idx: '04',
      label: T('সেচের দিন', 'Watering days'),
      sub: T('আগামী দুই সপ্তাহ', 'next two weeks'),
      dot: 'bg-paddy-300',
      at: [82, 79],
      delay: '-4.2s',
      to: '/farmer/today',
    },
    {
      idx: '05',
      label: T('বাংলায় উত্তর', 'Answers in Bangla'),
      sub: T('ভয়েস ও এসএমএস', 'by voice & SMS'),
      dot: 'bg-[#2f8a8f]',
      at: [50, 95],
      delay: '-5.2s',
      to: '/farmer/voice',
    },
  ];

  const LENS_R = 33; // the glass's radius, in percent of the box
  const beam = (n) => {
    const [x, y] = n.at, dx = x - 50, dy = y - 50, d = Math.hypot(dx, dy) || 1, ux = dx / d, uy = dy / d;
    const sx = 50 + ux * LENS_R, sy = 50 + uy * LENS_R;
    // a slight bow, so the beams read as drawn lines rather than spokes
    const mx = (sx + x) / 2 - uy * 3, my = (sy + y) / 2 + ux * 3;
    return { d: `M ${sx.toFixed(2)} ${sy.toFixed(2)} Q ${mx.toFixed(2)} ${my.toFixed(2)} ${x} ${y}`, ux, uy };
  };
  const cur = nodes[active];
  const lock = beam(cur);
  const ticks = Array.from({ length: 72 }, (_, i) => i);

  return (
    <div
      ref={wrapRef}
      className={`hl relative mx-auto hidden h-[470px] w-[470px] max-w-full select-none items-center justify-center transition-transform duration-300 ease-out lg:flex xl:h-[510px] xl:w-[510px] ${still ? 'hl-still' : ''}`}
    >
      {/* Faint gold halo only at the rim, so the photo stays clear inside */}
      <div
        aria-hidden="true"
        className="hl-in pointer-events-none absolute inset-[12%] rounded-full"
        style={{ '--i': 0, background: 'radial-gradient(circle, transparent 58%, rgba(246,196,69,.22) 66%, transparent 74%)' }}
      />

      {/* Telemetry: a ring of ticks (every 30° longer, the four quarters gold) turning slowly the other way, the thin
          outer ring, the dashed orbit with its satellite, and the beams from the glass to each chip. */}
      <svg aria-hidden="true" viewBox="0 0 100 100" className="hl-in hl-svg pointer-events-none absolute inset-0 h-full w-full overflow-visible" style={{ '--i': 1 }}>
        <defs>
          <linearGradient id="hl-beam" x1="0" x2="1"><stop offset="0" stopColor="#fff" stopOpacity=".95" /><stop offset="1" stopColor="#f6c445" stopOpacity=".95" /></linearGradient>
        </defs>
        <g className="hl-ticks">
          {ticks.map((i) => {
            const a = (i / 72) * Math.PI * 2, long = i % 6 === 0, quarter = i % 18 === 0;
            const r1 = 46.2, r2 = quarter ? 43.4 : long ? 44.4 : 45.3;
            return <line key={i} x1={50 + Math.cos(a) * r1} y1={50 + Math.sin(a) * r1} x2={50 + Math.cos(a) * r2} y2={50 + Math.sin(a) * r2}
              stroke={quarter ? '#f6c445' : '#fff'} strokeOpacity={quarter ? 0.95 : long ? 0.75 : 0.4} strokeWidth={quarter ? 0.55 : 0.3} />;
          })}
        </g>
        <circle cx="50" cy="50" r="45" fill="none" stroke="#fff" strokeOpacity=".45" strokeWidth=".25" />
        <circle cx="50" cy="50" r="37" fill="none" stroke="#fff" strokeOpacity=".6" strokeWidth=".3" strokeDasharray="1 1.4" className="hl-orbit-ring" />
        {/* the satellite on its orbit: a body, two panels, and a faint trail behind it */}
        <g className="hl-sat">
          <path d="M 50 13 A 37 37 0 0 0 33.5 16.9" fill="none" stroke="#fff" strokeOpacity=".7" strokeWidth=".5" strokeLinecap="round" className="hl-trail" />
          <g transform="translate(50 13) rotate(90)">
            <rect x="-2.6" y="-.55" width="1.7" height="1.1" rx=".15" fill="#cfe6ff" stroke="#fff" strokeWidth=".15" />
            <rect x=".9" y="-.55" width="1.7" height="1.1" rx=".15" fill="#cfe6ff" stroke="#fff" strokeWidth=".15" />
            <rect x="-.75" y="-.75" width="1.5" height="1.5" rx=".3" fill="#fff" />
            <circle r=".35" fill="#f6c445" />
          </g>
        </g>
        {/* beams: all five faint, the one being read bright with a pulse running out along it */}
        {nodes.map((n, i) => {
          const b = beam(n), on = !still && i === active;
          return (
            <g key={n.idx}>
              <path d={b.d} fill="none" stroke="#fff" strokeOpacity={on ? 0 : 0.32} strokeWidth=".3" strokeDasharray=".8 1.2" className="transition-[stroke-opacity] duration-500" />
              {on && (
                <g key={`b${active}`}>
                  <path d={b.d} fill="none" stroke="url(#hl-beam)" strokeWidth=".9" strokeLinecap="round" pathLength="1" className="hl-beam" />
                  <circle r="1.25" fill="#fff" className="hl-pulse">
                    <animateMotion dur="1.4s" begin="0.15s" repeatCount="indefinite" path={b.d} />
                  </circle>
                  <circle cx={n.at[0]} cy={n.at[1]} r="2" fill="none" stroke="#f6c445" strokeWidth=".35" className="hl-hit" />
                </g>
              )}
            </g>
          );
        })}
      </svg>

      {/* The lens: clear glass that only lifts the colour of the photo behind it, a scan sweep, a crosshair and the
          dot globe. No fill, no blur, so the field stays visible through it. */}
      <div
        className="hl-in hl-lens relative grid h-[320px] w-[320px] shrink-0 place-items-center overflow-hidden rounded-full border-2 border-white/80 shadow-[0_0_0_7px_rgba(255,255,255,.16),0_34px_60px_-30px_rgba(13,38,20,.6),inset_0_0_46px_rgba(255,255,255,.28)]"
        style={{ '--i': 2, backdropFilter: 'saturate(1.3) brightness(1.07) contrast(1.05)', WebkitBackdropFilter: 'saturate(1.3) brightness(1.07) contrast(1.05)' }}
      >
        {/* Glass glint, top left */}
        <div aria-hidden="true" className="pointer-events-none absolute inset-0 rounded-full bg-[radial-gradient(circle_at_28%_22%,rgba(255,255,255,.34),transparent_42%)]" />
        {/* Scan sweep in ripe-paddy gold, turning like a radar */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 rounded-full motion-safe:animate-[spin_7s_linear_infinite]"
          style={{ background: 'conic-gradient(from 0deg, transparent 0deg 285deg, rgba(246,196,69,.08) 315deg, rgba(246,196,69,.45) 358deg, rgba(255,255,255,.7) 359.5deg, transparent 360deg)' }}
        />
        {/* Crosshair, two range rings and the ticks on the crosshair */}
        <div aria-hidden="true" className="pointer-events-none absolute inset-x-6 top-1/2 h-px bg-white/45" />
        <div aria-hidden="true" className="pointer-events-none absolute inset-y-6 left-1/2 w-px bg-white/45" />
        <div aria-hidden="true" className="pointer-events-none absolute inset-[22%] rounded-full border border-white/40" />
        <div aria-hidden="true" className="pointer-events-none absolute inset-[40%] rounded-full border border-white/30" />
        <div aria-hidden="true" className="hl-ripple pointer-events-none absolute inset-[30%] rounded-full border border-white/60" />
        <canvas ref={canvasRef} className="relative h-full w-full rounded-full" aria-hidden="true" />
        {/* Target lock: corner brackets that glide inside the glass towards the chip being read */}
        {!still && (
          <div aria-hidden="true" className="hl-lock pointer-events-none absolute left-1/2 top-1/2 h-14 w-14"
            style={{ transform: `translate(-50%, -50%) translate(${(lock.ux * 92).toFixed(1)}px, ${(lock.uy * 92).toFixed(1)}px)` }}>
            <span key={active} className="hl-lock-in absolute inset-0">
              <i className="absolute left-0 top-0 h-4 w-4 border-l-[3px] border-t-[3px] border-[#f6c445]" />
              <i className="absolute right-0 top-0 h-4 w-4 border-r-[3px] border-t-[3px] border-[#f6c445]" />
              <i className="absolute bottom-0 left-0 h-4 w-4 border-b-[3px] border-l-[3px] border-[#f6c445]" />
              <i className="absolute bottom-0 right-0 h-4 w-4 border-b-[3px] border-r-[3px] border-[#f6c445]" />
              <i className="absolute left-1/2 top-1/2 h-1.5 w-1.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-white shadow-[0_0_0_3px_rgba(246,196,69,.45)]" />
            </span>
          </div>
        )}
        <div className="pointer-events-none absolute inset-0 grid place-items-center">
          <div className="rounded-2xl border border-white/90 bg-white/88 px-4 py-1.5 text-center shadow-[0_10px_26px_-10px_rgba(13,38,20,.45)] backdrop-blur-md">
            <span className="block font-mono text-[10.5px] font-bold tracking-[0.16em] text-paddy-700">
              AGROS · {T('লেন্স', 'LENS')}
            </span>
            <span className="block text-[11.5px] font-semibold text-primary-900">
              {T('মাঠ থেকে যা পড়ে', 'What it reads in a field')}
            </span>
            {/* the readout: which chip the lens is on */}
            {!still && (
              <span aria-hidden="true" className="mt-1 flex items-center justify-center gap-1.5 border-t border-primary-900/10 pt-1 font-mono text-[9.5px] font-bold uppercase tracking-[0.12em] text-primary-700">
                <span className="hl-rec h-1.5 w-1.5 rounded-full bg-[#f42a41]" />
                <span key={active} className="hl-readout">{T('পড়ছে', 'Reading')} {lang === 'bn' ? bnDigits(cur.idx) : cur.idx}</span>
              </span>
            )}
          </div>
        </div>
      </div>

      {/* 5 chips, each centred on its spot round the lens; the one being read lights up */}
      {nodes.map((n, i) => {
        const on = !still && i === active;
        return (
          <Link
            key={n.idx}
            to={n.to}
            onMouseEnter={() => { setActive(i); setHold(true); }}
            onMouseLeave={() => setHold(false)}
            onFocus={() => { setActive(i); setHold(true); }}
            onBlur={() => setHold(false)}
            className="hl-in hl-chip group absolute z-10 -translate-x-1/2 -translate-y-1/2 rounded-2xl focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#f6c445]"
            style={{ '--i': 3 + i, left: `${n.at[0]}%`, top: `${n.at[1]}%` }}
          >
            <span
              style={{ animationDelay: n.delay }}
              className={`hl-float relative flex backdrop-blur-md items-center gap-2.5 rounded-2xl border px-3 py-2 text-left transition-all duration-500 group-hover:scale-105 ${on ? 'hl-chip-on scale-[1.07] border-2 border-[#f6c445] !bg-white shadow-[0_0_0_5px_rgba(246,196,69,.38),0_0_28px_rgba(246,196,69,.55),0_18px_36px_-12px_rgba(13,38,20,.5)]' : 'border-white/80 !bg-white/92 shadow-[0_14px_32px_-12px_rgba(13,38,20,.34)]'}`}
            >
              <span className={`relative flex h-2 w-2 shrink-0 rounded-full ${n.dot}`}>
                <span className={`hl-ping absolute inset-0 rounded-full ${n.dot}`} />
              </span>
              <span className="min-w-0">
                <span className="flex items-center gap-1.5 whitespace-nowrap">
                  <span className={`font-mono text-[10px] font-bold transition-colors ${on ? 'text-paddy-700' : 'text-[#d6364a]'}`}>{lang === 'bn' ? bnDigits(n.idx) : n.idx}</span>
                  <span className="text-[12.5px] font-bold text-ink group-hover:text-primary-800">{n.label}</span>
                </span>
                <span className="block whitespace-nowrap text-[11px] font-medium text-muted">{n.sub}</span>
              </span>
              {/* a thin bar along the chip's foot fills while it is being read */}
              {on && !hold && <span key={`f${active}`} aria-hidden="true" className="hl-fill absolute inset-x-3 bottom-1 h-[2px] rounded-full" />}
            </span>
          </Link>
        );
      })}
    </div>
  );
}
