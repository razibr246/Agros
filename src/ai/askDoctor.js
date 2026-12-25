// One photo, both of the Crop Doctor's opinions at the same moment: Agros's own phone model and the online second look
// (api/_secondlook.js), joined by engine/doctorAnswer.js. The Crop Doctor page draws the two as they arrive
// (components/doctor/PhoneCropModel.jsx); the Chakra chat asks here and waits for one answer.
import { runPhoneModel } from './phoneDoctor';
import { MODEL_FOR, baseCrop } from '../engine/cropModels';
import { problemsFor, asCloud, cropSeen } from '../engine/secondLook';
import { doctorAnswer } from '../engine/doctorAnswer';
import { visualEvidence } from '../engine/visualEvidence';

export const lookOnline = async (img, farmCrop, signal) => {
  const r = await fetch(`${import.meta.env.BASE_URL || './'}api/secondlook`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, signal,
    body: JSON.stringify({ image: img.split(',').pop(), crop: baseCrop(farmCrop), known: problemsFor(farmCrop) }),
  });
  const j = (r.headers.get('content-type') || '').includes('json') ? await r.json() : null;
  if (!r.ok || !j || !('pick' in j)) throw new Error(String(r.status));
  return j;
};

/** The evidence record of one joint answer, the same for the page and the chat. */
export const evidenceOf = (farmCrop, a, out, vote) => visualEvidence({ crop: farmCrop, quality: out?.quality ?? null, gate: vote?.crop_ok ? null : out?.gate ?? null, phone: out?.phone ?? null, cloud: asCloud(a.second) });

async function once(img, farmCrop, online) {
  const model = MODEL_FOR[farmCrop] ?? farmCrop, ctl = new AbortController(), timer = setTimeout(() => ctl.abort(), 60_000);
  const lookP = online && problemsFor(farmCrop).length ? lookOnline(img, farmCrop, ctl.signal).catch(() => null) : Promise.resolve(null);
  let out = await runPhoneModel(img, model).catch(() => null);
  if (out?.quality?.verdict === 'retake') ctl.abort(); // a photo nobody can read is not judged by anyone
  const vote = await lookP;
  clearTimeout(timer);
  // the crop check misses many real photos of the right crop: when the online look sees this very crop, the crop's own model reads it after all
  if (vote?.crop_ok && out?.gate && !out.gate.ok) { const again = await runPhoneModel(img, model, { cropKnown: true }).catch(() => null); if (again) out = { ...again, gate: null }; }
  return { crop: farmCrop, out, vote };
}

/**
 * riceNow: this season's rice, for "rice" seen in a photo. mayMove: the farmer did not name the crop, so the phone's own crop check
 * says which it is before the online look is asked (one online look, not two), and the online look may still correct it once.
 * -> { crop, out, vote, a, visual } or null when neither could look.
 */
export async function askDoctor(img, farmCrop, { online = true, mayMove = false, riceNow = 'boro' } = {}) {
  const season = (id) => (id === 'rice' ? riceNow : id);
  let crop = farmCrop;
  if (mayMove) {
    const seen = await runPhoneModel(img, MODEL_FOR[farmCrop] ?? farmCrop).then((o) => (o?.gate && !o.gate.ok ? cropSeen(o.gate.seen) : null)).catch(() => null);
    if (seen?.known && MODEL_FOR[seen.id]) crop = season(seen.id);
  }
  let r = await once(img, crop, online), a = doctorAnswer(r.crop, r.out, r.vote);
  const to = season(a.crop.switchTo);
  if (mayMove && a.state === 'other_crop' && to && to !== crop) {
    const next = await once(img, to, online), b = doctorAnswer(next.crop, next.out, next.vote);
    if (b.state !== 'other_crop' && (next.out || next.vote)) { r = next; a = b; }
  }
  if (!r.out && !r.vote) return null;
  return { ...r, a, visual: evidenceOf(r.crop, a, r.out, r.vote) };
}
