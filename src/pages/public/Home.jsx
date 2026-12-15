import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Bell, Camera, Send, Eye, CalendarDays, ArrowRight, ArrowUp, Users, ChevronLeft, ChevronRight, Pause, Play, MapPinned, Sprout, ShieldCheck, CloudSun, Layers, SlidersHorizontal, RefreshCw, TrendingDown, Droplets, Wheat, Satellite, Mic, Radar as RadarIcon, Swords, Glasses, Baby, ScanLine, LifeBuoy, Clapperboard, Sparkles, Activity, Volume2, VolumeX, Ruler, Compass, Clock } from 'lucide-react';
import { Button, Tags, LABEL_STYLE, ScoreRing, climateTag } from '../../components/ui';
import BrandMark from '../../components/brand/BrandMark';
import { IMAGES } from '../../assets/images';
import Photo from '../../components/Photo';
import { onScroll, scrollToTop } from '../../components/Motion';
import AgroAtmosphereCanvas from '../../components/home/AgroAtmosphereCanvas';
import HeroOrbitalCore from '../../components/home/HeroOrbitalCore';
import HeroTypedLine from '../../components/home/HeroTypedLine';
import DatasetTicker from '../../components/home/DatasetTicker';
import BentoEcosystemFaq from '../../components/home/BentoEcosystemFaq';
import LiveStrip from '../../components/home/LiveStrip';
import RiverWater, { hasWater } from '../../components/home/RiverWater';
import RecommendationScene from '../../components/home/RecommendationScene';
import DataLayersScene from '../../components/home/DataLayersScene';
import FieldFirstStep from '../../components/home/FieldFirstStep';
import OfficerLoopScene, { PHASES } from '../../components/home/OfficerLoopScene';
import FarmerRoiSection from '../../components/home/FarmerRoiSection';
import AiEvalsSection from '../../components/home/AiEvalsSection';
import { startRiver, stopRiver, closeRiver, setRiverLevel, riverSoundSupported } from '../../components/home/riverSound';
const LiveWeather = lazy(() => import('../../components/charts/LiveWeather'));
const DecisionSandbox = lazy(() => import('../../components/home/DecisionSandbox'));
const RainCheck = lazy(() => import('../../components/charts/RainCheck'));
const ClimateShift = lazy(() => import('../../components/charts/ClimateShift'));
// The whole-country section carries 250 KB of district data; it loads on its own, after the top of the page.
const CountryCrops = lazy(() => import('../../components/charts/CountryCrops'));
// The ten-year rotation teaser runs the Field Future engine; it loads on its own too.
const RotationTeaser = lazy(() => import('../../components/charts/RotationTeaser'));
const ImpactReach = lazy(() => import('../../components/charts/ImpactReach'));
const RopanRadarPulse = lazy(() => import('../../components/home/RopanRadarPulse'));
const VoiceAskDemo = lazy(() => import('../../components/home/VoiceAskDemo'));
import { LazyMount } from '../../components/SectionNav';
import { useStore } from '../../store';
import { num, fmtDate, fmtBangla, banglaDate, daysBetween, bnDigits } from '../../engine/dates';
import { THEN, NOW } from '../../engine/climate';
import { PROJECT_NAME, PROJECT_TAGLINE, PROJECT_EVENT, PROJECT_TEAM, PUBLIC_SHOW_DATA } from '../../config/brand';
import { GAMES } from '../../data/games';
import ChakraLogo from '../../components/chakra/ChakraLogo';
import { DATASETS } from '../../engine/provenance';
import census from '../../data/region/census.json';
import { SYMPTOMS, UNIONS } from '../../data/demo';

