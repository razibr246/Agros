import { parseBody } from './_body.js';
import { rateLimitResponse } from './_rateLimit.js';
import { poolCall, geminiKeys } from './_keypool.js';
import { sayNumbers, sentenceLines } from '../src/engine/spokenText.js';

// The voice of চক্র এজেন্ট: natural speech from Google Gemini's text-to-speech model, a young Bangladeshi woman's Bangla
// or fluent British English. Vercel serverless function; needs GEMINI_API_KEY. GEMINI_TTS_VOICE_BN / _EN / GEMINI_TTS_VOICE
// and GEMINI_TTS_MODEL override the choices below. Without a key, or once the day's quota is used, it answers an error
// and the browser speaks with its own voice (src/voice/speech.js).
//   POST /api/tts  { text, lang: 'bn'|'en', speaker? }  → { audio: <base64 WAV>, mime: 'audio/wav', voice, model }
//   POST /api/tts  { ..., stream: true, key? }  → raw 16-bit 24 kHz mono PCM as it is made, so speech starts in about half
//     the time; X-Voice-Key says which key spoke, and sending it back as `key` keeps the same voice for the next line.
// Every key in GEMINI_API_KEYS is tried in turn (api/_keypool.js), and every key speaks with the same one woman in Bangla (BN_VOICE)
// and the same one British woman in English (EN_VOICE): when a key is used up the next one carries on in the same voice.
const API = 'https://generativelanguage.googleapis.com/v1beta/models';
const MAX_TEXT = 900;
export const OPUS_2G_PROFILE = {
  mode: '2g',
  codec: 'opus',
  mime: 'audio/ogg; codecs=opus',
  bitrateKbps: 12,
  sampleRateHz: 16000,
  maxText: 360,
};

export function ttsBandwidthProfile(body = {}) {
  const b = body && typeof body === 'object' ? body : {};
  const is2G = b.lowBandwidth === true || b.bandwidth === '2g' || b.bandwidth === 'low' || b.mode === '2g' || b.codec === 'opus';
  return is2G
    ? { lowBandwidth: true, ...OPUS_2G_PROFILE, bitrateKbps: Number(b.maxBitrateKbps) > 0 ? Math.min(32, Number(b.maxBitrateKbps)) : OPUS_2G_PROFILE.bitrateKbps }
    : { lowBandwidth: false, mode: 'standard', codec: 'wav', mime: 'audio/wav', bitrateKbps: 384, sampleRateHz: 24000, maxText: MAX_TEXT };
}

// Downsample 16-bit PCM WAV to 8 kHz mono for 2G payload reduction (~3x smaller than 24 kHz) while staying browser-playable.
export function downsampleWav(buf, targetRate = 8000) {
  if (!Buffer.isBuffer(buf) || buf.length < 46) return buf;
  if (buf.toString('ascii', 0, 4) !== 'RIFF' || buf.toString('ascii', 8, 12) !== 'WAVE') return buf;
  const audioFormat = buf.readUInt16LE(20);
  const channels = buf.readUInt16LE(22);
  const sampleRate = buf.readUInt32LE(24);
  const bitsPerSample = buf.readUInt16LE(34);
  if (audioFormat !== 1 || bitsPerSample !== 16 || sampleRate <= targetRate || channels < 1) return buf;
  const dataOffset = 44;
  if (buf.length <= dataOffset) return buf;
  const bytesPerFrame = channels * 2;
  const totalFrames = Math.floor((buf.length - dataOffset) / bytesPerFrame);
  if (totalFrames < 2) return buf;
  const ratio = sampleRate / targetRate;
  const outFrames = Math.max(1, Math.floor(totalFrames / ratio));
  const outPcm = Buffer.alloc(outFrames * 2);
  for (let i = 0; i < outFrames; i++) {
    const srcIdx = Math.min(totalFrames - 1, Math.floor(i * ratio));
    const sample = buf.readInt16LE(dataOffset + srcIdx * bytesPerFrame);
    outPcm.writeInt16LE(sample, i * 2);
  }
  return wav(outPcm, targetRate);
}

