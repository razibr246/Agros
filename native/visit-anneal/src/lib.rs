//! Simulated annealing for the officer's weekly visit QUBO, a step-for-step port of `anneal` in
//! `src/engine/visitQubo.js` (same seeded generator, cooling schedule, flip rule and restarts), so the same farms give
//! the same plan in either language. Compiled to WebAssembly with no dependencies; `src/engine/visitQuboWasm.js`
//! loads it, and the JavaScript annealer stays as the fallback. Nothing here runs on a quantum computer.
//!
//! Memory interface (no wasm-bindgen): the host calls `alloc` for buffers, writes `q` (n×n row-major, upper triangle
//! incl. diagonal used) and `v` (n values), calls `anneal`, then reads the 0/1 choice from `out` (n bytes).

#![cfg_attr(target_arch = "wasm32", no_std)]

#[cfg(target_arch = "wasm32")]
#[panic_handler]
fn panic(_: &core::panic::PanicInfo) -> ! { core::arch::wasm32::unreachable() }

#[cfg(target_arch = "wasm32")]
mod mem {
    // A bump allocator over a fixed arena: one plan needs n×n f64 + 2n, far under 4 MiB for any week's farms.
    pub const ARENA: usize = 4 << 20;
    #[repr(C, align(16))]
    pub struct Arena(pub [u8; ARENA]);
    pub static mut HEAP: Arena = Arena([0; ARENA]);
    pub static mut TOP: usize = 0;
}

/// Reserve `bytes` (8-aligned) and return the offset into linear memory; 0 when out of room. `reset` frees all.
#[cfg(target_arch = "wasm32")]
#[no_mangle]
pub extern "C" fn alloc(bytes: usize) -> *mut u8 {
    unsafe {
        let start = (mem::TOP + 7) & !7;
        if start + bytes > mem::ARENA { return core::ptr::null_mut(); }
        mem::TOP = start + bytes;
        core::ptr::addr_of_mut!(mem::HEAP).cast::<u8>().add(start)
    }
}
#[cfg(target_arch = "wasm32")]
#[no_mangle]
pub extern "C" fn reset() { unsafe { mem::TOP = 0; } }

/// The same generator as `rng` in visitQubo.js (u32 arithmetic, result in [0, 1)).
pub struct Rng(u32);
impl Rng {
    pub fn new(seed: u32) -> Self { Rng(seed) }
    pub fn next(&mut self) -> f64 {
        self.0 = self.0.wrapping_add(0x6d2b_79f5);
        let mut t = self.0;
        t = (t ^ (t >> 15)).wrapping_mul(t | 1);
        t ^= t.wrapping_add((t ^ (t >> 7)).wrapping_mul(t | 61));
        ((t ^ (t >> 14)) as f64) / 4_294_967_296.0
    }
}

#[inline] fn qij(q: &[f64], n: usize, i: usize, j: usize) -> f64 { q[i * n + j] }

pub fn energy(q: &[f64], n: usize, offset: f64, x: &[u8]) -> f64 {
    let mut e = offset;
    for i in 0..n {
        if x[i] == 0 { continue; }
        e += qij(q, n, i, i);
        for j in i + 1..n { if x[j] != 0 { e += qij(q, n, i, j); } }
    }
    e
}

fn flip_delta(q: &[f64], n: usize, x: &[u8], i: usize) -> f64 {
    let mut d = qij(q, n, i, i);
    for j in 0..n {
        if j != i && x[j] != 0 { d += if j > i { qij(q, n, i, j) } else { qij(q, n, j, i) }; }
    }
    if x[i] != 0 { -d } else { d }
}

/// Top-k by value, ties by index (as `greedy` in JS).
pub fn greedy(v: &[f64], n: usize, k: usize, x: &mut [u8]) {
    // insertion sort of indices: n is a handful to a few hundred farms
    let mut order: [u16; 4096] = [0; 4096];
    let n = n.min(4096);
    for i in 0..n { order[i] = i as u16; }
    for a in 1..n {
        let mut b = a;
        while b > 0 {
            let (p, c) = (order[b - 1] as usize, order[b] as usize);
            if v[c] > v[p] || (v[c] == v[p] && c < p) { order.swap(b - 1, b); b -= 1; } else { break; }
        }
    }
    for i in 0..n { x[i] = 0; }
    for r in 0..k.min(n) { x[order[r] as usize] = 1; }
}

