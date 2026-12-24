import { EventEmitter } from 'node:events';
import test from 'node:test';
import assert from 'node:assert/strict';
import handler, {
  wav,
  downsampleWav,
  ttsBandwidthProfile,
  spokenTranscript,
  normalizeBritishEnglish,
  normalizeBangladeshiBangla,
  STYLE,
  FALLBACK_STYLE,
} from './tts.js';
import { sendPcm } from './tts.js';
import { resetPool } from './_keypool.js';

function response() {
  return {
    statusCode: 200,
    headers: {},
    body: null,
    setHeader(name, value) { this.headers[name] = value; },
    status(code) { this.statusCode = code; return this; },
    json(body) { this.body = body; return this; },
  };
}

async function withEnv(values, run) {
  resetPool(); // the key pool remembers resting keys; each test starts fresh
  const saved = Object.fromEntries(Object.keys(values).map((key) => [key, process.env[key]]));
  const originalFetch = globalThis.fetch;
  for (const [key, value] of Object.entries(values)) {
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
  try {
    return await run();
  } finally {
    for (const [key, value] of Object.entries(saved)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
    globalThis.fetch = originalFetch;
  }
}

test('wraps headerless PCM as a playable WAV', () => {
  const pcm = Buffer.from([1, 2, 3, 4]);
  const output = wav(pcm, 16000);
  assert.equal(output.toString('ascii', 0, 4), 'RIFF');
  assert.equal(output.readUInt32LE(24), 16000);
  assert.deepEqual(output.subarray(44), pcm);
});

test('returns a clear unavailable response when no Gemini key is configured', async () => {
  await withEnv({ GEMINI_API_KEY: '' }, async () => {
    const res = response();
    await handler({ method: 'POST', body: { text: 'শুভ সকাল', lang: 'bn' } }, res);
    assert.equal(res.statusCode, 503);
    assert.deepEqual(res.body, { error: 'voice not configured' });
  });
});

test('speaks Bangla in the designed Bangladeshi voice, English through generateContent, and keeps model WAV output', async () => {
  const modelWav = wav(Buffer.from([9, 8, 7, 6]));
  await withEnv({ GEMINI_API_KEY: 'test-key', GEMINI_TTS_MODEL: undefined, GEMINI_TTS_VOICE: undefined, GEMINI_TTS_VOICE_BN: undefined }, async () => {
    let request;
    globalThis.fetch = async (url, options) => {
      request = { url, options };
      return {
        ok: true,
        status: 200,
        json: async () => ({ candidates: [{ content: { parts: [{ inlineData: { mimeType: 'audio/wav', data: modelWav.toString('base64') } }] } }] }),
      };
    };
    const res = response();
    await handler({ method: 'POST', body: { text: '  শুভ   সকাল। ', lang: 'bn' } }, res);
    const sent = JSON.parse(request.options.body);
    const content = sent.input[0].content[0];
    assert.equal(request.url, 'https://generativelanguage.googleapis.com/v1beta/interactions');
    assert.match(sent.generation_config.speech_config[0].voice, /^voice_/);
    assert.equal(content.text, 'শুভ সকাল।');
    assert.equal(content.annotations, undefined); // the designed voice carries its own accent: no style line
    assert.equal(res.statusCode, 200);
    assert.equal(res.body.mime, 'audio/wav');
    assert.deepEqual(Buffer.from(res.body.audio, 'base64'), modelWav);

    const english = response();
    await handler({ method: 'POST', body: { text: 'Good morning', lang: 'en' } }, english);
    const englishPart = JSON.parse(request.options.body).contents[0].parts[0];
    assert.equal(englishPart.text, 'Good morning');
    assert.match(englishPart.speech_metadata.style, /fluent British English/i);
  });
});

test('wraps PCM TTS output using the returned sample rate', async () => {
  const pcm = Buffer.from([5, 6, 7, 8]);
  await withEnv({ GEMINI_API_KEY: 'test-key', GEMINI_TTS_MODEL: 'gemini-3.8-flash-tts' }, async () => {
    let requestBody;
    globalThis.fetch = async (_url, options) => {
      requestBody = JSON.parse(options.body);
      return {
        ok: true,
        status: 200,
        json: async () => ({ candidates: [{ content: { parts: [{ inlineData: { mimeType: 'audio/pcm;rate=16000', data: pcm.toString('base64') } }] } }] }),
      };
    };
    const res = response();
    await handler({ method: 'POST', body: { text: 'Good morning', lang: 'en' } }, res);
    assert.equal(requestBody.contents[0].parts[0].text, 'Good morning');
    const audio = Buffer.from(res.body.audio, 'base64');
    assert.equal(audio.toString('ascii', 0, 4), 'RIFF');
    assert.equal(audio.readUInt32LE(24), 16000);
    assert.deepEqual(audio.subarray(44), pcm);
  });
});

test('uses the designed Bangladeshi female voice through the Interactions API', async () => {
  await withEnv({
    GEMINI_API_KEY: 'test-key',
    GEMINI_TTS_MODEL: undefined,
    GEMINI_TTS_VOICE: undefined,
    GEMINI_TTS_VOICE_BN: 'voice_agrovision_bangla_female',
  }, async () => {
    let request;
    const modelWav = Buffer.from('RIFFdesigned voice sample');
    globalThis.fetch = async (url, options) => {
      request = { url, options };
      return {
        ok: true,
        status: 200,
        json: async () => ({ output_audio: { mime_type: 'audio/wav', data: modelWav.toString('base64') } }),
      };
    };
    const res = response();
    await handler({ method: 'POST', body: { text: 'শুভ সকাল', lang: 'bn' } }, res);

    const payload = JSON.parse(request.options.body);
    assert.equal(request.url, 'https://generativelanguage.googleapis.com/v1beta/interactions');
    assert.equal(payload.model, 'gemini-3.8-flash-tts');
    assert.deepEqual(payload.generation_config.speech_config, [{ voice: 'voice_agrovision_bangla_female' }]);
    assert.equal(payload.input[0].content[0].text, 'শুভ সকাল');
    assert.equal(payload.input[0].content[0].annotations, undefined);
    assert.deepEqual(Buffer.from(res.body.audio, 'base64'), modelWav);
  });
});

test('moves to the Lite model when the day\'s quota is used, and to the prebuilt voice when the designed one is missing', async () => {
  await withEnv({ GEMINI_API_KEY: 'test-key', GEMINI_TTS_MODEL: undefined, GEMINI_TTS_VOICE: undefined, GEMINI_TTS_VOICE_BN: undefined }, async () => {
    const calls = [];
    const ok = (data) => ({ ok: true, status: 200, json: async () => data });
    const wavB64 = wav(Buffer.from([1, 2])).toString('base64');
    // the full model is out of quota; on Lite the designed voice is unknown to this key, the prebuilt one answers
    globalThis.fetch = async (url, options) => {
      const body = JSON.parse(options.body);
      const model = body.model ?? /models\/([^:]+):/.exec(url)?.[1];
      const voice = body.generation_config?.speech_config?.[0]?.voice ?? body.generationConfig?.speechConfig?.voiceConfig?.voice;
      calls.push(`${model}|${voice}`);
      if (model === 'gemini-3.8-flash-tts') return { ok: false, status: 429, json: async () => ({}) };
      if (/^voice_/.test(voice)) return { ok: false, status: 404, json: async () => ({}) };
      return ok({ candidates: [{ content: { parts: [{ inlineData: { mimeType: 'audio/wav', data: wavB64 } }] } }] });
    };
    const res = response();
    await handler({ method: 'POST', body: { text: 'শুভ সকাল', lang: 'bn' } }, res);
    assert.equal(res.statusCode, 200);
    assert.equal(res.body.voice, 'Sulafat');
    // the full model is out of quota; on Lite the designed voice is missing and the prebuilt one answers on the same key
    assert.deepEqual(calls, ['gemini-3.8-flash-tts|voice_zajpkutxwrdt', 'gemini-3.8-flash-lite-tts|voice_zajpkutxwrdt', 'gemini-3.8-flash-lite-tts|Sulafat']);

    globalThis.fetch = async () => ({ ok: false, status: 429, json: async () => ({}) });
    const out = response();
    await handler({ method: 'POST', body: { text: 'শুভ সকাল', lang: 'bn' } }, out);
    assert.equal(out.statusCode, 429);
  });
});

test('each character has its own voice in both languages; when key 1 is out, key 2 speaks with its own copy of the Bangladeshi voice', async () => {
  await withEnv({ GEMINI_API_KEY: undefined, GEMINI_API_KEYS: 'key-one-aaaa,key-two-bbbb', GEMINI_TTS_VOICES_BN: 'voice_one,voice_two', GEMINI_TTS_MODEL: undefined, GEMINI_TTS_VOICE: undefined, GEMINI_TTS_VOICE_BN: undefined }, async () => {
    const wavB64 = wav(Buffer.from([1, 2])).toString('base64');
    const calls = [];
    globalThis.fetch = async (url, options) => {
      const body = JSON.parse(options.body);
      const voice = body.generation_config?.speech_config?.[0]?.voice ?? body.generationConfig?.speechConfig?.voiceConfig?.voice;
      const style = body.input?.[0]?.content?.[0]?.annotations?.[0]?.style ?? body.contents?.[0]?.parts?.[0]?.speech_metadata?.style ?? '';
      const key = options.headers['x-goog-api-key'];
      calls.push({ key, voice, style });
      if (key === 'key-one-aaaa' && /^voice_/.test(voice)) return { ok: false, status: 429, json: async () => ({}), text: async () => 'limit: 10 requests per day' };
      return { ok: true, status: 200, json: async () => ({ output_audio: { mime_type: 'audio/wav', data: wavB64 }, candidates: [{ content: { parts: [{ inlineData: { mimeType: 'audio/wav', data: wavB64 } }] } }] }) };
    };
    const dad = response();
    await handler({ method: 'POST', body: { text: 'শুভরাত্রি', lang: 'bn', speaker: 'father' } }, dad);
    assert.equal(dad.body.voice, 'Iapetus');
    assert.match(calls.at(-1).style, /Bangladeshi farmer/);
    const dadEn = response();
    await handler({ method: 'POST', body: { text: 'Good night', lang: 'en', speaker: 'father' } }, dadEn);
    assert.match(calls.at(-1).style, /British English/);
    const agent = response();
    await handler({ method: 'POST', body: { text: 'আসসালামু আলাইকুম', lang: 'bn', key: 1 } }, agent);
    assert.equal(agent.statusCode, 200);
    assert.equal(agent.body.voice, 'voice_two'); // key one was out for the day; key two used its own copy
    assert.equal(agent.body.key, 2);
    assert.equal(calls.at(-1).style, ''); // the designed voice carries its accent itself
    const odd = response();
    await handler({ method: 'POST', body: { text: 'hello', lang: 'en', speaker: '__proto__' } }, odd);
    assert.equal(odd.body.speaker, 'agent');
  });
});

test('a man speaks with a male voice and a woman or girl with a female one, in both languages', async () => {
  const { SPEAKERS, SPEAKER_GENDER, VOICE_GENDER } = await import('./tts.js');
  for (const [who, langs] of Object.entries(SPEAKERS)) {
    assert.ok(SPEAKER_GENDER[who], `${who} has a gender`);
    for (const lang of ['bn', 'en']) {
      const v = langs[lang];
      if (!v) { assert.equal(SPEAKER_GENDER[who], 'female', `${who}/${lang} uses the designed Bangladeshi woman's voice`); continue; }
      assert.equal(VOICE_GENDER[v.voice], SPEAKER_GENDER[who], `${who}/${lang}: ${v.voice} is ${VOICE_GENDER[v.voice]}`);
    }
  }
  // the default English agent voice and the Bangla fallback are women's voices too
  assert.equal(VOICE_GENDER.Sulafat, 'female');
  assert.equal(VOICE_GENDER.Aoede, 'female');
});

test('2G Opus low-bandwidth mode downsamples WAV or passes through Opus with compact metadata', async () => {
  assert.equal(ttsBandwidthProfile({ bandwidth: '2g' }).codec, 'opus');
  assert.equal(ttsBandwidthProfile({ lowBandwidth: true }).bitrateKbps, 12);

  // Build a 24 kHz PCM WAV buffer (2400 samples = 4800 bytes PCM)
  const pcm = Buffer.alloc(4800);
  for (let i = 0; i < 2400; i++) pcm.writeInt16LE((i * 17) % 32767, i * 2);
  const fullWav = wav(pcm, 24000);
  const down = downsampleWav(fullWav, 8000);
  assert.equal(down.readUInt32LE(24), 8000);
  assert.ok(down.length < fullWav.length / 2, '8 kHz downsampled WAV is <50% of 24 kHz size');

  await withEnv({ GEMINI_API_KEY: 'test-key', GEMINI_TTS_MODEL: undefined, GEMINI_TTS_VOICE: undefined, GEMINI_TTS_VOICE_BN: undefined }, async () => {
    globalThis.fetch = async () => ({
      ok: true,
      status: 200,
      json: async () => ({ output_audio: { mime_type: 'audio/wav', data: fullWav.toString('base64') } }),
    });
    const res = response();
    await handler({ method: 'POST', body: { text: 'আজ সেচ দেবেন না।', lang: 'bn', bandwidth: '2g', codec: 'opus' } }, res);
    assert.equal(res.statusCode, 200);
    assert.equal(res.body.bandwidth, '2g');
    assert.equal(res.body.lowBandwidth, true);
    assert.equal(res.body.requestedCodec, 'opus');
    assert.ok(res.body.compressedBytes < res.body.originalBytes);

    // Upstream returning native Opus/OGG passes through cleanly
    const opusStub = Buffer.from('OggSopus-stub');
    globalThis.fetch = async () => ({
      ok: true,
      status: 200,
      json: async () => ({ output_audio: { mime_type: 'audio/ogg; codecs=opus', data: opusStub.toString('base64') } }),
    });
    const resOpus = response();
    await handler({ method: 'POST', body: { text: 'আজ সেচ দেবেন না।', lang: 'bn', bandwidth: '2g' } }, resOpus);
    assert.equal(resOpus.statusCode, 200);
    assert.equal(resOpus.body.mime, 'audio/ogg; codecs=opus');
    assert.equal(resOpus.body.codec, 'opus');
    assert.equal(resOpus.body.bitrateKbps, 12);
  });
});

test('spokenTranscript strips citation markers, markdown, and expands agricultural units', () => {
  const bn = spokenTranscript('**বোরো** ধানে 12 mm বৃষ্টি এবং 35°C তাপমাত্রায় ৳500 বাঁচবে [cite:p1]।', 'bn');
  assert.ok(!bn.includes('**') && !bn.includes('cite:'));
  assert.ok(bn.includes('১২ মিলিমিটার') && bn.includes('৩৫ ডিগ্রি সেলসিয়াস') && bn.includes('৫০০ টাকা'));

  const en = spokenTranscript('Hold irrigation at 35°C to save `৳500` [f:2].', 'en');
  assert.equal(en, 'Hold irrigation at 35 degrees Celsius to save 500 taka.');
});

test('fast voice-agent mode prefers gemini-3.8-flash-lite-tts first', async () => {
  const calls = [];
  await withEnv({ GEMINI_API_KEY: 'test-key' }, async () => {
    globalThis.fetch = async (url, init) => {
      const payload = JSON.parse(init.body);
      calls.push(payload.model);
      return {
        ok: true,
        status: 200,
        json: async () => ({ output_audio: { mime_type: 'audio/wav', data: wav(Buffer.alloc(32)).toString('base64') } }),
      };
    };
    const res = response();
    await handler({ method: 'POST', body: { text: 'আজ সেচ দেবেন না।', lang: 'bn', fast: true } }, res);
    assert.equal(res.statusCode, 200);
    assert.deepEqual(calls, ['gemini-3.8-flash-lite-tts']);
  });
});

test('enforces pure British English (UK RP) and pure Bangladeshi Bangla lexicon without breaking compounds', () => {
  assert.match(STYLE.en, /British English/i);
  assert.match(STYLE.en, /Received Pronunciation/i);
  assert.match(STYLE.en, /non-rhotic/i);
  assert.match(FALLBACK_STYLE.en, /fluent British English/i);
  assert.match(STYLE.bn, /pure standard Bangladeshi Bangla/i);
  assert.match(STYLE.bn, /Dhaka/i);
  assert.match(STYLE.bn, /West Bengal\/Kolkata/i);

  // British spelling & unit normalization (URLs untouched)
  assert.equal(
    normalizeBritishEnglish('Apply fertilizer at the center and check https://example.com/color-program'),
    'Apply fertiliser at the centre and check https://example.com/color-program',
  );
  const enSpoken = spokenTranscript('Use 5 liters of fertilizer on 2 ha with 12 mm rain at 15 km/h.', 'en');
  assert.equal(enSpoken, 'Use 5 litres of fertiliser on 2 hectares with 12 millimetres rain at 15 kilometres per hour.');

  // Bangladeshi Bangla lexicon normalization preserves compounds like জলবায়ু / জলাবদ্ধতা
  const bnNorm = normalizeBangladeshiBangla('জমিতে জল দিন, স্নান করে দাওয়াত খেয়ে নিন; তবে জলবায়ু ও জলাবদ্ধতা আলাদা।');
  assert.ok(bnNorm.includes('পানি দিন'));
  assert.ok(bnNorm.includes('গোসল করে'));
  assert.ok(bnNorm.includes('জলবায়ু ও জলাবদ্ধতা'));

  const bnSpoken = spokenTranscript('FFWC এবং BARC অনুযায়ী pH 6.5, ET0 4 mm এবং 18 km/h বাতাস।', 'bn');
  assert.ok(bnSpoken.includes('বন্যা পূর্বাভাস ও সতর্কীকরণ কেন্দ্র'));
  assert.ok(bnSpoken.includes('বাংলাদেশ কৃষি গবেষণা কাউন্সিল'));
  assert.ok(bnSpoken.includes('পিএইচ'));
  assert.ok(bnSpoken.includes('ইটি জিরো'));
  assert.ok(bnSpoken.includes('কিলোমিটার প্রতি ঘণ্টা'));
});

test('streams the voice as it is made; a used-up key hands over at once, and a key without the Bangladeshi voice is never used', async () => {
  const { keyOrder, pcmOf } = await import('./tts.js');
  await withEnv({ GEMINI_API_KEY: undefined, GEMINI_API_KEYS: 'stream-key-1,stream-key-2,stream-key-3', GEMINI_TTS_VOICES_BN: 'voice_s1,,voice_s3', GEMINI_TTS_MODEL: undefined, GEMINI_TTS_VOICE: undefined, GEMINI_TTS_VOICE_BN: undefined }, async () => {
    const calls = [];
    const event = (d) => `data: ${JSON.stringify({ event_type: 'step.delta', delta: { type: 'audio', data: Buffer.from(d).toString('base64') } })}\n\n`;
    globalThis.fetch = async (_u, o) => {
      const voice = JSON.parse(o.body).generation_config.speech_config[0].voice;
      calls.push(voice);
      if (voice === 'voice_s1') return { ok: false, status: 429, text: async () => 'requests per day' };
      const sse = event([1, 2]) + event([3, 4]);
      return { ok: true, status: 200, body: (async function* () { yield Buffer.from(sse.slice(0, 50)); yield Buffer.from(sse.slice(50)); })() };
    };
    const res = { ...response(), chunks: [], headers: {}, setHeader(k, v) { this.headers[k] = v; }, write(b) { this.chunks.push(b); }, end() { this.ended = true; } };
    await handler({ method: 'POST', body: { text: 'শুভ সকাল', lang: 'bn', fast: true, stream: true, key: 1 } }, res);
    assert.deepEqual(calls, ['voice_s1', 'voice_s3']);
    assert.deepEqual([...Buffer.concat(res.chunks)], [1, 2, 3, 4]);
    assert.equal(res.headers['X-Voice-Key'], '3');
    assert.ok(res.ended);
    const keys = ['stream-key-1', 'stream-key-2', 'stream-key-3'];
    assert.deepEqual(keyOrder(keys, { lang: 'bn', last: 3 }), ['stream-key-3', 'stream-key-1']); // the key that spoke last goes first
    assert.deepEqual(keyOrder(keys, { lang: 'bn', last: 2 }), ['stream-key-1', 'stream-key-3']); // a key without the voice is no hint
    assert.deepEqual(keyOrder(keys, { lang: 'bn', from: 5 }), ['stream-key-3', 'stream-key-1']); // a new listener starts anywhere in the row
    assert.equal(keyOrder(keys, { lang: 'en', last: 2 }).length, 3); // the British voice is the same on every key
  });
  const got = [];
  for await (const b of pcmOf((async function* () { yield Buffer.from('data: not json\n'); })())) got.push(b);
  assert.deepEqual(got, []);
});

test('a voice line that hangs, or whose listener leaves, is cut off and its request ended', async () => {
  const one = async function* () { yield Buffer.from([1, 2]); await new Promise(() => {}); };
  const hung = new AbortController(), got = [];
  await assert.rejects(sendPcm(one(), { write(b) { got.push(b); } }, { stop: hung, idleMs: 20 }), /stopped coming/);
  assert.equal(got.length, 1);
  assert.ok(hung.signal.aborted);
  const endless = async function* () { for (;;) { await new Promise((ok) => setTimeout(ok, 2)); yield Buffer.from([0, 0]); } };
  await assert.rejects(sendPcm(endless(), { write() {} }, { idleMs: 1000, totalMs: 30 }), /too long/);
  const left = Object.assign(new EventEmitter(), { write() { setTimeout(() => this.emit('close'), 5); return false; } });
  await assert.rejects(sendPcm(endless(), left), /listener left/);
  assert.equal(left.listenerCount('close'), 0);
});
