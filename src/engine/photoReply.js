// A photo in the Chakra chat, answered by the Crop Doctor's own two opinions (Agros's phone model and the online second look,
// joined by doctorAnswer.js): the card the chat draws and the words Chakra says, in the order a farmer asks: which crop, which
// problem, how sure, why, what to do. Pure and tested (photoReply.test.js). It decides nothing: every name, how sure it is and
// every step come from doctorAnswer(); a medicine is only a kind the government guide names, on the card, never a dose or a brand.
import { ALWAYS } from './doctorAnswer.js';
import { num } from './dates.js';

const both = (bn, en) => ({ bn, en });
const CAUSE_BN = { oomycete: 'ছত্রাকের মতো জীবাণুর', fungus: 'ছত্রাকের', bacterium: 'ব্যাকটেরিয়ার', virus: 'ভাইরাসের', phytoplasma: 'ফাইটোপ্লাজমার', alga: 'শৈবালের', pest: 'পোকা বা মাকড়ের', nematode: 'কৃমির', soil: 'পুষ্টি, পানি বা আবহাওয়ার সমস্যার' };
const stop = (x) => both(/[।.?!]$/.test(x.bn) ? x.bn : `${x.bn}।`, /[.?!]$/.test(x.en) ? x.en : `${x.en}.`);

