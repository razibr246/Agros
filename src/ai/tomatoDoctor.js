// The tomato leaf model running on the phone itself: public/models/doctor/tomato_doctor.onnx (MobileNetV3-Large,
// trained by notebooks/local/run_doctor.py on PlantVillage lab photos plus PlantDoc field photos; scores in
// src/data/models/colab/doctor_colab_results.json). ONNX Runtime Web on the CPU (WebAssembly), fetched on first use and then
// kept by public/sw.js, so it also works in airplane mode. The photo never leaves the device.
// The answer is read by src/engine/doctorModel.js (pure, tested): it names a class only at the cut-off the page passes
// (the one measured to be right 95% of the time on field photos, or none).
import { readOut, centreCrop, toTensor } from '../engine/doctorModel.js';

const ORT_VERSION = '1.29.0';
const BASE = `${import.meta.env.BASE_URL}models/doctor/`;
let ready = null;

async function session() {
  if (!ready) {
    ready = (async () => {
      const cdn = `https://cdn.jsdelivr.net/npm/onnxruntime-web@${ORT_VERSION}/dist/`;
      const [ort, labels] = await Promise.all([
        import(/* @vite-ignore */ `${cdn}ort.wasm.min.mjs`),
        fetch(`${BASE}labels.json`).then((r) => { if (!r.ok) throw new Error('labels'); return r.json(); }),
      ]);
      ort.env.wasm.wasmPaths = cdn;
      // CPU (WebAssembly) only: for one 224 px photo it answers in about a second, while starting WebGPU took up to
      // 100 s in a test browser offline (11 Dec 2026), too slow for a farmer waiting on a field.
      try { return { ort, labels, s: await ort.InferenceSession.create(`${BASE}tomato_doctor.onnx`, { executionProviders: ['wasm'] }) }; } catch { /* below */ }
      throw new Error('The tomato model could not start on this device');
    })();
    ready.catch(() => { ready = null; });
  }
  return ready;
}

const loadImage = (src) => new Promise((resolve, reject) => {
  const im = new Image();
  im.onload = () => resolve(im);
  im.onerror = () => reject(new Error('image'));
  im.src = src;
});

/** Run the model on a photo (data URL). Returns readOut()'s answer plus the run name from labels.json. */
export async function checkTomatoLeaf(dataUrl, { cut } = {}) {
  const { ort, labels, s } = await session();
  const im = await loadImage(dataUrl);
  const size = labels.size ?? 224;
  const { sx, sy, sw, sh } = centreCrop(im.naturalWidth, im.naturalHeight);
  const c = document.createElement('canvas');
  c.width = size; c.height = size;
  const ctx = c.getContext('2d');
  ctx.drawImage(im, sx, sy, sw, sh, 0, 0, size, size);
  const data = toTensor(ctx.getImageData(0, 0, size, size).data, size, labels.mean, labels.std);
  const input = new ort.Tensor('float32', data, [1, 3, size, size]);
  const out = await s.run({ [s.inputNames[0]]: input });
  const logits = out[s.outputNames[0]].data;
  return { ...readOut(logits, labels.classes, cut === undefined ? {} : { cut }), model: labels.model };
}

// Other crops' phone models (wheat, mustard: notebooks/local/run_doctor_crops.py): <crop>_doctor.onnx + <crop>_labels.json
// in the same folder, one session per crop, loaded the same way. Class names come from src/engine/cropModels.js.
const cropReady = {};
async function cropSession(crop) {
  if (!cropReady[crop]) {
    cropReady[crop] = (async () => {
      const cdn = `https://cdn.jsdelivr.net/npm/onnxruntime-web@${ORT_VERSION}/dist/`;
      const [ort, labels] = await Promise.all([
        import(/* @vite-ignore */ `${cdn}ort.wasm.min.mjs`),
        fetch(`${BASE}${crop}_labels.json`).then((r) => { if (!r.ok) throw new Error('labels'); return r.json(); }),
      ]);
      ort.env.wasm.wasmPaths = cdn;
      return { ort, labels, s: await ort.InferenceSession.create(`${BASE}${crop}_doctor.onnx`, { executionProviders: ['wasm'] }) };
    })();
    cropReady[crop].catch(() => { delete cropReady[crop]; });
  }
  return cropReady[crop];
}

/** Run one crop's phone model on a photo (data URL); `names` from cropModels.namesFor(). Returns readOut()'s answer.
 *  `only` ({ at, classes }) reads one crop out of the network shared by many crops: its own classes and no others. */
export async function checkCropPhoto(dataUrl, crop, { cut, names, only } = {}) {
  const { ort, labels, s } = await cropSession(crop);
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
