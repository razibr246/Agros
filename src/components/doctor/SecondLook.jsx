// The Crop Doctor's second look: after the phone's own model, the farmer may ask a cloud AI that is not told what the phone
// said (api/_secondlook.js). engine/secondLook.js decides what may be said from the measured record; the tap is the consent for
// this one photo. It shows the cause and spray-free steps, never a spray, and the case still goes to the officer.
import { useState } from 'react';
import { Eye, Loader2 } from 'lucide-react';
import { useStore } from '../../store';
import { Button, Note, Tags } from '../ui';
import { num } from '../../engine/dates';
import { RECORD, cropSeen, problemsFor } from '../../engine/secondLook';
import { baseCrop } from '../../engine/cropModels';

const FAIL = {
  429: ['এই ঘণ্টায় অনেক ছবি দেখা হয়েছে। একটু পরে আবার চেষ্টা করুন।', 'Too many photos this hour. Try again later.'],
  503: ['দ্বিতীয় দেখা এখানে চালু নেই। ছবিটি কর্মকর্তাকে দেখান।', 'The second look is not set up here. Show the photo to your officer.'],
};

export default function SecondLook({ farmCrop, img, vote, result, onVote, onCrop, renderCard }) {
  const { T } = useStore();
  const [phase, setPhase] = useState('idle'); // idle | asking | HTTP status or 'offline' of a failed try
  const known = problemsFor(farmCrop);
  if (!known.length) return null;

  const ask = async () => {
    setPhase('asking');
    try {
      const r = await fetch(`${import.meta.env.BASE_URL || './'}api/secondlook`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, signal: AbortSignal.timeout(90_000),
        body: JSON.stringify({ image: img.split(',').pop(), crop: baseCrop(farmCrop), known }),
      });
      const j = (r.headers.get('content-type') || '').includes('json') ? await r.json() : null;
      if (r.ok && j && 'pick' in j) { setPhase('idle'); onVote(j); } else setPhase(r.ok || r.status === 404 ? 503 : r.status);
    } catch { setPhase('offline'); }
  };

  const seen = cropSeen(result?.seen), fail = FAIL[phase] ?? ['উত্তর আসেনি। ইন্টারনেট দেখে আবার চেষ্টা করুন।', 'No answer came. Check the internet and try again.'];
  const rec = result?.measured && result.record;
  return (
    <section className="mt-3 rounded-xl border border-line bg-white p-3 text-[13px] leading-5 text-ink" aria-labelledby="second-title">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <h3 id="second-title" className="flex items-center gap-1.5 text-[15px] font-bold"><Eye size={16} />{T('দ্বিতীয় দেখা', 'Second look')}</h3>
        <Tags list={['AI', 'RECORD']} />
      </div>
      {!vote ? (
        <>
          <p className="mt-1 text-muted">
            {T('আরেকটি AI ছবিটি আলাদাভাবে দেখে বলবে কোন ফসল আর কী সমস্যা। ফোনের মডেল কী বলেছে, তা তাকে জানানো হয় না।',
              'Another AI looks at the photo on its own and says which crop and what problem. It is not told what the phone model said.')}
          </p>
          {phase !== 'idle' && phase !== 'asking' ? <Note tone="warn" className="mt-2">{T(...fail)}</Note> : null}
          <Button className="mt-2.5 min-h-[44px]" disabled={phase === 'asking'} onClick={ask}>
            {phase === 'asking' ? <Loader2 size={16} className="animate-spin" /> : <Eye size={16} />}
            {phase === 'asking' ? T('ছবিটা দেখা হচ্ছে…', 'Looking at the photo…') : T('ছবি পাঠিয়ে দ্বিতীয় দেখা নিন', 'Send the photo for a second look')}
          </Button>
          <p className="mt-1.5 text-[12px] text-muted">{T('চাপ দিলে ছবিটি ইন্টারনেটে Google-এর AI-তে যায়। Agros ছবিটি জমা রাখে না।', 'Tapping sends the photo over the internet to Google’s AI. Agros does not store it.')}</p>
        </>
      ) : (
        <div role="status" className="mt-1.5">
          {result.level === 'wrong_crop' ? (
            <>
              <p className="text-[15px] font-bold">{T(`ছবিটি ${seen?.bn ?? 'অন্য কিছু'} মনে হচ্ছে`, `This looks like ${seen?.en ?? 'something else'}`)}</p>
              <p className="mt-0.5">{T('আপনি অন্য ফসল বেছেছেন, তাই রোগের নাম বলা হলো না।', 'You chose another crop, so no disease is named.')}</p>
              <div className="mt-2 flex flex-wrap gap-2">
                {seen?.known && onCrop && <Button onClick={() => onCrop(seen.id)}>{T(`${seen.bn} বেছে নিন`, `Choose ${seen.en}`)}</Button>}
                {/* the farmer knows the field: their word keeps the crop, but the vote no longer names a problem alone */}
                <Button variant="secondary" onClick={() => onVote({ ...vote, crop_ok: null, clear: false })}>{T('না, আমার ফসল ঠিক আছে', 'No, my crop is right')}</Button>
              </div>
            </>
          ) : (
            <>
              {vote.crop_ok && seen && <p className="text-muted">{T(`ফসল: ${seen.bn}, আপনার বাছাইয়ের সাথে মিলেছে।`, `Crop: ${seen.en}, the same as you chose.`)}</p>}
              <p className="mt-0.5 text-[15px] font-bold">
                {result.healthy ? T('দুটি মডেলই গাছটিকে সুস্থ দেখছে', 'Both models see a healthy plant')
                  : result.level === 'agree' ? T(`দুটি মডেলই বলছে: ${result.named.bn}`, `Both models say: ${result.named.en}`)
                  : result.level === 'second' ? T(`দ্বিতীয় দেখায় মনে হচ্ছে: ${result.named.bn}`, `The second look suggests: ${result.named.en}`)
                  : result.conflict ? T(`দুটি মডেল দুই রকম বলছে; দ্বিতীয় দেখায় ${result.maybe.bn}`, `The two models disagree; the second look sees ${result.maybe.en}`)
                  : result.maybe ? T(`নিশ্চিত নয়, হতে পারে ${result.maybe.bn}`, `Not certain, possibly ${result.maybe.en}`)
                  : T('দ্বিতীয় দেখাতেও স্পষ্ট নাম পাওয়া যায়নি', 'The second look found no clear name either')}
              </p>
              {rec && <p className="mt-0.5">{T(`পরীক্ষার ছবিতে এমন উত্তর ${num(rec.n, 'bn')}টির মধ্যে ${num(rec.right, 'bn')}টিতে ঠিক ছিল।`, `On test photos, answers like this were right ${rec.right} times out of ${rec.n}.`)}</p>}
              {result.named && !result.measured && <p className="mt-0.5 text-amber-900">{T('এই ফসলের রোগ চেনা ইন্টারনেটের আসল ছবিতে এখনো মাপা হয়নি, তাই কতবার ঠিক হয় তা জানা নেই।', 'Naming this crop’s diseases has not been measured on real web photos yet, so how often it is right is not known.')}</p>}
              {result.named && renderCard(result.named.id)}
              {!result.healthy && <p className="mt-1.5 font-semibold">{T('এটি অনুমান, রোগ নির্ণয় নয়। ওষুধ দেওয়ার আগে কৃষি কর্মকর্তাকে দেখান।', 'This is an estimate, not a diagnosis. Show your agriculture officer before any spray.')}</p>}
            </>
          )}
          <p className="mt-1.5 text-[12px] text-muted">{T(`৩৭টি ফসলের ${num(RECORD.crop.n, 'bn')}টি আসল ছবির মধ্যে ${num(RECORD.crop.right, 'bn')}টিতে ঠিক ফসল চিনেছে।`, `On ${RECORD.crop.n} real photos of 37 crops it named the right crop on ${RECORD.crop.right}.`)} {T('ছবির উৎস: iNaturalist।', 'Photos: iNaturalist.')}</p>
        </div>
      )}
    </section>
  );
}