export default function Home() {
  const { s, T, L, decision: d, dispatch, today } = useStore();
  const navigate = useNavigate();
  const lang = s.lang;
  const st = LABEL_STYLE[d.label];
  const gallery = useHeroGallery();
  const [activeStep, setActiveStep] = useState(0);
  const [dhakaTime, setDhakaTime] = useState(() =>
    new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Dhaka', hour12: true }).format(new Date())
  );
  useEffect(() => {
    const id = setInterval(() => {
      setDhakaTime(new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Dhaka', hour12: true }).format(new Date()));
    }, 30000);
    return () => clearInterval(id);
  }, []);

  const stepColors = [
    { badge: 'from-primary-600 to-primary-800', icon: 'text-primary-600', ring: 'border-primary-400 shadow-[0_20px_44px_-18px_rgba(67,134,58,.32)]' },
    { badge: 'from-azure-500 to-sky-700', icon: 'text-azure-500', ring: 'border-azure-400 shadow-[0_20px_44px_-18px_rgba(100,155,255,.32)]' },
    { badge: 'from-coral-400 to-coral-600', icon: 'text-coral-500', ring: 'border-coral-400 shadow-[0_20px_44px_-18px_rgba(232,89,58,.32)]' },
    { badge: 'from-paddy-500 to-paddy-700', icon: 'text-paddy-700', ring: 'border-paddy-300 shadow-[0_20px_44px_-18px_rgba(208,143,38,.32)]' },
    { badge: 'from-mint-400 to-emerald-700', icon: 'text-emerald-600', ring: 'border-mint-400 shadow-[0_20px_44px_-18px_rgba(77,219,153,.32)]' },
    { badge: 'from-quantum-500 to-quantum-600', icon: 'text-quantum-500', ring: 'border-quantum-400 shadow-[0_20px_44px_-18px_rgba(47,138,143,.32)]' },
  ];
  const steps = [
    [MapPinned, T('জমি দেখান', 'Mark your field'), T('মানচিত্রে পিন বসিয়ে জমির জায়গা, মাপ আর সেচের উৎস দিন।', 'Drop a pin on the map and add the size and water source.')],
    [CloudSun, T('আবহাওয়ার আগে-পরে', 'See how the weather changed'), T('২০০১ থেকে ২০২৫ পর্যন্ত ২৫ মৌসুমের নাসার তথ্যে আপনার এলাকা।', 'Your area in 25 seasons of NASA weather, 2001 to 2025.')],
    [Layers, T('মাটি বুঝে নিন', 'Know your soil'), T('এলাকার মাটি টক না ক্ষারীয়, জৈব পদার্থ কতটা, পানি নামে কিনা।', 'How acidic the soil is, how much organic matter, how it drains.')],
    [SlidersHorizontal, T('আপনার চাওয়া বলুন', 'Say what matters to you'), T('কম সেচ, বেশি আয়, কম ঝুঁকি, ভালো মাটি, নাকি আগাম ফসল।', 'Less water, more income, less risk, better soil or an early harvest.')],
    [Sprout, T('সুপারিশ আর কারণ', 'Get a recommendation'), T('একই ফসল, সময় বদল, না অন্য ফসল — প্রতিটির পেছনের হিসাব সহ।', 'Keep, adjust or shift — with the working behind each one.')],
    [RefreshCw, T('পরের মৌসুম', 'Plan the next crop'), T('এই ফসলের পর কী লাগালে মাটির উপকার হয়, আর পাশের সবাই কী লাগাচ্ছে।', 'What to grow after this crop, and what your neighbours are planting.')],
  ];
  return (
    <>
      {/* Hero: 2-column stage with dawn aerial photography + orbital 3D telemetry core */}
      <section className="relative isolate overflow-hidden" {...swipe(gallery)}>
        <HeroBackdrop gallery={gallery} />
        <div className="bg-grid-fade-light pointer-events-none absolute inset-0 -z-10" aria-hidden="true" />

        {/* Above-the-fold Hero Screen */}
        <div className="page-shell flex min-h-[calc(100svh-var(--app-header,76px))] flex-col justify-center pb-10 pt-[calc(var(--ag-bar-h,0px)+112px)] sm:pt-[calc(var(--ag-bar-h,0px)+126px)] lg:pt-[calc(var(--ag-bar-h,0px)+132px)]">
          <div className="grid items-center gap-8 lg:grid-cols-[1.08fr_.92fr]">
            <div className="hero-rise max-w-[760px]">
              {/* Top badges */}
              <div className="mb-3 flex flex-wrap items-center gap-2">
                <p className="glass-pill inline-flex items-center gap-2 rounded-full px-3.5 py-1 font-mono text-[11.5px] font-semibold tracking-wider text-primary-900">
                  <span className="relative flex h-2 w-2">
                    <span className="ag-ping absolute inline-flex h-full w-full rounded-full bg-mint-400" />
                    <span className="relative inline-flex h-2 w-2 rounded-full bg-mint-500" />
                  </span>
                  {T('রবি মৌসুম ২০২৬–২৭ · বাংলাদেশ', 'RABI SEASON 2026–27 · BANGLADESH')}
                </p>
                <RiverSoundToggle water={hasWater(SLIDES[gallery.i].name)} />
              </div>

              {/* Display headline: DM Serif / Schibsted Grotesk + Instrument Serif italic gradient accent */}
              <h1 className="mt-4 inline-block rounded-3xl bg-white/55 px-4 py-2.5 text-[44px] font-bold leading-[1.06] tracking-[-0.032em] text-primary-950 backdrop-blur-[3px] sm:bg-white/45 sm:text-[60px] lg:text-[72px]">
                <span className="block">{T('ঠিক বীজ, ন্যায্য দাম।', 'Sow right. Sell fair.')}</span>
                <span className="em-accent ag-em-grad block pb-1.5">{T('মাঠ থেকে বাজার পর্যন্ত।', 'From field to market.')}</span>
              </h1>

              {/* What Agros tells you, typed one line at a time */}
              <HeroTypedLine />

              {/* Description */}
              <p className="mt-4 max-w-[34rem] rounded-2xl bg-white/70 px-3.5 py-2.5 text-[17px] leading-[1.68] tracking-[-0.005em] text-ink/90 backdrop-blur-[2px] sm:bg-white/55 sm:text-[19px]">
                {T(<>{PROJECT_NAME} আপনার জমি পড়ে <span className="font-semibold text-ink">২৫ মৌসুমের নাসার আবহাওয়া</span> (দেশের আবহাওয়া স্টেশনের সঙ্গে মিলিয়ে) আর জমির মাটি দিয়ে। বলে দেয় <span className="font-semibold text-ink">কী বুনবেন, কোন সপ্তাহে, আর আগামী ১৬ দিনে কবে সেচ দেবেন</span>; <span className="font-semibold text-primary-800">তাপপ্রবাহ বা নদীর পানি বাড়ার আগেই</span> সতর্ক করে। ফসল উঠলে সরাসরি <span className="font-semibold text-ink">ক্রেতা বাজার</span>, হিমাগার ও যৌথ পরিবহন—উপজেলা অফিসের যাচাই করা পাতায়।</>,
                  <>{PROJECT_NAME} reads your field against <span className="font-semibold text-ink">25 seasons of NASA weather</span>, matched to Bangladesh’s weather stations, and local soil. It tells you <span className="font-semibold text-ink">what to sow, which week, and when to irrigate</span> over the next 16 days, and warns you <span className="font-semibold text-primary-800">before heatwaves or a rising river</span>. After harvest, connect to the <span className="font-semibold text-ink">Direct Buyer Market</span>, cold storage, and pooled transport—all linked to your upazila office.</>)}
              </p>

              {/* Primary Action Buttons with .kx-shine, .btn-rim-spin & rotating arrow */}
              <div className="mt-6 flex flex-wrap items-center gap-3">
                <Button to="/farmer/plan" className="btn-gloss kx-shine btn-rim-spin group !rounded-full px-6 py-3.5 text-[15.5px]">
                  <Sprout size={18} />
                  <span>{T('আমার জমির পরিকল্পনা', 'Plan my field')}</span>
                  <ArrowRight size={16} className="-rotate-45 transition-transform duration-300 ease-[var(--ag-ease)] group-hover:rotate-0" />
                </Button>
                <Button to="/buyer" variant="ghost" className="glass-pill group !rounded-full px-6 py-3.5 text-[15.5px]">
                  <Wheat size={18} className="text-amber-600" />
                  <span>{T('সরাসরি ক্রেতা বাজার', 'Direct Buyer Market')}</span>
                  <ArrowRight size={15} className="-rotate-45 text-muted transition-transform duration-300 group-hover:rotate-0 group-hover:text-ink" />
                </Button>
                <Button to="/officer" variant="ghost" className="glass-pill group !rounded-full px-6 py-3.5 text-[15.5px]">
                  <ShieldCheck size={18} className="text-coral-500" />
                  <span>{T('কৃষি অফিসের পাতা', 'Officer view')}</span>
                  <ArrowRight size={15} className="-rotate-45 text-muted transition-transform duration-300 group-hover:rotate-0 group-hover:text-ink" />
                </Button>
              </div>

              {/* Quick-Jump Action Ribbon */}
              <div className="mt-7 flex flex-wrap items-center gap-2 text-[12.5px] font-semibold">
                <span className="inline-flex items-center gap-1 rounded-full bg-void-900 px-3 py-1 font-mono text-[11px] font-bold text-mint-300 shrink-0 shadow-xs">
                  <Compass size={13} className="text-coral-400" />
                  {T('দ্রুত নেভিগেশন', 'QUICK JUMP')}
                </span>
                <Link to="/farmer" state={{ chakra: true }} title={T('চক্র এজেন্ট: কৃষকের পাতায় এআই সহকারী খুলবে', 'Chakra Agent: opens AI assistant on the farmer page')} className="glass-pill rounded-full px-3.5 py-1.5 text-ink hover:text-primary-800 hover:border-primary-300 hover:shadow-xs transition-all flex items-center gap-1.5 active:scale-95"><ChakraLogo size={15} />{T('চক্র এজেন্ট', 'Chakra Agent')}</Link>
                <Link to="/farmer/plan" title={T('মৌসুমের ফসল ও সেচ পরিকল্পনা', 'Season crop & irrigation plan')} className="glass-pill rounded-full px-3.5 py-1.5 text-ink hover:text-primary-800 hover:border-primary-300 hover:shadow-xs transition-all flex items-center gap-1.5 active:scale-95"><Sprout size={13.5} className="text-primary-600" />{T('মৌসুম পরিকল্পনা', 'Season Plan')}</Link>
                <Link to="/farmer/doctor" title={T('পাতার ছবি তুলে রোগ শনাক্ত করুন', 'Diagnose leaf disease from a photo')} className="glass-pill rounded-full px-3.5 py-1.5 text-ink hover:text-coral-600 hover:border-coral-300 hover:shadow-xs transition-all flex items-center gap-1.5 active:scale-95"><ScanLine size={13.5} className="text-coral-500" />{T('ফসলের ডাক্তার', 'Crop Doctor')}</Link>
                <Link to="/farmer/hatbazar" title={T('প্রতিদিনের হাট-বাজারের দাম ও অভিযোগ', 'Daily Hat-Bazar prices & complaints')} className="glass-pill rounded-full px-3.5 py-1.5 text-ink hover:text-amber-700 hover:border-amber-300 hover:shadow-xs transition-all flex items-center gap-1.5 active:scale-95"><Wheat size={13.5} className="text-amber-600" />{T('হাট-বাজার', 'Hat-Bazar')}</Link>
                <Link to="/farmer/field3d" title={T('আপনার জমির ৩ডি মডেল ও গাছের দূরত্ব', '3D twin of your field & plant spacing')} className="glass-pill rounded-full px-3.5 py-1.5 text-ink hover:text-quantum-600 hover:border-quantum-300 hover:shadow-xs transition-all flex items-center gap-1.5 active:scale-95"><Layers size={13.5} className="text-quantum-500" />{T('৩ডি জমি', '3D Field')}</Link>
                <Link to="/farmer/voice" title={T('বাংলা ও ইংরেজিতে কথা বলে প্রশ্ন করুন', 'Ask questions by voice in Bangla or English')} className="glass-pill rounded-full px-3.5 py-1.5 text-ink hover:text-primary-800 hover:border-primary-300 hover:shadow-xs transition-all flex items-center gap-1.5 active:scale-95"><Mic size={13.5} className="text-primary-600" />{T('ভয়েস জিজ্ঞাসা', 'Voice Ask')}</Link>
                <Link to="/officer/radar" title={T('উপজেলা ভিত্তিক আমন রোপণ রাডার', 'Upazila-level Aman planting radar')} className="glass-pill rounded-full px-3.5 py-1.5 text-ink hover:text-sky-700 hover:border-sky-300 hover:shadow-xs transition-all flex items-center gap-1.5 active:scale-95"><RadarIcon size={13.5} className="text-azure-500" />{T('রোপণ রাডার', 'Ropon Radar')}</Link>
                <Link to="/buyer" title={T('সরাসরি ক্রেতা বাজার ও লট', 'Direct buyer market & co-op lots')} className="glass-pill rounded-full px-3.5 py-1.5 text-ink hover:text-emerald-800 hover:border-emerald-300 hover:shadow-xs transition-all flex items-center gap-1.5 active:scale-95"><Sparkles size={13.5} className="text-emerald-600" />{T('ক্রেতা বাজার', 'Buyer Market')}</Link>
              </div>
            </div>

            {/* Right: the field lens (HeroOrbitalCore), a see-through glass circle over the hero photo (3 Dec 2026). */}
            <HeroOrbitalCore />
          </div>
        </div>

        {/* Scroll-revealed section: 4 key-number cards (one palette: field green numbers, paddy-gold labels) + gallery pill + dual marquee ticker */}
        <div className="page-shell pb-10 pt-2">
          <div className="spotlight-grid grid grid-cols-2 gap-3 sm:grid-cols-4 stagger-grid max-w-[920px]">
            <div className="glass surface-card spotlight-card ag-card-sheen rounded-2xl px-4 py-3.5 text-center transition-all hover:bg-white/95 hover:-translate-y-1 hover:shadow-md" title={T('বিবিএস কৃষি শুমারি ২০১৯, চূড়ান্ত প্রতিবেদন', 'BBS Agriculture Census 2019, final report')}>
              <span className="font-mono text-[10px] font-bold uppercase tracking-widest text-paddy-700">BBS · 2019</span>
              <span className="font-display mt-0.5 block text-[24px] font-bold leading-tight text-primary-900 tabular">{T(`${num(census.bangladesh.farmHouseholds / 1e7, 'bn', { dp: 2 })} কোটি`, `${num(census.bangladesh.farmHouseholds / 1e6, 'en', { dp: 1 })} million`)}</span>
              <span className="mt-1 block text-[12px] font-medium leading-snug text-muted">{T('কৃষক পরিবার (কৃষি শুমারি)', 'farm households (Census)')}</span>
            </div>
            <div className="glass surface-card spotlight-card ag-card-sheen rounded-2xl px-4 py-3.5 text-center transition-all hover:bg-white/95 hover:-translate-y-1 hover:shadow-md">
              <span className="font-mono text-[10px] font-bold uppercase tracking-widest text-paddy-700">{T('উৎসের তালিকা', 'PROVENANCE')}</span>
              <span className="font-display mt-0.5 block text-[24px] font-bold leading-tight text-primary-900 tabular">{num(DATASETS.filter((x) => x.kind !== 'DEMO' && x.id !== 'soiltest').length, lang)}</span>
              <span className="mt-1 block text-[12px] font-medium leading-snug text-muted">{T('আসল তথ্যের উৎস, নাসাসহ', 'real data sources, NASA included')}</span>
            </div>
            <div className="glass surface-card spotlight-card ag-card-sheen rounded-2xl px-4 py-3.5 text-center transition-all hover:bg-white/95 hover:-translate-y-1 hover:shadow-md">
              <span className="font-mono text-[10px] font-bold uppercase tracking-widest text-paddy-700">NASA POWER</span>
              <span className="font-display mt-0.5 block text-[24px] font-bold leading-tight text-primary-900 tabular">{T('২৫ বছর', '25 years')}</span>
              <span className="mt-1 block text-[12px] font-medium leading-snug text-muted">{T('নাসার আবহাওয়া, ২০০১–২০২৫', 'of NASA weather, 2001–2025')}</span>
            </div>
            <div className="glass surface-card spotlight-card ag-card-sheen rounded-2xl px-4 py-3.5 text-center transition-all hover:bg-white/95 hover:-translate-y-1 hover:shadow-md">
              <span className="font-mono text-[10px] font-bold uppercase tracking-widest text-paddy-700">ICBM + CMIP6</span>
              <span className="font-display mt-0.5 block text-[24px] font-bold leading-tight text-primary-900 tabular">{T('১০ বছর', '10 years')}</span>
              <span className="mt-1 block text-[12px] font-medium leading-snug text-muted">{T('ফসলচক্র আগে থেকে হিসাব', 'of crop rotation, worked out ahead')}</span>
            </div>
          </div>

          <HeroGalleryPill gallery={gallery} />
        </div>

        {/* Dual-direction infinite dataset marquee */}
        {PUBLIC_SHOW_DATA && <DatasetTicker />}
      </section>

      <div className="glow-line" aria-hidden="true">
        <span className="glow-line-badge"><Sparkles size={15} /></span>
      </div>

      {/* At a glance: the challenge, what the app does about it, who uses it, and how every number is labelled. */}
      <AtAGlance />
      <LiveStrip />

      {/* How it works: interactive 01–06 ruler + spotlight cards (from razib-miah .sk-ruler) */}
      <section id="how" className="section-ghost scroll-mt-20 py-16 sm:py-20">
        <span className="ghost-word" aria-hidden="true">WORKFLOW</span>
        <div className="page-shell relative z-10">
          <div data-reveal className="flex flex-col justify-between gap-6 lg:flex-row lg:items-end">
            <div className="max-w-2xl">
              <p data-eyebrow className="font-mono-label inline-flex items-center gap-2 rounded-full border border-primary-300/60 bg-primary-50 px-3.5 py-1.5 text-primary-800">
                {T('ধাপে ধাপে হিসাব', 'SIX-STEP ENGINE')}
              </p>
              <h2 className="mt-3 text-[32px] font-bold sm:text-[42px]">
                {T('ছয় ধাপে ', 'The whole season in ')}
                <span className="em-accent ag-em-grad">{T('পুরো মৌসুমের হিসাব', 'six steps')}</span>
              </h2>
              <p className="mt-3 text-[16.5px] leading-8 text-muted">{T('প্রতিটি ধাপের উত্তর পরের ধাপে কাজে লাগে। আপনার কোনো পছন্দ বদলালে বাকি সব হিসাব সঙ্গে সঙ্গে নতুন করে হয়।', 'Each answer feeds the next step. Change any choice and everything after it is worked out again straight away.')}</p>
            </div>
            {/* Interactive 01-06 Ruler */}
            <div className="flex flex-wrap gap-1.5 rounded-2xl border border-primary-900/10 bg-white/80 p-1.5 shadow-2xs backdrop-blur-md" role="tablist" aria-label={T('ধাপ বাছাই', 'Select step')}>
              {steps.map(([, title], i) => {
                const isAct = activeStep === i;
                return (
                  <button
                    key={title}
                    type="button"
                    role="tab"
                    aria-selected={isAct}
                    onClick={() => setActiveStep(i)}
                    onMouseEnter={() => setActiveStep(i)}
                    className={`rounded-xl px-2.5 py-1.5 font-mono text-[11px] font-bold transition-all cursor-pointer ${
                      isAct
                        ? 'bg-void-900 text-mint-300 shadow-sm'
                        : 'text-muted hover:bg-primary-50 hover:text-ink'
                    }`}
                  >
                    {String(i + 1).padStart(2, '0')}
                  </button>
                );
              })}
            </div>
          </div>

          <ol className="spotlight-grid mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {steps.map(([Icon, t, d2], i) => {
              const col = stepColors[i % stepColors.length];
              const isSelected = activeStep === i;
              return (
                <li
                  key={t}
                  data-reveal
                  style={{ '--d': `${(i % 3) * 90}ms` }}
                  onMouseEnter={() => setActiveStep(i)}
                  className={`surface-card lift spotlight-card group relative rounded-[24px] border bg-white/88 p-6 pr-16 transition-all duration-300 ${isSelected ? col.ring : 'border-border/80'}`}
                >
                  <span className={`font-mono absolute right-5 top-5 grid h-8 min-w-8 place-items-center rounded-full bg-gradient-to-br px-2 text-[12px] font-bold text-white shadow-md transition-transform duration-300 group-hover:scale-110 ${col.badge}`}>
                    {String(i + 1).padStart(2, '0')}
                  </span>
                  <div className="flex items-center gap-2.5">
                    <Icon size={20} className={`transition-transform duration-300 group-hover:scale-110 ${col.icon}`} />
                    <h3 className="text-[19px] font-bold text-ink">{t}</h3>
                  </div>
                  <p className="mt-2 text-[15px] leading-7 text-muted">{d2}</p>
                </li>
              );
            })}
          </ol>
        </div>
      </section>

      {/* Your field: the aerial photo with the example field acted out beside the three steps it shows. */}
      <FieldFirstStep />

      {/* Recommendation: the seedlings photo beside the three possible answers. */}
      <section className="py-16 sm:py-20">
        <div className="page-shell grid items-center gap-10 lg:grid-cols-[1fr_1.05fr]">
          <div data-reveal className="order-2 lg:order-1">
            <h2 className="text-[32px] font-bold sm:text-[40px]">{T('তিনটির একটি পরামর্শ, সঙ্গে কারণ', 'One of three answers, always with the reason')}</h2>
            <p className="mt-3 text-[16.5px] leading-8 text-muted">{T('পাঁচটি রবি ফসল, প্রতিটি তিনটি আলাদা তারিখে লাগালে গত ২৫ মৌসুমে কী হতো — সেই হিসাব, আপনার মাটি, সেচ, লাভ আর চাওয়ার সঙ্গে মিলিয়ে।', 'Five Rabi crops, each at three planting dates, replayed through the last 25 seasons and weighed against your soil, water, profit and priorities.')}</p>
            <div className="mt-6 space-y-3">
              {['KEEP', 'ADJUST', 'SHIFT'].map((k) => {
                const x = LABEL_STYLE[k];
                const body = { KEEP: T('আপনার আগের ফসলই এখনও সবচেয়ে ভালো, স্বাভাবিক সময়ে।', 'Your usual crop at the usual time is still the best choice.'), ADJUST: T('একই ফসল, তবে দুই সপ্তাহ আগে বা পরে লাগালে ঝুঁকি কমে।', 'Same crop, but two weeks earlier or later lowers the risk.'), SHIFT: T('অন্য একটি ফসল এই মৌসুমে আপনার জমিতে স্পষ্টভাবে ভালো।', 'Another crop clearly does better on your field this season.') }[k];
                return (
                  <div key={k} className="lift glass flat spotlight-card group flex gap-4 rounded-[20px] p-4 transition-all hover:border-primary-300">
                    <span className={`mt-1 h-10 w-1.5 shrink-0 rounded-full transition-transform duration-300 group-hover:scale-y-110 ${x.bg}`} />
                    <div><div className={`font-display text-[19px] font-bold transition-transform duration-300 group-hover:translate-x-0.5 ${x.text}`}>{L(x)}</div><p className="text-[15px] leading-7 text-muted">{body}</p></div>
                  </div>
                );
              })}
            </div>
            <div className="mt-5 flex flex-wrap items-center gap-2 text-[14px] text-muted"><TrendingDown size={16} className="text-paddy-700" />{T('সবাই একসঙ্গে একই ফসল লাগালে দাম পড়ে যায় — সেই ঝুঁকিও দেখানো হয়।', 'When everyone plants the same crop at once prices fall — that risk is shown too.')}</div>
          </div>
          <div data-reveal style={{ '--d': '120ms' }} className="order-1 lg:order-2">
            <RecommendationScene T={T} />
          </div>
        </div>
      </section>

      {/* Try it yourself: today's weather where the visitor is, and the decision engine running in the browser. */}
      <section id="try" className="scroll-mt-20 py-16 sm:py-20">
        <div className="page-shell">
          <div data-reveal className="max-w-3xl">
            <p className="glass-pill inline-flex items-center gap-2 rounded-full px-3.5 py-1.5 text-[13.5px] font-semibold text-primary-800"><SlidersHorizontal size={15} />{T('নিজে চালিয়ে দেখুন', 'Try it yourself')}</p>
            <h2 className="mt-4 text-[32px] font-bold sm:text-[40px]">{T('আজকের আবহাওয়া আর সিদ্ধান্ত, এখনই', 'Today’s weather and the decision, live')}</h2>
            <p className="mt-3 text-[16.5px] leading-8 text-muted">{T('প্রথমে আপনার জায়গার আজকের আবহাওয়া। তার নিচে এলাকা, চাওয়া আর আগের ফসল বদলে দেখুন সুপারিশ কীভাবে বদলায়; হিসাবটা আপনার ব্রাউজারেই চলে।', 'First, today’s weather where you are. Under it, change the place, the goal or the last crop and watch the advice change; the working runs in your browser.')}</p>
          </div>
          <LazyMount height={700}>
            <Suspense fallback={<div className="mt-8 min-h-[620px] rounded-2xl bg-primary-50/60" />}>
              <LiveWeather className="mt-8" />
              <DecisionSandbox />
            </Suspense>
          </LazyMount>
        </div>
      </section>


      {/* Climate risk: the drought/flood split photo beside 25 seasons of NASA data for Godagari or Dhamrai. */}
      <LazyMount height={640}><Suspense fallback={<section className="py-14"><div className="page-shell min-h-[600px]" /></section>}><RotationTeaser /></Suspense></LazyMount>

      <div id="climate-shift" className="scroll-mt-20"><LazyMount height={720}><Suspense fallback={<div className="min-h-[680px]" />}><ClimateShift /></Suspense></LazyMount></div>
      {/* Data sources over the satellite patchwork. */}
      {PUBLIC_SHOW_DATA && (
      <section id="data" data-dark-band="true" className="relative isolate scroll-mt-20 overflow-hidden py-16 text-white sm:py-24">
        <DataLayersScene />
        <div className="pointer-events-none absolute inset-0 -z-10 bg-[linear-gradient(100deg,rgba(8,28,19,.82)_0%,rgba(8,28,19,.56)_55%,rgba(8,28,19,.64)_100%)]" />
        <div className="page-shell grid gap-10 lg:grid-cols-[.9fr_1.1fr] lg:items-start">
          <div data-reveal>
            <Satellite size={30} className="text-paddy-300" />
            <h2 className="mt-4 text-[32px] font-bold sm:text-[40px]">{T('যে তথ্য দিয়ে হিসাব হয়', 'The data behind every answer')}</h2>
            <p className="mt-3 text-[16.5px] leading-8 text-white/80">{T('প্রতিটি ফলাফলের পাশে লেখা থাকে সেটা আসল তথ্য, নিয়মে হিসাব, AI, না নমুনা। উপগ্রহ আপনার জমির মাটি মাপে না — এলাকার মাপ এলাকার মাপ হিসেবেই দেখাই।', 'Every result is marked as real data, rule-based, AI or demo. Satellites do not measure your own plot’s soil, so area-level numbers are shown as exactly that.')}</p>
          </div>
          <div data-reveal style={{ '--d': '120ms' }} className="space-y-5">
          <div className="overflow-x-auto rounded-2xl border border-white/15 bg-white/[.07] shadow-[inset_0_1px_0_rgba(255,255,255,.18)] backdrop-blur-md">
            <table className="w-full min-w-[520px] text-left text-[14.5px]">
              <thead className="text-[13px] text-white/80"><tr><th className="px-4 py-3 font-semibold">{T('তথ্য', 'Dataset')}</th><th className="px-4 py-3 font-semibold">{T('কত বড় এলাকার', 'Scale')}</th><th className="px-4 py-3 font-semibold">{T('কী কাজে লাগে', 'Used for')}</th></tr></thead>
              <tbody className="divide-y divide-white/10">
                {[
                  [T('নাসা POWER', 'NASA POWER'), T('প্রায় ৫০ কিলোমিটার', 'about 50 km'), T('২৫ মৌসুমের দৈনিক তাপ আর বৃষ্টি, মাটির আর্দ্রতা (GWETROOT): প্রতিটি পরিকল্পনা, ফসল তোলার সময়', 'Daily heat and rain for 25 seasons, root-zone soil wetness (GWETROOT): every plan, harvest timing')],
                  [T('নাসা Earthdata · GPM IMERG', 'NASA Earthdata · GPM IMERG'), T('প্রায় ১১ কিলোমিটার', 'about 11 km'), T('উপগ্রহের বৃষ্টি: রোপণ রাডারের বর্ষা শুরুর তারিখ, POWER-এর বৃষ্টি মিলিয়ে দেখা', 'Satellite rain: the radar’s monsoon onset, and a check on POWER’s rain')],
                  [T('নাসা MODIS (NDVI, মাটির উপরিতলের তাপ)', 'NASA MODIS (NDVI, land surface temperature)'), T('প্রায় ৫ কিলোমিটার, মাসিক', 'about 5 km, monthly'), T('২০০১ থেকে এলাকা কতটা সবুজ: কোন মাসে জমি ফাঁকা থাকে, কোন রবিতে গাছ চাপে ছিল; হাতে-গরম মাসের মাটির তাপ', 'How green the area has been since 2001: the months fields lie bare, the Rabi seasons of crop stress; ground heat in the hot months')],
                  [T('নাসা MERRA-2 (বাষ্পীভবন-প্রস্বেদন)', 'NASA MERRA-2 (evapotranspiration)'), T('প্রায় ৫০ কিলোমিটার, মাসিক', 'about 50 km, monthly'), T('জমি আর গাছ থেকে বাতাসে কতটা পানি যায়, FAO-56 সেচের হিসাবের পাশে', 'How much water the land and its plants give back to the air, beside the FAO-56 irrigation working')],
                  [T('নাসা SRTM (উচ্চতা)', 'NASA SRTM (elevation)'), T('৩০ মিটার', '30 m'), T('প্রতিটি নিবন্ধিত জমি চারপাশের চেয়ে নিচু কি না (পানি জমা), আর ঢাল (মাটি ধুয়ে যাওয়া)', 'Whether each registered field lies lower than the land round it (water gathers) and how it slopes (soil washing off)')],
                  [T('নাসা Earthdata · NEX-GDDP-CMIP6', 'NASA Earthdata · NEX-GDDP-CMIP6'), T('প্রায় ২৫ কিলোমিটার', 'about 25 km'), T('৮টি জলবায়ু মডেলে ২০৪০-এর দশক: ১০ বছরের ফসলচক্র আর ৪০টি ভবিষ্যতের পরীক্ষা', 'The 2040s in 8 climate models: ten-year rotations and the 40-future test')],
                  [T('নাসা Earthdata · SMAP, GRACE', 'NASA Earthdata · SMAP, GRACE'), T('৯ কিমি · প্রায় ৩০০ কিমি', '9 km · about 300 km'), T('এই মাসে মাটির পানি; ২০০২ থেকে মাটির নিচের পানির ভান্ডার', 'Soil water this month; the water stored underground since 2002')],
                  [T('নাসা Worldview · GIBS (HLS)', 'NASA Worldview · GIBS (HLS)'), T('৩০ মিটার', '30 m'), T('মানচিত্রে মৌসুমভর জমির উপগ্রহ ছবি; SMAP, GRACE আর SEDAC-এর স্তরও এখান থেকে পড়া', 'Satellite photos of the fields through the season; SMAP, GRACE and SEDAC layers are read from here too')],
                  [T('নাসা SEDAC', 'NASA SEDAC'), T('প্রায় ১ কিলোমিটার', 'about 1 km'), T('উপজেলার জনঘনত্ব, ১০ মিটারের নিচের নিচু জমি, ফসলি জমির ভাগ (ওপরে)', 'Each upazila’s population density, low land below 10 m, cropland share (above)')],
                  [T('নাসার ছবির ভান্ডার', 'NASA Images'), '—', T('মহাকাশ থেকে ব-দ্বীপ, সুন্দরবন আর রূপগঞ্জ (ওপরে)', 'The delta, the Sundarbans and Rupganj from space (above)')],
                  [T('কোপার্নিকাস সেন্টিনেল-১ ও ২', 'Copernicus Sentinel-1 and 2'), T('১০ মিটার', '10 m'), T('আমন রোপণের তারিখ (রাডার); প্রতিটি জমির সবুজ, আর্দ্রতা আর আসল ফসলচক্র', 'Aman transplanting dates (radar); each field’s green cover, moisture and actual rotation')],
                  [T('ISRIC SoilGrids, মৃত্তিকা সম্পদ উন্নয়ন ইনস্টিটিউট', 'ISRIC SoilGrids, SRDI soil guide'), T('২৫০ মিটার · ইউনিয়ন', '250 m · union'), T('জমির ঘরের আনুমানিক কার্বন, pH, বুনট (মডেল, মাটি পরীক্ষা নয়); ইউনিয়নের সার সুপারিশ', 'The field’s soil carbon, pH and texture; the union’s fertiliser doses')],
                  [T('আবহাওয়া অধিদপ্তর, বিবিএস, FAOSTAT, কৃষি বিপণন অধিদপ্তর', 'BMD, BBS, FAOSTAT, DAM'), T('স্টেশন · জেলা · দেশ', 'station · district · country'), T('তাপ সংশোধন আর বর্ষা শুরুর যাচাই; জমি, ফলন, দাম, জনসংখ্যা', 'Temperature correction and the onset check; areas, yields, prices, population')],
                  ['Open-Meteo', T('প্রায় ১০ কিলোমিটার', 'about 10 km'), T('লাইভ আবহাওয়া, ৮ দিনের পূর্বাভাস আর আজকের সেচের পরামর্শ (ইন্টারনেট থাকলে)', 'Live weather, the 8-day forecast and today’s irrigation advice (when online)')],
                  [T('নমুনা কৃষক ও পরিকল্পনা', 'Sample farmers and plans'), '—', T('দাম পড়ার সতর্কতা, কর্মকর্তার কাজ দেখানো', 'Price-drop warning and the officer workflow')],
                ].map((r2) => <tr key={r2[0]}>{r2.map((c, i) => <td key={i} className={`px-4 py-3 ${i === 0 ? 'font-semibold' : 'text-white/75'}`}>{c}</td>)}</tr>)}
              </tbody>
            </table>
          </div>
          <Suspense fallback={<div className="min-h-[150px] rounded-2xl bg-white/5" />}><RainCheck /></Suspense>
          </div>
        </div>
      </section>
      )}

      {/* People: the farmer photo with the officer support story, the live sample requests and what the officer sees. */}
      <OfficerSection />

      {/* Voice + Aman radar: the two modules merged into the main app. */}
      <section id="voice-radar" className="scroll-mt-20 py-16 sm:py-20">
        <div className="page-shell grid gap-6 md:grid-cols-2">
          <div data-reveal className="lift glass flat flex flex-col rounded-[26px] p-7">
            <Suspense fallback={<div className="h-[146px] rounded-2xl bg-[#0b2015]" />}><VoiceAskDemo /></Suspense>
            <h2 className="mt-5 flex items-center gap-2.5 text-[28px] font-bold"><span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-primary-50 text-primary-700"><Mic size={20} /></span>{T('বাংলা ও ইংরেজিতে কথা বলে জানুন', 'Just ask, in English or Bangla')}</h2>
            <p className="mt-2 text-[16px] leading-8 text-muted">{T('পড়তে অসুবিধা হলেও চলবে। মাইক চেপে বাংলা বা ইংরেজিতে বলুন "কী লাগাব?", "আজ সেচ লাগবে?" বা মাঠের সমস্যা। কর্মকর্তাও বলে অনুরোধ শোনেন, উত্তর আর এলাকার পরামর্শ পাঠান। কিছু পাঠানোর আগে সবসময় আপনার "হ্যাঁ" লাগে।', 'No reading needed. Tap the mic and ask in English or Bangla what to plant, whether to water, or what is wrong in the field. Officers hear requests and send replies and area advice by voice. Nothing is sent without your “yes”.')}</p>
            <div className="mt-auto flex flex-wrap gap-3 pt-5"><Button to="/farmer/voice"><Mic size={17} />{T('কৃষক হিসেবে বলুন', 'Try as a farmer')}</Button><Button to="/officer/voice" variant="secondary">{T('কর্মকর্তা হিসেবে', 'Try as an officer')}</Button></div>
          </div>
          <div data-reveal style={{ '--d': '120ms' }} className="lift glass flat flex flex-col rounded-[26px] p-7">
            <Suspense fallback={<div className="h-[222px] rounded-2xl bg-[#0b2015]" />}><RopanRadarPulse /></Suspense>
            <h2 className="mt-5 flex items-center gap-2.5 text-[28px] font-bold"><span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-primary-50 text-primary-700"><RadarIcon size={20} /></span>{T('এবার ফসল রোপণ সময়মতো হচ্ছে কি?', 'Is planting on time this year?')}</h2>
            <p className="mt-2 text-[16px] leading-8 text-muted">{T('রবির হিসাব নাসা পাওয়ার থেকে। বর্ষার আমনে মেঘের নিচেও সেন্টিনেল-১ রাডার দেখে কোন জমিতে কবে চারা রোপণ হলো, আর নাসা আইমার্জের বৃষ্টির সঙ্গে মিলিয়ে দেখায় এবার কোন উপজেলা দেরিতে। সাত বিভাগের সাত জেলার প্রতিটি গ্রামীণ উপজেলার আসল উপগ্রহ তথ্য, ২০১৭ থেকে চলতি মৌসুম পর্যন্ত।', 'Rabi planning uses NASA POWER. For monsoon Aman, Sentinel-1 radar sees through cloud when each field is transplanted, and NASA IMERG rain shows the season behind it, so you can see which upazila is late this year. Real satellite data for every rural upazila of seven districts, one in each division, 2017 to the current season.')}</p>
            <div className="mt-auto flex flex-wrap gap-3 pt-5"><Button to="/officer/radar"><RadarIcon size={17} />{T('রোপণ রাডার দেখুন', 'Open Ropon Radar')}</Button></div>
          </div>
        </div>
      </section>

      {/* Who it is for: census numbers and NASA SEDAC's measures of each upazila. */}
      <LazyMount id="impact" height={760}><Suspense fallback={<section className="py-16"><div className="page-shell min-h-[700px]" /></section>}><ImpactReach /></Suspense></LazyMount>
      <Suspense fallback={<section className="py-16 sm:py-20"><div className="page-shell min-h-[760px]" /></section>}><CountryCrops /></Suspense>

      <FarmerRoiSection />
      <AiEvalsSection />
      <BentoEcosystemFaq />

      <section id="education-extras" className="border-t border-border/60 bg-canvas py-12 sm:py-14">
        <div className="page-shell space-y-6">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <div className="font-mono-label text-primary-700">{T('সকল মূল টুলস ও ৩ডি অভিজ্ঞতা', 'ALL CORE TOOLS & 3D EXPERIENCES')}</div>
              <h2 className="mt-1 text-[24px] font-bold text-ink sm:text-[28px]">{T('মাঠ থেকে বাজার—প্রতিটি টুল এক ক্লিকে', 'Every field, market, and learning tool in one place')}</h2>
            </div>
            <div className="flex flex-wrap gap-2.5">
              <Link to="/farm" className="glass-pill rounded-full px-4 py-2 text-[13.5px] font-semibold text-ink hover:border-emerald-400 hover:text-emerald-800 transition flex items-center gap-1.5"><Glasses size={15} className="text-emerald-600" />{T('৩ডি ও ভিআর খামার', '3D & VR Farm')}</Link>
              <Link to="/kids?section=dream3d" className="glass-pill rounded-full px-4 py-2 text-[13.5px] font-semibold text-ink hover:border-rose-300 hover:text-rose-700 transition flex items-center gap-1.5"><Baby size={15} className="text-rose-500" />{T('ছোটদের ভিআর খেলা', 'Kids VR Game')}</Link>
            </div>
          </div>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {[
              [ScanLine, 'text-coral-500', '/farmer/doctor', T('ফসলের ডাক্তার (অন-ডিভাইস AI)', 'Crop Doctor (On-Device AI)'), T('টমেটো ও ফসলের পাতার ছবি তুলে তাৎক্ষণিক রোগ শনাক্ত ও নিরাপদ পরামর্শ পান।', 'Snap a leaf photo for instant on-device diagnosis and safe escalation to an officer.')],
              [Wheat, 'text-amber-600', '/farmer/hatbazar', T('হাট-বাজারের দৈনিক দাম', 'Hat-Bazar Daily Prices'), T('দৈনিক ফসলের বাজারদর আপডেট করুন এবং সরাসরি উপজেলা অফিসে বাজার অভিযোগ জানান।', 'Update daily crop prices and submit market complaints directly to your upazila officer.')],
              [Layers, 'text-quantum-500', '/farmer/field3d', T('৩ডি জমি ও চারা রোপণ', '3D Field Twin'), T('আপনার জমির আসল সীমানায় সারি ও গাছের দূরত্ব ৩ডি-তে দেখুন।', 'Inspect your field’s real boundary, plant spacing, and seasonal sun angle in 3D.')],
              [Mic, 'text-primary-600', '/farmer/sms', T('ভয়েস ও ৭০-অক্ষর এসএমএস', 'Voice & 70-Char SMS Mode'), T('ইন্টারনেট বা স্মার্টফোন ছাড়াও বাটন ফোনে বাংলা এসএমএসে পরামর্শ পান।', 'Receive concise Bangla guidance via 70-character Unicode SMS on basic phones.')],
              [LifeBuoy, 'text-sky-600', '/farmer/support', T('সরকারি সহায়তা ও ভর্তুকি', 'Government Support Finder'), T('জমি, ফসল ও এলাকা অনুযায়ী চালু সরকারি ভর্তুকি ও কৃষি সহায়তা খুঁজুন।', 'Match your plot, crop, and upazila against verified government subsidy programs.')],
              [ShieldCheck, 'text-emerald-600', '/verify', T('ডিজিটাল পরামর্শ যাচাই', 'Verify Signed Advice'), T('কৃষি অফিসের পাঠানো প্রতিটি ডিজিটাল পরামর্শ রসিদ কিউআর বা কোড দিয়ে যাচাই করুন।', 'Verify any signed upazila advisory receipt independently with W3C VC 2.0 proof.')],
            ].map(([Icon, tone, to, title, desc]) => (
              <Link key={to} to={to} className="group flex flex-col justify-between rounded-2xl border border-border/80 bg-white/85 p-4 transition hover:-translate-y-0.5 hover:border-primary-300 hover:shadow-md">
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-2 text-[15.5px] font-bold text-ink group-hover:text-primary-800">
                      <Icon size={17} className={tone} />
                      {title}
                    </span>
                    <ArrowRight size={15} className="text-muted transition-transform group-hover:translate-x-0.5 group-hover:text-primary-700" />
                  </div>
                  <p className="mt-1.5 text-[13.5px] leading-6 text-muted">{desc}</p>
                </div>
              </Link>
            ))}
          </div>
        </div>
      </section>

      <footer data-dark-band="true" className="dot-matrix-footer border-t border-white/10 pb-20 pt-14 text-primary-100">
        <div className="bg-grid-fade pointer-events-none absolute inset-0 opacity-45" aria-hidden="true" />
        <div className="page-shell relative z-10 grid gap-10 md:grid-cols-[1.5fr_repeat(3,minmax(0,1fr))]">
          <div>
            <BrandMark inverse />
            <p className="mt-4 max-w-md text-[14.5px] leading-7 text-[#9bafa6]">{L(PROJECT_TAGLINE)}</p>
            <div className="mt-4 inline-flex items-center gap-2 rounded-full border border-white/12 bg-white/[.05] px-3 py-1.5 font-mono text-[11.5px] text-mint-300">
              <Clock size={13} className="text-coral-400" />
              <span>DHAKA · {dhakaTime}</span>
              <span className="text-white/30">·</span>
              <span className="text-white/75">{T('লাইভ', 'ACTIVE')}</span>
            </div>
          </div>

          <div className="space-y-2.5 text-[14px]">
            <div className="font-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-coral-400">
              {T('কৃষক সেবা', 'FARMER SUITE')}
            </div>
            <div className="flex flex-col gap-2">
              <Link to="/farmer" className="ag-foot-link text-white/80 hover:text-white"><Droplets size={14} className="mr-1.5 text-mint-400" />{T('কৃষকের পাতা', 'Farmer view')}</Link>
              <Link to="/farmer/plan" className="ag-foot-link text-white/80 hover:text-white"><Sprout size={14} className="mr-1.5 text-mint-400" />{T('মৌসুমের পরিকল্পনা', 'Season plan')}</Link>
              <Link to="/farmer/doctor" className="ag-foot-link text-white/80 hover:text-white"><ScanLine size={14} className="mr-1.5 text-coral-400" />{T('ফসলের ডাক্তার', 'Crop Doctor')}</Link>
              <Link to="/farmer/future" className="ag-foot-link text-white/80 hover:text-white"><Layers size={14} className="mr-1.5 text-quantum-300" />{T('জমির ভবিষ্যৎ', 'Field Future')}</Link>
              <Link to="/farmer/harvest" className="ag-foot-link text-white/80 hover:text-white"><Wheat size={14} className="mr-1.5 text-paddy-300" />{T('ফসল তোলার হিসাব', 'Harvest timing')}</Link>
              <Link to="/farmer/community" className="ag-foot-link text-white/80 hover:text-white"><Users size={14} className="mr-1.5 text-mint-400" />{T('কৃষি চাতাল (কমিউনিটি)', 'Krishi Chatal')}</Link>
              <Link to="/buyer" className="ag-foot-link text-white/80 hover:text-white"><Sparkles size={14} className="mr-1.5 text-coral-400" />{T('সরাসরি ক্রেতা বাজার', 'Direct Buyer Market')}</Link>
            </div>
          </div>

          <div className="space-y-2.5 text-[14px]">
            <div className="font-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-mint-400">
              {T('কর্মকর্তা ও রাডার', 'OFFICER & RADAR')}
            </div>
            <div className="flex flex-col gap-2">
              <Link to="/officer" className="ag-foot-link text-white/80 hover:text-white"><ShieldCheck size={14} className="mr-1.5 text-mint-400" />{T('কর্মকর্তার পাতা', 'Officer view')}</Link>
              <Link to="/officer/radar" className="ag-foot-link text-white/80 hover:text-white"><RadarIcon size={14} className="mr-1.5 text-azure-400" />{T('রোপণ রাডার', 'Ropon Radar')}</Link>
              <Link to="/officer/map" className="ag-foot-link text-white/80 hover:text-white"><MapPinned size={14} className="mr-1.5 text-coral-400" />{T('এলাকার মানচিত্র', 'Area map')}</Link>
              <Link to="/farm" className="ag-foot-link text-white/80 hover:text-white"><Swords size={14} className="mr-1.5 text-paddy-300" />{T('মাঠের মানুষ ৩ডি গেম', '3D Farm Game')}</Link>
              <Link to="/kids" className="ag-foot-link text-white/80 hover:text-white"><Sparkles size={14} className="mr-1.5 text-rose-300" />{L(GAMES.kids.name)}</Link>
            </div>
          </div>

          <div className="space-y-2.5 text-[13.5px] leading-6 text-[#9bafa6]">
            <div className="font-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-azure-400">
              {T('প্রকল্প ও স্বচ্ছতা', 'PROVENANCE')}
            </div>
            <p className="text-white/85">{L(PROJECT_EVENT)}</p>
            <p>{T('এটি সিদ্ধান্ত নিতে সাহায্যের একটি নমুনা প্রকল্প, কোনো নিশ্চয়তা নয়। ফসলের সীমাগুলো কৃষিবিদ দিয়ে যাচাই করে নিতে হবে।', 'A decision-support prototype, not a guarantee. Crop thresholds still need checking by an agronomist.')}</p>
          </div>
        </div>

        <div className="page-shell relative z-10 mt-10 flex flex-wrap items-center justify-between gap-4 border-t border-white/10 pt-6 text-[13px] text-[#9bafa6]">
          <p>
            © {lang === 'bn' ? bnDigits(new Date().getFullYear()) : new Date().getFullYear()} {PROJECT_NAME} {T('— নির্মাণে', 'by')}{' '}
            <a href="https://www.linkedin.com/in/razibr246" target="_blank" rel="noopener noreferrer" className="ag-foot-link font-semibold text-white">
              {PROJECT_TEAM}
            </a>
            {' · '}
            <Link to="/credits" className="ag-foot-link font-semibold text-white">{T('ছবির কৃতজ্ঞতা', 'Photo credits')}</Link>
          </p>
          <button
            type="button"
            onClick={() => scrollToTop(true)}
            className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/[.05] px-3.5 py-1.5 font-mono text-[11px] font-semibold uppercase tracking-wider text-mint-300 transition hover:border-coral-400/50 hover:bg-white/10 hover:text-white cursor-pointer"
          >
            <ArrowUp size={13} />
            {T('উপরে ফিরে যান', 'BACK TO TOP')}
          </button>
        </div>
      </footer>
    </>
  );
}

