// Which crop does a crop check (gate) see? Scores the shipped one or a candidate on photos neither learned from:
// scripts/eval/crop_photos.json (iNaturalist, whole plants) and scripts/eval/doctor_web_photos.json (sick leaves).
//   node scripts/eval/gate_compare.mjs <folder with gate_doctor.onnx and gate_labels.json> [--part 0/3] [--json out.json]
import * as ort from 'onnxruntime-node';
import sharp from 'sharp';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { softmax } from '../../src/engine/doctorModel.js';

const ROOT = new URL('../../', import.meta.url).pathname, args = process.argv.slice(2), opt = (k) => (args.includes(k) ? args[args.indexOf(k) + 1] : null);
const CACHE = process.env.PHOTO_CACHE?.replace(/\/?$/, '/') ?? `${ROOT}.cache/`; // a worktree has no photos of its own
const [part, parts] = (opt('--part') ?? '0/1').split('/').map(Number), dir = args[0].replace(/\/?$/, '/');
const list = (set, file, folder) => JSON.parse(readFileSync(`${ROOT}scripts/eval/${file}`, 'utf8')).photos.map((p) => ({ set, id: p.id, crop: p.crop, split: p.split ?? null, path: `${CACHE}${folder}/${p.id}.jpg` }));
const photos = [...list('crop', 'crop_photos.json', 'crop_photos'), ...list('web', 'doctor_web_photos.json', 'web_photos/photos')].filter((p) => existsSync(p.path)).filter((_, i) => i % parts === part);
const L = JSON.parse(readFileSync(`${dir}gate_labels.json`, 'utf8')), s = await ort.InferenceSession.create(`${dir}gate_doctor.onnx`, { intraOpNumThreads: 2 }), z = L.size;
const rows = [];
for (const p of photos) {
  const d = await sharp(p.path).rotate().removeAlpha().toColourspace('srgb').resize(z, z, { fit: 'cover' }).raw().toBuffer(), t = new Float32Array(3 * z * z);
  for (let i = 0; i < z * z; i++) for (let c = 0; c < 3; c++) t[c * z * z + i] = (d[i * 3 + c] / 255 - L.mean[c]) / L.std[c];
  const pr = softmax(Array.from((await s.run({ [s.inputNames[0]]: new ort.Tensor('float32', t, [1, 3, z, z]) }))[s.outputNames[0]].data));
  const order = pr.map((x, i) => [L.classes[i], x]).sort((a, b) => b[1] - a[1]);
  rows.push({ ...p, path: undefined, known: L.classes.includes(p.crop), cut: L.cut, top: order.slice(0, 3).map(([c, x]) => [c, +x.toFixed(4)]) });
}
const n = (xs, f) => `${xs.filter(f).length}/${xs.length}`;
for (const set of ['crop', 'web']) { const x = rows.filter((r) => r.set === set && r.known); console.log(set, 'known crops', n(x, (r) => r.top[0][0] === r.crop), 'in first 3', n(x, (r) => r.top.some(([c]) => c === r.crop))); }
if (opt('--json')) writeFileSync(opt('--json'), JSON.stringify(rows));
