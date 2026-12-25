// Bespoke Bengal Botanical & Precision Agronomy visual header strip for every Farmer sub-feature (/farmer/*).
// Each feature receives a unique stage-colored artwork, bilingual summary, and next-step link.
import { Link, useLocation } from 'react-router-dom';
import { ArrowRight, Sparkles } from 'lucide-react';
import { useStore } from '../../store';
import { BotanicalSprig } from './AgrosArt';

const STAGE_STYLE = {
  daily: {
    bn: 'প্রতিদিনের কাজ',
    en: 'Every day',
    grad: 'from-teal-50/90 via-emerald-50/65 to-white/90 border-teal-200/80',
    pill: 'bg-teal-100/80 text-teal-900',
    sprig: 'teal',
  },
  pre: {
    bn: 'রোপণের আগে',
    en: 'Before sowing',
    grad: 'from-emerald-50/90 via-amber-50/55 to-white/90 border-emerald-200/80',
    pill: 'bg-emerald-100/85 text-emerald-900',
    sprig: 'green',
  },
  grow: {
    bn: 'ফসল বাড়ার সময়',
    en: 'Mid-season',
    grad: 'from-sky-50/90 via-emerald-50/55 to-white/90 border-sky-200/80',
    pill: 'bg-sky-100/85 text-sky-900',
    sprig: 'teal',
  },
  sell: {
    bn: 'ফসল তোলা ও বিক্রি',
    en: 'Harvest & market',
    grad: 'from-amber-50/90 via-orange-50/60 to-white/90 border-amber-200/80',
    pill: 'bg-amber-100/85 text-amber-950',
    sprig: 'gold',
  },
  more: {
    bn: 'সহায়তা ও কমিউনিটি',
    en: 'Help & community',
    grad: 'from-primary-50/85 via-stone-50/75 to-white/90 border-primary-200/75',
    pill: 'bg-primary-100/80 text-primary-900',
    sprig: 'green',
  },
};