// What a first-time visitor (or a judge) needs before anything else: the problem, what the app does about it, who it
// is for, which NASA data it reads, and how every number on the site says what produced it.
function AtAGlance() {
  const { T, L } = useStore();
  const cards = [
    [CloudSun, 'from-amber-100 to-amber-50 text-amber-700', T('সমস্যা', 'The problem'), T('কৃষক রবির ফসল আর লাগানোর দিন বাছেন অভ্যাসে, কিন্তু আবহাওয়া আর আগের মতো নেই: ২৫ বছরের নাসার তথ্যে শীত, গরম আর বৃষ্টি তিনটিই সরে গেছে। একটি ভুল বাছাইয়ে পুরো মৌসুম নষ্ট হয়।', 'Farmers pick the Rabi crop and its sowing day by habit, but the weather has moved: in 25 years of NASA data the cold, the heat and the rain have all shifted. One wrong choice costs a whole season.')],
    [Sprout, 'from-primary-100 to-primary-50 text-primary-700', T('আমাদের উত্তর', 'What Agros does'), T('একটি জমির জন্য পাঁচটি রবি ফসল, প্রতিটি তিন তারিখে, ২৫ মৌসুমের নাসার আবহাওয়ায় চালিয়ে দেখে; সঙ্গে মাটি, সেচ, দাম আর কৃষকের চাওয়া। তারপর বলে: একই ফসল, সময় বদল, না অন্য ফসল, আর কেন। পরের দশ বছরের ফসলচক্রও হিসাব করে।', 'For one field it replays five Rabi crops at three sowing dates through 25 seasons of NASA weather, adds the soil, water, prices and the farmer’s priorities, and says keep, change the date or shift, with the reason. Then it works out the next ten years of rotation.')],
    [ShieldCheck, 'from-sky-100 to-sky-50 text-sky-700', T('কারা ব্যবহার করেন', 'Who it is for'), T(`কৃষক (বাংলা বা ইংরেজিতে, কথা বলে, বা বাটন ফোনে এসএমএসে) আর উপজেলা কৃষি অফিসার, যিনি তাঁদের প্রশ্নের উত্তর দেন।`, `Farmers (in English or Bangla, by voice, or by SMS on a basic phone) and the upazila agriculture officer who answers them.`)],
  ];
  const nasa = ['POWER', 'GPM IMERG', 'MODIS', 'SMAP', 'GRACE', 'NEX-GDDP-CMIP6', 'SRTM', 'SEDAC', 'HLS · GIBS'];
  return (
    <section id="glance" className="section-ghost scroll-mt-20 py-16 sm:py-20">
      <span className="ghost-word" aria-hidden="true">OVERVIEW</span>
      <div className="page-shell relative z-10">
        <div data-reveal className="max-w-3xl">
          <p data-eyebrow className="glass-pill font-mono-label inline-flex items-center gap-2 rounded-full px-3.5 py-1.5 text-primary-800"><Sparkles size={14} className="text-coral-500" />{L(PROJECT_EVENT)}</p>
          <h2 className="mt-4 text-[32px] font-bold sm:text-[42px]">{T(`এক নজরে `, `${PROJECT_NAME} `)}<span className="em-accent ag-em-grad">{T(PROJECT_NAME, 'at a glance')}</span></h2>
          <p className="mt-3 text-[16.5px] leading-8 text-muted">{T('একটি জমির জন্য একটি প্রশ্নের উত্তর: এবার কী লাগাব, কবে, আর তার পরে কী।', 'One question, answered for one field: what to plant this season, when, and what comes after it.')}</p>
        </div>
        <div className="spotlight-grid mt-8 grid gap-4 md:grid-cols-3">
          {cards.map(([Icon, tone, h, body], i) => (
            <div key={i} data-reveal style={{ '--d': `${i * 90}ms` }} className="lift glass flat spotlight-card rounded-[24px] p-6">
              <span className={`grid h-12 w-12 place-items-center rounded-2xl bg-gradient-to-br ${tone}`}><Icon size={23} /></span>
              <h3 className="mt-4 text-[21px] font-bold">{h}</h3>
              <p className="mt-2 text-[15.5px] leading-7 text-muted">{body}</p>
            </div>
          ))}
        </div>
        <div data-reveal className="mt-4 grid gap-4 lg:grid-cols-[1.25fr_1fr]">
          <div className="glass flat rounded-[24px] p-6">
            <p className="flex items-center gap-2 text-[15px] font-semibold"><Satellite size={18} className="text-sky-700" />{T('যে নাসার তথ্য পড়া হয়', 'The NASA data it reads')}</p>
            <div className="mt-3 flex flex-wrap gap-2">{nasa.map((n) => <a key={n} {...(PUBLIC_SHOW_DATA ? { href: '#data', onClick: (e) => { e.preventDefault(); document.getElementById('data')?.scrollIntoView({ behavior: 'smooth' }); } } : {})} className="rounded-full bg-sky-50 px-3 py-1.5 text-[13.5px] font-semibold text-sky-800 ring-1 ring-sky-200 transition hover:bg-sky-100">{n}</a>)}</div>
            <p className="mt-3 text-[13.5px] leading-6 text-muted">{T('সঙ্গে সেন্টিনেল-১ ও ২, SoilGrids, আবহাওয়া অধিদপ্তর, বিবিএস আর FAOSTAT।', 'Plus Sentinel-1 and 2, SoilGrids, the Bangladesh Meteorological Department, BBS and FAOSTAT.')}</p>
          </div>
          <div className="glass flat rounded-[24px] p-6">
            <p className="flex items-center gap-2 text-[15px] font-semibold"><ShieldCheck size={18} className="text-primary-700" />{T('প্রতিটি সংখ্যার পাশে তার উৎস', 'Every number says where it came from')}</p>
            <div className="mt-3"><Tags list={['SAT', 'STATION', 'MODEL', 'RECORD', 'RULE', 'AI', 'DEMO']} /></div>
            <p className="mt-3 text-[13.5px] leading-6 text-muted">{T('উপগ্রহ, স্টেশন, মডেল, প্রকাশিত রেকর্ড, নিয়ম, AI, না নমুনা: সাইটের ফলাফলের পাশে এর একটি লেখা থাকে। কৃষক আর তাঁদের অনুরোধ নমুনা; আবহাওয়া, মাটি, দাম আর ফলন আসল।', 'Satellite, station, model, published record, rule, AI or sample: results on the site carry one of these. The farmers and their requests are samples; the weather, soil, prices and yields are real.')}</p>
          </div>
        </div>
      </div>
    </section>
  );
}

