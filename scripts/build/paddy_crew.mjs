// The people in the home page's footer landscape, from description to the sheets the page loads:
//   npm run paddy:crew                 everything (needs Blender 4.2+ with MPFB, see build_people.py; about 10 minutes)
//   npm run paddy:crew -- --only child,stook      some of them
//   npm run paddy:crew -- --pack       only pack frames already rendered
// 1. build_people.py makes the rigged bodies from paddy_crew.json   (.cache/paddy/glb)
// 2. paddy_crew.py poses, dresses, lights and renders each loop at twice the size   (.cache/paddy/frames);
//    doyel.py builds and renders the doyel
// 3. here: the frames become one WebP sheet per person, large and small, in public/art/paddy/, and their sizes,
//    timing and walking speed go to src/components/art/paddy/crew.json. Never edit those by hand.
import { existsSync, mkdirSync, readFileSync, writeFileSync, statSync } from 'node:fs';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import sharp from 'sharp';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..'), at = (...p) => path.join(ROOT, ...p);
const WORK = at('.cache/paddy'), GLB = path.join(WORK, 'glb'), FRAMES = path.join(WORK, 'frames'), OUT = at('public/art/paddy'), JSON_OUT = at('src/components/art/paddy/crew.json');
const SIZES = { l: 146, s: 84 }, RENDER = 272, FAR = { boatman: 0.6, helmsman: 0.36, passenger: 0.36, passenger2: 0.36, cutter3: 0.64, cutwoman2: 0.64, kite: 0.72, doyelfly: 3.84, doyelperch: 3.84 }; // pixels to a metre; the people in the boats, the far cutters and the kite are far off, so smaller; the doyel is small and near
const BIRD = (w) => w.startsWith('doyel');
const WHO = ['carrier', 'headload', 'cutter', 'cutwoman', 'carrier2', 'headload2', 'cutter2', 'cutter3', 'cutwoman2', 'boatman', 'helmsman', 'passenger', 'passenger2', 'child', 'kite', 'stook', 'laid', 'doyelfly', 'doyelperch'];
const arg = (n) => { const i = process.argv.indexOf(n); return i > 0 ? process.argv[i + 1] : null; };
const only = arg('--only')?.split(',') ?? WHO, packOnly = process.argv.includes('--pack');

const run = (args, ok) => new Promise((res, rej) => {
  const p = spawn('blender', ['-b', '--python-exit-code', '1', '-P', ...args], { cwd: ROOT }); let log = '';
  p.stdout.on('data', (d) => { log += d; }); p.stderr.on('data', (d) => { log += d; });
  p.on('error', rej); p.on('close', (c) => (c === 0 && log.includes(ok) ? res(log) : rej(new Error(`${args.at(-1)}: ${log.slice(-1500)}`))));
});
// Three at a time: enough to be quick, few enough to leave the computer usable.
async function pool(jobs, n = 3) { const q = [...jobs]; await Promise.all(Array.from({ length: n }, async () => { while (q.length) await q.shift()(); })); }

if (!packOnly) {
  for (const d of [GLB, FRAMES]) mkdirSync(d, { recursive: true });
  const need = [...new Set(only.filter((w) => !BIRD(w)).map((w) => (['stook', 'kite', 'laid'].includes(w) ? 'carrier' : w)))].filter((w) => !existsSync(path.join(GLB, `${w}.glb`)));
  await pool(need.map((w) => async () => { await run(['scripts/build/build_people.py', '--', 'scripts/build/paddy_crew.json', GLB, w], 'WROTE'); console.log('built', w); }));
  await pool(only.map((w) => async () => { await run(BIRD(w) ? ['scripts/build/doyel.py', '--', FRAMES, w] : ['scripts/build/paddy_crew.py', '--', GLB, FRAMES, w, '--ppm', String(RENDER), '--samples', '24'], `DONE ${w}`); console.log('rendered', w); }));
}

mkdirSync(OUT, { recursive: true });
const all = existsSync(JSON_OUT) ? JSON.parse(readFileSync(JSON_OUT, 'utf8')) : {};
let bytes = 0;
for (const w of only) {
  const info = JSON.parse(readFileSync(path.join(FRAMES, w, 'info.json'), 'utf8')), { n, T, tall, speed, string, go, step, cuts, free, beat } = info;
  const cols = Math.max(1, Math.min(n, Math.round(Math.sqrt((n * info.h) / info.w)))), rows = Math.ceil(n / cols), e = { n, T, cols, tall, ...(speed ? { speed } : {}), ...(string ? { string } : {}), ...(go ? { go, step, cuts, free } : {}), ...(beat ? { beat } : {}) };
  for (const [size, ppm] of Object.entries(SIZES)) {
    const px = ppm * (FAR[w] ?? 1), s = px / info.ppm, W = Math.round(info.w * s), H = Math.round(info.h * s);
    const tiles = await Promise.all(Array.from({ length: n }, (_, i) => sharp(path.join(FRAMES, w, `${String(i).padStart(3, '0')}.png`)).resize(W, H, { kernel: 'lanczos3' }).sharpen({ sigma: 0.6, m1: 0.5, m2: 1.2 }).png().toBuffer()));
    const file = path.join(OUT, `${w}-${size}.webp`);
    await sharp({ create: { width: cols * W, height: rows * H, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
      .composite(tiles.map((input, i) => ({ input, left: (i % cols) * W, top: Math.floor(i / cols) * H }))).webp({ quality: size === 's' ? 70 : 76, alphaQuality: 72, effort: 6, smartSubsample: true }).toFile(file);
    e[size] = { w: W, h: H, ppm: +px.toFixed(1), ox: +(info.ox * s).toFixed(2), oy: +(info.oy * s).toFixed(2) }; bytes += statSync(file).size;
    console.log(path.basename(file), `${cols * W}×${rows * H}`, `${(statSync(file).size / 1024).toFixed(0)} KB`);
  }
  all[w] = e;
  if (beat) { // one wing beat in a single row, for the bird that types the home page's line (components/home/HeroTypedLine.jsx)
    const s = 560 / info.ppm, W = Math.round(info.w * s), H = Math.round(info.h * s), tiles = await Promise.all(Array.from({ length: beat }, (_, i) => sharp(path.join(FRAMES, w, `${String(i).padStart(3, '0')}.png`)).resize(W, H, { kernel: 'lanczos3' }).png().toBuffer()));
    await sharp({ create: { width: beat * W, height: H, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } }).composite(tiles.map((input, i) => ({ input, left: i * W, top: 0 }))).webp({ quality: 78, alphaQuality: 80, effort: 6, smartSubsample: true }).toFile(path.join(OUT, 'doyel-beat.webp'));
    console.log('doyel-beat.webp', `${beat * W}×${H}`, `${(statSync(path.join(OUT, 'doyel-beat.webp')).size / 1024).toFixed(0)} KB`);
  }
}
writeFileSync(JSON_OUT, `${JSON.stringify(Object.fromEntries(WHO.filter((w) => all[w]).map((w) => [w, all[w]])))}\n`);
console.log(`${(bytes / 1024).toFixed(0)} KB in all`);
