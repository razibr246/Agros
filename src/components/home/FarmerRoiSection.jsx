import { useMemo, useState } from 'react';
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
                  className="mt-2 w-full accent-primary-600"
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
                  className="mt-2 w-full accent-primary-600"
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
                  className="mt-2 w-full accent-primary-600"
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
                    className="mt-2 w-full accent-primary-600"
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
                    className="mt-2 w-full accent-primary-600"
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
                  className="mt-2 w-full accent-primary-600"
                />
              </label>
            </div>
          </Card>

          {/* ROI Output Panel */}
          <Card className="p-5 sm:p-7 flex flex-col justify-between bg-[#0f291c] text-white border-emerald-900/60">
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
                    ৳{num(roi.summary.totalPotentialBenefitBdt, lang)}
                  </div>
                  <div className="text-[11.5px] text-white/65">
                    ৳{num(roi.summary.netBenefitPerAcreBdt, lang)} / {T('একর', 'acre')}
                  </div>
                </div>
                <div className="rounded-2xl border border-white/15 bg-white/[.06] p-4">
                  <div className="text-[12px] text-white/70">{T('AWD সেচ খরচ সাশ্রয়', 'AWD Irrigation Savings')}</div>
                  <div className="font-display mt-1 text-[28px] font-bold text-emerald-300 tabular">
                    ৳{num(roi.awd.savingsBdt, lang)}
                  </div>
                  <div className="text-[11.5px] text-white/65">
                    {num(roi.awd.pctReduction, lang)}% {T('সাশ্রয়', 'reduction')}
                    {roi.awd.dieselLitresSaved > 0 ? ` · ${num(roi.awd.dieselLitresSaved, lang)} L` : ''}
                  </div>
                </div>
              </div>

              <div className="mt-4 rounded-2xl border border-white/10 bg-white/[.04] p-4 text-[13px] space-y-2">
                <div className="flex justify-between">
                  <span className="text-white/75">{T('AWD ছাড়া সেচ খরচ', 'Cost without AWD')}</span>
                  <span className="font-bold tabular">৳{num(roi.awd.conventionalCostBdt, lang)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-white/75">{T('AWD সহ সেচ খরচ', 'Cost with AWD')}</span>
                  <span className="font-bold tabular text-emerald-300">৳{num(roi.awd.awdCostBdt, lang)}</span>
                </div>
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
                  <span className="font-bold tabular text-paddy-200">+৳{num(roi.sowing.potentialSavedRevenueBdt, lang)}</span>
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
          </Card>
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
      </div>
    </section>
  );
}
