// Every phone model the app ships went through scripts/ml/promote_doctor.mjs: its file is the one the registry recorded
// (same SHA-256), and its results file is the run that was promoted. A model swapped in by hand fails here.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';

const root = new URL('../../', import.meta.url);
const reg = JSON.parse(readFileSync(new URL('src/data/models/doctor_registry.json', root), 'utf8'));
// the tomato model has its own pipeline (src/ai/tomatoDoctor.js, notebooks/local/run_doctor.py) and record
const OWN_PIPELINE = new Set(['tomato']);

test('every shipped crop model is in the registry with the file it recorded', () => {
  const shipped = readdirSync(new URL('public/models/doctor/', root)).filter((f) => f.endsWith('_doctor.onnx')).map((f) => f.slice(0, -12));
  for (const crop of shipped.filter((c) => !OWN_PIPELINE.has(c))) {
    // one file may serve many crops (train_many): every crop on it must have recorded this very file
    const on = Object.values(reg.models).filter((e) => (e.shared ?? e.crop) === crop);
    const m = on[0];
    assert.ok(m, `${crop}_doctor.onnx is shipped but not in doctor_registry.json: run scripts/ml/promote_doctor.mjs`);
    const sha = createHash('sha256').update(readFileSync(new URL(`public/models/doctor/${crop}_doctor.onnx`, root))).digest('hex');
    for (const e of on) assert.equal(sha, e.onnx_sha256, `${crop}_doctor.onnx changed without promotion`);
  }
});

test('the registry entry matches the results file the app reads', () => {
  for (const [crop, m] of Object.entries(reg.models)) {
    const f = new URL(`src/data/models/colab/doctor_${crop}_results.json`, root);
    assert.ok(existsSync(f), `${crop}: results file missing`);
    const r = JSON.parse(readFileSync(f, 'utf8'));
    assert.equal(r.generated, m.version, `${crop}: results file is not the promoted run`);
    assert.deepEqual(r.classes, m.classes);
  }
});
