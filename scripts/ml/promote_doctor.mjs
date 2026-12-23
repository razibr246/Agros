// Model promotion for the crop doctor's phone models: the step between "a Kaggle or Colab run finished" and "farmers get
// the new model". A run's outputs (doctor_<crop>_results.json, <crop>_doctor.onnx, <crop>_labels.json) are compared with
// the model now shipped, and replace it only when the new one is no worse where it was measured:
//   1. it has a validation cut-off (otherwise it may name nothing) and its ONNX and labels are present;
//   2. its sure-answer score on held-back test photos is not lower than the shipped one's (Wilson lower bound, 1 point slack);
//   3. it names at least as many diseases on their own (cropModels.classGate: held back and on field photos) as the
//      shipped one, and, when both measured it per disease, passes the held-back check on as many;
//   4. on every field-check source both runs scored, it is not more than 2 points worse.
//   5. photos from elsewhere outrank photos from the training sources (owner's decision, 23 Dec 2026): a small loss in rule 2 (up
//      to 2 points in all) or one disease fewer on the held-back list of rule 3 is accepted when, on the web photos of
//      doctor_web_score.mjs, the new model is right more often in both halves ('tune' and 'held'). Rules 1, 4 and the number of
//      diseases it may name on its own are never waived, and the registry records what was accepted and why.
//        --web <shipped.json> <new.json>   (doctor_web_score.mjs --fast --crop <crop> --json, without and with DOCTOR_MODEL_DIR)
// The network shared by the new crops (train_many) is one file with a results file per crop: it replaces the shipped one
// only when every crop in it passes; a crop with no cut-off is left out of the app and does not stop the others.
// Training or validation accuracy plays no part. A new crop (nothing shipped) needs only rule 1.
// Every promotion is written to src/data/models/doctor_registry.json with the ONNX file's SHA-256, so a model file that
// changes without passing here fails npm test (src/engine/doctorRegistry.test.js).
//   node scripts/ml/promote_doctor.mjs <run output folder> [--apply] [--kernel <kaggle id>] [--summary out.md]
//   node scripts/ml/promote_doctor.mjs --bootstrap      (record the models shipped today, once)
import { readFileSync, writeFileSync, existsSync, copyFileSync, readdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join } from 'node:path';
import { heldOutRecord, classGate, wilson, SHARED_MODELS } from '../../src/engine/cropModels.js';

const ROOT = new URL('../../', import.meta.url).pathname;
const RESULTS = join(ROOT, 'src/data/models/colab');
const MODELS = join(ROOT, 'public/models/doctor');
const REGISTRY = join(ROOT, 'src/data/models/doctor_registry.json');
const args = process.argv.slice(2);
const webFiles = args.includes('--web') ? args.slice(args.indexOf('--web') + 1, args.indexOf('--web') + 3) : [];
const flag = (k) => args.includes(k);
const opt = (k) => (args.indexOf(k) >= 0 ? args[args.indexOf(k) + 1] : null);
const read = (f) => JSON.parse(readFileSync(f, 'utf8'));
const sha = (f) => createHash('sha256').update(readFileSync(f)).digest('hex');
const registry = existsSync(REGISTRY) ? read(REGISTRY) : { note: 'Written by scripts/ml/promote_doctor.mjs; do not edit by hand.', models: {}, history: [] };

function entry(crop, res, onnx, kernel) {
  const rec = heldOutRecord(res); const g = classGate(res);
  return {
    crop, version: res.generated, model: res.best, image_size: res.image_size ?? null, classes: res.classes,
    cut: rec.cut, test: { n: rec.n, accuracy: rec.accuracy, answered: rec.answered, right: rec.right, coverage: rec.coverage },
    auto: g.auto, possible: g.possible, per_class_checked: g.perClass,
    field: rec.field.map((f) => ({ source: f.source, n: f.n, accuracy: f.accuracy })),
    sources: rec.sources, onnx_sha256: sha(onnx), onnx_bytes: readFileSync(onnx).length, kernel: kernel ?? null,
  };
}

if (flag('--bootstrap')) {
  for (const f of readdirSync(RESULTS).filter((x) => /^doctor_[a-z]+_results\.json$/.test(x))) {
    const crop = f.slice(7, -13); const onnx = join(MODELS, `${crop}_doctor.onnx`);
    if (!existsSync(onnx) || registry.models[crop]) continue;
    registry.models[crop] = { ...entry(crop, read(join(RESULTS, f)), onnx), promoted: 'bootstrap (shipped before the registry)' };
  }
  writeFileSync(REGISTRY, JSON.stringify(registry, null, 1) + '\n');
  console.log('registry:', Object.keys(registry.models).join(', '));
  process.exit(0);
}

const dir = args.find((a) => !a.startsWith('--') && a !== opt('--kernel') && a !== opt('--summary') && !webFiles.includes(a));
if (!dir) { console.error('usage: node scripts/ml/promote_doctor.mjs <run output folder> [--apply]'); process.exit(1); }
/** Right answers per half of the web photos for both models, or null unless both files scored the same photos of this crop. */
function webEvidence(crop) {
  if (webFiles.length !== 2) return null;
  const [a, b] = webFiles.map((f) => read(f).rows.filter((r) => r.crop === crop)), ids = (rs) => rs.map((r) => r.id).sort().join();
  if (!a.length || ids(a) !== ids(b)) return null;
  const right = (rs, split) => rs.filter((r) => r.split === split && r.views.centre.said === r.want).length;
  const halves = ['tune', 'held'].map((split) => ({ split, n: a.filter((r) => r.split === split).length, shipped: right(a, split), new: right(b, split) }));
  return { halves, better: halves.every((h) => h.n >= 10 && h.new > h.shipped) };
}
const lowerSure = (r) => wilson(r.right, r.answered)[0] ?? 0;
const lines = ['| Crop | Decision | Sure-answer test score | Diseases named on their own | Why |', '|---|---|---|---|---|'];
const pct = (x) => (x == null ? 'n/a' : `${(100 * x).toFixed(1)}%`);
let promoted = 0;
const runs = [];

