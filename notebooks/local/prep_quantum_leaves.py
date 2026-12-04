"""Small, fixed inputs for the quantum evaluation (scripts/check/quantum_eval.mjs): every tomato leaf photo as an
8x8 grey image plus six colour features. Healthy vs diseased. Train: PlantVillage (lab photos), a fixed random
subset; test: every PlantDoc field photo (its train and test splits; none is trained on). Writes .cache/quantum/leaves.json (not committed: it is derived data).
Run: .cache/venv-train/bin/python notebooks/local/prep_quantum_leaves.py"""
import json, random, pathlib
import numpy as np
from PIL import Image

ROOT = pathlib.Path(__file__).resolve().parents[2]
DS = ROOT / '.cache' / 'datasets'
OUT = ROOT / '.cache' / 'quantum'; OUT.mkdir(parents=True, exist_ok=True)
random.seed(7)

def feats(path):
    im = Image.open(path).convert('RGB').resize((64, 64))
    a = np.asarray(im, dtype=np.float32) / 255.0
    r, g, b = a[..., 0], a[..., 1], a[..., 2]
    grey = np.asarray(im.convert('L').resize((8, 8)), dtype=np.float32) / 255.0
    exg = 2 * g - r - b                                   # excess green
    yellow = ((r > 0.45) & (g > 0.4) & (b < 0.35) & (np.abs(r - g) < 0.15)).mean()
    brown = ((r > g) & (g > b) & (r < 0.7) & (r - b > 0.12)).mean()
    colour = [float(r.mean()), float(g.mean()), float(b.mean()), float(exg.mean()), float(yellow), float(brown)]
    return [round(float(x), 4) for x in grey.flatten()], [round(x, 4) for x in colour]

def healthy_pv(name): return name.lower().endswith('healthy')
def healthy_pd(name): return name.strip().lower() == 'tomato leaf'

rows = {'train': [], 'test': []}
pv = DS / 'plantvillage' / 'raw' / 'color'
for d in sorted(pv.iterdir()):
    if not d.is_dir() or not d.name.lower().startswith('tomato'): continue
    files = sorted(p for p in d.iterdir() if p.suffix.lower() in ('.jpg', '.jpeg', '.png'))
    random.shuffle(files)
    take = 400 if healthy_pv(d.name) else 60       # ~400 healthy vs ~540 diseased over 9 disease folders
    for p in files[:take]:
        g, c = feats(p); rows['train'].append({'y': 0 if healthy_pv(d.name) else 1, 'grey': g, 'colour': c, 'cls': d.name})
# Nothing below is trained on, so both PlantDoc splits are unseen field photos.
for d in sorted([*(DS / 'plantdoc' / 'train').iterdir(), *(DS / 'plantdoc' / 'test').iterdir()]):
    if not d.is_dir(): continue
    for p in sorted(d.iterdir()):
        try: g, c = feats(p)
        except Exception: continue
        rows['test'].append({'y': 0 if healthy_pd(d.name) else 1, 'grey': g, 'colour': c, 'cls': d.name})
json.dump({'source': 'PlantVillage (train, lab photos) / PlantDoc train+test splits (field photos, unseen), tomato only',
           'label': '0 healthy, 1 diseased', **rows}, open(OUT / 'leaves.json', 'w'))
for k, v in rows.items(): print(k, len(v), 'diseased share', round(sum(r['y'] for r in v) / len(v), 3))
