// Scores the simulated quantum models (src/engine/quantum.js) against classical ones on the same tomato-leaf photos:
// healthy vs diseased, trained on PlantVillage lab photos, tested on every PlantDoc field photo (none trained on).
// Inputs: .cache/quantum/leaves.json from notebooks/local/prep_quantum_leaves.py. Output:
// src/data/models/colab/quantum_results.json. Settings are chosen by 5-fold cross-validation on the training photos
// only; the field photos are scored once. Run: node scripts/check/quantum_eval.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import {
  quantumKernel, rbfKernel, kernelRidge, randomFilter, quanvolve, trainVqc, trainLogistic, scoreBinary, minMax, prng,
} from '../../src/engine/quantum.js';

const ROOT = new URL('../../', import.meta.url);
const data = JSON.parse(readFileSync(new URL('.cache/quantum/leaves.json', ROOT)));
const t0 = Date.now();
const ytr = data.train.map((r) => r.y), yte = data.test.map((r) => r.y);
const pm = (y) => y.map((v) => (v ? 1 : -1));
const round = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, typeof v === 'number' ? Math.round(v * 1000) / 1000 : v]));

// 5 folds over the training photos, fixed order
const r = prng(11), order = data.train.map((_, i) => i).sort(() => r() - 0.5);
const folds = [0, 1, 2, 3, 4].map((f) => order.filter((_, k) => k % 5 === f));
function cvPick(grid, fitScore) {
  let best = null;
  for (const g of grid) {
    const bal = folds.map((val) => { const tr = order.filter((i) => !val.includes(i)); return fitScore(g, tr, val); }).reduce((a, b) => a + b, 0) / folds.length;
    if (!best || bal > best.bal) best = { ...g, bal };
  }
  return best;
}
const pick = (rows, idx) => idx.map((i) => rows[i]);
const results = {};
const log = (k, v) => { results[k] = v; console.log(k, JSON.stringify(v)); };

// ---- 1. Quantum kernel (QML) vs RBF kernel, on the six colour features --------------------------------------------
{
  const scale = minMax(data.train.map((d) => d.colour));
  const toAng = (row) => scale(row).map((v) => v * Math.PI);
  const Xtr = data.train.map((d) => toAng(d.colour)), Xte = data.test.map((d) => toAng(d.colour));
  const Kq = quantumKernel(Xtr), Kr = (g) => rbfKernel(Xtr, Xtr, g);
  const sub = (K, a, b) => a.map((i) => b.map((j) => K[i][j]));
  const fit = (K) => (g, tr, val) => { const m = kernelRidge(sub(K(g), tr, tr), pm(pick(ytr, tr)), g.lambda); return scoreBinary(m.score(sub(K(g), val, tr)), pick(ytr, val), 0).balancedAccuracy; };
  const lambdas = [0.01, 0.1, 1];
  const qBest = cvPick(lambdas.map((lambda) => ({ lambda })), fit(() => Kq));
  const rbfCache = {}; const KrC = (g) => (rbfCache[g.gamma] ??= Kr(g.gamma));
  const cBest = cvPick([0.1, 0.5, 1, 2].flatMap((gamma) => lambdas.map((lambda) => ({ gamma, lambda }))), fit(KrC));
  const qm = kernelRidge(Kq, pm(ytr), qBest.lambda), cm = kernelRidge(KrC(cBest), pm(ytr), cBest.lambda);
  log('kernel_quantum_zz', round({ ...scoreBinary(qm.score(quantumKernel(Xte, Xtr)), yte, 0), qubits: 6, lambda: qBest.lambda, cvBalanced: qBest.bal }));
  log('kernel_classical_rbf', round({ ...scoreBinary(cm.score(rbfKernel(Xte, Xtr, cBest.gamma)), yte, 0), gamma: cBest.gamma, lambda: cBest.lambda, cvBalanced: cBest.bal }));
}

