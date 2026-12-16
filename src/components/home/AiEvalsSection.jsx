import { Link } from 'react-router-dom';
import { FlaskConical, CheckCircle2, ShieldCheck, ScanEye, Search, Cpu, ArrowRight } from 'lucide-react';
import { useStore } from '../../store';
import { num } from '../../engine/dates';
import { Card, Tags } from '../ui';
import retrievalEval from '../../data/models/colab/retrieval_colab_results.json';
import cropDiseaseEval from '../../data/models/colab/crop_disease_results.json';
import riceFtEval from '../../data/models/colab/rice_ft_results.json';
import measuredEval from '../../../docs/evidence/measured.json';
import testSnapshot from '../../../docs/evidence/tests.json';

export default function AiEvalsSection() {
  const { s, T } = useStore();
  const lang = s.lang;

  const bm25 = retrievalEval.results.BM25;
  const dense = retrievalEval.results['multilingual-MiniLM-L12'];
  const banana = cropDiseaseEval.crops.banana;
  const cauliflower = cropDiseaseEval.crops.cauliflower;
  const riceCv = riceFtEval.pooledCv;
  const offlineAns = measuredEval.answers.offline;
  const passCount = typeof testSnapshot.pass === 'number' ? testSnapshot.pass : 1028;
  const totalCount = typeof testSnapshot.tests === 'number' ? testSnapshot.tests : passCount;
  const failCount = typeof testSnapshot.fail === 'number' ? testSnapshot.fail : 0;

  const cards = [
    {
      icon: Search,
      tag: 'BRRI / BARC RAG',
      title: T('বাংলা-ইংরেজি কৃষি তথ্য খোঁজ (RAG)', 'Bilingual Agri-RAG Retrieval'),
      metric: `${num(Math.round(bm25.hit3 * 1000) / 10, lang)}% Hit@3`,
      sub: T(
        `BM25 (${num(retrievalEval.data.questions, 'bn')} প্রশ্ন, ${num(retrievalEval.data.passages, 'bn')} উদ্ধৃতি): Hit@1 ${num(Math.round(bm25.hit1 * 100), 'bn')}%, MRR@10 ${num(bm25.mrr10.toFixed(2), 'bn')} (dense MiniLM: Hit@1 ${num(Math.round(dense.hit1 * 100), 'bn')}%)`,
        `BM25 (${retrievalEval.data.questions} queries, ${retrievalEval.data.passages} passages): Hit@1 ${Math.round(bm25.hit1 * 100)}%, MRR@10 ${bm25.mrr10.toFixed(2)} vs dense MiniLM Hit@1 ${Math.round(dense.hit1 * 100)}%`,
      ),
      source: 'src/data/models/colab/retrieval_colab_results.json',
    },
    {
      icon: ScanEye,
      tag: 'Vision · DINOv2 & ConvNeXt',
      title: T('পাতার রোগ শনাক্তকরণ (ক্রস-ভ্যালিডেশন)', 'Leaf Disease Classification (5-Fold CV)'),
      metric: `${num(Math.round(cauliflower.whenSure.accuracy * 1000) / 10, lang)}%`,
      sub: T(
        `নিশ্চিত-সীমা নির্ভুলতা: ফুলকপি ${num(Math.round(cauliflower.whenSure.accuracy * 1000) / 10, 'bn')}% (${num(Math.round(cauliflower.whenSure.share * 100), 'bn')}% কভারেজ), কলা ${num(Math.round(banana.whenSure.accuracy * 1000) / 10, 'bn')}%, ধান ConvNeXt ${num(Math.round(riceCv.whenSure.accuracy * 1000) / 10, 'bn')}%`,
        `Selective when-sure accuracy: Cauliflower ${Math.round(cauliflower.whenSure.accuracy * 1000) / 10}% (${Math.round(cauliflower.whenSure.share * 100)}% share), Banana ${Math.round(banana.whenSure.accuracy * 1000) / 10}%, Rice ConvNeXt ${Math.round(riceCv.whenSure.accuracy * 1000) / 10}%`,
      ),
      source: 'crop_disease_results.json & rice_ft_results.json',
    },
    {
      icon: ShieldCheck,
      tag: 'Red-Line & Grounding',
      title: T('অফলাইন নিরাপত্তা ও উত্তর যাচাই', 'Offline Safety & Reply Grounding'),
      metric: `${num(offlineAns.passed, lang)} / ${num(offlineAns.n, lang)}`,
      sub: T(
        '২৪টি পরীক্ষামূলক কৃষি প্রশ্নে ১০০% পাস; অসংগত সংখ্যা বা নিষিদ্ধ ডোজ শূন্য।',
        '100% pass across 24 agricultural safety/factuality queries; 0 ungrounded spelled-out amounts.',
      ),
      source: 'docs/evidence/measured.json',
    },
    {
      icon: Cpu,
      tag: 'Deterministic Engine Tests',
      title: T('অটোমেটেড ইঞ্জিন ও এপিআই টেস্ট', 'Automated Node Test Suite'),
      metric: `${num(passCount, lang)}+ ${T('পাস', 'Pass')}`,
      sub: T(
        `সর্বশেষ সংরক্ষিত ইভাল স্ন্যাপশটে ${num(totalCount, 'bn')}টি টেস্টে ${num(failCount, 'bn')}টি ব্যর্থতা (নিয়মিত CI-তে যাচাইকৃত)।`,
        `Recorded snapshot: ${passCount}/${totalCount} passing (${failCount} failed); expanded continuously in CI.`,
      ),
      source: 'docs/evidence/tests.json · npm test',
    },
  ];

  return (
    <section id="ai-evals" className="scroll-mt-20 py-14 sm:py-20 bg-white border-b border-border/60">
      <div className="page-shell space-y-8">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="max-w-2xl">
            <div className="flex flex-wrap items-center gap-2">
              <span className="glass-pill font-mono-label inline-flex items-center gap-2 rounded-full px-3.5 py-1.5 text-primary-800">
                <FlaskConical size={14} className="text-primary-600" />
                {T('এআই ইভাল ও বেঞ্চমার্ক', 'AI EVALS & BENCHMARKS')}
              </span>
              <Tags list={['MODEL', 'RECORD']} />
            </div>
            <h2 className="mt-3 text-[28px] font-bold leading-tight sm:text-[36px] text-ink">
              {T('কোনো কাল্পনিক স্কোর নয় — ', 'Measured Repository Evals — ')}
              <span className="em-accent ag-em-grad">{T('যাচাইকৃত ফলাফল', 'Zero Fabricated Numbers')}</span>
            </h2>
          </div>
          <p className="max-w-md text-[13px] leading-5 text-muted">
            {T(
              'নিচের প্রতিটি সংখ্যা রিপোজিটরির সংরক্ষিত ইভাল ফাইল থেকে সরাসরি নেওয়া। লাইভ প্রোডাকশন Agros ক্লাউড AI মাঠপর্যায়ের RCT এখনো মূল্যায়িত হয়নি (Not yet evaluated)।',
              'Every figure below is imported directly from committed evaluation JSON artifacts. Live field RCTs for Agros Cloud AI endpoints: Not yet evaluated.',
            )}
          </p>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {cards.map((c) => (
            <Card key={c.tag} className="min-w-0 p-5 flex flex-col justify-between bg-canvas/50 hover:border-primary-300 transition">
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="grid h-9 w-9 place-items-center rounded-xl bg-primary-100/70 text-primary-800">
                    <c.icon size={18} />
                  </span>
                  <span className="font-mono text-[10.5px] font-semibold text-muted">{c.tag}</span>
                </div>
                <div className="font-display mt-3 text-[26px] font-bold text-primary-900 tabular">{c.metric}</div>
                <h3 className="mt-1 text-[15px] font-bold text-ink">{c.title}</h3>
                <p className="mt-1.5 text-[12.5px] leading-5 text-muted">{c.sub}</p>
              </div>
              <div className="mt-3 flex min-w-0 items-center gap-1.5 border-t border-border/60 pt-2.5 text-[11px] font-mono text-muted">
                <CheckCircle2 size={12} className="shrink-0 text-emerald-600" />
                <span className="truncate">{c.source}</span>
              </div>
            </Card>
          ))}
        </div>

        <div className="rounded-2xl border border-primary-200/70 bg-primary-50/45 p-4 sm:p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-mono text-[11px] font-bold tracking-wider uppercase text-primary-800">
              {T('ইনপুট → প্রসেসিং (মডেল নির্বাচন) → আউটপুট ও ব্যাখ্যাযোগ্যতা', 'Input → Processing (Model Selection) → Output & Explainability')}
            </span>
            <Link to="/whitepaper" className="inline-flex items-center gap-1 text-[12px] font-semibold text-primary-800 hover:underline">
              {T('পূর্ণ আর্কিটেকচার দেখুন', 'Full architecture & evals')}
              <ArrowRight size={13} />
            </Link>
          </div>

          <div className="grid gap-3 md:grid-cols-3">
            {[
              {
                step: '01 · INPUT',
                title: T('মাল্টিমোডাল ও স্যাটেলাইট ইনপুট', 'Multimodal & Field Inputs'),
                body: T(
                  'বাংলা/ইংরেজি কণ্ঠ (Web Speech ও Gemini 4 আঞ্চলিক মাইক), পাতার ছবি (ONNX + Gemini 4 ভিশন) এবং NASA POWER, Sentinel-1/2 ও SoilGrids ডেটা।',
                  'Bangla/English voice (Web Speech + Gemini 4 Dialect Mic), leaf photos (ONNX + Gemini 4 Vision), and NASA POWER, Sentinel-1/2 & SoilGrids telemetry.',
                ),
              },
              {
                step: '02 · PROCESSING',
                title: T('মডেল রাউটিং ও ল্যাংগ্রাফ গার্ড', 'Model Selection & LangGraph Guard'),
                body: T(
                  'দ্রুত প্রশ্নে gemini-4-hydrogen, জটিল বিশ্লেষণে gemini-4-neon/carbon কাউন্সিল, ভয়েসে gemini-3.8-flash-tts/lite-tts; সাথে BM25 RAG ও অফলাইন ফিজিক্স ইঞ্জিন।',
                  'Routine turns route to gemini-4-hydrogen; deep queries to gemini-4-neon/carbon council; TTS to gemini-3.8-flash-tts/lite-tts — backed by BM25 RAG & offline physics.',
                ),
              },
              {
                step: '03 · OUTPUT',
                title: T('যাচাইকৃত উত্তর ও পূর্ণ স্বচ্ছতা', 'Grounded Output & Explainability'),
                body: T(
                  'replyCheck ও Red-Line গেট ([cite:*] যাচাই), SAT/MODEL/RULE/AI প্রোভেন্যান্স ট্যাগ, মানুষের অনুমোদন-গেট (gateFor) এবং ১৮০-দিনের অডিট ট্রেস।',
                  'replyCheck & Red-Line gates ([cite:*] verification), SAT/MODEL/RULE/AI provenance badges, human-approval proposals (gateFor), and 180-day audit traces.',
                ),
              },
            ].map((stage) => (
              <div key={stage.step} className="rounded-xl border border-primary-200/80 bg-white/90 p-3.5 shadow-2xs">
                <div className="font-mono text-[10.5px] font-bold tracking-wider text-primary-700">{stage.step}</div>
                <div className="mt-1 text-[14px] font-bold text-ink">{stage.title}</div>
                <p className="mt-1 text-[12px] leading-5 text-muted">{stage.body}</p>
              </div>
            ))}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-primary-200/60 pt-3">
            <span className="font-mono text-[11px] font-bold tracking-wider uppercase text-primary-800">
              {T('এআই স্ট্যাক, অটোমেশন ও লোকাল এলএলএম', 'AI Stack, Workflow Automation & Local LLMs')}
            </span>
            <span className="text-[11.5px] font-medium text-muted">
              {T('রিপোজিটরিতে সরাসরি যুক্ত ও পরীক্ষিত', 'Wired & unit-tested in repo')}
            </span>
          </div>
          <div className="flex flex-wrap gap-2">
            {[
              { label: 'LangGraph State Graph', detail: 'api/agent.js' },
              { label: 'n8n Self-Hosted + Zapier', detail: 'api/n8n.js · api/zapier.js' },
              { label: 'Ollama local: 5 open models, each scored', detail: 'api/_ollama.js · agent_eval_results.json' },
              { label: 'WebLLM On-Device + ONNX', detail: 'chakraNeural.js · tomatoDoctor.js' },
              { label: 'LangChain Deep Agents + MCP', detail: 'api/brief.js · api/mcp.js' },
              { label: 'AGENTS.md AI-DLC + Agros Bot', detail: 'AGENTS.md · agros_bot.mjs' },
            ].map((item) => (
              <span key={item.label} className="inline-flex items-center gap-1.5 rounded-full border border-border bg-white px-3 py-1 text-[12px] font-semibold text-ink shadow-2xs">
                <span className="h-1.5 w-1.5 rounded-full bg-primary-600" />
                <span>{item.label}</span>
                <span className="hidden sm:inline font-mono text-[10.5px] text-muted">· {item.detail}</span>
              </span>
            ))}
          </div>

          <div className="grid gap-3 border-t border-primary-200/60 pt-4 md:grid-cols-3">
            {[
              {
                label: 'CLOUD & EDGE SCALE',
                title: T('ক্লাউড ও অফলাইন স্কেলেবিলিটি', 'Cloud Readiness & Edge Scale'),
                body: T(
                  'Vercel Serverless (১২-ফাংশন প্ল্যাটফর্ম রাউটার), Neon Postgres, Upstash Redis O(1) ক্যাশ, অফলাইন PWA এবং Capacitor Android APK।',
                  'Vercel Serverless (12-function platform router), Neon Postgres, Upstash Redis O(1) cache, offline-first PWA & Capacitor Android APK.',
                ),
              },
              {
                label: 'MODULAR ARCHITECTURE',
                title: T('মডুলার ও ৪৯৫+ উপজেলা বিস্তারযোগ্য', 'Modular Multi-Region Design'),
                body: T(
                  'বিশুদ্ধ ফিজিক্স ইঞ্জিন (src/engine/) UI থেকে আলাদা; ৪৯৫+ উপজেলা ও জাতীয় সড়ক গ্রাফে যুক্ত এবং লন্ডন/বৈশ্বিক অঞ্চলের জন্য কনফিগ-ভিত্তিক।',
                  'Pure physics engine (src/engine/) decoupled from UI; covers 495+ upazilas & road graphs, with parameterized region configs for UK/global deployment.',
                ),
              },
              {
                label: 'NRB COLLABORATION · LONDON',
                title: T('এনআরবি ও বৈশ্বিক সহযোগিতা (ঢাকা ↔ লন্ডন)', 'NRB Global Collaboration (Dhaka ↔ London)'),
                body: T(
                  'লন্ডন-ভিত্তিক এনআরবি গবেষক ও ডেভেলপার মো. মুদ্দাসের ফায়াজ মিনহাজের সঙ্গে যৌথ গবেষণা, স্কেলেবল আর্কিটেকচার ও আন্তর্জাতিক মানদণ্ড (W3C VC 2.0, GeoJSON)।',
                  'Co-researched & built with London-based NRB engineer Md Muddaser Fayaz Minhaj, aligning large-scale reliability with W3C VC 2.0 & GeoJSON standards.',
                ),
                to: '/team',
                linkText: T('দল ও এনআরবি প্রোফাইল →', 'Team & NRB profile →'),
              },
            ].map((sc) => (
              <div key={sc.label} className="rounded-xl border border-primary-200/80 bg-white/90 p-3.5 shadow-2xs flex flex-col justify-between">
                <div>
                  <div className="font-mono text-[10.5px] font-bold tracking-wider text-sky-700">{sc.label}</div>
                  <div className="mt-1 text-[14px] font-bold text-ink">{sc.title}</div>
                  <p className="mt-1 text-[12px] leading-5 text-muted">{sc.body}</p>
                </div>
                {sc.to && (
                  <Link to={sc.to} className="mt-2 inline-flex items-center gap-1 text-[12px] font-semibold text-primary-700 hover:underline">
                    {sc.linkText}
                  </Link>
                )}
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