export const STYLE = {
  bn: 'A naturally warm, expressive adult Bangladeshi woman speaking pure standard Bangladeshi Bangla (Dhaka accent, প্রমিত বাংলাদেশি বাংলা). Use authentic Bangladeshi pronunciation, natural rounded vowels, soft dental and retroflex consonants, gentle Dhaka rising-falling intonation, smooth flowing rhythm, soft sentence endings, and realistic short breaths. Sound like a kind, confident Bangladeshi woman speaking face to face — never like a newsreader, announcer, synthetic assistant, or West Bengal/Kolkata speaker. Keep the delivery relaxed, clear, and deeply human.',
  en: 'Pure, authentic modern British English (UK Received Pronunciation / Southern British accent). Warm, articulate, relaxed conversational pacing with natural non-rhotic British vowels, crisp clear consonants (no American flapping), gentle falling British intonation, and short natural breaths. Sound like a kind, reassuring British speaker talking one-to-one — never American, Australian, newsreader-stiff, or synthetic.',
};
export const FALLBACK_STYLE = {
  bn: 'Warm, natural pure Bangladeshi Bangla (Dhaka accent), spoken clearly by a native Bangladeshi woman with gentle local intonation, natural breaths, and relaxed everyday pacing — never West Bengal/Kolkata accent or robotic.',
  en: 'Warm, fluent British English with pure UK Received Pronunciation (modern Southern British accent), natural non-rhotic vowels, crisp phrasing, short breaths, and relaxed conversational pacing — never American or synthetic.',
};
// Google's guidance: a designed voice carries its accent and age itself, so its style stays empty for Bangla (tested so).
export const DESIGNED_VOICE_STYLE = {
  bn: '',
  en: 'Warm, fluent British English with modern UK Received Pronunciation, natural non-rhotic vowels, gentle pauses, and conversational clarity.',
};
const BN_DIGITS = '০১২৩৪৫৬৭৮৯';
const INTERACTIONS_API = 'https://generativelanguage.googleapis.com/v1beta/interactions';
const DEFAULT_VOICE = 'Aoede';
// The agent's English voice: a British woman from Google's catalogue ("Winchester English", southern British; a digital
// assistant persona). Named here, not looked up, because a look-up that failed used to change the voice.
export const EN_VOICE = 'en-gb-assistant-1';

// The Bangla voice: one woman on every key. Google has no Bangladeshi voice in its catalogue, so this app first used a voice designed
// for it; but a designed voice lives in one key's project, the copies on the other keys were 15 slightly different women, and people
// heard Chakra change (25 Dec 2026). A prebuilt voice is the very same speaker for every key. Nine prebuilt women read one farmer
// message with the style line below; four blind listening-model rounds put this one level with the designed voice (Bangladeshi 9.1
// against 9.0, human 8.9 against 9.3, sweet 8.3 against 8.5, clear 9.3 against 8.6). Models are not people: ask listeners too.
export const BN_VOICE = 'Achernar';
// Streaming: the first sound came in 2.7 to 5.3 s on every key measured (23 Dec 2026), but now and then a key never answers
// (one line took 24 s). A second key starts at 4.5 s and a silent one is dropped at 7.5 s.
const FIRST_SOUND = { hedgeMs: 4_500, timeoutMs: 7_500 };
const HEDGE_MS = 5_000; // a key that has not answered by then gets a second key alongside

// The gender of each speaker, and of each prebuilt voice in Google's catalogue (GET /v1beta/voices, Nov 2026): a man
// must speak with a male voice and a woman with a female one (checked in api/tts.test.js).
export const SPEAKER_GENDER = { agent: 'female', tara: 'female', father: 'male', mother: 'female', boy: 'male', girl: 'female', frog: 'male', youngman: 'male', cousin: 'male', oldman: 'male', oldwoman: 'female', teengirl: 'female', youngwoman: 'female' };
export const VOICE_GENDER = { Iapetus: 'male', Achernar: 'female', Leda: 'female', Puck: 'male', Rasalgethi: 'male', Achird: 'male', Zubenelgenubi: 'male', Algenib: 'male', Gacrux: 'female', Laomedeia: 'female', Sulafat: 'female', Aoede: 'female', 'en-gb-assistant-1': 'female' };