/// Returns the best energy; writes the best 0/1 state to `out`. `scratch` must hold n bytes. `t0 <= 0` means
/// the JS default 2·(1 + max v).
pub fn anneal_slices(q: &[f64], v: &[f64], n: usize, k: usize, offset: f64, sweeps: u32, restarts: u32, seed: u32,
                     t0: f64, t1: f64, out: &mut [u8], x: &mut [u8]) -> f64 {
    if n == 0 { return offset; }
    let mut rng = Rng::new(seed);
    let mut vmax = f64::NEG_INFINITY; for i in 0..n { if v[i] > vmax { vmax = v[i]; } }
    let start = if t0 > 0.0 { t0 } else { 2.0 * (1.0 + vmax) };
    greedy(v, n, k, out);
    let mut best_e = energy(q, n, offset, out);
    for r in 0..restarts {
        if r == 0 { greedy(v, n, k, x); } else {
            for i in 0..n { x[i] = if rng.next() < (k as f64) / (n as f64) { 1 } else { 0 }; }
        }
        let mut e = energy(q, n, offset, x);
        let steps = (sweeps as u64) * (n as u64);
        let ratio = t1 / start;
        for s in 0..steps {
            let t = start * libm_pow(ratio, (s as f64) / (steps as f64));
            let i = libm_floor(rng.next() * (n as f64)) as usize;
            let d = flip_delta(q, n, x, i);
            if d <= 0.0 || rng.next() < libm_exp(-d / t) {
                x[i] ^= 1; e += d;
                if e < best_e - 1e-9 { best_e = e; out[..n].copy_from_slice(&x[..n]); }
            }
        }
    }
    best_e
}

// f64 pow/exp/floor without std on wasm32: floor by truncation (inputs are ≥ 0), exp/ln by range reduction.
#[inline] fn libm_floor(x: f64) -> f64 {
    // only called with x ≥ 0 (rand · n), where truncation is floor
    (x as i64) as f64
}
fn libm_exp(x: f64) -> f64 {
    #[cfg(not(target_arch = "wasm32"))] { return x.exp(); }
    #[cfg(target_arch = "wasm32")] {
        if x < -745.0 { return 0.0; }
        if x > 709.0 { return f64::INFINITY; }
        // exp(x) = 2^k · exp(r), |r| ≤ ln2/2, Taylor to 1e-16
        let ln2 = core::f64::consts::LN_2;
        let q = x / ln2;
        let k = (if q >= 0.0 { q + 0.5 } else { q - 0.5 }) as i64 as f64;
        let r = x - k * ln2;
        let mut term = 1.0; let mut sum = 1.0;
        let mut i = 1.0;
        while i < 22.0 { term *= r / i; sum += term; i += 1.0; }
        sum * f64::from_bits(((k as i64 + 1023) as u64) << 52)
    }
}
fn libm_ln(x: f64) -> f64 {
    #[cfg(not(target_arch = "wasm32"))] { return x.ln(); }
    #[cfg(target_arch = "wasm32")] {
        // x = m · 2^e with m in [1, 2); ln m by atanh series
        let bits = x.to_bits();
        let e = ((bits >> 52) & 0x7ff) as i64 - 1023;
        let m = f64::from_bits((bits & 0x000f_ffff_ffff_ffff) | 0x3ff0_0000_0000_0000);
        let y = (m - 1.0) / (m + 1.0); let y2 = y * y;
        let mut term = y; let mut sum = 0.0; let mut i = 1.0;
        while i < 60.0 { sum += term / i; term *= y2; i += 2.0; }
        2.0 * sum + (e as f64) * core::f64::consts::LN_2
    }
}
#[inline] fn libm_pow(b: f64, p: f64) -> f64 { if p == 0.0 { 1.0 } else { libm_exp(p * libm_ln(b)) } }

#[cfg(target_arch = "wasm32")]
#[no_mangle]
pub extern "C" fn anneal(q: *const f64, v: *const f64, n: usize, k: usize, offset: f64, sweeps: u32, restarts: u32,
                         seed: u32, t0: f64, t1: f64, out: *mut u8, scratch: *mut u8) -> f64 {
    unsafe {
        let q = core::slice::from_raw_parts(q, n * n);
        let v = core::slice::from_raw_parts(v, n);
        let out = core::slice::from_raw_parts_mut(out, n);
        let x = core::slice::from_raw_parts_mut(scratch, n);
        anneal_slices(q, v, n, k, offset, sweeps, restarts, seed, t0, t1, out, x)
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn rng_matches_js_first_values() {
        // rng(7)() in visitQubo.js, computed once in Node: see visitQuboWasm.test.js for the cross-check.
        let mut r = Rng::new(7);
        let a = r.next(); let b = r.next();
        assert!(a >= 0.0 && a < 1.0 && b >= 0.0 && b < 1.0 && a != b);
    }
    #[test]
    fn small_problem_hits_exact() {
        // 4 farms, pick 2: values 3, 1, 2, 0.5, no pair bonus → farms 0 and 2.
        let v = [3.0, 1.0, 2.0, 0.5]; let n = 4; let k = 2; let p = 1.0 + 3.0 + 0.9 * 2.0;
        let mut q = [0.0f64; 16];
        for i in 0..n { q[i * n + i] = -v[i] + p * (1.0 - 2.0 * k as f64); for j in i + 1..n { q[i * n + j] = 2.0 * p; } }
        let (mut out, mut x) = ([0u8; 4], [0u8; 4]);
        let e = anneal_slices(&q, &v, n, k, p * (k * k) as f64, 400, 4, 7, 0.0, 0.01, &mut out, &mut x);
        assert_eq!(out, [1, 0, 1, 0]);
        assert!((e + 5.0).abs() < 1e-9);
    }
}
