// The Telegram bot's three-agent photo answer on every other crop (tomato: bot_photo_eval.mjs). Photos and labels come from
// scripts/eval/fetch_bot_photos.py. Each AI looks once and its answer is kept; `--rescore` judges the kept answers by today's rule.
//   node --env-file=.env.local scripts/eval/bot_crop_eval.mjs [--rescore]   -> src/data/models/bot_crop_eval.json
// A small sample: about three photos a disease. Labels are the datasets' own (Commons: the category), not an expert's here.
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import sharp from 'sharp';
import handler from '../../api/doctor.js';
import { secondLook as reviewPhoto } from '../../api/_secondlook.js';
import { doctorRequest, photoAnswer, problemsOf } from '../../src/engine/botMedia.js';
import { ownModel } from '../bot/own_model.mjs';

const ROOT = new URL('../../', import.meta.url), DIR = new URL('.cache/bot_eval/', ROOT).pathname, OUT = new URL('src/data/models/bot_crop_eval.json', ROOT);
const old = existsSync(OUT) ? JSON.parse(readFileSync(OUT, 'utf8')).rows : [];
const rows = process.argv.includes('--rescore') ? old : [];
const queue = process.argv.includes('--rescore') ? [] : JSON.parse(readFileSync(`${DIR}photos.json`, 'utf8'));
const again = process.argv.includes('--again'); // today's phone models and second look; the crop doctor's kept answers stay
const one = async (p, i) => {
  const kept = old.find((r) => r.file === p.file && r.status === 200);
  if (kept?.review && !again) { rows.push(kept); return; }
  const bytes = await sharp(readFileSync(DIR + p.file)).rotate().resize(1024, 1024, { fit: 'inside', withoutEnlargement: true }).jpeg({ quality: 85 }).toBuffer();
  if (kept) { rows.push({ ...kept, own: await ownModel(bytes, p.crop).catch((e) => ({ error: e.message })), review: await reviewPhoto({ image: bytes.toString('base64'), crop: p.crop, known: problemsOf(p.crop).map(({ key, en }) => ({ key, en })) }).catch(() => null) }); return; }
  const own = await ownModel(bytes, p.crop).catch((e) => ({ error: e.message }));
  const image = bytes.toString('base64');
  const [cloud, review] = await Promise.all([new Promise((done) => {
    const res = { code: 200, setHeader() {}, status(c) { this.code = c; return this; }, json(b) { done({ code: this.code, b }); return this; }, end() { done({ code: this.code }); } };
    handler({ method: 'POST', headers: { 'x-forwarded-for': `10.8.0.${i}` }, socket: {}, query: {}, body: doctorRequest({ image, crop: p.crop }) }, res).catch((e) => done({ code: e.message }));
  }), reviewPhoto({ image, crop: p.crop, known: problemsOf(p.crop).map(({ key, en }) => ({ key, en })) }).catch(() => null)]);
  const r = cloud.b?.report;
  rows.push({ ...p, status: cloud.code, model: cloud.b?.model ?? null, abstained: r?.abstained ?? null, crop_photo: r?.is_crop_photo ?? null, stage1: r?.stage1?.passed ?? null, quality: r?.image_quality ?? null,
    findings: (r?.findings ?? []).map((x) => ({ key: x.key, likelihood: x.likelihood, en: x.name_en })), own, review });
};
let i = 0;
await Promise.all(Array.from({ length: 10 }, async () => { while (queue.length) await one(queue.shift(), ++i % 250); }));
rows.sort((a, b) => a.file.localeCompare(b.file));
const score = {};
for (const r of rows) {
  const bn = Object.fromEntries(problemsOf(r.crop).map((p) => [p.bn, p.key]));
  const a = photoAnswer(r.status === 200 ? { is_crop_photo: r.crop_photo, stage1: { passed: r.stage1 }, image_quality: r.quality, abstained: r.abstained, findings: r.findings } : null, r.crop, r.own?.error ? null : r.own, r.review);
  r.answer = { named: a.name ? bn[a.name] : null, suspects: (a.maybe ?? []).map((n) => bn[n]), healthy: Boolean(a.healthy) };
  const s = score[r.crop] ??= { photos: 0, answered: 0, named: 0, namedRight: 0, sick: 0, shown: 0, firstRight: 0, sickCalledHealthy: 0, healthy: 0, healthyRight: 0, ownSure: 0, ownSureRight: 0 };
  const first = r.answer.named ?? r.answer.suspects[0], sick = r.label !== 'healthy';
  s.photos++; s.answered += r.status === 200; s.named += Boolean(r.answer.named); s.namedRight += r.answer.named === r.label;
  if (sick) { s.sick++; s.shown += r.answer.named === r.label || r.answer.suspects.includes(r.label); s.firstRight += first === r.label; s.sickCalledHealthy += r.answer.healthy; } else { s.healthy++; s.healthyRight += r.answer.healthy; }
  s.ownSure += Boolean(r.own?.sure); s.ownSureRight += Boolean(r.own?.sure && r.own.key === r.label);
}
writeFileSync(OUT, JSON.stringify({ generated: new Date().toISOString().slice(0, 10), script: 'scripts/eval/bot_crop_eval.mjs', note: 'about three photos a disease; labels as the datasets give them; lentil photos are from its own training set ("seen")', score, rows }, null, 1) + '\n');
console.table(score);
