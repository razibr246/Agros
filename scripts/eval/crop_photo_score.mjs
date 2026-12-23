// Does the phone know which crop a photo shows? Runs the crop check (gate) and the network shared by the 26 newer crops
// ("many", its probabilities added up per crop) on scripts/eval/crop_photos.json: whole plants, flowers and fruit as well
// as leaves. Run: node scripts/eval/crop_photo_score.mjs [--json out.json]     (photos: scripts/fetch/crop_photos.mjs)
import * as ort from 'onnxruntime-node';
import sharp from 'sharp';
import fs from 'node:fs';
import { softmax } from '../../src/engine/doctorModel.js';

const ROOT = new URL('../../', import.meta.url).pathname, M = `${ROOT}public/models/doctor/`;
const photos = JSON.parse(fs.readFileSync(`${ROOT}scripts/eval/crop_photos.json`, 'utf8')).photos.filter((p) => fs.existsSync(`${ROOT}.cache/crop_photos/${p.id}.jpg`));
const load = async (n) => ({ L: JSON.parse(fs.readFileSync(`${M}${n}_labels.json`, 'utf8')), s: await ort.InferenceSession.create(`${M}${n}_doctor.onnx`, { intraOpNumThreads: 4 }) });
const [gate, many] = await Promise.all([load('gate'), load('many')]);
async function run({ L, s }, d, z) {
  const t = new Float32Array(3 * z * z);
  for (let i = 0; i < z * z; i++) for (let c = 0; c < 3; c++) t[c * z * z + i] = (d[i * 3 + c] / 255 - L.mean[c]) / L.std[c];
  return softmax(Array.from((await s.run({ [s.inputNames[0]]: new ort.Tensor('float32', t, [1, 3, z, z]) }))[s.outputNames[0]].data));
}
const rows = [];
for (const p of photos) {
  const img = sharp(`${ROOT}.cache/crop_photos/${p.id}.jpg`).rotate().removeAlpha().toColourspace('srgb');
  const at = async (z) => img.clone().resize(z, z, { fit: 'cover' }).raw().toBuffer();
  const g = await run(gate, await at(gate.L.size), gate.L.size), m = await run(many, await at(many.L.size), many.L.size), crops = {};
  m.forEach((x, i) => { const c = many.L.classes[i].split(':')[0]; crops[c] = (crops[c] ?? 0) + x; });
  rows.push({ id: p.id, crop: p.crop, gate: Object.fromEntries(gate.L.classes.map((c, i) => [c, +g[i].toFixed(4)])), many: Object.fromEntries(Object.entries(crops).map(([c, x]) => [c, +x.toFixed(4)])) });
}
const best = (o) => Object.entries(o).sort((a, b) => b[1] - a[1])[0], old = rows.filter((r) => gate.L.classes.includes(r.crop)), neu = rows.filter((r) => r.crop in many.L.crops);
const n = (xs, f) => `${xs.filter(f).length}/${xs.length}`;
console.log(`main crops, crop check right ${n(old, (r) => best(r.gate)[0] === r.crop)}; newer crops, shared network right ${n(neu, (r) => best(r.many)[0] === r.crop)}, in its first 3 ${n(neu, (r) => Object.entries(r.many).sort((a, b) => b[1] - a[1]).slice(0, 3).some(([c]) => c === r.crop))}`);
for (const cut of [0.5, 0.7, 0.9]) console.log(`  sure at ${cut}: check ${n(old.filter((r) => best(r.gate)[1] >= cut), (r) => best(r.gate)[0] === r.crop)}, shared ${n(neu.filter((r) => best(r.many)[1] >= cut), (r) => best(r.many)[0] === r.crop)}`);
console.log(`newer crops taken by the crop check for a main crop ${n(neu, (r) => !['other_plant', 'not_plant', 'insect'].includes(best(r.gate)[0]))}`);
for (const c of Object.keys(many.L.crops)) { const x = neu.filter((r) => r.crop === c); process.stdout.write(`${c} ${n(x, (r) => best(r.many)[0] === c)}  `); }
console.log(); const i = process.argv.indexOf('--json'); if (i > 0) fs.writeFileSync(process.argv[i + 1], JSON.stringify(rows));