function FeatureGlyph({ kind }) {
  // Unique botanical/agronomic SVG composition per route key
  const glyphs = {
    today: (
      <g>
        <path d="M44 14 Q26 38 26 49 A18 18 0 0 0 62 49 Q62 38 44 14 Z" fill="#bae6fd" stroke="#0369a1" strokeWidth="1.6" />
        <path d="M36 49 A8 8 0 0 0 48 56" fill="none" stroke="#fff" strokeWidth="1.8" strokeLinecap="round" />
        <path d="M16 64 Q44 58 72 64" fill="none" stroke="#15803d" strokeWidth="1.5" strokeDasharray="3 3" />
      </g>
    ),
    farm: (
      <g>
        <polygon points="18,52 36,24 68,30 58,60" fill="#dcfce7" stroke="#166534" strokeWidth="1.6" strokeLinejoin="round" />
        <path d="M27 38 L63 45 M48 27 L42 56" stroke="#166534" strokeWidth="1" opacity="0.45" />
        <circle cx="46" cy="34" r="6" fill="#e8593a" />
        <circle cx="46" cy="34" r="2.2" fill="#fff" />
      </g>
    ),
    plan: (
      <g>
        <path d="M44 60 L44 22" stroke="#166534" strokeWidth="2" strokeLinecap="round" />
        <path d="M44 40 Q26 32 24 20 Q38 18 44 40 Z" fill="#86efac" stroke="#166534" strokeWidth="1.4" />
        <path d="M44 32 Q62 24 64 12 Q50 10 44 32 Z" fill="#4ade80" stroke="#166534" strokeWidth="1.4" />
        <rect x="20" y="54" width="48" height="10" rx="4" fill="#fde68a" stroke="#a16207" strokeWidth="1.2" />
      </g>
    ),
    yieldmax: (
      <g>
        <path d="M14 58 Q30 56 44 24 Q58 56 74 58" fill="#fef3c7" stroke="#d97706" strokeWidth="1.8" strokeLinecap="round" />
        <circle cx="44" cy="24" r="4.5" fill="#166534" />
        <path d="M14 60 L74 60" stroke="#166534" strokeWidth="1.3" opacity="0.5" />
      </g>
    ),
    future: (
      <g>
        <circle cx="44" cy="40" r="22" fill="none" stroke="#2f8a8f" strokeWidth="1.4" strokeDasharray="4 3" />
        <circle cx="44" cy="40" r="14" fill="#dcfce7" stroke="#166534" strokeWidth="1.5" />
        <circle cx="44" cy="40" r="6" fill="#fde68a" stroke="#a16207" strokeWidth="1.4" />
      </g>
    ),
    support: (
      <g>
        <circle cx="52" cy="42" r="16" fill="#fde68a" stroke="#a16207" strokeWidth="1.6" />
        <text x="52" y="47" textAnchor="middle" fontSize="14" fontWeight="bold" fill="#78350f">৳</text>
        <path d="M22 52 Q26 28 38 22 Q40 42 22 52 Z" fill="#86efac" stroke="#166534" strokeWidth="1.4" />
      </g>
    ),
    land: (
      <g>
        <rect x="22" y="16" width="40" height="48" rx="5" fill="#fff" stroke="#166534" strokeWidth="1.5" />
        <path d="M30 28 L54 28 M30 36 L50 36 M30 44 L44 44" stroke="#166534" strokeWidth="1.5" strokeLinecap="round" />
        <circle cx="56" cy="54" r="9" fill="#dcfce7" stroke="#166534" strokeWidth="1.5" />
        <path d="M52 54 L55 57 L60 51" fill="none" stroke="#166534" strokeWidth="1.6" strokeLinecap="round" />
      </g>
    ),
    doctor: (
      <g>
        <path d="M20 56 Q38 18 68 22 Q58 56 20 56 Z" fill="#bbf7d0" stroke="#15803d" strokeWidth="1.6" />
        <path d="M20 56 Q44 38 64 24" fill="none" stroke="#15803d" strokeWidth="1.4" />
        <rect x="33" y="30" width="22" height="18" rx="3" fill="none" stroke="#e8593a" strokeWidth="1.6" strokeDasharray="4 2" />
      </g>
    ),
    guardian: (
      <g>
        <path d="M44 14 L64 22 V38 C64 50 54 59 44 64 C34 59 24 50 24 38 V22 Z" fill="#dcfce7" stroke="#166534" strokeWidth="1.7" />
        <path d="M36 39 L42 45 L53 33" fill="none" stroke="#166534" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
      </g>
    ),
    signals: (
      <g>
        <rect x="18" y="42" width="52" height="18" rx="4" fill="#d1fae5" stroke="#166534" strokeWidth="1.4" />
        <path d="M28 32 A18 18 0 0 1 60 32" fill="none" stroke="#0284c7" strokeWidth="1.6" strokeLinecap="round" />
        <path d="M35 36 A10 10 0 0 1 53 36" fill="none" stroke="#0284c7" strokeWidth="1.6" strokeLinecap="round" />
        <circle cx="44" cy="40" r="3" fill="#e8593a" />
      </g>
    ),
    update: (
      <g>
        <rect x="24" y="16" width="40" height="48" rx="6" fill="#f0fdf4" stroke="#166534" strokeWidth="1.5" />
        <circle cx="34" cy="30" r="3" fill="#16a34a" />
        <path d="M41 30 L56 30 M41 40 L56 40 M41 50 L56 50" stroke="#166534" strokeWidth="1.6" strokeLinecap="round" />
        <circle cx="34" cy="40" r="3" fill="#d97706" />
        <circle cx="34" cy="50" r="3" fill="#0284c7" />
      </g>
    ),
    field3d: (
      <g>
        <polygon points="44,18 70,32 44,46 18,32" fill="#bbf7d0" stroke="#166534" strokeWidth="1.5" />
        <polygon points="18,32 44,46 44,62 18,48" fill="#86efac" stroke="#166534" strokeWidth="1.5" />
        <polygon points="70,32 44,46 44,62 70,48" fill="#4ade80" stroke="#166534" strokeWidth="1.5" />
      </g>
    ),
    harvest: (
      <g>
        <circle cx="64" cy="20" r="8" fill="#fcd34d" />
        <path d="M28 60 Q26 38 20 22 M34 60 Q34 36 34 18 M40 60 Q42 38 48 22" fill="none" stroke="#d97706" strokeWidth="2" strokeLinecap="round" />
        <path d="M24 46 L44 46" stroke="#92400e" strokeWidth="2.5" strokeLinecap="round" />
      </g>
    ),
    machines: (
      <g>
        <rect x="24" y="28" width="32" height="18" rx="4" fill="#fde68a" stroke="#92400e" strokeWidth="1.5" />
        <circle cx="30" cy="50" r="10" fill="#166534" stroke="#052e16" strokeWidth="1.5" />
        <circle cx="58" cy="53" r="6" fill="#166534" stroke="#052e16" strokeWidth="1.5" />
      </g>
    ),
    sell: (
      <g>
        <rect x="22" y="28" width="44" height="30" rx="5" fill="#fef3c7" stroke="#b45309" strokeWidth="1.6" />
        <path d="M22 28 L30 16 H58 L66 28" fill="#fde68a" stroke="#b45309" strokeWidth="1.6" />
        <circle cx="44" cy="43" r="7" fill="#dcfce7" stroke="#166534" strokeWidth="1.4" />
      </g>
    ),
    hatbazar: (
      <g>
        <path d="M16 32 L28 18 H60 L72 32 Z" fill="#dcfce7" stroke="#166534" strokeWidth="1.6" />
        <path d="M24 32 V58 M64 32 V58 M44 32 V40" stroke="#166534" strokeWidth="1.5" />
        <path d="M32 42 L56 42 M32 42 L28 52 H36 Z M56 42 L52 52 H60 Z" fill="#fde68a" stroke="#a16207" strokeWidth="1.3" />
      </g>
    ),
    truck: (
      <g>
        <rect x="18" y="26" width="34" height="22" rx="4" fill="#dbeafe" stroke="#1e40af" strokeWidth="1.5" />
        <path d="M52 32 H64 L70 40 V48 H52 Z" fill="#bfdbfe" stroke="#1e40af" strokeWidth="1.5" />
        <circle cx="30" cy="52" r="6" fill="#0f291c" />
        <circle cx="60" cy="52" r="6" fill="#0f291c" />
      </g>
    ),
    help: (
      <g>
        <circle cx="44" cy="38" r="20" fill="#dcfce7" stroke="#166534" strokeWidth="1.6" />
        <circle cx="44" cy="38" r="9" fill="#fff" stroke="#166534" strokeWidth="1.5" />
        <path d="M44 18 V29 M44 47 V58 M24 38 H35 M53 38 H64" stroke="#e8593a" strokeWidth="2" />
      </g>
    ),
    voice: (
      <g>
        <rect x="38" y="16" width="12" height="22" rx="6" fill="#bbf7d0" stroke="#166534" strokeWidth="1.6" />
        <path d="M30 32 A14 14 0 0 0 58 32 M44 46 V58 M34 58 H54" fill="none" stroke="#166534" strokeWidth="1.6" strokeLinecap="round" />
        <path d="M20 28 V36 M68 28 V36" stroke="#2f8a8f" strokeWidth="2" strokeLinecap="round" />
      </g>
    ),
    sms: (
      <g>
        <rect x="28" y="14" width="32" height="48" rx="6" fill="#f0fdf4" stroke="#166534" strokeWidth="1.6" />
        <rect x="33" y="20" width="22" height="16" rx="2" fill="#bbf7d0" stroke="#166534" strokeWidth="1" />
        <circle cx="37" cy="44" r="2" fill="#166534" /><circle cx="44" cy="44" r="2" fill="#166534" /><circle cx="51" cy="44" r="2" fill="#166534" />
        <circle cx="37" cy="52" r="2" fill="#166534" /><circle cx="44" cy="52" r="2" fill="#166534" /><circle cx="51" cy="52" r="2" fill="#166534" />
      </g>
    ),
    community: (
      <g>
        <circle cx="34" cy="32" r="8" fill="#fde68a" stroke="#a16207" strokeWidth="1.4" />
        <circle cx="54" cy="32" r="8" fill="#bbf7d0" stroke="#166534" strokeWidth="1.4" />
        <path d="M22 56 C22 46 46 46 46 56 M42 56 C42 46 66 46 66 56" fill="none" stroke="#166534" strokeWidth="1.6" strokeLinecap="round" />
      </g>
    ),
    agents: (
      <g>
        <circle cx="44" cy="22" r="6" fill="#bbf7d0" stroke="#166534" strokeWidth="1.5" />
        <circle cx="26" cy="52" r="6" fill="#fde68a" stroke="#a16207" strokeWidth="1.5" />
        <circle cx="62" cy="52" r="6" fill="#bae6fd" stroke="#0369a1" strokeWidth="1.5" />
        <path d="M41 27 L29 46 M47 27 L59 46 M32 52 H56" stroke="#166534" strokeWidth="1.4" />
      </g>
    ),
    impact: (
      <g>
        <path d="M22 56 Q34 22 64 20 Q60 54 22 56 Z" fill="#86efac" stroke="#166534" strokeWidth="1.6" />
        <path d="M22 56 Q44 38 60 24" fill="none" stroke="#166534" strokeWidth="1.4" />
      </g>
    ),
    profile: (
      <g>
        <circle cx="44" cy="30" r="10" fill="#fde68a" stroke="#a16207" strokeWidth="1.5" />
        <path d="M24 58 C24 44 64 44 64 58" fill="#bbf7d0" stroke="#166534" strokeWidth="1.6" strokeLinecap="round" />
      </g>
    ),
  };

  return (
    <svg viewBox="0 0 88 76" className="h-14 w-16 shrink-0 sm:h-16 sm:w-20" aria-hidden="true">
      {glyphs[kind] || glyphs.plan}
    </svg>
  );
}

