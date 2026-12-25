// Records the lines Chakra says word for word every time (engine/smallTalk.js) in its own voice, once, so they are spoken at
// once, offline too, and use none of the day's voice quota.
//   node --env-file=.env.local scripts/build/voice_clips.mjs     makes what is missing, removes what is no longer said
// Writes public/voice/<key>.mp3 and src/voice/kept_clips.js. Bangla is kept only from Chakra's own voice (BN_VOICE), never from
// a stand-in. Needs ffmpeg and the Gemini keys (api/tts.js, about 24 requests for all of them).
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import tts, { BN_VOICE } from '../../api/tts.js';
import { TALK, LOOKING } from '../../src/engine/smallTalk.js';
import { clipKeys } from '../../src/voice/speech.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '../..'), OUT = join(ROOT, 'public/voice');
mkdirSync(OUT, { recursive: true });
const ffmpeg = ['/opt/homebrew/bin/ffmpeg', '/usr/local/bin/ffmpeg', '/usr/bin/ffmpeg'].find(existsSync);
if (!ffmpeg) throw new Error('ffmpeg is needed');
const jobs = [LOOKING, ...Object.values(TALK).flatMap((k) => k.say)].flatMap((l) => ['bn', 'en'].flatMap((lang) => clipKeys(l[lang], lang).map((c) => ({ ...c, lang }))));
const make = (body) => new Promise((done, fail) => {
  const res = { code: 200, setHeader() {}, status(c) { this.code = c; return this; }, json(b) { done(this.code === 200 ? b : { error: this.code }); return this; }, end() { done({ error: this.code }); } };
  Promise.resolve(tts({ method: 'POST', headers: {}, query: {}, body }, res)).catch(fail);
});
const todo = jobs.filter((j) => !existsSync(join(OUT, `${j.file}.mp3`)));
const work = async () => {
  for (let j; (j = todo.shift());) {
    const r = await make({ text: j.text, lang: j.lang, speaker: 'agent' }).catch((e) => ({ error: e.message }));
    if (!r.audio || (j.lang === 'bn' && r.voice !== BN_VOICE)) { console.log('not made', j.lang, r.error ?? r.voice, j.text.slice(0, 40)); continue; }
    const mp3 = spawnSync(ffmpeg, ['-loglevel', 'error', '-i', 'pipe:0', '-c:a', 'libmp3lame', '-b:a', '48k', '-ar', '24000', '-ac', '1', '-f', 'mp3', 'pipe:1'], { input: Buffer.from(r.audio, 'base64') }).stdout;
    if (mp3?.length > 1000) { writeFileSync(join(OUT, `${j.file}.mp3`), mp3); console.log('made', j.lang, Math.round(mp3.length / 1024), 'KB', j.text.slice(0, 40)); }
  }
};
await Promise.all([work(), work(), work()]);
const want = new Set(jobs.map((j) => j.file));
for (const f of readdirSync(OUT)) if (f.endsWith('.mp3') && !want.has(f.slice(0, -4))) rmSync(join(OUT, f));
const have = [...want].filter((f) => existsSync(join(OUT, `${f}.mp3`))).sort();
writeFileSync(join(ROOT, 'src/voice/kept_clips.js'), `// Written by scripts/build/voice_clips.mjs: the lines whose voice ships with the app (public/voice/<name>.mp3). Do not edit.\nexport const KEPT_CLIPS = new Set(${JSON.stringify(have)});\n`);
console.log(`${have.length} of ${want.size} lines are kept`);
