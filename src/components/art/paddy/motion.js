// How everything in the footer's paddy landscape moves. Pure: a time goes in, positions come out, so the scene can be
// drawn at any instant and tested without a browser (motion.test.js). The people move in scripts/build/paddy_crew.py.
import { clamp, lerp, smooth, hash } from '../../../engine/motion.js';

export const TAU = Math.PI * 2;
export const frac = (x) => x - Math.floor(x);

// Smooth value noise in one dimension, 0..1.
export function noise(x) {
  const i = Math.floor(x), f = x - i;
  return lerp(hash(i), hash(i + 1), f * f * (3 - 2 * f));
}

// The wind over the field at x (scene units) and t (seconds): slow gusts that travel to the right and a ripple riding
// on each, so a wave is seen crossing the crop instead of every plant rocking on its own clock. About 0 to 1.2.
export function wind(x, t) {
  const g = noise(x * 0.0042 - t * 0.3) * 0.7 + noise(x * 0.011 - t * 0.62 + 40) * 0.3;
  const r = Math.sin(x * 0.045 - t * 2.7) * 0.6 + Math.sin(x * 0.019 - t * 1.6 + 1.3) * 0.4;
  return 0.12 + 1.05 * g * g + r * (0.05 + 0.2 * g);
}

// ---------- birds ----------
// Bounding flight, as a magpie-robin really flies: a burst of beats that lifts it, then wings shut for a short dip.
// ph counts beats (0 = wings at the top, where they close and open again), shut is how far they are closed.
export function bounding(t, { period = 2.2, beats = 8 } = {}) {
  const u = frac(t / period), on = 0.7;
  return { shut: u < on ? 0 : Math.min(smooth((u - on) / 0.09), 1 - smooth((u - 0.92) / 0.08)), ph: Math.min(beats, (u / on) * beats), y: Math.cos(TAU * (u - 0.74)) * 5, tilt: -Math.sin(TAU * (u - 0.74)) * 0.13 };
}

// The crop answers a pointer: a row of light springs along the strip, pushed where the pointer passes.
export function makeSway(n = 72) {
  const x = new Float32Array(n), v = new Float32Array(n);
  return {
    push(at, f) { for (let i = 0; i < n; i++) { const d = i / (n - 1) - at; v[i] += f * Math.exp(-d * d * 420); } },
    step(dt) { const h = Math.min(dt, 0.04); for (let i = 0; i < n; i++) { v[i] += (-34 * x[i] - 3.4 * v[i]) * h; x[i] = clamp(x[i] + v[i] * h, -1.6, 1.6); } },
    at(u) { const p = clamp(u) * (n - 1), i = Math.min(n - 2, Math.floor(p)); return lerp(x[i], x[i + 1], p - i); },
  };
}
