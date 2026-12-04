"""Can people (and machines) understand Chakra's own offline voices? A round-trip check: each local voice reads the
test sentences aloud, the speech recogniser trained in run_voice.py (or Whisper, if none is trained yet) writes down
what it hears, and we score character and word error rates against the sentence that was meant. A low error means
clear speech; it does not measure how natural or how Bangladeshi the voice sounds, which only listeners can judge.

Voices (all run locally, no cloud API):
  en  Piper en_GB-cori-high (trained on public-domain LibriVox), en_GB-northern_english_male-medium (OpenSLR 83)
  bn  facebook/mms-tts-ben (VITS, CC BY-NC 4.0: non-commercial use only)
Sentences: 60 from each language's test set (never trained on).
Run: .cache/venv-train/bin/python notebooks/local/run_tts_check.py   (after run_voice.py prep)"""
import json, pathlib, random, time, wave, io, sys
import numpy as np

sys.path.insert(0, str(pathlib.Path(__file__).parent))
import run_voice as rv

V = rv.V; PIPER = V / 'piper'; OUTW = V / 'tts'; OUTW.mkdir(parents=True, exist_ok=True)
log = rv.log

def piper_say(voice, text):
    from piper import PiperVoice
    v = piper_say.cache.get(voice) or PiperVoice.load(str(PIPER / f'{voice}.onnx'))
    piper_say.cache[voice] = v
    buf = io.BytesIO()
    with wave.open(buf, 'wb') as w: v.synthesize_wav(text, w)
    buf.seek(0)
    with wave.open(buf) as w: sr = w.getframerate(); a = np.frombuffer(w.readframes(w.getnframes()), dtype=np.int16).astype('float32') / 32768
    return a, sr
piper_say.cache = {}

def mms_say(text):
    import torch
    from transformers import VitsModel, AutoTokenizer
    if not hasattr(mms_say, 'm'):
        mms_say.m = VitsModel.from_pretrained('facebook/mms-tts-ben').eval(); mms_say.t = AutoTokenizer.from_pretrained('facebook/mms-tts-ben')
    with torch.no_grad():
        a = mms_say.m(**mms_say.t(text, return_tensors='pt')).waveform[0].numpy()
    return a, mms_say.m.config.sampling_rate

def recogniser(lang):
    from transformers import WhisperForConditionalGeneration, WhisperProcessor
    own = rv.MODELS / f'whisper-small-{lang}'
    name = str(own) if own.exists() else 'openai/whisper-large-v3-turbo'
    return name, WhisperForConditionalGeneration.from_pretrained(name).to(rv.device()), WhisperProcessor.from_pretrained(name)

def run(n=60):
    import soundfile as sf, librosa
    out = {}
    for lang, voices in (('en', ['en_GB-cori-high', 'en_GB-northern_english_male-medium']), ('bn', ['mms-tts-ben'])):
        items = rv.subset(lang, 'test2' if lang == 'bn' else 'test', n, seed=5)
        name, model, proc = recogniser(lang)
        for voice in voices:
            paths, t = [], time.time()
            for k, i in enumerate(items):
                a, sr = mms_say(i['text']) if voice == 'mms-tts-ben' else piper_say(voice, i['text'])
                p = OUTW / f'{voice}_{k:03d}.wav'
                sf.write(p, librosa.resample(a, orig_sr=sr, target_sr=rv.SR) if sr != rv.SR else a, rv.SR); paths.append(str(p))
            secs = (time.time() - t) / len(items)
            hyps = rv.transcribe(model, proc, [dict(path=p) for p in paths], lang)
            sc = rv.score([i['text'] for i in items], hyps, lang)
            sc.update(recogniser=name.split('/')[-1], synthSecondsPerSentence=round(secs, 3),
                      examples=[dict(meant=i['text'], heard=h) for i, h in list(zip(items, hyps))[:3]])
            log(voice, {k: v for k, v in sc.items() if k != 'examples'})
            out[voice] = sc
            rv.save_score(f'tts|{voice}', sc)
    return out

if __name__ == '__main__':
    run()
