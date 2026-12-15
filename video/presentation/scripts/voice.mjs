// Narration with the macOS British voice "Daniel": one audio file per scene, made sentence by sentence so captions
// line up exactly. Writes public/voice/<id>.wav and src/timing.json (seconds per scene and per sentence).
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync, mkdirSync, rmSync, existsSync } from 'node:fs';
import { join } from 'node:path';

const ROOT = new URL('..', import.meta.url).pathname;
const VOICE = process.env.VOICE || 'Daniel';
const RATE = process.env.RATE || '188';
const GAP = 0.2; // seconds of silence between sentences
const scenes = JSON.parse(readFileSync(join(ROOT, 'src/script.json'), 'utf8'));
const out = join(ROOT, 'public/voice');
const tmp = join(ROOT, 'out/tmp-voice');
mkdirSync(out, { recursive: true });
mkdirSync(tmp, { recursive: true });

const dur = (f) => Number(execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', f]).toString().trim());
const sentences = (t) => t.match(/[^.?!]+[.?!]+["']?|[^.?!]+$/g).map((s) => s.trim()).filter(Boolean);

const tpath = join(ROOT, 'src/timing.json');
const old = existsSync(tpath) ? JSON.parse(readFileSync(tpath, 'utf8')) : {};
const timing = {};
for (const sc of scenes) {
  if (!process.env.ALL && old[sc.id]?.text === sc.text && existsSync(join(out, `${sc.id}.wav`))) { timing[sc.id] = old[sc.id]; continue; }
  const parts = sentences(sc.text);
  const list = [];
  const caps = [];
  let t = 0;
  parts.forEach((s, i) => {
    const aiff = join(tmp, `${sc.id}-${i}.aiff`);
    const wav = join(tmp, `${sc.id}-${i}.wav`);
    execFileSync('say', ['-v', VOICE, '-r', RATE, '-o', aiff, s]);
    execFileSync('ffmpeg', ['-loglevel', 'error', '-y', '-i', aiff, '-af', `apad=pad_dur=${GAP}`, '-ar', '48000', '-ac', '1', wav]);
    const d = dur(wav);
    caps.push({ start: t, end: t + d - GAP, text: s });
    t += d;
    list.push(`file '${wav}'`);
  });
  writeFileSync(join(tmp, `${sc.id}.txt`), list.join('\n'));
  execFileSync('ffmpeg', ['-loglevel', 'error', '-y', '-f', 'concat', '-safe', '0', '-i', join(tmp, `${sc.id}.txt`), '-c', 'copy', join(out, `${sc.id}.wav`)]);
  timing[sc.id] = { seconds: t, text: sc.text, captions: caps };
  console.log(sc.id.padEnd(10), t.toFixed(1) + 's', parts.length, 'sentences');
}
writeFileSync(join(ROOT, 'src/timing.json'), JSON.stringify(timing, null, 1));
rmSync(tmp, { recursive: true, force: true });
const total = Object.values(timing).reduce((a, b) => a + b.seconds, 0);
console.log('total narration', (total / 60).toFixed(2), 'min');