const META = {
  today: { stage: 'daily', title: { bn: 'আজকের সেচ ও আবহাওয়া', en: 'Today’s irrigation & weather' }, sub: { bn: '১৬ দিনের আবহাওয়া ও শিকড়ের পানির হিসাব দেখে আজকের কাজের সিদ্ধান্ত।', en: 'Daily field actions driven by 16-day forecast and root-zone water balance.' }, next: { to: '/farmer/plan', label: { bn: 'মৌসুম পরিকল্পনা', en: 'Season plan' } } },
  farm: { stage: 'daily', title: { bn: 'জমির সীমানা ও মাটি পরীক্ষা', en: 'Field boundary & soil profile' }, sub: { bn: 'আপনার জমির আসল সীমানা, উপগ্রহের NDVI ও নিজের মাটি পরীক্ষার তথ্য।', en: 'Your plot boundary, latest Sentinel-2 vegetation pass, and soil test inputs.' }, next: { to: '/farmer/plan', label: { bn: 'পরিকল্পনায় যান', en: 'Open plan' } } },
  plan: { stage: 'pre', title: { bn: '৮ ধাপে মৌসুমের পরিকল্পনা', en: '8-step season crop planner' }, sub: { bn: '২৫ মৌসুমের নাসার আবহাওয়া, মাটি, পরীক্ষিত সাথী ফসল ও ইউনিয়নের দাম ঝুঁকি মিলিয়ে ফসল বাছাই।', en: 'Compare Rabi crops across 25 NASA seasons, soil fit, tested companion crops and union glut risk.' }, next: { to: '/farmer/yieldmax', label: { bn: 'বপন ও ফলন', en: 'Sowing & yield' } } },
  yieldmax: { stage: 'pre', title: { bn: 'সঠিক বপন ও ফলন অনুমান', en: 'Optimal sowing & yield forecast' }, sub: { bn: 'তারিখ অনুযায়ী সম্ভাব্য ফলন ও তাপ-ঝুঁকির তুলনা।', en: 'Compare planting windows against yield curves and heat stress.' }, next: { to: '/farmer/future', label: { bn: '১০ বছরের চক্র', en: 'Field future' } } },
  future: { stage: 'pre', title: { bn: '১০ বছরের ফসলচক্র ও মাটি', en: '10-year rotation & soil carbon' }, sub: { bn: '৪০টি জলবায়ু ভবিষ্যৎ ও ICBM মাটি কার্বনের দীর্ঘমেয়াদী হিসাব।', en: 'Long-term ICBM soil carbon and 40-future CMIP6 climate ensemble.' }, next: { to: '/farmer/support', label: { bn: 'সরকারি সহায়তা', en: 'Govt support' } } },
  support: { stage: 'pre', title: { bn: 'সরকারি সহায়তা ও ভর্তুকি', en: 'Government support & subsidies' }, sub: { bn: 'জমি, ফসল ও উপজেলা অনুযায়ী যাচাইকৃত সরকারি কৃষি সহায়তা খুঁজুন।', en: 'Match your plot, crop, and upazila with verified agricultural programs.' }, next: { to: '/farmer/land', label: { bn: 'জমির আবেদন', en: 'Land application' } } },
  land: { stage: 'pre', title: { bn: 'জমির আবেদন ও চৌহদ্দি', en: 'Land application & boundaries' }, sub: { bn: 'চৌহদ্দি, সাক্ষী ও ডিজিটাল যাচাইকৃত আবেদন রেকর্ড।', en: 'Chauhaddi neighbors, boundary verification, and audit-chained filing.' }, next: { to: '/farmer/doctor', label: { bn: 'ফসলের ডাক্তার', en: 'Crop doctor' } } },
  doctor: { stage: 'grow', title: { bn: 'ফসলের ডাক্তার', en: 'Crop Doctor' }, sub: { bn: 'পাতার ছবি তুলে সমস্যাটি জানুন। নিশ্চিত না হলে কৃষি কর্মকর্তাকে পাঠান।', en: 'Take a photo of the leaf to learn the problem. When it is not certain, send it to your officer.' }, next: { to: '/farmer/guardian', label: { bn: 'ফসল প্রহরী', en: 'Crop guardian' } } },
  guardian: { stage: 'grow', title: { bn: 'ফসল প্রহরী ও স্প্রে সময়', en: 'Crop Guardian & spray check' }, sub: { bn: 'বাতাস, বৃষ্টি ও তাপ দেখে স্প্রে করার নিরাপদ সময় জানুন।', en: 'Live weather-checked spray windows and pest vigilance.' }, next: { to: '/farmer/signals', label: { bn: 'মাঠের সংকেত', en: 'Field signals' } } },
  signals: { stage: 'grow', title: { bn: 'উপগ্রহ ও মাঠের সংকেত', en: 'Satellite & field signals' }, sub: { bn: 'সেন্টিনেল, নাসা SMAP ও নদী প্রবাহের লাইভ সতর্কতা সংকেত।', en: 'Sentinel vegetation, soil moisture, and GloFAS river discharge signals.' }, next: { to: '/farmer/update', label: { bn: 'খামারির হালনাগাদ', en: 'Farmer update' } } },
  update: { stage: 'grow', title: { bn: '৪-ট্যাপ মাঠের হালনাগাদ', en: '4-tap field progress update' }, sub: { bn: 'মাঠের বর্তমান অবস্থা ৪ ট্যাপে জানান — কর্মকর্তার রিস্ক ভিউতে যুক্ত হবে।', en: 'Report current crop state in four taps to keep your officer’s view accurate.' }, next: { to: '/farmer/field3d', label: { bn: '৩ডি মাঠ দেখুন', en: 'Field in 3D' } } },
  field3d: { stage: 'grow', title: { bn: '৩ডি মাঠ ও রোদের কোণ', en: '3D Field Twin & sun geometry' }, sub: { bn: 'জমির আসল সীমানায় সারি, গাছের দূরত্ব ও প্রতি ঘণ্টার সূর্যালোক।', en: 'True boundary dimensions, plant spacing, and NOAA solar angle.' }, next: { to: '/farmer/harvest', label: { bn: 'ফসল তোলা', en: 'Harvest' } } },
  harvest: { stage: 'sell', title: { bn: 'ফসল কাটা ও ধান শুকানো', en: 'Harvest timing & grain drying' }, sub: { bn: 'কাটা ধান এই সপ্তাহে শুকাবে কি না — ঘণ্টাভিত্তিক আবহাওয়ার হিসাব।', en: 'Hourly forecast grain-drying check and harvest window planning.' }, next: { to: '/farmer/machines', label: { bn: 'যন্ত্র ভাড়া', en: 'Hire machine' } } },
  machines: { stage: 'sell', title: { bn: 'কৃষি যন্ত্রপাতি ভাড়া', en: 'Shared farm machine hire' }, sub: { bn: 'হার্ভেস্টার, টিলার ও সেচ পাম্পের স্থানীয় ভাড়া ও বুকিং।', en: 'Locate and book harvesters, power tillers, and irrigation pumps nearby.' }, next: { to: '/farmer/sell', label: { bn: 'ফসল বিক্রি', en: 'Sell crop' } } },
  sell: { stage: 'sell', title: { bn: 'সমবায় লট ও সরাসরি বিক্রি', en: 'Co-op lots & direct selling' }, sub: { bn: 'ফড়িয়া ছাড়াই সরাসরি ক্রেতা ও হিমাগার লটে যুক্ত হোন।', en: 'Pool your harvest with neighbors and reach verified buyers directly.' }, next: { to: '/farmer/hatbazar', label: { bn: 'হাট-বাজার', en: 'Hat-Bazar' } } },
  hatbazar: { stage: 'sell', title: { bn: 'দৈনিক হাট-বাজার ও অভিযোগ', en: 'Daily Hat-Bazar prices & reports' }, sub: { bn: 'আজকের বাজারদর আপডেট করুন — সাপ্তাহিক রিপোর্ট ও অভিযোগ সরাসরি অফিসারে যায়।', en: 'Post daily crop prices and market complaints synced live to your upazila officer.' }, next: { to: '/farmer/truck', label: { bn: 'ট্রাক ডাকুন', en: 'Book a truck' } } },
  truck: { stage: 'sell', title: { bn: 'যৌথ ট্রাক বুকিং ও ট্র্যাকিং', en: 'Pooled truck booking & tracking' }, sub: { bn: 'একসাথে ট্রাক ভাড়া করে পরিবহন খরচ কমান।', en: 'Share transport capacity across upazila routes with live tracking.' }, next: { to: '/farmer/help', label: { bn: 'সাহায্য ও বার্তা', en: 'Help' } } },
  help: { stage: 'more', title: { bn: 'কৃষি অফিসারের সহায়তা', en: 'Upazila officer help desk' }, sub: { bn: 'ছবি ও সমস্যাসহ সরাসরি উপজেলা কৃষি অফিসে বার্তা ও রসিদ পান।', en: 'Send field photos to your DAE office and verify signed advice receipts.' }, next: { to: '/farmer/voice', label: { bn: 'ভয়েস সহকারী', en: 'Ask by voice' } } },
  voice: { stage: 'more', title: { bn: 'বাংলা ও ইংরেজি ভয়েস সহকারী', en: 'Bilingual voice assistant' }, sub: { bn: 'টাইপ না করেই মুখে প্রশ্ন করুন এবং কথা শুনে উত্তর জানুন।', en: 'Ask out loud in Bangla or English and listen to grounded answers.' }, next: { to: '/farmer/sms', label: { bn: 'এসএমএস মোড', en: 'SMS mode' } } },
  sms: { stage: 'more', title: { bn: 'বাটন ফোনের ৭০-অক্ষর এসএমএস', en: '70-character basic-phone SMS' }, sub: { bn: 'ইন্টারনেট ছাড়াই ছোট বাংলা এসএমএসে ফসলের পরামর্শ পান।', en: 'Unicode SMS splitting engineered for basic feature phones offline.' }, next: { to: '/farmer/community', label: { bn: 'কৃষি চাতাল', en: 'Community' } } },
  community: { stage: 'more', title: { bn: 'কৃষি চাতাল (কমিউনিটি)', en: 'Krishi Chatal community' }, sub: { bn: 'উপজেলার কৃষকদের অভিজ্ঞতা, বাজার খবর ও আলোচনা।', en: 'Local farmer tips, market updates, and upazila community threads.' }, next: { to: '/farmer/agents', label: { bn: 'চক্র এআই দল', en: 'Chakra team' } } },
  agents: { stage: 'more', title: { bn: 'চক্র মাল্টি-এজেন্ট দল', en: 'Chakra multi-agent team' }, sub: { bn: 'আবহাওয়া, রোগ, ও বাজার বিশ্লেষণে সমন্বিত এআই এজেন্ট।', en: 'Coordinated AI specialists grounded in your field’s live telemetry.' }, next: { to: '/farmer/impact', label: { bn: 'আপনার প্রভাব', en: 'Your impact' } } },
  impact: { stage: 'more', title: { bn: 'আপনার চাষ ও জলবায়ু প্রভাব', en: 'Your field & climate impact' }, sub: { bn: 'পানি সাশ্রয়, মিথেন হ্রাস ও রেকর্ডকৃত কাজের খতিয়ান।', en: 'Water saved, methane reduced, and your logged seasonal actions.' }, next: { to: '/farmer', label: { bn: 'হোমে ফিরুন', en: 'Farmer home' } } },
  profile: { stage: 'more', title: { bn: 'কৃষকের প্রোফাইল ও খামার', en: 'Farmer profile & holdings' }, sub: { bn: 'ব্যক্তিগত খামার প্রোফাইল, ফসল উৎপাদন ও যোগাযোগ মাধ্যম।', en: 'Your personal farm profile, crop holdings, and contact preferences.' }, next: { to: '/farmer', label: { bn: 'হোমে ফিরুন', en: 'Farmer home' } } },
};

