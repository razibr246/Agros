import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  ChevronDown,
  Cpu,
  Database,
  Droplets,
  Globe,
  Languages,
  Layers,
  Mic,
  Radar,
  Satellite,
  ShieldCheck,
  Sparkles,
  Sprout,
  Waves,
  WifiOff,
} from 'lucide-react';
import { useStore } from '../../store';
import { num } from '../../engine/dates';
import { DATASETS } from '../../engine/provenance';

/**
 * BentoEcosystemFaq — Kaizenext-inspired 12-col Asymmetric Bento, Stack Chips,
 * Interactive FAQ Accordion, and .beam-border Dark Void Bottom CTA Band.
 */
export default function BentoEcosystemFaq() {
  const { s, T } = useStore();
  const lang = s.lang;
  const [openFaq, setOpenFaq] = useState(0);

  const realCount = DATASETS.filter((x) => x.kind !== 'DEMO' && x.id !== 'soiltest').length;

  const stackGroups = [
    {
      num: '01',
      title: T('উপগ্রহ ও জলবায়ু তথ্য', 'Earth Observation & Climate'),
      span: 'md:col-span-6',
      items: [
        { name: 'NASA POWER', brand: '#f2694a' },
        { name: 'GPM IMERG', brand: '#5fb3b0' },
        { name: 'MODIS NDVI', brand: '#4ddb99' },
        { name: 'SMAP & GRACE', brand: '#2dd4bf' },
        { name: 'SRTM 30m', brand: '#edc067' },
        { name: 'CMIP6', brand: '#4fa7a5' },
        { name: 'HLS GIBS', brand: '#f6c445' },
      ],
    },
    {
      num: '02',
      title: T('মাটি, নদী ও কৃষিবিজ্ঞান', 'Soil, Flood & Agronomy'),
      span: 'md:col-span-6',
      items: [
        { name: 'Sentinel-1 SAR', brand: '#4ddb99' },
        { name: 'Sentinel-2', brand: '#a3e635' },
        { name: 'GloFAS Flood', brand: '#f2694a' },
        { name: 'FAO-56 Balance', brand: '#38bdf8' },
        { name: 'ICBM Carbon', brand: '#edc067' },
        { name: 'SoilGrids 250m', brand: '#d99a73' },
        { name: 'SRDI & BRRI', brand: '#3edb9f' },
      ],
    },
    {
      num: '03',
      title: T('এআই, ভিশন ও বাংলা ভয়েস', 'AI, Vision & Bangla Voice'),
      span: 'md:col-span-7',
      items: [
        { name: 'Chakra Agent', brand: '#4ddb99' },
        { name: 'Gemini Models', brand: '#5fb3b0' },
        { name: 'BM25 + RAG Citations', brand: '#4fa7a5' },
        { name: 'Crop Doctor Vision', brand: '#f2694a' },
        { name: 'Bangla Voice Brain', brand: '#edc067' },
        { name: 'Bangla SMS Split (70/part)', brand: '#f6c445' },
        { name: 'SHA-256 Call Seal', brand: '#2dd4bf' },
      ],
    },
    {
      num: '04',
      title: T('অফলাইন ও মানচিত্র প্ল্যাটফর্ম', 'Platform, Maps & 3D'),
      span: 'md:col-span-5',
      items: [
        { name: 'React 19 + Vite', brand: '#5fb3b0' },
        { name: 'Leaflet & MapLibre', brand: '#4ddb99' },
        { name: 'Three.js + WebXR', brand: '#4fa7a5' },
        { name: 'Offline Service Worker', brand: '#edc067' },
        { name: 'WGS84 Geodesic Parcels', brand: '#f2694a' },
      ],
    },
  ];

  const faqs = [
    {
      q: T('Agros কীভাবে ফসল ও সেচের পরামর্শ দেয়?', 'How does Agros decide what to plant and when to water?'),
      a: T(
        'Agros আপনার জমির পিন থেকে ২৫ বছরের নাসা POWER আবহাওয়া, SoilGrids মাটি, FAO-56 পানির হিসাব এবং বাজারের দাম পড়ার ঝুঁকি মিলিয়ে ৫টি রবি ফসল ও ৩টি লাগানোর তারিখ পরীক্ষা করে — সব হিসাব আপনার ব্রাউজারেই চলে এবং প্রতিটি সংখ্যার পাশে তার উৎস লেখা থাকে।',
        'From your field pin, Agros replays five Rabi crops at three sowing dates across 25 years of NASA POWER weather, overlays SoilGrids soil and FAO-56 root-zone water balance, and checks union glut risk — all computed locally with provenance tags on every number.'
      ),
    },
    {
      q: T('গ্রামে ইন্টারনেট না থাকলে কি কাজ করবে?', 'Does it work in villages when mobile internet drops?'),
      a: T(
        'হ্যাঁ। Agros একটি অফলাইন-সক্ষম PWA: সার্ভিস ওয়ার্কার রুট ও জলবায়ু ডেটা সংরক্ষণ করে এবং সর্বশেষ দেখা আবহাওয়া ও নদী পূর্বাভাস "Saved copy" ব্যাজসহ অফলাইনেও দেখায়। এছাড়া বাটন ফোনের জন্য বাংলা বার্তা ৭০ অক্ষরের ভাগে পাঠানোর (ইংরেজি ১৬০) এসএমএস মোড রয়েছে।',
        'Yes. Agros ships with an offline service worker, keeps a local saved copy of live weather and GloFAS river forecasts (badged "Saved copy"), and has an SMS mode for basic phones that splits Bangla messages into 70-character parts (160 for English).'
      ),
    },
    {
      q: T('কোন তথ্য আসল আর কোনটা নমুনা — তা বোঝা যায় কীভাবে?', 'How do I know which numbers are real vs. sample demo data?'),
      a: T(
        'প্রতিটি ফলাফলের পাশে SAT, STATION, MODEL, RECORD, RULE, AI বা DEMO ব্যাজ থাকে। আবহাওয়া, রাডার, মাটি, নদীর প্রবাহ, দাম ও জাতীয় ফলন আসল; আর দেখানোর জন্য বানানো কৃষক ও অনুরোধগুলো স্পষ্টভাবে DEMO হিসেবে চিহ্নিত।',
        'Every figure carries a provenance tag: SAT, STATION, MODEL, RECORD, RULE, AI, or DEMO. Climate, radar, river discharge, soil estimates, prices, and yields are real; demo farmers and sample requests are always marked DEMO.'
      ),
    },
    {
      q: T('উপজেলা কৃষি কর্মকর্তা কীভাবে যুক্ত থাকেন?', 'How does the upazila agriculture officer stay in the loop?'),
      a: T(
        'কোনো কিছু অফিসের নামে পাঠানোর আগে সবসময় কর্মকর্তার অনুমোদন লাগে। কর্মকর্তা এলাকার সতর্কতা, মানচিত্র, রিস্ক র‍্যাংকিং, কল নোট (সম্মতি ও SHA-256 সিলসহ) এবং রোপণ রাডার এক পাতায় দেখতে পান।',
        'Nothing is ever sent in the office’s name without explicit officer approval. Officers see prioritized farmer requests, area clusters, Ropon Radar onset delays, and consent-sealed call notes in one command view.'
      ),
    },
    {
      q: T('চক্র এজেন্টের উত্তর কি নির্ভরযোগ্য?', 'Can Chakra Agent invent agronomy advice or numbers?'),
      a: T(
        'চক্র এজেন্ট কেবল অ্যাপের হিসাব এবং BRRI, FAO-56 ও IRRI-র উদ্ধৃত প্যাসেজ থেকে উত্তর দেয়। replyCheck.js প্রতিটি উত্তর যাচাই করে; অজানা উদ্ধৃতি বা নিজস্ব ডোজ বানালে তা বাতিল করে সংশোধন করে।',
        'No. Chakra Agent is grounded in your field’s live numbers plus cited passages from BRRI, FAO-56, and IRRI. Every reply passes replyCheck.js verification (blocking ungrounded citations or invented doses).'
      ),
    },
  ];

  return (
    <>
      {/* 12-Column Asymmetric Dark Void Bento Grid (from kaizenext.com #why-us) */}
      <section id="why-agros" data-dark-band="true" className="section-ghost relative isolate overflow-hidden bg-void-900 py-20 text-white sm:py-24">
        <div className="bg-grid-fade pointer-events-none absolute inset-0" aria-hidden="true" />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-32 right-0 h-[520px] w-[520px] rounded-full blur-3xl"
          style={{ background: 'radial-gradient(circle, rgba(77,219,153,.14), rgba(242,105,74,.08) 50%, transparent 72%)' }}
        />
        <span className="ghost-word is-dark" aria-hidden="true">ARCHITECTURE</span>

        <div className="page-shell relative z-10">
          <div data-reveal className="mx-auto max-w-3xl text-center">
            <p data-eyebrow className="inline-flex items-center gap-2 rounded-full border border-coral-400/35 bg-coral-400/10 px-3.5 py-1.5 font-mono text-[11.5px] font-semibold uppercase tracking-[0.14em] text-coral-300 backdrop-blur-md">
              <span className="h-2 w-2 rounded-full bg-coral-400 animate-pulse shadow-[0_0_12px_rgba(242,105,74,.8)]" />
              {T('কেন Agros আলাদা', 'WHY AGROS STANDS APART')}
            </p>
            <h2 className="ag-chrome mt-4 text-[34px] font-extrabold tracking-tight sm:text-[48px]">
              {T('মাঠ থেকে মহাকাশ, ', 'From field soil to orbit, ')}
              <span className="ag-coral-accent">{T('সততার সঙ্গে তৈরি।', 'built honestly.')}</span>
            </h2>
            <p className="mt-3 text-[16.5px] leading-8 text-[#9bafa6]">
              {T(
                'প্রতিটি সংখ্যা তার উৎস বলে, প্রতিটি এআই উত্তর যাচাই হয়, এবং মানুষ সবসময় চূড়ান্ত সিদ্ধান্তে থাকেন।',
                'Every number carries its provenance, every AI answer is checked against the app’s own numbers, and a human stays in the loop.'
              )}
            </p>
          </div>

          <div className="spotlight-grid mt-12 grid gap-4 md:grid-cols-12">
            {/* 01 · Tall Proof Card (6 cols × 2 rows) */}
            <div data-reveal className="panel-void panel-tile spotlight-card group rounded-[28px] p-6 sm:p-7 md:col-span-6 md:row-span-2 flex flex-col justify-between">
              <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(420px_circle_at_50%_0%,rgba(242,105,74,.14),transparent_60%)] opacity-60 transition-opacity duration-300 group-hover:opacity-100" />
              <div className="relative z-10">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-coral-400">
                    01 · {T('পরীক্ষিত ইঞ্জিন', 'TESTED ENGINE')}
                  </span>
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-mint-400/30 bg-mint-400/10 px-2.5 py-0.5 font-mono text-[10.5px] font-semibold text-mint-300">
                    <span className="h-1.5 w-1.5 rounded-full bg-mint-400" />
                    {T('টেস্টে পাস', 'TESTED')}
                  </span>
                </div>
                <h3 className="ag-chrome mt-3 text-[26px] font-bold leading-tight sm:text-[30px]">
                  {T('ব্রাউজারেই চলে সম্পূর্ণ কৃষি ও জলবায়ু হিসাব', 'Full agronomy & climate replay right in the browser')}
                </h3>
                <p className="mt-2.5 text-[15px] leading-7 text-[#9bafa6]">
                  {T(
                    '২৫ মৌসুমের আবহাওয়া, ১০ বছরের মাটির কার্বন (ICBM), FAO-56 পানি এবং ৭ জেলার আমন রাডার — কোনোটাই কালো বাক্স নয়।',
                    '25 seasons of weather replay, 10-year ICBM soil carbon, FAO-56 daily water balance, and 7-division Aman radar — zero black boxes.'
                  )}
                </p>
              </div>
              <div className="relative z-10 mt-6 grid gap-3 sm:grid-cols-2">
                <div className="rounded-2xl border border-white/10 bg-white/[.04] p-4">
                  <div className="flex items-center justify-between text-[12px]">
                    <span className="font-mono font-bold text-mint-400">FAO-56 + ICBM</span>
                    <span className="rounded-full bg-mint-400/15 px-2 py-0.5 font-mono text-[10px] text-mint-300">RULE</span>
                  </div>
                  <div className="mt-2 font-display text-[28px] font-bold tabular text-white">
                    {num(10, lang)} {T('বছর', 'yrs')}
                  </div>
                  <div className="text-[12px] text-[#9bafa6]">{T('ফসলচক্র ও মাটির কার্বন পূর্বাভাস', 'Rotation & soil carbon horizon')}</div>
                </div>
                <div className="rounded-2xl border border-white/10 bg-white/[.04] p-4">
                  <div className="flex items-center justify-between text-[12px]">
                    <span className="font-mono font-bold text-coral-400">NASA + SENTINEL</span>
                    <span className="rounded-full bg-coral-400/15 px-2 py-0.5 font-mono text-[10px] text-coral-300">SAT</span>
                  </div>
                  <div className="mt-2 font-display text-[28px] font-bold tabular text-white">
                    {num(realCount, lang)}+
                  </div>
                  <div className="text-[12px] text-[#9bafa6]">{T('আসল উপগ্রহ ও প্রাতিষ্ঠানিক উৎস', 'Real satellite & official datasets')}</div>
                </div>
              </div>
            </div>

            {/* 02 · NASA & Copernicus (3 cols) */}
            <div data-reveal style={{ '--d': '80ms' }} className="panel-void panel-tile spotlight-card group rounded-[28px] p-6 md:col-span-3">
              <div className="relative z-10">
                <span className="font-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-azure-400">
                  02 · {T('উপগ্রহ', 'ORBITAL')}
                </span>
                <div className="mt-3 grid h-11 w-11 place-items-center rounded-2xl bg-azure-400/15 text-azure-300 ring-1 ring-azure-400/30">
                  <Satellite size={22} />
                </div>
                <h3 className="mt-4 text-[20px] font-bold text-white">{T('নাসা ও কোপার্নিকাস', 'NASA & Copernicus')}</h3>
                <p className="mt-1.5 text-[14px] leading-6 text-[#9bafa6]">
                  {T('POWER, IMERG, MODIS, SRTM, SMAP, GRACE ও সেন্টিনেল-১/২।', 'POWER, IMERG, MODIS, SRTM, SMAP, GRACE & Sentinel-1/2.')}
                </p>
              </div>
            </div>

            {/* 03 · GloFAS River Flood (3 cols) */}
            <div data-reveal style={{ '--d': '140ms' }} className="panel-void panel-tile spotlight-card group rounded-[28px] bg-[linear-gradient(160deg,rgba(47,138,143,.15),rgba(14,26,22,.94))] p-6 md:col-span-3">
              <div className="relative z-10">
                <span className="font-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-quantum-300">
                  03 · {T('বন্যা সতর্কতা', 'FLOOD WATCH')}
                </span>
                <div className="mt-3 grid h-11 w-11 place-items-center rounded-2xl bg-quantum-500/20 text-quantum-300 ring-1 ring-quantum-400/30">
                  <Waves size={22} />
                </div>
                <div className="mt-3 font-display text-[30px] font-extrabold tabular text-white">1997+</div>
                <p className="mt-1 text-[14px] leading-6 text-[#9bafa6]">
                  {T('প্রতিটি উপজেলার নিজস্ব নদী কোষের ইতিহাসের সাথে গ্লোফাস তুলনা।', 'GloFAS river forecast checked against each upazila’s own history.')}
                </p>
              </div>
            </div>

            {/* 04 · Bangla-First Voice & SMS (6 cols) */}
            <div data-reveal style={{ '--d': '180ms' }} className="panel-void panel-tile spotlight-card group rounded-[28px] p-6 md:col-span-6">
              <div className="relative z-10 flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
                <div>
                  <span className="font-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-mint-400">
                    04 · {T('বাংলা-প্রথম', 'BANGLA-FIRST')}
                  </span>
                  <h3 className="mt-2 text-[21px] font-bold text-white">{T('কথা, এসএমএস ও ৩ডি খামার', 'Voice, SMS & 3D farm')}</h3>
                  <p className="mt-1 text-[14px] leading-6 text-[#9bafa6]">
                    {T('পড়তে না জানলেও চলবে: বাংলায় বলুন, বা বাটন ফোনে এসএমএস পান।', 'Accessible by voice in Bangla, offline SMS parts, and WebXR 3D games.')}
                  </p>
                  <div className="mt-3 flex flex-wrap gap-1.5">
                    {[T('বাংলা ভয়েস', 'Bangla Voice'), T('বাটন ফোনে SMS', 'Basic-phone SMS'), T('অফলাইন PWA', 'Offline PWA'), T('চক্র এজেন্ট', 'Chakra Agent')].map((pill) => (
                      <span key={pill} className="rounded-full border border-white/12 bg-white/[.05] px-2.5 py-0.5 font-mono text-[11px] font-medium text-mint-300">
                        {pill}
                      </span>
                    ))}
                  </div>
                </div>
                <div className="grid h-14 w-14 shrink-0 place-items-center rounded-2xl border border-mint-400/30 bg-mint-400/15 text-mint-300">
                  <Languages size={26} />
                </div>
              </div>
            </div>

            {/* 05 · Cited Knowledge Base (6 cols) */}
            <div data-reveal style={{ '--d': '220ms' }} className="panel-void panel-tile spotlight-card group rounded-[28px] p-6 md:col-span-6">
              <div className="relative z-10 flex items-center justify-between gap-4">
                <div>
                  <span className="font-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-paddy-300">
                    05 · {T('উদ্ধৃত জ্ঞানভাণ্ডার', 'CITED KNOWLEDGE')}
                  </span>
                  <h3 className="mt-2 text-[20px] font-bold text-white">{T('BRRI, FAO-56 ও IRRI পৃষ্ঠা উদ্ধৃতি', 'BRRI, FAO-56 & IRRI page citations')}</h3>
                  <p className="mt-1 text-[14px] leading-6 text-[#9bafa6]">
                    {T('চক্র এজেন্টের প্রতিটি উদ্ধৃতি উৎসের নিজের কথা খোলে, পৃষ্ঠা ও লিংকসহ।', 'Chakra citation chips open exact source passages with page & URL checks.')}
                  </p>
                </div>
                <div className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl border border-paddy-300/30 bg-paddy-300/12 text-paddy-300">
                  <ShieldCheck size={24} />
                </div>
              </div>
            </div>

            {/* 06 · Offline Resilience (6 cols) */}
            <div data-reveal style={{ '--d': '260ms' }} className="panel-void panel-tile spotlight-card group rounded-[28px] p-6 md:col-span-6">
              <div className="relative z-10 flex items-center justify-between gap-4">
                <div>
                  <span className="font-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-rose-300">
                    06 · {T('মাঠ পর্যায়ে টিকে থাকা', 'FIELD RESILIENCE')}
                  </span>
                  <h3 className="mt-2 text-[20px] font-bold text-white">{T('সংযোগ না থাকলেও কাজ চলে', 'Saved copies & local inference')}</h3>
                  <p className="mt-1 text-[14px] leading-6 text-[#9bafa6]">
                    {T('সার্ভিস ওয়ার্কার এবং সংরক্ষিত পূর্বাভাস দিয়ে দুর্বল নেটওয়ার্কেও সচল।', 'Cached routes, saved weather snapshots, and browser-native decision math.')}
                  </p>
                </div>
                <div className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl border border-rose-300/30 bg-rose-400/12 text-rose-300">
                  <WifiOff size={24} />
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Technology & Data Ecosystem Bento (from kaizenext.com #stack) */}
      <section id="ecosystem" className="section-ghost scroll-mt-20 py-20 sm:py-24">
        <span className="ghost-word" aria-hidden="true">ECOSYSTEM</span>
        <div className="page-shell relative z-10">
          <div data-reveal className="mx-auto max-w-2xl text-center">
            <p data-eyebrow className="font-mono-label inline-flex items-center gap-2 rounded-full border border-primary-300/60 bg-primary-50 px-3.5 py-1.5 text-primary-800">
              <Cpu size={14} className="text-coral-500" />
              {T('প্রযুক্তি ও তথ্যের স্তর', 'TECHNOLOGY & DATA STACK')}
            </p>
            <h2 className="mt-4 text-[32px] font-bold sm:text-[42px]">
              {T('যে প্রযুক্তি ও তথ্য নিয়ে ', 'The stack behind ')}
              <span className="em-accent ag-em-grad">{T('পুরো প্ল্যাটফর্ম।', 'every decision.')}</span>
            </h2>
          </div>

          <div className="spotlight-grid mt-10 grid gap-4 md:grid-cols-12">
            {stackGroups.map((grp, gi) => (
              <div
                key={grp.num}
                data-reveal
                style={{ '--d': `${gi * 80}ms` }}
                className={`panel-void panel-tile spotlight-card group rounded-[26px] p-6 ${grp.span}`}
              >
                <div className="relative z-10">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-mint-400">
                      {grp.num} · {grp.title}
                    </span>
                    <span className="font-mono text-[11px] text-white/45">{num(grp.items.length, lang)}</span>
                  </div>
                  <ul className="mt-4 flex flex-wrap gap-2">
                    {grp.items.map((chip) => (
                      <li
                        key={chip.name}
                        style={{ '--brand': chip.brand }}
                        className="group/chip inline-flex h-10 items-center gap-2 rounded-xl border border-white/10 bg-white/[.04] px-3 text-[13px] font-semibold text-white/85 transition-all duration-200 hover:-translate-y-0.5 hover:border-white/25 hover:bg-white/[.09] hover:text-white"
                      >
                        <span
                          className="h-2 w-2 rounded-full transition-all duration-200 group-hover/chip:scale-125"
                          style={{ backgroundColor: chip.brand, boxShadow: `0 0 10px ${chip.brand}` }}
                        />
                        <span>{chip.name}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Divider */}
      <div className="glow-line" aria-hidden="true">
        <span className="glow-line-badge"><Sparkles size={15} /></span>
      </div>

      {/* Interactive FAQ Accordion (from kaizenext.com #faq) */}
      <section id="faq" className="section-ghost scroll-mt-20 py-16 sm:py-20">
        <span className="ghost-word" aria-hidden="true">QUESTIONS</span>
        <div className="page-shell relative z-10 grid gap-10 lg:grid-cols-[.85fr_1.15fr] lg:gap-14">
          <div data-reveal>
            <p data-eyebrow className="font-mono-label inline-flex items-center gap-2 rounded-full border border-coral-400/30 bg-coral-400/10 px-3.5 py-1.5 text-coral-600">
              {T('সাধারণ জিজ্ঞাসা', 'FREQUENTLY ASKED')}
            </p>
            <h2 className="mt-4 text-[34px] font-bold leading-tight sm:text-[42px]">
              {T('প্রশ্ন, ', 'Questions, ')}
              <span className="em-accent ag-em-grad">{T('স্পষ্ট উত্তর।', 'answered.')}</span>
            </h2>
            <p className="mt-3 text-[16px] leading-7 text-muted">
              {T(
                'নাসার তথ্য, অফলাইন ব্যবহার, কৃষি কর্মকর্তার ভূমিকা এবং এআই যাচাই নিয়ে মূল প্রশ্নগুলোর উত্তর।',
                'How satellite data, offline caching, officer review, and verified citations work together.'
              )}
            </p>

            <div className="surface-card spotlight-card mt-6 rounded-[24px] p-5">
              <div className="flex items-center gap-2 font-mono text-[11px] font-semibold uppercase tracking-wider text-primary-700">
                <span className="h-2 w-2 rounded-full bg-mint-500 animate-pulse" />
                {T('এখনও প্রশ্ন আছে?', 'STILL HAVE QUESTIONS?')}
              </div>
              <p className="mt-2 text-[14.5px] leading-6 text-ink/85">
                {T(
                  'বাংলা বা ইংরেজিতে সরাসরি চক্র এজেন্টকে জিজ্ঞাসা করুন অথবা ভয়েস সহকারী চালু করুন।',
                  'Ask Chakra Agent directly in Bangla or English, or try the voice assistant.'
                )}
              </p>
              <div className="mt-4 flex flex-wrap gap-2.5">
                <Link
                  to="/farmer"
                  state={{ chakra: true }}
                  className="btn-gloss kx-shine group inline-flex items-center gap-2 rounded-full px-4 py-2.5 text-[14px] font-semibold text-white"
                >
                  <Sparkles size={15} />
                  {T('চক্র এজেন্ট খুলুন', 'Ask Chakra Agent')}
                  <ArrowRight size={14} className="-rotate-45 transition-transform duration-300 group-hover:rotate-0" />
                </Link>
                <Link
                  to="/farmer/voice"
                  className="glass-pill inline-flex items-center gap-1.5 rounded-full px-4 py-2.5 text-[14px] font-semibold text-ink"
                >
                  <Mic size={15} className="text-primary-700" />
                  {T('কথা বলুন', 'Try voice')}
                </Link>
              </div>
            </div>
          </div>

          <div data-reveal style={{ '--d': '100ms' }} className="space-y-3">
            {faqs.map((item, idx) => {
              const isOpen = openFaq === idx;
              return (
                <div
                  key={item.q}
                  className={`surface-card rounded-[22px] transition-all duration-300 ${isOpen ? 'border-primary-300 shadow-[0_18px_40px_-20px_rgba(36,90,40,.28)]' : ''}`}
                >
                  <button
                    type="button"
                    onClick={() => setOpenFaq(isOpen ? -1 : idx)}
                    aria-expanded={isOpen}
                    className="flex w-full items-center justify-between gap-4 px-5 py-4 text-left cursor-pointer"
                  >
                    <span className="flex items-center gap-3 min-w-0">
                      <span className={`font-mono text-[12px] font-bold shrink-0 ${isOpen ? 'text-coral-500' : 'text-primary-700'}`}>
                        {String(idx + 1).padStart(2, '0')}
                      </span>
                      <span className="text-[16px] font-bold text-ink">{item.q}</span>
                    </span>
                    <ChevronDown
                      size={18}
                      className={`shrink-0 text-muted transition-transform duration-300 ${isOpen ? 'rotate-180 text-coral-500' : ''}`}
                    />
                  </button>
                  <div className={`grid transition-[grid-template-rows,opacity] duration-300 ease-[var(--ag-ease)] ${isOpen ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0'}`}>
                    <div className="overflow-hidden">
                      <p className="px-5 pb-5 pl-12 text-[14.5px] leading-7 text-muted">
                        {item.a}
                      </p>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Dark Emerald-Void Bottom CTA Band with .beam-border & curved horizon (from kaizenext.com) */}
      <section id="cta-band" data-dark-band="true" className="py-12 sm:py-16">
        <div className="page-shell">
          <div className="panel-void beam-border relative overflow-hidden rounded-[34px] p-7 sm:p-11 lg:p-14">
            <div className="bg-grid-fade pointer-events-none absolute inset-0" aria-hidden="true" />
            {/* Ambient coral + mint glows */}
            <div aria-hidden="true" className="pointer-events-none absolute -top-24 left-1/4 h-72 w-72 rounded-full bg-coral-500/18 blur-[95px]" />
            <div aria-hidden="true" className="pointer-events-none absolute -bottom-24 right-1/4 h-72 w-72 rounded-full bg-mint-400/14 blur-[100px]" />
            {/* Curved horizon arc */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute left-1/2 top-[82%] h-[1100px] w-[1100px] -translate-x-1/2 rounded-full border-t border-coral-400/45 shadow-[0_-20px_70px_rgba(242,105,74,.25)]"
            />

            <div className="relative z-10 grid items-center gap-8 lg:grid-cols-[1.15fr_.85fr]">
              <div>
                <p className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/[.06] px-3 py-1 font-mono text-[11px] font-semibold uppercase tracking-wider text-mint-300">
                  <span className="h-1.5 w-1.5 rounded-full bg-mint-400" />
                  {T('শুরু করতে প্রস্তুত', 'READY FOR THE FIELD')}
                </p>
                <h2 className="ag-chrome mt-4 text-[34px] font-extrabold leading-[1.06] tracking-tight sm:text-[48px]">
                  {T('আপনার জমির ', 'Explore your field’s ')}
                  <span className="ag-coral-accent">{T('সঠিক মৌসুম।', 'next season.')}</span>
                </h2>
                <p className="mt-3 max-w-xl text-[16px] leading-7 text-[#9bafa6]">
                  {T(
                    'একটি পিন বসিয়ে এখনই দেখুন এই মৌসুমে কোন ফসল, কোন তারিখে এবং কতটুকু সেচে আপনার জমি সবচেয়ে নিরাপদ ও লাভজনক।',
                    'Drop a pin to see which crop, planting date, and irrigation schedule gives your field the highest resilience.'
                  )}
                </p>
                <div className="mt-6 flex flex-wrap gap-3">
                  <Link
                    to="/farmer/plan"
                    className="btn-coral kx-shine group inline-flex h-12 items-center gap-2 rounded-full px-6 text-[15px]"
                  >
                    <Sprout size={18} />
                    <span>{T('মৌসুম পরিকল্পনা খুলুন', 'Open season planner')}</span>
                    <ArrowRight size={16} className="-rotate-45 transition-transform duration-300 group-hover:rotate-0" />
                  </Link>
                  <Link
                    to="/officer"
                    className="inline-flex h-12 items-center gap-2 rounded-full border border-white/20 bg-white/[.07] px-6 text-[15px] font-semibold text-white backdrop-blur-md transition hover:bg-white/[.14]"
                  >
                    <ShieldCheck size={17} className="text-mint-400" />
                    {T('কৃষি কর্মকর্তার পাতা', 'Officer dashboard')}
                  </Link>
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-1">
                <Link to="/farmer" className="group flex items-center justify-between gap-3 rounded-2xl border border-white/12 bg-white/[.05] p-4 transition hover:border-mint-400/45 hover:bg-white/[.09]">
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-mint-400/15 text-mint-300">
                      <Droplets size={19} />
                    </span>
                    <div className="min-w-0">
                      <div className="text-[15px] font-bold text-white">{T('কৃষক পোর্টাল', 'Farmer Suite')}</div>
                      <div className="truncate text-[12.5px] text-[#9bafa6]">{T('সহজ ও উন্নত দুই মোড', 'Simple & Advanced modes')}</div>
                    </div>
                  </div>
                  <ArrowRight size={16} className="-rotate-45 text-mint-400 transition-transform duration-300 group-hover:rotate-0" />
                </Link>
                <Link to="/officer/radar" className="group flex items-center justify-between gap-3 rounded-2xl border border-white/12 bg-white/[.05] p-4 transition hover:border-coral-400/45 hover:bg-white/[.09]">
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-coral-400/15 text-coral-300">
                      <Radar size={19} />
                    </span>
                    <div className="min-w-0">
                      <div className="text-[15px] font-bold text-white">{T('রোপণ রাডার', 'Ropon Radar')}</div>
                      <div className="truncate text-[12.5px] text-[#9bafa6]">{T('৭ বিভাগের সেন্টিনেল-১ মানচিত্র', '7-division Sentinel-1 radar')}</div>
                    </div>
                  </div>
                  <ArrowRight size={16} className="-rotate-45 text-coral-400 transition-transform duration-300 group-hover:rotate-0" />
                </Link>
              </div>
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
