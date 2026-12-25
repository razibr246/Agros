// One photo, both of the Crop Doctor's opinions at the same moment: Agros's own phone model and the online second look
// (api/_secondlook.js), joined by engine/doctorAnswer.js. The Crop Doctor page draws the two as they arrive
// (components/doctor/PhoneCropModel.jsx); the Chakra chat asks here, gets the first useful answer, and the fuller one after it (`late`).
import { runPhoneModel, cropInPhoto, warmPhone } from './phoneDoctor';
import { MODEL_FOR, baseCrop } from '../engine/cropModels';
import { problemsFor, asCloud, cropSeen } from '../engine/secondLook';
import { firstUseful, earlyVote, cropGuessed } from '../engine/firstUseful';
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

/** Which crop the online look sees, when the farmer did not say: { crops, sure }. */
export const findOnline = async (img, signal) => {
  const r = await fetch(`${import.meta.env.BASE_URL || './'}api/secondlook`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, signal, body: JSON.stringify({ image: img.split(',').pop(), find: true }) });
  const j = (r.headers.get('content-type') || '').includes('json') ? await r.json() : null;
  if (!r.ok || !Array.isArray(j?.crops)) throw new Error(String(r.status));
  return j;
};

/** The evidence record of one joint answer, the same for the page and the chat. */
export const evidenceOf = (farmCrop, a, out, vote) => visualEvidence({ crop: farmCrop, quality: out?.quality ?? null, gate: vote?.crop_ok ? null : out?.gate ?? null, phone: out?.phone ?? null, cloud: asCloud(a.second) });

// How long one opinion waits for the other: a phone's first photo downloads its models (34 MB each), and the online look is sometimes slow.
const WAIT_PHONE = 3_000, WAIT_ONLINE = 12_000, WAIT_CROP = 1_500;

/** Both opinions, or the first useful one after a short wait; then `late` resolves to both (or null when nothing more came). */
async function once(img, farmCrop, online, { mayMove = false, stop = null } = {}) {
  const model = MODEL_FOR[farmCrop] ?? farmCrop, ctl = new AbortController(), timer = setTimeout(() => ctl.abort(), 60_000);
  stop?.addEventListener('abort', () => ctl.abort());
  const lookP = (online && problemsFor(farmCrop).length ? lookOnline(img, farmCrop, ctl.signal).catch(() => null) : Promise.resolve(null)).finally(() => clearTimeout(timer));
  const phoneP = runPhoneModel(img, model).catch(() => null).then((out) => { if (out?.quality?.verdict === 'retake') ctl.abort(); return out; }); // a photo nobody can read is not judged by anyone
  // the crop check misses many real photos of the right crop: when the online look sees this very crop, the crop's own model reads it after all
  const join = async (out, vote) => {
    if (vote?.crop_ok && out?.gate && !out.gate.ok) { const again = await runPhoneModel(img, model, { cropKnown: true }).catch(() => null); if (again) out = { ...again, gate: null }; }
    return { crop: farmCrop, out, vote };
  };
  const { a: out, b: vote, late } = await firstUseful(phoneP, lookP, { waitA: (v) => (mayMove && v.crop_ok === false ? 0 : WAIT_PHONE), waitB: WAIT_ONLINE });
  const now = await (late && !out ? { crop: farmCrop, out: null, vote } : join(out, vote));
  return { ...now, late: late ? late.then((x) => (x ? join(x.a, x.b) : null)) : null };
}

const answerOf = (r) => { const a = doctorAnswer(r.crop, r.out, r.vote); return { ...r, a, visual: evidenceOf(r.crop, a, r.out, r.vote) }; };
const within = (p, ms) => Promise.race([p, new Promise((done) => { setTimeout(done, ms, null); })]);

/** The farmer has picked a photo: the crop check, and the crop's model when the crop is known, start to download at once. */
export function warmDoctor(farmCrop = null) { if (!navigator.connection?.saveData) warmPhone(farmCrop && (MODEL_FOR[farmCrop] ?? farmCrop)); }

/**
 * riceNow: this season's rice, for "rice" seen in a photo. mayMove: the farmer did not name the crop, so the phone's own crop check
 * says which it is before the online look is asked (one online look, not two), and the online look may still correct it once.
 * -> { crop, out, vote, a, visual, guessed, late } or null when neither could look. `late`: null, or a promise of the fuller answer (or null).
 */
export async function askDoctor(img, farmCrop, { online = true, mayMove = false, riceNow = 'boro' } = {}) {
  const season = (id) => (id === 'rice' ? riceNow : id);
  let crop = farmCrop, r = null;
  // the phone's own crop check, when the farmer did not name the crop: another crop that has a model here, or null
  const check = mayMove ? cropInPhoto(img).then(cropSeen).then((x) => (x?.known && MODEL_FOR[x.id] && MODEL_FOR[x.id] !== MODEL_FOR[farmCrop] ? season(x.id) : null)).catch(() => null) : null;
  let checkedAs = null; // the crop the phone's check named
  if (check) crop = await (online ? within(check, WAIT_CROP) : check) ?? farmCrop;
  if (crop !== farmCrop) checkedAs = crop;
  if (check && crop === farmCrop) { // still downloading, so look at once as the field's crop; a check that then sees another crop stops that look
    const stop = new AbortController(), other = check.then((x) => x ?? new Promise(() => {}));
    const got = await Promise.race([once(img, crop, online, { mayMove, stop: stop.signal }), other]);
    if (typeof got === 'string') { stop.abort(); crop = checkedAs = got; } else r = answerOf(got.late && !got.out ? { ...got, vote: earlyVote(got.vote) } : got);
  }
  r ??= answerOf(await once(img, crop, online, { mayMove }));
  // either model may say it is another crop: read it once more as that crop
  let moved = false;
  const follow = async (x) => {
    const to = season(x.a.crop.switchTo);
    if (!mayMove || moved || x.a.state !== 'other_crop' || !to || to === crop) return x;
    moved = true;
    checkedAs = to;
    const next = answerOf(await once(img, to, online));
    return next.a.state !== 'other_crop' && (next.out || next.vote) ? next : x;
  };
  const later = (x) => (x.late ? x.late.then(async (y) => {
    if (!y) return null;
    const z = await follow(answerOf(y));
    return z.late ? await z.late.then((w) => w && answerOf(w)) ?? z : z; // the card is put right once, with everything in
  }).catch(() => null) : null);
  const mark = (x) => x && { ...x, guessed: cropGuessed(mayMove, x.crop, x.out, checkedAs) };
  r = mark(await follow(r));
  if (!r.out && !r.vote) return null;
  return { ...r, late: later(r)?.then(mark) ?? null };
}
