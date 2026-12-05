"""Chakra's own speech recognition, trained and scored on real recorded speech (no cloud API at run time).

Data (all CC BY-SA 4.0 at source; Hugging Face copies, because openslr.org served ~10 KB/s; in .cache/voice/raw):
  bn  OpenSLR 53  Large Bengali ASR, 9,139-utterance subset (santhi99/bengali_data_openslr53) with its own
                  train/valid/test. It carries no speaker ids, so its test may share voices with training (optimistic).
  bn  OpenSLR 37  bn_bd: Bangladesh Bengali recordings (santhi99/bengali_data_from_openslr37bn_bd), 1,035 utterances,
                  never trained on: the honest Bangladeshi test (other corpus, other speakers).
  en  OpenSLR 83  UK and Ireland English dialects (ylacombe/english_dialects): Midlands female + male, Northern female,
                  split by speaker (no test voice is heard in training or validation).
Model choice (which checkpoint to keep) uses validation utterances only; tests are scored once at the end.
Metrics: word error rate (WER) and character error rate (CER) after the same normalisation for every model
(Unicode NFC, lower case, punctuation and the Bangla danda removed, spaces collapsed).

Steps:  prep      -> .cache/voice/manifest.json
        baseline  -> scores pretrained Whisper models on the test speakers
        train bn  -> fine-tunes Whisper on the Bangla training speakers, keeps the best on validation
        train en  -> the same for British English
        results   -> src/data/models/colab/voice_results.json
Run: .cache/venv-train/bin/python notebooks/local/run_voice.py prep|baseline|train bn|train en|results"""
import csv, json, math, pathlib, random, re, sys, time, unicodedata, datetime, platform
import numpy as np

import os
ROOT = pathlib.Path(os.environ.get('AGROS_ROOT') or pathlib.Path(__file__).resolve().parents[2])   # AGROS_ROOT: a cloud run (notebooks/kaggle/)
V = ROOT / '.cache' / 'voice'
RAW, MAN, MODELS = V / 'raw', V / 'manifest.json', V / 'models'
OUT = ROOT / 'src' / 'data' / 'models' / 'colab' / 'voice_results.json'
SCORES = V / 'scores.json'
SR = 16000
t0 = time.time(); log = lambda *a: print(f'[{time.time() - t0:6.0f}s]', *a, flush=True)

# ---------------------------------------------------------------- text normalisation and scores
PUNCT = re.compile(r"[।॥\.,!?;:\"“”‘’'`()\[\]{}\-–—/\\…|*#%&@~^_+=<>]")
def norm(text, lang):
    t = unicodedata.normalize('NFC', str(text)).strip()
    t = t.lower() if lang == 'en' else t
    t = PUNCT.sub(' ', t)
    return re.sub(r'\s+', ' ', t).strip()

def score(refs, hyps, lang):
    import jiwer
    r = [norm(x, lang) or '∅' for x in refs]; h = [norm(x, lang) for x in hyps]
    wer = jiwer.wer(r, h); cer = jiwer.cer(r, h)
    exact = sum(a == b for a, b in zip(r, h)) / len(r)
    return dict(wer=round(wer, 4), cer=round(cer, 4), exactSentences=round(exact, 4), n=len(r))

