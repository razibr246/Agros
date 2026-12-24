"""A few labelled photos of each crop for scripts/eval/bot_crop_eval.mjs, from the field sets the crop models never trained on
(FIELD in notebooks/local/run_doctor_crops.py), Wikimedia Commons (the 41 photos of doctor_web_eval.json) and, for lentil,
where no outside set exists, its training set (marked "seen"). File by file, into .cache/bot_eval/<crop>/<label>/ (never committed).
  /Library/Frameworks/Python.framework/Versions/3.14/bin/python3 scripts/eval/fetch_bot_photos.py [perClass]     needs the kaggle package and login"""
import concurrent.futures as cf, json, pathlib, random, sys, time, urllib.parse, urllib.request
ROOT = pathlib.Path(__file__).resolve().parents[2]
OUT = ROOT / '.cache/bot_eval'
N = int(sys.argv[1]) if len(sys.argv) > 1 else 3
UA = {'user-agent': 'AgrosEval/1.0 (crop doctor evaluation; non-commercial)'}
KAGGLE = {  # crop -> (set, {folder word: label}, text the path must hold)
 'aman': [('jonathanrjpereira/rice-disease', {'brownspot': 'brown_spot', 'leafblast': 'blast', 'hispa': 'hispa', 'healthy': 'healthy', 'bacterial': 'bacterial_blight', 'blast': 'blast'}, '')],
 'wheat': [('olyadgetch/wheat-leaf-dataset', {'healthy': 'healthy', 'septoria': 'septoria', 'stripe_rust': 'yellow_rust'}, '')],
 'maize': [('nelsonkiptanui/maize-leaf-disease-tanzania-planthead', {'msv': 'maize_streak_virus', 'setotu': 'leaf_blight', 'healthy': 'healthy'}, '')],
 'chili': [('abdulrosyidkun/chili-leaf-disease-ponorogo-east-java', {'curly': 'leaf_curl', 'health': 'healthy', 'leaf_spot': 'leaf_spot', 'yellow': 'yellowish'}, '')],
 'eggplant': [('soysob/preprocessed-dataset', {'cercospora': 'leaf_spot', 'healthy': 'healthy', 'insect': 'insect_pest', 'mosaic': 'mosaic_virus', 'wilt': 'wilt'}, '/test/')],
 'banana': [('rayhanarlistya/banana-leaf-disease-dataset-v4', {'cordana': 'cordana', 'healthy': 'healthy', 'panama': 'panama_wilt', 'sigatoka': 'sigatoka'}, '')],
 'mango': [('shuvokumarbasak4004/the-mango-leaf-disease-classification-dataset', {'anthracnose': 'anthracnose', 'healthy': 'healthy'}, '/test/')],
}
HF = {'potato': ('InriaXagriscienceFM/potato_field_leaves_with_disease_symptom_classification', {'alt': 'fungal', 'mil': 'late_blight', 'vir': 'viral'}, ''),
      'lentil': ('Project-AgML/lentil_disease_classification', {'rust': 'lentil_rust', 'ascochyta': 'ascochyta_blight', 'powdery': 'powdery_mildew', 'healthy': 'healthy', 'normal': 'healthy'}, 'seen')}
rows = []
def save(crop, label, name, data, source, seen=False):
    d = OUT / crop / label; d.mkdir(parents=True, exist_ok=True); p = d / name.replace('/', '_')[-60:]
    p.write_bytes(data); rows.append(dict(crop=crop, label=label, file=str(p.relative_to(OUT)), source=source, **({'seen': True} if seen else {})))
def get(url):
    for i in range(5):
        try: return urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=60).read()
        except Exception as e:
            if i == 4: raise
            time.sleep(4 * (i + 1))

def sort(names, words, need):
    by = {}
    for n in names:
        folder = '/'.join(n.split('/')[:-1]).lower()
        if not n.lower().endswith(('.jpg', '.jpeg', '.png')) or need not in f'/{folder}/' or any(w in n.lower() for w in ('bright', 'rotat', 'flip', 'aug', 'noise')): continue
        label = next((l for w, l in words.items() if w in folder.split('/')[-1]), None)
        if label: by.setdefault(label, []).append(n)
    return by

