// The Crop Doctor's one answer card, in the order a farmer asks: which crop, which problem, how sure, why it happens, what
// to do. engine/doctorAnswer.js decides all of it; this only words and draws it. There is always something to do at the
// end (the checked steps, or the safe general ones, then the officer and 16123), and never a spray on an unsure answer.
import { AlertTriangle, CheckCircle2, Loader2, PhoneCall } from 'lucide-react';
import { useStore } from '../../store';
import { Button, Tags } from '../ui';
import { num, bnDigits } from '../../engine/dates';
import { ALWAYS, CALL_CENTRE, stepsFor } from '../../engine/doctorAnswer';
import { diseaseCard } from '../../engine/diseaseCard';

const cap = (x) => x.charAt(0).toUpperCase() + x.slice(1);
const KIND_BN = { fungus: 'ছত্রাকের', bacterium: 'ব্যাকটেরিয়ার', virus: 'ভাইরাসের', phytoplasma: 'ফাইটোপ্লাজমার', alga: 'শৈবালের', pest: 'পোকা বা মাকড়ের', nematode: 'কৃমির', oomycete: 'ছত্রাকের মতো জীবাণুর', soil: 'পুষ্টি, পানি বা আবহাওয়ার সমস্যার' };

function Part({ title, children }) {
  return (
    <section className="border-t border-border px-4 py-4 first:border-t-0 sm:px-5">
      <h3 className="text-[13px] font-semibold text-muted">{title}</h3>
      <div className="mt-1 text-[15px] leading-6 text-ink">{children}</div>
    </section>
  );
}

/** The short line written on the photo itself, or '' while there is nothing to say. */
export function shortAnswer(a, T) {
  if (!a) return '';
  if (a.state === 'retake') return T('ছবিটি আবার তুলুন', 'Take the photo again');
  if (a.state === 'other_crop') return T(`ছবিটি ${a.crop.name.bn} মনে হচ্ছে`, `Looks like ${a.crop.name.en}`);
  const crop = T(a.crop.name.bn, cap(a.crop.name.en));
  if (a.state === 'healthy') return `${crop}: ${T('সুস্থ মনে হচ্ছে', 'looks healthy')}`;
  if (a.note?.rival) return `${crop}: ${T(`${a.note.rival.bn}, না ${a.note.maybe.bn}?`, `${a.note.rival.en} or ${a.note.maybe.en}?`)}`;
  if (a.state === 'unsure') return `${crop}: ${T('রোগ নিশ্চিত নয়', 'problem not certain')}`;
  return `${crop}: ${a.sure === 'possible' ? T('হতে পারে ', 'possibly ') : T('সম্ভবত ', 'probably ')}${T(a.problem.bn, a.problem.en)}`;
}

/** Why it happens: the sort of organism, and the weather it likes, only as a checked page says. */
export function Cause({ card, kind = null }) {
  const { s, T } = useStore();
  const weather = card?.weather && (s.lang === 'bn') === /[\u0980-\u09ff]/.test(card.weather) ? card.weather : null; // the source's own words, only in the language on screen
  return (
    <>
      <p>{card?.kind ? <>{T(`${KIND_BN[card.kind] ?? card.kindName.bn} কারণে হয়।`, `It is caused by ${card.kindName.en}.`)}{card.agent && <span className="text-[13px] text-muted"> <i>{card.agent}</i> · TNAU</span>}</>
        : kind ? T(`সম্ভবত ${kind.bn}। রোগের নাম নিশ্চিত হলে ঠিক কারণ বলা যাবে।`, `Probably ${kind.en}. The exact cause can be told once the problem is certain.`)
        : T('যাচাই করা কোনো উৎসে কারণ পাওয়া যায়নি; কর্মকর্তা বলবেন।', 'No checked source in the app gives the cause; your officer will say.')}</p>
      {weather && <p className="mt-1"><b>{T('যে আবহাওয়ায় বাড়ে: ', 'Weather it likes: ')}</b>{weather} <span className="text-[13px] text-muted">· {card.weatherSource}</span></p>}
    </>
  );
}

