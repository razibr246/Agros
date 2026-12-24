// Original Bengal Botanical & Precision Agronomy SVG art system for Agros.
// Every illustration is hand-crafted for Agros's paddy-green, river-teal, sunrise-gold and terracotta palette.
import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import { useStore } from '../../store';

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
