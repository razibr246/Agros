// Hand-off package for DaVinci Resolve, Premiere Pro and CapCut, made from the rendered video:
//   out/editors/scenes/NN-<id>.mp4   one clip per scene (re-encoded, frame-accurate cuts)
//   out/editors/agros-narration.wav  the whole voice track, to replace or re-mix
//   out/editors/agros-captions.srt   English subtitles timed to the narration
//   out/editors/agros-timeline.edl   CMX3600 edit list of the scene clips (File > Import > Timeline in Resolve/Premiere)
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';

const ROOT = new URL('..', import.meta.url).pathname;
const FPS = 30, LEAD = 0.4, TAIL = 0.6;   // keep in step with src/Video.jsx
const scenes = JSON.parse(readFileSync(join(ROOT, 'src/script.json'), 'utf8')).filter((s) => (s.set || 'long') === 'long');
const timing = JSON.parse(readFileSync(join(ROOT, 'src/timing.json'), 'utf8'));
const src = join(ROOT, 'out/agros-presentation.mp4');
const dir = join(ROOT, 'out/editors');
mkdirSync(join(dir, 'scenes'), { recursive: true });

const frames = (id) => Math.ceil((LEAD + timing[id].seconds + TAIL) * FPS);
const tc = (f) => [Math.floor(f / (FPS * 3600)), Math.floor(f / (FPS * 60)) % 60, Math.floor(f / FPS) % 60, f % FPS].map((n) => String(n).padStart(2, '0')).join(':');
const srtT = (s) => { const ms = Math.round(s * 1000); const h = Math.floor(ms / 3600000), m = Math.floor(ms / 60000) % 60, sec = Math.floor(ms / 1000) % 60; return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')},${String(ms % 1000).padStart(3, '0')}`; };

let at = 0, n = 1;
const srt = [], edl = ['TITLE: Agros presentation', 'FCM: NON-DROP FRAME', ''];
scenes.forEach((s, i) => {
  const len = frames(s.id);
  const name = `${String(i + 1).padStart(2, '0')}-${s.id}.mp4`;
  execFileSync('ffmpeg', ['-loglevel', 'error', '-y', '-ss', String(at / FPS), '-i', src, '-frames:v', String(len), '-t', String(len / FPS),
    '-c:v', 'libx264', '-crf', '18', '-preset', 'medium', '-c:a', 'aac', '-b:a', '192k', join(dir, 'scenes', name)]);
  edl.push(`${String(i + 1).padStart(3, '0')}  AX       AA/V  C        00:00:00:00 ${tc(len)} ${tc(at)} ${tc(at + len)}`, `* FROM CLIP NAME: ${name}`, '');
  for (const c of timing[s.id].captions) {
    srt.push(`${n++}\n${srtT(at / FPS + LEAD + c.start)} --> ${srtT(at / FPS + LEAD + c.end)}\n${c.text}\n`);
  }
  at += len;
});
writeFileSync(join(dir, 'agros-captions.srt'), srt.join('\n'));
writeFileSync(join(dir, 'agros-timeline.edl'), edl.join('\n'));
execFileSync('ffmpeg', ['-loglevel', 'error', '-y', '-i', src, '-vn', '-ac', '1', '-ar', '48000', join(dir, 'agros-narration.wav')]);
// YouTube description with chapters (YouTube needs the first at 0:00 and each at least 10 s long).
let t0 = 0;
const chap = scenes.map((s) => { const m = Math.floor(t0 / 60), sec = Math.floor(t0 % 60); t0 += frames(s.id) / FPS; return `${m}:${String(sec).padStart(2, '0')} ${s.id === 'outro' ? 'Thank you' : s.title}`; });
writeFileSync(join(dir, 'youtube-description.txt'), [
  'Agros: climate-smart farming for Bangladesh. Team Doom, International AI Builders Congress (AgriSphere AI, Climate Smart Farming).',
  '',
  'Live app: https://agroscongress.vercel.app',
  'Code: https://github.com/razibr246/Agros',
  '',
  'Real data (NASA POWER, GPM IMERG, Sentinel-1/2, SoilGrids, GloFAS, Open-Meteo, DAM prices); sample farmers are marked as samples.',
  'Characters are illustrations made with Canva AI. Narration: ElevenLabs voices (George, British English; Ahasan for Chakra’s Bangla answer).',
  '',
  'Chapters',
  ...chap,
].join('\n'));
console.log('scenes', scenes.length, 'frames', at, 'captions', n - 1);
