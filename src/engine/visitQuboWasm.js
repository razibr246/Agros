// Runs the visit QUBO's simulated annealing in WebAssembly (native/visit-anneal, Rust), with the same answer as
// `anneal` in visitQubo.js for the same seed; the JavaScript annealer stays the fallback when WebAssembly is missing or
// fails to load. Pure apart from instantiating the module the caller hands in (bytes or a fetch Response), so the
// tests run it in Node from the .wasm file and the app from its URL.
import { anneal as annealJs } from './visitQubo.js';

let instance = null;

/** Instantiate from bytes (ArrayBuffer/Uint8Array) or a Response (streaming). Returns true when ready. */
export async function loadVisitWasm(source) {
  try {
    const imports = {};
    const r = source instanceof Response || (typeof source?.arrayBuffer === 'function' && !(source instanceof ArrayBuffer))
      ? await WebAssembly.instantiate(await source.arrayBuffer(), imports)
      : await WebAssembly.instantiate(source, imports);
    instance = r.instance ?? r;
    return true;
  } catch {
    instance = null;
    return false;
  }
}
export const visitWasmReady = () => !!instance;
export function unloadVisitWasm() { instance = null; }

/** Same signature and result shape as visitQubo.js `anneal` (minus `flips`, which the Rust loop does not count). */
export function annealFast(q, opts = {}) {
  const { sweeps = 400, restarts = 4, seed = 7, t0 = null, t1 = 0.01 } = opts;
  if (!instance || !q.n) return { ...annealJs(q, opts), engine: 'js' };
  const ex = instance.exports;
  const n = q.n;
  ex.reset();
  const qp = ex.alloc(8 * n * n), vp = ex.alloc(8 * n), out = ex.alloc(n), scratch = ex.alloc(n);
  if (!qp || !vp || !out || !scratch) return { ...annealJs(q, opts), engine: 'js' };
  const mem = ex.memory.buffer;
  const Q = new Float64Array(mem, qp, n * n);
  for (let i = 0; i < n; i++) Q.set(q.Q[i], i * n);
  new Float64Array(mem, vp, n).set(q.v);
  const e = ex.anneal(qp, vp, n, q.k, q.offset, sweeps, restarts, seed >>> 0, t0 ?? 0, t1, out, scratch);
  const x = Uint8Array.from(new Uint8Array(ex.memory.buffer, out, n));
  return { x, energy: e, engine: 'wasm' };
}