const List = ({ items }) => (
  <ul className="mt-1.5 grid gap-1.5">{items.map((x) => <li key={x.en} className="flex gap-2"><CheckCircle2 size={18} className="mt-0.5 shrink-0 text-primary-700" aria-hidden="true" /><span>{x.text}</span></li>)}</ul>
);

/** What to do: this problem's checked steps, then what is always safe, then the next crop. Never empty. */
export function Solution({ steps, shared = false, video = null, ifIt = null }) {
  const { T } = useStore();
  const say = (l) => l.map((x) => ({ en: x.en, text: T(x.bn, x.en) }));
  return (
    <>
      {ifIt && <p className="mb-2 font-semibold">{T(`যদি এটি ${ifIt.bn} হয়:`, `If it is ${ifIt.en}:`)}</p>}
      <p className="font-semibold">{steps.now.length ? (shared ? T('রোগ নিশ্চিত হওয়ার আগেই যা করা নিরাপদ', 'Safe to do before the problem is certain') : T('এখন যা করবেন (ওষুধ ছাড়া)', 'Do now (no spray)'))
        : T('এই সমস্যার জন্য ওষুধ ছাড়া কোনো ধাপ সরকারি উৎসে পাইনি। এখন এটুকু করুন', 'No checked source gives a spray-free step for this problem. For now')}</p>
      <List items={[...say(steps.now), ...say(ALWAYS)]} />
      {steps.medicine?.length > 0 && (
        <div className="mt-4 border-t border-border pt-3">
          <p className="font-semibold">{T('ওষুধ দিয়ে, যদি সত্যিই এই সমস্যা হয়', 'With a medicine, if it really is this problem')}</p>
          <p className="mt-1">{T('সরকারি নির্দেশিকায় এর জন্য এই ওষুধের নাম আছে: ', 'The government guide names these for it: ')}<b>{steps.medicine.map((m) => T(m.bn, m.en)).join(T(' অথবা ', ' or '))}</b>{T('। এগুলো ওষুধের মূল উপাদানের নাম, বোতলের গায়ে লেখা থাকে।', '. These are the active ingredients, printed on the bottle.')}</p>
          <List items={say(steps.rules)} />
        </div>
      )}
      {steps.next.length > 0 && <div className="mt-4 border-t border-border pt-3"><p className="font-semibold">{T('পরের ফসলে যা করবেন', 'For the next crop')}</p><List items={say(steps.next)} /></div>}
      {video && <p className="mt-3"><b>{T('ভিডিও: ', 'Video: ')}</b><a className="text-primary-800 underline" href={video.url} target="_blank" rel="noreferrer">{video.title}</a> <span className="text-[13px] text-muted">· {T(video.by.bn, video.by.en)}</span></p>}
      {steps.lent && <p className="mt-2 text-[13px] text-muted">{T('এই ফসলের জন্য আলাদা ধাপ নির্দেশিকায় কম আছে; কিছু ধাপ অন্য ফসলে একই রোগের জন্য লেখা।', 'The guide says little for this crop; some steps are what it gives for the same problem on other crops.')}</p>}
      {steps.from.length > 0 && <p className="mt-2 text-[13px] text-muted">{T(`ধাপের উৎস: ${steps.from.map((x) => x.bn).join(', ')}। আমাদের সহজ ভাষায় লেখা।`, `Steps from ${steps.from.map((x) => x.en).join(', ')}, in our own words.`)}</p>}
    </>
  );
}

/** Cause and steps of one problem the farmer matched by eye. */
export function MatchedProblem({ crop, id }) {
  const { T } = useStore(), card = diseaseCard(crop, id);
  return <div className="mt-2 space-y-3 text-[15px] leading-6"><div><b>{T('কেন হয়', 'Why it happens')}</b><Cause card={card} /></div><Solution steps={stepsFor(crop, id)} video={card?.guide?.video} /></div>;
}

