// Field check for the crop doctor's phone models: runs public/models/doctor/<crop>_doctor.onnx on photos from a
// source the model never saw (other farms, cameras, countries) exactly as the app does (centre square, resize,
// normalise, readOut at the shipped cut-off), and prints how often it was right overall and when sure.
// Usage: node scripts/eval/doctor_field_check.mjs <crop> <folder of class folders> '<json: folder name -> class|null>' [--json out.json]
// A folder mapped to null is "not this model's job" (another crop, a road, a person): every sure answer there is a false alarm.
import * as ort from 'onnxruntime-web';
import sharp from 'sharp';
import { readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join, basename } from 'node:path';
import { readOut } from '../../src/engine/doctorModel.js';

const [crop, root, mapArg] = process.argv.slice(2);
const outAt = process.argv.indexOf('--json');
const modeAt = process.argv.indexOf('--views');
const VIEWS = modeAt > 0 ? process.argv[modeAt + 1] : 'centre';   // centre (the app) | mirror (centre and its mirror image) | several (whole + centre, each mirrored)
const map = JSON.parse(mapArg || '{}');
const dir = process.env.DOCTOR_MODEL_DIR ? process.env.DOCTOR_MODEL_DIR.replace(/\/?$/, '/') : new URL('../../public/models/doctor/', import.meta.url).pathname;
const L = JSON.parse(readFileSync(`${dir}${crop}_labels.json`, 'utf8'));
ort.env.wasm.numThreads = 1;
const s = await ort.InferenceSession.create(readFileSync(`${dir}${crop}_doctor.onnx`));
const size = L.size ?? 224;
const IMG = /\.(jpe?g|png|bmp|webp)$/i;
const walk = (d) => readdirSync(d).flatMap((f) => { const p = join(d, f); return statSync(p).isDirectory() ? walk(p) : IMG.test(f) ? [p] : []; });

async function view(file, fit, flop) {
  let im = sharp(file).rotate().removeAlpha().resize(size, size, { fit, position: 'centre', background: { r: 255, g: 255, b: 255 } });
  if (flop) im = im.flop();
  const { data } = await im.raw().toBuffer({ resolveWithObject: true });
  const t = new Float32Array(3 * size * size);
  for (let i = 0; i < size * size; i++) for (let c = 0; c < 3; c++) t[c * size * size + i] = (data[i * 3 + c] / 255 - L.mean[c]) / L.std[c];
  return t;
}
async function tensor(file) {
  const vs = VIEWS === 'several' ? [['cover', false], ['cover', true], ['contain', false], ['contain', true]]
    : VIEWS === 'mirror' ? [['cover', false], ['cover', true]] : [['cover', false]];
  const all = new Float32Array(vs.length * 3 * size * size);
  for (let i = 0; i < vs.length; i++) all.set(await view(file, ...vs[i]), i * 3 * size * size);
  return new ort.Tensor('float32', all, [vs.length, 3, size, size]);
}
// several views: average the views' probabilities, then hand readOut the log of that average (softmax of log p = p)
function logits(out, k) {
  const n = out.length / k; const avg = new Float64Array(n);
  for (let v = 0; v < k; v++) { const row = Array.from(out.slice(v * n, (v + 1) * n)); const m = Math.max(...row); const e = row.map((x) => Math.exp(x - m)); const z = e.reduce((a, b) => a + b, 0); e.forEach((x, i) => { avg[i] += x / z / k; }); }
  return Array.from(avg, (p) => Math.log(Math.max(p, 1e-12)));
}

const rows = [];
for (const folder of Object.keys(map)) {
  const want = map[folder];
  for (const f of walk(join(root, folder))) {
    let r;
    try { const x = await tensor(f); r = readOut(logits((await s.run({ [s.inputNames[0]]: x }))[s.outputNames[0]].data, x.dims[0]), L.classes, { cut: L.cut ?? Infinity }); }
    catch { continue; }
    rows.push({ file: basename(f), folder, want, said: r.ranked[0].id, prob: r.ranked[0].prob, sure: r.sure });
  }
}
const mine = rows.filter((r) => r.want), off = rows.filter((r) => !r.want);
const right = mine.filter((r) => r.said === r.want), sure = mine.filter((r) => r.sure), sureRight = sure.filter((r) => r.said === r.want);
const pct = (a, b) => (b ? `${(100 * a / b).toFixed(1)}%` : '–');
console.log(`${crop} (${L.model}, cut ${L.cut}, views: ${VIEWS}) on ${root}`);
if (mine.length) {
  console.log(`  its own classes: ${mine.length} photos · right ${pct(right.length, mine.length)} · sure on ${pct(sure.length, mine.length)}, right ${pct(sureRight.length, sure.length)} of those`);
  for (const w of [...new Set(mine.map((r) => r.want))]) {
    const g = mine.filter((r) => r.want === w), said = {};
    g.forEach((r) => { said[r.said] = (said[r.said] ?? 0) + 1; });
    console.log(`    ${w}: ${g.filter((r) => r.said === w).length}/${g.length} · said ${Object.entries(said).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${v}`).join(', ')}`);
  }
}
if (off.length) console.log(`  not its job: ${off.length} photos · it was sure (a false alarm) on ${pct(off.filter((r) => r.sure).length, off.length)}`);
if (outAt > 0) writeFileSync(process.argv[outAt + 1], JSON.stringify({ crop, model: L.model, cut: L.cut, root, map, rows }, null, 1));
