// Interactive Bilingual Climate-Smart Farming Quiz (inspired by Harvestia's NASA/farming quizzes).
// Reinforces real Agros concepts: Hutton Criteria, Rice Blast, AWD, banned pesticides & fair pricing.
import { useState } from 'react';
import { Award, CheckCircle2, XCircle, RotateCcw } from 'lucide-react';
import { useStore } from '../../store';

const QUESTIONS = [
  {
    q: { bn: 'আলুর নাবি ধসা (Late Blight) পূর্বাভাসের "হাটন ক্রাইটেরিয়া" অনুযায়ী টানা ২ দিন কত ঘণ্টা আর্দ্রতা ≥ ৯০% থাকতে হয়?', en: 'Under the Hutton Criteria for potato late blight, how many hours at ≥90% RH are needed on 2 straight days?' },
    opts: [
      { bn: '২ ঘণ্টা', en: '2 hours' },
      { bn: '৬ ঘণ্টা', en: '6 hours' },
      { bn: '১৮ ঘণ্টা', en: '18 hours' },
    ],
    ans: 1,
    why: { bn: 'টানা ২ দিন সর্বনিম্ন তাপ ≥ ১০°সে এবং অন্তত ৬ ঘণ্টা ≥ ৯০% আর্দ্রতা থাকলে নাবি ধসার ঝুঁকি বেড়ে যায়।', en: 'Two straight days with min temp ≥10°C and at least 6 hours at ≥90% RH signal high late blight risk.' },
  },
  {
    q: { bn: 'বৃষ্টি শুরু হওয়ার সম্ভাবনা কত ঘণ্টার মধ্যে থাকলে স্প্রে স্থগিত রাখা উচিত?', en: 'If rain is forecast within how many hours should you hold off spraying?' },
    opts: [
      { bn: '৬ ঘণ্টার মধ্যে', en: 'Within 6 hours' },
      { bn: '৪৮ ঘণ্টার মধ্যে', en: 'Within 48 hours' },
      { bn: 'বৃষ্টির মধ্যেও স্প্রে করা যায়', en: 'You can spray during rain' },
    ],
    ans: 0,
    why: { bn: '৬ ঘণ্টার মধ্যে বৃষ্টি হলে ওষুধ ধুয়ে অপচয় হয় ও পানি দূষিত হতে পারে।', en: 'Rain within 6 hours washes spray off leaves, wasting money and risking runoff.' },
  },
  {
    q: { bn: 'নিচের কোনটি বাংলাদেশে নিষিদ্ধ (WHO Class Ia/Ib / POP) কীটনাশক?', en: 'Which of the following is banned in Bangladesh (POP / WHO Class Ia/Ib)?' },
    opts: [
      { bn: 'নিম তেল (Azadirachtin)', en: 'Neem oil (Azadirachtin)' },
      { bn: 'ট্রাইকোডার্মা', en: 'Trichoderma' },
      { bn: 'ডিডিটি (DDT)', en: 'DDT' },
    ],
    ans: 2,
    why: { bn: 'DDT পরিবেশ ও মানবদেহে দীর্ঘস্থায়ী বিষক্রিয়া তৈরি করে এবং বাংলাদেশে নিষিদ্ধ।', en: 'DDT is a persistent organic pollutant banned in Bangladesh.' },
  },
  {
    q: { bn: 'বোরো ধানে পানি বাঁচাতে ও মিথেন কমাতে কোন পদ্ধতি ব্যবহার করা হয়?', en: 'Which practice saves water and cuts methane in Boro rice?' },
    opts: [
      { bn: 'পর্যায়ক্রমিক ভেজানো ও শুকানো (AWD)', en: 'Alternate Wetting and Drying (AWD)' },
      { bn: 'সারা মৌসুম ২ ফুট পানি জমানো', en: 'Keeping 2 ft standing water all season' },
      { bn: 'প্রতিদিন ইউরিয়া দেওয়া', en: 'Applying urea every day' },
    ],
    ans: 0,
    why: { bn: 'AWD পদ্ধতিতে মাটির পানি নির্দিষ্ট সীমায় নেমে এলেই সেচ দেওয়া হয়, এতে সেচের খরচ ও মিথেন গ্যাস কমে।', en: 'AWD irrigates only when the field water table drops below a threshold, saving water and cutting methane.' },
  },
  {
    q: { bn: 'শুধু "alu patai daag" লিখে দিলে নিরাপদ এআই-এর কী করা উচিত?', en: 'If a farmer only types "alu patai daag", what should a safe AI do?' },
    opts: [
      { bn: 'সাথে সাথে কড়া কীটনাশকের মাত্রা বলা', en: 'Immediately guess a strong chemical dose' },
      { bn: 'কীটনাশক অনুমান না করে ক্রপ ডক্টরে ছবি স্ক্যান করতে বলা', en: 'Refuse to guess chemicals and ask for a Crop Doctor photo scan' },
      { bn: 'কোনো উত্তর না দেওয়া', en: 'Ignore the question' },
    ],
    ans: 1,
    why: { bn: 'অস্পষ্ট লেখার লক্ষণে রাসায়নিক অনুমান বিপজ্জনক; আগে ছবি স্ক্যান ও SAAO-এর সাথে নিশ্চিত হওয়া জরুরি।', en: 'Guessing chemical sprays from brief text is unsafe; verify with a leaf photo and your SAAO.' },
  },
];

