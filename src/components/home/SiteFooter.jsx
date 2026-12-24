// The public home's footer: the same links and words as before, in Agros's dusk-over-the-paddy palette. One moment of
// motion when it scrolls into view (a kantha stitch draws across, the columns come in one after another); after that
// only the clock ticks and a few fireflies drift. Everything stops for people who ask for less motion.
import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowUp, Droplets, Sprout, ScanLine, Layers, Wheat, Users, Sparkles, ShieldCheck, Radar as RadarIcon, MapPinned, Swords, Clock } from 'lucide-react';
import BrandMark from '../brand/BrandMark';
import { useStore } from '../../store';
import { scrollToTop } from '../Motion';
import { bnDigits, banglaDate, todayDhaka, BN_MONTHS, BN_MONTHS_EN } from '../../engine/dates';
import { PROJECT_NAME, PROJECT_TAGLINE, PROJECT_EVENT, PROJECT_TEAM } from '../../config/brand';
import { GAMES } from '../../data/games';
import './siteFooter.css';

// The six seasons (ঋতু), two Bangla months each from Boishakh.
const RITU = [
  { bn: 'গ্রীষ্ম', en: 'summer' }, { bn: 'বর্ষা', en: 'monsoon' }, { bn: 'শরৎ', en: 'early autumn' },
  { bn: 'হেমন্ত', en: 'late autumn' }, { bn: 'শীত', en: 'winter' }, { bn: 'বসন্ত', en: 'spring' },
];

const FLIES = Array.from({ length: 24 }, (_, i) => {
  const r = (n) => { const x = Math.sin((i + 1) * 91.7 + n * 13.3) * 43758.5; return x - Math.floor(x); };
  const sz = i % 5 === 0 ? 5.5 : i % 3 === 0 ? 4.2 : 3.2;
  return {
    left: `${(r(1) * 96 + 2).toFixed(1)}%`,
    top: `${(r(2) * 82 + 6).toFixed(1)}%`,
    d: `${(-r(3) * 11).toFixed(1)}s`,
    t: `${(6.5 + r(4) * 7.5).toFixed(1)}s`,
    w: `${sz}px`,
  };
});

const STARS = Array.from({ length: 18 }, (_, i) => {
  const r = (n) => { const x = Math.sin((i + 7) * 57.3 + n * 19.7) * 28419.1; return x - Math.floor(x); };
  return { cx: (r(1) * 1400 + 20).toFixed(1), cy: (r(2) * 130 + 12).toFixed(1), r: (0.8 + r(3) * 1.4).toFixed(2), d: `${(-r(4) * 5).toFixed(1)}s` };
});

function useDhakaClock() {
  const fmt = () => new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: true, timeZone: 'Asia/Dhaka' }).format(new Date());
  const [t, setT] = useState(fmt);
  useEffect(() => { const id = setInterval(() => setT(fmt()), 1000); return () => clearInterval(id); }, []);
  return t;
}

function useSeen(ref) {
  const [seen, setSeen] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof IntersectionObserver === 'undefined') { setSeen(true); return undefined; }
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { setSeen(true); io.disconnect(); } }, { threshold: 0.02, rootMargin: '0px 0px 80px 0px' });
    io.observe(el);
    return () => io.disconnect();
  }, [ref]);
  return seen;
}

function FootLink({ to, icon: Icon, tone, children }) {
  return (
    <Link to={to} className="sf-link ag-foot-link text-white/80 hover:text-white">
      <span className={`sf-ico mr-2 grid h-7 w-7 place-items-center rounded-lg bg-white/[.06] ring-1 ring-white/10 ${tone}`}><Icon size={14} /></span>
      {children}
    </Link>
  );
}

