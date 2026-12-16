// Today's root-zone water, drawn: a slice of the field with the crop on top, its roots reaching down to the depth the
// FAO-56 model uses today, the soil water as a level that fills it (with a slow ripple), and the line below which the
// crop starts to suffer. Beside it, the same balance run through the next seven forecast days. All numbers are the
// model's (fieldwater.js), from Open-Meteo rain and ET₀ — an estimate, not a soil-moisture reading.
import { useStore } from '../../store';
import { Tags, CountUp } from '../ui';
import { bnDigits, num, parseISO } from '../../engine/dates';
import './soilWater.css';

const WEEKDAY = { bn: ['রবি', 'সোম', 'মঙ্গল', 'বুধ', 'বৃহস্পতি', 'শুক্র', 'শনি'], en: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] };

export default function SoilWaterColumn({ fw }) {
  const { s, T } = useStore();
  const lang = s.lang;
  const { now } = fw;
  const pctOf = (x) => Math.max(0, Math.min(1, 1 - x.Dr / x.TAW));
  const full = pctOf(now);
  const stress = 1 - now.RAW / now.TAW;
  const rootCm = Math.round((now.zr ?? 0) * 100);
  const days = [{ ...now, today: true }, ...(fw.ahead ?? []).slice(0, 7)].map((x) => ({ d: x.d, p: pctOf(x), stress: 1 - x.RAW / x.TAW, rain: x.rain ?? 0, today: !!x.today }));

  // the slice: soil from y=40 (surface) to y=200; the water level rises from the bottom
  const top = 40, bot = 200, H = bot - top;
  const lvl = bot - full * H, sLine = bot - stress * H;
  const ok = full >= stress;

  // seven-day line
  const W = 260, CH = 120, pad = 14;
  const xs = (i) => pad + (i * (W - pad * 2)) / Math.max(1, days.length - 1);
  const ys = (p) => 12 + (1 - p) * (CH - 34);
  const path = days.map((x, i) => `${i ? 'L' : 'M'}${xs(i).toFixed(1)} ${ys(x.p).toFixed(1)}`).join(' ');
  const area = `${path} L${xs(days.length - 1).toFixed(1)} ${CH - 22} L${xs(0).toFixed(1)} ${CH - 22} Z`;
  const stressY = ys(days[0].stress);

  return (
    <div className="sw-wrap mt-5 rounded-2xl bg-white/12 p-3.5 ring-1 ring-white/15 backdrop-blur-xs" data-ok={ok}>
      <div className="flex items-baseline justify-between gap-2 text-[13.5px] text-white/85">
        <span>{T('শিকড়ের নাগালে মাটির পানি', 'Water within reach of the roots')}</span>
        <span className="flex items-center gap-2"><b className="text-[22px] text-white tabular"><CountUp value={Math.round(full * 100)} />%</b><Tags list={['MODEL']} /></span>
      </div>

      <div className="mt-2 grid items-stretch gap-3 sm:grid-cols-[150px_minmax(0,1fr)]">
        <svg viewBox="0 0 150 210" className="sw-slice h-[190px] w-full" role="img"
          aria-label={T(`মাটির পানি ${bnDigits(Math.round(full * 100))}%, শিকড় প্রায় ${bnDigits(rootCm)} সেমি`, `Soil water ${Math.round(full * 100)}%, roots about ${rootCm} cm deep`)}>
          <defs>
            <linearGradient id="sw-soil" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#8a6a43" /><stop offset="1" stopColor="#4d3522" /></linearGradient>
            <linearGradient id="sw-water" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#7fd3f0" stopOpacity=".95" /><stop offset="1" stopColor="#2a7fb8" stopOpacity=".9" /></linearGradient>
            <clipPath id="sw-clip"><rect x="10" y={top} width="130" height={H} rx="12" /></clipPath>
          </defs>
          {/* sky and the crop */}
          <g className="sw-plant">
            <path d="M75 40 V14" stroke="#bfe6a8" strokeWidth="2.4" strokeLinecap="round" />
            <path d="M75 26 Q62 18 58 8 Q70 12 75 24" fill="#9fd88a" />
            <path d="M75 20 Q88 12 92 2 Q80 6 75 18" fill="#b9ec9f" />
          </g>
          <rect x="10" y={top} width="130" height={H} rx="12" fill="url(#sw-soil)" />
          <g clipPath="url(#sw-clip)">
            {/* the water, rising to today's level */}
            <g className="sw-fill" style={{ '--lvl': `${lvl - bot}px` }}>
              <path className="sw-wave" d={`M-40 ${bot} q 20 -6 40 0 t 40 0 t 40 0 t 40 0 t 40 0 t 40 0 V${bot + H} H-40 Z`} fill="url(#sw-water)" opacity=".85" />
              <rect x="0" y={bot + 3} width="150" height={H} fill="url(#sw-water)" opacity=".85" />
            </g>
            {/* soil crumbs */}
            {Array.from({ length: 26 }, (_, i) => <circle key={i} cx={16 + ((i * 47) % 118)} cy={top + 8 + ((i * 29) % (H - 14))} r={i % 3 ? 1.2 : 1.8} fill="#2e1f12" opacity=".35" />)}
            {/* roots, as deep as the model's root zone (scaled to the slice) */}
            <g className="sw-roots" stroke="#f1e2c2" strokeWidth="1.6" fill="none" strokeLinecap="round" opacity=".85">
              <path d={`M75 ${top} C75 ${top + 40} 70 ${top + 70} 72 ${bot - 12}`} pathLength="1" />
              <path d={`M75 ${top + 14} C60 ${top + 40} 46 ${top + 70} 40 ${top + 110}`} pathLength="1" />
              <path d={`M75 ${top + 18} C92 ${top + 44} 104 ${top + 80} 110 ${top + 120}`} pathLength="1" />
              <path d={`M73 ${top + 60} C62 ${top + 80} 58 ${top + 100} 56 ${bot - 20}`} pathLength="1" />
            </g>
          </g>
          {/* the stress line */}
          <line x1="6" x2="144" y1={sLine} y2={sLine} stroke="#fcd34d" strokeWidth="2" strokeDasharray="5 4" />
          <text x="144" y={sLine - 4} textAnchor="end" fontSize="9.5" fill="#fde68a" fontWeight="600">{T('টানের সীমা', 'stress line')}</text>
          <text x="14" y={bot + 9} fontSize="9" fill="#ffffffb3">{T(`শিকড় ~${bnDigits(rootCm)} সেমি`, `roots ~${rootCm} cm`)}</text>
        </svg>

        <div className="flex min-w-0 flex-col">
          <div className="text-[12.5px] text-white/75">{T('আগামী ৭ দিন, পূর্বাভাস ধরে (সেচ না দিলে)', 'Next 7 days on the forecast (if not watered)')}</div>
          <svg viewBox={`0 0 ${W} ${CH}`} className="mt-1 w-full flex-1" role="img" aria-label={T('সাত দিনের মাটির পানি', 'Soil water over seven days')}>
            <defs><linearGradient id="sw-area" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#bae6fd" stopOpacity=".55" /><stop offset="1" stopColor="#bae6fd" stopOpacity="0" /></linearGradient></defs>
            <rect x={pad} y={stressY} width={W - pad * 2} height={CH - 22 - stressY} fill="#f59e0b" opacity=".16" rx="4" />
            <line x1={pad} x2={W - pad} y1={stressY} y2={stressY} stroke="#fcd34d" strokeDasharray="4 4" strokeWidth="1.2" />
            <path d={area} fill="url(#sw-area)" className="sw-area" />
            <path d={path} fill="none" stroke="#e0f2fe" strokeWidth="2.4" strokeLinejoin="round" strokeLinecap="round" pathLength="1" className="sw-line" />
            {days.map((x, i) => (
              <g key={i}>
                {x.rain >= 1 && <rect x={xs(i) - 3} y={CH - 22 - Math.min(26, x.rain)} width="6" height={Math.min(26, x.rain)} rx="2" fill="#38bdf8" opacity=".7" />}
                <circle cx={xs(i)} cy={ys(x.p)} r={x.today ? 4.5 : 3} fill={x.p < x.stress ? '#fbbf24' : '#fff'} className="sw-dot" style={{ animationDelay: `${0.25 + i * 0.08}s` }} />
                <text x={xs(i)} y={CH - 6} textAnchor="middle" fontSize="10" fill="#ffffffb3">{x.today ? T('আজ', 'Now') : WEEKDAY[lang][new Date(parseISO(x.d)).getUTCDay()]}</text>
              </g>
            ))}
          </svg>
          <div className="mt-1 flex flex-wrap gap-x-3 gap-y-1 text-[11.5px] text-white/70">
            <span className="inline-flex items-center gap-1"><span className="h-0.5 w-4 rounded bg-sky-100" />{T('মাটির পানি', 'soil water')}</span>
            <span className="inline-flex items-center gap-1"><span className="h-2 w-2 rounded-sm bg-sky-400/70" />{T('বৃষ্টি', 'rain')}</span>
            <span className="inline-flex items-center gap-1"><span className="h-2 w-3 rounded-sm bg-amber-400/40" />{T('টানের এলাকা', 'stress zone')}</span>
            <span>{T(`আজ ${num(Math.round(full * 100), 'bn')}% → ${WEEKDAY.bn[new Date(parseISO(days.at(-1).d)).getUTCDay()]} ${num(Math.round(days.at(-1).p * 100), 'bn')}%`, `today ${Math.round(full * 100)}% → ${WEEKDAY.en[new Date(parseISO(days.at(-1).d)).getUTCDay()]} ${Math.round(days.at(-1).p * 100)}%`)}</span>
          </div>
        </div>
      </div>
    </div>
  );
}
