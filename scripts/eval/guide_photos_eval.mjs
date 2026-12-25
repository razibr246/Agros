// Can the Crop Doctor name the problems of the government picture guide? Each problem of each crop has one or two photos there,
// labelled by the guide itself. They are read from .cache/guide_photos (never committed, never shown in the app, never trained on).
//   node --env-file=.env.local scripts/eval/guide_photos_eval.mjs <answers.json> [tune|held|all] [photos per problem] [crop,crop]
// Answers are kept in the file, so nothing is asked twice; one online question a photo. The problem's page decides the half:
// 'tune' may be looked at to change a rule or a prompt, 'held' only to judge it.
import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs';
import sharp from 'sharp';
import { readGuide } from '../fetch/krishoker_janala.mjs';
import { GUIDE_CROPS, problemOf } from '../build/crop_problem_names.mjs';
import { problemsFor } from '../../src/engine/problems.js';

const ROOT = new URL('../../', import.meta.url).pathname, DIR = `${ROOT}.cache/guide_photos/`, UA = { 'user-agent': 'AgrosEval/1.0 (crop doctor evaluation; non-commercial)' };
export const fileOf = (u) => DIR + encodeURIComponent(decodeURIComponent(u.split('/problems/')[1]));
export const halfOf = (id) => ([...id].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7) % 2 ? 'held' : 'tune');
/** [{ id, crop, want, half, url }], one line for each photo. */
export async function guidePhotos(per = 1) {
  const guide = await readGuide(), out = [];
  for (const [crop, ids] of Object.entries(GUIDE_CROPS)) for (const e of guide.filter((x) => ids.includes(x.cropId))) {
    const p = problemOf(crop, e.name); if (!p) continue;
    e.photoUrls.slice(0, per).forEach((url, i) => out.push({ id: `${crop}/${e.id}/${i}`, crop, want: p.id, title: e.name, half: halfOf(e.id), url }));
  }
  return out;
}
if (process.argv[1] === new URL(import.meta.url).pathname) {
  const [outFile, half = 'all', per = '1', only = ''] = process.argv.slice(2);
  mkdirSync(DIR, { recursive: true });
  const awake = setInterval(() => {}, 1000); // the key pool's own timers do not hold the process open: without this it ends while it waits
  const got = existsSync(outFile) ? JSON.parse(readFileSync(outFile, 'utf8')) : {};
  const jobs = (await guidePhotos(+per)).filter((j) => (half === 'all' || j.half === half) && (!only || only.split(',').includes(j.crop)));
  const queue = jobs.filter((j) => !got[j.id]); let failed = 0;
  const { secondLook } = await import(process.env.LOOK_MODULE ?? '../../api/_secondlook.js'); // LOOK_MODULE: another version to compare with
  const models = (process.env.LOOK_MODELS ?? 'gemini-4-hydrogen,gemini-3.5-flash-lite').split(',');
  await Promise.all(Array.from({ length: +(process.env.AT_ONCE ?? 12) }, async () => {
    while (queue.length && failed < 400) {
      const j = queue.shift(), f = fileOf(j.url);
      if (!existsSync(f)) { const r = await fetch(j.url, { headers: UA }).catch(() => null); if (!r?.ok) { failed++; continue; } writeFileSync(f, Buffer.from(await r.arrayBuffer())); }
      const image = await sharp(f).rotate().resize(1024, 1024, { fit: 'inside', withoutEnlargement: true }).jpeg({ quality: 85 }).toBuffer().catch(() => null);
      const a = image && await secondLook({ image: image.toString('base64'), crop: j.crop, known: problemsFor(j.crop), models });
      if (a) { got[j.id] = a; writeFileSync(outFile, JSON.stringify(got)); } else { failed++; if (image) { queue.push(j); await new Promise((r) => { setTimeout(r, 20_000); }); } } // the model is busy: later
    }
  }));
  const done = jobs.filter((j) => got[j.id]).map((j) => ({ ...j, a: got[j.id] })), n = (xs, f) => `${xs.filter(f).length}/${xs.length}`;
  const right = (j) => j.a.pick === j.want, shown = (j) => right(j) || (j.a.others ?? []).includes(j.want);
  for (const crop of [...new Set(jobs.map((j) => j.crop))]) { const x = done.filter((j) => j.crop === crop); console.log(crop.padEnd(12), 'right', n(x, right), 'shown', n(x, shown), 'crop doubted', n(x, (j) => j.a.crop_ok === false), '| missed:', x.filter((j) => !right(j)).map((j) => `${j.want}>${j.a.crop_ok === false ? `[${j.a.crop_seen}] ` : ''}${j.a.pick}${j.a.clear ? '!' : ''}`).join(', ')); }
  for (const h of ['tune', 'held']) { const x = done.filter((j) => j.half === h), c = x.filter((j) => j.a.clear && j.a.crop_ok !== false); if (x.length) console.log(h, 'right', n(x, right), 'shown', n(x, shown), 'when clear', n(c, right), 'crop doubted', n(x, (j) => j.a.crop_ok === false)); }
  console.log('no answer', failed, 'left', queue.length);
  clearInterval(awake); process.exit(0);
}
