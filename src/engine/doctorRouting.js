// When does a Crop Doctor photo go to the agriculture officer by itself? Pure; used by the Crop Doctor page.
// The farmer is told a disease's name, cause and what to do only when the model's measured record allows it
// (visualEvidence level "confirmed": the class passed 95% on held-back photos and the model's sure answers passed 95%
// on photos from other farms) and the card has a cause and written DAE control. Every other photo that shows a problem
// goes to the officer: the farmer turns that on once (autoConsent), after which it needs no tap. Nothing is sent
// without that consent, and a photo that cannot be read or shows another crop is not sent (retaking it helps more).

import { KINDS, photoSolution } from './cropLadder.js';
import { solutionFor } from './cropSolution.js';

const both = (bn, en) => ({ bn, en });

/** What the farmer's screen already said (engine/cropLadder.js): sick or not, the sort of problem, and the steps shown. */
export function toldFarmer({ crop, visual, phone = null, match = null }) {
  const p = photoSolution(crop, visual, phone), pick = match && match.id !== 'none' ? solutionFor(crop, match.id) : null;
  const steps = p.solution?.now ?? (pick?.now.length ? pick.now : p.safe_steps) ?? [];
  const sick = p.looks?.sick === 'sick', kind = KINDS[p.looks?.sort];
  if (!sick && !steps.length) return null;
  const say = (l) => [
    sick && (l === 'bn' ? `ছবিতে গাছটি অসুস্থ মনে হয়েছে${kind ? `, ধরন সম্ভবত ${kind.bn}` : ''}।` : `The plant looked sick${kind ? `, probably ${kind.en}` : ''}.`),
    steps.length && (l === 'bn' ? `কৃষক ওষুধ ছাড়া এই ধাপগুলো দেখেছেন: ${steps.map((x) => x.bn).join(' ')}` : `Spray-free steps the farmer was shown: ${steps.map((x) => x.en).join(' ')}`),
  ].filter(Boolean).join(' ');
  return both(say('bn'), say('en'));
}

/**
 * @param {object} visual  visualEvidence() record ({ level, ... })
 * @param {object|null} card  diseaseCard() for the named class, when one was named
 * @param {{ autoConsent?: boolean }} opts
 * @returns {{ send: boolean, auto: boolean, priority: 'High'|'Medium', why: {bn,en} | null }}
 */
export function officerRoute(visual, card = null, { autoConsent = false } = {}) {
  const level = visual?.level ?? 'unknown';
  const out = (send, priority, why) => ({ send, auto: send && Boolean(autoConsent), priority, why });
  if (level === 'unreadable') return out(false, 'Medium', both('ছবিটি পড়া যায়নি: আবার তুলুন।', 'The photo could not be read: take it again.'));
  if (level === 'not_this_crop') return out(false, 'Medium', both('ছবিটি এই ফসলের নয়: ঠিক ফসল বাছুন।', 'The photo is not of this crop: choose the right crop.'));
  if (level === 'healthy') return out(false, 'Medium', null);
  if (level === 'confirmed') {
    if (card && !card.officerNeeded) return out(false, 'Medium', null);
    return out(true, 'Medium', card?.kind
      ? both('রোগটি চেনা গেছে, কিন্তু এর জন্য কৃষি বিভাগের লেখা দমন-পরামর্শ অ্যাপে নেই: কর্মকর্তা বলবেন কী করতে হবে।',
        'The disease was recognised, but the app has no written DAE control for it: the officer will say what to do.')
      : both('রোগটি চেনা গেছে, কিন্তু এর কারণ ও প্রতিকারের যাচাই করা তথ্য অ্যাপে নেই: কর্মকর্তা দেখবেন।',
        'The disease was recognised, but the app has no checked cause and control for it: the officer will look.'));
  }
  // likely / possible / unknown: the model is not sure enough to answer on its own
  return out(true, level === 'unknown' ? 'Medium' : 'High',
    both('মডেল ৯৫% নিশ্চিত হয়ে রোগের নাম বলতে পারেনি, তাই ছবিটি কৃষি কর্মকর্তার কাছে যাচ্ছে।',
      'The model could not name the disease with 95% certainty, so the photo goes to your agriculture officer.'));
}

/** The request the officer receives: what the model saw, why it came, and the photo (only with the farmer's consent). */
export function officerRequest({ farmer, crop, visual, card, route, image, today, id, match = null, phone = null, second = null }) {
  const told = toldFarmer({ crop, visual, phone, match });
  const top = visual?.candidates?.[0] ?? null;
  return {
    id, farmerId: farmer.id, union: farmer.union, village: farmer.village, villageBn: farmer.villageBn, lat: farmer.lat, lon: farmer.lon,
    crop, symptom: card?.id ?? top?.key ?? 'question', type: 'crop_doctor', auto: Boolean(route.auto),
    text: {
      bn: `${route.why?.bn ?? ''}${top ? ` মডেলের কাছাকাছি অনুমান: ${top.bn}${top.prob != null ? ` (${Math.round(top.prob * 100)}%)` : ''}।` : ''}${second?.named ? ` দ্বিতীয় দেখা (ক্লাউড এআই): ${second.named.bn}।` : ''}${match ? ` কৃষক ছবি দেখে মিলিয়েছেন: ${match.bn}।` : ''}${told ? ` ${told.bn}` : ''}`.trim(),
      en: `${route.why?.en ?? ''}${top ? ` Model's closest guess: ${top.en}${top.prob != null ? ` (${Math.round(top.prob * 100)}%)` : ''}.` : ''}${second?.named ? ` Second look (cloud AI): ${second.named.en}.` : ''}${match ? ` The farmer compared example photos and picked: ${match.en}.` : ''}${told ? ` ${told.en}` : ''}`.trim(),
    },
    second: second?.named ? { level: second.level, id: second.named.id } : null, // engine/secondLook.js: a vote, never a diagnosis
    match, // the farmer's own pick from doctorCompare.js (never a diagnosis), or null
    visual: visual ? { level: visual.level, candidates: (visual.candidates ?? []).slice(0, 3) } : null,
    image: image ?? null, created: today, status: 'open', priority: route.priority, mine: true,
  };
}
