// One answer from everything the app can see in a crop photo, for Chakra and the Crop Doctor alike. Pure.
// Crop Doctor is responsible for what the photo shows; Chakra for what to do about it. Chakra receives this record (as
// crop_doctor_last.visual) and replyCheck V1/V2 stop it from sounding surer than the record allows.
//
// Inputs, each optional:
//   quality  photoQuality() verdict ({ verdict: 'ok'|'retake', reasons })
//   gate     cropModels.gateVerdict() of the crop check ({ ok, seen, unsure })
//   phone    the crop's phone model answer after cropModels.gatedAnswer() ({ sure, gated, healthy, top: { id, key, bn, en, prob }, ranked })
//   cloud    chakraPhoto.photoCard() of the cloud doctor ({ named, healthy, unreadable, abstained, findings })
//
// Levels, from strongest:
//   confirmed  the phone model is sure, its class passed the per-disease 95% check on held-back photos, and the cloud
//              doctor does not name something else. Only here may Chakra speak of the problem as the likely cause and
//              go on to DAE's control advice.
//   healthy    the phone model is sure the leaf is healthy (healthy passed its check), and the cloud does not name a problem.
//   likely     the phone model and the cloud doctor name the same problem, but the phone's class has not passed its check.
//   possible   one source names a problem it has no measured right to name alone, or the two disagree.
//   unknown    nothing named.
//   not_this_crop / unreadable  no problem may be named at all.

import { isHealthyClass } from './doctorModel.js';

export const LEVELS = ['confirmed', 'healthy', 'likely', 'possible', 'unknown', 'not_this_crop', 'unreadable'];
const both = (bn, en) => ({ bn, en });

const same = (a, b) => {
  if (!a || !b) return false;
  const norm = (x) => String(x ?? '').toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');
  const ka = [a.key, a.id].filter(Boolean).map(norm), kb = [b.key, b.id].filter(Boolean).map(norm);
  // "blast" and "wheat_blast" (a crop prefix on one side) are the same problem
  return ka.some((x) => kb.some((y) => x === y || x.endsWith(`_${y}`) || y.endsWith(`_${x}`)));
};
const fromPhone = (t, extra = {}) => t && { key: t.key ?? t.id, id: t.id, bn: t.bn ?? t.id, en: t.en ?? t.id, prob: t.prob ?? null, source: 'phone', ...extra };
const fromCloud = (f) => f && { key: f.key, id: f.key, bn: f.bn ?? f.key, en: f.en ?? f.key, prob: f.likelihood ?? null, source: 'cloud' };