export default function AgroQuizCard() {
  const { s, T, L } = useStore();
  const [idx, setIdx] = useState(0);
  const [picked, setPicked] = useState(null);
  const [score, setScore] = useState(0);
  const [done, setDone] = useState(false);

  const cur = QUESTIONS[idx];

  const choose = (i) => {
    if (picked !== null) return;
    setPicked(i);
    if (i === cur.ans) setScore((v) => v + 1);
  };

  const next = () => {
    if (idx + 1 >= QUESTIONS.length) {
      setDone(true);
    } else {
      setIdx((v) => v + 1);
      setPicked(null);
    }
  };

  const reset = () => {
    setIdx(0);
    setPicked(null);
    setScore(0);
    setDone(false);
  };

  return (
    <section className="surface-card rounded-2xl p-5 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="inline-flex items-center gap-1.5 text-[11.5px] font-bold uppercase tracking-wide text-primary-800">
            <Award size={14} /> {T('ক্লাইমেট-স্মার্ট কৃষি কুইজ', 'Climate-Smart Farming Quiz')}
          </p>
          <h2 className="mt-1 text-[20px] font-bold text-ink">{T('খেলতে খেলতে স্মার্ট কৃষি শিখুন', 'Test your climate-smart farming skills')}</h2>
        </div>
        <span className="rounded-full bg-primary-100 px-3 py-1 font-mono text-[12px] font-bold text-primary-900">
          {s.lang === 'bn' ? `স্কোর: ${score}/${QUESTIONS.length}` : `Score: ${score}/${QUESTIONS.length}`}
        </span>
      </div>

      {done ? (
        <div className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50/85 p-5 text-center">
          <p className="text-[22px] font-bold text-emerald-900">
            {T(`আপনার স্কোর: ${score} / ${QUESTIONS.length}`, `You scored ${score} / ${QUESTIONS.length}`)}
          </p>
          <p className="mt-1 text-[13.5px] text-ink">
            {score >= 4 ? T('দারুণ! আপনি জলবায়ু-স্মার্ট কৃষির মূল নিয়মগুলো ভালোভাবে জানেন।', 'Great job! You know the core climate-smart farming rules.') : T('ভালো চেষ্টা! আরেকবার খেলে প্রতিটি ব্যাখ্যা দেখে নিন।', 'Good try! Replay to review each agronomy tip.')}
          </p>
          <button type="button" onClick={reset} className="btn-primary mt-3 !rounded-full px-5 py-2 text-[13.5px]">
            <RotateCcw size={14} /> {T('আবার খেলুন', 'Play again')}
          </button>
        </div>
      ) : (
        <div className="mt-4">
          <p className="text-[12px] font-bold text-muted">{T(`প্রশ্ন ${idx + 1} / ${QUESTIONS.length}`, `Question ${idx + 1} of ${QUESTIONS.length}`)}</p>
          <p className="mt-1 text-[15.5px] font-bold text-ink">{L(cur.q)}</p>
          <div className="mt-3 grid gap-2 sm:grid-cols-3">
            {cur.opts.map((opt, i) => {
              const isRight = i === cur.ans;
              const isPicked = picked === i;
              const cls = picked === null
                ? 'bg-white ring-line hover:bg-primary-50'
                : isRight
                  ? 'bg-emerald-100 ring-emerald-400 text-emerald-950'
                  : isPicked
                    ? 'bg-rose-100 ring-rose-400 text-rose-950'
                    : 'bg-soft/60 ring-line text-muted';
              return (
                <button
                  key={opt.en}
                  type="button"
                  onClick={() => choose(i)}
                  className={`flex items-center justify-between gap-2 rounded-xl px-3.5 py-2.5 text-left text-[13.5px] font-semibold ring-1 transition ${cls}`}
                >
                  <span>{L(opt)}</span>
                  {picked !== null && isRight && <CheckCircle2 size={16} className="shrink-0 text-emerald-700" />}
                  {picked !== null && isPicked && !isRight && <XCircle size={16} className="shrink-0 text-rose-700" />}
                </button>
              );
            })}
          </div>
          {picked !== null && (
            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl bg-primary-50/80 p-3 text-[13px] text-ink">
              <p className="flex-1">{L(cur.why)}</p>
              <button type="button" onClick={next} className="btn-primary !rounded-full px-4 py-1.5 text-[12.5px]">
                {idx + 1 >= QUESTIONS.length ? T('ফলাফল দেখুন', 'See score') : T('পরের প্রশ্ন', 'Next question')}
              </button>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
