// How often the ladder (engine/cropLadder.js: is the plant sick, what sort of problem) was right when measured, for the folded
// record at the end of the answer card. The answer itself is drawn by AnswerCard.jsx.
import { useStore } from '../../store';
import { num } from '../../engine/dates';
import { RECORD } from '../../engine/cropLadder';

/** How often each step was right when measured (engine/cropLadder.js RECORD). */
export function LadderRecord({ answer }) {
  const { s, T } = useStore();
  if (!answer) return null;
  const n = (x) => (s.lang === 'bn' ? num(x, 'bn') : x), { sick, kind } = answer, R = RECORD;
  return (
    <>
        <p>{sick.verdict === 'healthy'
          ? T(`মাঠের সুস্থ পাতার ${n(R.healthy.n)}টি ছবির ${n(R.healthy.right)}টিকে মডেল সুস্থ বলেছে। আরও কয়েকটি গাছ দেখুন।`, `Of ${R.healthy.n} field photos of healthy leaves the models called ${R.healthy.right} healthy. Look at a few more plants.`)
          : T(`পরীক্ষায় ${n(R.sick.n)}টি অসুস্থ গাছের ছবির ${n(R.sick.right)}টি ধরেছে; মাঠের সুস্থ পাতার প্রতি ১০০টির প্রায় ${n(Math.round(100 - (100 * R.healthy.right) / R.healthy.n))}টিকে ভুল করে অসুস্থ বা অনিশ্চিত বলেছে।`,
            `In the test it caught ${R.sick.right} of ${R.sick.n} photos of sick plants; about ${Math.round(100 - (100 * R.healthy.right) / R.healthy.n)} in 100 healthy field leaves were not recognised as healthy.`)}</p>
          {kind && <p>{T(`পরীক্ষায় ${n(R.kind.of)}টি ছবির ${n(R.kind.n)}টিতে ধরন বলেছে, ${n(R.kind.right)}টিই ঠিক। ছোট পরীক্ষা, তাই ভুল হতে পারে।`, `In the test it named the sort on ${R.kind.n} of ${R.kind.of} photos, right on ${R.kind.right}. A small test, so it can still be wrong.`)}</p>}
    </>
  );
}