// "Your agriculture officer, in the loop": how a farmer's problem reaches the upazila office and what the officer
// can do with it. The request card and the area-alert count come from the app's sample requests (DEMO).
function OfficerSection() {
  const { s, T, L, hotspots } = useStore();
  const lang = s.lang;
  const open = s.requests.filter((r) => r.status === 'open');
  const req = open.find((r) => r.text && r.village) ?? open[0];
  const hot = [...hotspots].sort((a, b) => b.members.length - a.members.length)[0];
  const unionName = (id) => { const u = UNIONS.find((x) => x.id === id); return u ? L({ bn: u.bn, en: u.en }) : id; };
  const [phase, setPhase] = useState(null); // which step the scene is acting out, so its card lights up
  const flow = [
    [Camera, T('কৃষক জানান', 'The farmer reports'), T('ছবি, কথা আর জমির জায়গা', 'Photo, words and the field’s location')],
    [Eye, T('কর্মকর্তা দেখেন', 'The officer reviews'), T('জমির উপগ্রহ ও আবহাওয়ার তথ্যসহ', 'With the field’s satellite and weather record')],
    [Send, T('পরামর্শ ফেরে', 'Advice comes back'), T('অ্যাপে, এসএমএসে বা ফোনে', 'In the app, by SMS or a call')],
  ];
  const cards = [
    [Bell, '/officer/alerts', T('এলাকার সতর্কতা', 'Area alerts'), T('কাছাকাছি কয়েকজন একই সমস্যা জানালে সতর্কতা আসে; একবারে সবাইকে পরামর্শ পাঠানো যায়।', 'When several nearby farmers report the same problem, an alert appears and one advisory reaches them all.')],
    [MapPinned, '/officer/map', T('পুরো উপজেলা এক মানচিত্রে', 'The whole upazila on one map'), T('উপজেলা কৃষি অফিসার একজনই; সব ইউনিয়ন আর গ্রাম তিনি এক জায়গা থেকে দেখেন।', 'One upazila agriculture officer sees every union and village from one place.')],
    [CalendarDays, '/officer/supply', T('কবে কত ফসল উঠবে', 'Harvest, week by week'), T('কোন সপ্তাহে কোন ইউনিয়নে কত ফসল উঠবে, আগে থেকেই জানা যায়।', 'How much crop each union will harvest, and in which week, known ahead.')],
  ];
  return (
    <section id="officer" className="section-ghost scroll-mt-20 py-16 sm:py-20">
      <span className="ghost-word" aria-hidden="true">OFFICER</span>
      <div className="page-shell relative z-10 grid items-stretch gap-8 lg:grid-cols-[1.05fr_1fr] lg:gap-12">
        <figure data-reveal className="relative aspect-[5/6] w-full max-h-[660px] overflow-hidden rounded-[26px] bg-[#dfe9cf] shadow-[var(--shadow-card)] ring-1 ring-black/5 sm:aspect-[6/5] lg:aspect-auto lg:min-h-[560px] lg:self-stretch">
          <OfficerLoopScene onPhase={setPhase} />
          <div className="pointer-events-none absolute inset-x-0 bottom-0 h-40 bg-gradient-to-t from-primary-950/55 to-transparent" aria-hidden="true" />
          {hot && (
            <div className="absolute right-4 top-4 flex max-w-[calc(100%-2rem)] items-center gap-2 rounded-full bg-white/90 px-3.5 py-2 text-[13px] font-semibold text-ink shadow-md ring-1 ring-black/5 backdrop-blur-md">
              <span className="relative flex h-2.5 w-2.5"><span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-amber-400 opacity-70 motion-reduce:hidden" /><span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-amber-500" /></span>
              <Users size={14} className="text-primary-700" />
              {T(`${num(hot.members.length, 'bn')} জন, একই সমস্যা · এলাকার সতর্কতা`, `${hot.members.length} farmers, one problem · area alert`)}
            </div>
          )}
          {req && (
            <figcaption className="absolute inset-x-4 bottom-4 rounded-2xl bg-white/92 p-4 text-ink shadow-xl ring-1 ring-black/5 backdrop-blur-md sm:inset-x-5 sm:bottom-5 sm:max-w-[400px]">
              <div className="flex items-center justify-between gap-2 text-[12.5px] font-semibold text-muted">
                <span className="inline-flex items-center gap-1.5"><Camera size={14} className="text-primary-700" />{T('কৃষকের অনুরোধ', 'A farmer’s request')} · {lang === 'bn' ? req.villageBn ?? req.village : req.village}, {unionName(req.union)}</span>
                <Tags list={['DEMO']} />
              </div>
              <p className="mt-2 text-[15px] leading-6">“{L(req.text)}”</p>
              <div className="mt-3 flex flex-wrap items-center gap-2 text-[12.5px]">
                {req.symptom && SYMPTOMS[req.symptom] && <span className="rounded-full bg-amber-100 px-2.5 py-1 font-semibold text-amber-900">{L(SYMPTOMS[req.symptom])}</span>}
                <span className="inline-flex items-center gap-1 rounded-full bg-primary-50 px-2.5 py-1 font-semibold text-primary-800"><ShieldCheck size={13} />{T('উপজেলা কৃষি অফিসে পৌঁছেছে', 'Reached the upazila office')}</span>
              </div>
            </figcaption>
          )}
        </figure>
        <div data-reveal style={{ '--d': '120ms' }} className="flex flex-col justify-center">
          <p data-eyebrow className="glass-pill font-mono-label inline-flex w-fit items-center gap-2 rounded-full px-3.5 py-1.5 text-primary-800"><ShieldCheck size={14} className="text-coral-500" />{T('মানুষ থাকে সিদ্ধান্তে', 'HUMAN IN THE LOOP')}</p>
          <h2 className="mt-4 text-[32px] font-bold leading-tight sm:text-[42px]">{T('কৃষকের পাশে ', 'Your agriculture officer, ')}<span className="em-accent ag-em-grad">{T('কৃষি কর্মকর্তা', 'in the loop')}</span></h2>
          <p className="mt-3 text-[16.5px] leading-8 text-muted">{T('অ্যাপ সব প্রশ্নের উত্তর দেয় না, দেওয়ার কথাও না। পাতার দাগ নিয়ে সন্দেহ, সেচের পানি না পাওয়া, যেকোনো সমস্যা ছবি আর জায়গাসহ সরাসরি গোদাগাড়ী উপজেলা কৃষি অফিসে যায়।', 'An app cannot answer everything and should not try. Unsure about leaf spots, not getting irrigation water — any problem goes straight to the Godagari upazila agriculture office with a photo and location.')}</p>
          <ol className="mt-6 grid gap-2 sm:grid-cols-3">
            {flow.map(([Icon, h, d], i) => (
              <li key={i} aria-current={phase === PHASES[i] ? 'step' : undefined} className={`relative flex gap-3 rounded-2xl p-3 ring-1 transition-all duration-500 sm:flex-col sm:gap-2 ${phase === PHASES[i] ? 'bg-white shadow-md ring-primary-400' : 'bg-primary-50/70 ring-primary-100'}`}>
                <span className={`relative grid h-9 w-9 shrink-0 place-items-center rounded-xl shadow-sm transition-colors duration-500 ${phase === PHASES[i] ? 'bg-primary-700 text-white' : 'bg-white text-primary-700'}`}><Icon size={18} /><span className="absolute -right-1.5 -top-1.5 grid h-4.5 min-w-4.5 place-items-center rounded-full bg-primary-700 px-1 text-[10.5px] font-bold text-white">{num(i + 1, lang)}</span></span>
                <span><span className="block text-[14.5px] font-semibold leading-6">{h}</span><span className="block text-[13px] leading-5 text-muted">{d}</span></span>
                {i < flow.length - 1 && <ArrowRight size={16} className="absolute -right-3 top-1/2 z-10 hidden -translate-y-1/2 text-primary-400 sm:block" aria-hidden="true" />}
              </li>
            ))}
          </ol>
          <ul className="mt-5 grid gap-2.5">
            {cards.map(([Icon, to, h, d]) => (
              <li key={to}>
                <Link to={to} className="group flex items-start gap-3.5 rounded-2xl border border-border bg-white/70 p-3.5 transition hover:-translate-y-0.5 hover:border-primary-300 hover:bg-white hover:shadow-md">
                  <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-primary-600 text-white"><Icon size={19} /></span>
                  <span className="min-w-0 flex-1"><span className="block text-[15.5px] font-semibold leading-6">{h}</span><span className="block text-[14px] leading-6 text-muted">{d}</span></span>
                  <ArrowRight size={17} className="mt-3 shrink-0 text-primary-500 transition-transform group-hover:translate-x-1" aria-hidden="true" />
                </Link>
              </li>
            ))}
          </ul>
          <div className="mt-6 flex flex-wrap gap-3">
            <Button to="/officer/upazila"><ShieldCheck size={18} />{T('উপজেলা কৃষি অফিসারের পাতা', 'Upazila agriculture officer view')}</Button>
            <Button to="/farmer/help" variant="secondary"><Camera size={17} />{T('কৃষক হিসেবে সমস্যা জানান', 'Report a problem as a farmer')}</Button>
          </div>
        </div>
      </div>
    </section>
  );
}