/** The evidence record. See the header for what each level allows. */
export function visualEvidence({ crop = null, quality = null, gate = null, phone = null, cloud = null } = {}) {
  const base = { crop, phoneModel: Boolean(phone), cloudModel: Boolean(cloud), named: null, conflict: false };
  const candidates = [];
  for (const r of phone?.ranked ?? (phone?.top ? [phone.top] : [])) if (!isHealthyClass(r.id)) candidates.push(fromPhone(r));
  for (const f of cloud?.findings ?? []) if (f.key !== 'healthy' && f.key !== 'other' && !candidates.some((c) => same(c, f))) candidates.push(fromCloud(f));
  const out = (level, named, say, extra = {}) => ({
    ...base, ...extra, level, named, candidates: candidates.slice(0, 4),
    mayName: level === 'confirmed' || level === 'healthy',
    mayAdviseControl: level === 'confirmed',
    officer: !(level === 'confirmed' || level === 'healthy'),
    say,
  });

  if (quality?.verdict === 'retake' || cloud?.unreadable) {
    return out('unreadable', null, both('ছবিটি পড়া যায়নি; আক্রান্ত পাতার কাছ থেকে, আলোতে, স্থির হাতে আবার তুলুন।', 'The photo could not be read; retake it close to the affected leaf, in good light, holding still.'));
  }
  if (gate && gate.ok === false) {
    return out('not_this_crop', null, both('ছবিটি এই ফসলের মনে হচ্ছে না, তাই কোনো রোগের নাম বলা হচ্ছে না।', 'The photo does not look like this crop, so no disease is named.'), { seen: gate.seen ?? null });
  }
  const cloudNamed = cloud?.named ? fromCloud(cloud.named) : null;
  const phoneSure = phone?.sure && phone.top;
  if (phoneSure && phone.healthy) {
    if (cloudNamed) return out('possible', null, both(`ফোনের মডেল পাতাটি সুস্থ বলছে, কিন্তু অনলাইন ডাক্তার "${cloudNamed.bn}" দেখছে; কর্মকর্তাকে দেখান।`, `The phone model says healthy, but the online doctor sees "${cloudNamed.en}"; show your officer.`), { conflict: true });
    return out('healthy', null, both('পাতাটি সুস্থ মনে হচ্ছে।', 'The leaf looks healthy.'));
  }
  if (phoneSure) {
    const p = fromPhone(phone.top, { validated: true });
    if (cloudNamed && !same(p, cloudNamed)) {
      return out('possible', null, both(`দুটি মডেল দুই রকম বলছে ("${p.bn}" আর "${cloudNamed.bn}"); কর্মকর্তাকে দেখান।`, `The two models disagree ("${p.en}" and "${cloudNamed.en}"); show your officer.`), { conflict: true });
    }
    return out('confirmed', p, both(`সম্ভবত "${p.bn}"। এটি মডেলের অনুমান, পরীক্ষাগারের নির্ণয় নয়।`, `Most likely "${p.en}". This is a model's estimate, not a lab diagnosis.`));
  }
  const phoneGuess = phone?.gated && phone.top ? fromPhone(phone.top, { validated: false }) : null;
  if (phoneGuess && cloudNamed && same(phoneGuess, cloudNamed)) {
    return out('likely', phoneGuess, both(`দুটি মডেলই "${phoneGuess.bn}" দেখছে, তবে এই রোগ চেনার পরীক্ষা এখনো ৯৫%-এ পৌঁছায়নি; কর্মকর্তাকে দেখিয়ে নিশ্চিত হোন।`, `Both models see "${phoneGuess.en}", but recognising this disease has not yet been shown to be 95% right; confirm with your officer.`));
  }
  if (phoneGuess || cloudNamed) {
    const g = phoneGuess ?? cloudNamed;
    return out('possible', null, both(`হতে পারে "${g.bn}", তবে নিশ্চিত নয়। আরেকটি ছবি দিন বা কর্মকর্তাকে দেখান।`, `Possibly "${g.en}", but not certain. Add another photo or show your officer.`));
  }
  return out('unknown', null, both('ছবি থেকে স্পষ্ট কোনো রোগ বোঝা যাচ্ছে না। কর্মকর্তাকে দেখান।', 'No clear problem can be read from the photo. Show your officer.'));
}

// Words that mark a statement as uncertain. A named disease near one of these is not an over-claim.
const HEDGE = /(possib|maybe|may be|might|could|perhaps|likely|not (?:sure|certain)|unclear|suspect|probab|হতে পারে|সম্ভব|সম্ভাবনা|মনে হ(?:চ্ছে|য়)|নিশ্চিত নয়|নিশ্চিত না|সন্দেহ|অনুমান|কি না)/i;

/**
 * Sentences of a reply that name one of the record's candidates as fact when the record does not allow naming:
 * returns [{ sentence, name }]. A sentence with a hedge word is fine.
 */
export function overclaims(reply, visual) {
  if (!visual || visual.mayName) return [];
  const names = (visual.candidates ?? []).flatMap((c) => [c.bn, c.en].filter((n) => n && String(n).length > 2).map((n) => ({ n: String(n), c })));
  if (!names.length) return [];
  const out = [];
  for (const sentence of String(reply ?? '').split(/(?<=[.!?।])\s+|\n+/)) {
    if (HEDGE.test(sentence)) continue;
    const hit = names.find(({ n }) => sentence.toLowerCase().includes(n.toLowerCase()));
    if (hit) out.push({ sentence: sentence.trim().slice(0, 160), name: hit.n });
  }
  return out;
}
