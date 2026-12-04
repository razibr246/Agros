// Quantum machine learning, simulated: a small statevector simulator and three quantum models built on it. Pure, no
// React; tests in quantum.test.js; scored on real tomato-leaf photos by scripts/check/quantum_eval.mjs
// (src/data/models/colab/quantum_results.json; method and limits in docs/ALGORITHMS.md, "Quantum models").
//
// Nothing here runs on a quantum computer. The simulator keeps all 2^n complex amplitudes in memory, which is exact
// and fine for the handful of qubits used here (≤ 12), and is what any such circuit would compute on ideal, noise-free
// hardware. Real devices add noise and need many repeated shots; the scores here are therefore an upper bound for
// these circuits, not a measurement of any machine.
//
// The models:
//   quantumKernel  — fidelity kernel |<φ(x)|φ(y)>|² of a ZZ feature map (Havlíček et al., Nature 2019), used in a
//                    kernel ridge classifier (quantum machine learning)
//   quanvolve      — a quanvolutional layer (Henderson et al., 2019): each 2×2 patch of a grey image goes through a
//                    fixed random 4-qubit circuit, the four ⟨Z⟩ values become four feature maps (quantum computer vision)
//   vqc            — a variational quantum classifier with data re-uploading (Pérez-Salinas et al., Quantum 2020),
//                    trained by the parameter-shift rule and Adam (quantum deep learning)

// ---------------------------------------------------------------- the simulator

/** |0…0⟩ on n qubits. Qubit 0 is the least significant bit of the basis index. */
export function zeroState(n) {
  if (n < 1 || n > 16) throw new Error('1–16 qubits');
  const re = new Float64Array(1 << n), im = new Float64Array(1 << n);
  re[0] = 1;
  return { n, re, im };
}
const copy = (s) => ({ n: s.n, re: Float64Array.from(s.re), im: Float64Array.from(s.im) });

/** Applies a single-qubit gate [[a, b], [c, d]] (complex: each entry [re, im]) to qubit q, in place. */
function apply1(s, q, [[a, b], [c, d]]) {
  const bit = 1 << q, N = s.re.length, { re, im } = s;
  for (let i = 0; i < N; i++) {
    if (i & bit) continue;
    const j = i | bit;
    const r0 = re[i], i0 = im[i], r1 = re[j], i1 = im[j];
    re[i] = a[0] * r0 - a[1] * i0 + b[0] * r1 - b[1] * i1;
    im[i] = a[0] * i0 + a[1] * r0 + b[0] * i1 + b[1] * r1;
    re[j] = c[0] * r0 - c[1] * i0 + d[0] * r1 - d[1] * i1;
    im[j] = c[0] * i0 + c[1] * r0 + d[0] * i1 + d[1] * r1;
  }
  return s;
}
export const rx = (s, q, t) => { const c = Math.cos(t / 2), n = Math.sin(t / 2); return apply1(s, q, [[[c, 0], [0, -n]], [[0, -n], [c, 0]]]); };
export const ry = (s, q, t) => { const c = Math.cos(t / 2), n = Math.sin(t / 2); return apply1(s, q, [[[c, 0], [-n, 0]], [[n, 0], [c, 0]]]); };
export const rz = (s, q, t) => { const c = Math.cos(t / 2), n = Math.sin(t / 2); return apply1(s, q, [[[c, -n], [0, 0]], [[0, 0], [c, n]]]); };
export const h = (s, q) => { const r = Math.SQRT1_2; return apply1(s, q, [[[r, 0], [r, 0]], [[r, 0], [-r, 0]]]); };
export const x = (s, q) => apply1(s, q, [[[0, 0], [1, 0]], [[1, 0], [0, 0]]]);

/** CNOT with control c and target t, in place. */
export function cnot(s, c, t) {
  const cb = 1 << c, tb = 1 << t, { re, im } = s;
  for (let i = 0; i < re.length; i++) {
    if (!(i & cb) || (i & tb)) continue;
    const j = i | tb;
    let v = re[i]; re[i] = re[j]; re[j] = v;
    v = im[i]; im[i] = im[j]; im[j] = v;
  }
  return s;
}

