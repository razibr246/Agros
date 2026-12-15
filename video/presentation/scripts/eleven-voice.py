"""Builds public/voice/<id>.wav and src/timing.json from the ElevenLabs narration in assets/eleven/.

Each scene has <id>.mp3 (George, British English, eleven_multilingual_v2) and either <id>.words.json (word timings
returned by ElevenLabs) or an entry in manual-captions.json (sentence start/end read from those timings).
The 'more' scene is followed by Chakra's answer in Bangla (chakra-bn.mp3, voice Ahasan, eleven_v3).
Run: python3 scripts/eleven-voice.py
"""
import json, re, subprocess, pathlib

ROOT = pathlib.Path(__file__).resolve().parents[1]
E = ROOT / 'assets' / 'eleven'
OUT = ROOT / 'public' / 'voice'
GAP_BN = 0.5  # seconds between the English narration and Chakra's Bangla answer
SPEED = {'pitch': 1.18}  # the 180-second pitch is spoken a little faster (atempo keeps the voice's pitch)

sc = json.load(open(ROOT / 'src' / 'script.json'))
scenes = sc['scenes'] if isinstance(sc, dict) else sc
manual = json.load(open(E / 'manual-captions.json'))


def dur(p):
    return float(subprocess.check_output(['ffprobe', '-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', str(p)]))


def sentences(text):
    return [s for s in re.split(r'(?<=[.?!])\s+', text.strip()) if s]


def captions_from_words(words, text):
    sents, caps, cur = sentences(text), [], []
    for w in words:
        if w.get('type') != 'word':
            continue
        cur.append(w)
        if re.search(r'[.?!]["\']?$', w['text']):
            caps.append((cur[0]['start'], cur[-1]['end'])); cur = []
    if cur:
        caps.append((cur[0]['start'], cur[-1]['end']))
    if len(caps) != len(sents):
        raise SystemExit(f'sentence count differs: {len(caps)} vs {len(sents)} in {text[:40]}')
    return [dict(start=round(a, 3), end=round(b, 3), text=s) for (a, b), s in zip(caps, sents)]


timing = {}
OUT.mkdir(parents=True, exist_ok=True)
for s in scenes:
    sid, mp3 = s['id'], E / f"{s['id']}.mp3"
    wf = E / f'{sid}.words.json'
    cut = None
    if wf.exists():
        words = json.load(open(wf))
        if s.get('trim'):   # keep only the sentences in the scene's text; cut the audio after the last one
            n = len(sentences(s['text'])); seen = 0
            for k, w in enumerate(words):
                if w.get('type') == 'word' and re.search(r'[.?!]["\']?$', w['text']):
                    seen += 1
                    if seen == n: words = words[:k + 1]; cut = w['end'] + 0.15; break
        caps = captions_from_words(words, s['text'])
    else:
        sents = sentences(s['text'])
        caps = [dict(start=a, end=b, text=t) for (a, b), t in zip(manual[sid], sents)]
    wav = OUT / f'{sid}.wav'
    sp = SPEED.get(s.get('set', 'long'), 1.0)
    caps = [dict(c, start=round(c['start'] / sp, 3), end=round(c['end'] / sp, 3)) for c in caps]
    trim = ['-t', str(cut)] if cut else []
    tempo = f'atempo={sp},' if sp != 1.0 else ''
    if sid == 'more' or s.get('appendBn'):
        en = (cut or dur(mp3)) / sp
        subprocess.run(['ffmpeg', '-loglevel', 'error', '-y', *trim, '-i', str(mp3), '-i', str(E / 'chakra-bn.mp3'), '-filter_complex',
                        f'[0:a]aresample=48000,{tempo}apad=pad_dur={GAP_BN}[a];[1:a]aresample=48000[b];[a][b]concat=n=2:v=0:a=1,pan=mono|c0=c0',
                        '-ar', '48000', '-ac', '1', str(wav)], check=True)
        off = en + GAP_BN
        caps += [dict(start=round(off + a, 3), end=round(off + b, 3), text=t) for a, b, t in manual['chakra-bn']]
    else:
        af = ['-af', tempo.rstrip(',')] if tempo else []
        subprocess.run(['ffmpeg', '-loglevel', 'error', '-y', *trim, '-i', str(mp3), *af, '-ar', '48000', '-ac', '1', str(wav)], check=True)
    timing[sid] = dict(seconds=round(dur(wav), 3), text=s['text'], captions=caps)
    print(f"{sid:11s} {timing[sid]['seconds']:6.1f}s {len(caps)} captions")

json.dump(timing, open(ROOT / 'src' / 'timing.json', 'w'), ensure_ascii=False, indent=1)
for name in ('long', 'pitch'):
    ids = [s['id'] for s in scenes if s.get('set', 'long') == name]
    print('%s narration %.2f min' % (name, sum(timing[i]['seconds'] for i in ids) / 60))