// Who is speaking. The agent and Tara (the satellite in the children's dream) use the one Bangla voice, BN_VOICE,
// in Bangla; the other characters have their own prebuilt voices, steered by a short style line, and everyone speaks
// British English in English. null = the default voice for that language.
export const SPEAKERS = {
  agent: { bn: null, en: null },
  tara: { bn: null, en: { voice: 'Leda', style: 'A bright, kind young woman, delighted and gently playful, speaking pure, warm British English (UK accent, never American).' } },
  father: {
    bn: { voice: 'Iapetus', style: 'A Bangladeshi farmer in his forties from a village, warm and a little weary, speaking pure everyday Bangladeshi Bangla (never Kolkata accent).' },
    en: { voice: 'Iapetus', style: 'A warm, slightly weary farmer in his forties, speaking authentic British English (UK accent).' },
  },
  mother: {
    bn: { voice: 'Sulafat', style: 'A Bangladeshi farming mother in her late thirties, soft and caring, speaking pure everyday Bangladeshi Bangla (never Kolkata accent).' },
    en: { voice: 'Achernar', style: 'A soft, caring mother in her late thirties, speaking pure British English (UK accent).' },
  },
  // Google has no child voices: a boy speaks with a male voice of medium pitch, a girl with a female voice of high pitch,
  // each steered young by the style line. (Genders from Google's voice catalogue, GET /v1beta/voices, Nov 2026.)
  boy: {
    bn: { voice: 'Rasalgethi', style: 'A curious, lively nine-year-old Bangladeshi boy with a light young voice, speaking pure everyday Bangladeshi Bangla (never Kolkata accent).' },
    en: { voice: 'Rasalgethi', style: 'A curious, lively nine-year-old boy with a light young voice, speaking pure British English (UK accent).' },
  },
  girl: {
    bn: { voice: 'Leda', style: 'A curious, lively nine-year-old Bangladeshi girl, speaking pure everyday Bangladeshi Bangla (never Kolkata accent).' },
    en: { voice: 'Leda', style: 'A curious, lively nine-year-old girl, speaking pure British English (UK accent).' },
  },
  youngman: {
    bn: { voice: 'Achird', style: 'A friendly Bangladeshi young farmer of about thirty, speaking pure everyday Bangladeshi Bangla (never Kolkata accent).' },
    en: { voice: 'Achird', style: 'A friendly young farmer of about thirty, speaking pure British English (UK accent).' },
  },
  cousin: {
    bn: { voice: 'Zubenelgenubi', style: 'A relaxed Bangladeshi young man who works in a Dhaka factory, speaking natural everyday Bangladeshi Bangla (Dhaka accent).' },
    en: { voice: 'Zubenelgenubi', style: 'A relaxed young man who works in a city factory, speaking casual British English (UK accent).' },
  },
  oldman: {
    bn: { voice: 'Algenib', style: 'A Bangladeshi farmer in his sixties, slow and grounded, speaking pure village Bangladeshi Bangla (never Kolkata accent).' },
    en: { voice: 'Algenib', style: 'An old farmer in his sixties, slow and grounded, speaking pure British English (UK accent).' },
  },
  oldwoman: {
    bn: { voice: 'Gacrux', style: 'A Bangladeshi grandmother in her eighties, slow, warm and wise, speaking pure village Bangladeshi Bangla (never Kolkata accent).' },
    en: { voice: 'Gacrux', style: 'A grandmother in her eighties, slow, warm and wise, speaking pure British English (UK accent).' },
  },
  teengirl: {
    bn: { voice: 'Laomedeia', style: 'A bright Bangladeshi girl of fifteen, eager and hopeful, speaking pure everyday Bangladeshi Bangla (Dhaka accent).' },
    en: { voice: 'Laomedeia', style: 'A bright girl of fifteen, eager and hopeful, speaking pure British English (UK accent).' },
  },
  youngwoman: {
    bn: { voice: 'Leda', style: 'A confident Bangladeshi young woman of eighteen, speaking pure modern Bangladeshi Bangla (Dhaka accent).' },
    en: { voice: 'Leda', style: 'A confident young woman of eighteen, speaking pure British English (UK accent).' },
  },
  frog: {
    bn: { voice: 'Puck', style: 'A cheeky cartoon frog, playful and a little croaky, speaking pure Bangladeshi Bangla.' },
    en: { voice: 'Puck', style: 'A cheeky cartoon frog, playful and a little croaky, speaking pure British English (UK accent).' },
  },
};
// The full model first; the free tier allows each TTS model 10 requests a day, so the Lite model takes over when it is used.
// In fast/2G voice-agent mode, prefer gemini-3.8-flash-lite-tts first for lower latency.
const models = (fast = false) => {
  if (process.env.GEMINI_TTS_MODEL) return [...new Set([process.env.GEMINI_TTS_MODEL, 'gemini-3.8-flash-lite-tts', 'gemini-3.8-flash-tts'])];
  return fast ? ['gemini-3.8-flash-lite-tts', 'gemini-3.8-flash-tts'] : ['gemini-3.8-flash-tts', 'gemini-3.8-flash-lite-tts'];
};