// Hero gallery. The first photo is picked for the time of day in Bangladesh (seedlings at sunrise in the early
// morning, the bullock cart under a blue sky by day, the fields at sunset in the late afternoon, the fields from orbit
// at night), then the photos crossfade every few seconds, each with its own gentle pan and zoom.
const SLIDES = [
  // Village Bangladesh first, the strongest wide scenes leading: the cart, the harvest, the bridge, the boat; then the
  // close-ups and the farmer's own photos, ending on new seedlings. Wide scenes and close-ups alternate so no two
  // neighbouring photos look alike.
  // `screen`: sized to the first screen instead of the whole (much taller) hero, so what matters in the lower half of
  // the photo sits above the weather card rather than under it.
  { name: 'bullockCart', screen: true, bn: 'গরুর গাড়িতে ধান নিয়ে বাড়ি ফেরা', en: 'Taking the paddy home by bullock cart', from: 'scale(1.05) translate3d(-1%, 0, 0)', to: 'scale(1.01) translate3d(1%, .5%, 0)' },
  { name: 'goldenPaddy', screen: true, bn: 'পেকে ওঠা সোনালি ধান, কাটার অপেক্ষায়', en: 'Golden paddy ripening, nearly ready to cut', from: 'scale(1.02) translate3d(1%, .5%, 0)', to: 'scale(1.06) translate3d(-1.5%, -1%, 0)' },
  { name: 'dhamraiBridge', screen: true, bn: 'ধামরাইয়ে বালিয়া-চৌহাট সেতু', en: 'Balia–Chauhat bridge, Dhamrai', from: 'scale(1.02) translate3d(-1%, .5%, 0)', to: 'scale(1.06) translate3d(1.5%, -1%, 0)' },
  { name: 'guavaBoat', screen: true, bn: 'নৌকাভরা পেয়ারা, বরিশাল অঞ্চলের খালে', en: 'A boat full of guavas on a Barishal canal', from: 'scale(1.01) translate3d(0, .5%, 0)', to: 'scale(1.05) translate3d(-1.5%, -.5%, 0)' },
  { name: 'rajshahiMango', screen: true, bn: 'রাজশাহীর বিখ্যাত ও সুস্বাদু আম', en: 'Rajshahi’s famous, delicious mangoes', from: 'scale(1.06) translate3d(-1%, -.5%, 0)', to: 'scale(1.02) translate3d(1%, .5%, 0)' },
  { name: 'seedlings', bn: 'নতুন চারা, নতুন মৌসুম', en: 'New seedlings, a new season', from: 'scale(1.07) translate3d(1%, 1.5%, 0)', to: 'scale(1.02) translate3d(-1%, 0, 0)' },
  // Bangladesh beyond the two upazilas: the water that farming runs on. (Six photos were dropped on 3 Dec 2026: the dark,
  // orange-cast village-sky and sunset-fields, the blurry mantis close-up, and three hill and waterfall scenes with no
  // farming in them.)
  { name: 'teestaBarrage', screen: true, bn: 'তিস্তা ব্যারেজ, ডালিয়া, লালমনিরহাট', en: 'Teesta Barrage, Dalia, Lalmonirhat', from: 'scale(1.02) translate3d(1%, 0, 0)', to: 'scale(1.05) translate3d(-1.5%, -.5%, 0)' },
  { name: 'wetlandBoardwalk', screen: true, bn: 'বিলের ওপর আঁকাবাঁকা কাঠের সাঁকো', en: 'A zigzag walkway over the wetland', from: 'scale(1.02) translate3d(0, 0, 0)', to: 'scale(1.06) translate3d(1%, -1%, 0)' },
  // From above: the plots, then the whole patchwork as the satellite sees it.
  { name: 'landParcels', bn: 'আকাশ থেকে আপনার জমি', en: 'Your plots from above', from: 'scale(1.02) translate3d(1.5%, 0, 0)', to: 'scale(1.07) translate3d(-1.5%, -1%, 0)' },
  { name: 'satellite', bn: 'উপগ্রহের চোখে মাঠ', en: 'The fields from orbit', from: 'scale(1.02) rotate(-.6deg)', to: 'scale(1.06) rotate(.6deg) translate3d(-1%, -1%, 0)' },
];
// The photos fall into three chapters; the pill shows which one is on and how far through it the slideshow is.
const CHAPTERS = [
  { from: 'bullockCart', bn: 'আমাদের মাঠ', en: 'Our fields' },
  { from: 'teestaBarrage', bn: 'বাংলাদেশের নানা প্রান্ত', en: 'Across Bangladesh' },
  { from: 'landParcels', bn: 'আকাশ থেকে', en: 'From above' },
].map((c, k, all) => {
  const start = SLIDES.findIndex((sl) => sl.name === c.from);
  const end = k + 1 < all.length ? SLIDES.findIndex((sl) => sl.name === all[k + 1].from) : SLIDES.length;
  return { ...c, start, count: end - start };
});
const chapterOf = (i) => CHAPTERS.findLast((c) => i >= c.start);
const SLIDE_MS = 7000;
const dhakaHour = () => +new Intl.DateTimeFormat('en-US', { hour: 'numeric', hour12: false, timeZone: 'Asia/Dhaka' }).format(new Date()) % 24;
const slideForNow = () => {
  const h = dhakaHour();
  const name = h >= 4 && h < 8 ? 'seedlings' : h >= 8 && h < 15 ? 'bullockCart' : h >= 15 && h < 19 ? 'goldenPaddy' : 'satellite';
  return Math.max(0, SLIDES.findIndex((sl) => sl.name === name));
};

