// Agros Bot's whole photo answer on photos no rule of the bot was chosen on: the 'held' half of the web photos
// (scripts/eval/doctor_web_photos.json), and photos sent with the wrong crop's name (scripts/eval/crop_photos.json).
//   node --env-file=.env.local scripts/eval/bot_held_eval.mjs [--rescore]   -> src/data/models/bot_held_eval.json
// Never change a rule in src/engine/botMedia.js to fit these photos. Public web photos: the cloud models may have seen some.
import { readFileSync, writeFileSync, existsSync, readdirSync } from 'node:fs';
import sharp from 'sharp';
import handler from '../../api/doctor.js';
import { secondLook } from '../../api/_secondlook.js';
import { doctorRequest, photoAnswer, problemsOf, keyOf } from '../../src/engine/botMedia.js';
import { ownModel } from '../bot/own_model.mjs';

const ROOT = new URL('../../', import.meta.url), at = (p) => new URL(p, ROOT), TUNE = process.argv.includes('--tune'); // the half that may be used to choose a rule; its answers stay in .cache
const OUT = at(TUNE ? '.cache/bot_tune_eval.json' : 'src/data/models/bot_held_eval.json');
const json = (p) => JSON.parse(readFileSync(at(p), 'utf8')), farm = (c) => (c === 'rice' ? 'aman' : c);
const files = new Map(['.cache/web_photos/photos/', '.cache/crop_photos/'].flatMap((d) => (existsSync(at(d)) ? readdirSync(at(d), { recursive: true }) : []).map((f) => [String(f).split('/').at(-1).replace(/\.\w+$/, ''), new URL(d + f, ROOT)])));
const LABEL = { septoria: 'septoria_leaf_spot' }; // tomato's own key
const PER = 9, n = {}, crops = ['tomato', 'wheat', 'mango', 'mustard', 'banana', 'maize', 'potato', 'aman', 'eggplant'];
const sick = json('scripts/eval/doctor_web_photos.json').photos.filter((p) => p.split === (TUNE ? 'tune' : 'held') && files.has(p.id) && (n[p.crop] = (n[p.crop] ?? 0) + 1) <= PER)
  .map((p) => ({ id: p.id, set: 'problem', crop: farm(p.crop), said: farm(p.crop), label: (p.crop === 'tomato' && LABEL[p.label]) || keyOf(farm(p.crop), p.label) }));
const m = {}, wrong = json('scripts/eval/crop_photos.json').photos.filter((p) => files.has(p.id) && crops.includes(farm(p.crop)) && (m[p.crop] = (m[p.crop] ?? 0) + 1) <= 2)
  .map((p, i) => ({ id: p.id, set: 'wrong_crop', crop: farm(p.crop), said: crops.filter((c) => c !== farm(p.crop))[(i * 5) % (crops.length - 1)], label: null }));
const old = existsSync(OUT) ? JSON.parse(readFileSync(OUT, 'utf8')).rows : [];
const rows = process.argv.includes('--rescore') ? old : [], queue = process.argv.includes('--rescore') ? [] : TUNE ? sick : [...sick, ...wrong];
const one = async (p, i) => {
  const kept = old.find((r) => r.id === p.id && r.set === p.set && r.status === 200 && r.review);
  if (kept) { rows.push({ ...kept, label: p.label }); return; }
  const bytes = await sharp(readFileSync(files.get(p.id))).rotate().resize(1024, 1024, { fit: 'inside', withoutEnlargement: true }).jpeg({ quality: 85 }).toBuffer(), image = bytes.toString('base64');
  const [own, cloud, review] = await Promise.all([ownModel(bytes, p.said).catch(() => null), new Promise((done) => {
    const res = { code: 200, setHeader() {}, status(c) { this.code = c; return this; }, json(b) { done({ code: this.code, b }); return this; }, end() { done({ code: this.code }); } };
    handler({ method: 'POST', headers: { 'x-forwarded-for': `10.7.0.${i}` }, socket: {}, query: {}, body: doctorRequest({ image, crop: p.said }) }, res).catch((e) => done({ code: e.message }));
  }), secondLook({ image, crop: p.said, known: problemsOf(p.said).map(({ key, en }) => ({ key, en })) }).catch(() => null)]);
  const r = cloud.b?.report;
  rows.push({ ...p, status: cloud.code, model: cloud.b?.model ?? null, own, review, abstained: r?.abstained ?? null, crop_photo: r?.is_crop_photo ?? null, stage1: r?.stage1?.passed ?? null, quality: r?.image_quality ?? null, findings: (r?.findings ?? []).map((x) => ({ key: x.key, likelihood: x.likelihood, en: x.name_en })) });
};
let i = 0;
await Promise.all(Array.from({ length: 5 }, async () => { while (queue.length) await one(queue.shift(), ++i % 250); }));
rows.sort((a, b) => a.set.localeCompare(b.set) || a.id.localeCompare(b.id));
for (const r of rows) {
  const bn = Object.fromEntries(problemsOf(r.said).map((p) => [p.bn, p.key]));
  const a = photoAnswer(r.status === 200 ? { is_crop_photo: r.crop_photo, stage1: { passed: r.stage1 }, image_quality: r.quality, abstained: r.abstained, findings: r.findings } : null, r.said, r.own, r.review);
  r.answer = { named: a.name ? bn[a.name] : null, suspects: (a.maybe ?? []).map((x) => bn[x] ?? x), healthy: Boolean(a.healthy), otherCrop: a.otherCrop ?? null };
}
const P = rows.filter((r) => r.set === 'problem'), W = rows.filter((r) => r.set === 'wrong_crop'), count = (l, f) => l.filter(f).length;
const score = { problems: { photos: P.length, answered: count(P, (r) => r.status === 200), named: count(P, (r) => r.answer.named), namedRight: count(P, (r) => r.answer.named === r.label), shown: count(P, (r) => r.answer.named === r.label || r.answer.suspects.includes(r.label)),
  firstRight: count(P, (r) => (r.answer.named ?? r.answer.suspects[0]) === r.label), calledHealthy: count(P, (r) => r.answer.healthy), turnedAway: count(P, (r) => r.answer.otherCrop) },
wrongCrop: { photos: W.length, caught: count(W, (r) => r.answer.otherCrop), rightCropSaid: count(W, (r) => farm(r.answer.otherCrop) === r.crop), namedADisease: count(W, (r) => r.answer.named) } };
writeFileSync(OUT, JSON.stringify({ generated: new Date().toISOString().slice(0, 10), script: 'scripts/eval/bot_held_eval.mjs', note: 'photos not used to choose any rule of the bot; names are the web sources\' own', score, rows }, null, 1) + '\n');
console.log(JSON.stringify(score, null, 1));
