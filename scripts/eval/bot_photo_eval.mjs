// How often Agros Bot's photo answer is right on tomato field photos it was not trained on: PlantDoc's own test photos
// (Singh et al. 2020, CC BY 4.0), the same number from each class. The cloud doctor and the second look answer each photo
// once; the naming rules are then compared on those same answers, so nothing is asked twice.
//   node --env-file=.env.local scripts/eval/bot_photo_eval.mjs [perClass]   -> src/data/models/bot_photo_eval.json
// Needs .cache/datasets/plantdoc/test. Internet photos: the cloud model may have seen some of them before. A small sample.
import { readdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import sharp from 'sharp';
import handler from '../../api/doctor.js';
import { doctorRequest, photoAnswer, problemsOf } from '../../src/engine/botMedia.js';
import { secondLook as reviewPhoto } from '../../api/_secondlook.js';
import { ownModel } from '../bot/own_model.mjs';

const ROOT = new URL('../../', import.meta.url), DIR = new URL('.cache/datasets/plantdoc/test/', ROOT).pathname;
const TRUTH = { 'Tomato Early blight leaf': 'early_blight', 'Tomato leaf late blight': 'late_blight', 'Tomato leaf yellow virus': 'leaf_curl', 'Tomato leaf': 'healthy',
  'Tomato Septoria leaf spot': 'septoria_leaf_spot', 'Tomato leaf bacterial spot': 'bacterial_spot', 'Tomato leaf mosaic virus': 'mosaic_virus', 'Tomato mold leaf': 'leaf_mold' };
const bn = Object.fromEntries(problemsOf('tomato').map((p) => [p.bn, p.key]));
const per = Number(process.argv[2] ?? 4), from = Number(process.argv[3] ?? 4); // the first 4 of each class were used to choose the rule, so they are not scored
const jobs = Object.entries(TRUTH).flatMap(([d, label]) => readdirSync(DIR + d).filter((f) => /\.(jpe?g|png)$/i.test(f)).sort().slice(from, from + per).map((f) => ({ d, f, label })));
const rows = [];
const one = async ({ d, f, label }, i) => {
  const bytes = await sharp(readFileSync(`${DIR}${d}/${f}`)).rotate().resize(1024, 1024, { fit: 'inside', withoutEnlargement: true }).jpeg({ quality: 85 }).toBuffer();
  const local = await ownModel(bytes, 'tomato'), t = Date.now();
  const cloud = await new Promise((done) => {
    const res = { code: 200, setHeader() {}, status(c) { this.code = c; return this; }, json(b) { done({ code: this.code, b }); return this; }, end() { done({ code: this.code }); } };
    handler({ method: 'POST', headers: { 'x-forwarded-for': `10.9.0.${i}` }, socket: {}, query: {}, body: doctorRequest({ image: bytes.toString('base64'), crop: 'tomato' }) }, res).catch((e) => done({ code: e.message }));
  });
  const r = cloud.b?.report, review = await reviewPhoto({ image: bytes.toString('base64'), crop: 'tomato', known: problemsOf('tomato').map(({ key, en }) => ({ key, en })) });
  rows.push({ class: d, file: f, label, status: cloud.code, model: cloud.b?.model ?? null, s: Math.round((Date.now() - t) / 1000), abstained: r?.abstained ?? null, crop: r?.is_crop_photo ?? null,
    stage1: r?.stage1?.passed ?? null, findings: (r?.findings ?? []).map((x) => ({ key: x.key, likelihood: x.likelihood, en: x.name_en })), own: local, review });
};
const queue = jobs.map((j, i) => [j, i]);
await Promise.all(Array.from({ length: 6 }, async () => { while (queue.length) await one(...queue.shift()); }));
// photos scored on an earlier run are kept, and every photo is judged by today's rule from its saved answers
const OUT = new URL('src/data/models/bot_photo_eval.json', ROOT);
if (existsSync(OUT)) for (const old of JSON.parse(readFileSync(OUT, 'utf8')).rows) if (!rows.some((r) => r.class === old.class && r.file === old.file)) rows.push(old);
// --again: today's phone model and second look on every kept photo; the crop doctor's kept answers stay
if (process.argv.includes('--again')) {
  const left = [...rows];
  await Promise.all(Array.from({ length: 10 }, async () => { while (left.length) { const r = left.shift(); try {
    const bytes = await sharp(readFileSync(`${DIR}${r.class}/${r.file}`)).rotate().resize(1024, 1024, { fit: 'inside', withoutEnlargement: true }).jpeg({ quality: 85 }).toBuffer();
    r.own = await ownModel(bytes, 'tomato'); r.review = await reviewPhoto({ image: bytes.toString('base64'), crop: 'tomato', known: problemsOf('tomato').map(({ key, en }) => ({ key, en })) });
  } catch (e) { console.log(r.file, e.message); } } }));
}
for (const r of rows) {
  const a = photoAnswer(r.status === 200 ? { is_crop_photo: r.crop, stage1: { passed: r.stage1 }, abstained: r.abstained, findings: r.findings } : null, 'tomato', r.own, r.review);
  r.answer = { named: a.name ? bn[a.name] : null, suspects: (a.maybe ?? []).map((n) => bn[n]), healthy: Boolean(a.healthy) };
}
rows.sort((a, b) => a.class.localeCompare(b.class) || a.file.localeCompare(b.file));
const sick = rows.filter((r) => r.label !== 'healthy'), named = rows.filter((r) => r.answer.named), listed = (r) => r.answer.named === r.label || r.answer.suspects.includes(r.label);
const score = { photos: rows.length, answered: rows.filter((r) => r.status === 200).length, named: named.length, namedRight: named.filter((r) => r.answer.named === r.label).length,
  sick: sick.length, trueDiseaseShown: sick.filter(listed).length, sickCalledHealthy: sick.filter((r) => r.answer.healthy).length, healthy: rows.length - sick.length, healthyRight: rows.filter((r) => r.label === 'healthy' && r.answer.healthy).length,
  ownSure: rows.filter((r) => r.own?.sure).length, ownSureRight: rows.filter((r) => r.own?.sure && r.own.key === r.label).length };
writeFileSync(OUT, JSON.stringify({ generated: new Date().toISOString().slice(0, 10), script: 'scripts/eval/bot_photo_eval.mjs', source: 'PlantDoc test photos, tomato (CC BY 4.0)', score, rows }, null, 1) + '\n');
console.log(score);
