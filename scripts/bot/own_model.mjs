// Agros's own photo models in Agros Bot (public/models/doctor/, the ones the phone runs), on this computer: first the crop
// check, then the crop's model. The cloud doctor then checks the answer (src/engine/botMedia.js photoAnswer). Same preparation as src/ai/tomatoDoctor.js: centre crop, resize, normalise.
// The photo goes nowhere. Returns null when there is no model for the crop, or when it was more often wrong than right on field photos.
import { readFileSync, existsSync } from 'node:fs';
import { photoQuality, fitSide } from '../../src/engine/photoQuality.js';
import { readOut, centreCrop, toTensor } from '../../src/engine/doctorModel.js';
import { keyOf } from '../../src/engine/botMedia.js';
import { phoneModels, namesFor, classGate, MODEL_FOR, GATE_NAMES, gateVerdict } from '../../src/engine/cropModels.js';

const ROOT = new URL('../../', import.meta.url);
const read = (p) => JSON.parse(readFileSync(new URL(p, ROOT), 'utf8'));
const sessions = new Map();

export async function ownModel(bytes, farmCrop) {
  const model = MODEL_FOR[farmCrop];
  if (!model) return null;
  const file = `src/data/models/colab/doctor_${model}_results.json`;
  if (!existsSync(new URL(file, ROOT))) return null;
  const res = read(file), rec = phoneModels({ [file]: res })[model];
  if (!rec || rec.cut == null || classGate(res)?.field?.unfit) return null;
  const cut = rec.cut, names = namesFor(model, rec.classes);
  const gateFile = 'src/data/models/colab/doctor_gate_results.json', gate = phoneModels({ [gateFile]: read(gateFile) }).gate;
  const plant = gateVerdict(model, await run(bytes, 'gate', gate.cut ?? Infinity, GATE_NAMES));
  if (!plant.ok) return { otherPlant: true, sure: false };
  const r = await run(bytes, rec.shared?.file ?? model, cut, names, rec.shared && { ...rec.shared, classes: rec.classes }), top = r?.ranked[0];
  return r && { sure: r.sure, healthy: r.healthy, key: keyOf(farmCrop, top.id), prob: top.prob };
}

/** `only` ({ at, classes }): one crop's own places in the network that 26 crops share. */
async function run(bytes, model, cut, names, only = null) {
  if (!sessions.has(model)) {
    const [{ default: ort }, { default: sharp }] = await Promise.all([import('onnxruntime-node'), import('sharp')]);
    const labels = read(`public/models/doctor/${model}_labels.json`);
    sessions.set(model, { ort, sharp, labels, s: await ort.InferenceSession.create(new URL(`public/models/doctor/${model}_doctor.onnx`, ROOT).pathname) });
  }
  const { ort, sharp, labels, s } = sessions.get(model), size = labels.size ?? 224;
  const { data: up, info } = await sharp(bytes).rotate().toColourspace('srgb').removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const { sx, sy, sw, sh } = centreCrop(info.width, info.height);
  const rgba = await sharp(up, { raw: { width: info.width, height: info.height, channels: info.channels } })
    .extract({ left: sx, top: sy, width: sw, height: sh }).resize(size, size, { kernel: 'linear' }).ensureAlpha().raw().toBuffer();
  const out = await s.run({ [s.inputNames[0]]: new ort.Tensor('float32', toTensor(rgba, size, labels.mean, labels.std), [1, 3, size, size]) });
  const all = out[s.outputNames[0]].data;
  return readOut(only ? only.at.map((i) => all[i]) : all, only ? only.classes : labels.classes, { cut, names });
}

const LONGEST = 1568; // px, what the Crop Doctor page sends
/** A picture sent as a file (camera size, PNG, WebP) as the JPEG every agent reads, without its place and camera details.
 *  A JPEG that is already small enough comes back untouched. Throws on anything that is not a picture. */
export async function asJpeg(bytes) {
  const { default: sharp } = await import('sharp');
  const m = await sharp(bytes).metadata();
  if (!['jpeg', 'png', 'webp'].includes(m.format)) throw new Error('not a photo');
  if (m.format === 'jpeg' && !m.exif && Math.max(m.width, m.height) <= LONGEST && bytes.length < 2e6) return bytes;
  return sharp(bytes).rotate().resize(LONGEST, LONGEST, { fit: 'inside', withoutEnlargement: true }).flatten({ background: '#fff' }).jpeg({ quality: 88 }).toBuffer();
}

/** The Crop Doctor page's own photo check. `tips`: what to change when a photo is too dark, blurred or tiny to judge, else
 *  null. `small`: a clear photo below the page's size limit; it is still looked at (Telegram sends saved pictures small). */
const SMALLEST = 160; // px on the shorter side; under this nobody is asked
export async function photoCheck(bytes) {
  const { default: sharp } = await import('sharp');
  const { data, info } = await sharp(bytes).rotate().toColourspace('srgb').ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const { width, height } = fitSide(info.width, info.height);
  const small = await sharp(data, { raw: { width: info.width, height: info.height, channels: info.channels } }).resize(width, height, { fit: 'fill', kernel: 'linear' }).raw().toBuffer();
  const { reasons } = photoQuality({ data: small, width, height }, { width: info.width, height: info.height });
  const tiny = reasons.some((r) => r.id === 'tiny'), block = ['dark', 'glare', 'blur']; // not 'clipped': 8 of 69 field photos have a white background and were still read well
  if (tiny && Math.min(info.width, info.height) < SMALLEST) block.push('tiny');
  const bad = reasons.filter((r) => block.includes(r.id));
  return { tips: bad.length ? bad.map((r) => r.bn) : null, small: tiny };
}
