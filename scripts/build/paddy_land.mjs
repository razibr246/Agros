// The country round the harvest in the home footer: the far bank with its village, palms, boats, egrets and ripe rice.
//   npm run paddy:land                 everything (needs Blender and the home films' models, see film/assets.mjs; about 15 minutes)
//   npm run paddy:land -- --only bank,tal      some of them
//   npm run paddy:land -- --pack       only pack pictures already rendered
// paddy_land.py renders them (.cache/paddy/land); here they become public/art/paddy/land-*.webp, large and small, and
// their sizes and places go to src/components/art/paddy/land.json. Never edit those by hand.
import { existsSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import sharp from 'sharp';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..'), at = (...p) => path.join(ROOT, ...p);
const WORK = at('.cache/paddy/land'), JSON_OUT = at('src/components/art/paddy/land.json');
const PPM = { bank: 26, coco: 26, coco2: 26, tal: 26, nouka: 58, sail: 34, egretfly: 72, egret: 118, hill: 180, bund: 146, cloud: 13 }, SMALL = 0.56; // pixels to a metre, large
const arg = (n) => { const i = process.argv.indexOf(n); return i > 0 ? process.argv[i + 1] : null; }, only = arg('--only')?.split(',') ?? Object.keys(PPM);

if (!process.argv.includes('--pack')) for (const w of only) {
  const r = spawnSync('blender', ['-b', '--python-exit-code', '1', '-P', at('scripts/build/paddy_land.py'), '--', WORK, w], { encoding: 'utf8', maxBuffer: 1e9 });
  if (r.status !== 0 || !r.stdout.includes(`DONE ${w}`)) throw new Error(`${w}: ${(r.stderr || r.stdout || String(r.error)).slice(-1200)}`);
  console.log('rendered', w);
}

const all = existsSync(JSON_OUT) ? JSON.parse(readFileSync(JSON_OUT, 'utf8')) : {};
for (const w of only) {
  const { n, T, w: iw, h: ih, ppm, ox, oy, ...more } = JSON.parse(readFileSync(path.join(WORK, w, 'info.json'), 'utf8')), cols = Math.max(1, Math.min(n, Math.round(Math.sqrt((n * ih) / iw))));
  const e = { n, T, cols, ...more };
  for (const [size, k] of [['l', 1], ['s', SMALL]]) {
    const s = (PPM[w] * k) / ppm, W = Math.round(iw * s), H = Math.round(ih * s), sx = W / iw, file = at('public/art/paddy', `land-${w}-${size}.webp`);
    const crisp = (q) => (w === 'bank' ? q : q.sharpen({ sigma: 0.6, m1: 0.5, m2: 1.2 })); // not the far bank: sharpening drew a pale, broken line round its misty trees and along the horizon
    const tiles = await Promise.all(Array.from({ length: n }, (_, i) => crisp(sharp(path.join(WORK, w, `${String(i).padStart(3, '0')}.png`)).resize(W, H, { kernel: 'lanczos3', fit: 'fill' })).png().toBuffer()));
    await sharp({ create: { width: cols * W, height: Math.ceil(n / cols) * H, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
      .composite(tiles.map((input, i) => ({ input, left: (i % cols) * W, top: Math.floor(i / cols) * H }))).webp({ quality: w === 'bank' ? 86 : size === 's' ? 72 : 78, alphaQuality: w === 'bank' ? 100 : 80, effort: 6, smartSubsample: true }).toFile(file);
    e[size] = { w: W, h: H, ppm: +(ppm * sx).toFixed(2), ox: +(ox * sx).toFixed(2), oy: +(oy * (H / ih)).toFixed(2) };
    console.log(path.basename(file), `${cols * W}×${Math.ceil(n / cols) * H}`, `${(statSync(file).size / 1024).toFixed(0)} KB`);
  }
  all[w] = e;
}
writeFileSync(JSON_OUT, `${JSON.stringify(Object.fromEntries(Object.keys(PPM).filter((w) => all[w]).map((w) => [w, all[w]])))}\n`);