export default function SiteFooter() {
  const { s, T, L } = useStore();
  const lang = s.lang;
  const ref = useRef(null);
  const seen = useSeen(ref);
  const time = useDhakaClock();
  const b = banglaDate(todayDhaka());
  const ritu = RITU[Math.floor(b.month / 2)];
  const year = new Date().getFullYear();
  const cols = [
    {
      head: T('কৃষক সেবা', 'Farmer suite'), dot: 'bg-coral-400',
      links: [
        ['/farmer', Droplets, 'text-mint-300', T('কৃষকের পাতা', 'Farmer view')],
        ['/farmer/plan', Sprout, 'text-mint-300', T('মৌসুমের পরিকল্পনা', 'Season plan')],
        ['/farmer/doctor', ScanLine, 'text-coral-300', T('ফসলের ডাক্তার', 'Crop Doctor')],
        ['/farmer/future', Layers, 'text-quantum-300', T('জমির ভবিষ্যৎ', 'Field Future')],
        ['/farmer/harvest', Wheat, 'text-paddy-300', T('ফসল তোলার হিসাব', 'Harvest timing')],
        ['/farmer/community', Users, 'text-mint-300', T('কৃষি চাতাল (কমিউনিটি)', 'Krishi Chatal')],
        ['/buyer', Sparkles, 'text-coral-300', T('সরাসরি ক্রেতা বাজার', 'Direct Buyer Market')],
      ],
    },
    {
      head: T('কর্মকর্তা ও রাডার', 'Officer & radar'), dot: 'bg-mint-400',
      links: [
        ['/officer', ShieldCheck, 'text-mint-300', T('কর্মকর্তার পাতা', 'Officer view')],
        ['/officer/radar', RadarIcon, 'text-azure-300', T('রোপণ রাডার', 'Ropon Radar')],
        ['/officer/map', MapPinned, 'text-coral-300', T('এলাকার মানচিত্র', 'Area map')],
        ['/farm', Swords, 'text-paddy-300', T('মাঠের মানুষ ৩ডি গেম', '3D Farm Game')],
        ['/kids', Sparkles, 'text-rose-300', L(GAMES.kids.name)],
      ],
    },
  ];

  return (
    <footer ref={ref} data-dark-band="true" data-seen={seen} className="site-foot dot-matrix-footer relative overflow-hidden pb-20 pt-12 text-primary-100">
      <div className="bg-grid-fade pointer-events-none absolute inset-0 opacity-35" aria-hidden="true" />
      <div className="sf-horizon-glow pointer-events-none absolute inset-x-0 bottom-0 h-56" aria-hidden="true" />

      {/* Living twilight sky: twinkling stars, soft moon glow & gliding dusk birds */}
      <svg className="pointer-events-none absolute inset-x-0 top-0 h-44 w-full" viewBox="0 0 1440 180" preserveAspectRatio="xMidYMin slice" aria-hidden="true">
        <defs>
          <radialGradient id="sf-moon-glow" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#fef3c7" stopOpacity=".35" />
            <stop offset="60%" stopColor="#fde68a" stopOpacity=".08" />
            <stop offset="100%" stopColor="#fde68a" stopOpacity="0" />
          </radialGradient>
        </defs>
        {STARS.map((st, i) => (
          <circle key={i} className="sf-star" cx={st.cx} cy={st.cy} r={st.r} fill="#fef3c7" style={{ animationDelay: st.d }} />
        ))}
        <g transform="translate(1260 56)">
          <circle r="48" fill="url(#sf-moon-glow)" className="sf-moon-halo" />
          <path d="M-4 -14 A14 14 0 1 0 12 10 A11 11 0 1 1 -4 -14 Z" fill="#fef3c7" opacity=".82" />
        </g>
        <line className="sf-shoot" x1="220" y1="22" x2="310" y2="54" stroke="#fef3c7" strokeWidth="1.6" strokeLinecap="round" />
        <g className="sf-birds">
          {/* Lead dusk bird with streamlined body, beak, flared tail & articulated flapping wings */}
          <g transform="translate(0 78)">
            <g className="sf-bird-bob">
              {/* Far wing */}
              <path className="sf-wing-back" d="M-2 -1 Q-9 -12 -18 -9 Q-12 -3 -2 1 Z" fill="#c9a452" opacity=".72" />
              {/* Streamlined body, head, beak & notched tail */}
              <path d="M-16 1 Q-10 -2 -2 -1.6 Q5 -2.5 11 -1.8 L16 -0.8 L11 0.8 Q5 2.6 -4 2.2 Q-11 2.4 -17 4.2 L-14.5 1.4 Z" fill="#f6e2b3" opacity=".88" />
              <circle cx="9.2" cy="-1.2" r=".7" fill="#10251c" />
              {/* Near wing with feathered trailing edge */}
              <path className="sf-wing-front" d="M-1 0.5 Q-4 -10 -15 -14 Q-13 -6 -7 -2 Q-4 0 -1 1.4 Z" fill="#fde68a" opacity=".92" />
            </g>
          </g>
          {/* Second trailing bird slightly higher/smaller */}
          <g transform="translate(-32 90) scale(0.78)">
            <g className="sf-bird-bob" style={{ animationDelay: '.35s' }}>
              <path className="sf-wing-back" style={{ animationDelay: '.18s' }} d="M-2 -1 Q-9 -12 -18 -9 Q-12 -3 -2 1 Z" fill="#9cdbc1" opacity=".6" />
              <path d="M-16 1 Q-10 -2 -2 -1.6 Q5 -2.5 11 -1.8 L16 -0.8 L11 0.8 Q5 2.6 -4 2.2 Q-11 2.4 -17 4.2 L-14.5 1.4 Z" fill="#d4f4e4" opacity=".8" />
              <path className="sf-wing-front" style={{ animationDelay: '.18s' }} d="M-1 0.5 Q-4 -10 -15 -14 Q-13 -6 -7 -2 Q-4 0 -1 1.4 Z" fill="#ecfdf5" opacity=".86" />
            </g>
          </g>
          {/* Third distant bird for natural V-formation depth */}
          <g transform="translate(-54 70) scale(0.58)">
            <g className="sf-bird-bob" style={{ animationDelay: '.7s' }}>
              <path className="sf-wing-back" style={{ animationDelay: '.36s' }} d="M-2 -1 Q-9 -12 -18 -9 Q-12 -3 -2 1 Z" fill="#c9a452" opacity=".5" />
              <path d="M-16 1 Q-10 -2 -2 -1.6 Q5 -2.5 11 -1.8 L16 -0.8 L11 0.8 Q5 2.6 -4 2.2 Q-11 2.4 -17 4.2 L-14.5 1.4 Z" fill="#f6e2b3" opacity=".68" />
              <path className="sf-wing-front" style={{ animationDelay: '.36s' }} d="M-1 0.5 Q-4 -10 -15 -14 Q-13 -6 -7 -2 Q-4 0 -1 1.4 Z" fill="#fde68a" opacity=".74" />
            </g>
          </g>
        </g>
      </svg>

      {/* Living golden fireflies (জোনাকি পোকা) */}
      <div className="pointer-events-none absolute inset-0" aria-hidden="true">
        {FLIES.map((f, i) => <span key={i} className="sf-fly" style={{ left: f.left, top: f.top, width: f.w, height: f.w, animationDelay: f.d, animationDuration: f.t }} />)}
      </div>

      {/* Dusk paddy field horizon with gently swaying golden stalks */}
      <svg className="pointer-events-none absolute inset-x-0 bottom-0 h-28 w-full" viewBox="0 0 1440 112" preserveAspectRatio="xMidYMax slice" aria-hidden="true">
        <path d="M0 78 Q220 58 460 72 T960 68 T1440 74 V112 H0 Z" fill="#0c281c" opacity=".78" />
        <path d="M0 88 Q280 72 560 86 T1120 80 T1440 86 V112 H0 Z" fill="#081d14" opacity=".92" />
        {[48, 92, 168, 240, 326, 412, 510, 628, 742, 856, 974, 1088, 1196, 1292, 1384].map((x, i) => (
          <g key={x} transform={`translate(${x} ${90 + (i % 3) * 4})`}>
            <g className="sf-stalk" style={{ transformOrigin: '0px 0px', animationDelay: `${(-i * 0.37).toFixed(2)}s`, animationDuration: `${(3.2 + (i % 4) * 0.5).toFixed(2)}s` }}>
              <path d="M0 0 Q-2 -16 4 -28" fill="none" stroke={i % 2 === 0 ? '#e9c46a' : '#85c79e'} strokeWidth="1.5" strokeLinecap="round" opacity=".32" />
              <ellipse cx="4" cy="-28" rx="2.4" ry="5" transform="rotate(24 4 -28)" fill="#e9c46a" opacity=".28" />
            </g>
          </g>
        ))}
      </svg>

      {/* The kantha stitch that draws across when the footer comes into view */}
      <svg className="sf-stitch page-shell relative z-10 block h-4 w-full" viewBox="0 0 1200 16" preserveAspectRatio="none" aria-hidden="true">
        <path d="M0 8 H1200" pathLength="1" className="sf-stitch-run" />
        <path d="M0 8 H1200" pathLength="1" className="sf-stitch-glow" />
        <path d="M0 8 H1200" pathLength="1" className="sf-stitch-shimmer" />
      </svg>

      <div className="page-shell relative z-10 mt-8 grid gap-10 md:grid-cols-[1.4fr_1fr_1fr_1.25fr]">
        <div className="sf-col" style={{ '--i': 0 }}>
          <BrandMark inverse />
          <p className="mt-4 max-w-md text-[15px] leading-7 text-[#a9bdb3]">{L(PROJECT_TAGLINE)}</p>
          <div className="sf-clock mt-5 inline-flex flex-col gap-1 rounded-2xl border border-white/12 bg-white/[.05] px-4 py-3">
            <span className="inline-flex items-center gap-2 font-mono text-[13px] text-mint-300">
              <span className="sf-live" aria-hidden="true" />
              <Clock size={14} className="text-coral-300" />
              {T('ঢাকা', 'Dhaka')} · <span className="tabular text-white">{lang === 'bn' ? bnDigits(time) : time}</span>
            </span>
            <span className="text-[13px] text-[#a9bdb3]">
              {T(`আজ ${bnDigits(b.day)} ${BN_MONTHS[b.month]} ${bnDigits(b.year)}, ${ritu.bn}কাল`, `Today ${b.day} ${BN_MONTHS_EN[b.month]} ${b.year} by the Bangla calendar, ${ritu.en}`)}
            </span>
          </div>
        </div>

        {cols.map((c, k) => (
          <nav key={k} className="sf-col space-y-3 text-[14.5px]" style={{ '--i': k + 1 }} aria-label={c.head}>
            <div className="flex items-center gap-2 text-[13px] font-semibold text-white/90"><span className={`h-2 w-2 rounded-full ${c.dot}`} />{c.head}</div>
            <div className="flex flex-col gap-1.5">
              {c.links.map(([to, Icon, tone, label]) => <FootLink key={to} to={to} icon={Icon} tone={tone}>{label}</FootLink>)}
            </div>
          </nav>
        ))}

        <div className="sf-col space-y-3 text-[14px] leading-6 text-[#a9bdb3]" style={{ '--i': 3 }}>
          <div className="flex items-center gap-2 text-[13px] font-semibold text-white/90"><span className="h-2 w-2 rounded-full bg-azure-400" />{T('প্রকল্প ও স্বচ্ছতা', 'Provenance')}</div>
          <p className="text-white/85">{L(PROJECT_EVENT)}</p>
          <p className="rounded-2xl border border-white/10 bg-white/[.04] p-3.5">{T('সিদ্ধান্ত নিতে সহায়ক একটি মাধ্যম, ফলনের নিশ্চয়তা নয়। ফসলের সীমা ও মাঠের কাজ আমাদের কৃষিতত্ত্ব শিক্ষক, কৃষি বিশেষজ্ঞ ও স্থানীয় কৃষি কর্মকর্তাদের সঙ্গে পর্যালোচনা করা; জমির চূড়ান্ত সিদ্ধান্তের আগে উপজেলা কৃষি অফিসের পরামর্শ নিন।', 'A decision-support tool, not a yield guarantee. Crop thresholds and field workflows are reviewed with our agronomy faculty, domain expert, and local agriculture officers — always confirm plot-level actions with your Upazila Agriculture Office.')}</p>
          <div className="flex flex-wrap gap-2 pt-1 text-[13.5px]">
            <Link to="/team" className="sf-pill font-semibold text-mint-300">{T('দল ও মাঠের প্রমাণ', 'Team & field proof')}</Link>
            <Link to="/business" className="sf-pill text-white/80">{T('ব্যবসা ও প্রভাব', 'Business & impact')}</Link>
            <Link to="/whitepaper" className="sf-pill text-white/80">{T('হোয়াইটপেপার', 'Whitepaper')}</Link>
          </div>
        </div>
      </div>

      <div className="page-shell relative z-10 mt-12 flex flex-wrap items-center justify-between gap-4 border-t border-white/10 pt-6 text-[13.5px] text-[#a9bdb3]">
        <p>
          © {lang === 'bn' ? bnDigits(year) : year} {PROJECT_NAME} {T('— নির্মাণে', 'by')}{' '}
          <a href="https://www.linkedin.com/in/razibr246" target="_blank" rel="noopener noreferrer" className="ag-foot-link font-semibold text-white">{PROJECT_TEAM}</a>
          {' · '}
          <Link to="/credits" className="ag-foot-link font-semibold text-white">{T('ছবির কৃতজ্ঞতা', 'Photo credits')}</Link>
        </p>
        <button type="button" onClick={() => scrollToTop(true)} className="sf-top group inline-flex min-h-[44px] items-center gap-2 rounded-full border border-white/15 bg-white/[.06] px-4 py-2 text-[13px] font-semibold text-mint-300 transition hover:border-paddy-300/60 hover:bg-white/10 hover:text-white">
          <span className="sf-top-ico grid h-6 w-6 place-items-center rounded-full bg-paddy-300/20 text-paddy-300"><ArrowUp size={14} /></span>
          {T('উপরে ফিরে যান', 'Back to top')}
        </button>
      </div>
    </footer>
  );
}
