// Speech I/O for the voice assistant: try the configured natural voice service, then fall back to installed browser
// voices. The Soniox pipeline in services/voice-agent remains the production phone-line path.

import { segmentsByLanguage, mainLanguage, speechPieces } from '../engine/langseg.js';
import { sentenceLines } from '../engine/spokenText.js';
import { KEPT_CLIPS } from './kept_clips.js';

const w = typeof window !== 'undefined' ? window : {};
export const sttSupported = () => !!(w.SpeechRecognition || w.webkitSpeechRecognition);
export const recorderSupported = () => typeof MediaRecorder !== 'undefined' && !!w.navigator?.mediaDevices?.getUserMedia;
const browserTtsSupported = () => !!w.speechSynthesis;
export const ttsSupported = () => browserTtsSupported() || (!!w.fetch && !!w.Audio);
// What this device can do before the farmer taps anything. Chrome's listening sends the sound to Google's speech
// service, so it needs the internet; the microphone needs an https page; Bangla listening on iPhone and iPad is not
// reliable, so they are told to type.
let lowBandwidthPref = 'auto'; // 'auto' | true | false

export function detectNetworkProfile(nav = w.navigator ?? {}) {
  const conn = nav.connection || nav.mozConnection || nav.webkitConnection || null;
  const effectiveType = String(conn?.effectiveType ?? '').toLowerCase() || null;
  const saveData = conn?.saveData === true;
  const downlink = typeof conn?.downlink === 'number' ? conn.downlink : null;
  const lowBandwidth = saveData || effectiveType === 'slow-2g' || effectiveType === '2g' || (downlink !== null && downlink > 0 && downlink < 0.25);
  return { effectiveType, saveData, downlink, lowBandwidth };
}

export function setLowBandwidthMode(mode = 'auto') {
  lowBandwidthPref = mode === true || mode === '2g' ? true : mode === false || mode === 'standard' ? false : 'auto';
  return lowBandwidthPref;
}

export function isLowBandwidth(opts = {}, nav = w.navigator ?? {}) {
  if (typeof opts?.lowBandwidth === 'boolean') return opts.lowBandwidth;
  if (opts?.bandwidth === '2g' || opts?.bandwidth === 'low') return true;
  if (lowBandwidthPref !== 'auto') return lowBandwidthPref;
  return detectNetworkProfile(nav).lowBandwidth;
}

export function voiceSupport(nav = w.navigator ?? {}) {
  const ua = nav.userAgent ?? '';
  const ios = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && (nav.maxTouchPoints ?? 0) > 1);
  const net = detectNetworkProfile(nav);
  return { stt: sttSupported(), tts: ttsSupported(), online: nav.onLine !== false, secure: w.isSecureContext !== false, ios, ...net };
}

// Keep recognition and speech tuned strictly to pure Bangladeshi Bangla (bn-BD) and pure British English (en-GB).
export const RECOGNITION_LANG = { bn: 'bn-BD', en: 'en-GB' };
export const SPEECH_LANG = { bn: 'bn-BD', en: 'en-GB' };

export function createRecognizer({ lang, onInterim, onFinal, onStart, onEnd, onError }) {
  const Rec = w.SpeechRecognition || w.webkitSpeechRecognition;
  if (!Rec) return null;
  const rec = new Rec();
  rec.lang = RECOGNITION_LANG[lang] ?? 'en-GB';
  rec.interimResults = true;
  rec.continuous = false;
  rec.maxAlternatives = 1;
  let finalText = '';
  rec.onstart = () => onStart?.();
  rec.onresult = (e) => {
    let interim = '';
    for (let i = e.resultIndex; i < e.results.length; i++) {
      const r = e.results[i];
      if (r.isFinal) finalText += r[0].transcript;
      else interim += r[0].transcript;
    }
    if (interim) onInterim?.(interim);
  };
  rec.onerror = (e) => onError?.(e.error || 'error');
  rec.onend = () => { const t = finalText.trim(); finalText = ''; if (t) onFinal?.(t); onEnd?.(!!t); };
  return rec;
}