// Normalize accidental American spellings to pure British English (preserves case; skips URLs).
const UK_SPELLINGS = [
  [/\bfertilizers\b/gi, 'fertilisers'], [/\bfertilizer\b/gi, 'fertiliser'],
  [/\bcolors\b/gi, 'colours'], [/\bcolor\b/gi, 'colour'],
  [/\bneighbors\b/gi, 'neighbours'], [/\bneighbor\b/gi, 'neighbour'],
  [/\bliters\b/gi, 'litres'], [/\bliter\b/gi, 'litre'],
  [/\bkilometers\b/gi, 'kilometres'], [/\bkilometer\b/gi, 'kilometre'],
  [/\bmeters\b/gi, 'metres'], [/\bmeter\b/gi, 'metre'],
  [/\bmillimeters\b/gi, 'millimetres'], [/\bmillimeter\b/gi, 'millimetre'],
  [/\bprograms\b/gi, 'programmes'], [/\bprogram\b/gi, 'programme'],
  [/\banalyzing\b/gi, 'analysing'], [/\banalyze\b/gi, 'analyse'],
  [/\bbehaviors\b/gi, 'behaviours'], [/\bbehavior\b/gi, 'behaviour'],
  [/\bfavorite\b/gi, 'favourite'], [/\bcenters\b/gi, 'centres'], [/\bcenter\b/gi, 'centre'],
  [/\bmolds\b/gi, 'moulds'], [/\bmold\b/gi, 'mould'],
  [/\bgray\b/gi, 'grey'], [/\brealize\b/gi, 'realise'],
];
const matchCase = (src, target) => (src[0] && src[0] === src[0].toUpperCase() ? target[0].toUpperCase() + target.slice(1) : target);

export function normalizeBritishEnglish(text) {
  const s = String(text ?? '');
  // Keep URLs untouched while converting prose words to British spelling.
  return s.split(/(https?:\/\/\S+)/gi).map((part, idx) => {
    if (idx % 2 === 1) return part;
    let out = part;
    for (const [re, rep] of UK_SPELLINGS) {
      out = out.replace(re, (m) => matchCase(m, rep));
    }
    return out;
  }).join('');
}

