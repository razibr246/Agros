// Which farms the officer visits this week, as a QUBO (quadratic unconstrained binary optimisation), the problem form
// that quantum annealers take as input. Pure functions, no React.
//
// Honest scope: nothing here runs on a quantum computer. The QUBO is solved on the phone by simulated annealing (a
// classical method that quantum annealing generalises), checked against the exact answer in the tests, and can be
// exported as a plain list of terms for a quantum or quantum-inspired solver. For a week's handful of visits the
// classical solver is already exact or near it; the export is there so the same problem can be tried on such hardware
// when the office has access to one.
//
// The problem: choose exactly K farms. Each farm is worth its risk (worst hazard, number of high risks, how soon the
// first one is, and "not checked" farms are worth a visit to find out). Two chosen farms close to each other are worth
// a bonus, because one trip covers both. Energy to minimise:
//   E(x) = −Σ v_i x_i − Σ_{i<j} b_ij x_i x_j + P (Σ x_i − K)²
// with P large enough that breaking the K rule never pays.

export const SEV_VALUE = { high: 3, medium: 1.5 };
export const UNCHECKED_VALUE = 0.8; // a farm with no plan is "not checked", never safe: worth a visit to find out
export const NEAR_KM = 3; // farms closer than this share a trip (assumption)
export const PAIR_BONUS = 0.9; // bonus for two farms on top of each other, falling to 0 at NEAR_KM (assumption)

const R = 6371;
export function km(a, b) {
  const r = Math.PI / 180, dLat = (b.lat - a.lat) * r, dLon = (b.lon - a.lon) * r;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

/** A farm's worth from its triage row (engine/triage.js triageFarms). */
export function farmValue(row) {
  if (!row.checked) return UNCHECKED_VALUE;
  if (!row.worst) return 0.1;
  const soon = row.soonest == null ? 0 : 1.2 / (1 + Math.max(0, row.soonest));
  return (SEV_VALUE[row.worst] ?? 1) + 0.5 * (row.high ?? 0) + soon;
}

/**
 * Build the QUBO for choosing `k` of `rows`. Returns { n, k, Q (n×n upper-triangular incl. diagonal), offset, v, b }
 * so that E(x) = xᵀQx + offset over 0/1 vectors x.
 */
export function buildVisitQubo(rows, { k, nearKm = NEAR_KM, pairBonus = PAIR_BONUS } = {}) {
  const n = rows.length;
  const kk = Math.max(0, Math.min(k, n));
  const v = rows.map(farmValue);
  const b = Array.from({ length: n }, () => new Float64Array(n));
  for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) {
    const ok = Number.isFinite(rows[i].lat) && Number.isFinite(rows[j].lat);
    const d = ok ? km(rows[i], rows[j]) : Infinity;
    b[i][j] = d < nearKm ? pairBonus * (1 - d / nearKm) : 0;
  }
  // P exceeds anything one extra or one missing farm could gain.
  const P = 1 + Math.max(0, ...v) + pairBonus * Math.max(1, kk);
  const Q = Array.from({ length: n }, () => new Float64Array(n));
  // P(Σx − K)² = P Σ x_i (1 − 2K) + 2P Σ_{i<j} x_i x_j + P K²   (x_i² = x_i)
  for (let i = 0; i < n; i++) {
    Q[i][i] = -v[i] + P * (1 - 2 * kk);
    for (let j = i + 1; j < n; j++) Q[i][j] = -b[i][j] + 2 * P;
  }
  return { n, k: kk, Q, offset: P * kk * kk, v, b, P };
}

export function energy(q, x) {
  let e = q.offset;
  for (let i = 0; i < q.n; i++) {
    if (!x[i]) continue;
    e += q.Q[i][i];
    for (let j = i + 1; j < q.n; j++) if (x[j]) e += q.Q[i][j];
  }
  return e;
}
/** What the chosen set is worth (risk covered plus shared-trip bonus), the negative of the energy when Σx = K. */
export const worth = (q, x) => -energy(q, x);

// A small seeded random generator, so the same farms always give the same plan.
export function rng(seed = 1) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

/** The top-K by value alone: what a list sorted by risk gives. The baseline the annealer has to beat or match. */
export function greedy(q) {
  const order = [...q.v.keys()].sort((a, b) => q.v[b] - q.v[a] || a - b);
  const x = new Uint8Array(q.n);
  order.slice(0, q.k).forEach((i) => { x[i] = 1; });
  return x;
}

const flipDelta = (q, x, i) => {
  let d = q.Q[i][i];
  for (let j = 0; j < q.n; j++) if (j !== i && x[j]) d += j > i ? q.Q[i][j] : q.Q[j][i];
  return x[i] ? -d : d;
};