const REC_MIME_TYPES = ['audio/webm;codecs=opus', 'audio/ogg;codecs=opus', 'audio/mp4', 'audio/webm'];
export function createAudioRecorder({ maxMs = 18_000, onStart, onData, onError, onEnd } = {}) {
  if (!recorderSupported()) return null;
  let recorder = null;
  let stream = null;
  let timer = null;
  let cancelled = false;
  let stopped = false;

  const cleanup = () => {
    if (timer) { clearTimeout(timer); timer = null; }
    try { stream?.getTracks().forEach((t) => t.stop()); } catch { /* ignore */ }
    stream = null;
  };

  return {
    async start() {
      try {
        stream = await w.navigator.mediaDevices.getUserMedia({
          audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
        });
        if (cancelled) { cleanup(); return; }
        const mimeType = REC_MIME_TYPES.find((t) => MediaRecorder.isTypeSupported?.(t)) ?? '';
        recorder = new MediaRecorder(stream, { ...(mimeType ? { mimeType } : {}), audioBitsPerSecond: 32000 });
        const chunks = [];
        recorder.ondataavailable = (e) => { if (e.data?.size > 0) chunks.push(e.data); };
        recorder.onerror = () => { cleanup(); onError?.('record-error'); onEnd?.(false); };
        recorder.onstop = () => {
          const finalMime = (recorder.mimeType || mimeType || 'audio/webm').split(';')[0].trim().toLowerCase();
          cleanup();
          if (cancelled || !chunks.length) { onEnd?.(false); return; }
          const blob = new Blob(chunks, { type: finalMime });
          const reader = new FileReader();
          reader.onloadend = () => {
            const b64 = String(reader.result ?? '').split(',')[1] ?? '';
            if (b64 && !cancelled) onData?.({ base64: b64, mime: finalMime });
            else onEnd?.(false);
          };
          reader.onerror = () => { onError?.('read-error'); onEnd?.(false); };
          reader.readAsDataURL(blob);
        };
        recorder.start(250);
        onStart?.();
        timer = setTimeout(() => { if (!stopped && !cancelled) this.stop(); }, maxMs);
      } catch (err) {
        cleanup();
        const name = err?.name || '';
        onError?.(/NotAllowed|Permission/i.test(name) ? 'not-allowed' : /NotFound|Devices/i.test(name) ? 'no-mic' : 'record-error');
        onEnd?.(false);
      }
    },
    stop() {
      if (stopped || cancelled) return;
      stopped = true;
      try { if (recorder && recorder.state !== 'inactive') recorder.stop(); else { cleanup(); onEnd?.(false); } } catch { cleanup(); onEnd?.(false); }
    },
    cancel() {
      cancelled = true;
      stopped = true;
      try { if (recorder && recorder.state !== 'inactive') recorder.stop(); else cleanup(); } catch { cleanup(); }
    },
  };
}

export async function transcribeVoiceTurn({ base64, mime, lang = 'bn' }) {
  if (!base64 || !mime) return { ok: false, error: 'empty' };
  try {
    const r = await fetch('/api/transcribe', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ audio: base64, mime, lang }),
      signal: AbortSignal.timeout(30_000),
    });
    if (!r.ok) return { ok: false, status: r.status, error: 'transcribe-failed' };
    const j = await r.json();
    const text = String(j?.transcript?.text ?? '').trim();
    return text ? { ok: true, text, dialect: j.transcript?.dialect ?? null, model: j.model } : { ok: false, error: 'empty' };
  } catch {
    return { ok: false, error: 'network' };
  }
}

