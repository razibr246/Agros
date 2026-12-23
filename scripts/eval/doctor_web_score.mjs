// Scores the phone models on the hand-checked web photos in scripts/eval/doctor_web_photos.json, through the same steps as
// the app (src/ai/phoneDoctor.js): photo quality, crop check, the crop's own model, its cut-off. Pixels are read with sharp
// instead of a browser canvas, so a probability can differ a little from the phone's.
// Usage: node scripts/eval/doctor_web_score.mjs [--json out.json] [--crop rice]      (photos: run doctor_web_photos.mjs first)
//        --fast: only the centre view, the one the app uses (about a sixth of the time)
//        --compare: also how often the real problem is among the options of "Which one looks like yours?" (not tomato)
//        --ladder: also steps 1 and 2 of engine/cropLadder.js (is it sick, what sort of problem)
//        DOCTOR_MODEL_DIR=<folder> scores other weights (a candidate) on the same photos
// It prints four ways of looking at one photo, so a change is judged by measurement:
//   centre (what the app does) | mirror | several (centre and whole photo, each mirrored) | tiles (centre plus four corners)
import * as ort from 'onnxruntime-node';
import sharp from 'sharp';
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { readOut, softmax } from '../../src/engine/doctorModel.js';
import { photoQuality, fitSide } from '../../src/engine/photoQuality.js';
import { gateVerdict } from '../../src/engine/cropModels.js';
import { compareOptions } from '../../src/engine/doctorCompare.js';
import { ladder, kindOfClass } from '../../src/engine/cropLadder.js';

const arg = (k) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : null; };
const ROOT = new URL('../../', import.meta.url).pathname;
const SHIPPED = `${ROOT}public/models/doctor/`, DIR = process.env.DOCTOR_MODEL_DIR?.replace(/\/?$/, '/') ?? SHIPPED;
const PHOTOS = `${ROOT}.cache/web_photos/photos/`;
const TOMATO = { early_blight: 'Tomato___Early_blight', late_blight: 'Tomato___Late_blight', leaf_mold: 'Tomato___Leaf_Mold', septoria: 'Tomato___Septoria_leaf_spot', leaf_curl: 'Tomato___Tomato_Yellow_Leaf_Curl_Virus' };
const list = JSON.parse(readFileSync(`${ROOT}scripts/eval/doctor_web_photos.json`, 'utf8')).photos
  .filter((p) => (!arg('--crop') || p.crop === arg('--crop')) && existsSync(`${PHOTOS}${p.id}.jpg`));

async function load(name) {
  const d = existsSync(`${DIR}${name}_doctor.onnx`) ? DIR : SHIPPED;
  const L = JSON.parse(readFileSync(`${d}${name === 'tomato' ? 'labels' : `${name}_labels`}.json`, 'utf8'));
  return { L, s: await ort.InferenceSession.create(`${d}${name}_doctor.onnx`, { intraOpNumThreads: 4 }) };
}
/** Raw outputs for one crop of the photo; box = null for the whole photo on white. */
async function run(m, img, box, flop) {
  const { L, s } = m, z = L.size ?? 224;
  let im = sharp(img.data, { raw: { width: img.w, height: img.h, channels: 3 } });
  im = box ? im.extract(box).resize(z, z, { fit: 'fill' }) : im.resize(z, z, { fit: 'contain', background: '#fff' });
  if (flop) im = im.flop();
  const d = await im.raw().toBuffer(), t = new Float32Array(3 * z * z);
  for (let i = 0; i < z * z; i++) for (let c = 0; c < 3; c++) t[c * z * z + i] = (d[i * 3 + c] / 255 - L.mean[c]) / L.std[c];
  return softmax(Array.from((await s.run({ [s.inputNames[0]]: new ort.Tensor('float32', t, [1, 3, z, z]) }))[s.outputNames[0]].data));
}
const mean = (ps) => ps[0].map((_, i) => ps.reduce((a, p) => a + p[i], 0) / ps.length);
const read = (p, L) => readOut(p.map((x) => Math.log(Math.max(x, 1e-12))), L.classes, { cut: L.cut ?? (L.classes[0].startsWith('Tomato') ? 0.7 : Infinity) });

