// Calibrates the photo check's sharpness cut-offs (src/engine/photoQuality.js) on the repo's own field photos.
// Each photo is shrunk to SIDE px and decoded to BMP with macOS `sips` (no npm image library needed), then measured as
// taken and after a box blur of radius 1, 2 and 3 px (a stand-in for camera shake / missed focus).
// Run: node scripts/build/photo_quality_calibrate.mjs   (macOS only; prints a table, writes nothing)
import { execFileSync } from 'node:child_process';
import { readFileSync, readdirSync, mkdtempSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { photoQuality, SIDE } from '../../src/engine/photoQuality.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '../..');
const dir = join(ROOT, 'src/assets/images');
const files = readdirSync(dir).filter((f) => f.endsWith('-900.webp'));
const tmp = mkdtempSync(join(tmpdir(), 'pq-'));

function readBmp(path) {
  const b = readFileSync(path);
  const off = b.readUInt32LE(10), w = b.readInt32LE(18), hRaw = b.readInt32LE(22), bpp = b.readUInt16LE(28);
  const h = Math.abs(hRaw), Bpp = bpp / 8, row = Math.ceil((w * Bpp) / 4) * 4;
  const data = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) {
    const sy = hRaw > 0 ? h - 1 - y : y;
    for (let x = 0; x < w; x++) {
      const p = off + sy * row + x * Bpp, q = (y * w + x) * 4;
      data[q] = b[p + 2]; data[q + 1] = b[p + 1]; data[q + 2] = b[p]; data[q + 3] = 255;
    }
  }
  return { data, width: w, height: h };
}
function boxBlur(img, r) {
  if (!r) return img;
  const { data, width: w, height: h } = img, out = new Uint8ClampedArray(data.length);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let s = [0, 0, 0], n = 0;
    for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
      const yy = Math.min(h - 1, Math.max(0, y + dy)), xx = Math.min(w - 1, Math.max(0, x + dx)), p = (yy * w + xx) * 4;
      s[0] += data[p]; s[1] += data[p + 1]; s[2] += data[p + 2]; n++;
    }
    const q = (y * w + x) * 4; out[q] = s[0] / n; out[q + 1] = s[1] / n; out[q + 2] = s[2] / n; out[q + 3] = 255;
  }
  return { data: out, width: w, height: h };
}

const rows = [];
for (const f of files) {
  const bmp = join(tmp, f.replace('.webp', '.bmp'));
  execFileSync('sips', ['-Z', String(SIDE), '-s', 'format', 'bmp', join(dir, f), '--out', bmp], { stdio: 'ignore' });
  const img = readBmp(bmp);
  const r = [0, 1, 2, 3].map((k) => photoQuality(boxBlur(img, k), { width: 900, height: 900 }));
  rows.push({ f, sharp: r.map((x) => Math.round(x.measures.sharpness)), verdict: r.map((x) => x.verdict[0]).join(''), luma: Math.round(r[0].measures.brightness), plant: +r[0].measures.plant.toFixed(2) });
}
console.log('photo'.padEnd(34), 'var(Lap) blur 0/1/2/3'.padEnd(26), 'verdicts', 'luma', 'plant');
for (const r of rows) console.log(r.f.padEnd(34), r.sharp.join(' / ').padEnd(26), r.verdict.padEnd(8), String(r.luma).padEnd(4), r.plant);
