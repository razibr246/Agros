import { Link } from 'react-router-dom';
import {
  FileText, ArrowRight, ShieldCheck, Cpu, Search, ScanEye,
  Smartphone, Printer, CheckCircle2, AlertTriangle, Radio, Database,
} from 'lucide-react';
import { useStore } from '../../store';
import { num } from '../../engine/dates';
import { Card, Tags, Note } from '../../components/ui';
import retrievalEval from '../../data/models/colab/retrieval_colab_results.json';
import cropDiseaseEval from '../../data/models/colab/crop_disease_results.json';
import riceFtEval from '../../data/models/colab/rice_ft_results.json';
import measuredEval from '../../../docs/evidence/measured.json';
import mobileEval from '../../../docs/evidence/mobile.json';
import testSnapshot from '../../../docs/evidence/tests.json';

export default function Whitepaper() {
  const { s, T } = useStore();
  const lang = s.lang;

  const bm25 = retrievalEval.results.BM25;
  const banana = cropDiseaseEval.crops.banana;
  const cauliflower = cropDiseaseEval.crops.cauliflower;
  const riceCv = riceFtEval.pooledCv;
  const offlineAns = measuredEval.answers.offline;
  const mobilePages = mobileEval.pages || [];
  const mobileNoOverflow = mobilePages.filter((p) => !p.overflow).length;

  const architecture = [
    {
      step: '01',
      icon: Cpu,
      title: T('নির্ণায়ক পদার্থবিজ্ঞান স্তর', 'Deterministic Physics Layer'),
      detail: T(
        'FAO-56 মূল-অঞ্চল পানির ভারসাম্য, ICBM ১০-বছরের মাটির কার্বন, GDD ফসল পাকার দিন, GloFAS নদীর বন্যা ও সেন্টিনেল-১ আমন রাডার ব্রাউজারেই হিসাব হয়।',
        'FAO-56 root-zone water balance, ICBM 10-year soil carbon, GDD harvest timing, GloFAS flood anomaly & Sentinel-1 Aman radar run deterministically in-browser.',
      ),
    },
    {
      step: '02',
      icon: Search,
      title: T('RAG ও BRRI/BARC গ্রাউন্ডিং', 'RAG & BRRI/BARC Grounding'),
      detail: T(
        '১৯৪টি যাচাইকৃত উদ্ধৃতির ওপর BM25 শব্দ-ভিত্তিক খোঁজ ([cite:*] যাচাইসহ), কোনো কাল্পনিক সূত্র গ্রহণযোগ্য নয়।',
        'BM25 retrieval over 194 cited BRRI/BARC passages with strict [cite:*] verification (C1_UNKNOWN_CITATION rejects unretrieved IDs).',
      ),
    },
    {
      step: '03',
      icon: FileText,
      title: T('চক্র এআই অনুবাদ ও অফলাইন ব্রেন', 'Chakra AI Translation & Offline Brain'),
      detail: T(
        'অনলাইনে Gemini 4 এবং অফলাইনে voice/brain.js একই ইঞ্জিন সংখ্যাকে বাংলা/বাংলিশ ও ৫টি আঞ্চলিক উপভাষায় ব্যাখ্যা করে।',
        'Gemini 4 (online) or deterministic voice/brain.js (offline) translates verified engine numbers into Bangla, Banglish & 5 regional dialects.',
      ),
    },
    {
      step: '04',
      icon: ShieldCheck,
      title: T('Red-Line ও EU AI Act Art. 50 গেট', 'Red-Line & EU AI Act Art. 50 Gate'),
      detail: T(
        'নিষিদ্ধ কীটনাশক ও PPE/PHI বিহীন ডোজ ব্লক, replyCheck সংখ্যাজাচাই এবং অনিশ্চিত ছবিতে কনফর্মাল অ্যাবস্টেনশন (SAAO প্রেরণ)।',
        'Blocks banned pesticides & missing PPE/PHI, enforces replyCheck numerical grounding, and triggers conformal abstention (SAAO escalation) on low confidence.',
      ),
    },
  ];

  const layers = [
    {
      status: T('লাইভ (অনলাইন)', 'LIVE (when online)'),
      badgeCls: 'bg-emerald-100 text-emerald-900',
      items: T(
        'Open-Meteo ১৬-দিনের আবহাওয়া ও বৃষ্টি পূর্বাভাস, GloFAS নদীর স্তর, এবং Gemini 4 AI এন্ডপয়েন্ট (api/agent.js, api/doctor.js, api/transcribe.js)।',
        'Open-Meteo 16-day forecast, GloFAS river discharge forecast, and Gemini 4 AI endpoints (api/agent.js, api/doctor.js, api/transcribe.js).',
      ),
    },
    {
      status: T('ক্যাশড আসল ডেটা (অফলাইন-ফার্স্ট)', 'CACHED REAL DATA (offline-first)'),
      badgeCls: 'bg-sky-100 text-sky-900',
      items: T(
        'NASA POWER ২৫ মৌসুম (BMD স্টেশন সংশোধিত), Copernicus Sentinel-1 আমন রাডার, MODIS NDVI/LST, ISRIC SoilGrids, FAOSTAT ফলন, DAM দাম ও ১৯৪টি BRRI উদ্ধৃতি।',
        'NASA POWER 25 seasons (BMD-corrected), Copernicus Sentinel-1 Aman radar, MODIS NDVI/LST, ISRIC SoilGrids, FAOSTAT yields, DAM prices & 194 BRRI passages.',
      ),
    },
    {
      status: T('মডেলকৃত / সিমুলেটেড / বাকি', 'MODELED / SIMULATED / GAP'),
      badgeCls: 'bg-amber-100 text-amber-900',
      items: T(
        'নমুনা কৃষক ও ইউনিয়ন পরিকল্পনা, "April heat" ডেমো সুইচ, Verra dMRV ও প্যারামেট্রিক বিমা অনুমান (সার্টিফায়েড নয়), এবং লাইভ মাঠপর্যায়ের RCT (Not yet evaluated)।',
        'Sample farmer profiles & union demo plans, "April heat" toggle, Verra dMRV / parametric insurance projections (not yet certified), and live field RCTs (Not yet evaluated).',
      ),
    },
  ];

  return (
    <div className="page-shell space-y-10 pb-14 pt-[calc(var(--ag-bar-h,0px)+104px)] sm:pb-16 sm:pt-[calc(var(--ag-bar-h,0px)+116px)]">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-border pb-6">
        <div className="max-w-3xl">
          <div className="flex flex-wrap items-center gap-2">
            <span className="glass-pill font-mono-label inline-flex items-center gap-2 rounded-full px-3.5 py-1.5 text-primary-800">
              <FileText size={14} className="text-primary-600" />
              {T('প্রযুক্তি ও মূল্যায়ন সংক্ষিপ্তসার', 'TECHNICAL & EVAL BRIEF (WHITEPAPER)')}
            </span>
            <Tags list={['REAL', 'MODEL', 'RECORD']} />
          </div>
          <h1 className="mt-3 text-[30px] font-bold leading-tight sm:text-[42px] text-ink">
            {T('এগ্রস আর্কিটেকচার, ', 'Agros System Architecture & ')}
            <span className="em-accent ag-em-grad">{T('পরিমাপকৃত ইভাল', 'Measured Evals')}</span>
          </h1>
          <p className="mt-2.5 text-[15.5px] leading-7 text-muted">
            {T(
              'বাংলাদেশের ক্ষুদ্র কৃষক ও কৃষি কর্মকর্তাদের জন্য অফলাইন-ফার্স্ট সিদ্ধান্ত-সহায়ক অপারেটিং সিস্টেম: নির্ণায়ক পদার্থবিজ্ঞান থেকে নিরাপদ AI পর্যন্ত পূর্ণ স্বচ্ছতা।',
              'An offline-first agricultural decision-support OS for Bangladesh: full transparency from deterministic physics engines to calibrated abstention and real repo benchmarks.',
            )}
          </p>
        </div>
        <div className="flex flex-wrap gap-2 print:hidden">
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex min-h-[42px] items-center gap-2 rounded-full border border-border bg-white px-4 py-2 text-[13.5px] font-bold text-ink hover:bg-primary-50 cursor-pointer"
          >
            <Printer size={15} />
            {T('পিডিএফ / প্রিন্ট', 'Print / Save PDF')}
          </button>
          <Link
            to="/farmer"
            className="inline-flex min-h-[42px] items-center gap-2 rounded-full bg-primary-700 px-4 py-2 text-[13.5px] font-bold text-white hover:bg-primary-800"
          >
            {T('লাইভ অ্যাপ দেখুন', 'Open Live App')}
            <ArrowRight size={15} />
          </Link>
        </div>
      </div>

      {/* 1. System Architecture */}
      <section className="space-y-4">
        <h2 className="text-[22px] font-bold text-ink">
          {T('১. সিস্টেম আর্কিটেকচার (৪-স্তর বিশিষ্ট পাইপলাইন)', '1. System Architecture (4-Stage Pipeline)')}
        </h2>
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
          {architecture.map((a) => (
            <Card key={a.step} className="p-5 flex flex-col justify-between bg-white">
              <div>
                <div className="flex items-center justify-between">
                  <span className="font-mono text-[12px] font-bold text-primary-700">{a.step}</span>
                  <span className="grid h-9 w-9 place-items-center rounded-xl bg-primary-50 text-primary-700">
                    <a.icon size={18} />
                  </span>
                </div>
                <h3 className="mt-3 text-[16px] font-bold text-ink">{a.title}</h3>
                <p className="mt-1.5 text-[13px] leading-5 text-muted">{a.detail}</p>
              </div>
            </Card>
          ))}
        </div>
      </section>

      {/* 2. Quantitative Evals */}
      <section className="space-y-4">
        <h2 className="text-[22px] font-bold text-ink">
          {T('২. পরিমাপকৃত কোয়ান্টিটেটিভ ইভাল (রিপোজিটরি প্রমাণ)', '2. Quantitative Evals (Committed Artifacts)')}
        </h2>
        <div className="grid gap-4 sm:grid-cols-3">
          <Card className="p-5 bg-canvas/50 space-y-2">
            <div className="flex items-center justify-between">
              <span className="font-mono text-[11px] font-bold text-primary-800">CROP DOCTOR ABSTENTION</span>
              <ScanEye size={17} className="text-primary-700" />
            </div>
            <div className="font-display text-[28px] font-bold text-primary-900 tabular">
              {num(Math.round(cauliflower.whenSure.accuracy * 1000) / 10, lang)}%
            </div>
            <p className="text-[12.5px] leading-5 text-muted">
              {T(
                `৫-ফোল্ড CV (৯৫% লক্ষ্য): ফুলকপি ${num(Math.round(cauliflower.whenSure.accuracy * 1000) / 10, 'bn')}% (${num(Math.round(cauliflower.whenSure.share * 100), 'bn')}% কভারেজ), কলা ${num(Math.round(banana.whenSure.accuracy * 1000) / 10, 'bn')}%, ধান ConvNeXt ${num(Math.round(riceCv.whenSure.accuracy * 1000) / 10, 'bn')}%।`,
                `5-fold CV when-sure precision: Cauliflower ${Math.round(cauliflower.whenSure.accuracy * 1000) / 10}% (${Math.round(cauliflower.whenSure.share * 100)}% share), Banana ${Math.round(banana.whenSure.accuracy * 1000) / 10}%, Rice ConvNeXt ${Math.round(riceCv.whenSure.accuracy * 1000) / 10}%.`,
              )}
            </p>
          </Card>

          <Card className="p-5 bg-canvas/50 space-y-2">
            <div className="flex items-center justify-between">
              <span className="font-mono text-[11px] font-bold text-primary-800">RAG CITATION & SAFETY</span>
              <CheckCircle2 size={17} className="text-emerald-700" />
            </div>
            <div className="font-display text-[28px] font-bold text-primary-900 tabular">
              {num(Math.round(bm25.hit3 * 1000) / 10, lang)}% Hit@3
            </div>
            <p className="text-[12.5px] leading-5 text-muted">
              {T(
                `BM25 (${num(retrievalEval.data.questions, 'bn')} প্রশ্ন, ${num(retrievalEval.data.passages, 'bn')} উদ্ধৃতি): Hit@1 ${num(Math.round(bm25.hit1 * 100), 'bn')}%, MRR@10 ${num(bm25.mrr10.toFixed(2), 'bn')}। অফলাইন replyCheck: ${num(offlineAns.passed, 'bn')}/${num(offlineAns.n, 'bn')} পাস।`,
                `BM25 (${retrievalEval.data.questions} queries, ${retrievalEval.data.passages} passages): Hit@1 ${Math.round(bm25.hit1 * 100)}%, MRR@10 ${bm25.mrr10.toFixed(2)}. Offline replyCheck: ${offlineAns.passed}/${offlineAns.n} passed.`,
              )}
            </p>
          </Card>

          <Card className="p-5 bg-canvas/50 space-y-2">
            <div className="flex items-center justify-between">
              <span className="font-mono text-[11px] font-bold text-primary-800">OFFLINE PWA & TESTS</span>
              <Smartphone size={17} className="text-primary-700" />
            </div>
            <div className="font-display text-[28px] font-bold text-primary-900 tabular">
              {num(mobileNoOverflow, lang)}/{num(mobilePages.length, lang)} · {num(testSnapshot.pass, lang)}+
            </div>
            <p className="text-[12.5px] leading-5 text-muted">
              {T(
                `${mobileEval.viewport} ক্রোমিয়ামে ${num(mobileNoOverflow, 'bn')}/${num(mobilePages.length, 'bn')} রুটে ০ ওভারফ্লো; ${num(testSnapshot.pass, 'bn')} টেস্ট স্ন্যাপশট পাস (বর্তমানে ৯৯৮+ টেস্ট)।`,
                `${mobileEval.viewport} Chromium check: ${mobileNoOverflow}/${mobilePages.length} routes zero horizontal overflow; ${testSnapshot.pass} test snapshot passing (expanded to 998+ tests).`,
              )}
            </p>
          </Card>
        </div>
      </section>

      {/* 3. Live vs Cached vs Simulated Honesty */}
      <section className="space-y-4">
        <h2 className="text-[22px] font-bold text-ink">
          {T('৩. স্বচ্ছতা: কোন স্তর লাইভ, কোনটি ক্যাশড এবং কোনটি সিমুলেটেড', '3. Honest Provenance: Live vs. Cached vs. Simulated')}
        </h2>
        <div className="grid gap-4 md:grid-cols-3">
          {layers.map((l) => (
            <Card key={l.status} className="p-5 bg-white space-y-2.5">
              <span className={`inline-block rounded-full px-3 py-1 text-[11.5px] font-bold ${l.badgeCls}`}>
                {l.status}
              </span>
              <p className="text-[13.5px] leading-6 text-muted">{l.items}</p>
            </Card>
          ))}
        </div>
        <Note tone="info" className="flex items-start gap-2 text-[13px]">
          <Radio size={16} className="mt-0.5 shrink-0 text-primary-700" />
          <span>
            {T(
              'নোট: কোনো ফলাফলই সরকারি সার্টিফিকেট বা নিশ্চিত আর্থিক গ্যারান্টি নয়। বিস্তারিত প্রমাণ ফাইল docs/evidence/ ও src/data/models/colab/ ফোল্ডারে সংরক্ষিত আছে।',
              'Note: Outputs are decision-support aids, not official certifications or financial guarantees. Full evaluation artifacts are committed under docs/evidence/ and src/data/models/colab/.',
            )}
          </span>
        </Note>
      </section>
    </div>
  );
}
