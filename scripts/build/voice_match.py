"""How alike each designed Bangla voice is to Chakra's original (docs/VOICE.md): cosine similarity of speaker embeddings
from microsoft/wavlm-base-plus-sv, on the preview Google returns with each voice. Writes `sim` into
.cache/voice/designed/voices.json; scripts/design-bangla-voice.mjs lists only voices at or above its MATCH.
Usage: .cache/venv-train/bin/python scripts/build/voice_match.py [folder of the model, if already downloaded]"""
import json, sys
from pathlib import Path
import librosa, soundfile as sf, torch
from transformers import AutoFeatureExtractor, WavLMForXVector

D = Path(__file__).resolve().parents[2] / '.cache/voice/designed'
name = sys.argv[1] if len(sys.argv) > 1 else 'microsoft/wavlm-base-plus-sv'
torch.set_num_threads(4)
prep, model = AutoFeatureExtractor.from_pretrained(name), WavLMForXVector.from_pretrained(name).eval()


def voice(path):
    x, sr = sf.read(path, dtype='float32')
    x = librosa.effects.trim(librosa.resample(x, orig_sr=sr, target_sr=16000), top_db=35)[0][:16000 * 5]
    with torch.no_grad():
        e = model(**prep(x, sampling_rate=16000, return_tensors='pt')).embeddings[0]
    return e / e.norm()


ref = voice(D / 'original.wav')
rows = json.loads((D / 'voices.json').read_text())
for r in rows:
    if 'sim' not in r and (D / f"{r['id']}.wav").exists():
        r['sim'] = round(float(voice(D / f"{r['id']}.wav") @ ref), 4)
(D / 'voices.json').write_text(json.dumps(rows, indent=1))
best = {}
for r in rows:
    best[r['key']] = max(best.get(r['key'], 0), r.get('sim', 0))
print('best match per key:', ' '.join(f'{k}:{v:.3f}' for k, v in sorted(best.items())))