export default function FarmerFeatureArt() {
  const { pathname } = useLocation();
  const { T, L } = useStore();
  // Match /farmer/<slug> (skip /farmer root, which already renders Hero + SeasonCycleBotanical)
  const m = pathname.match(/^\/farmer\/([^/]+)/);
  const key = m?.[1];
  if (!key || !META[key] || key === 'community') return null; // Krishi Chatal opens with its own photo cover

  const info = META[key];
  const st = STAGE_STYLE[info.stage];

  return (
    <div className={`relative mb-5 overflow-hidden rounded-2xl border bg-gradient-to-r p-3.5 shadow-xs sm:p-4 ${st.grad}`}>
      <BotanicalSprig className="pointer-events-none absolute -right-4 -top-4 h-24 w-32 opacity-35" tone={st.sprig} />
      <div className="relative z-10 flex flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <FeatureGlyph kind={key} />
          <div className="min-w-0">
            <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 font-mono text-[10.5px] font-bold uppercase tracking-wider ${st.pill}`}>
              <Sparkles size={11} />
              {T(st.bn, st.en)}
            </span>
            <h2 className="mt-1 truncate text-[16px] font-bold text-ink sm:text-[18px]">{L(info.title)}</h2>
            <p className="mt-0.5 text-[12.5px] leading-5 text-muted">{L(info.sub)}</p>
          </div>
        </div>
        {info.next && (
          <Link
            to={info.next.to}
            className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-border/80 bg-white/90 px-3.5 py-1.5 text-[12.5px] font-semibold text-primary-900 shadow-2xs transition hover:border-primary-300 hover:bg-white"
          >
            <span>{T('পরবর্তী:', 'Next:')} {L(info.next.label)}</span>
            <ArrowRight size={13} />
          </Link>
        )}
      </div>
    </div>
  );
}