const models = {}, rows = [], FAST = process.argv.includes('--fast');
function addRow(p, m, quality, gate, views) {
  const row = { id: p.id, crop: p.crop, split: p.split, want: p.crop === 'tomato' ? TOMATO[p.label] : p.label, quality: quality.verdict, gate: gate.ok ? 'ok' : gate.seen, views: {} };
  for (const [v, pr] of Object.entries(views)) { const r = read(pr, m.L); row.views[v] = { said: r.ranked[0].id, prob: +r.ranked[0].prob.toFixed(3), sure: r.sure, second: r.ranked[1]?.id, top: r.ranked.map((x) => x.id), probs: Object.fromEntries(Object.entries(r.probs).map(([k, x]) => [k, +x.toFixed(4)])) }; }
  rows.push(row);
}
for (const name of ['gate', ...new Set(list.map((p) => p.crop))]) models[name] = await load(name);
for (const p of list) {
  const { data, info } = await sharp(`${PHOTOS}${p.id}.jpg`).rotate().removeAlpha().toColourspace('srgb').raw().toBuffer({ resolveWithObject: true });
  const img = { data, w: info.width, h: info.height }, raw = { raw: { width: img.w, height: img.h, channels: 3 } };
  const f = fitSide(img.w, img.h);
  const small = await sharp(data, raw).resize(f.width, f.height, { fit: 'fill' }).ensureAlpha().raw().toBuffer();
  const quality = photoQuality({ data: small, ...f }, { width: img.w, height: img.h });
  const side = Math.min(img.w, img.h), centre = { left: Math.floor((img.w - side) / 2), top: Math.floor((img.h - side) / 2), width: side, height: side };
  const gate = gateVerdict(p.crop, read(await run(models.gate, img, centre), models.gate.L));
  const m = models[p.crop], k = Math.floor(side * 0.6);
  const corners = [[0, 0], [img.w - k, 0], [0, img.h - k], [img.w - k, img.h - k]].map(([left, top]) => ({ left, top, width: k, height: k }));
  if (FAST) { addRow(p, m, quality, gate, { centre: await run(m, img, centre) }); continue; }
  const [c, cm, w, wm] = await Promise.all([run(m, img, centre), run(m, img, centre, true), run(m, img, null), run(m, img, null, true)]);
  const tiles = []; for (const b of corners) tiles.push(await run(m, img, b));
  addRow(p, m, quality, gate, { centre: c, mirror: mean([c, cm]), several: mean([c, cm, w, wm]), tiles: mean([c, ...tiles]) });
}
const pct = (a, b) => (b ? `${Math.round(100 * a / b)}% (${a}/${b})` : '–');
const table = (rs, name) => {
  const o = { crop: name, photos: rs.length, 'retake asked': rs.filter((r) => r.quality === 'retake').length, 'wrongly stopped by crop check': rs.filter((r) => r.gate !== 'ok').length };
  for (const v of Object.keys(rs[0]?.views ?? {})) {
    const right = rs.filter((r) => r.views[v].said === r.want), sure = rs.filter((r) => r.views[v].sure);
    o[v] = pct(right.length, rs.length); o[`${v} when sure`] = pct(sure.filter((r) => r.views[v].said === r.want).length, sure.length);
  }
  return o;
};
const crops = [...new Set(rows.map((r) => r.crop))];
const summary = [...crops.map((c) => table(rows.filter((r) => r.crop === c), c)), table(rows, 'all')];
console.table(summary);
for (const c of crops) for (const w of new Set(rows.filter((r) => r.crop === c).map((r) => r.want))) {
  const g = rows.filter((r) => r.crop === c && r.want === w), said = {};
  g.forEach((r) => { said[r.views.centre.said] = (said[r.views.centre.said] ?? 0) + 1; });
  console.log(`${c} ${w}: ${g.length} photos, said ${Object.entries(said).sort((a, b) => b[1] - a[1]).map(([n, x]) => `${n} ${x}`).join(', ')}`);
}
if (process.argv.includes('--compare')) for (const split of ['tune', 'held']) {
  const g = rows.filter((r) => r.split === split && r.crop !== 'tomato');
  const shown = (r) => compareOptions(r.crop, { sure: false, ranked: r.views.centre.top.map((id) => ({ id, prob: null })) }).some((o) => o.id === r.want);
  console.log(`${split}: ${g.length} photos; first guess right ${g.filter((r) => r.views.centre.said === r.want).length}, in the three guesses ${g.filter((r) => r.views.centre.top.includes(r.want)).length}, among the options shown ${g.filter(shown).length}`);
}
if (arg('--json')) writeFileSync(arg('--json'), JSON.stringify({ summary, rows }, null, 1));

if (process.argv.includes('--ladder')) {
  for (const split of ['tune', 'held']) {
    const rs = rows.filter((r) => r.split === split).map((r) => ({ r, l: ladder(r.crop, { probs: r.views.centre.probs }) })).filter((x) => x.l);
    const k = rs.filter((x) => x.l.kind);
    console.log(`ladder, ${split}: said sick ${rs.filter((x) => x.l.sick.verdict === 'sick').length} of ${rs.length} (healthy ${rs.filter((x) => x.l.sick.verdict === 'healthy').length}); named the sort ${k.length}, right ${k.filter((x) => x.l.kind.id === kindOfClass(x.r.crop, x.r.want)).length}`);
  }
}