function useHeroGallery() {
  const reduce = typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const [g, setG] = useState(() => { const i = slideForNow(); return { i, prev: null, dir: 1, loaded: false }; });
  // dir: which way the caption slides in (1 = from the right, as when moving forward; -1 = from the left).
  const go = (i, dir) => setG((p) => (i === p.i ? p : { ...p, i, prev: p.i, dir: dir ?? (i > p.i ? 1 : -1) }));
  const step = (d) => setG((p) => { const i = (p.i + d + SLIDES.length) % SLIDES.length; return { ...p, i, prev: p.i, dir: d, loaded: true }; });
  // Load the other photos only once the first one is on screen.
  useEffect(() => { const t = setTimeout(() => setG((p) => ({ ...p, loaded: true })), 1800); return () => clearTimeout(t); }, []);
  useEffect(() => {
    if (reduce || !g.loaded || g.paused) return undefined;
    const t = setTimeout(() => { if (document.visibilityState === 'visible') go((g.i + 1) % SLIDES.length); else setG((p) => ({ ...p })); }, SLIDE_MS);
    return () => clearTimeout(t);
  }, [g, reduce]); // eslint-disable-line react-hooks/exhaustive-deps
  const toggle = () => setG((p) => ({ ...p, paused: !p.paused, loaded: true }));
  return { ...g, go, step, toggle, reduce };
}