export default function AnswerCard({ a, phoneLate = false, found = null, quality = null, harvestMiss = null, withheld = null, online, onRetryOnline, onCrop, onKeepCrop, officer, onChakra, compare = null, dae = null, children }) {
  const { s, T, L } = useStore();
  const n = (x) => (s.lang === 'bn' ? num(x, 'bn') : x);
  const sick = a.state === 'named' || a.state === 'unsure', rec = a.record, seen = T(a.crop.name.bn, cap(a.crop.name.en));
  const sureLine = a.sure === 'both' ? T('ফোনের মডেল আর অনলাইন AI, দুটিই একই কথা বলছে।', 'The phone model and the online AI say the same.')
    : a.sure === 'likely' ? T('ফোনের মডেল বেশ নিশ্চিত।', 'The phone model is fairly sure.')
    : a.by === 'online' && phoneLate ? T('অনলাইন AI এটি দেখছে, নিশ্চিত নয়।', 'The online AI sees this, not certain.')
    : a.by === 'online' ? T('অনলাইন AI এটি দেখছে; ফোনের মডেল নিশ্চিত নয়।', 'The online AI sees this; the phone model is not sure.')
    : T('ফোনের মডেলের ধারণা, নিশ্চিত নয়।', 'The phone model’s idea, not certain.');
  return (
    <div className="overflow-hidden rounded-2xl border border-border bg-white" role="status">
      <div className="flex flex-wrap items-center justify-between gap-2 bg-primary-800 px-4 py-3 text-white sm:px-5">
        <h2 className="text-[17px] font-bold">{T('Agros AI-এর উত্তর', 'Agros AI’s answer')}</h2>
        <Tags list={a.second ? ['MODEL', 'AI'] : ['MODEL']} />
      </div>
      {a.state === 'retake' ? (
        <Part title={T('ছবি', 'Photo')}>
          <p className="text-[20px] font-bold leading-7">{T('ছবিটি আবার তুলুন', 'Please take the photo again')}</p>
          <p className="mt-1">{(quality?.reasons ?? []).filter((r) => r.id).map((r) => L(r)).join(' ')}</p>
        </Part>
      ) : (
        <Part title={T('ফসল', 'Crop')}>
          {a.state === 'other_crop' ? (
            <>
              <p className="text-[20px] font-bold leading-7">{harvestMiss ? T(`এটি ${harvestMiss.bn}-এর ছবি মনে হচ্ছে না`, `This does not look like a ${harvestMiss.en.toLowerCase()}`) : seen}</p>
              <p className="mt-1">{harvestMiss ? T('পাতা হলে ছবির নিচে "পাতা বা গাছ" বেছে নিন, নইলে কাছ থেকে আবার তুলুন।', 'For a leaf choose “Leaf or plant” under the photo, or take a closer photo.')
                : found && found !== 'farmer' ? T(`প্রথমে ${a.crop.chosen.bn} মনে হয়েছিল, কিন্তু ভালো করে দেখে মিলছে না। তাই রোগের নাম বলা হলো না।`, `It first looked like ${a.crop.chosen.en}, but a closer look does not agree, so no problem is named.`)
                : T(`আপনি বেছেছেন ${a.crop.chosen.bn}, কিন্তু ছবিটি মিলছে না। তাই রোগের নাম বলা হলো না।`, `You chose ${a.crop.chosen.en}, but the photo does not match, so no problem is named.`)}</p>
              <div className="mt-3 flex flex-wrap gap-2">
                {a.crop.switchTo && !harvestMiss && <Button onClick={() => onCrop(a.crop.switchTo)}>{T(`${a.crop.name.bn} হিসেবে দেখুন`, `Check it as ${a.crop.name.en}`)}</Button>}
                {!harvestMiss && <Button variant="secondary" onClick={onKeepCrop}>{T(`না, এটি ${a.crop.chosen.bn}`, `No, it is ${a.crop.chosen.en}`)}</Button>}
              </div>
            </>
          ) : (
            <>
              <p className="text-[20px] font-bold leading-7">{seen}</p>
              <p className="text-[14px] text-muted">{found && found !== 'farmer' ? (found === 'both' || (found !== 'guess' && a.crop.how === 'seen') ? T('✓ ছবি দেখে চিনেছি। ভুল হলে ছবির উপরে "ফসল বদলান" চাপুন।', '✓ Recognised from the photo. If it is wrong, tap “Change crop” above the photo.') : T('ছবি দেখে মনে হচ্ছে, নিশ্চিত নয়। ভুল হলে ছবির উপরে "ফসল বদলান" চাপুন।', 'It looks like this, not certain. If it is wrong, tap “Change crop” above the photo.'))
                : a.crop.how === 'seen' ? T('✓ ছবির সঙ্গে মিলেছে', '✓ Matches the photo') : T('আপনার বাছাই; শুধু ছবি দেখে নিশ্চিত হওয়া যায়নি', 'Your choice; the photo alone could not confirm it')}</p>
            </>
          )}
        </Part>
      )}
      {(sick || a.state === 'healthy') && (
        <Part title={T('রোগ বা সমস্যা', 'Problem')}>
          <p className="text-[22px] font-bold leading-8">{a.state === 'healthy' ? T('সুস্থ মনে হচ্ছে', 'Looks healthy')
            : a.problem ? <>{T(a.problem.bn, a.problem.en)}{s.lang === 'bn' && <span className="text-[14px] font-normal text-muted"> ({a.problem.en})</span>}</>
            : a.note?.rival ? T(`${a.note.rival.bn}, না ${a.note.maybe.bn}? নিশ্চিত নয়`, `${a.note.rival.en} or ${a.note.maybe.en}? Not certain`)
            : a.sick?.verdict === 'sick' ? T('গাছটি অসুস্থ, তবে রোগের নাম নিশ্চিত নয়', 'The plant looks sick, but which problem is not certain') : T('রোগের নাম নিশ্চিত নয়', 'The problem is not certain')}</p>
          {a.state === 'healthy' && <p className="mt-1">{T('আরও কয়েকটি গাছ দেখুন। দাগ বা পোকা পেলে কাছ থেকে আবার ছবি দিন।', 'Look at a few more plants. If you find spots or insects, take another close photo.')}</p>}
          {a.problem && <p className="mt-1">{sureLine}{rec && ` ${T(`পরীক্ষায় এমন উত্তর ${n(rec.n)}টির মধ্যে ${n(rec.right)}টিতে ঠিক ছিল।`, `In our test, answers like this were right ${rec.right} times out of ${rec.n}.`)}`}</p>}
          {a.problem && a.second?.named && !rec && <p className="mt-1 text-[14px] text-muted">{T('এই ফসলে কতবার ঠিক হয়, তা এখনো মাপা হয়নি।', 'How often this is right on this crop has not been measured yet.')}</p>}
          {a.note?.maybe && <p className="mt-1">{a.note.rival ? T(`ফোনের মডেল বলছে ${a.note.rival.bn}, অনলাইন AI বলছে ${a.note.maybe.bn}। দুই মত দুই রকম হলে কোনটি ঠিক আগে থেকে বলা যায় না, তাই নিচের ছবির সঙ্গে মিলিয়ে দেখুন আর কর্মকর্তাকে পাঠান।`, `The phone model says ${a.note.rival.en}; the online AI says ${a.note.maybe.en}. When they differ like this, neither can be trusted alone: compare the pictures below and send it to your officer.`)
            : a.note.phone ? T(`ফোনের মডেল অন্য নাম বলছে: ${a.note.maybe.bn}। তাই ওষুধের আগে মিলিয়ে নিন।`, `The phone model says something else: ${a.note.maybe.en}. Compare before any spray.`)
            : T(`অনলাইন AI-এর ধারণা: ${a.note.maybe.bn}${a.note.conflict ? ', কিন্তু ফোনের মডেল তা মনে করে না' : ''}।`, `The online AI’s idea: ${a.note.maybe.en}${a.note.conflict ? ', but the phone model does not agree' : ''}.`)}</p>}
          {withheld && <p className="mt-1">{T(`এই ফসলের ফোনের মডেল অন্য খামারের ছবিতে ${n(withheld.sure)}টি নিশ্চিত উত্তরের মাত্র ${n(withheld.right)}টিতে ঠিক ছিল, তাই তার অনুমান দেখানো হয় না।`, `On other farms’ photos only ${withheld.right} of this crop model’s ${withheld.sure} sure answers were right, so its guesses are not shown.`)}</p>}
          {sick && a.bars.length > 0 && a.second && a.by !== 'both' && <p className="mt-3 text-[14px] text-muted">{T('ফোনের মডেলের নিজের অনুমান:', 'The phone model’s own guesses:')}</p>}
          {sick && a.bars.length > 0 && (
            <ul className="mt-3 grid gap-1.5" aria-label={T('ফোনের মডেলের কাছাকাছি নাম', 'The phone model’s closest names')}>
              {a.bars.map((x, i) => (
                <li key={x.id} className="grid grid-cols-[minmax(0,1.2fr)_minmax(4rem,1fr)_2.75rem] items-center gap-2 text-[14px] leading-5">
                  <span className={i ? 'text-muted' : 'font-semibold'}>{L(x)}</span>
                  <span aria-hidden="true" className="h-2 overflow-hidden rounded-full bg-black/[.07]"><span className={`block h-full rounded-full ${i ? 'bg-primary-300' : 'bg-primary-700'}`} style={{ width: `${Math.round(x.prob * 100)}%` }} /></span>
                  <span className="text-right font-semibold tabular">{n(Math.round(x.prob * 100))}%</span>
                </li>
              ))}
            </ul>
          )}
          {phoneLate && <p className="mt-3 flex items-center gap-2 text-[14px] text-muted" role="status"><Loader2 size={15} className="animate-spin" />{T('Agros-এর নিজের মডেল এই ফোনে নামছে; দেখা হলে উত্তরটি মিলিয়ে ঠিক করা হবে।', 'Agros’s own model is still loading on this phone; the answer is checked again when it has looked.')}</p>}
          {online && (
            <div className="mt-3 text-[14px] text-muted">{online === 'asking' ? <span className="flex items-center gap-2"><Loader2 size={15} className="animate-spin" />{T('অনলাইন AI-ও ছবিটি দেখছে…', 'The online AI is looking too…')}</span>
              : online === 'failed' ? <span>{T('অনলাইন AI এখন উত্তর দেয়নি; এটি শুধু ফোনের মডেলের উত্তর। ', 'The online AI did not answer; this is the phone model’s answer alone. ')}<button type="button" onClick={onRetryOnline} className="min-h-[44px] font-semibold text-primary-800 underline">{T('আবার চেষ্টা', 'Try again')}</button></span> : null}</div>
          )}
        </Part>
      )}
      {a.state === 'unsure' && compare && <div className="border-t border-border px-4 py-4 sm:px-5">{compare}</div>}
      {sick && (a.card || a.kind) && <Part title={T('কেন হয়', 'Why it happens')}><Cause card={a.card} kind={a.kind} /></Part>}
      {sick && (
        <Part title={T('সমাধান', 'What to do')}>
          <Solution steps={a.steps} shared={a.shared} ifIt={a.ifIt} video={a.sure === 'both' || a.sure === 'likely' ? a.card?.guide?.video : null} />
          {dae}
          <p className="mt-3 flex gap-2 text-[14px] font-semibold text-amber-900"><AlertTriangle size={17} className="mt-0.5 shrink-0" aria-hidden="true" />{T('এটি অনুমান, রোগ নির্ণয় নয়। ওষুধ কেনার আগে কৃষি কর্মকর্তাকে দেখান।', 'This is an estimate, not a diagnosis. Show your agriculture officer before buying a medicine.')}</p>
        </Part>
      )}
      {(sick || a.state === 'other_crop') && (
        <Part title={T('নিশ্চিত হতে', 'To be sure')}>
          {sick && officer}
          <div className="mt-2 grid gap-2 sm:grid-cols-2">
            <a href={`tel:${CALL_CENTRE}`} className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl border border-border px-3 text-[15px] font-semibold text-ink hover:border-primary-400"><PhoneCall size={17} />{T(`কৃষি কল সেন্টার ${bnDigits(CALL_CENTRE)}`, `Farm call centre ${CALL_CENTRE}`)}</a>
            {onChakra && sick && <Button variant="secondary" className="min-h-[48px]" onClick={onChakra}>{T('চক্রকে জিজ্ঞেস করুন', 'Ask Chakra about this')}</Button>}
          </div>
        </Part>
      )}
      {a.state === 'named' && a.sure === 'possible' && compare && <div className="border-t border-border px-4 py-4 sm:px-5">{compare}</div>}
      {children && <div className="border-t border-border px-4 py-1 sm:px-5">{children}</div>}
    </div>
  );
}