# ---------------------------------------------------------------- data
def prep():
    """Decodes every recording to a 16 kHz mono WAV under .cache/voice/wav and writes the manifest."""
    import pyarrow.parquet as pq, soundfile as sf, librosa, io
    W = V / 'wav'; W.mkdir(parents=True, exist_ok=True)
    items = []
    def add(lang, corpus, split, speaker, uid, text, audio):
        dest = W / corpus / f'{uid}.wav'
        if not dest.exists():
            dest.parent.mkdir(parents=True, exist_ok=True)
            try: a, sr = sf.read(io.BytesIO(audio['bytes']), dtype='float32', always_2d=False)
            except Exception:
                a, sr = librosa.load(io.BytesIO(audio['bytes']), sr=None, mono=True)
            if a.ndim > 1: a = a.mean(1)
            if sr != SR: a = librosa.resample(a, orig_sr=sr, target_sr=SR)
            sf.write(dest, a, SR)
        items.append(dict(lang=lang, corpus=corpus, split=split, speaker=speaker, id=uid, path=str(dest), text=text))
    # Bangla training corpus: OpenSLR 53 (HF copy santhi99/bengali_data_openslr53, its own random train/valid/test;
    # it has no speaker ids, so the same voice may be in train and in its test: that test is optimistic)
    for split, mine in (('train', 'train'), ('valid', 'val'), ('test', 'test')):
        for r in pq.read_table(RAW / 'bn' / f'bengali_data_openslr53_{split}.parquet').to_pylist():
            uid = pathlib.Path(r['audio']['path']).stem
            add('bn', 'slr53', mine, None, uid, r['sentence'], r['audio'])
    # Bangladesh Bengali, OpenSLR 37 bn_bd (HF copy santhi99/bengali_data_from_openslr37bn_bd): never trained on
    for split in ('train', 'valid', 'test'):
        for r in pq.read_table(RAW / 'bn' / f'bengali_data_from_openslr37bn_bd_{split}.parquet').to_pylist():
            uid = pathlib.Path(r['audio']['path']).stem
            add('bn', 'slr37_bn_bd', 'test2', '37-' + uid.split('_')[1], uid, r['sentence'], r['audio'])
    # British English, OpenSLR 83 (HF copy ylacombe/english_dialects), split by speaker
    rng = random.Random(7)
    for f in sorted((RAW / 'en').glob('*.parquet')):
        rows = pq.read_table(f).to_pylist()
        spk = sorted({r['speaker_id'] for r in rows}); rng.shuffle(spk)
        n = len(spk); nt = max(1, round(n * 0.12)); nv = max(1, round(n * 0.08))
        role = {sp: ('test' if k < nt else 'val' if k < nt + nv else 'train') for k, sp in enumerate(spk)}
        for r in rows:
            uid = pathlib.Path(r['audio']['path']).stem
            add('en', f'slr83_{f.stem}', role[r['speaker_id']], f'83-{f.stem}-{r["speaker_id"]}', uid, r['text'], r['audio'])
        log(f.stem, len(rows), 'utterances', n, 'speakers')
    # Extra Bangla training speech: Google FLEURS bn_in (CC BY 4.0; read Wikipedia sentences, other speakers and corpus).
    # Training only; any sentence that also appears in a Bangla test set is dropped, so no test text is learned.
    F = RAW / 'bn' / 'fleurs'
    if (F / 'train.tsv').exists():
        seen = {norm(i['text'], 'bn') for i in items if i['lang'] == 'bn' and i['split'] in ('test', 'test2')}
        dropped = 0
        for row in csv.reader(open(F / 'train.tsv', encoding='utf-8'), delimiter='\t', quoting=csv.QUOTE_NONE):
            if len(row) < 3: continue
            wav = F / 'train' / row[1]
            if not wav.exists(): continue
            if norm(row[2], 'bn') in seen: dropped += 1; continue
            add('bn', 'fleurs_bn_in', 'train', None, 'fleurs-' + pathlib.Path(row[1]).stem, row[2], dict(bytes=wav.read_bytes()))
        log('FLEURS bn_in training utterances', sum(i['corpus'] == 'fleurs_bn_in' for i in items), 'dropped as test text', dropped)
    json.dump(items, open(MAN, 'w'), ensure_ascii=False)
    for lang in ('bn', 'en'):
        for sp in ('train', 'val', 'test', 'test2'):
            sel = [i for i in items if i['lang'] == lang and i['split'] == sp]
            if sel: log(lang, sp, len(sel), 'utterances', len({i['speaker'] for i in sel if i['speaker']}), 'known speakers')