// Voices load asynchronously in most browsers.
let voicesPromise = null;
export function loadVoices() {
  if (!browserTtsSupported()) return Promise.resolve([]);
  const synthesis = w.speechSynthesis;
  const available = synthesis.getVoices();
  if (available.length) return Promise.resolve(available);
  if (voicesPromise) return voicesPromise;
  voicesPromise = new Promise((resolve) => {
    let timer;
    const finish = (timedOut = false) => {
      const voices = synthesis.getVoices();
      if (!voices.length && !timedOut) return;
      synthesis.removeEventListener?.('voiceschanged', changed);
      clearTimeout(timer);
      voicesPromise = null; // An empty timeout must not poison later attempts after the browser loads voices.
      resolve(voices);
    };
    const changed = () => finish();
    synthesis.addEventListener?.('voiceschanged', changed);
    timer = setTimeout(() => finish(true), 2000);
    finish();
  });
  return voicesPromise;
}

// The most human-sounding voice for the language: within the preferred locales (Bangladeshi Bangla first), a neural
// voice beats the old concatenative ones. Browsers name them: Edge "… Online (Natural)", Chrome "Google …", Apple
// "… (Enhanced)" or "(Premium)" once downloaded in Settings.
const NATURAL = /natural|neural|online|enhanced|premium|google/i;
export function pickVoice(voices, lang) {
  const want = lang === 'bn' ? ['bn-bd', 'bn', 'bn-in'] : ['en-gb', 'en', 'en-us', 'en-in'];
  const code = (x) => x.lang.toLowerCase().replace('_', '-');
  // Edge's Bangladeshi woman is Nabanita (bn-BD); UK British women: Sonia, Libby, Maisie, Serena, Martha, Kate, Stephanie, Hazel, Susan, Google UK English Female.
  const preferredBn = /\b(nabanita|bangladesh|female|woman)\b/i;
  const preferredGb = /\b(sonia|libby|maisie|serena|martha|kate|stephanie|hazel|susan|google uk english female|female|woman|uk english)\b/i;
  const feminine = lang === 'bn' ? preferredBn : preferredGb;
  for (const c of want) {
    const here = voices.filter((x) => c.length === 2 ? code(x) === c : code(x) === c || code(x).startsWith(`${c}-`));
    if (here.length) return here.find((x) => feminine.test(x.name) && NATURAL.test(x.name))
      ?? here.find((x) => feminine.test(x.name))
      ?? here.find((x) => NATURAL.test(x.name))
      ?? here.find((x) => x.default)
      ?? here[0];
  }
  return null;
}
// A device voice good enough to stand in for Chakra's: a natural one of the right country (Edge's Nabanita from Bangladesh, a
// British one). An Indian Bangla, American or robotic voice is not used in its place.
export function standInVoice(voices, lang) {
  const v = pickVoice(voices, lang);
  return v && isNaturalVoice(v) && v.lang.toLowerCase().replace('_', '-').startsWith(lang === 'bn' ? 'bn-bd' : 'en-gb') ? v : null;
}
export const isNaturalVoice = (v) => !!v && NATURAL.test(v.name);

// Chrome cuts long utterances off after ~15 s, so speak sentence by sentence; "…" marks a longer, deliberate pause.
const chunks = (text) => text.split(/(?<=[।.?!…])\s+/).map((s) => s.trim()).filter(Boolean);

// gap: a breath between sentences, in ms (0 queues them back to back, as the voice assistant wants); a sentence
// ending in "…" is followed by twice that, like a speaker letting a point land.
let run = 0;
export async function speak(text, lang, { rate = 0.97, pitch = 1, gap = 130, onEnd } = {}) {
  if (!browserTtsSupported()) return { ok: false, reason: 'unsupported' };
  const voices = await loadVoices();
  const voice = pickVoice(voices, lang);
  w.speechSynthesis.cancel();
  if (!voice && lang === 'bn') return { ok: false, reason: 'no-bangla-voice' };
  const parts = chunks(text);
  const me = ++run;
  const say = (p, last, next) => {
    const u = new SpeechSynthesisUtterance(p.replace(/…$/, '।'));
    u.lang = voice?.lang ?? SPEECH_LANG[lang] ?? 'en-GB';
    if (voice) u.voice = voice;
    u.rate = rate; u.pitch = pitch;
    u.onend = () => (last ? onEnd?.() : next?.());
    u.onerror = () => (last ? onEnd?.() : next?.());
    w.speechSynthesis.speak(u);
  };
  if (!gap) parts.forEach((p, i) => say(p, i === parts.length - 1));
  else {
    const step = (i) => { if (me !== run) return; say(parts[i], i === parts.length - 1, () => setTimeout(() => step(i + 1), parts[i].endsWith('…') ? gap * 2 : gap)); };
    step(0);
  }
  return { ok: true, voice: voice?.name ?? null };
}

