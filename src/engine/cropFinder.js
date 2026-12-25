// "Which crop is this?" when the farmer did not choose one: the phone's own crop check and the online look, asked at the same moment
// and put together. Pure. It names a crop only when the two agree or one is sure and the other does not say something else;
// otherwise the likeliest is a 'guess': the answer goes on with it by itself, says it is not certain, and the others stand beside it
// for one tap (the owner's wish, 26 Dec 2026: nobody is asked before the answer). A crop found this way is still checked again by the answer itself
// (engine/doctorAnswer.js), and the farmer can always change it.
import { GATE_NAMES } from './cropModels.js';
import { NEW_CROP_LIST } from './newCropNames.js';

const NOT_CROPS = new Set(['insect', 'other_plant', 'not_plant']);
export const cropNameOf = (id) => GATE_NAMES[id] ?? NEW_CROP_LIST.find((c) => c.id === id)?.name ?? null;
const isCrop = (id) => Boolean(id) && !NOT_CROPS.has(id) && Boolean(cropNameOf(id));

/**
 * phone: { ranked: [{ id, prob }], sure } of the phone's crop check, or null; online: { crops: [ids, likeliest first], sure } or null.
 * -> { state: 'found', crop, how: 'both'|'online'|'phone'|'guess', choices } | { state: 'choose', choices: [] } | { state: 'no_plant', choices: [] } | { state: 'nobody', choices: [] }
 */
export function findCrop(phone, online) {
  if (!phone && !online) return { state: 'nobody', choices: [] };
  const p = phone?.sure ? phone.ranked?.[0]?.id ?? null : null, o = online?.crops?.[0] ?? null;
  const choices = [...new Set([...(online?.crops ?? []), ...(phone?.ranked ?? []).filter((r) => r.prob >= 0.1).map((r) => r.id)])].filter(isCrop).slice(0, 4);
  if (o === 'not_plant' && (!isCrop(p))) return { state: 'no_plant', choices: [] };
  if (!online && p === 'not_plant') return { state: 'no_plant', choices: [] };
  const found = (crop, how) => ({ state: 'found', crop, how, choices });
  if (isCrop(o) && (o === p || o === phone?.ranked?.[0]?.id)) return found(o, 'both');
  if (isCrop(o) && online.sure && !isCrop(p)) return found(o, 'online');
  if (!online && isCrop(p)) return found(p, 'phone');
  return choices.length ? found(choices[0], 'guess') : { state: 'choose', choices };
}
