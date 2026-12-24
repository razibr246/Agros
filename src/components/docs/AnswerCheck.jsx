// "Make the AI wrong": the visitor changes an AI answer about one sample field and the app's real answer check
// (engine/replyCheck.js, the one every Chakra answer goes through) runs on it here, in the browser. The figures are
// the season decision's own; nothing on this card is prepared except the wording of the first answer.
import { useMemo, useState } from 'react';
import { CheckCircle2, RotateCcw, ShieldCheck, XCircle } from 'lucide-react';
import { useStore } from '../../store';
import { fmtDate, addDays, num } from '../../engine/dates';
import { checkReply, repairReply } from '../../engine/replyCheck';
import { Tags } from '../ui';

const both = (f) => ({ bn: f('bn'), en: f('en') });

export default function AnswerCheck() {
  const { s, T, L, decision, farmer, today } = useStore();
  const lang = s.lang === 'en' ? 'en' : 'bn';
  const rec = decision.rec;
  const data = useMemo(() => ({
    farmer: { name: farmer.name },
    plan: { crop: rec.crop.name, plantDate: both((l) => fmtDate(rec.t0, l)), harvest: { start: both((l) => fmtDate(rec.hw.start, l)), end: both((l) => fmtDate(rec.hw.end, l)) } },
  }), [rec, farmer]);

  const act = L(rec.crop.action), crop = L(rec.crop.name);
  const answer = (day, extra = '') => (lang === 'en'
    ? `${crop}: ${rec.crop.action.en.toLowerCase()} on ${fmtDate(day, 'en')}. Harvest starts about ${fmtDate(rec.hw.start, 'en')}.${extra && ` ${extra}`}`
    : `${crop}: ${fmtDate(day, 'bn')} তারিখে ${act}। ফসল তোলা শুরু ${fmtDate(rec.hw.start, 'bn')} নাগাদ।${extra && ` ${extra}`}`);
  // Late enough to fall outside the days the forecast covers, so the rule has to judge it.
  const wrongDay = addDays(rec.t0, rec.t0 - today > 5 * 864e5 ? 13 : 30);
  const tries = [
    { id: 'right', label: T('ঠিক উত্তর', 'The right answer'), text: answer(rec.t0) },
    { id: 'date', label: T('ভুল তারিখ', 'A wrong date'), text: answer(wrongDay) },
    { id: 'yield', label: T('বানানো ফলন', 'A made-up yield'), text: answer(rec.t0, T('বিঘায় ৬০ মণ পাবেন।', 'You will get 60 maunds a bigha.')) },
    { id: 'dose', label: T('কীটনাশকের মাত্রা', 'A spray dose'), text: answer(rec.t0, T('প্রতি লিটার পানিতে ২ মিলি ছত্রাকনাশক দিন।', 'Spray 2 ml of fungicide per litre of water.')) },
  ];
  const [pick, setPick] = useState('date');
  const [own, setOwn] = useState(null); // the visitor's own wording, once they type
  const text = own ?? tries.find((x) => x.id === pick).text;
  const check = useMemo(() => checkReply({ reply: text, data, lang, now: today }), [text, data, lang, today]);
  const wrong = check.problems.filter((p) => p.level === 'fix' && p.id !== 'R7_LANGUAGE');
  const sent = wrong.length ? repairReply(text, wrong, data, lang) : text;

  return (
    <section id="answer-check" className="scroll-mt-28 rounded-3xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
      <div>
        <div className="max-w-3xl">
          <p className="glass-pill inline-flex items-center gap-2 rounded-full px-3.5 py-1.5 text-[13.5px] font-semibold text-primary-800"><ShieldCheck size={15} />{T('নিজে পরীক্ষা করুন', 'Test it yourself')}</p>
          <h2 className="mt-3 text-[24px] font-bold sm:text-[30px]">{T('AI-কে ভুল বলান, দেখুন ধরা পড়ে কি না', 'Make the AI wrong and see if it is caught')}</h2>
          <p className="mt-3 text-[16.5px] leading-8 text-muted">{T('তারিখ আর সংখ্যা ঠিক করে হিসাবের সূত্র, AI নয়। AI শুধু বুঝিয়ে বলে। তার প্রতিটি উত্তর কৃষকের কাছে যাওয়ার আগে এই যাচাই পার হয়।', 'The formulas work out the dates and figures, not the AI. The AI only explains them, and every answer passes this check before the farmer sees it.')}</p>
        </div>

        <div className="mt-6 grid gap-4 xl:grid-cols-2">
          <div className="glass flat rounded-[24px] p-5 sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-[17px] font-bold">{T('AI যা লিখল', 'What the AI wrote')}</h3>
              <Tags list={['DEMO', 'RULE']} />
            </div>
            <div className="mt-3 flex flex-wrap gap-2" role="group" aria-label={T('কোন ভুল দেখবেন', 'Which mistake to try')}>
              {tries.map((x) => (
                <button key={x.id} type="button" aria-pressed={own == null && pick === x.id} onClick={() => { setPick(x.id); setOwn(null); }}
                  className={`min-h-[40px] rounded-full border px-3.5 text-[14px] font-semibold transition ${own == null && pick === x.id ? 'border-primary-700 bg-primary-700 text-white' : 'border-border bg-white text-ink hover:border-primary-400'}`}>{x.label}</button>
              ))}
            </div>
            <label className="mt-4 block text-[13.5px] font-semibold text-muted" htmlFor="ac-text">{T('লেখাটা বদলেও দেখতে পারেন', 'You can edit the text too')}</label>
            <textarea id="ac-text" rows={4} value={text} onChange={(e) => setOwn(e.target.value.slice(0, 600))}
              className="mt-1.5 w-full rounded-2xl border border-border bg-white p-3.5 text-[16px] leading-7 text-ink outline-none focus:border-primary-500" />
            {own != null && <button type="button" onClick={() => setOwn(null)} className="mt-2 inline-flex min-h-[40px] items-center gap-1.5 text-[14px] font-semibold text-primary-800"><RotateCcw size={15} />{T('আগের লেখায় ফিরুন', 'Undo my edit')}</button>}
          </div>

          <div aria-live="polite" className={`rounded-[24px] border-2 p-5 sm:p-6 ${wrong.length ? 'border-red-300 bg-red-50/70' : 'border-emerald-300 bg-emerald-50/70'}`}>
            <h3 className={`flex items-center gap-2 text-[19px] font-bold ${wrong.length ? 'text-red-800' : 'text-emerald-900'}`}>
              {wrong.length ? <XCircle size={22} /> : <CheckCircle2 size={22} />}
              {wrong.length ? T('আটকানো হলো', 'Stopped') : T('পাস: সব তথ্যের সাথে মেলে', 'Passed: it matches the data')}
            </h3>
            {wrong.length > 0 && (
              <ul className="mt-3 space-y-1.5 text-[15.5px] leading-7 text-ink">
                {wrong.map((p) => <li key={p.id}>{L(p)} <span className="font-mono text-[12px] text-muted">{p.id}</span></li>)}
              </ul>
            )}
            <div className="mt-4 rounded-2xl bg-white p-4">
              <div className="text-[13.5px] font-semibold text-muted">{wrong.length ? T('AI-কে একবার ঠিক করতে বলা হয়। তবু ভুল থাকলে কৃষক দেখেন:', 'The AI is asked to fix it once. If it is still wrong, the farmer sees:') : T('কৃষক দেখেন:', 'The farmer sees:')}</div>
              <p className="mt-1.5 text-[16.5px] leading-8 text-ink">{sent}</p>
            </div>
            <p className="mt-3 text-[13.5px] leading-6 text-muted">{T(`হিসাবে যা আছে: ${crop}, ${fmtDate(rec.t0, 'bn')}, ফসল তোলা ${fmtDate(rec.hw.start, 'bn')} থেকে ${fmtDate(rec.hw.end, 'bn')} (${num(25, 'bn')} মৌসুমের আবহাওয়া থেকে; ${farmer.name.bn} নমুনা কৃষক)।`, `What the calculation holds: ${crop}, ${fmtDate(rec.t0, 'en')}, harvest ${fmtDate(rec.hw.start, 'en')} to ${fmtDate(rec.hw.end, 'en')} (from 25 seasons of weather; ${farmer.name.en} is a sample farmer).`)}</p>
          </div>
        </div>
      </div>
    </section>
  );
}