// The natural voice: Gemini text-to-speech through api/tts.js (a young Bangladeshi woman's Bangla, fluent British
// English), played as audio. Kept steady on purpose: one voice for the whole conversation, never a quiet switch.
// * Every clip is remembered, in memory and in the browser's Cache Storage, so a line heard once (the greeting, a
//   briefing, a common answer) plays at once on every later visit, in the same voice, without using the day's quota.
// * A long reply is spoken as two clips: the first sentence is fetched on its own, so speech starts in a few seconds
//   while the rest is made. Short replies stay one clip (the free tier allows few requests a day).
// * A slow or failed request is tried once more before anything else happens. Only when there is no key, no quota left
//   or no network does the device's own voice speak, and naturalVoiceState() says why so the screen can tell the person.
let audio = null;
let ttsOff = null; // null, or why the natural voice is off: 'no-key' | 'quota'
let ttsCooldownUntil = 0; // transient 429 cooldown instead of permanent session lock
const QUOTA_COOLDOWN_MS = 60_000;
export const naturalVoiceState = () => {
  if (ttsOff === 'no-key') return 'no-key';
  if (ttsCooldownUntil > Date.now()) return 'quota';
  if (ttsOff === 'quota') ttsOff = null;
  return ttsOff;
};
export const resetNaturalVoice = () => { ttsOff = null; ttsCooldownUntil = 0; };
const VOICE_CACHE = 'fs360-voice-v6'; // v6: one Bangla voice on every key; older clips are of other women
const cleanForSpeech = (t) => sentenceLines(t, /[\u0980-\u09FF]{2,}/.test(String(t ?? '')) ? 'bn' : 'en').replace(/\[(?:cite|f):[^\]]+\]/gi, '').replace(/[*_`~]+/g, '').replace(/\s+/g, ' ').trim();
// Replays (the children's "Dream again", a repeated briefing) should not wait for the network again: up to 64 clips,
// and at most ~16 MB of audio text in memory, the oldest dropped first.
const clips = new Map();
const MAX_CLIPS = 64, MAX_CHARS = 16_000_000;
let clipChars = 0;
const keepClip = (key, src) => {
  clips.set(key, src); clipChars += src.length;
  while (clips.size > MAX_CLIPS || (clipChars > MAX_CHARS && clips.size > 1)) {
    const [k, v] = clips.entries().next().value;
    clips.delete(k); clipChars -= v.length;
  }
};
const hashKey = (k) => { let h = 2166136261; for (let i = 0; i < k.length; i++) h = Math.imul(h ^ k.charCodeAt(i), 16777619); return `${(h >>> 0).toString(36)}-${k.length}`; };
const cacheReq = (key) => new Request(`${w.location?.origin ?? ''}/__voice/${hashKey(key)}`);
async function storedClip(key) {
  try { const c = await w.caches?.open(VOICE_CACHE); const r = await c?.match(cacheReq(key)); if (r) return await r.text(); } catch { /* blocked: the shipped clips are still there */ }
  return shippedClip(key);
}
// The lines Chakra says word for word every time ship with the app in its own voice (scripts/build/voice_clips.mjs).
async function shippedClip(key) {
  if (!KEPT_CLIPS.has(hashKey(key))) return null;
  try {
    const r = await fetch(`${import.meta.env?.BASE_URL ?? './'}voice/${hashKey(key)}.mp3`);
    if (!r.ok) return null;
    const pcm = (await new OfflineAudioContext(1, 1, RATE).decodeAudioData(await r.arrayBuffer())).getChannelData(0), out = new DataView(new ArrayBuffer(pcm.length * 2));
    for (let i = 0; i < pcm.length; i++) out.setInt16(i * 2, Math.max(-1, Math.min(1, pcm[i])) * 32767, true);
    return wavDataUrl([new Uint8Array(out.buffer)]);
  } catch { return null; }
}
/** The clips one line is spoken from: what is said and the file name of each (used by the script that records them). */
export const clipKeys = (text, lang) => { const t = cleanForSpeech(text); return speechPieces(t).map((x) => ({ text: x, file: hashKey(`${mainLanguage(t, lang)}|agent|std|${x}`) })); };
async function storeClip(key, src) {
  try { const c = await w.caches?.open(VOICE_CACHE); await c?.put(cacheReq(key), new Response(src)); } catch { /* storage full or blocked: memory only */ }
}

// One clip: memory, then Cache Storage, then api/tts.js with one retry on a slow or failed request.
let voiceKey = 0; // the key that spoke last, sent back so the next line has the same voice
const making = new Map(); // clips being made now, so opening Chakra joins the one already on its way
function fetchClip(text, lang, speaker = 'agent', opts = {}) {
  const key = `${lang}|${speaker}|${isLowBandwidth(opts) ? '2g' : 'std'}|${text}`;
  if (!making.has(key)) making.set(key, makeClip(key, text, lang, speaker, opts).finally(() => making.delete(key)));
  return making.get(key);
}
async function makeClip(key, text, lang, speaker, opts) {
  const lowBw = isLowBandwidth(opts);
  const mem = clips.get(key);
  if (mem) return { src: mem };
  const kept = await storedClip(key);
  if (kept) { keepClip(key, kept); return { src: kept }; }
  if (naturalVoiceState() || w.navigator?.onLine === false) return { fail: naturalVoiceState() ?? 'offline' };
  const payload = lowBw
    ? { text, lang, speaker, bandwidth: '2g', codec: 'opus', maxBitrateKbps: 12 }
    : { text, lang, speaker, ...(opts.fast ? { fast: true } : {}), ...(speaker === 'agent' && voiceKey ? { key: voiceKey } : {}) };
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const r = await fetch('/api/tts', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(payload), signal: AbortSignal.timeout(25000) });
      if (r.status === 503 || r.status === 404) { ttsOff = 'no-key'; return { fail: ttsOff }; }
      if (r.status === 429) { ttsOff = 'quota'; ttsCooldownUntil = Date.now() + QUOTA_COOLDOWN_MS; return { fail: 'quota' }; }
      if (r.ok) {
        const j = await r.json();
        if (speaker === 'agent' && j.key) voiceKey = j.key;
        const src = `data:${j.mime};base64,${j.audio}`;
        keepClip(key, src); storeClip(key, src);
        return { src };
      }
    } catch { /* timeout or network: one more try */ }
  }
  return { fail: 'error' };
}

// What one reply is spoken as: its Bangla and English parts in order (each with its own voice), and the first part's
// opening sentence on its own when the reply is long, so speech starts sooner (single request in 2G mode).
function speechParts(t, lang, lowBw = false) {
  const segs = segmentsByLanguage(t, lang);
  if (!segs.length) return [{ text: t, lang }];
  if (lowBw) return segs;
  const [head, ...rest] = segs;
  return [...splitFirst(head.text).map((x) => ({ text: x, lang: head.lang })), ...rest];
}

// Chakra's own voice, played as it is made (api/tts.js with stream: true): the first sound comes in about half the time of a
// whole clip, and the rest arrives faster than it is spoken, so there is no gap. Web Audio, so the pieces join exactly.
let ctx = null;
const audioCtx = () => {
  if (!ctx) {
    const C = w.AudioContext || w.webkitAudioContext;
    if (!C) return null;
    ctx = new C();
  }
  return ctx;
};
/** Opening the sound system can hold the page for about a second, so it is done while the page is idle; the tap then only has to wake it. */
export function warmAudio() {
  (w.requestIdleCallback ?? ((f) => setTimeout(f, 1)))(() => { try { audioCtx(); } catch { /* tried again when it speaks */ } });
}
const RATE = 24000, LEAD = 0.12;
// Sound kept in hand before the first word, and gathered again if the network falls behind: one short wait between words, never a
// stutter through a sentence.
const IN_HAND = 0.45, REFILL = 0.6;
let asking = []; // requests still open, dropped at once on a stop
let playing = []; // sound pieces waiting or playing, so a stop is immediate

function wavDataUrl(chunks) {
  const size = chunks.reduce((n, c) => n + c.length, 0), out = new Uint8Array(44 + size), v = new DataView(out.buffer);
  const tag = (at, t) => { for (let i = 0; i < 4; i++) out[at + i] = t.charCodeAt(i); };
  tag(0, 'RIFF'); v.setUint32(4, 36 + size, true); tag(8, 'WAVE'); tag(12, 'fmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
  v.setUint32(24, RATE, true); v.setUint32(28, RATE * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); tag(36, 'data'); v.setUint32(40, size, true);
  let at = 44;
  for (const c of chunks) { out.set(c, at); at += c.length; }
  let bin = '';
  for (let i = 0; i < out.length; i += 32768) bin += String.fromCharCode(...out.subarray(i, i + 32768));
  return `data:audio/wav;base64,${btoa(bin)}`;
}

// One piece of a reply: { chunks } fills as sound arrives; `more` resolves on each arrival, `end` is null | 'done' | why it failed.
function openVoice(text, lang) {
  const st = { chunks: [], end: null, wake: null };
  const poke = () => { st.wake?.(); st.wake = null; };
  st.next = () => new Promise((r) => { st.wake = r; });
  const key = `${lang}|agent|std|${text}`;
  const pcmFrom = (src) => { const bin = atob(src.split(',')[1]); return Uint8Array.from({ length: bin.length - 44 }, (_, i) => bin.charCodeAt(i + 44)); };
  const ctl = new AbortController();
  st.cancel = () => { if (!st.end) ctl.abort(); };
  asking = [...asking.filter((x) => !x.end), st];
  (async () => {
    const kept = clips.get(key) ?? await making.get(key)?.then((r) => r.src) ?? await storedClip(key);
    if (kept) { keepClip(key, kept); st.chunks.push(pcmFrom(kept)); st.end = 'done'; return poke(); }
    for (let attempt = 0; attempt < 2; attempt++) {
      if (naturalVoiceState() || w.navigator?.onLine === false) { st.end = naturalVoiceState() ?? 'offline'; return poke(); }
      // no sound in 20 s: give up on it, so the screen never waits on a voice
      const slow = setTimeout(() => { if (!st.chunks.length) ctl.abort(); }, 20_000);
      try {
        const r = await fetch('/api/tts', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ text, lang, speaker: 'agent', fast: true, stream: true, key: voiceKey }), signal: ctl.signal });
        if (r.status === 503 || r.status === 404) { ttsOff = 'no-key'; st.end = ttsOff; return poke(); }
        if (r.status === 429) { ttsOff = 'quota'; ttsCooldownUntil = Date.now() + QUOTA_COOLDOWN_MS; st.end = 'quota'; return poke(); }
        if (!r.ok) continue;
        voiceKey = Number(r.headers.get('x-voice-key')) || voiceKey;
        const reader = r.body.getReader();
        let odd = null; // half a sample left over from the last packet
        for (;;) {
          const { done, value } = await reader.read();
          if (done) break;
          let b = value;
          if (odd !== null) { b = new Uint8Array(value.length + 1); b[0] = odd; b.set(value, 1); odd = null; }
          if (b.length % 2) { odd = b[b.length - 1]; b = b.slice(0, -1); }
          if (b.length) { st.chunks.push(b); poke(); }
        }
        const src = wavDataUrl(st.chunks);
        keepClip(key, src); storeClip(key, src);
        st.end = 'done'; return poke();
      } catch {
        if (ctl.signal.aborted) { st.end = 'stopped'; return poke(); }
        if (st.chunks.length) { st.end = 'cut'; return poke(); } // already speaking: starting again would repeat the words
      } finally { clearTimeout(slow); }
    }
    st.end = 'error'; poke();
  })();
  return st;
}

// A whole reply in one voice, from the first word to the last. If the voice cannot be had, a device voice speaks only when it
// is a natural one of the right country, and then for the whole reply; otherwise the words stay on the screen, unread.
async function speakAgent(t, uiLang, opts, me) {
  const lang = mainLanguage(t, uiLang), ac = audioCtx();
  try { if (w.navigator?.audioSession) w.navigator.audioSession.type = 'playback'; } catch { /* older iPhone */ }
  const texts = speechPieces(t), parts = [openVoice(texts[0], lang)];
  await Promise.race([ac.resume().catch(() => {}), new Promise((r) => setTimeout(r, 400))]);
  while (!parts[0].chunks.length && !parts[0].end) await parts[0].next();
  if (me !== chain) { parts[0].cancel(); return { ok: false, reason: 'stopped' }; }
  if (!parts[0].chunks.length) {
    const why = parts[0].end;
    if (standInVoice(await loadVoices(), lang)) return { ...(await speak(t, lang, opts)), fallback: why };
    opts.onEnd?.();
    return { ok: false, fallback: why, silent: true };
  }
  if (ac.state !== 'running') { parts[0].cancel(); opts.onEnd?.(); return { ok: false, reason: 'autoplay' }; }
  let at = 0; // when the sound already handed over ends
  const put = (b) => {
    const n = b.length >> 1, v = new DataView(b.buffer, b.byteOffset, b.length), buf = ac.createBuffer(1, n, RATE), out = buf.getChannelData(0);
    for (let i = 0; i < n; i++) out[i] = v.getInt16(i * 2, true) / 32768;
    const node = ac.createBufferSource();
    node.buffer = buf; node.connect(ac.destination);
    at = Math.max(at, ac.currentTime + LEAD);
    node.start(at); at += buf.duration;
    playing.push(node); node.onended = () => { playing = playing.filter((x) => x !== node); };
  };
  (async () => {
    for (let i = 0; i < texts.length; i++) {
      const p = parts[i] ??= openVoice(texts[i], lang);
      for (let k = 0; ;) {
        if (me !== chain) { parts.forEach((x) => x.cancel()); return; }
        const waiting = p.chunks.slice(k).reduce((n, b) => n + b.length, 0) / 2 / RATE, dry = at <= ac.currentTime;
        if (k < p.chunks.length && (p.end || !dry || waiting >= (at ? REFILL : IN_HAND))) { put(p.chunks[k++]); continue; }
        if (p.end && k >= p.chunks.length) break;
        await p.next();
      }
      if (p.end !== 'done') break; // the rest is on the screen; another voice would not finish the sentence
      if (texts[i + 1]) parts[i + 1] = openVoice(texts[i + 1], lang); // made while this piece is still being heard
    }
    await new Promise((r) => setTimeout(r, Math.max(0, at - ac.currentTime) * 1000 + 60));
    if (me === chain) opts.onEnd?.();
  })();
  return { ok: true, voice: 'gemini', natural: true };
}
const streamable = (opts) => (opts.speaker ?? 'agent') === 'agent' && !opts.rate && !isLowBandwidth(opts) && !!(w.AudioContext || w.webkitAudioContext);

// Make a line's audio ahead of time (the next line of a story while this one plays): it waits in the clip cache.
export function prefetchNatural(text, lang, speaker = 'agent', opts = {}) {
  const t = cleanForSpeech(text);
  if (!t || typeof Audio === 'undefined' || naturalVoiceState() || isLowBandwidth(opts)) return Promise.resolve(false);
  if (opts.wholeVoice) { const one = mainLanguage(t, lang); return fetchClip(speechPieces(t)[0], one, speaker, opts).then((r) => !!r.src, () => false); }
  return Promise.all(speechParts(t, lang, false).map((p) => fetchClip(p.text, p.lang, speaker, opts))).then((r) => r.every((x) => x.src), () => false);
}

// The first sentence, and the rest, of a reply long enough to be worth two requests.
function splitFirst(t) {
  if (t.length < 140) return [t];
  const m = /^(.{25,220}?[।.?!])\s+(.+)$/s.exec(t);
  return m ? [m[1], m[2]] : [t];
}

// The natural voice's own turn counter: speak() moves `run`, so a device-voice part must not look like a stop.
let chain = 0;
const play = (src, me, rate = 1) => new Promise((resolve) => {
  if (me !== chain) { resolve({ ok: false }); return; }
  const a = new Audio(src);
  if (rate >= 0.7 && rate <= 1.3) a.playbackRate = rate; // the pitch stays; only the pace changes
  audio = a;
  const done = (ok, blocked = null) => { if (audio === a) audio = null; resolve({ ok, blocked }); };
  a.onended = () => done(true);
  a.onerror = () => done(false);
  a.play().catch((err) => done(false, err?.name === 'NotAllowedError' ? 'autoplay' : null));
});

export async function speakNatural(text, lang, opts = {}) {
  const t = cleanForSpeech(text);
  if (!t) { opts.onEnd?.(); return { ok: false, reason: 'empty' }; }
  if (typeof Audio === 'undefined') return speak(t, lang, opts);
  stopSpeaking();
  const me = ++chain;
  if (streamable(opts)) return speakAgent(t, lang, opts, me);
  const lowBw = isLowBandwidth(opts), speaker = opts.speaker ?? 'agent', own = speaker === 'agent';
  // Chakra reads a whole reply in one voice; only a story's characters change voice with the language
  const one = mainLanguage(t, lang), parts = own ? speechPieces(t).map((text) => ({ text, lang: one })) : speechParts(t, lang, lowBw);
  // All parts requested at once (two or three at most); the first plays as soon as it is ready.
  const pending = parts.map((p) => fetchClip(p.text, p.lang, speaker, opts));
  const first = await pending[0];
  if (me !== chain) return { ok: false, reason: 'stopped' };
  if (!first.src) {
    if (own && !standInVoice(await loadVoices(), one)) { opts.onEnd?.(); return { ok: false, fallback: first.fail, silent: true }; }
    return { ...(await speak(t, own ? one : lang, opts)), fallback: first.fail };
  }
  // Speak the clips in order; a later part that cannot be made is read by the device voice rather than skipped.
  (async () => {
    for (let i = 0; i < parts.length; i++) {
      const c = i === 0 ? first : await pending[i];
      if (me !== chain) return;
      if (c.src) {
        const res = await play(c.src, me, opts.rate);
        if (!res.ok) break;
      }
      else if (own) break; // the rest is on the screen; another voice would not finish the sentence
      else { await new Promise((resolve) => speak(parts[i].text, parts[i].lang, { ...opts, onEnd: resolve })); }
    }
    if (me === chain) opts.onEnd?.();
  })();
  return { ok: true, voice: 'gemini', natural: true };
}

// A short "let me look" while an answer is on its way, so a spoken question is not met with silence. It plays only from a clip
// already kept, never waits for the network, and the answer's own first words (or a stop) cut it off.
export async function playKept(text, lang) {
  const t = cleanForSpeech(text), key = `${lang}|agent|std|${t}`, me = ++chain;
  const src = clips.get(key) ?? await storedClip(key);
  if (!src) return false;
  keepClip(key, src);
  return (await play(src, me)).ok;
}

export const stopSpeaking = () => {
  run++; chain++;
  try { audio?.pause(); } catch { /* not playing */ }
  for (const n of playing) { try { n.stop(); } catch { /* ended */ } }
  playing = [];
  for (const x of asking) x.cancel();
  asking = [];
  audio = null;
  try { w.speechSynthesis?.cancel(); } catch { /* nothing playing */ }
};