// Replace standalone West Bengal/Kolkata lexicon with pure Bangladeshi Bangla terms without altering compounds (e.g. জলবায়ু, জলাবদ্ধতা).
export function normalizeBangladeshiBangla(text) {
  return String(text ?? '')
    .replace(/(^|[\s,।?!;:'"(\[])জল(?=$|[\s,।?!;:'")\]])/g, '$1পানি')
    .replace(/(^|[\s,।?!;:'"(\[])জলের(?=$|[\s,।?!;:'")\]])/g, '$1পানির')
    .replace(/(^|[\s,।?!;:'"(\[])জলে(?=$|[\s,।?!;:'")\]])/g, '$1পানিতে')
    .replace(/(^|[\s,।?!;:'"(\[])স্নান(?=$|[\s,।?!;:'")\]])/g, '$1গোসল')
    .replace(/(^|[\s,।?!;:'"(\[])নিমন্ত্রণ(?=$|[\s,।?!;:'")\]])/g, '$1দাওয়াত')
    .replace(/(^|[\s,।?!;:'"(\[])জলখাবার(?=$|[\s,।?!;:'")\]])/g, '$1নাস্তা');
}

export function spokenTranscript(text, lang) {
  const clean = sayNumbers(sentenceLines(String(text ?? '').replace(/\[(?:cite|f):[^\]]+\]/gi, ''), lang === 'bn' ? 'bn' : 'en'), lang === 'bn' ? 'bn' : 'en')
    .replace(/[*_`~]+/g, '')
    .replace(/\s+([।.?!,])/g, '$1')
    .replace(/\s+/g, ' ')
    .trim();
  if (lang !== 'bn') {
    return normalizeBritishEnglish(clean)
      .replace(/°\s*C\b/gi, ' degrees Celsius')
      .replace(/°\s*F\b/gi, ' degrees Fahrenheit')
      .replace(/\bkm\/h\b/gi, 'kilometres per hour')
      .replace(/\bmm\/d(?:ay)?\b/gi, 'millimetres a day')
      .replace(/(\d+(?:\.\d+)?)\s*mm\b/gi, '$1 millimetres')
      .replace(/(\d+(?:\.\d+)?)\s*kg\b/gi, '$1 kilograms')
      .replace(/(\d+(?:\.\d+)?)\s*ha\b/gi, '$1 hectares')
      .replace(/\bET0\b/g, 'E-T zero')
      .replace(/৳\s*(\d[\d,]*(?:\.\d+)?)/g, '$1 taka')
      .replace(/\s+/g, ' ')
      .trim();
  }
  return normalizeBangladeshiBangla(clean)
    .replace(/\bNASA\s+POWER\b/gi, 'নাসা পাওয়ার')
    .replace(/\bNASA\s+IMERG\b/gi, 'নাসা আইমার্জ')
    .replace(/\bNASA\b/gi, 'নাসা')
    .replace(/\bSentinel[-\s]?1\b/gi, 'সেন্টিনেল এক')
    .replace(/\bSentinel[-\s]?2\b/gi, 'সেন্টিনেল দুই')
    .replace(/\bMODIS\b/gi, 'মোডিস')
    .replace(/\bSoilGrids?\b/gi, 'সয়েলগ্রিডস')
    .replace(/\bBMD\b/gi, 'আবহাওয়া অধিদপ্তর')
    .replace(/\bFFWC\b/gi, 'বন্যা পূর্বাভাস ও সতর্কীকরণ কেন্দ্র')
    .replace(/\bBARC\b/gi, 'বাংলাদেশ কৃষি গবেষণা কাউন্সিল')
    .replace(/\bBRRI\b/gi, 'ব্রি')
    .replace(/\bBARI\b/gi, 'বারি')
    .replace(/\bDAE\b/gi, 'কৃষি সম্প্রসারণ অধিদপ্তর')
    .replace(/\bDAM\b/gi, 'কৃষি বিপণন অধিদপ্তর')
    .replace(/\bSRDI\b/gi, 'মৃত্তিকা সম্পদ উন্নয়ন ইনস্টিটিউট')
    .replace(/\bBBS\b/gi, 'পরিসংখ্যান ব্যুরো')
    .replace(/\bMERRA-?2\b/gi, 'মেরা টু')
    .replace(/\bICBM\b/gi, 'আইসিবিএম')
    .replace(/\bIPCC\b/gi, 'আইপিসিসি')
    .replace(/\bFAO-?56\b/gi, 'এফএও ছাপ্পান্ন')
    .replace(/\bNDVI\b/gi, 'এনডিভিআই')
    .replace(/\bSPI\b/gi, 'এসপিআই')
    .replace(/\bIPM\b/gi, 'সমন্বিত বালাই ব্যবস্থাপনা')
    .replace(/\bAWD\b/gi, 'পর্যায়ক্রমিক ভেজানো ও শুকানো পদ্ধতি')
    .replace(/\bNPK\b/gi, 'এনপিকে')
    .replace(/\bET0\b/g, 'ইটি জিরো')
    .replace(/\bpH\b/g, 'পিএইচ')
    .replace(/\bkm\/h\b/gi, 'কিলোমিটার প্রতি ঘণ্টা')
    .replace(/°\s*(?:C|সে\.?)/gi, ' ডিগ্রি সেলসিয়াস')
    .replace(/(\d+(?:\.\d+)?)\s*mm\b/gi, '$1 মিলিমিটার')
    .replace(/(\d+(?:\.\d+)?)\s*kg\b/gi, '$1 কেজি')
    .replace(/(\d+(?:\.\d+)?)\s*ha\b/gi, '$1 হেক্টর')
    .replace(/৳\s*([0-9০-৯,.]+)/g, '$1 টাকা')
    .replace(/(\d+(?:\.\d+)?)\s*%/g, '$1 শতাংশ')
    .replace(/[0-9]/g, (digit) => BN_DIGITS[Number(digit)])
    .replace(/\s+/g, ' ')
    .trim();
}

// Gemini 3.8 returns WAV; older configurable models may return headerless PCM.
export function wav(pcm, rate = 24000) {
  const h = Buffer.alloc(44);
  h.write('RIFF', 0); h.writeUInt32LE(36 + pcm.length, 4); h.write('WAVE', 8);
  h.write('fmt ', 12); h.writeUInt32LE(16, 16); h.writeUInt16LE(1, 20); h.writeUInt16LE(1, 22);
  h.writeUInt32LE(rate, 24); h.writeUInt32LE(rate * 2, 28); h.writeUInt16LE(2, 32); h.writeUInt16LE(16, 34);
  h.write('data', 36); h.writeUInt32LE(pcm.length, 40);
  return Buffer.concat([h, pcm]);
}

// The audio in an Interactions response sits in a model_output step (the SDKs surface it as output_audio).
function findAudio(o) {
  if (!o || typeof o !== 'object') return null;
  if (o.output_audio?.data) return o.output_audio;
  if (o.type === 'audio' && o.data) return o;
  if (o.inlineData?.data) return o.inlineData;
  for (const v of Object.values(o)) { const f = findAudio(v); if (f) return f; }
  return null;
}

// One attempt: a designed voice goes through the Interactions API, a prebuilt or catalogue voice through generateContent.
async function synthesize({ key, signal, model, voice, designed, transcript, style }) {
  const body = designed
    ? {
        model,
        input: [{ type: 'user_input', content: [{ type: 'text', text: transcript, ...(style ? { annotations: [{ type: 'speech_metadata', style }] } : {}) }] }],
        response_format: { type: 'audio' },
        generation_config: { speech_config: [{ voice }] },
      }
    : {
        contents: [{ role: 'user', parts: [{ text: transcript, ...(style ? { speech_metadata: { style } } : {}) }] }],
        generationConfig: { responseModalities: ['AUDIO'], speechConfig: { voiceConfig: { voice } } },
      };
  const r = await fetch(designed ? INTERACTIONS_API : `${API}/${model}:generateContent`, {
    method: 'POST', headers: { 'content-type': 'application/json', 'x-goog-api-key': key },
    body: JSON.stringify(body),
    signal,
  });
  if (!r.ok) return { status: r.status, body: typeof r.text === 'function' ? await r.text().catch(() => '') : '' };
  const j = await r.json();
  const part = findAudio(j);
  if (!part?.data) return { status: 502 };
  const audio = Buffer.from(part.data, 'base64');
  const mime = part.mime_type ?? part.mimeType ?? '';
  const out = /ogg|opus/i.test(mime)
    ? audio
    : /wav/i.test(mime) || audio.toString('ascii', 0, 4) === 'RIFF'
      ? audio
      : wav(audio, Number(/rate=(\d+)/i.exec(mime)?.[1]) || 24000);
  const outMime = /ogg|opus/i.test(mime) ? 'audio/ogg; codecs=opus' : 'audio/wav';
  return { status: 200, audio: out, mime: outMime, model: j.modelVersion || j.model || model };
}

// The voice for this speaker and language, the same on every key: Chakra's own Bangla or British woman, or a character's own voice.
function voiceOf(speaker, lang) {
  const role = SPEAKERS[speaker]?.[lang];
  if (role) return { name: role.voice, designed: false, style: role.style };
  // one name for every key: GEMINI_TTS_VOICES_BN (a voice for each key) is not read any more
  const id = (lang === 'bn' ? process.env.GEMINI_TTS_VOICE_BN : process.env.GEMINI_TTS_VOICE_EN) || process.env.GEMINI_TTS_VOICE || (lang === 'en' ? EN_VOICE : BN_VOICE);
  const designed = /^voice_[\w-]+$/i.test(id);
  return { name: id, designed, style: designed ? DESIGNED_VOICE_STYLE[lang] : FALLBACK_STYLE[lang] };
}

// The same voice read as it is made (Interactions API, server-sent events): resolves at the first sound with an async
// iterator over the PCM, so a key that refuses or hangs is passed over before the listener hears anything.
async function openStream({ key, signal, model, voice, transcript, style }) {
  const stop = new AbortController(); // the pool's own limit ends at the first sound; this one lasts as long as the stream
  const r = await fetch(`${INTERACTIONS_API}?alt=sse`, {
    method: 'POST', headers: { 'content-type': 'application/json', 'x-goog-api-key': key }, signal: AbortSignal.any([signal, stop.signal]),
    body: JSON.stringify({
      model,
      input: [{ type: 'user_input', content: [{ type: 'text', text: transcript, ...(style ? { annotations: [{ type: 'speech_metadata', style }] } : {}) }] }],
      response_format: { type: 'audio', mime_type: 'audio/l16', sample_rate: 24000 },
      generation_config: { speech_config: [{ voice }] },
      stream: true,
    }),
  });
  if (!r.ok) return { status: r.status, body: await r.text().catch(() => '') };
  const pcm = pcmOf(r.body);
  const first = await pcm.next();
  if (first.done) return { status: 502 };
  return { status: 200, value: { model, voice, stop, pcm: (async function* () { yield first.value; yield* pcm; })() } };
}

/** Sends the sound on as it comes. It ends the request to Google when the sound stops coming, the listener has gone or
 *  stops taking it, or the whole line takes too long, so one hung line cannot hold the function open. */
export async function sendPcm(pcm, res, { stop = new AbortController(), idleMs = 10_000, totalMs = 90_000 } = {}) {
  const it = pcm[Symbol.asyncIterator]();
  const cut = new Promise((_, no) => {
    if (stop.signal.aborted) no(stop.signal.reason);
    stop.signal.addEventListener('abort', () => no(stop.signal.reason), { once: true });
  });
  cut.catch(() => {}); // it may fire after the line is done
  const total = setTimeout(() => stop.abort(new Error('line took too long')), totalMs);
  const gone = () => stop.abort(new Error('listener left'));
  let idle;
  const moving = () => { clearTimeout(idle); idle = setTimeout(() => stop.abort(new Error('sound stopped coming')), idleMs); };
  res.on?.('close', gone);
  try {
    for (;;) {
      moving();
      const { value, done } = await Promise.race([it.next(), cut]);
      if (done) return;
      if (res.write(value) === false && typeof res.once === 'function') {
        moving();
        await Promise.race([new Promise((ok) => res.once('drain', ok)), cut]);
      }
    }
  } finally {
    clearTimeout(total); clearTimeout(idle);
    res.off?.('close', gone);
    stop.abort();
  }
}

/** The audio chunks in a stream of Interactions events. */
export async function* pcmOf(body) {
  const text = new TextDecoder();
  let buf = '';
  for await (const part of body) {
    buf += text.decode(part, { stream: true });
    for (let i = buf.indexOf('\n'); i >= 0; i = buf.indexOf('\n')) {
      const line = buf.slice(0, i).trim();
      buf = buf.slice(i + 1);
      if (!line.startsWith('data:')) continue;
      let j;
      try { j = JSON.parse(line.slice(5)); } catch { continue; }
      if (j.delta?.type === 'audio' && j.delta.data) yield Buffer.from(j.delta.data, 'base64');
    }
  }
}

/** The keys in the order to try for this voice: the one that spoke last first. */
export function keyOrder(keys, { last = 0, from = 0 } = {}) {
  // a new listener starts anywhere in the row: always starting at the first key used the first ones up by noon, and every
  // later line then waited for their refusals. Every key has the same voice, so which one speaks cannot be heard.
  const at = keys[last - 1] ? last - 1 : from % (keys.length || 1);
  return at > 0 ? [...keys.slice(at), ...keys.slice(0, at)] : keys;
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') { res.setHeader('Allow', 'POST'); return res.status(405).json({ error: 'method not allowed' }); }
  if (!geminiKeys().length) return res.status(503).json({ error: 'voice not configured' });
  const parsed = parseBody(req.body);
  if (!parsed.ok) return res.status(400).json({ error: 'bad json' });
  const body = parsed.value;
  const lang = body?.lang === 'en' ? 'en' : 'bn';
  const asked = body?.speaker === 'child' ? 'girl' : body?.speaker; // 'child' was the old name, before boys had their own voice
  const speaker = Object.hasOwn(SPEAKERS, asked ?? '') ? asked : 'agent';
  const profile = ttsBandwidthProfile(body);
  const text = String(body?.text ?? '').replace(/[^\S\n]+/g, ' ').trim().slice(0, profile.maxText);
  if (!text) return res.status(400).json({ error: 'empty text' });
  const blocked = await rateLimitResponse(req, res, { scope: 'tts', limit: 240, windowSeconds: 3600 });
  if (blocked) return blocked;
  const fast = body?.fast === true || profile.lowBandwidth;
  const all = geminiKeys();
  const keys = keyOrder(all, { last: Number(body?.key) || 0, from: Math.floor(Math.random() * 1000) });
  try {
    const transcript = spokenTranscript(text, lang);
    let last = 502;
    if (body?.stream === true && !profile.lowBandwidth && typeof res.write === 'function') {
      for (const model of models(fast)) {
        const r = await poolCall(`tts:${model}`, (key, _, signal) => {
          const v = voiceOf(speaker, lang);
          return openStream({ key, signal, model, voice: v.name, transcript, style: v.style }).then((o) => (o.status === 400 && v.designed ? { ...o, status: 404 } : o));
        }, { keys, ...FIRST_SOUND, spentLimit: Infinity });
        if (r.ok) {
          res.statusCode = 200;
          res.setHeader('Content-Type', 'audio/l16; rate=24000; channels=1');
          res.setHeader('X-Accel-Buffering', 'no');
          res.setHeader('X-Voice-Key', String(all.indexOf(r.key) + 1));
          res.setHeader('X-Voice', r.value.voice);
          // cut off part-way: the connection is dropped, so the browser knows the line did not finish
          try { await sendPcm(r.value.pcm, res, { stop: r.value.stop }); } catch (e) { if (typeof res.destroy === 'function') return res.destroy(e); }
          return res.end();
        }
        last = r.status;
      }
      return res.status(last === 429 ? 429 : 502).json({ error: last === 429 ? 'voice quota used for today' : `voice service error ${last}` });
    }
    // Each model in turn, each key in turn within it. A designed voice this key's project does not have (another key,
    // or expired) is replaced by the prebuilt one on the same key, so the line is still spoken.
    for (const model of models(fast)) {
      const r = await poolCall(`tts:${model}`, async (key, _, signal) => {
        const v = voiceOf(speaker, lang);
        let out = await synthesize({ key, signal, model, voice: v.name, designed: v.designed, transcript, style: v.style });
        if (out.status === 400 && v.designed && keys.length > 1) out.status = 404; // this copy is gone: the next key has its own
        if ((out.status === 400 || out.status === 404) && v.designed && keys.length === 1) {
          out = await synthesize({ key, signal, model, voice: lang === 'bn' ? BN_VOICE : DEFAULT_VOICE, designed: false, transcript, style: FALLBACK_STYLE[lang] });
          if (out.status === 200) out.voice = lang === 'bn' ? BN_VOICE : DEFAULT_VOICE;
        }
        return out.status === 200 ? { status: 200, value: { ...out, voice: out.voice ?? v.name } } : { status: out.status, body: out.body };
      }, { keys, hedgeMs: HEDGE_MS, timeoutMs: 25_000, spentLimit: Infinity });
      if (r.ok) {
        const originalBytes = r.value.audio.length;
        const isOpus = /opus|ogg/i.test(r.value.mime ?? '');
        const finalAudio = profile.lowBandwidth && !isOpus ? downsampleWav(r.value.audio, 8000) : r.value.audio;
        const mime = isOpus ? 'audio/ogg; codecs=opus' : 'audio/wav';
        const codec = isOpus ? 'opus' : profile.lowBandwidth ? 'pcm-8khz-2g-fallback' : 'pcm-wav';
        return res.status(200).json({
          audio: finalAudio.toString('base64'),
          mime,
          voice: r.value.voice,
          model: r.value.model,
          speaker,
          key: all.indexOf(r.key) + 1,
          bandwidth: profile.mode,
          lowBandwidth: profile.lowBandwidth,
          codec,
          requestedCodec: profile.codec,
          bitrateKbps: isOpus ? profile.bitrateKbps : profile.lowBandwidth ? 128 : 384,
          targetBitrateKbps: profile.bitrateKbps,
          originalBytes,
          compressedBytes: finalAudio.length,
        });
      }
      last = r.status;
    }
    return res.status(last === 429 ? 429 : last === 503 ? 503 : 502).json({ error: last === 429 ? 'voice quota used for today' : `voice service error ${last}` });
  } catch (e) {
    return res.status(e?.name === 'TimeoutError' ? 504 : 502).json({ error: 'voice service unreachable' });
  }
}
