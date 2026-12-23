// The photo's answer in steps (engine/cropLadder.js): is the plant sick, what sort of problem, and what is safe to do now
// while the exact disease is not certain. How often each step was right when measured stands in LadderRecord, folded at
// the end of the card; none is a diagnosis.
import { useStore } from '../../store';
import { Tags } from '../ui';
import { num } from '../../engine/dates';
import { KINDS, RECORD } from '../../engine/cropLadder';

export default function LadderCard({ answer }) {
  const { s, T } = useStore();
  if (!answer) return null;
  const n = (x) => (s.lang === 'bn' ? num(x, 'bn') : x);
  const { sick, kind, steps } = answer;
  const step = 'flex gap-2 rounded-lg bg-white/80 p-2.5';
  const dot = 'grid h-6 w-6 shrink-0 place-items-center rounded-full bg-primary-700 text-[12px] font-bold text-white';
  return (
    <section className="mt-2.5 space-y-1.5" aria-label={T('ধাপে ধাপে ফল', 'Result step by step')}>
      <div className={step}><span className={dot}>{n(1)}</span><div className="min-w-0">
        <p className="text-[14px] font-bold text-ink">{sick.verdict === 'sick' ? T('গাছটি অসুস্থ মনে হচ্ছে', 'The plant looks sick')
          : sick.verdict === 'healthy' ? T('পাতাটি সুস্থ মনে হচ্ছে', 'The leaf looks healthy') : T('অসুস্থ কি না, ছবি দেখে নিশ্চিত নয়', 'Not clear from the photo whether it is sick')}</p>
      </div></div>
      {sick.verdict === 'sick' && (
        <div className={step}><span className={dot}>{n(2)}</span><div className="min-w-0">
          <p className="text-[14px] font-bold text-ink">{kind ? T(`সমস্যার ধরন: সম্ভবত ${KINDS[kind.id].bn}`, `Sort of problem: probably ${KINDS[kind.id].en}`) : T('সমস্যার ধরন ছবি দেখে বলা যাচ্ছে না', 'The sort of problem is not clear from the photo')}</p>
        </div></div>
      )}
      {steps.length > 0 && (
        <div className={step}><span className={dot}>{n(3)}</span><div className="min-w-0">
          <p className="text-[14px] font-bold text-ink">{T('রোগ নিশ্চিত হওয়ার আগেই যা করা যায় (ওষুধ ছাড়া)', 'Safe to do before the disease is certain (no spray)')}</p>
          <ul className="mt-0.5 list-disc pl-4 text-[13px] leading-5">{steps.map((x) => <li key={x.id}>{T(x.bn, x.en)}</li>)}</ul>
        </div></div>
      )}
      <Tags list={['MODEL', 'RECORD']} />
    </section>
  );
}

/** How often the steps above were right when measured (engine/cropLadder.js RECORD). */
export function LadderRecord({ answer }) {
  const { s, T } = useStore();
  if (!answer) return null;
  const n = (x) => (s.lang === 'bn' ? num(x, 'bn') : x), { sick, kind } = answer, R = RECORD;
  return (
    <>
        <p className="text-[12px] text-muted">{sick.verdict === 'healthy'
          ? T(`মাঠের সুস্থ পাতার ${n(R.healthy.n)}টি ছবির ${n(R.healthy.right)}টিকে মডেল সুস্থ বলেছে। আরও কয়েকটি গাছ দেখুন।`, `Of ${R.healthy.n} field photos of healthy leaves the models called ${R.healthy.right} healthy. Look at a few more plants.`)
          : T(`পরীক্ষায় ${n(R.sick.n)}টি অসুস্থ গাছের ছবির ${n(R.sick.right)}টি ধরেছে; মাঠের সুস্থ পাতার প্রতি ১০০টির প্রায় ${n(Math.round(100 - (100 * R.healthy.right) / R.healthy.n))}টিকে ভুল করে অসুস্থ বা অনিশ্চিত বলেছে।`,
            `In the test it caught ${R.sick.right} of ${R.sick.n} photos of sick plants; about ${Math.round(100 - (100 * R.healthy.right) / R.healthy.n)} in 100 healthy field leaves were not recognised as healthy.`)}</p>
          {kind && <p className="text-[12px] text-muted">{T(`পরীক্ষায় ${n(R.kind.of)}টি ছবির ${n(R.kind.n)}টিতে ধরন বলেছে, ${n(R.kind.right)}টিই ঠিক। ছোট পরীক্ষা, তাই ভুল হতে পারে।`, `In the test it named the sort on ${R.kind.n} of ${R.kind.of} photos, right on ${R.kind.right}. A small test, so it can still be wrong.`)}</p>}
    </>
  );
}