// On a touch screen the hero photos change with a sideways swipe (a mostly vertical drag still scrolls the page).
function swipe(gallery) {
  let x0 = null, y0 = null;
  return {
    onTouchStart: (e) => { const t = e.touches[0]; x0 = t.clientX; y0 = t.clientY; },
    onTouchEnd: (e) => {
      if (x0 == null) return;
      const t = e.changedTouches[0], dx = t.clientX - x0, dy = t.clientY - y0;
      x0 = null;
      if (Math.abs(dx) > 50 && Math.abs(dx) > 1.5 * Math.abs(dy) && !e.target.closest('a, button, input, textarea, select')) gallery.step(dx < 0 ? 1 : -1);
    },
  };
}

// The river's sound, off until asked for: louder while a photo with water is on, quieter over the others.
function RiverSoundToggle({ water }) {
  const { T } = useStore();
  const [on, setOn] = useState(false);
  useEffect(() => () => closeRiver(), []);
  useEffect(() => { if (on) setRiverLevel(water ? 1 : 0.35); }, [on, water]);
  if (!riverSoundSupported()) return null;
  const toggle = async () => {
    if (on) { stopRiver(); setOn(false); return; }
    if (await startRiver()) setOn(true);
  };
  const Icon = on ? Volume2 : VolumeX;
  return (
    <button type="button" onClick={toggle} aria-pressed={on} title={T('নদীর হালকা শব্দ', 'Soft river sound')}
      className={`glass-pill inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[12px] font-semibold transition-colors ${on ? 'text-primary-800' : 'text-muted hover:text-primary-800'}`}>
      <Icon size={14} className={on ? 'text-sky-600' : ''} />{on ? T('নদীর শব্দ চলছে', 'River sound on') : T('নদীর শব্দ', 'River sound')}
    </button>
  );
}