def load_audio(path):
    import soundfile as sf, librosa
    a, sr = sf.read(path, dtype='float32', always_2d=False)
    if a.ndim > 1: a = a.mean(1)
    return librosa.resample(a, orig_sr=sr, target_sr=SR) if sr != SR else a

def subset(lang, split, n=None, seed=11):
    items = [i for i in json.load(open(MAN)) if i['lang'] == lang and i['split'] == split]
    random.Random(seed).shuffle(items)
    return items[:n] if n else items

# ---------------------------------------------------------------- Whisper
def device():
    import torch
    return torch.device('cuda' if torch.cuda.is_available() else 'mps' if torch.backends.mps.is_available() else 'cpu')

def transcribe(model, proc, items, lang, batch=8, with_conf=False):
    """Texts, and with with_conf the mean log-probability of each text's tokens (how sure the model was)."""
    import torch
    dev = next(model.parameters()).device; out, confs = [], []
    model.eval()
    for k in range(0, len(items), batch):
        audio = [load_audio(i['path']) for i in items[k:k + batch]]
        feats = proc.feature_extractor(audio, sampling_rate=SR, return_tensors='pt').input_features.to(dev, next(model.parameters()).dtype)
        with torch.no_grad():
            g = model.generate(feats, language='bengali' if lang == 'bn' else 'english', task='transcribe', max_new_tokens=200, num_beams=1,
                               return_dict_in_generate=True, output_scores=with_conf)
        out += proc.batch_decode(g.sequences, skip_special_tokens=True)
        if with_conf:
            ts = model.compute_transition_scores(g.sequences, g.scores, normalize_logits=True).float()
            gen = g.sequences[:, -ts.shape[1]:]
            keep = (gen != proc.tokenizer.pad_token_id) & (gen != proc.tokenizer.eos_token_id) & torch.isfinite(ts)
            confs += ((ts * keep).sum(1) / keep.sum(1).clamp(min=1)).tolist()
    return (out, confs) if with_conf else out

def when_sure(model, proc, lang, test_items, test_hyps, test_conf, target=0.05):
    """'Ask again when unsure': the lowest confidence cut-off whose word error rate on validation speech is at most
    target (5%), chosen on validation only, then applied once to the test. Returns WER on what is accepted and the share
    the agent would ask to hear again."""
    import jiwer
    val = subset(lang, 'val', 200)
    vh, vc = transcribe(model, proc, val, lang, with_conf=True)
    vr = [norm(i['text'], lang) or '∅' for i in val]; vh = [norm(x, lang) for x in vh]
    cut = None
    for t in sorted(set(vc)):
        kept = [k for k, c in enumerate(vc) if c >= t]
        if len(kept) < 20: break
        if jiwer.wer([vr[k] for k in kept], [vh[k] for k in kept]) <= target: cut = t; break
    if cut is None: return dict(cutoff=None, note='no cut-off reached the target on validation: ask the person to confirm every time')
    kept = [k for k, c in enumerate(test_conf) if c >= cut]
    r = [norm(test_items[k]['text'], lang) or '∅' for k in kept]; h = [norm(test_hyps[k], lang) for k in kept]
    return dict(cutoff=round(cut, 4), target=target, accepted=len(kept), share=round(len(kept) / len(test_items), 3),
                wer=round(jiwer.wer(r, h), 4) if kept else None, exactSentences=round(sum(a == b for a, b in zip(r, h)) / len(kept), 4) if kept else None)

def save_score(key, value):
    s = json.load(open(SCORES)) if SCORES.exists() else {}
    s[key] = value; json.dump(s, open(SCORES, 'w'), ensure_ascii=False, indent=1)