/** a: doctorAnswer() -> { card, say } */
export function photoReply(a, { quality = null, guessed = false } = {}) {
  const crop = a.crop.name;
  const officer = both('ওষুধ কেনার আগে কৃষি কর্মকর্তাকে দেখান।', 'Show the agriculture officer before you buy any spray.');
  const steps = (a.steps?.now?.length ? a.steps.now : ALWAYS.slice(0, 1)).map(stop);
  const card = { v: 2, state: a.state, crop, cropSeen: a.crop.how === 'seen', problem: a.problem ? both(a.problem.bn, a.problem.en) : null, sure: a.sure, by: a.by, record: a.record ?? null,
    guesses: (a.bars ?? []).map((x) => ({ bn: x.bn, en: x.en, p: x.prob })), cause: null, steps: [...(a.steps?.now ?? []), ...ALWAYS].map(stop), next: (a.steps?.next ?? []).map(stop), medicine: (a.steps?.medicine ?? []).map((m) => both(m.bn, m.en)), rules: a.steps?.rules ?? [], from: a.steps?.from ?? [], shared: !!a.shared, heading: null, guessed: guessed && a.crop.how !== 'seen' && (a.state === 'named' || a.state === 'unsure' || a.state === 'healthy') };
  const out = (heading, parts) => {
    const list = parts.filter(Boolean);
    return { card: { ...card, heading }, say: both(list.map((x) => x.bn).join(' '), list.map((x) => x.en).join(' ')) };
  };
  if (a.state === 'retake') {
    const why = (quality?.reasons ?? []).filter((r) => r.id).map((r) => both(r.bn, r.en)).map(stop)[0] ?? null;
    return out(both('ছবিটি আবার তুলুন', 'Please take the photo again'), [both('ছবিটা ঠিকমতো পড়তে পারলাম না।', 'I could not read this photo properly.'), why, both('পাতার কাছ থেকে, দিনের আলোয় আরেকটা ছবি দিন।', 'Take another close to the leaf, in daylight.')]);
  }
  if (a.state === 'other_crop') {
    return out(both(`ছবিটি ${crop.bn} মনে হচ্ছে`, `This looks like ${crop.en}`), [both(`আপনি বলেছেন ${a.crop.chosen.bn}, কিন্তু ছবিটা ${crop.bn} মনে হচ্ছে, তাই রোগের নাম বলছি না।`, `You said ${a.crop.chosen.en}, but the photo looks like ${crop.en}, so I am not naming a problem.`),
      both('ছবির পাশে ঠিক ফসলটা বেছে আবার দিন।', 'Choose the right crop beside the photo and send it again.')]);
  }
  const plant = both(`ছবিটি ${crop.bn} গাছের।`, `The photo shows ${crop.en}.`), told = a.crop.how === 'seen' ? plant : card.guessed ? both(`কোন ফসল নিশ্চিত হইনি, আপনার জমির ${crop.bn} ধরে দেখলাম। অন্য ফসল হলে ছবির পাশে বেছে আবার দিন।`, `I am not certain which crop this is, so I read it as your field’s ${crop.en}. If it is another crop, choose it beside the photo and send it again.`) : both(`${crop.bn} ধরে দেখলাম।`, `I read it as ${crop.en}.`);
  if (a.state === 'healthy') return out(both('সুস্থ মনে হচ্ছে', 'Looks healthy'), [told, both('পাতাটা সুস্থ মনে হচ্ছে। আরও কয়েকটা গাছ দেখুন; দাগ বা পোকা পেলে কাছ থেকে আবার ছবি দিন।', 'The leaf looks healthy. Look at a few more plants, and send another close photo if you find spots or insects.')]);
  const kind = a.card?.kind ? both(`${CAUSE_BN[a.card.kind] ?? a.card.kindName.bn} কারণে হয়`, `caused by ${a.card.kindName.en}`) : a.kind ? both(`সম্ভবত ${a.kind.bn}`, `probably ${a.kind.en}`) : null;
  card.cause = kind;
  if (a.state === 'named') {
    const sure = a.sure === 'both' ? both('ফোনের মডেল আর অনলাইন এআই, দুটোই একই কথা বলছে।', 'The phone model and the online AI both say so.') : a.sure === 'likely' ? both('ফোনের মডেল বেশ নিশ্চিত।', 'The phone model is fairly sure.') : both('তবে এটা নিশ্চিত নয়।', 'But this is not certain.');
    const p = a.problem, maybe = a.sure === 'possible';
    return out(both(`${maybe ? 'হতে পারে' : 'সম্ভবত'} ${p.bn}`, `${maybe ? 'Possibly' : 'Probably'} ${p.en}`), [told, both(maybe ? `সমস্যাটা ${p.bn} হতে পারে।` : `সমস্যাটা সম্ভবত ${p.bn}।`, maybe ? `The problem may be ${p.en}.` : `The problem is probably ${p.en}.`), sure,
      a.card?.kind && kind ? both(`এটা ${kind.bn}।`, `It is ${kind.en}.`) : null, both('এখন যা করবেন:', 'What to do now:'), ...steps.slice(0, 2),
      card.medicine.length ? both('ওষুধ দিয়ে দমনের নাম আর পরের ফসলে কী করবেন, নিচের কার্ডে আছে।', 'The card below also has the medicine names and what to do for the next crop.') : null, officer]);
  }
  const two = a.note?.rival ? [a.note.rival, a.note.maybe] : a.note?.maybe ? [a.note.maybe] : (a.bars ?? []).slice(0, 2);
  const guess = two.length ? both(`হতে পারে ${two.map((x) => x.bn).join(' বা ')}।`, `It may be ${two.map((x) => x.en).join(' or ')}.`) : null;
  return out(two.length > 1 ? both(`${two[0].bn}, না ${two[1].bn}? নিশ্চিত নয়`, `${two[0].en} or ${two[1].en}? Not certain`) : both('রোগের নাম নিশ্চিত নয়', 'The problem is not certain'),
    [told, a.sick?.verdict === 'sick' ? both('গাছটা অসুস্থ মনে হচ্ছে, কিন্তু রোগের নাম নিশ্চিত হতে পারিনি।', 'The plant looks sick, but I could not be certain which problem it is.') : both('রোগের নাম নিশ্চিত হতে পারিনি।', 'I could not be certain which problem it is.'), guess, a.steps?.now?.length ? both('নিশ্চিত হওয়ার আগে যা করা নিরাপদ:', 'Safe to do before we know:') : both('এখন:', 'For now:'), ...steps.slice(0, 2), officer]);
}

/** "right 31 times out of 35", as words for the card. */
export const recordLine = (r) => (r ? both(`পরীক্ষায় এমন উত্তর ${num(r.n, 'bn')}টির মধ্যে ${num(r.right, 'bn')}টিতে ঠিক ছিল।`, `In our test, answers like this were right ${r.right} times out of ${r.n}.`) : null);
