// The home page's 3D films, from Blender scenes to the files the page loads:
//   npm run films:home                      make the people and cows if they are missing, render every frame, encode (needs Blender 5 and ffmpeg; hours)
//   npm run films:home -- --only drought    one film (officer, drought, flood, godagari, gowainghat, dacope)
//   npm run films:home -- --pack            only encode frames already rendered
// Everything in them is modelled and lit in Blender: scripts/build/film/ (world.py the shared world, shots.py the ten shots,
// cow.py the cow and its hair) and the people of paddy_crew.py. Frames stay in .cache/film3d/frames, and a stopped render
// carries on where it was. The pictures are illustrations of kinds of places, never a photograph of one, and the page says so.
// Free assets (film/assets.mjs fetches them; docs/DATA_SOURCES.md, "Home page films"): Poly Haven (CC0), NASA's Landsat 8
// model and Blue Marble, and the cow body by Josué Boisvert (CC BY 4.0), who is credited on /credits.
// Output: public/film/<name>.mp4 (no sound, no seam), <name>-s.mp4 for phones where there is one, <name>.webp (its first
// frame), and src/data/media/home_films.json. Do not edit those by hand.
import { existsSync, mkdirSync, writeFileSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { execFile, spawn } from 'node:child_process';
import { promisify } from 'node:util';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { assets } from './film/assets.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..'), at = (...p) => path.join(ROOT, ...p);
const CACHE = at('.cache/film3d'), FRAMES = path.join(CACHE, 'frames'), OUT = at('public/film'), JSON_OUT = at('src/data/media/home_films.json');
const sh = promisify(execFile), ff = (...a) => sh('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', ...a], { maxBuffer: 1 << 26 });
const FPS = 24, FADE = 0.5; // seconds two officer shots melt into one another

// shots and their frames, at the size they are rendered; a film of one shot is a loop by itself (its world comes round again), the officer's five are faded together
const FILMS = {
  officer: { w: 864, h: 864, crf: 27, small: 576, shots: { report: 108, orbit: 60, fields: 84, advice: 118, alert: 130 } },
  drought: { w: 1120, h: 630, crf: 27, shots: { drought: 288 } },
  flood: { w: 1120, h: 630, crf: 27, shots: { flood: 144 } },
  godagari: { w: 960, h: 400, crf: 22, shots: { godagari: 144 } },
  gowainghat: { w: 960, h: 400, crf: 22, shots: { gowainghat: 144 } },
  dacope: { w: 960, h: 400, crf: 22, shots: { dacope: 144 } },
};
const i = process.argv.indexOf('--only'), only = i > 0 ? process.argv[i + 1].split(',') : Object.keys(FILMS);

const blender = (ok, ...a) => new Promise((res, rej) => {
  const p = spawn('blender', ['-b', '--python-exit-code', '1', '-P', ...a], { cwd: ROOT, env: { ...process.env, PYTHONUNBUFFERED: '1' } }); let log = '';
  const on = (d) => { log = (log + d).slice(-8000); }; p.stdout.on('data', on); p.stderr.on('data', on);
  p.on('error', rej); p.on('close', (c) => (c === 0 && log.includes(ok) ? res() : rej(new Error(`${a.join(' ')}: ${log.slice(-1500)}`))));
});
if (!process.argv.includes('--pack')) { // one Blender at a time: each needs most of the graphics memory
  await assets();
  for (const c of ['red', 'grey', 'patched']) if (!existsSync(path.join(CACHE, `cow_${c}.blend`))) await blender('DONE cow', 'scripts/build/film/cow.py', '--', `.cache/film3d/cow_${c}.blend`, '--coat', c);
  for (const w of ['officer', 'farmer']) if (!existsSync(at(`.cache/paddy/glb/${w}.glb`))) await blender('WROTE', 'scripts/build/build_people.py', '--', 'scripts/build/film/people.json', '.cache/paddy/glb', w);
  for (const w of ['officer', 'caller', 'umbrella', 'kolshi', 'boatman']) if (!existsSync(path.join(CACHE, 'people', w, `${w}.blend`))) await blender(`DONE ${w}`, 'scripts/build/paddy_crew.py', '--', '.cache/paddy/glb', '.cache/film3d/x', w, '--bake', '.cache/film3d/people');
  for (const n of only) for (const s of Object.keys(FILMS[n].shots)) { await blender(`DONE ${s}`, 'scripts/build/film/shots.py', '--', s); console.log('rendered', s); }
}

