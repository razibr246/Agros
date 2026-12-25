// The Crop Doctor's one answer: Agros's own phone model and, when the farmer allows it, the online second look, put
// together in the order a farmer asks: which crop, which problem, how sure, why it happens, what to do. Pure.
// It decides nothing new. What may be named comes from cropModels.gatedAnswer (the phone) and secondLook.combine (the vote,
// by its measured record); the steps come from the checked sources only (cropSolution.js, tnau_steps.js). A medicine is only ever
// a kind the government guide names for that problem, apart from the farming steps, never a brand or an amount.
import { GATE_NAMES, HARVEST, MODEL_FOR, baseCrop, isHarvest } from './cropModels.js';
import { NEW_CROP_LIST } from './newCropNames.js';
import { diseaseCard } from './diseaseCard.js';
import { isHealthyClass } from './doctorModel.js';
import { ladder, KINDS, kindOfClass } from './cropLadder.js';
import { combine, cropSeen } from './secondLook.js';
import { TNAU_STEPS } from '../data/knowledge/tnau_steps.js';

const both = (bn, en) => ({ bn, en });
const cropName = (id) => GATE_NAMES[MODEL_FOR[id] ?? id] ?? NEW_CROP_LIST.find((c) => c.id === (MODEL_FOR[id] ?? id))?.name ?? both(id, id);

// what anyone may do for any problem: watching, not guessing, and asking. No farming claim is made here.
export const ALWAYS = [
  both('আক্রান্ত গাছে চিহ্ন দিন আর গুনুন; দুই দিন পর আবার দেখুন বাড়ছে কি না।', 'Mark and count the affected plants, and look again in two days to see if it spreads.'),
  both('আন্দাজে ওষুধ কিনবেন না বা ছিটাবেন না।', 'Do not buy or spray anything on a guess.'),
];
const NO_STEPS = { now: [], next: [], from: [], medicine: [], rules: [], lent: false };
export const CALL_CENTRE = '16123'; // Krishi Call Centre (Agriculture Information Service)

/** { now, next, from, medicine, rules, lent } for one named problem: the Bangladesh guides first, then TNAU's steps in our Bangla.
 *  `now` is the way without a medicine, `medicine` the kinds the government guide names (never a brand or an amount), `next` the next crop. */
export function stepsFor(farmCrop, id) {
  const card = diseaseCard(farmCrop, id), t = TNAU_STEPS[MODEL_FOR[farmCrop] ?? farmCrop]?.[id];
  const now = [...(card?.guide?.now ?? [])], next = [...(card?.guide?.next ?? [])], from = (card?.guide?.sources ?? []).map((x) => x.name);
  if (!now.length && t) { now.push(...t.now); from.push(both('TNAU, ভারত', 'TNAU, India')); if (!next.length) next.push(...t.next); }
  const medicine = card?.guide?.medicine ?? [];
  return { now, next, from: now.length || next.length || medicine.length ? from : [], medicine, rules: card?.guide?.medicineRules ?? [], lent: Boolean(card?.guide?.lent) };
}

/**
 * out: { phone, gate, quality } from phoneDoctor (or null while it runs), vote: the second look or null.
 * -> { state: 'retake'|'other_crop'|'healthy'|'named'|'unsure', crop, problem, sure, by, bars, card, steps, shared, kind, sick, record, note }
 *   guessed: the crop itself is only a guess; until the online look agrees with it, the phone alone names no problem on it.
 *   sure: 'both' (two models agree) | 'likely' | 'possible' | 'no'; `by` says who named it.
 */
