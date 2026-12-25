// The on-phone Crop Doctor pipeline, shared by the Crop Doctor page (components/doctor/PhoneCropModel.jsx) and Chakra
// (components/chakra/useChakra.js sendPhoto), so both run the same checks in the same order:
//   1. photo quality (engine/photoQuality.js): a photo too dark, blurred or small is not guessed at;
//   2. the crop check (gate model): no disease is named on a photo of another crop;
//   3. the crop's own model at its validation cut-off, then the per-disease 95% gate (cropModels.gatedAnswer).
// The photo never leaves the phone. Browser only (Image, canvas, onnxruntime-web).
import { photoQuality, fitSide } from '../engine/photoQuality';
import { phoneModels, namesFor, gateVerdict, fileVersion, GATE_NAMES, MODEL_FOR, classGate, gatedAnswer, isHarvest, harvestAnswer } from '../engine/cropModels';

const RESULT_FILES = import.meta.glob('../data/models/colab/doctor_*_results.json', { eager: true });
export const MODELS = phoneModels(RESULT_FILES);
// per-disease gate: a class is named on its own only when its held-back sure answers reached 95% (cropModels.classGate)
export const CLASS_GATES = Object.fromEntries(Object.entries(RESULT_FILES).map(([, m]) => {
  const g = classGate(m?.default ?? m);
  return g ? [g.crop, g] : null;
}).filter(Boolean));

export const hasPhoneModel = (crop) => Boolean(MODELS[MODEL_FOR[crop]]);

/** The same photo check as Crop Guardian (engine/photoQuality.js), on the photo the model will see. */
export async function qualityOf(dataUrl) {
  const im = new Image(); im.src = dataUrl; await im.decode();
  const { width, height } = fitSide(im.naturalWidth, im.naturalHeight);
  const cv = document.createElement('canvas'); cv.width = width; cv.height = height;
  const ctx = cv.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(im, 0, 0, width, height);
  return photoQuality(ctx.getImageData(0, 0, width, height), { width: im.naturalWidth, height: im.naturalHeight });
}

/**
 * Runs the pipeline for one model ('rice', 'wheat', ..., or 'pest'). Returns { quality, gate, phone } where any step
 * that stopped the run leaves the later ones null, or null when this phone has no model for it. `cropKnown` skips the crop
 * check: the second look saw this very crop (engine/secondLook.js), which it gets right far more often than the check does.
 */
export async function runPhoneModel(dataUrl, model, { cropKnown = false } = {}) {
  const rec = MODELS[model];
  if (!rec || !dataUrl) return null;
  const { checkCropPhoto } = await import('./tomatoDoctor');
  const quality = await qualityOf(dataUrl).catch(() => null);
  if (quality?.verdict === 'retake') return { quality, gate: null, phone: null };
  // the crop check knows leaves and plants; a harvest model tells for itself when the photo is something else
  const harvest = isHarvest(model);
  const gate = MODELS.gate && !cropKnown && !harvest
    ? gateVerdict(model, await checkCropPhoto(dataUrl, 'gate', { cut: MODELS.gate.cut ?? Infinity, names: GATE_NAMES, version: fileVersion(MODELS, 'gate') }))
    : null;
  if (gate && !gate.ok) return { quality, gate, phone: null };
  const read = await checkCropPhoto(dataUrl, rec.shared?.file ?? model,
    { cut: rec.cut ?? Infinity, names: namesFor(model, rec.classes), version: fileVersion(MODELS, rec.shared?.file ?? model), only: rec.shared && { at: rec.shared.at, classes: rec.classes } });
  if (harvest) {
    const { notThis, res } = harvestAnswer(read);
    return notThis ? { quality, gate: { ok: false, seen: 'other_plant', harvest: true }, phone: null } : { quality, gate: null, phone: gatedAnswer(res, CLASS_GATES[model]) };
  }
  return { quality, gate, phone: gatedAnswer(read, CLASS_GATES[model]) };
}

/** The phone's own crop check in full: { ranked: [{ id, prob }], sure } (sure as the check of a chosen crop counts it), or null. */
export async function cropRead(dataUrl) {
  if (!MODELS.gate) return null;
  const { checkCropPhoto } = await import('./tomatoDoctor');
  const res = await checkCropPhoto(dataUrl, 'gate', { cut: MODELS.gate.cut ?? Infinity, names: GATE_NAMES, version: fileVersion(MODELS, 'gate') });
  return res?.ranked?.length ? { ranked: res.ranked.map(({ id, prob }) => ({ id, prob })), sure: !gateVerdict(null, res).unsure } : null;
}

/** Which crop the phone's own crop check sees in a photo (an id of GATE_NAMES), or null when it cannot tell. */
export async function cropInPhoto(dataUrl) {
  if (!MODELS.gate) return null;
  const { checkCropPhoto } = await import('./tomatoDoctor');
  const res = await checkCropPhoto(dataUrl, 'gate', { cut: MODELS.gate.cut ?? Infinity, names: GATE_NAMES, version: fileVersion(MODELS, 'gate') });
  const v = gateVerdict(null, res);
  return v.unsure ? null : v.seen ?? null;
}
/** Starts the downloads a photo will need: the crop check and, when the crop is known, its model. Failures are met again, and told, later. */
export async function warmPhone(model = null) {
  const { warmModel } = await import('./tomatoDoctor');
  for (const m of [!isHarvest(model) && MODELS.gate && 'gate', MODELS[model] && (MODELS[model].shared?.file ?? model)]) if (m) warmModel(m, fileVersion(MODELS, m)).catch(() => {});
}

/** The farm crop's own model (rice for every rice season), or null. */
export const runForCrop = (dataUrl, farmCrop) => runPhoneModel(dataUrl, MODEL_FOR[farmCrop]);