/**
 * Simulated annealing over single-bit flips, from the greedy pick, cooling geometrically; several restarts; keeps the
 * best state seen. Deterministic for a given seed.
 */
export function anneal(q, { sweeps = 400, restarts = 4, seed = 7, t0 = null, t1 = 0.01 } = {}) {
  if (!q.n) return { x: new Uint8Array(0), energy: q.offset, flips: 0 };
  const rand = rng(seed);
  const start = t0 ?? 2 * (1 + Math.max(...q.v));
  let best = greedy(q), bestE = energy(q, best), flips = 0;
  for (let r = 0; r < restarts; r++) {
    const x = r === 0 ? greedy(q) : Uint8Array.from({ length: q.n }, () => (rand() < q.k / q.n ? 1 : 0));
    let e = energy(q, x);
    const steps = sweeps * q.n;
    for (let s = 0; s < steps; s++) {
      const T = start * Math.pow(t1 / start, s / steps);
      const i = Math.floor(rand() * q.n);
      const d = flipDelta(q, x, i);
      if (d <= 0 || rand() < Math.exp(-d / T)) {
        x[i] ^= 1; e += d; flips++;
        if (e < bestE - 1e-9) { bestE = e; best = Uint8Array.from(x); }
      }
    }
  }
  return { x: best, energy: bestE, flips };
}

/** Every state (for checking, n ≤ 20). */
export function exact(q) {
  if (q.n > 20) throw new Error('exact: too many farms to try every choice');
  let best = null, bestE = Infinity;
  const x = new Uint8Array(q.n);
  for (let m = 0; m < 1 << q.n; m++) {
    for (let i = 0; i < q.n; i++) x[i] = (m >> i) & 1;
    const e = energy(q, x);
    if (e < bestE - 1e-12) { bestE = e; best = Uint8Array.from(x); }
  }
  return { x: best, energy: bestE };
}

/**
 * The week's visits: the K farms, in a short route order (nearest next, from the most urgent), the trips they share,
 * and how the plan compares with simply taking the riskiest K.
 */
export function planVisits(rows, { k = 5, seed = 7, nearKm = NEAR_KM, annealer = anneal } = {}) {
  const cand = rows.filter((r) => farmValue(r) > 0.15);
  if (!cand.length || k <= 0) return { picks: [], k: 0, considered: cand.length, gain: 0 };
  const q = buildVisitQubo(cand, { k, nearKm });
  // `annealer` may be the WebAssembly one (visitQuboWasm.js annealFast), which gives the same answer faster.
  const sol = annealer(q, { seed });
  const g = greedy(q);
  const chosen = [...sol.x].map((on, i) => (on ? i : -1)).filter((i) => i >= 0);
  // route: start at the most valuable, then nearest unvisited
  const left = new Set(chosen);
  const order = [];
  let cur = chosen.reduce((a, i) => (q.v[i] > q.v[a] ? i : a), chosen[0]);
  while (cur !== undefined) {
    order.push(cur); left.delete(cur);
    let next, nd = Infinity;
    for (const j of left) { const d = km(cand[cur], cand[j]); if (d < nd) { nd = d; next = j; } }
    cur = next;
  }
  const legs = order.slice(1).map((j, i) => km(cand[order[i]], cand[j]));
  const shared = [];
  for (let a = 0; a < chosen.length; a++) for (let c = a + 1; c < chosen.length; c++) {
    const i = Math.min(chosen[a], chosen[c]), j = Math.max(chosen[a], chosen[c]);
    if (q.b[i][j] > 0) shared.push([cand[i].id, cand[j].id]);
  }
  return {
    picks: order.map((i) => ({ row: cand[i], value: q.v[i] })),
    k: q.k, considered: cand.length, routeKm: legs.reduce((a, b) => a + b, 0), shared,
    worth: worth(q, sol.x), greedyWorth: worth(q, g), gain: worth(q, sol.x) - worth(q, g),
    flips: sol.flips, qubo: q, ids: cand.map((r) => r.id),
  };
}

/** The QUBO as plain terms for an outside solver: linear terms on the diagonal, quadratic above it (a dimod-style BQM). */
export function exportQubo(q, ids) {
  const linear = {}, quadratic = [];
  for (let i = 0; i < q.n; i++) {
    linear[ids[i]] = q.Q[i][i];
    for (let j = i + 1; j < q.n; j++) if (q.Q[i][j] !== 0) quadratic.push([ids[i], ids[j], q.Q[i][j]]);
  }
  return { format: 'qubo-binary', vartype: 'BINARY', offset: q.offset, k: q.k, linear, quadratic,
    note: 'Minimise offset + Σ linear·x + Σ quadratic·x·x over x ∈ {0,1}. Built by Agros engine/visitQubo.js; solved on the phone by simulated annealing, no quantum hardware used.' };
}
