#!/usr/bin/env node
// Chakra's Bangladeshi voice on every Gemini key, so it stays one person when a key's quota runs out (docs/VOICE.md).
// A designed voice lives in one key's Google project, and the same description gives a slightly different speaker each
// time. So this designs a few per key, scripts/build/voice_match.py measures how alike each is to the original (a speaker
// recognition model), and only a match is listed; a key without one is never used for Bangla.
//   node scripts/design-bangla-voice.mjs           design up to 4 more voices on each key that has no match yet
//   .cache/venv-train/bin/python scripts/build/voice_match.py      score them (run the two in turn until enough keys match)
//   node scripts/design-bangla-voice.mjs --env     print the GEMINI_TTS_VOICES_BN line for .env.local and the host
//   node scripts/design-bangla-voice.mjs --clean   delete the designed voices that did not match (only ones made here)
// Voices and previews are kept in .cache/voice/designed (never committed). Keys are read from .env.local, never printed.
// The voice comes from a written description, not from any real person's recording.
import { mkdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { geminiKeys } from '../api/_keypool.js';

const ROOT = new URL('../', import.meta.url).pathname, DIR = `${ROOT}.cache/voice/designed/`, LIST = `${DIR}voices.json`;
const API = 'https://generativelanguage.googleapis.com/v1beta/voices';
const ORIGINAL = 'voice_zajpkutxwrdt'; // on key 1; the winner of the listening comparison
export const MATCH = 0.965; // two recordings of the original score 0.967 to 0.977 with each other
// Google's voice design guide: one or two clear sentences with the permanent traits (age, accent, timbre) work best.
const VOICE_PROMPT = 'A cheerful, expressive young Bangladeshi woman of twenty-four, a university graduate from Dhaka, speaking natural modern Bangladeshi Bangla with a gentle smile in her voice and lively, flowing rhythm.';

const env = existsSync(`${ROOT}.env.local`) ? readFileSync(`${ROOT}.env.local`, 'utf8') : '';
const read = (k) => process.env[k] ?? env.match(new RegExp(`^${k}=(.*)$`, 'm'))?.[1]?.trim().replace(/^(['"])(.*)\1$/, '$2');
const keys = geminiKeys({ GEMINI_API_KEYS: read('GEMINI_API_KEYS'), GEMINI_API_KEY: read('GEMINI_API_KEY') });
if (!keys.length) throw new Error('Set GEMINI_API_KEYS in .env.local first.');
mkdirSync(DIR, { recursive: true });
const list = existsSync(LIST) ? JSON.parse(readFileSync(LIST, 'utf8')) : [];
const save = () => writeFileSync(LIST, JSON.stringify(list, null, 1));
const call = (key, path = '', init = {}) => fetch(API + path, { ...init, headers: { 'content-type': 'application/json', 'x-goog-api-key': key }, signal: AbortSignal.timeout(80_000) });

const holds = await Promise.all(keys.map(async (k) => (await call(k, `/${ORIGINAL}`)).ok));
const best = keys.map((_, i) => (holds[i] ? { id: ORIGINAL, sim: 1 } : list.filter((v) => v.key === i + 1 && v.sim >= MATCH).sort((a, b) => b.sim - a.sim)[0]));

if (process.argv.includes('--env')) {
  console.log(`GEMINI_TTS_VOICES_BN=${best.map((v) => v?.id ?? '').join(',')}`);
} else if (process.argv.includes('--clean')) {
  const drop = list.filter((v) => v.sim !== undefined && v.id !== best[v.key - 1]?.id);
  for (const v of drop) if ((await call(keys[v.key - 1], `/${v.id}`, { method: 'DELETE' })).ok) list.splice(list.indexOf(v), 1);
  save(); console.log('kept', list.length, 'voices');
} else {
  const ref = await (await call(keys[0], `/${ORIGINAL}`)).json();
  if (ref.sample_audio?.data) writeFileSync(`${DIR}original.wav`, Buffer.from(ref.sample_audio.data, 'base64'));
  await Promise.all(keys.map(async (key, i) => {
    for (let n = 0; n < 4 && !best[i]; n++) {
      const r = await call(key, '', { method: 'POST', body: JSON.stringify({ store: true, voice: { model: 'gemini-3.8-flash-tts', type: 'prompted', display_name: 'Agros Bangladeshi woman', gender: 'female', language_code: 'bn-BD', region_code: 'BD', prompted: { input: VOICE_PROMPT } } }) }).catch(() => null);
      const v = await r?.json().catch(() => null);
      if (!v?.id) { console.log(`key ${i + 1}: ${r?.status ?? 'no answer'} ${v?.error?.message?.slice(0, 120) ?? ''}`); break; }
      if (v.sample_audio?.data) writeFileSync(`${DIR}${v.id}.wav`, Buffer.from(v.sample_audio.data, 'base64'));
      list.push({ key: i + 1, id: v.id }); save();
    }
  }));
  console.log(best.filter(Boolean).length, 'of', keys.length, 'keys have a match;', list.filter((v) => v.sim === undefined).length, 'new voices to score');
}