def kaggle(crop, slug, words, need):
    from kaggle.api.kaggle_api_extended import KaggleApi
    api = KaggleApi(); api.authenticate(); names, token = [], None
    for _ in range(60):
        for wait in (0, 30, 45):  # Kaggle refuses more than about 60 listings a minute
            time.sleep(wait)
            try: r = api.dataset_list_files(slug, page_token=token, page_size=200); break
            except Exception as e:
                if '429' not in str(e) or wait == 45: raise
        names += [f.name for f in r.files]; token = r.next_page_token
        by = sort(names, words, need)
        if not token or (len(by) == len(set(words.values())) and min(map(len, by.values())) >= 8 * N): break
    print(crop, len(names), {k: len(v) for k, v in by.items()}, flush=True)
    for label, l in by.items():
        for n in random.Random(26).sample(sorted(l), min(N, len(l))):
            t = OUT / '_tmp' / crop / label; t.mkdir(parents=True, exist_ok=True)
            base = urllib.parse.unquote(n.split('/')[-1])
            find = lambda: next((x for x in t.rglob('*') if x.is_file() and urllib.parse.unquote(x.name).startswith(base)), None)  # kaggle keeps the set's folders, and may zip
            try: find() or api.dataset_download_file(slug, n, path=str(t), quiet=True)
            except Exception as e: print('missed', n, str(e)[:80]); continue
            f = find()
            if not f: continue
            data = f.read_bytes()
            if data[:2] == b'PK':
                import io, zipfile; z = zipfile.ZipFile(io.BytesIO(data)); data = z.read(z.namelist()[0])
            save(crop, label, base, data, f'kaggle {slug}')

def hf(crop, slug, words, seen):
    q = urllib.parse.quote(slug, safe=''); info = json.loads(get(f'https://datasets-server.huggingface.co/info?dataset={q}'))['dataset_info']
    cfg, i = next(iter(info.items())); split, s = next(iter(i['splits'].items()))
    col = next(k for k, v in i['features'].items() if v.get('_type') == 'ClassLabel'); names = i['features'][col]['names']; img = next(k for k, v in i['features'].items() if v.get('_type') == 'Image')
    print(crop, names, s['num_examples'], flush=True); left = {}
    for k, off in enumerate(random.Random(26).sample(range(s['num_examples']), min(60, s['num_examples']))):
        r = json.loads(get(f'https://datasets-server.huggingface.co/rows?dataset={q}&config={urllib.parse.quote(cfg)}&split={split}&offset={off}&length=1'))['rows'][0]['row']
        label = next((l for w, l in words.items() if w in names[r[col]].lower()), None)
        if not label or left.get(label, 0) >= N: continue
        left[label] = left.get(label, 0) + 1; save(crop, label, f'{off}.jpg', get(r[img]['src']), f'huggingface {slug}', bool(seen))
        if len(left) == len(set(words.values())) and min(left.values()) >= N: break

def commons():
    todo = {}
    for r in json.load(open(ROOT / 'src/data/models/doctor_web_eval.json'))['rows']:
        if r['crop'] != 'tomato' and len(todo.setdefault((r['crop'], r['label']), [])) < N: todo[(r['crop'], r['label'])].append(r['title'])
    for (crop, label), titles in todo.items():
        for t in titles:
            try: save(crop, label, t[5:], get('https://commons.wikimedia.org/wiki/Special:FilePath/' + urllib.parse.quote(t[5:]) + '?width=1024'), 'Wikimedia Commons'); time.sleep(1.2)
            except Exception as e: print('missed', t, str(e)[:60])
def safe(f, *a):
    try: f(*a)
    except Exception as e: print('FAILED', a[:2], type(e).__name__, str(e)[:160], flush=True)
with cf.ThreadPoolExecutor(8) as ex:
    ex.submit(lambda: [safe(kaggle, c, *a) for c, l in KAGGLE.items() for a in l])
    for c, a in HF.items(): ex.submit(safe, hf, c, *a)
    ex.submit(safe, commons)
OUT.mkdir(parents=True, exist_ok=True); (OUT / 'photos.json').write_text(json.dumps(sorted(rows, key=lambda r: r['file']), indent=1, ensure_ascii=False))
from collections import Counter; print(len(rows), dict(Counter(r['crop'] for r in rows)))
