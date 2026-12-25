// Runs the Crop Doctor's phone models in the browser: public/models/doctor/<crop>_doctor.onnx + <crop>_labels.json (trained by
// notebooks/local/run_doctor_crops.py), called through src/ai/phoneDoctor.js. (The file is named after the first one, tomato.)
// ONNX Runtime Web on the CPU (WebAssembly), fetched on first use and then kept by public/sw.js, so it also works in
// airplane mode; WebGPU took up to 100 s to start in a test browser (11 Dec 2026). The photo never leaves the device.
import { readOut, centreCrop, toTensor } from '../engine/doctorModel.js';
import { loadOrt } from './ort.js';

const BASE = `${import.meta.env.BASE_URL}models/doctor/`;
const loadImage = (src) => new Promise((resolve, reject) => {
  const im = new Image();
  im.onload = () => resolve(im);
  im.onerror = () => reject(new Error('image'));
  im.src = src;
});

// one session per model; class names come from src/engine/cropModels.js
const cropReady = {};
async function cropSession(crop, version) {
  const v = version ? `?v=${version}` : '';
  if (!cropReady[crop]) {
    cropReady[crop] = (async () => {
      const [ort, labels] = await Promise.all([
        loadOrt(),
        fetch(`${BASE}${crop}_labels.json${v}`).then((r) => { if (!r.ok) throw new Error('labels'); return r.json(); }),
      ]);
      return { ort, labels, s: await ort.InferenceSession.create(`${BASE}${crop}_doctor.onnx${v}`, { executionProviders: ['wasm'] }) };
    })();
    cropReady[crop].catch(() => { delete cropReady[crop]; });
  }
  return cropReady[crop];
}

export const warmModel = (crop, version) => cropSession(crop, version);

/** Run one crop's phone model on a photo (data URL); `names` from cropModels.namesFor(). Returns readOut()'s answer.
 *  `only` ({ at, classes }) reads one crop out of the network shared by many crops: its own classes and no others. */
export async function checkCropPhoto(dataUrl, crop, { cut, names, only, version } = {}) {
  const { ort, labels, s } = await cropSession(crop, version);
  const im = await loadImage(dataUrl);
  const size = labels.size ?? 224;
  const { sx, sy, sw, sh } = centreCrop(im.naturalWidth, im.naturalHeight);
  const c = document.createElement('canvas');
  c.width = size; c.height = size;
  const ctx = c.getContext('2d');
  ctx.drawImage(im, sx, sy, sw, sh, 0, 0, size, size);
  const data = toTensor(ctx.getImageData(0, 0, size, size).data, size, labels.mean, labels.std);
  const out = await s.run({ [s.inputNames[0]]: new ort.Tensor('float32', data, [1, 3, size, size]) });
  const all = out[s.outputNames[0]].data;
  return { ...readOut(only ? only.at.map((i) => all[i]) : all, only ? only.classes : labels.classes, { cut: cut ?? Infinity, names }), model: labels.model };
}