// ---- 2. Quanvolution (quantum computer vision) vs raw pixels, 8×8 grey image, same logistic classifier ------------
{
  const ops = randomFilter(3, 2);
  const qtr = data.train.map((d) => quanvolve(d.grey, 8, ops)), qte = data.test.map((d) => quanvolve(d.grey, 8, ops));
  const sq = minMax(qtr), sp = minMax(data.train.map((d) => d.grey)), sc = minMax(data.train.map((d) => d.colour));
  const run = (name, tr, te, extra = {}) => { const m = trainLogistic(tr, ytr); log(name, round({ ...scoreBinary(te.map(m.predict), yte), features: tr[0].length, ...extra })); };
  run('vision_quanvolution_logistic', qtr.map(sq), qte.map(sq), { qubitsPerPatch: 4, patches: 16 });
  run('vision_pixels_logistic', data.train.map((d) => sp(d.grey)), data.test.map((d) => sp(d.grey)));
  run('vision_quanvolution_plus_colour', data.train.map((d, i) => [...sq(qtr[i]), ...sc(d.colour)]), data.test.map((d, i) => [...sq(qte[i]), ...sc(d.colour)]));
  run('vision_pixels_plus_colour', data.train.map((d) => [...sp(d.grey), ...sc(d.colour)]), data.test.map((d) => [...sp(d.grey), ...sc(d.colour)]));
}

// ---- 3. Variational quantum classifier (quantum deep learning) vs logistic, six colour features --------------------
{
  const sc = minMax(data.train.map((d) => d.colour));
  const Xtr = data.train.map((d) => sc(d.colour)), Xte = data.test.map((d) => sc(d.colour));
  const best = cvPick([2, 3].map((layers) => ({ layers })), (g, tr, val) => {
    const m = trainVqc(pick(Xtr, tr), pick(ytr, tr), { layers: g.layers, steps: 60, batch: 24 });
    return scoreBinary(pick(Xtr, val).map(m.predict), pick(ytr, val)).balancedAccuracy;
  });
  const q = trainVqc(Xtr, ytr, { layers: best.layers, steps: 150, batch: 32 });
  log('dl_vqc_reuploading', round({ ...scoreBinary(Xte.map(q.predict), yte), qubits: 6, layers: best.layers, parameters: q.theta.length, cvBalanced: best.bal, lossStart: q.losses[0], lossEnd: q.losses.at(-1) }));
  const l = trainLogistic(Xtr, ytr);
  log('dl_classical_logistic', round({ ...scoreBinary(Xte.map(l.predict), yte), parameters: 7 }));
}

