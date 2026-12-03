import test from 'node:test';
import assert from 'node:assert/strict';
import { photoQuality, laplacianVariance, focusSharpness, lumaOf, plantShare, fitSide, PQ, VIEWS } from './photoQuality.js';

// A synthetic leaf: green with a fine dark-spot checker pattern (sharp), or the same pattern box-blurred.
function leaf(w = 160, h = 160, { blur = 0, scale = 1, sky = false } = {}) {
  const d = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const spot = ((x >> 1) + (y >> 1)) % 2 === 0;
    const q = (y * w + x) * 4;
    const [r, g, b] = sky ? [150, 170, 210] : spot ? [60, 110, 40] : [120, 200, 90];
    d[q] = r * scale; d[q + 1] = g * scale; d[q + 2] = b * scale; d[q + 3] = 255;
  }
  if (!blur) return { data: d, width: w, height: h };
  const o = new Uint8ClampedArray(d.length);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) for (let c = 0; c < 3; c++) {
    let s = 0, n = 0;
    for (let dy = -blur; dy <= blur; dy++) for (let dx = -blur; dx <= blur; dx++) {
      const yy = Math.min(h - 1, Math.max(0, y + dy)), xx = Math.min(w - 1, Math.max(0, x + dx));
      s += d[(yy * w + xx) * 4 + c]; n++;
    }
    o[(y * w + x) * 4 + c] = s / n; o[(y * w + x) * 4 + 3] = 255;
  }
  return { data: o, width: w, height: h };
}
const big = { width: 1200, height: 900 };

test('a sharp, well-lit leaf passes', () => {
  const r = photoQuality(leaf(), big);
  assert.equal(r.verdict, 'good', JSON.stringify(r.reasons));
  assert.ok(r.measures.plant > 0.9);
});

test('blur lowers the focus measure and a strong blur asks for a retake', () => {
  const sharp = photoQuality(leaf(), big).measures.sharpness;
  const soft = photoQuality(leaf(160, 160, { blur: 3 }), big);
  assert.ok(soft.measures.sharpness < sharp / 10);
  assert.equal(soft.verdict, 'retake');
  assert.ok(soft.reasons.some((x) => x.id === 'blur'));
});

test('dark and glaring photos are caught, each with a reason in both languages', () => {
  const dark = photoQuality(leaf(160, 160, { scale: 0.25 }), big);
  assert.equal(dark.verdict, 'retake');
  assert.ok(dark.reasons.some((x) => x.id === 'dark' && x.bn && x.en));
  const white = { data: new Uint8ClampedArray(160 * 160 * 4).fill(255), width: 160, height: 160 };
  const g = photoQuality(white, big);
  assert.equal(g.verdict, 'retake');
  assert.ok(g.reasons.some((x) => x.id === 'glare'));
});

test('no plant in the picture is a warning, a tiny photo a retake', () => {
  assert.ok(photoQuality(leaf(160, 160, { sky: true }), big).reasons.some((x) => x.id === 'noplant'));
  assert.ok(photoQuality(leaf(), { width: 200, height: 150 }).reasons.some((x) => x.id === 'tiny'));
});

test('focus is read from the sharpest tiles: a sharp patch on a soft background still passes', () => {
  const soft = leaf(160, 160, { blur: 3 }), sharp = leaf();
  // paste the sharp top-left quarter into the soft image (a close-up with a blurred background)
  for (let y = 0; y < 80; y++) for (let x = 0; x < 80; x++) for (let c = 0; c < 4; c++) soft.data[(y * 160 + x) * 4 + c] = sharp.data[(y * 160 + x) * 4 + c];
  const y = lumaOf(soft.data, 160, 160);
  assert.ok(focusSharpness(y, 160, 160) > 3 * laplacianVariance(y, 160, 160));
  assert.notEqual(photoQuality(soft, big).verdict, 'retake');
});

test('helpers', () => {
  assert.deepEqual(fitSide(4000, 3000), { width: 320, height: 240 });
  assert.deepEqual(fitSide(200, 100), { width: 200, height: 100 });
  assert.equal(plantShare(new Uint8ClampedArray([0, 200, 0, 255]), 1, 1), 1);
  assert.equal(VIEWS.length, 3);
  assert.ok(PQ.blurRetake < PQ.blurWarn);
});