def evaluate(name_or_path, label, n_test=400, langs=('bn', 'en')):
    from transformers import WhisperForConditionalGeneration, WhisperProcessor
    proc = WhisperProcessor.from_pretrained(name_or_path)
    import torch
    half = device().type == 'cuda'   # half precision on a cloud GPU, so the medium models fit and run fast
    model = WhisperForConditionalGeneration.from_pretrained(name_or_path, torch_dtype=torch.float16 if half else torch.float32).to(device())
    for lang, split in (('bn', 'test'), ('bn', 'test2'), ('en', 'test')):
        if lang not in langs: continue
        items = subset(lang, split, n_test if split != 'test2' else (int(os.environ.get('VOICE_N2', 0)) or n_test))
        if not items: continue
        t = time.time(); hyps, confs = transcribe(model, proc, items, lang, with_conf=True)
        sc = score([i['text'] for i in items], hyps, lang)
        sc['secondsPerUtterance'] = round((time.time() - t) / len(items), 3)
        try: sc['whenSure'] = when_sure(model, proc, lang, items, hyps, confs)
        except Exception as e: sc['whenSure'] = dict(error=str(e)[:200])
        sc['examples'] = [dict(ref=i['text'], hyp=h) for i, h in list(zip(items, hyps))[:3]]
        log(label, lang, split, {k: v for k, v in sc.items() if k != 'examples'})
        save_score(f'{label}|{lang}|{split}', sc)

def train(lang, base='openai/whisper-small', steps=2000, batch=16, lr=1e-5, eval_every=250, n_val=200, micro=4):
    import torch
    from transformers import WhisperForConditionalGeneration, WhisperProcessor
    dev = device(); torch.manual_seed(7)
    proc = WhisperProcessor.from_pretrained(base, language='bengali' if lang == 'bn' else 'english', task='transcribe')
    model = WhisperForConditionalGeneration.from_pretrained(base).to(dev)
    model.generation_config.language = 'bengali' if lang == 'bn' else 'english'; model.generation_config.task = 'transcribe'
    model.config.forced_decoder_ids = None
    model.gradient_checkpointing_enable(); model.config.use_cache = False   # memory: the GPU is shared with other runs
    tr, va = subset(lang, 'train'), subset(lang, 'val', n_val)
    log(f'train {lang}: {len(tr)} training utterances, {len(va)} validation; {steps} steps of {batch}')
    opt = torch.optim.AdamW(model.parameters(), lr=lr, weight_decay=0.01)
    sched = lambda s: min(1.0, s / 100) * max(0.05, 1 - s / steps)   # warm-up, then linear decay
    rng = random.Random(3); best = None; dest = MODELS / f'whisper-small-{lang}'
    history = []
    for step in range(1, steps + 1):
        model.train()
        b = rng.sample(tr, batch)
        audio = [load_audio(i['path']) for i in b]
        # light augmentation: random gain and a little noise, so the model is less brittle on phone recordings
        audio = [a * rng.uniform(0.6, 1.4) + np.random.default_rng(step * 97 + k).normal(0, rng.uniform(0, 0.004), a.shape).astype('float32') for k, a in enumerate(audio)]
        tot = 0.0
        for j in range(0, batch, micro):   # gradient accumulation: same effective batch, a quarter of the memory
            feats = proc.feature_extractor(audio[j:j + micro], sampling_rate=SR, return_tensors='pt').input_features.to(dev)
            lab = proc.tokenizer([i['text'] for i in b[j:j + micro]], return_tensors='pt', padding=True, truncation=True, max_length=200)
            labels = lab.input_ids.masked_fill(lab.attention_mask == 0, -100).to(dev)
            if (labels[:, 0] == model.config.decoder_start_token_id).all(): labels = labels[:, 1:]
            l = model(input_features=feats, labels=labels).loss * (len(b[j:j + micro]) / batch)
            l.backward(); tot += l.item()
        loss = torch.tensor(tot)
        torch.nn.utils.clip_grad_norm_(model.parameters(), 1.0)
        for g in opt.param_groups: g['lr'] = lr * sched(step)
        opt.step(); opt.zero_grad(set_to_none=True)
        if step % 25 == 0: log(f'step {step} loss {loss.item():.3f}')
        if step % eval_every == 0 or step == steps:
            model.eval(); model.config.use_cache = True
            sc = score([i['text'] for i in va], transcribe(model, proc, va, lang), lang)
            model.config.use_cache = False
            history.append(dict(step=step, **sc)); log('validation', step, sc)
            if best is None or sc['wer'] < best['wer']:
                best = dict(step=step, **sc); model.save_pretrained(dest); proc.save_pretrained(dest)
            if dev.type == 'mps': torch.mps.empty_cache()
    json.dump(dict(lang=lang, base=base, steps=steps, batch=batch, lr=lr, train=len(tr), best=best, history=history),
              open(dest / 'training.json', 'w'), ensure_ascii=False, indent=1)
    log('kept the checkpoint from step', best['step'], 'validation', best)