// ---- 4. Field photos, deep features: grouped 5-fold CV over all 731 PlantDoc tomato photos ---------------------------
// Inputs from notebooks/local/prep_quantum_deep.py: DINOv2-small features → PCA to 8 numbers per photo, fitted per fold
// on that fold's training photos. Each model's settings are chosen by 3-fold CV inside the training photos only.
const fieldCv = {};
{
  let deep = null;
  try { deep = JSON.parse(readFileSync(new URL('.cache/quantum/deep.json', ROOT))); } catch { console.log('no deep.json: run notebooks/local/prep_quantum_deep.py'); }
  if (deep) {
    const y = deep.y, n = y.length, scores = { quantum: Array(n), rbf: Array(n), vqc: Array(n), logistic8: Array(n) }, picked = { quantum: [], rbf: [], vqc: [] };
    const inner3 = (m) => [0, 1, 2].map((f) => ({ val: [...Array(m).keys()].filter((i) => i % 3 === f), tr: [...Array(m).keys()].filter((i) => i % 3 !== f) }));
    const sub = (K, a, b) => a.map((i) => b.map((j) => K[i][j]));
    // pick (kernel setting, λ) by inner balanced accuracy; Kfull(g) is the training-fold Gram matrix for setting g
    const pickKernel = (Kfull, settings, ytr) => {
      let best = null;
      for (const g of settings) {
        const K = Kfull(g);
        for (const lambda of [0.03, 0.3, 3]) {
          const bal = inner3(ytr.length).map(({ tr, val }) => {
            const m = kernelRidge(sub(K, tr, tr), pm(pick(ytr, tr)), lambda, 'balanced');
            return scoreBinary(m.score(sub(K, val, tr)), pick(ytr, val), 0).balancedAccuracy;
          }).reduce((a, b) => a + b, 0) / 3;
          if (!best || bal > best.bal) best = { g, lambda, bal };
        }
      }
      return best;
    };
    deep.folds.forEach((f, k) => {
      const ytr = pick(y, f.train), Ztr = f.ztrain, Zte = f.ztest;
      const qCache = new Map(), Kq = (bw) => { if (!qCache.has(bw)) qCache.set(bw, quantumKernel(Ztr, Ztr, { bandwidth: bw })); return qCache.get(bw); };
      const qb = pickKernel(Kq, [0.05, 0.1, 0.2, 0.4], ytr);
      kernelRidge(Kq(qb.g), pm(ytr), qb.lambda, 'balanced').score(quantumKernel(Zte, Ztr, { bandwidth: qb.g })).forEach((s, i) => { scores.quantum[f.test[i]] = s; });
      picked.quantum.push({ bandwidth: qb.g, lambda: qb.lambda });
      const rCache = new Map(), Kr = (g) => { if (!rCache.has(g)) rCache.set(g, rbfKernel(Ztr, Ztr, g)); return rCache.get(g); };
      const rb = pickKernel(Kr, [0.01, 0.03, 0.1, 0.3], ytr);
      kernelRidge(Kr(rb.g), pm(ytr), rb.lambda, 'balanced').score(rbfKernel(Zte, Ztr, rb.g)).forEach((s, i) => { scores.rbf[f.test[i]] = s; });
      picked.rbf.push({ gamma: rb.g, lambda: rb.lambda });
      // VQC and logistic on the same 8 numbers squeezed to [0, 1] (fitted on the training photos; a component's
      // ±2.5 spread maps to the full range, so a few outliers do not flatten the rest)
      const sq = (row) => row.map((v) => Math.min(1, Math.max(0, 0.5 + v / 5)));
      const Xtr = Ztr.map(sq), Xte = Zte.map(sq);
      const q = trainVqc(Xtr, ytr, { layers: 2, steps: 200, batch: 32, lr: 0.05, seed: 5 + k });
      Xte.forEach((xv, i) => { scores.vqc[f.test[i]] = q.predict(xv); });
      picked.vqc.push({ lossStart: round({ v: q.losses.slice(0, 10).reduce((a, b) => a + b, 0) / 10 }).v, lossEnd: round({ v: q.losses.slice(-10).reduce((a, b) => a + b, 0) / 10 }).v });
      const l = trainLogistic(Xtr, ytr, { steps: 1500 });
      Xte.forEach((xv, i) => { scores.logistic8[f.test[i]] = l.predict(xv); });
      console.log('field fold', k + 1, 'done', Math.round((Date.now() - t0) / 1000), 's');
    });
    const sc = (s, cut) => round(scoreBinary(s, y, cut));
    fieldCv.quantum_kernel_zz8 = { ...sc(scores.quantum, 0), qubits: 8, picked: picked.quantum };
    fieldCv.classical_rbf8 = { ...sc(scores.rbf, 0), picked: picked.rbf };
    fieldCv.vqc_reuploading8 = { ...sc(scores.vqc, 0.5), qubits: 8, layers: 2, parameters: 32, training: picked.vqc };
    fieldCv.classical_logistic8 = sc(scores.logistic8, 0.5);
    fieldCv.classical_logistic768 = { ...deep.ceilingLogistic, note: 'all 768 DINOv2 numbers, no PCA (scored in prep_quantum_deep.py on the same folds)' };
    fieldCv.data = { photos: n, healthy: y.filter((v) => !v).length, diseased: y.filter(Boolean).length, backbone: deep.backbone,
      duplicatesGrouped: deep.duplicatesGrouped, pcaVariance: deep.folds.map((f) => f.pcaVariance), source: deep.source };
    for (const [k2, v] of Object.entries(fieldCv)) if (k2 !== 'data') console.log(k2, JSON.stringify({ acc: v.accuracy, bal: v.balancedAccuracy, auc: v.auc }));
  }
}

const out = {
  generated: new Date().toISOString().slice(0, 10), seconds: Math.round((Date.now() - t0) / 1000),
  hardware: 'none: exact statevector simulation on a laptop (src/engine/quantum.js); no quantum computer was used',
  data: { source: data.source, train: data.train.length, test: data.test.length, testHealthy: yte.filter((v) => !v).length, testDiseased: yte.filter(Boolean).length, label: data.label },
  note: 'Field test is 92% diseased, so accuracy alone flatters a model that always says "diseased": read balanced accuracy and AUC. Settings chosen by 5-fold CV on training photos only.',
  results,
  fieldCv,
};
writeFileSync(new URL('src/data/models/colab/quantum_results.json', ROOT), JSON.stringify(out, null, 1) + '\n');
console.log('seconds', out.seconds);
