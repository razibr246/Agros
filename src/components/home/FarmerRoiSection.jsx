import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Calculator,
  Droplets,
  CalendarClock,
  Building2,
  Briefcase,
  Leaf,
  RefreshCw,
  Info,
  TrendingUp,
  Fuel,
  Zap,
  Globe2,
  BadgeCheck,
  ArrowRight,
} from 'lucide-react';
import { useStore } from '../../store';
import { num } from '../../engine/dates';
import {
  AWD_DEFAULTS,
  SOWING_CROPS,
  SOWING_DEFAULTS,
  calculateFarmerRoi,
} from '../../engine/roiCalculator';
import { Card, Tags, Note } from '../ui';

// 16 Dec 2026: the calculator comes alive. Every figure glides to its new value when an input moves; the slider tracks
// fill; the results panel draws the AWD cycle in a field cross-section (flood, drain to 15 cm below the soil in the
// perforated "pani pipe", reflood: an illustration of the method, not this farm), the two costs as bars, the diesel
// saved as jerry cans, and the sowing delay on a 28-day line. The numbers are the engine's, unchanged.
const ROI_CSS = `
.roi-range{-webkit-appearance:none;appearance:none;height:8px;border-radius:999px;cursor:pointer;
  background:linear-gradient(90deg,#245a28,#3f8a3a var(--p,50%),rgba(20,40,20,.1) var(--p,50%))}
.roi-range::-webkit-slider-thumb{-webkit-appearance:none;width:22px;height:22px;border-radius:50%;background:#fff;border:3px solid #2f6e2f;box-shadow:0 3px 10px -2px rgba(20,70,30,.5);transition:transform .2s}
.roi-range:active::-webkit-slider-thumb,.roi-range:hover::-webkit-slider-thumb{transform:scale(1.15)}
.roi-range::-moz-range-thumb{width:18px;height:18px;border-radius:50%;background:#fff;border:3px solid #2f6e2f}
.roi-range:focus-visible{outline:3px solid #bfe3b0;outline-offset:4px}
@keyframes roi-water{0%,8%{transform:translateY(0)}42%,58%{transform:translateY(30px)}92%,100%{transform:translateY(0)}}
@keyframes roi-pipe{0%,8%{transform:translateY(0)}42%,58%{transform:translateY(30px)}92%,100%{transform:translateY(0)}}
@keyframes roi-crack{0%,30%{opacity:0}45%,58%{opacity:.7}70%,100%{opacity:0}}
@keyframes roi-flow{0%,74%{opacity:0}80%,90%{opacity:1}100%{opacity:0}}
@keyframes roi-drop{from{transform:translateY(-4px);opacity:0}30%{opacity:1}to{transform:translateY(16px);opacity:0}}
@keyframes roi-sway{0%,100%{transform:rotate(-3deg)}50%{transform:rotate(3deg)}}
@keyframes roi-label{0%,24%{opacity:1}30%,94%{opacity:0}100%{opacity:1}}
@keyframes roi-label2{0%,32%{opacity:0}38%,62%{opacity:1}68%,100%{opacity:0}}
@keyframes roi-label3{0%,70%{opacity:0}76%,88%{opacity:1}94%,100%{opacity:0}}
@keyframes roi-shine{from{transform:translateX(-100%)}to{transform:translateX(300%)}}
@keyframes roi-can{from{transform:scale(.4) translateY(6px);opacity:0}to{transform:none;opacity:1}}
.roi-anim{transform-box:fill-box}
@media (prefers-reduced-motion:reduce){.roi-anim,.roi-shine{animation:none!important}}
`;