# What each public model says it was trained on (its model card, read 5 Dec 2026): a test drawn from the same corpus is
# not a fair test for that model. OpenSLR 37 bn_bd (test2) is in none of these lists.
TRAINED_ON = {
    'bangla-asr-whisper-medium': 'OmiKhan (Apache-2.0): DL Sprint 4.0 (no licence stated), Common Voice 27, Kathbath, Shrutilipi, OpenSLR 53 -> its OpenSLR 53 test score is not fair',
    'tugstugi_bengaliai-asr_whisper-medium': 'bengaliAI (Apache-2.0): Bengali.AI speech competition data (card gives no list)',
    'tugstugi_bengaliai-regional-asr_whisper-medium': 'bengaliAI (Apache-2.0): Ben-10 regional dialects',
    'bengali-whisper-medium': 'SayedShaun (Apache-2.0): Bengali.AI Speech Recognition competition data',
    'whisper-bangla': 'asif00 (Apache-2.0): Common Voice 17',
    'bangla-ASR-v5': 'arif11 (Apache-2.0): Common Voice 13',
    'whisper-medium-vaani-bengali': 'ARTPARK-IISc (MIT): Vaani',
}

def fetch():
    """Downloads the three Hugging Face copies into .cache/voice/raw under the names prep() reads (cloud runs)."""
    from huggingface_hub import hf_hub_download
    for repo, short in (('santhi99/bengali_data_openslr53', 'bengali_data_openslr53'), ('santhi99/bengali_data_from_openslr37bn_bd', 'bengali_data_from_openslr37bn_bd')):
        for split in ('train', 'valid', 'test'):
            dest = RAW / 'bn' / f'{short}_{split}.parquet'
            if not dest.exists():
                dest.parent.mkdir(parents=True, exist_ok=True)
                dest.write_bytes(pathlib.Path(hf_hub_download(repo, f'data/{split}-00000-of-00001.parquet', repo_type='dataset')).read_bytes())
    for name, f in (('midlands_female', 'train-00000-of-00001-1b72e37a96191510.parquet'), ('midlands_male', 'train-00000-of-00001-49c48937e7376123.parquet'),
                    ('northern_female', 'train-00000-of-00001-9372d2899e0c3bf8.parquet')):
        dest = RAW / 'en' / f'{name}.parquet'
        if not dest.exists():
            dest.parent.mkdir(parents=True, exist_ok=True)
            dest.write_bytes(pathlib.Path(hf_hub_download('ylacombe/english_dialects', f'{name}/{f}', repo_type='dataset')).read_bytes())
    if os.environ.get('VOICE_FLEURS', '1') == '1':   # FLEURS bn_in training audio (about 2 GB; cloud runs only)
        import tarfile
        F = RAW / 'bn' / 'fleurs'; F.mkdir(parents=True, exist_ok=True)
        if not (F / 'train.tsv').exists():
            (F / 'train.tsv').write_bytes(pathlib.Path(hf_hub_download('google/fleurs', 'data/bn_in/train.tsv', repo_type='dataset')).read_bytes())
        if not (F / 'train').exists():
            tar = hf_hub_download('google/fleurs', 'data/bn_in/audio/train.tar.gz', repo_type='dataset')
            with tarfile.open(tar) as t:
                for m in t:
                    if m.isfile() and m.name.endswith('.wav'):
                        dest = F / 'train' / pathlib.Path(m.name).name; dest.parent.mkdir(parents=True, exist_ok=True)
                        dest.write_bytes(t.extractfile(m).read())
            if os.environ.get('DELETE_AFTER'): pathlib.Path(tar).unlink(missing_ok=True)
        log('FLEURS bn_in', len(list((F / 'train').glob('*.wav'))), 'training recordings')
    log('fetched', sorted(str(p.relative_to(RAW)) for p in RAW.rglob('*.parquet')))

