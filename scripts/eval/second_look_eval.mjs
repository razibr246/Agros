// Measures the Crop Doctor's second look (api/_secondlook.js) on photos of known truth, through the app's own rule
// (src/engine/secondLook.js). Answers are kept in the file given, so nothing is asked twice; one Gemini call a photo.
//   problems: node --env-file=.env.local scripts/eval/second_look_eval.mjs problems <own.json> <answers.json> [per class]
//             <own.json> from `doctor_web_score.mjs --fast --json`; the 'held' half of scripts/eval/doctor_web_photos.json
//   crops:    node --env-file=.env.local scripts/eval/second_look_eval.mjs crops - <answers.json> [per crop]
//             scripts/eval/crop_photos.json; the farmer is made to choose a wrong crop half of the time
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import sharp from 'sharp';
import { secondLook, CROPS } from '../../api/_secondlook.js';
import { CROP_CLASS_NAMES } from '../../src/engine/cropModels.js';
import { isHealthyClass } from '../../src/engine/doctorModel.js';

const [mode, ownFile, outFile, per = '4'] = process.argv.slice(2), ROOT = new URL('../../', import.meta.url).pathname;
const read = (f) => JSON.parse(readFileSync(f, 'utf8')), got = existsSync(outFile) ? read(outFile) : {}, seen = {};
const few = (k) => (seen[k] = (seen[k] ?? 0) + 1) <= +per;
const listOf = (crop) => Object.entries(CROP_CLASS_NAMES[crop] ?? {}).filter(([k]) => !isHealthyClass(k)).map(([key, v]) => ({ key, en: v.en }));
const jobs = mode === 'crops'
  ? read(`${ROOT}scripts/eval/crop_photos.json`).photos.filter((p) => existsSync(`${ROOT}.cache/crop_photos/${p.id}.jpg`) && few(p.crop)).map((p, i) => ({ id: p.id, truth: p.crop, chosen: i % 2 ? CROPS[(CROPS.indexOf(p.crop) + 7) % CROPS.length] : p.crop, file: `${ROOT}.cache/crop_photos/${p.id}.jpg` }))
  : [read(ownFile)].flat().filter((r) => r.split === 'held' && few(`${r.crop}/${r.want}`)).map((r) => ({ id: r.id, r, chosen: r.crop, file: `${ROOT}.cache/web_photos/photos/${r.id}.jpg`, known: Object.keys(r.views.centre.probs).filter((k) => !isHealthyClass(k)).map((key) => ({ key, en: CROP_CLASS_NAMES[r.crop]?.[key]?.en ?? key })) }));
const queue = jobs.filter((j) => !got[j.id]); let failed = 0;
await Promise.all(Array.from({ length: 8 }, async () => {
  while (queue.length && failed < 10) {
    const j = queue.shift(), image = (await sharp(j.file).rotate().resize(1024, 1024, { fit: 'inside', withoutEnlargement: true }).jpeg({ quality: 85 }).toBuffer()).toString('base64');
    const a = await secondLook({ image, crop: j.chosen, known: j.known ?? listOf(j.chosen), ...(process.env.LOOK_MODELS ? { models: process.env.LOOK_MODELS.split(',') } : {}) });
    if (a) { got[j.id] = a; writeFileSync(outFile, JSON.stringify(got)); } else failed++;
  }
}));
const n = (xs, f) => `${xs.filter(f).length}/${xs.length}`, done = jobs.filter((j) => got[j.id]).map((j) => ({ ...j, a: got[j.id] }));
if (mode === 'crops') {
  const told = done.filter((j) => j.a.crop_seen), right = done.filter((j) => j.truth === j.chosen), wrong = done.filter((j) => j.truth !== j.chosen);
  console.log(`crop named right ${n(done, (j) => j.a.crop_seen === j.truth)}, of those it named ${n(told, (j) => j.a.crop_seen === j.truth)}; wrong choice noticed ${n(wrong, (j) => j.a.crop_ok === false)}; right choice doubted ${n(right, (j) => j.a.crop_ok === false)}`);
  const bad = {}; for (const j of done) if (j.a.crop_seen !== j.truth) (bad[j.truth] ??= []).push(j.a.crop_seen ?? '?'); console.log('misses:', Object.entries(bad).map(([k, v]) => `${k}>${v.join(',')}`).join(' | '));
} else {
  const said = (j) => j.r.views.centre.said, ok = (j) => j.a.pick === j.r.want, agree = done.filter((j) => j.a.pick === said(j)), clear = done.filter((j) => j.a.clear && !['healthy', 'other', null].includes(j.a.pick));
  console.log(`${done.length} photos: phone ${n(done, (j) => said(j) === j.r.want)}, second look ${n(done, ok)}, when clear ${n(clear, ok)}, both agree ${n(agree, ok)}, agree or clear ${n([...new Set([...agree, ...clear])], ok)}; crop doubted ${n(done, (j) => j.a.crop_ok === false)}`);
}
console.log('no answer', failed);
