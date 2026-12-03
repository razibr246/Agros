// "Show us your field", acted out on the aerial photo in the three steps the panel beside it lists (FieldFirstStep.jsx
// sets `stage`): 1, a pin drops onto the big green plot with a ripple and a label; 2, the plot's edge is traced, the
// corners pop up and the size chip appears; 3, a scan runs across the plot and three chips fan out with what the app
// works out (union, soil, 25 years of weather). It is an example, labelled so; the real picking happens on /farmer/farm.
// The SVG uses the photo's own pixel grid and the same centred cover crop as the photo under it (the photo must be
// drawn with focus "50% 50%"), so the drawing stays on the plot at every screen size.
import { useEffect, useRef, useState } from 'react';
import { useStore } from '../../store';

const W = 1672, H = 941; // the landParcels photo
// The large paddy plot just below the centre, traced from the photo (corners in photo pixels).
const PLOT = [[659, 638], [856, 562], [997, 566], [1097, 646], [864, 794]];
const PIN = [872, 655];
const MID = [880, 650]; // where the chips' lines start

export default function FieldPinDemo({ stage = 3, cycle = 0, still = false }) {
  const { T } = useStore();
  const ref = useRef(null);
  // On a phone the photo (and this drawing) is shrunk about four times; the pin, label and chips grow back so they
  // stay readable. z = 1 on a desktop-sized photo.
  const [z, setZ] = useState(1);
  // The right edge of the photo that is actually on screen (the cover crop trims the sides of a tall box).
  const [right, setRight] = useState(W);
  useEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    const ro = new ResizeObserver(() => {
      const k = Math.max(el.clientWidth / W, el.clientHeight / H);
      setZ(Math.min(2.6, Math.max(1, 0.6 / k)));
      setRight(W / 2 + el.clientWidth / k / 2);
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  // Entering a stage plays with its delays; leaving (the loop starting over) fades out quickly and together.
  const tr = (on, ms, delay = 0, ease = 'cubic-bezier(.22,1,.36,1)') => (still ? 'none' : on ? `all ${ms}ms ${ease} ${delay}ms` : 'all 380ms ease-in 0ms');
  const s1 = stage >= 1, s2 = stage >= 2, s3 = stage >= 3;
  const pts = PLOT.map((p) => p.join(',')).join(' ');
  const chips = [
    { k: 'union', head: T('ইউনিয়ন', 'Union'), sub: T('কোন এলাকা', 'which area'), color: '#7cc4f0' },
    { k: 'soil', head: T('মাটি', 'Soil'), sub: T('বুনট আর পিএইচ', 'texture and pH'), color: '#e0a35c' },
    { k: 'wx', head: T('২৫ বছরের আবহাওয়া', '25 years of weather'), sub: T('নাসার তথ্য', 'NASA data'), color: '#f6c445' },
  ];
  const cw = 300, ch = 74; // chip size before scaling
  // Chips grow with z like the label, but never past the visible right edge of the photo.
  const zc = Math.max(0.8, Math.min(z, (right - 24 - (MID[0] + 70)) / cw));
  const cx = Math.min(1150, right - 24 - cw * zc);
  return (
    <svg ref={ref} viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="xMidYMid slice" aria-hidden="true" className="fs-demo pointer-events-none absolute inset-0 h-full w-full">
      <defs>
        <filter id="fpd-glow" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="6" /></filter>
        <filter id="fpd-shadow" x="-50%" y="-50%" width="200%" height="200%"><feDropShadow dx="0" dy="6" stdDeviation="7" floodColor="#0d2614" floodOpacity=".45" /></filter>
        <clipPath id="fpd-plot"><polygon points={pts} /></clipPath>
        <linearGradient id="fpd-scan" x1="0" x2="1" y1="0" y2="0">
          <stop offset="0" stopColor="#fff2b8" stopOpacity="0" /><stop offset=".7" stopColor="#fff2b8" stopOpacity=".55" /><stop offset="1" stopColor="#ffffff" stopOpacity=".95" />
        </linearGradient>
      </defs>

      {/* Step 2: the plot, a soft fill, a blurred glow and the traced edge */}
      <polygon points={pts} fill="#f6c453" style={{ opacity: s2 ? 0.2 : 0, transition: tr(s2, 900, 1000) }} />
      <polygon points={pts} fill="none" stroke="#f6c453" strokeWidth="14" filter="url(#fpd-glow)" pathLength="1" strokeDasharray="1"
        style={{ strokeDashoffset: s2 ? 0 : 1, opacity: s2 ? 0.8 : 0, transition: tr(s2, 1400, 100, 'ease-in-out') }} />
      <polygon points={pts} fill="none" stroke="#fff7df" strokeWidth="4.5" strokeLinejoin="round" pathLength="1" strokeDasharray="1"
        style={{ strokeDashoffset: s2 ? 0 : 1, transition: tr(s2, 1400, 100, 'ease-in-out') }} />
      {PLOT.map(([x, y], i) => (
        <circle key={i} cx={x} cy={y} r="9" fill="#fff" stroke="#c98a12" strokeWidth="4" className="fs-handle"
          style={{ opacity: s2 ? 1 : 0, transform: s2 ? 'scale(1)' : 'scale(0)', transformOrigin: `${x}px ${y}px`, transition: tr(s2, 420, 350 + i * 230, 'cubic-bezier(.34,1.8,.64,1)') }} />
      ))}
      {/* the size chip, sitting on the lower edge */}
      <g transform={`translate(${780 - 10 * z} ${812}) scale(${z})`} style={{ opacity: s2 ? 1 : 0, transition: tr(s2, 450, 1500) }}>
        <g style={{ transform: s2 ? 'none' : 'translateY(12px)', transition: tr(s2, 450, 1500) }}>
          <rect width="236" height="44" rx="22" fill="#13261b" fillOpacity=".86" stroke="#f6c445" strokeOpacity=".6" strokeWidth="1.5" />
          <path d="M18 28 l10 -10 l12 12 l-10 10 z M24 24 l3 3 M28 20 l3 3 M32 24 l3 3" fill="none" stroke="#f6c445" strokeWidth="2.2" strokeLinejoin="round" transform="translate(-2 -7)" />
          <text x="46" y="29" fontSize="18" fontWeight="600" fill="#fff7df">{T('মাপ: শতক বা বিঘায়', 'Size: decimal or bigha')}</text>
        </g>
      </g>

      {/* Step 3: a band of light runs across the plot, then the three things the app works out fan out from it */}
      {s3 && !still && (
        <g clipPath="url(#fpd-plot)" key={`scan${cycle}`}>
          <rect className="fs-scan" x="560" y="540" width="200" height="280" fill="url(#fpd-scan)" />
        </g>
      )}
      {chips.map((c, i) => {
        const y = MID[1] + (i - 1) * (ch + 22) * zc - (ch * zc) / 2;
        const d = 700 + i * 260;
        return (
          <g key={c.k}>
            <path d={`M ${MID[0]} ${MID[1]} C ${MID[0] + 150} ${MID[1]}, ${cx - 120} ${y + (ch * zc) / 2}, ${cx} ${y + (ch * zc) / 2}`} fill="none" stroke={c.color}
              strokeWidth={2.5 * z} strokeDasharray="1" pathLength="1" strokeLinecap="round"
              style={{ strokeDashoffset: s3 ? 0 : 1, opacity: s3 ? 0.9 : 0, transition: tr(s3, 600, d - 350, 'ease-out') }} />
            <g transform={`translate(${cx} ${y}) scale(${zc})`}>
              <g style={{ opacity: s3 ? 1 : 0, transform: s3 ? 'none' : 'translateX(-24px) scale(.92)', transition: tr(s3, 520, d, 'cubic-bezier(.34,1.4,.64,1)') }}>
                <rect width={cw} height={ch} rx="20" fill="#fffdf6" fillOpacity=".97" filter="url(#fpd-shadow)" />
                <circle cx="34" cy={ch / 2} r="15" fill={c.color} fillOpacity=".25" />
                <circle cx="34" cy={ch / 2} r="7" fill={c.color} />
                <text x="62" y="32" fontSize="21" fontWeight="700" fill="#13261b">{c.head}</text>
                <text x="62" y="56" fontSize="16" fontWeight="500" fill="#5f6b62">{c.sub}</text>
              </g>
            </g>
          </g>
        );
      })}
      <circle cx={MID[0]} cy={MID[1]} r={7 * z} fill="#fff7df" style={{ opacity: s3 ? 1 : 0, transition: tr(s3, 300, 400) }} />

      {/* Step 1: the pin drops in with a bounce; a ripple spreads where it lands and its shadow grows */}
      {s1 && !still && <circle key={`rip${cycle}`} className="fs-ripple" cx={PIN[0]} cy={PIN[1]} r={30 * z} fill="none" stroke="#fff7df" strokeWidth={4} />}
      <ellipse cx={PIN[0]} cy={PIN[1] + 4} rx={22 * z} ry={7 * z} fill="#0d2614" style={{ opacity: s1 ? 0.35 : 0, transition: tr(s1, 500, 350) }} />
      <g style={{ transform: s1 ? 'translateY(0)' : 'translateY(-140px)', opacity: s1 ? 1 : 0, transition: tr(s1, 750, 0, 'cubic-bezier(.34,1.56,.64,1)') }}>
        <g transform={`translate(${PIN[0]} ${PIN[1]}) scale(${z})`} filter="url(#fpd-shadow)">
          <path d="M0 0 C -8 -18 -34 -36 -34 -62 A 34 34 0 1 1 34 -62 C 34 -36 8 -18 0 0 Z" fill="#2f6e2f" stroke="#fff" strokeWidth="5" />
          <circle cx="0" cy="-62" r="12" fill="#fff" />
        </g>
      </g>
      {/* the label, centred above the pin */}
      <g transform={`translate(${PIN[0] - 145 * z} ${PIN[1] - 200 * z}) scale(${z})`}>
        <g style={{ opacity: s1 ? 1 : 0, transform: s1 ? 'none' : 'translateY(10px)', transition: tr(s1, 480, 750) }}>
          <rect width="290" height="84" rx="22" fill="#fffdf6" opacity=".96" filter="url(#fpd-shadow)" />
          <text x="22" y="36" fontSize="27" fontWeight="700" fill="#13261b">{T('আপনার জমি এখানে', 'Your field here')}</text>
          <text x="22" y="66" fontSize="20" fontWeight="600" fill="#8a6411">{T('উদাহরণ', 'Example')}</text>
        </g>
      </g>
    </svg>
  );
}