// A number that glides to its new value.
function useTween(v, ms = 650) {
  const [d, setD] = useState(v);
  const from = useRef(v);
  useEffect(() => {
    const a = from.current, b = v;
    if (a === b || (typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches)) { from.current = b; setD(b); return undefined; }
    const t0 = performance.now(); let raf = 0;
    const step = (t) => { const k = Math.min(1, (t - t0) / ms); const x = a + (b - a) * (1 - (1 - k) ** 3); from.current = x; setD(x); if (k < 1) raf = requestAnimationFrame(step); };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [v, ms]);
  return d;
}
function Tk({ v, lang, prefix = '৳' }) {
  const d = useTween(v);
  return <>{prefix}{num(Math.round(d), lang)}</>;
}

// The AWD cycle in a field cross-section: water over the soil, drained until it stands 15 cm down the perforated pipe,
// then the field is flooded again. An illustration of the method.
function AwdField({ T }) {
  const plants = [30, 62, 94, 126, 158, 190, 222, 254, 286];
  return (
    <svg viewBox="0 0 320 150" className="h-auto w-full" role="img" aria-label={T('AWD পদ্ধতির চিত্র: ভেজানো ও শুকানো পালাক্রমে', 'Illustration of alternate wetting and drying')}>
      <defs>
        <linearGradient id="roi-sky" x2="0" y2="1"><stop stopColor="#17402c" /><stop offset="1" stopColor="#0f291c" /></linearGradient>
        <linearGradient id="roi-soil" x2="0" y2="1"><stop stopColor="#6b4a2f" /><stop offset="1" stopColor="#3f2a1a" /></linearGradient>
        <linearGradient id="roi-wat" x2="0" y2="1"><stop stopColor="#7fd3f0" stopOpacity=".85" /><stop offset="1" stopColor="#3a8fc0" stopOpacity=".75" /></linearGradient>
        <clipPath id="roi-clip"><rect x="0" y="0" width="320" height="150" rx="14" /></clipPath>
        <clipPath id="roi-pipeclip"><rect x="236" y="30" width="16" height="96" /></clipPath>
      </defs>
      <g clipPath="url(#roi-clip)">
        <rect width="320" height="150" fill="url(#roi-sky)" />
        {/* water: above the soil, then down into it */}
        <g className="roi-anim" style={{ animation: 'roi-water 9s ease-in-out infinite' }}>
          <rect x="0" y="56" width="320" height="110" fill="url(#roi-wat)" />
          <path d="M0 56 q20 -3 40 0 t40 0 t40 0 t40 0 t40 0 t40 0 t40 0 t40 0" fill="none" stroke="#c8f0ff" strokeWidth="1.4" opacity=".8" />
        </g>
        <rect x="0" y="70" width="320" height="80" fill="url(#roi-soil)" opacity=".92" />
        <path d="M0 70 H320" stroke="#8a6440" strokeWidth="2" />
        {/* cracks as the topsoil dries */}
        <path className="roi-anim" d="M40 70 l6 10 l-4 8 M120 70 l-5 9 l6 9 M200 70 l4 12 M290 70 l-6 10 l3 7" stroke="#2a1a0e" strokeWidth="1.3" fill="none" style={{ animation: 'roi-crack 9s ease-in-out infinite' }} />
        {/* rice plants */}
        {plants.map((x, i) => (
          <g key={x} transform={`translate(${x} 70)`}>
            <path d="M0 0 V10 M-3 10 l-3 8 M3 10 l3 8 M0 10 v9" stroke="#c9b27a" strokeWidth="1" opacity=".7" />
            <g className="roi-anim" style={{ animation: `roi-sway ${3 + (i % 3) * .5}s ease-in-out ${-i * .3}s infinite`, transformOrigin: '50% 100%' }}>
              <path d="M0 0 Q-6 -18 -10 -30 M0 0 Q0 -20 1 -36 M0 0 Q6 -18 11 -28" stroke="#6fcf5a" strokeWidth="2" fill="none" strokeLinecap="round" />
              <path d="M1 -36 q3 4 1 8" stroke="#e6c34a" strokeWidth="2" fill="none" />
            </g>
          </g>
        ))}
        {/* the pani pipe: perforated, 15 cm of it below the soil, the water level inside it */}
        <rect x="236" y="30" width="16" height="96" rx="2" fill="#e8eef2" fillOpacity=".18" stroke="#e8eef2" strokeWidth="1.4" />
        <g clipPath="url(#roi-pipeclip)"><g className="roi-anim" style={{ animation: 'roi-pipe 9s ease-in-out infinite' }}><rect x="236" y="56" width="16" height="80" fill="#5fb6e0" opacity=".8" /></g></g>
        {[78, 88, 98, 108, 118].map((y) => <g key={y}><circle cx="240" cy={y} r="1.3" fill="#0f291c" /><circle cx="248" cy={y + 4} r="1.3" fill="#0f291c" /></g>)}
        <path d="M256 70 H266 M256 100 H266 M261 70 V100" stroke="#f6c453" strokeWidth="1.2" />
        <text x="270" y="89" fontSize="9" fontWeight="700" fill="#f6c453">15 cm</text>
        {/* pump refilling */}
        <g className="roi-anim" style={{ animation: 'roi-flow 9s ease-in-out infinite' }}>
          <path d="M8 24 H38 V40" stroke="#9fb3bd" strokeWidth="5" fill="none" strokeLinecap="round" />
          {[0, .25, .5].map((d) => <circle key={d} className="roi-anim" cx="38" cy="44" r="2.4" fill="#7fd3f0" style={{ animation: `roi-drop .75s linear ${-d}s infinite` }} />)}
        </g>
        {/* phase labels */}
        <g fontSize="10.5" fontWeight="700">
          <text x="12" y="16" fill="#a7f3d0" className="roi-anim" style={{ animation: 'roi-label 9s ease-in-out infinite' }}>{T('১ · জমিতে পানি', '1 · Flooded')}</text>
          <text x="12" y="16" fill="#fcd9a0" className="roi-anim" style={{ animation: 'roi-label2 9s ease-in-out infinite' }}>{T('২ · পাইপে ১৫ সেমি নামা পর্যন্ত শুকাতে দিন', '2 · Let it dry to 15 cm down the pipe')}</text>
          <text x="12" y="16" fill="#bae6fd" className="roi-anim" style={{ animation: 'roi-label3 9s ease-in-out infinite' }}>{T('৩ · আবার সেচ', '3 · Irrigate again')}</text>
        </g>
      </g>
    </svg>
  );
}

export default function FarmerRoiSection() {
  const { s, T } = useStore();
  const lang = s.lang;

  const [inputs, setInputs] = useState({
    ...AWD_DEFAULTS,
    ...SOWING_DEFAULTS,
  });
  const [showFormula, setShowFormula] = useState(false);

  const roi = useMemo(() => calculateFarmerRoi(inputs), [inputs]);
  const update = (patch) => setInputs((prev) => ({ ...prev, ...patch }));
  // fills each slider's track up to its value
  const fill = (el) => { if (el) el.style.setProperty('--p', `${((el.value - el.min) / (el.max - el.min)) * 100}%`); };

  const streams = [
    {
      icon: Building2,
      tag: 'B2G SaaS',
      badge: T('প্রাথমিক আয় (PROJECTION)', 'Primary Stream (PROJECTION)'),
      badgeCls: 'bg-emerald-100 text-emerald-900',
      title: T('উপজেলা ও সরকারি কৃষি ড্যাশবোর্ড (B2G SaaS)', 'DAE & Upazila Officer SaaS (B2G)'),
      target: T('কৃষি সম্প্রসারণ অধিদপ্তর (DAE), উপজেলা কৃষি অফিস, কৃষি এনজিও', 'Department of Agricultural Extension (DAE), Upazila Offices, Agri-NGOs'),
      features: T(
        'সেন্টিনেল-১ আমন রাডার, এলাকার ঝুঁকি মানচিত্র, ফসল-চক্র বিশ্লেষণ, জরুরি ট্রায়াজ ও ভয়েস/এসএমএস পরামর্শ প্রেরণ।',
        'Sentinel-1 Aman radar, area risk maps, rotation analytics, farmer triage & localized advisory dispatch.',
      ),
      model: T('প্রস্তাবিত মূল্য: পাইলট / প্রতি উপজেলা বার্ষিক লাইসেন্স (চুক্তিভিত্তিক)', 'Proposed pricing: Annual per-upazila SaaS license (pilot-scoped)'),
    },
    {
      icon: Briefcase,
      tag: 'B2B Risk API',
      badge: T('বাণিজ্যিক এপিআই (PROJECTION)', 'Commercial API (PROJECTION)'),
      badgeCls: 'bg-sky-100 text-sky-900',
      title: T('কৃষি-ঝুঁকি ও সরবরাহ এপিআই (B2B)', 'Agri-Risk & Supply Intelligence API (B2B)'),
      target: T('কৃষি-বীমা প্রতিষ্ঠান, ক্ষুদ্রঋণ/ব্যাংক, সার-বীজ ও প্রক্রিয়াজাত কোম্পানি', 'Crop insurers, MFIs / agri-banks, input suppliers, food processors'),
      features: T(
        'সাপ্তাহিক ফসল ওঠার পূর্বাভাস, খরা/বন্যার ঝুঁকি সূচক, উপযুক্ততা স্কোর ও মৌসুমভিত্তিক ফলন ঝুঁকি ডেটা।',
        'Weekly harvest-supply curves, flood/drought hazard indices, crop suitability & seasonal risk scoring.',
      ),
      model: T('প্রস্তাবিত মূল্য: ব্যবহার-ভিত্তিক API কল / এন্টারপ্রাইজ সাবস্ক্রিপশন', 'Proposed pricing: Tiered API / enterprise analytics subscription'),
    },
    {
      icon: Leaf,
      tag: 'Carbon dMRV',
      badge: T('ভবিষ্যৎ সুযোগ · সার্টিফায়েড নয়', 'Future Opportunity · Not Yet Certified'),
      badgeCls: 'bg-amber-100 text-amber-900',
      title: T('AWD মিথেন হ্রাস ও কার্বন dMRV (Verra)', 'AWD Methane Reduction & dMRV (Verra Path)'),
      target: T('জলবায়ু তহবিল, আন্তর্জাতিক কার্বন ক্রেতা ও সবুজ কৃষি প্রকল্প', 'Climate funds, voluntary carbon buyers & green agri programs'),
      features: T(
        'জমির জিওজেসন সীমানা, AWD সেচের লগ ও সেন্টিনেল-১ পানির স্তর যাচাই করে ডিজিটাল MRV টেলিমেট্রি তৈরি।',
        'Combines GeoJSON plot boundaries, AWD irrigation logs & Sentinel-1 inundation checks into dMRV telemetry.',
      ),
      model: T(
        'স্বচ্ছ নোট: বর্তমানে সার্টিফায়েড নয়; আয় পেতে তৃতীয় পক্ষের VVB অডিট ও Verra VM0051 অনুমোদন প্রয়োজন।',
        'Honest qualification: NOT currently Verra-certified; requires independent VVB audit & VM0051 registration before revenue.',
      ),
    },
  ];

  const flywheel = [
    [T('১. বিনামূল্যে কৃষক সেবা', '1. Free Farmer Access'), T('অফলাইন-ফার্স্ট PWA, ভয়েস/এসএমএস ও চক্র এজেন্টের মাধ্যমে শূন্য খরচে পরামর্শ।', 'Zero-cost crop, water & disease guidance via offline-first PWA, voice & Chakra.')],
    [T('২. যাচাইকৃত মাঠের ডেটা', '2. Verified Ground Data'), T('জমির সীমানা, মাটি পরীক্ষা ও সেচ লগ থেকে নির্ভুল স্থানীয় তথ্য তৈরি হয়।', 'Plot boundaries, soil tests & AWD logs build hyper-local ground telemetry.')],
    [T('৩. B2G ও B2B সাবস্ক্রিপশন', '3. B2G & B2B Subscriptions'), T('কৃষি অফিস ও বাণিজ্যিক প্রতিষ্ঠান বিশ্লেষণ ও ঝুঁকি API-র জন্য সাবস্ক্রাইব করে।', 'Agriculture offices & agri-enterprises subscribe to risk dashboards & APIs.')],
    [T('৪. পুনর্বিনিয়োগ ও বিস্তার', '4. Subsidized Scale'), T('প্রাতিষ্ঠানিক আয় দিয়ে আরও কৃষকের জন্য বিনামূল্যে AI ও SMS সেবা চালু থাকে।', 'Institutional revenue cross-subsidizes free farmer AI & SMS alerts nationwide.')],
  ];

  return (
    <section id="roi-business" className="scroll-mt-20 py-16 sm:py-24 bg-gradient-to-b from-canvas to-primary-50/40 border-y border-border/60">
      <style>{ROI_CSS}</style>
      <div className="page-shell space-y-12">
        <div className="max-w-3xl">
          <div className="flex flex-wrap items-center gap-2">
            <span className="glass-pill font-mono-label inline-flex items-center gap-2 rounded-full px-3.5 py-1.5 text-primary-800">
              <Calculator size={14} className="text-primary-600" />
              {T('অর্থনৈতিক প্রভাব ও ব্যবসায়িক মডেল', 'FARMER ROI & BUSINESS MODEL')}
            </span>
            <Tags list={['MODEL', 'RULE']} />
            <span className="rounded-full bg-amber-100 px-2.5 py-1 text-[11px] font-bold text-amber-900">
              {T('মডেল অনুমান (ASSUMPTION / PROJECTION)', 'MODELED ASSUMPTION & PROJECTION')}
            </span>
          </div>
          <h2 className="mt-4 text-[30px] font-bold leading-tight sm:text-[40px] text-ink">
            {T('প্রতি বিঘায় সেচ খরচ সাশ্রয় ও ', 'Measurable Farmer Savings & ')}
            <span className="em-accent ag-em-grad">{T('টেকসই রাজস্ব মডেল', 'Sustainable Revenue Model')}</span>
          </h2>
          <p className="mt-3 text-[16px] leading-7 text-muted">
            {T(
              'কৃষকের জন্য বিনামূল্যে সিদ্ধান্ত-সহায়তা এবং কৃষি অফিস ও প্রতিষ্ঠানগুলোর জন্য প্রিমিয়াম বিশ্লেষণ — নিচের ক্যালকুলেটরে অনুমানগুলো নিজে বদলে প্রভাব দেখুন।',
              'Free decision support for smallholders paired with institutional intelligence for offices and enterprises. Adjust every assumption below to inspect how the numbers are computed.',
            )}
          </p>
        </div>

        {/* Interactive Calculator Grid */}
        <div className="grid gap-6 lg:grid-cols-[1.05fr_.95fr]">
          <Card className="p-5 sm:p-7 space-y-6 bg-white">
            <div className="flex items-center justify-between gap-2 border-b border-border/70 pb-3">
              <h3 className="flex items-center gap-2 text-[19px] font-bold text-ink">
                <Droplets size={20} className="text-primary-600" />
                {T('বোরো AWD সেচ ও বপনের সময় ক্যালকুলেটর', 'Boro AWD & Sowing Window Calculator')}
              </h3>
              <button
                type="button"
                onClick={() => setInputs({ ...AWD_DEFAULTS, ...SOWING_DEFAULTS })}
                className="text-[12px] font-semibold text-primary-700 hover:underline cursor-pointer"
              >
                {T('ডিফল্ট রিসেট', 'Reset defaults')}
              </button>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <label className="block text-[13.5px]">
                <span className="font-semibold text-ink">
                  {T('জমির পরিমাণ (বিঘা)', 'Farm Area (bigha)')}: <b>{num(inputs.areaBigha, lang)}</b> ({num(roi.awd.inputs.areaAcres, lang)} {T('একর', 'acre')})
                </span>
                <input
                  type="range"
                  min="1"
                  max="15"
                  step="0.5"
                  value={inputs.areaBigha}
                  onChange={(e) => update({ areaBigha: Number(e.target.value) })}
                  ref={fill} className="roi-range mt-3 w-full"
                />
              </label>

              <div className="text-[13.5px]">
                <span className="block font-semibold text-ink">{T('পাম্পের ধরন', 'Irrigation Pump Type')}</span>
                <div className="mt-1.5 grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => update({ pumpType: 'diesel' })}
                    className={`flex items-center justify-center gap-1.5 rounded-xl border px-3 py-2 text-[13px] font-semibold transition cursor-pointer ${
                      inputs.pumpType === 'diesel'
                        ? 'border-primary-700 bg-primary-700 text-white'
                        : 'border-border bg-canvas text-ink hover:bg-primary-50'
                    }`}
                  >
                    <Fuel size={14} />{T('ডিজেল', 'Diesel')}
                  </button>
                  <button
                    type="button"
                    onClick={() => update({ pumpType: 'electric' })}
                    className={`flex items-center justify-center gap-1.5 rounded-xl border px-3 py-2 text-[13px] font-semibold transition cursor-pointer ${
                      inputs.pumpType === 'electric'
                        ? 'border-primary-700 bg-primary-700 text-white'
                        : 'border-border bg-canvas text-ink hover:bg-primary-50'
                    }`}
                  >
                    <Zap size={14} />{T('বিদ্যুৎ', 'Electric')}
                  </button>
                </div>
              </div>

              <label className="block text-[13.5px]">
                <span className="font-semibold text-ink">
                  {T('সাধারণ সেচ সংখ্যা (মৌসুমে)', 'Conventional Irrigations / Season')}: <b>{num(inputs.irrigationsConventional, lang)}</b>
                </span>
                <input
                  type="range"
                  min="12"
                  max="24"
                  step="1"
                  value={inputs.irrigationsConventional}
                  onChange={(e) => update({ irrigationsConventional: Number(e.target.value) })}
                  ref={fill} className="roi-range mt-3 w-full"
                />
              </label>

              <label className="block text-[13.5px]">
                <span className="font-semibold text-ink">
                  {T('AWD পানি সাশ্রয় অনুমান', 'AWD Reduction Assumption')}: <b>{num(inputs.awdReductionPct, lang)}%</b>
                </span>
                <input
                  type="range"
                  min="15"
                  max="35"
                  step="1"
                  value={inputs.awdReductionPct}
                  onChange={(e) => update({ awdReductionPct: Number(e.target.value) })}
                  ref={fill} className="roi-range mt-3 w-full"
                />
              </label>

              {inputs.pumpType === 'diesel' ? (
                <label className="block text-[13.5px]">
                  <span className="font-semibold text-ink">
                    {T('ডিজেল দাম (৳/লিটার)', 'Diesel Price (৳/L)')}: <b>৳{num(inputs.dieselPriceBdtPerLitre, lang)}</b>
                  </span>
                  <input
                    type="range"
                    min="90"
                    max="140"
                    step="1"
                    value={inputs.dieselPriceBdtPerLitre}
                    onChange={(e) => update({ dieselPriceBdtPerLitre: Number(e.target.value) })}
                    ref={fill} className="roi-range mt-3 w-full"
                  />
                </label>
              ) : (
                <label className="block text-[13.5px]">
                  <span className="font-semibold text-ink">
                    {T('বিদ্যুৎ খরচ (৳/সেচ/বিঘা)', 'Electric Cost (৳/irrig/bigha)')}: <b>৳{num(inputs.electricCostPerIrrigationPerBigha, lang)}</b>
                  </span>
                  <input
                    type="range"
                    min="150"
                    max="400"
                    step="10"
                    value={inputs.electricCostPerIrrigationPerBigha}
                    onChange={(e) => update({ electricCostPerIrrigationPerBigha: Number(e.target.value) })}
                    ref={fill} className="roi-range mt-3 w-full"
                  />
                </label>
              )}

              <label className="block text-[13.5px]">
                <span className="font-semibold text-ink">
                  {T('ফসল নির্বাচন (বপন-ঝুঁকি)', 'Crop (Sowing Calendar)')}
                </span>
                <select
                  value={inputs.crop}
                  onChange={(e) => update({ crop: e.target.value })}
                  className="mt-1.5 h-10 w-full rounded-xl border border-border bg-canvas px-3 text-[13.5px] font-semibold text-ink outline-none focus:border-primary-500"
                >
                  {Object.values(SOWING_CROPS).map((c) => (
                    <option key={c.id} value={c.id}>
                      {lang === 'bn' ? c.bn : c.en}
                    </option>
                  ))}
                </select>
              </label>

              <label className="block text-[13.5px] sm:col-span-2">
                <span className="font-semibold text-ink">
                  {T('বপন/রোপণে বিলম্ব (দিন)', 'Current Sowing Delay (days)')}: <b>{num(inputs.sowingDelayDays, lang)} {T('দিন', 'days')}</b>
                </span>
                <input
                  type="range"
                  min="0"
                  max="28"
                  step="1"
                  value={inputs.sowingDelayDays}
                  onChange={(e) => update({ sowingDelayDays: Number(e.target.value) })}
                  ref={fill} className="roi-range mt-3 w-full"
                />
              </label>
            </div>

            {/* The season's waterings, one drop each; the ones AWD leaves out fade, from the two sliders above */}
            {(() => {
              const n = inputs.irrigationsConventional;
              const skip = Math.round((n * inputs.awdReductionPct) / 100);
              return (
                <div className="mt-6 rounded-2xl border border-sky-200/70 bg-gradient-to-br from-sky-50 to-white p-4">
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <p className="text-[13.5px] font-semibold text-ink">{T('মৌসুমের সেচ, এক ফোঁটা মানে এক সেচ', 'The season’s waterings, one drop each')}</p>
                    <p className="text-[12.5px] text-sky-800"><b>{num(n - skip, lang)}</b> {T('সেচ', 'with AWD')} · <b>{num(skip, lang)}</b> {T('বাদ', 'skipped')}</p>
                  </div>
                  <div className="mt-3 flex flex-wrap gap-1.5" aria-hidden="true">
                    {Array.from({ length: n }, (_, i) => {
                      const off = i >= n - skip;
                      return (
                        <svg key={i} viewBox="0 0 16 20" className={`roi-anim h-6 w-5 transition-all duration-500 ${off ? 'opacity-30 grayscale' : ''}`} style={{ animation: `roi-can .4s cubic-bezier(.34,1.56,.64,1) ${i * 30}ms both` }}>
                          <path d="M8 1 C8 1 2 9 2 13 a6 6 0 0 0 12 0 C14 9 8 1 8 1 Z" fill={off ? '#94a3b8' : 'url(#roi-drop)'} />
                          <path d="M5 13 a3 3 0 0 0 3 3" stroke="#fff" strokeWidth="1.2" fill="none" opacity=".7" />
                          {off && <path d="M3 4 L13 18" stroke="#64748b" strokeWidth="1.4" />}
                        </svg>
                      );
                    })}
                    <svg width="0" height="0"><defs><linearGradient id="roi-drop" x2="0" y2="1"><stop stopColor="#7dd3fc" /><stop offset="1" stopColor="#0284c7" /></linearGradient></defs></svg>
                  </div>
                  <p className="mt-3 text-[12px] leading-5 text-muted">{T('পাইপে পানি ১৫ সেমি নামলে তবেই সেচ: তাই কম সেচ, কম ডিজেল। ফসলের ক্ষতি ছাড়া কতটা বাদ যায় তা মাঠ ও মৌসুমভেদে বদলায়।', 'Water only when it has dropped 15 cm in the pipe: fewer waterings, less diesel. How many can be skipped without hurting the crop varies by field and season.')}</p>
                </div>
              );
            })()}
          </Card>

          {/* ROI Output Panel */}
          <div className="rounded-[24px] border border-emerald-900/60 !bg-[#0f291c] p-5 sm:p-7 flex flex-col justify-between text-white shadow-[var(--shadow-card)]">
            <div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-mono-label text-emerald-300">{T('সম্ভাব্য অর্থনৈতিক সুবিধা', 'MODELED ECONOMIC IMPACT')}</span>
                <span className="rounded-full bg-white/10 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-200">
                  {T('আত্মবিশ্বাস: মধ্যম', 'Confidence: Medium')}
                </span>
              </div>

              <div className="mt-4 grid grid-cols-2 gap-3">
                <div className="rounded-2xl border border-white/15 bg-white/[.06] p-4">
                  <div className="text-[12px] text-white/70">{T('মোট সম্ভাব্য সাশ্রয় ও সুরক্ষা', 'Total Modeled Benefit')}</div>
                  <div className="font-display mt-1 text-[28px] font-bold text-paddy-300 tabular">
                    <Tk v={roi.summary.totalPotentialBenefitBdt} lang={lang} />
                  </div>
                  <div className="text-[11.5px] text-white/65">
                    <Tk v={roi.summary.netBenefitPerAcreBdt} lang={lang} /> / {T('একর', 'acre')}
                  </div>
                </div>
                <div className="rounded-2xl border border-white/15 bg-white/[.06] p-4">
                  <div className="text-[12px] text-white/70">{T('AWD সেচ খরচ সাশ্রয়', 'AWD Irrigation Savings')}</div>
                  <div className="font-display mt-1 text-[28px] font-bold text-emerald-300 tabular">
                    <Tk v={roi.awd.savingsBdt} lang={lang} />
                  </div>
                  <div className="text-[11.5px] text-white/65">
                    {num(roi.awd.pctReduction, lang)}% {T('সাশ্রয়', 'reduction')}
                    {roi.awd.dieselLitresSaved > 0 ? ` · ${num(roi.awd.dieselLitresSaved, lang)} L` : ''}
                  </div>
                </div>
              </div>

              <div className="mt-4 overflow-hidden rounded-2xl border border-white/10">
                <AwdField T={T} />
                <div className="flex items-center justify-between bg-black/25 px-3 py-1.5 text-[10.5px] text-white/60"><span>{T('AWD: ভেজানো ও শুকানো পালাক্রমে (BRRI)', 'AWD: alternate wetting & drying (BRRI)')}</span><span>{T('চিত্র', 'Illustration')}</span></div>
              </div>

              <div className="mt-4 rounded-2xl border border-white/10 bg-white/[.04] p-4 text-[13px] space-y-2">
                <div className="flex justify-between">
                  <span className="text-white/75">{T('AWD ছাড়া সেচ খরচ', 'Cost without AWD')}</span>
                  <span className="font-bold tabular"><Tk v={roi.awd.conventionalCostBdt} lang={lang} /></span>
                </div>
                <div className="flex justify-between">
                  <span className="text-white/75">{T('AWD সহ সেচ খরচ', 'Cost with AWD')}</span>
                  <span className="font-bold tabular text-emerald-300"><Tk v={roi.awd.awdCostBdt} lang={lang} /></span>
                </div>
                {/* the two costs as bars, and the diesel saved as 10-litre cans */}
                <div className="space-y-1.5 py-1" aria-hidden="true">
                  {[[roi.awd.conventionalCostBdt, 'bg-white/35'], [roi.awd.awdCostBdt, 'bg-gradient-to-r from-emerald-400 to-emerald-300']].map(([v, c], i) => (
                    <div key={i} className="h-2.5 overflow-hidden rounded-full bg-white/[.06]">
                      <div className={`relative h-full overflow-hidden rounded-full ${c} transition-[width] duration-700 ease-out`} style={{ width: `${Math.max(2, (v / Math.max(1, roi.awd.conventionalCostBdt)) * 100)}%` }}>
                        {i === 1 && <span className="roi-shine absolute inset-y-0 left-0 w-1/3 bg-gradient-to-r from-transparent via-white/50 to-transparent" style={{ animation: 'roi-shine 2.4s ease-in-out infinite' }} />}
                      </div>
                    </div>
                  ))}
                </div>
                {roi.awd.dieselLitresSaved > 0 && (
                  <div className="flex flex-wrap items-center gap-1.5 pb-1">
                    <span className="mr-1 text-[11.5px] text-white/65">{T('বাঁচানো ডিজেল', 'Diesel saved')} · {num(roi.awd.dieselLitresSaved, lang)} L</span>
                    {Array.from({ length: Math.min(12, Math.ceil(roi.awd.dieselLitresSaved / 10)) }, (_, i) => (
                      <svg key={i} viewBox="0 0 14 16" className="roi-anim h-4 w-3.5" style={{ animation: `roi-can .35s cubic-bezier(.34,1.56,.64,1) ${i * 40}ms both` }} aria-hidden="true">
                        <path d="M2 4 H12 V15 H2 Z" fill="#f6c453" /><path d="M4 1 H9 V4 H4 Z" fill="#c98a2a" /><path d="M4 7 L10 13 M10 7 L4 13" stroke="#8a5a12" strokeWidth="1" />
                      </svg>
                    ))}
                    {Math.ceil(roi.awd.dieselLitresSaved / 10) > 12 && <span className="text-[11px] text-white/60">+</span>}
                    <span className="text-[10.5px] text-white/45">{T('(প্রতিটি ১০ লি)', '(each = 10 L)')}</span>
                  </div>
                )}
                <div className="flex justify-between border-t border-white/10 pt-2">
                  <span className="text-white/75 flex items-center gap-1.5">
                    <CalendarClock size={14} className="text-amber-300" />
                    {T('সুপারিশকৃত বপনের সময়', 'Recommended window')}
                  </span>
                  <span className="font-semibold text-amber-200">
                    {lang === 'bn' ? roi.sowing.recommendedWindowBn : roi.sowing.recommendedWindowEn}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-white/75">{T('সঠিক সময়ে বপন-ঝুঁকি হ্রাস', 'Sowing risk-adjusted value')}</span>
                  <span className="font-bold tabular text-paddy-200"><Tk v={roi.sowing.potentialSavedRevenueBdt} lang={lang} prefix="+৳" /></span>
                </div>
                {/* the sowing delay on the 28-day scale the risk model uses */}
                <div className="pt-1" aria-hidden="true">
                  <div className="relative h-2 rounded-full bg-gradient-to-r from-emerald-400/70 via-amber-300/70 to-rose-400/80">
                    <span className="absolute top-1/2 h-4 w-4 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white bg-[#0f291c] shadow transition-[left] duration-500 ease-out" style={{ left: `${(roi.sowing.sowingDelayDays / 28) * 100}%` }} />
                  </div>
                  <div className="mt-1 flex justify-between text-[10.5px] text-white/55">
                    <span>{T('সময়মতো', 'On time')}</span>
                    <span className="text-amber-200">{num(roi.sowing.sowingDelayDays, lang)} {T('দিন দেরি', 'days late')} · {num(roi.sowing.exposedRiskPct, lang)}% {T('ঝুঁকি', 'at risk')}</span>
                    <span>{T('২৮ দিন', '28 days')}</span>
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setShowFormula((v) => !v)}
                className="mt-3 inline-flex items-center gap-1.5 text-[12px] font-semibold text-emerald-300 hover:text-white cursor-pointer"
              >
                <Info size={14} />
                {showFormula ? T('হিসাবের সূত্র লুকান', 'Hide calculation formula') : T('হিসাবের সূত্র ও অনুমান দেখুন', 'Show calculation formula & assumptions')}
              </button>

              {showFormula && (
                <div className="mt-2 rounded-xl border border-white/15 bg-black/30 p-3 text-[12px] leading-5 text-white/80">
                  <p className="font-semibold text-emerald-200">{lang === 'bn' ? roi.summary.formulaTextBn : roi.summary.formulaTextEn}</p>
                  <p className="mt-1 text-white/65">{lang === 'bn' ? roi.sowing.riskNoteBn : roi.sowing.riskNoteEn}</p>
                </div>
              )}
            </div>

            <p className="mt-4 rounded-xl border border-amber-400/25 bg-amber-400/10 p-3 text-[11.5px] leading-5 text-amber-100">
              {lang === 'bn' ? roi.summary.disclaimerBn : roi.summary.disclaimerEn}
            </p>
          </div>
        </div>

        {/* 3 Revenue Streams */}
        <div className="grid gap-5 md:grid-cols-3">
          {streams.map((st) => (
            <Card key={st.tag} className="p-6 flex flex-col justify-between bg-white hover:border-primary-300 transition">
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="grid h-10 w-10 place-items-center rounded-xl bg-primary-50 text-primary-700">
                    <st.icon size={20} />
                  </span>
                  <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${st.badgeCls}`}>{st.badge}</span>
                </div>
                <h3 className="mt-4 text-[18px] font-bold text-ink">{st.title}</h3>
                <p className="mt-1.5 text-[12.5px] font-semibold text-primary-800">{st.target}</p>
                <p className="mt-2 text-[13.5px] leading-6 text-muted">{st.features}</p>
              </div>
              <Note className="mt-4 text-[12px]">{st.model}</Note>
            </Card>
          ))}
        </div>

        {/* Data-to-Revenue Flywheel */}
        <Card className="p-6 bg-white/90 border-primary-200/70">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
            <h3 className="flex items-center gap-2 text-[18px] font-bold text-ink">
              <RefreshCw size={18} className="text-primary-600" />
              {T('ডেটা থেকে টেকসই আয় ফ্লাইহুইল', 'Data-to-Revenue Flywheel')}
            </h3>
            <span className="inline-flex items-center gap-1 text-[12px] font-semibold text-primary-700">
              <TrendingUp size={14} />{T('কৃষকের জন্য শূন্য খরচ', 'Zero cost to smallholders')}
            </span>
          </div>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {flywheel.map(([title, desc]) => (
              <div key={title} className="rounded-xl border border-border/80 bg-canvas p-4">
                <div className="text-[14px] font-bold text-primary-900">{title}</div>
                <p className="mt-1 text-[12.5px] leading-5 text-muted">{desc}</p>
              </div>
            ))}
          </div>
        </Card>

        {/* Adoption, Market Validation & Global Readiness */}
        <div className="grid gap-5 lg:grid-cols-2">
          <Card className="p-6 bg-white/95 border-primary-200/70 flex flex-col justify-between">
            <div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="flex items-center gap-2 text-[18px] font-bold text-ink">
                  <BadgeCheck size={19} className="text-emerald-600" />
                  {T('মাঠের চাহিদা ও গ্রহণযোগ্যতার প্রমাণ', 'Adoption Pathway & Market Validation')}
                </h3>
                <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-bold text-emerald-900">
                  {T('পর্যালোচিত ও পরীক্ষিত', 'REVIEWED & TRIED')}
                </span>
              </div>
              <ul className="mt-4 space-y-2.5 text-[13.5px] leading-6 text-muted">
                <li>
                  <b className="text-ink">{T('বিশাল বাজার (BBS ২০১৯):', 'Addressable Market (BBS 2019):')}</b>{' '}
                  {T('দেশে প্রায় ১.৬৯ কোটি কৃষক পরিবার (কৃষিশুমারি ২০১৯)। ছড়াবে উপজেলা কৃষি অফিসের হাত ধরে, এক ইউনিয়ন থেকে শুরু।', 'About 16.9 million farm households (Agriculture Census 2019). It would spread through upazila agriculture offices, starting with one union.')}
                </li>
                <li>
                  <b className="text-ink">{T('উপজেলা কৃষি অফিসের স্বীকৃতি:', 'Upazila Office Review:')}</b>{' '}
                  {T('ধামরাই উপজেলা কৃষি অফিস ১৩.১২.২০২৬ তারিখে দলের পর্যালোচনা চিঠি সিলসহ গ্রহণ করেছে (কৃষি সম্প্রসারণ অফিসার মাহমুদুল হাসান)।', 'Dhamrai Upazila Agriculture Office officially stamped & received the review letter (13.12.2026, AEO Mahmudul Hasan).')}
                </li>
                <li>
                  <b className="text-ink">{T('কৃষিতত্ত্ব শিক্ষক, কৃষক ও হিমাগার:', 'Agronomists, Farmers & Supply Chain:')}</b>{' '}
                  {T('৪ জন কৃষিতত্ত্ব শিক্ষক ফোনে অ্যাপ পর্যালোচনা করেছেন; ধামরাইয়ের কৃষক ও হিমাগার মালিক হাতে-কলমে ব্যবহার করেছেন।', '4 agronomy faculty reviewed the app; Dhamrai smallholders & a cold-storage owner tested field & supply workflows.')}
                </li>
              </ul>
            </div>
            <div className="mt-4 pt-3 border-t border-border/60 flex items-center justify-between text-[13px]">
              <span className="text-muted">{T('সিল, ছবি ও স্বাক্ষরিত প্রমাণ দেখুন', 'See stamp, photos & reviewer records')}</span>
              <Link to="/team" className="inline-flex items-center gap-1 font-semibold text-primary-700 hover:underline">
                {T('দল ও মাঠের প্রমাণ', 'Team & field proof')}
                <ArrowRight size={14} />
              </Link>
            </div>
          </Card>

          <Card className="p-6 bg-white/95 border-sky-200/80 flex flex-col justify-between">
            <div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="flex items-center gap-2 text-[18px] font-bold text-ink">
                  <Globe2 size={19} className="text-sky-600" />
                  {T('বৈশ্বিক উপযোগিতা ও সীমান্ত-পেরোনো বিস্তার', 'Global Readiness & Cross-Border Viability')}
                </h3>
                <span className="rounded-full bg-sky-100 px-2.5 py-0.5 text-[11px] font-bold text-sky-900">
                  {T('অন্য দেশেও চলার মতো করে বানানো', 'BUILT TO TRAVEL')}
                </span>
              </div>
              <ul className="mt-4 space-y-2.5 text-[13.5px] leading-6 text-muted">
                <li>
                  <b className="text-ink">{T('বৈশ্বিক উপগ্রহ ভিত্তি:', 'Global Satellite Backbone:')}</b>{' '}
                  {T('NASA POWER, Sentinel-1/2, ISRIC SoilGrids, GloFAS ও FAO-56 পদার্থবিজ্ঞান পৃথিবীর যেকোনো কৃষি অঞ্চলে কাজ করে।', 'NASA POWER, Sentinel-1/2, ISRIC SoilGrids, GloFAS & FAO-56 physics run anywhere on Earth—not locked to one country.')}
                </li>
                <li>
                  <b className="text-ink">{T('মডুলার অঞ্চল ও ফসল কনফিগ:', 'Modular Region & Crop Packs:')}</b>{' '}
                  {T('শুধু স্থানাঙ্ক, ফসলের ক্যালেন্ডার ও ভাষার প্যাক বদলেই দক্ষিণ ও দক্ষিণ-পূর্ব এশিয়ার ব-দ্বীপ এবং শুষ্ক অঞ্চলে চালু করা সম্ভব।', 'Swapping region coordinates, crop calendars & voice packs adapts the OS to South/SE Asian deltas or semi-arid belts without rewriting core engines.')}
                </li>
                <li>
                  <b className="text-ink">{T('আন্তর্জাতিক মানদণ্ড:', 'Interoperable Global Standards:')}</b>{' '}
                  {T('W3C VC 2.0 (Ed25519) রসিদ, GeoJSON সীমানা, ২জি Opus / ৭০-অক্ষর SMS এবং Verra VM0051-সামঞ্জস্যপূর্ণ dMRV টেলিমেট্রি।', 'W3C VC 2.0 (Ed25519) credentials, RFC 7946 GeoJSON parcels, 2G Opus / 70-char GSM SMS, and Verra VM0051-aligned dMRV telemetry.')}
                </li>
              </ul>
            </div>
            <div className="mt-4 pt-3 border-t border-border/60 flex items-center justify-between text-[13px]">
              <span className="text-muted">{T('২জি নেটওয়ার্ক ও বাটন ফোনেও প্রস্তুত', 'Ready for 2G networks & basic phones')}</span>
              <Link to="/whitepaper" className="inline-flex items-center gap-1 font-semibold text-sky-700 hover:underline">
                {T('প্রযুক্তি ও হোয়াইটপেপার', 'Technical Whitepaper')}
                <ArrowRight size={14} />
              </Link>
            </div>
          </Card>
        </div>
      </div>
    </section>
  );
}
