import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  zeroState, h, x, ry, rz, rx, cnot, expZ, probabilities, fidelity, zzFeatureMap, quantumKernel, kernelRidge,
  randomFilter, quanvPatch, quanvolve, vqcForward, vqcGradient, trainVqc, trainLogistic, scoreBinary, minMax,
} from './quantum.js';

const close = (a, b, e = 1e-9) => assert.ok(Math.abs(a - b) < e, `${a} vs ${b}`);

test('single-qubit gates match their textbook results', () => {
  close(expZ(zeroState(1), 0), 1);
  close(expZ(x(zeroState(1), 0), 0), -1);
  close(expZ(h(zeroState(1), 0), 0), 0);
  for (const t of [0.3, 1.2, 2.9]) {
    close(expZ(ry(zeroState(1), 0, t), 0), Math.cos(t));
    close(expZ(rx(zeroState(1), 0, t), 0), Math.cos(t));
    close(expZ(rz(ry(zeroState(1), 0, t), 0, 1.1), 0), Math.cos(t)); // RZ leaves ⟨Z⟩ alone
  }
});

test('H then CNOT makes a Bell state; probabilities sum to one', () => {
  const s = cnot(h(zeroState(2), 0), 0, 1);
  const p = probabilities(s);
  close(p[0], 0.5); close(p[3], 0.5); close(p[1] + p[2], 0);
  const big = zzFeatureMap([0.4, 1.7, 2.2, 0.9, 3.0]);
  close(probabilities(big).reduce((a, b) => a + b, 0), 1);
});

test('the quantum kernel is a proper kernel: 1 on the diagonal, symmetric, in [0, 1]', () => {
  const X = [[0.1, 0.5, 2], [1, 1, 1], [3, 0.2, 0.7], [0.1, 0.5, 2.05]];
  const K = quantumKernel(X);
  K.forEach((row, i) => { close(row[i], 1); row.forEach((v, j) => { close(v, K[j][i]); assert.ok(v >= -1e-12 && v <= 1 + 1e-12); }); });
  assert.ok(K[0][3] > K[0][2], 'near points are more alike');
  close(fidelity(zzFeatureMap(X[1]), zzFeatureMap(X[1])), 1);
});

test('kernel ridge separates two clusters', () => {
  const A = [[0.2, 0.3], [0.3, 0.2], [0.25, 0.25], [2.8, 2.9], [2.9, 2.7], [2.7, 2.8]], y = [-1, -1, -1, 1, 1, 1];
  const m = kernelRidge(quantumKernel(A), y, 0.05);
  const s = m.score(quantumKernel([[0.22, 0.28], [2.85, 2.75]], A));
  assert.ok(s[0] < 0 && s[1] > 0);
});

test('a quanvolution filter is fixed by its seed and keeps outputs in [−1, 1]', () => {
  const ops = randomFilter(3);
  assert.deepEqual(ops, randomFilter(3));
  const z = quanvPatch([0, 0.5, 1, 0.25], ops);
  assert.equal(z.length, 4); z.forEach((v) => assert.ok(v >= -1 && v <= 1));
  const img = Array.from({ length: 64 }, (_, i) => (i % 9) / 8);
  assert.equal(quanvolve(img, 8, ops).length, 64);
});

test('the parameter-shift gradient equals a finite difference', () => {
  const xv = [0.2, 0.7, 0.4], theta = Float64Array.from({ length: 2 * 3 * 2 }, (_, i) => 0.1 * i - 0.3);
  const g = vqcGradient(xv, theta, 2);
  theta.forEach((_, k) => {
    const p = Float64Array.from(theta), m = Float64Array.from(theta); p[k] += 1e-5; m[k] -= 1e-5;
    close(g[k], (vqcForward(xv, p, 2) - vqcForward(xv, m, 2)) / 2e-5, 1e-6);
  });
});

test('a VQC and logistic regression both learn an easy rule', () => {
  const X = Array.from({ length: 80 }, (_, i) => [((i * 37) % 80) / 80, ((i * 11) % 80) / 80]);
  const y = X.map(([a]) => (a > 0.5 ? 1 : 0));
  const q = trainVqc(X, y, { layers: 2, steps: 80, batch: 16 });
  const l = trainLogistic(X, y);
  assert.ok(scoreBinary(X.map(q.predict), y).accuracy > 0.85, 'vqc');
  assert.ok(scoreBinary(X.map(l.predict), y).accuracy > 0.9, 'logistic');
  assert.ok(q.losses.at(-1) < q.losses[0]);
});

test('scoreBinary: AUC 1 for a perfect ranking, 0.5 for ties; min–max clips unseen values', () => {
  close(scoreBinary([0.1, 0.2, 0.8, 0.9], [0, 0, 1, 1]).auc, 1);
  close(scoreBinary([0.5, 0.5, 0.5, 0.5], [0, 1, 0, 1]).auc, 0.5);
  const f = minMax([[0, 10], [2, 20]]);
  assert.deepEqual(f([1, 30]), [0.5, 1]);
});

test('kernel bandwidth: a small bandwidth keeps far-apart inputs similar, full angles make them near-orthogonal', () => {
  const A = [[0.3, 1.1, 2.0, 0.4, 2.8, 1.5], [2.1, 0.2, 0.9, 2.6, 0.5, 1.9]];
  const full = quantumKernel(A), narrow = quantumKernel(A, A, { bandwidth: 0.1 });
  close(narrow[0][0], 1); close(full[1][1], 1);
  assert.ok(narrow[0][1] > 50 * full[0][1], `${narrow[0][1]} vs ${full[0][1]}`);
});

test('balanced kernel ridge moves the decision toward the rare class', () => {
  const A = [[0.1], [0.2], [0.3], [0.4], [0.5], [0.6], [0.7], [2.5], [2.6]], y = [1, 1, 1, 1, 1, 1, 1, -1, -1];
  const K = quantumKernel(A, A, { bandwidth: 0.5 }), Kt = quantumKernel([[1.6]], A, { bandwidth: 0.5 });
  const plain = kernelRidge(K, y, 1).score(Kt)[0], bal = kernelRidge(K, y, 1, 'balanced').score(Kt)[0];
  assert.ok(bal < plain, `${bal} < ${plain}`);
});