for (const f of readdirSync(dir).filter((x) => /^doctor_[a-z]+_results\.json$/.test(x))) {
  const crop = f.slice(7, -13);
  const res = read(join(dir, f)); const rec = heldOutRecord(res); const g = classGate(res);
  if (res.shared && !SHARED_MODELS.includes(res.shared.file)) { lines.push(`| ${crop} | refused | n/a | n/a | unknown shared model name |`); continue; }
  const file = res.shared?.file ?? crop;
  const onnx = join(dir, `${file}_doctor.onnx`), labels = join(dir, `${file}_labels.json`);
  const why = [], small = []; // small: losses that better answers on photos from elsewhere may outweigh (rule 5)
  if (!rec) why.push('results file has no test record');
  else if (rec.cut == null) why.push('no cut-off reached 95% on validation: it would name nothing');
  if (!existsSync(onnx) || !existsSync(labels)) why.push('ONNX or labels missing from the run');
  const curFile = join(RESULTS, f);
  const cur = existsSync(curFile) && existsSync(join(MODELS, `${file}_doctor.onnx`)) ? read(curFile) : null;
  if (!why.length && cur && cur.generated !== res.generated) {
    const c = heldOutRecord(cur); const cg = classGate(cur);
    if (c?.cut != null && lowerSure(rec) < lowerSure(c) - 0.01) (lowerSure(rec) < lowerSure(c) - 0.02 ? why : small).push(`sure-answer lower bound ${pct(lowerSure(rec))} < shipped ${pct(lowerSure(c))}`);
    if (cg && g.auto.length < cg.auto.length) why.push(`names ${g.auto.length} diseases on their own, shipped names ${cg.auto.length}`);
    // per-disease held-back passes are compared only when both runs measured them (an old file's "all classes" is assumed)
    if (cg?.perClass && g.perClass && g.heldOutPass.length < cg.heldOutPass.length) (g.heldOutPass.length < cg.heldOutPass.length - 1 ? why : small).push(`${g.heldOutPass.length} diseases pass held back, shipped ${cg.heldOutPass.length}`);
    for (const fc of rec.field) {
      const old = c?.field.find((x) => x.source === fc.source);
      if (old && fc.accuracy < old.accuracy - 0.02) why.push(`field check ${fc.source}: ${pct(fc.accuracy)} < shipped ${pct(old.accuracy)}`);
    }
  }
  const web = webEvidence(crop), accepted = !why.length && small.length && web?.better ? { losses: small, web: web.halves } : null;
  if (!accepted) why.push(...small);
  const ok = !why.length;
  lines.push(`| ${crop} | ${ok ? (cur ? 'promote' : 'promote (new crop)') : 'keep shipped'} | ${rec?.answered ? `${pct(rec.right / rec.answered)} on ${rec.answered} (${pct(rec.coverage)} answered)` : 'n/a'} | ${g ? `${g.auto.length}/${rec.classes.length}${g.auto.length ? `: ${g.auto.join(', ')}` : ''}` : 'n/a'} | ${why.join('; ') || (accepted ? `accepted (rule 5): ${small.join('; ')}; web photos right ${web.halves.map((h) => `${h.split} ${h.shipped} -> ${h.new} of ${h.n}`).join(', ')}` : 'no worse anywhere measured')} |`);
  runs.push({ crop, res, file, onnx, labels, from: join(dir, f), curFile, ok, accepted, had: Boolean(cur) });
}
// the shared file goes out whole or not at all: a crop already in the app that would get worse stops it
const blocked = new Set(runs.filter((r) => r.res.shared && r.had && !r.ok).map((r) => r.file));
for (const b of blocked) lines.push(`| ${b} (shared) | keep shipped | n/a | n/a | a crop above would get worse, so the shared file stays |`);
for (const { crop, res, file, onnx, labels, from, curFile, ok, accepted } of runs) {
  if (!ok || blocked.has(file) || !flag('--apply')) continue;
  copyFileSync(onnx, join(MODELS, `${file}_doctor.onnx`)); copyFileSync(labels, join(MODELS, `${file}_labels.json`)); copyFileSync(from, curFile);
  const e = { ...entry(crop, res, join(MODELS, `${file}_doctor.onnx`), opt('--kernel')), ...(res.shared && { shared: file }), ...(accepted && { accepted }), promoted: new Date().toISOString() };
  if (registry.models[crop]) registry.history.push({ ...registry.models[crop], replaced: e.promoted });
  registry.models[crop] = e; promoted++;
}
if (flag('--apply')) writeFileSync(REGISTRY, JSON.stringify(registry, null, 1) + '\n');
const report = `## Crop doctor promotion${flag('--apply') ? '' : ' (dry run)'}\n\n${lines.join('\n')}\n\n${flag('--apply') ? `${promoted} model(s) promoted.` : 'Nothing copied; pass --apply to promote.'}\n`;
console.log(report);
if (opt('--summary')) writeFileSync(opt('--summary'), report);
