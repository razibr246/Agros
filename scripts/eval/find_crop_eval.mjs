// How often is the crop named right when the farmer says nothing? The online look alone (one model, or both together) on the
// iNaturalist photos of the 37 crops (scripts/eval/crop_photos.json, kept in .cache/crop_photos; a test, never trained on).
//   node --env-file=.env.local scripts/eval/find_crop_eval.mjs <answers.json> [model|both] [photos per crop]
// Answers are kept in the file, so nothing is asked twice.
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import sharp from 'sharp';
import { findCropOnline } from '../../api/_secondlook.js';

const ROOT = new URL('../../', import.meta.url).pathname, [outFile, model = 'both', per = '3'] = process.argv.slice(2), seen = {};
const jobs = JSON.parse(readFileSync(`${ROOT}scripts/eval/crop_photos.json`, 'utf8')).photos.filter((p) => existsSync(`${ROOT}.cache/crop_photos/${p.id}.jpg`) && (seen[p.crop] = (seen[p.crop] ?? 0) + 1) <= +per);
const got = existsSync(outFile) ? JSON.parse(readFileSync(outFile, 'utf8')) : {}, queue = jobs.filter((j) => !got[j.id]), awake = setInterval(() => {}, 1000), end = Date.now() + 240_000;
const ms = [];
await Promise.all(Array.from({ length: +(process.env.AT_ONCE ?? 5) }, async () => {
  while (queue.length && Date.now() < end) {
    const j = queue.shift(), t = Date.now(), image = (await sharp(`${ROOT}.cache/crop_photos/${j.id}.jpg`).rotate().resize(1024, 1024, { fit: 'inside', withoutEnlargement: true }).jpeg({ quality: 85 }).toBuffer()).toString('base64');
    const a = await findCropOnline({ image, ...(model === 'both' ? {} : { models: [model] }) });
    if (a) { got[j.id] = a; ms.push(Date.now() - t); writeFileSync(outFile, JSON.stringify(got)); } else { queue.push(j); await new Promise((r) => { setTimeout(r, 8_000); }); }
  }
}));
const done = jobs.filter((j) => got[j.id]), n = (xs, f) => `${xs.filter(f).length}/${xs.length}`, right = (j) => got[j.id].crops[0] === j.crop, sure = done.filter((j) => got[j.id].sure);
console.log(`${model}: first name right ${n(done, right)}, among its names ${n(done, (j) => got[j.id].crops.includes(j.crop))}, when sure ${n(sure, right)}, typical ${ms.sort((a, b) => a - b)[ms.length >> 1] ?? '-'} ms, left ${queue.length}`);
console.log('misses:', done.filter((j) => !right(j)).map((j) => `${j.crop}>${got[j.id].crops.join('/')}${got[j.id].sure ? '!' : ''}`).join(', '));
clearInterval(awake); process.exit(0);
