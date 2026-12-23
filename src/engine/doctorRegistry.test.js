// Every phone model the app ships went through scripts/ml/promote_doctor.mjs: its file is the one the registry recorded
// (same SHA-256), and its results file is the run that was promoted. A model swapped in by hand fails here.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';

const root = new URL('../../', import.meta.url);
const reg = JSON.parse(readFileSync(new URL('src/data/models/doctor_registry.json', root), 'utf8'));

test('every shipped crop model is in the registry with the file it recorded', () => {
  const shipped = readdirSync(new URL('public/models/doctor/', root)).filter((f) => f.endsWith('_doctor.onnx')).map((f) => f.slice(0, -12));
  for (const crop of shipped) {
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

test('the phone models start under the live security policy: their runtime is served from the app itself', () => {
  const at = (p) => new URL(`../../${p}`, import.meta.url);
  const csp = JSON.parse(readFileSync(at('vercel.json'), 'utf8')).headers.flatMap((h) => h.headers).find((h) => h.key === 'Content-Security-Policy').value;
  assert.match(csp, /script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval';/);
  const loader = readFileSync(at('src/ai/ort.js'), 'utf8');
  assert.doesNotMatch(loader + readFileSync(at('src/ai/tomatoDoctor.js'), 'utf8'), /https?:\/\//);
  const version = loader.match(/ORT_VERSION = '([\d.]+)'/)[1];
  assert.ok(readFileSync(at('public/vendor/ort/ort.wasm.min.mjs'), 'utf8').includes(`v${version}`));
  for (const f of ['ort-wasm-simd-threaded.mjs', 'ort-wasm-simd-threaded.wasm']) assert.ok(readFileSync(at(`public/vendor/ort/${f}`)).length > 10_000, f);
});

test('every sample photo is a real file with an open licence, a source page and a phone model, and none was trained on', async () => {
  const fs = await import('node:fs'), { MODEL_FOR } = await import('./cropModels.js');
  const at = (p) => new URL(`../../${p}`, import.meta.url), read = (p) => JSON.parse(fs.readFileSync(at(p), 'utf8'));
  const photos = Object.entries(read('src/data/media/crop_samples.json').photos);
  const trained = new Set(read('notebooks/local/web_train_photos.json').rows.map((r) => String(r[1])));
  assert.ok(photos.length >= 10);
  for (const [id, p] of photos) {
    assert.ok(fs.existsSync(at(`public/samples/${id}.webp`)), id);
    assert.match(p.licence, /^CC(0| BY(-SA)? 4\.0)$/, id);
    assert.ok(p.author && p.page.startsWith('https://') && MODEL_FOR[p.crop], id);
    assert.ok(!trained.has(p.page.split('/').pop()), `${id} is in the training list`);
  }
});