function HeroBackdrop({ gallery }) {
  const layer = useRef(null);
  useEffect(() => {
    if (gallery.reduce) return undefined;
    // Follows the smoothed scroll, so the photo glides in the same frame as the page.
    return onScroll((y0) => {
      const y = Math.min(y0, 900);
      if (layer.current) layer.current.style.transform = `translate3d(0, ${(y * 0.28).toFixed(1)}px, 0) scale(${(1 + y * 0.00005).toFixed(4)})`;
    });
  }, [gallery.reduce]);
  return (
    <div className="absolute inset-0 -z-10 overflow-hidden bg-[#dfe8da]">
      <div ref={layer} className="absolute inset-0 will-change-transform" style={{ contain: 'paint' }}>
        {SLIDES.map((sl, k) => {
          // Only the photo on show, the one fading out and the next one (loading quietly, unseen) are mounted, so the
          // browser holds three decoded photos instead of every one.
          const on = k === gallery.i, fading = k === gallery.prev, next = gallery.loaded && k === (gallery.i + 1) % SLIDES.length;
          if (!on && !fading && !next) return null;
          return (
            <div key={sl.name} className={`hero-slide absolute inset-0 ${on ? 'is-on' : ''}`} style={{ zIndex: on ? 2 : fading ? 1 : 0 }}>
              <div className={`absolute ${sl.screen ? 'inset-x-0 top-0 h-[100svh] min-h-[620px] [mask-image:linear-gradient(to_bottom,#000_78%,transparent)]' : 'inset-0'} ${on || fading ? 'kenburns' : ''}`} style={{ '--kb-from': sl.from, '--kb-to': sl.to }}>
                <Photo name={sl.name} fill priority={k === gallery.i && !gallery.loaded} sizes="100vw" />
                {(on || fading) && hasWater(sl.name) && <RiverWater name={sl.name} />}
              </div>
            </div>
          );
        })}
      </div>
      <AgroAtmosphereCanvas />
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_78%_12%,rgba(255,206,120,.16),rgba(255,206,120,0)_55%)]" />
      <div className="absolute inset-0 bg-[linear-gradient(180deg,rgba(243,246,240,.60)_0%,rgba(243,246,240,.42)_58%,rgba(243,246,240,.18)_100%)] sm:hidden" />
      <div className="absolute inset-0 hidden bg-[linear-gradient(90deg,rgba(243,246,240,.48)_0%,rgba(243,246,240,.34)_34%,rgba(243,246,240,.08)_58%,rgba(243,246,240,0)_72%)] sm:block" />
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,rgba(0,0,0,0)_55%,rgba(13,38,20,.18)_100%)]" />
      <div className="absolute inset-x-0 bottom-0 h-32 bg-gradient-to-t from-canvas via-canvas/40 to-transparent" />
    </div>
  );
}

// Glass pill under the hero buttons: back and forward arrows, the photo's name (sliding in from the side it came
// from) and one bar per photo; the current bar fills while it shows. Left and right arrow keys work on the pill too.
function HeroGalleryPill({ gallery }) {
  const { s, L, T } = useStore();
  const arrow = 'group/arrow grid h-11 w-11 shrink-0 place-items-center rounded-full text-ink/60 transition duration-300 hover:bg-white/80 hover:text-primary-800 hover:shadow-[0_2px_8px_-2px_rgba(13,38,20,.25)] active:scale-[.86] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-400';
  const onKey = (e) => {
    if (e.key === 'ArrowLeft') { e.preventDefault(); gallery.step(-1); }
    if (e.key === 'ArrowRight') { e.preventDefault(); gallery.step(1); }
  };
  const ch = chapterOf(gallery.i);
  const running = gallery.loaded && !gallery.paused && !gallery.reduce;
  return (
    <>
    <div className="glass-pill mt-8 flex max-w-full items-center gap-1 rounded-full py-1.5 pl-1.5 pr-1.5 sm:inline-flex" role="group" aria-label={T('ছবি বদলান', 'Change photo')} onKeyDown={onKey}>
      <button type="button" onClick={() => gallery.step(-1)} className={arrow} aria-label={T('আগের ছবি', 'Previous photo')}>
        <ChevronLeft size={16} strokeWidth={2.4} className="transition-transform duration-300 ease-[var(--ease-spring)] group-hover/arrow:-translate-x-0.5" />
      </button>
      {/* A fixed width, so the pill does not grow and shrink with each caption. */}
      <span className="relative min-w-0 flex-1 overflow-hidden px-1 sm:w-[18.5rem] sm:flex-none" aria-live="polite">
        <span className="flex items-center gap-1.5 text-[11.5px] font-semibold leading-4 text-primary-700">
          <span key={ch.from} className="caption-in truncate">{L(ch)}</span>
          <span className="shrink-0 tabular text-muted">· {num(gallery.i + 1, s.lang)}/{num(SLIDES.length, s.lang)}</span>
        </span>
        <span key={gallery.i} className={`${gallery.dir < 0 ? 'caption-in-prev' : 'caption-in-next'} block truncate text-[14px] font-semibold leading-5 text-ink/85`}>{L(SLIDES[gallery.i])}</span>
      </span>
      <button type="button" onClick={() => gallery.step(1)} className={arrow} aria-label={T('পরের ছবি', 'Next photo')}>
        <ChevronRight size={16} strokeWidth={2.4} className="transition-transform duration-300 ease-[var(--ease-spring)] group-hover/arrow:translate-x-0.5" />
      </button>
      {/* Four chapter bars instead of a dot per photo: each fills as the slideshow moves through it; a tap jumps to its first photo. */}
      <span className="mx-2 hidden h-7 w-px bg-ink/10 sm:block" aria-hidden="true" />
      <span className="hidden items-center gap-1 sm:flex">
        {CHAPTERS.map((c) => {
          const on = c === ch, done = gallery.i >= c.start + c.count;
          const fill = done ? 1 : on ? (gallery.i - c.start + 1) / c.count : 0;
          return (
            <button key={c.from} type="button" onClick={() => gallery.go(c.start)} aria-label={L(c)} aria-current={on} title={L(c)} className="group/seg -my-3 flex items-center py-3">
              <span className="relative block h-1.5 overflow-hidden rounded-full bg-ink/12 transition-colors group-hover/seg:bg-ink/20" style={{ width: `${10 + c.count * 3.2}px` }}>
                <span className={`absolute inset-0 origin-left rounded-full transition-transform duration-700 ease-[var(--ease-smooth)] ${on ? 'bg-primary-600' : 'bg-primary-600/45'}`} style={{ transform: `scaleX(${fill})` }} />
              </span>
            </button>
          );
        })}
      </span>
      {/* Pause and play; the ring around it counts down to the next photo. */}
      {!gallery.reduce && (
        <button type="button" onClick={gallery.toggle} className={`${arrow} relative ml-1`} aria-label={gallery.paused ? T('ছবি চালু করুন', 'Play the photos') : T('ছবি থামান', 'Pause the photos')} aria-pressed={!!gallery.paused}>
          <svg viewBox="0 0 36 36" className="absolute inset-0 -rotate-90" aria-hidden="true">
            <circle cx="18" cy="18" r="16" fill="none" stroke="currentColor" strokeOpacity=".12" strokeWidth="2" />
            {running && <circle key={gallery.i} cx="18" cy="18" r="16" fill="none" pathLength="100" strokeDasharray="100" strokeLinecap="round" strokeWidth="2" className="ring-count stroke-primary-600" style={{ '--slide-ms': `${SLIDE_MS}ms` }} />}
          </svg>
          {gallery.paused ? <Play size={13} strokeWidth={2.6} className="translate-x-px fill-current" /> : <Pause size={13} strokeWidth={2.6} className="fill-current" />}
        </button>
      )}
    </div>
    {/* No credit line under the photo (clean images, 14 Dec 2026): authors and licences are on /credits, linked in the footer. */}
    </>
  );
}