mkdirSync(OUT, { recursive: true });
async function build(name) {
  const { w, h, crf, small, shots } = FILMS[name], list = Object.entries(shots), args = [], parts = [], one = list.length === 1;
  for (const [s, n] of list) { const have = existsSync(path.join(FRAMES, s)) ? readdirSync(path.join(FRAMES, s)).filter((f) => /^\d{4}\.png$/.test(f)).length : 0; if (have < n) throw new Error(`${s}: ${have} of ${n} frames rendered`); }
  const shot = (s, k, n) => { args.push('-framerate', String(FPS), '-start_number', '0', '-i', path.join(FRAMES, s, '%04d.png')); parts.push(`[${k}:v]scale=${w}:${h}:flags=lanczos,unsharp=5:5:0.35,trim=end_frame=${n},setpts=PTS-STARTPTS,settb=1/${FPS},format=yuv420p,setsar=1[v${k}]`); };
  let last = 'v0', total = 0; const starts = [0];
  if (one) { shot(list[0][0], 0, list[0][1]); total = list[0][1] / FPS; } else {
    // each shot is faded into the next and the last into the first; the first FADE seconds are then cut off, so the end runs on into the beginning
    const all = [...list, [list[0][0], Math.round(FADE * FPS) + 1]]; let t = 0; all.forEach(([s, n], k) => shot(s, k, n));
    for (let k = 1; k < all.length; k++) { t += all[k - 1][1] / FPS - FADE; parts.push(`[${last}][v${k}]xfade=transition=fade:duration=${FADE}:offset=${t.toFixed(4)}[x${k}]`); last = `x${k}`; if (k < list.length) starts.push(+(t - FADE / 2).toFixed(2)); }
    total = t; parts.push(`[${last}]trim=${FADE}:${(t + FADE).toFixed(4)},setpts=PTS-STARTPTS[out]`); last = 'out';
  }
  const mp4 = path.join(OUT, `${name}.mp4`), webp = path.join(OUT, `${name}.webp`), x264 = (q) => ['-an', '-c:v', 'libx264', '-preset', 'slow', '-tune', 'film', '-crf', String(q), '-profile:v', 'high', '-pix_fmt', 'yuv420p', '-g', '48', '-movflags', '+faststart', '-map_metadata', '-1'];
  await ff(...args, '-filter_complex', parts.join(';'), '-map', `[${last}]`, ...x264(crf), mp4);
  if (small) await ff('-i', mp4, '-vf', `scale=${small}:-2:flags=lanczos`, ...x264(26), path.join(OUT, `${name}-s.mp4`));
  const { default: sharp } = await import('sharp'), png = path.join(CACHE, `${name}.png`);
  await ff('-i', mp4, '-frames:v', '1', png); await sharp(png).webp({ quality: 72 }).toFile(webp);
  console.log(name, `${(statSync(mp4).size / 1048576).toFixed(2)} MB`, `poster ${(statSync(webp).size / 1024).toFixed(0)} KB`);
  return { seconds: +total.toFixed(2), ...(small ? { small: true } : {}), ...(one ? {} : { shots: Object.keys(shots), starts }) };
}
const films = existsSync(JSON_OUT) ? JSON.parse(readFileSync(JSON_OUT, 'utf8')).films : {};
for (const n of only) films[n] = await build(n);
writeFileSync(JSON_OUT, `${JSON.stringify({ made: 'Blender', films: Object.fromEntries(Object.keys(FILMS).filter((n) => films[n]).map((n) => [n, films[n]])) }, null, 1)}\n`);