export function doctorAnswer(farmCrop, out, vote = null, { guessed = false } = {}) {
  const phone = out?.phone ?? null, gate = out?.gate ?? null, second = combine(farmCrop, phone, vote);
  const chosen = isHarvest(farmCrop) ? both(`${cropName(baseCrop(farmCrop)).bn} (${HARVEST[baseCrop(farmCrop)].part.bn})`, `${cropName(baseCrop(farmCrop)).en} (${HARVEST[baseCrop(farmCrop)].part.en.toLowerCase()})`) : cropName(farmCrop);
  const base = { crop: { name: chosen, how: vote?.crop_ok || (gate?.checked && gate.ok && !gate.unsure) ? 'seen' : 'chosen', chosen }, problem: null, sure: 'no', by: null,
    bars: phone && !phone.withheld ? (phone.ranked ?? []).slice(0, 3) : [], card: null, steps: NO_STEPS, shared: false, ifIt: null, kind: null, sick: null, record: null, note: null, second };
  if (out?.quality?.verdict === 'retake' && !vote) return { ...base, state: 'retake' };
  if (second?.level === 'wrong_crop') { const c = cropSeen(second.seen); return { ...base, state: 'other_crop', bars: [], crop: { name: c ? both(c.bn, c.en) : both('অন্য কিছু', 'something else'), how: 'other', chosen, switchTo: c?.known ? c.id : null } }; }
  // the phone's crop check refused the photo and nobody has overruled it
  if (gate && !gate.ok && !vote?.crop_ok) { const c = cropSeen(gate.seen); return { ...base, state: 'other_crop', bars: [], crop: { name: c ? both(c.bn, c.en) : both('অন্য কিছু', 'something else'), how: 'other', chosen, switchTo: c?.known && gate.seen !== 'insect' ? c.id : null } }; }
  if (second?.healthy || (!vote && !guessed && phone?.healthy && (phone.sure || phone.gated))) return { ...base, state: 'healthy', sure: second?.healthy ? 'both' : phone.sure ? 'likely' : 'possible', by: second?.healthy ? 'both' : 'phone' };
  const top = phone && !phone.withheld ? phone.top ?? phone.ranked?.[0] ?? null : null, phoneNames = Boolean(top && !phone.healthy && (phone.sure || phone.gated) && !(guessed && !vote?.crop_ok));
  const pick = second?.named ? { p: second.named, sure: second.level === 'agree' ? 'both' : 'possible', by: second.level === 'agree' ? 'both' : 'online', record: second.record }
    // the online look leans to another name: a phone guess below its own cut-off is not put above it (banana, 26 Dec 2026)
    : phoneNames && !second?.maybe ? { p: top, sure: phone.sure ? 'likely' : 'possible', by: 'phone', record: null } : null;
  const steps = isHarvest(farmCrop) ? null : ladder(farmCrop, phone);
  // the sort of problem and the shared steps come from the phone model's own names: they are said only of a name that fits them
  const fits = (id) => !steps?.kind || kindOfClass(farmCrop, id) === steps.kind.id;
  const said = pick?.p.id ?? (second?.conflict ? second.maybe.id : null);
  const more = { sick: steps?.sick ?? null, kind: steps?.kind && (!said || fits(said)) ? KINDS[steps.kind.id] : null };
  if (!pick) {
    const rival = second?.conflict && top && !phone.healthy && !isHealthyClass(top.id) ? { id: top.id, bn: top.bn, en: top.en } : null;
    const now = rival && !fits(second.maybe.id) ? [] : steps?.steps ?? [];
    // one suggestion and nobody against it: its advice is given with an "if", so the farmer never leaves with empty hands
    const maybe = second?.maybe && !second.conflict ? stepsFor(farmCrop, second.maybe.id) : null, ifIt = maybe && maybe.now.length + maybe.medicine.length + maybe.next.length ? second.maybe : null;
    return { ...base, ...more, state: 'unsure', steps: ifIt ? maybe : { ...NO_STEPS, now }, ifIt, shared: !ifIt && now.length > 0,
      note: second?.maybe ? { conflict: Boolean(second.conflict), maybe: second.maybe, ...(rival ? { rival } : {}) } : null };
  }
  const st = stepsFor(farmCrop, pick.p.id), problem = { id: pick.p.id, bn: pick.p.bn, en: pick.p.en };
  const shared = !st.now.length && Boolean(steps?.steps?.length) && fits(pick.p.id);
  return { ...base, ...more, state: 'named', problem, sure: pick.sure, by: pick.by, record: pick.record, card: diseaseCard(farmCrop, pick.p.id), steps: shared ? { ...st, now: steps.steps } : st, shared,
    // two names on one screen are explained, never left for the farmer to puzzle out
    note: pick.by === 'online' && phoneNames && top.id !== pick.p.id ? { conflict: true, maybe: { id: top.id, bn: top.bn, en: top.en }, phone: true } : null };
}