def results():
    s = json.load(open(SCORES)) if SCORES.exists() else {}
    items = json.load(open(MAN))
    count = lambda lang, sp: dict(utterances=sum(i['lang'] == lang and i['split'] == sp for i in items),
                                  speakers=len({i['speaker'] for i in items if i['lang'] == lang and i['split'] == sp}))
    train_logs = {p.parent.name: json.load(open(p)) for p in MODELS.glob('*/training.json')}
    OUT.parent.mkdir(parents=True, exist_ok=True)
    json.dump(dict(status='MODEL', generated=datetime.datetime.utcnow().isoformat(timespec='seconds') + 'Z',
                   ran_on=__import__('os').environ.get('AGROS_RAN_ON') or ('kaggle T4' if os.environ.get('KAGGLE_KERNEL_RUN_TYPE') else f'local {platform.machine()} ({platform.platform()})'),
                   trainedOn=TRAINED_ON, goal='WER 0% (100% accuracy) is the goal; the numbers below are what was measured',
                   data=dict(bn=dict(source='OpenSLR 53 subset (HF santhi99/bengali_data_openslr53; no speaker ids, its test may share voices) + OpenSLR 37 bn_bd (HF santhi99/bengali_data_from_openslr37bn_bd; Bangladesh Bengali, test only) + Google FLEURS bn_in train (CC BY 4.0, training only, test sentences removed)', license='CC BY-SA 4.0 (OpenSLR), CC BY 4.0 (FLEURS)',
                                     train=count('bn', 'train'), val=count('bn', 'val'), test=count('bn', 'test'), test2_bn_bd=count('bn', 'test2')),
                             en=dict(source='OpenSLR 83 UK and Ireland English (HF ylacombe/english_dialects): Midlands female and male, Northern female, split by speaker', license='CC BY-SA 4.0',
                                     train=count('en', 'train'), val=count('en', 'val'), test=count('en', 'test'))),
                   split='English by speaker; Bangla OpenSLR 53 by its published random split (voices may repeat), Bangladesh bn_bd never trained on; checkpoints chosen on validation only',
                   normalisation='NFC, lower case (English), punctuation and danda removed, spaces collapsed',
                   scores=s, training=train_logs), open(OUT, 'w'), ensure_ascii=False, indent=1)
    log('wrote', OUT)

if __name__ == '__main__':
    cmd = sys.argv[1] if len(sys.argv) > 1 else 'prep'
    if cmd == 'prep': prep()
    elif cmd == 'fetch': fetch()
    elif cmd == 'baseline':
        for m in sys.argv[2:] or ['openai/whisper-large-v3-turbo']:
            try: evaluate(m, m.split('/')[-1], n_test=int(os.environ.get('VOICE_N', 100)))
            except Exception as e: log('FAILED', m, str(e)[:300]); save_score(f"{m.split('/')[-1]}|error", str(e)[:300])
            if os.environ.get('DELETE_AFTER'):   # cloud disk: drop each downloaded model once scored
                import shutil; from huggingface_hub import constants
                shutil.rmtree(pathlib.Path(constants.HF_HUB_CACHE) / ('models--' + m.replace('/', '--')), ignore_errors=True)
    elif cmd == 'train':
        lang = sys.argv[2]; steps = int(sys.argv[3]) if len(sys.argv) > 3 else 2000
        train(lang, steps=steps); evaluate(str(MODELS / f'whisper-small-{lang}'), f'whisper-small-finetuned-{lang}', langs=(lang,))
    elif cmd == 'results': results()
