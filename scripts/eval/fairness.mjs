// Does Agros serve everyone equally? Measures the gap between groups on data already in the repo and writes
// docs/evidence/fairness.json; `npm run evidence` puts it into docs/EVIDENCE.md.
//   language  the live agent's checked answers and speed, and retrieval, Bangla against English
//   crop      the phone models on the hand-checked web photos (they were never trained on them)
//   place     which divisions have their own weather, soil and officer in the app
//   npm run eval:fairness           language and place (seconds)
//   npm run eval:fairness -- --photos   also re-scores the photo models, four at a time (needs .cache/web_photos)
import { readFileSync, writeFileSync, existsSync, mkdtempSync } from 'node:fs';
import { execFile } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { searchRAG } from '../../src/engine/chakraLLM.js';
import { UPAZILAS } from '../../src/data/upazilas.js';

const ROOT = new URL('../../', import.meta.url), OUT = new URL('docs/evidence/fairness.json', ROOT);
const read = (p) => JSON.parse(readFileSync(new URL(p, ROOT)));
const old = existsSync(OUT) ? JSON.parse(readFileSync(OUT)) : {};
const day = new Date().toISOString().slice(0, 10);
const isBn = (t) => /[ঀ-৿]/.test(t);
const median = (a) => { const s = [...a].sort((x, y) => x - y), h = s.length >> 1; return s.length % 2 ? s[h] : (s[h - 1] + s[h]) / 2; };
// Wilson 95% range: small groups get wide ranges, so a gap is called one only when the ranges do not overlap.
export const wilson = (k, n) => { if (!n) return null; const z = 1.96, p = k / n, d = 1 + z * z / n, c = (p + z * z / (2 * n)) / d, w = z * Math.sqrt(p * (1 - p) / n + z * z / (4 * n * n)) / d; return [Math.max(0, c - w), Math.min(1, c + w)].map((x) => Math.round(x * 1000) / 1000); };
const share = (right, n) => ({ right, n, range: wilson(right, n) });

const retrieval = {};
for (const [set, file] of [['main', 'chakra_retrieval_eval.json'], ['heldOut', 'chakra_retrieval_heldout.json']]) {
  const qs = read(`scripts/build/${file}`).questions;
  retrieval[set] = Object.fromEntries([['bn', true], ['en', false]].map(([k, bn]) => {
    const g = qs.filter((q) => isBn(q.q) === bn);
    return [k, share(g.filter((q) => (searchRAG(q.q, { topK: 3 })).some((c) => c.title?.includes(q.expect))).length, g.length)];
  }));
}
const live = read('docs/evidence/answers_live.json');
const agent = Object.fromEntries(['bn', 'en'].map((k) => { const g = live.rows.filter((r) => r.lang === k); return [k, { ...share(g.filter((r) => r.ok).length, g.length), firstTry: g.filter((r) => r.ok && r.attempts === 1).length, medianMs: median(g.map((r) => r.ms)) }]; }));

async function crops() {
  const list = read('scripts/eval/doctor_web_photos.json').photos, dir = mkdtempSync(join(tmpdir(), 'agros-fair-'));
  const todo = [...new Set(list.map((p) => p.crop))].sort((a, b) => list.filter((p) => p.crop === b).length - list.filter((p) => p.crop === a).length);
  const out = {};
  await Promise.all([0, 1, 2, 3].map(async () => {
    for (let c = todo.shift(); c; c = todo.shift()) {
      const f = join(dir, `${c}.json`);
      await new Promise((ok, no) => execFile(process.execPath, [new URL('scripts/eval/doctor_web_score.mjs', ROOT).pathname, '--fast', '--crop', c, '--json', f], (e) => (e ? no(e) : ok())));
      const rows = JSON.parse(readFileSync(f)).rows, right = (r) => r.views.centre.said === r.want, sure = rows.filter((r) => r.views.centre.sure);
      if (rows.length) out[c] = { ...share(rows.filter(right).length, rows.length), sure: share(sure.filter(right).length, sure.length), stoppedByCropCheck: rows.filter((r) => r.gate !== 'ok').length };
    }
  }));
  return { measured: day, crops: Object.fromEntries(Object.entries(out).sort()) };
}
const photos = process.argv.includes('--photos') ? await crops() : old.photos ?? null;
const places = Object.values(UPAZILAS).map((u) => ({ upazila: u.name.en, division: u.division.en }));
const result = { generated: day, script: 'scripts/eval/fairness.mjs', agent: { run: live.run.slice(0, 10), ...agent }, retrieval, photos,
  places: { withOwnData: places, divisionsWithout: ['Barishal', 'Chattogram', 'Dhaka', 'Khulna', 'Mymensingh', 'Rajshahi', 'Rangpur', 'Sylhet'].filter((d) => !places.some((p) => p.division === d)) },
  notMeasured: ['gender', 'reading ability', 'age', 'farm size', 'dialect in live speech'] };
writeFileSync(OUT, JSON.stringify(result, null, 1) + '\n');
console.log(JSON.stringify({ agent, retrieval, crops: photos?.crops, without: result.places.divisionsWithout }, null, 1));