/** ⟨Z⟩ of qubit q: P(0) − P(1). */
export function expZ(s, q) {
  const bit = 1 << q;
  let e = 0;
  for (let i = 0; i < s.re.length; i++) { const p = s.re[i] ** 2 + s.im[i] ** 2; e += i & bit ? -p : p; }
  return e;
}
export const probabilities = (s) => Array.from(s.re, (r, i) => r * r + s.im[i] ** 2);
/** |⟨a|b⟩|². */
export function fidelity(a, b) {
  let r = 0, i = 0;
  for (let k = 0; k < a.re.length; k++) { r += a.re[k] * b.re[k] + a.im[k] * b.im[k]; i += a.re[k] * b.im[k] - a.im[k] * b.re[k]; }
  return r * r + i * i;
}

/** A tiny seeded generator, so the random circuits and the training are the same on every run. */
export function prng(seed = 1) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = Math.imul(a ^ (a >>> 15), a | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

// ---------------------------------------------------------------- quantum kernel (QML)

/** ZZ feature map: `reps` × (H on all, RZ(2xᵢ), then for neighbours CNOT · RZ(2(π−xᵢ)(π−xⱼ)) · CNOT). x in [0, π]. */
export function zzFeatureMap(xv, reps = 2) {
  const n = xv.length, s = zeroState(n);
  for (let r = 0; r < reps; r++) {
    for (let q = 0; q < n; q++) { h(s, q); rz(s, q, 2 * xv[q]); }
    for (let q = 0; q < n - 1; q++) { cnot(s, q, q + 1); rz(s, q + 1, 2 * (Math.PI - xv[q]) * (Math.PI - xv[q + 1])); cnot(s, q, q + 1); }
  }
  return s;
}

/**
 * Gram matrices for a fidelity quantum kernel: K(A, B)[i][j] = |⟨φ(aᵢ)|φ(bⱼ)⟩|². `bandwidth` scales every angle before
 * encoding: with many qubits and full-size angles the states of different inputs are nearly orthogonal, K tends to the
 * identity and nothing generalises; a smaller bandwidth keeps the kernel informative.
 */
export function quantumKernel(A, B = A, { reps = 2, bandwidth = 1 } = {}) {
  const enc = (v) => zzFeatureMap(bandwidth === 1 ? v : v.map((t) => t * bandwidth), reps);
  const sa = A.map(enc), sb = B === A ? sa : B.map(enc);
  return sa.map((a) => sb.map((b) => fidelity(a, b)));
}
/** The classical counterpart: Gaussian (RBF) kernel. */
export const rbfKernel = (A, B = A, gamma = 1) => A.map((a) => B.map((b) => Math.exp(-gamma * a.reduce((s, v, i) => s + (v - b[i]) ** 2, 0))));

/**
 * Kernel ridge classifier on labels ±1: solves (K + λW⁻¹)α = y by Cholesky (W = per-sample weights, default all 1,
 * which is weighted least squares; 'balanced' weighs each class by n / (2·count)); returns score(Ktest) → decision values.
 */
export function kernelRidge(K, y, lambda = 0.1, weights = null) {
  const n = K.length;
  let w = weights;
  if (w === 'balanced') { const pos = y.filter((t) => t > 0).length; w = y.map((t) => n / (2 * Math.max(1, t > 0 ? pos : n - pos))); }
  const L = K.map((row, i) => row.map((v, j) => v + (i === j ? lambda / (w ? w[i] : 1) : 0)));
  for (let j = 0; j < n; j++) { // Cholesky in place (lower)
    let d = L[j][j];
    for (let k = 0; k < j; k++) d -= L[j][k] ** 2;
    if (d <= 0) throw new Error('kernel not positive definite');
    L[j][j] = Math.sqrt(d);
    for (let i = j + 1; i < n; i++) { let v = L[i][j]; for (let k = 0; k < j; k++) v -= L[i][k] * L[j][k]; L[i][j] = v / L[j][j]; }
  }
  const t = new Float64Array(n), alpha = new Float64Array(n);
  for (let i = 0; i < n; i++) { let v = y[i]; for (let k = 0; k < i; k++) v -= L[i][k] * t[k]; t[i] = v / L[i][i]; }
  for (let i = n - 1; i >= 0; i--) { let v = t[i]; for (let k = i + 1; k < n; k++) v -= L[k][i] * alpha[k]; alpha[i] = v / L[i][i]; }
  return { alpha, score: (Kt) => Kt.map((row) => row.reduce((s, v, j) => s + v * alpha[j], 0)) };
}

// ---------------------------------------------------------------- quanvolution (quantum computer vision)

/** A fixed random 4-qubit circuit for the quanvolutional filter: `layers` of random RY/RZ on each qubit and a CNOT ring. */
export function randomFilter(seed = 3, layers = 2) {
  const r = prng(seed), ops = [];
  for (let l = 0; l < layers; l++) {
    for (let q = 0; q < 4; q++) ops.push([r() < 0.5 ? 'ry' : 'rz', q, 2 * Math.PI * r()]);
    for (let q = 0; q < 4; q++) ops.push(['cnot', q, (q + 1) % 4]);
  }
  return ops;
}
const GATE = { rx, ry, rz, cnot };

/** One 2×2 patch (pixels in [0, 1]) through the filter: RY(πp) encoding, the random circuit, then ⟨Z⟩ of each qubit. */
export function quanvPatch(p, ops) {
  const s = zeroState(4);
  p.forEach((v, q) => ry(s, q, Math.PI * v));
  for (const [g, a, b] of ops) GATE[g](s, a, b);
  return [0, 1, 2, 3].map((q) => expZ(s, q));
}

/** Quanvolution of a size×size grey image (row-major, [0, 1]) with stride 2: 4 maps of (size/2)², flattened. */
export function quanvolve(img, size, ops) {
  const half = size / 2, out = new Array(4 * half * half);
  for (let r = 0; r < half; r++) for (let c = 0; c < half; c++) {
    const i = 2 * r * size + 2 * c;
    const z = quanvPatch([img[i], img[i + 1], img[i + size], img[i + size + 1]], ops);
    for (let k = 0; k < 4; k++) out[k * half * half + r * half + c] = z[k];
  }
  return out;
}

// ---------------------------------------------------------------- variational classifier (quantum deep learning)

/**
 * Data re-uploading circuit on n = x.length qubits, L layers: each layer RY(xᵢ·π) then trainable RY(θ), RZ(θ) on every
 * qubit and a CNOT chain. Output P(class 1) = (1 − ⟨Z₀⟩)/2. `theta` has L·n·2 entries.
 */
export function vqcForward(xv, theta, layers) {
  const n = xv.length, s = zeroState(n);
  let k = 0;
  for (let l = 0; l < layers; l++) {
    for (let q = 0; q < n; q++) { ry(s, q, Math.PI * xv[q]); ry(s, q, theta[k++]); rz(s, q, theta[k++]); }
    for (let q = 0; q < n - 1; q++) cnot(s, q, q + 1);
  }
  return (1 - expZ(s, 0)) / 2;
}

/** Exact gradient of vqcForward w.r.t. every θ by the parameter-shift rule (two circuit runs per parameter). */
export function vqcGradient(xv, theta, layers) {
  return theta.map((_, k) => {
    const p = Float64Array.from(theta), m = Float64Array.from(theta);
    p[k] += Math.PI / 2; m[k] -= Math.PI / 2;
    return (vqcForward(xv, p, layers) - vqcForward(xv, m, layers)) / 2;
  });
}

/** Trains a VQC with Adam on binary cross-entropy. X rows in [0, 1]; y 0/1. Class weights balance the two classes. */
export function trainVqc(X, y, { layers = 3, steps = 120, batch = 32, lr = 0.08, seed = 5 } = {}) {
  const r = prng(seed), n = X[0].length, P = layers * n * 2;
  const theta = Float64Array.from({ length: P }, () => (r() - 0.5) * 0.2);
  const m = new Float64Array(P), v = new Float64Array(P);
  const pos = y.filter((t) => t === 1).length, wPos = y.length / (2 * Math.max(1, pos)), wNeg = y.length / (2 * Math.max(1, y.length - pos));
  const losses = [];
  for (let t = 1; t <= steps; t++) {
    const g = new Float64Array(P);
    let loss = 0;
    for (let b = 0; b < batch; b++) {
      const i = Math.floor(r() * X.length), w = y[i] ? wPos : wNeg;
      const p = Math.min(1 - 1e-6, Math.max(1e-6, vqcForward(X[i], theta, layers)));
      loss += -w * (y[i] ? Math.log(p) : Math.log(1 - p));
      const dLdp = w * (y[i] ? -1 / p : 1 / (1 - p));
      vqcGradient(X[i], theta, layers).forEach((d, k) => { g[k] += (dLdp * d) / batch; });
    }
    losses.push(loss / batch);
    for (let k = 0; k < P; k++) { // Adam
      m[k] = 0.9 * m[k] + 0.1 * g[k]; v[k] = 0.999 * v[k] + 0.001 * g[k] ** 2;
      theta[k] -= (lr * (m[k] / (1 - 0.9 ** t))) / (Math.sqrt(v[k] / (1 - 0.999 ** t)) + 1e-8);
    }
  }
  return { theta, layers, losses, predict: (xv) => vqcForward(xv, theta, layers) };
}

// ---------------------------------------------------------------- classical baselines and scores

/** Logistic regression by full-batch gradient descent with L2 and balanced class weights. */
export function trainLogistic(X, y, { steps = 600, lr = 0.5, l2 = 1e-3 } = {}) {
  const d = X[0].length, w = new Float64Array(d + 1);
  const pos = y.filter((t) => t === 1).length, wPos = y.length / (2 * Math.max(1, pos)), wNeg = y.length / (2 * Math.max(1, y.length - pos));
  const f = (xv) => 1 / (1 + Math.exp(-(w[d] + xv.reduce((s, v, i) => s + v * w[i], 0))));
  for (let t = 0; t < steps; t++) {
    const g = new Float64Array(d + 1);
    X.forEach((xv, i) => { const e = (f(xv) - y[i]) * (y[i] ? wPos : wNeg); for (let k = 0; k < d; k++) g[k] += e * xv[k]; g[d] += e; });
    for (let k = 0; k <= d; k++) w[k] -= lr * (g[k] / X.length + (k < d ? l2 * w[k] : 0));
  }
  return { w, predict: f };
}

/** Column min–max scaling fitted on `train`, applied to any rows (clipped to [0, 1]). */
export function minMax(train) {
  const d = train[0].length, lo = Array(d).fill(Infinity), hi = Array(d).fill(-Infinity);
  for (const r of train) r.forEach((v, i) => { lo[i] = Math.min(lo[i], v); hi[i] = Math.max(hi[i], v); });
  return (row) => row.map((v, i) => Math.min(1, Math.max(0, (v - lo[i]) / (hi[i] - lo[i] || 1))));
}

/** Accuracy, balanced accuracy and ROC AUC for scores (higher = class 1) against 0/1 labels, at threshold `cut`. */
export function scoreBinary(scores, y, cut = 0.5) {
  let tp = 0, tn = 0, fp = 0, fn = 0;
  scores.forEach((s, i) => { const p = s >= cut ? 1 : 0; if (p && y[i]) tp++; else if (!p && !y[i]) tn++; else if (p) fp++; else fn++; });
  const idx = scores.map((s, i) => i).sort((a, b) => scores[a] - scores[b]);
  let rank = 0, sumPos = 0, nPos = 0;
  for (let k = 0; k < idx.length;) { // average ranks for ties
    let j = k; while (j + 1 < idx.length && scores[idx[j + 1]] === scores[idx[k]]) j++;
    const avg = (k + j) / 2 + 1;
    for (let m = k; m <= j; m++) if (y[idx[m]]) { sumPos += avg; nPos++; }
    rank = j + 1; k = j + 1;
  }
  const nNeg = y.length - nPos;
  return {
    n: y.length, accuracy: (tp + tn) / y.length,
    balancedAccuracy: ((tp / Math.max(1, tp + fn)) + (tn / Math.max(1, tn + fp))) / 2,
    auc: nPos && nNeg ? (sumPos - (nPos * (nPos + 1)) / 2) / (nPos * nNeg) : null,
    sensitivity: tp / Math.max(1, tp + fn), specificity: tn / Math.max(1, tn + fp), rank,
  };
}
