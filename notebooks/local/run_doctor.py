# Local run of Part 2 of notebooks/agros_colab_training.ipynb (crop doctor, tomato leaf photos), in PyTorch on this
# machine's GPU (Apple MPS) instead of Keras on Colab. Same data, same split rules, same two runs:
#   A: PlantVillage only (lab photos: one leaf, plain background)
#   B: PlantVillage + PlantDoc training photos (field photos, each shown 5 times as often)
# Both are tested on PlantDoc's own test photos (real fields), which are never used for training or to pick a model;
# validation is on PlantVillage photos only. Two networks, fixed in advance: MobileNetV3-Large (phone-sized, like the
# notebook) and ConvNeXt-Tiny (larger). No setting is tuned on the test photos.
# Spider mites and target spot have no PlantDoc folder, so the field test covers 8 of the 10 classes.
# Data: .cache/datasets/{plantvillage,plantdoc} (sparse git clones, see the notebook's cell 6).
# Run: .cache/venv-train/bin/python notebooks/local/run_doctor.py -> src/data/models/colab/doctor_colab_results.json
#      and public/models/doctor/tomato_doctor.onnx (+ labels.json) for the best field model.
import json, time, pathlib, datetime, platform, sys
import numpy as np, torch, torch.nn as nn
from PIL import Image
from torch.utils.data import Dataset, DataLoader
from torchvision import models, transforms as T
from sklearn.model_selection import train_test_split
from sklearn.metrics import confusion_matrix

ROOT = pathlib.Path(__file__).resolve().parents[2]
DS = ROOT / '.cache' / 'datasets'
OUT = ROOT / 'src' / 'data' / 'models' / 'colab'
EXPORT = ROOT / 'public' / 'models' / 'doctor'
CACHE = ROOT / '.cache' / 'doctor_256'  # photos resized once to 256 px, so each epoch decodes small files
SEED, IMG, BATCH = 7, 224, 64
DEV = torch.device('mps' if torch.backends.mps.is_available() else 'cpu')
torch.manual_seed(SEED); rng = np.random.default_rng(SEED)
t0 = time.time()
log = lambda *a: print(f'[{time.time() - t0:6.0f}s]', *a, flush=True)

TOMATO_PV = ['Tomato___Bacterial_spot', 'Tomato___Early_blight', 'Tomato___Late_blight', 'Tomato___Leaf_Mold',
             'Tomato___Septoria_leaf_spot', 'Tomato___Spider_mites Two-spotted_spider_mite', 'Tomato___Target_Spot',
             'Tomato___Tomato_Yellow_Leaf_Curl_Virus', 'Tomato___Tomato_mosaic_virus', 'Tomato___healthy']
PD_TO_PV = {'Tomato leaf bacterial spot': 'Tomato___Bacterial_spot', 'Tomato Early blight leaf': 'Tomato___Early_blight',
            'Tomato leaf late blight': 'Tomato___Late_blight', 'Tomato mold leaf': 'Tomato___Leaf_Mold',
            'Tomato Septoria leaf spot': 'Tomato___Septoria_leaf_spot', 'Tomato leaf yellow virus': 'Tomato___Tomato_Yellow_Leaf_Curl_Virus',
            'Tomato leaf mosaic virus': 'Tomato___Tomato_mosaic_virus', 'Tomato leaf': 'Tomato___healthy'}
APP_KEY = {'Tomato___Early_blight': 'early_blight', 'Tomato___Late_blight': 'late_blight', 'Tomato___Tomato_Yellow_Leaf_Curl_Virus': 'leaf_curl'}
CLASS_IDX = {c: i for i, c in enumerate(TOMATO_PV)}

def files_of(root, mapping):
    out = []
    for d in sorted(root.iterdir()):
        if d.is_dir() and d.name in mapping:
            out += [(f, CLASS_IDX[mapping[d.name]]) for f in sorted(d.iterdir()) if f.suffix.lower() in ('.jpg', '.jpeg', '.png')]
    return out

def cached(items):
    """Resize each photo once to 256 px on the short side (keeps aspect); unreadable files are dropped and counted."""
    out, bad = [], 0
    for f, l in items:
        dst = CACHE / f.parent.parent.name / f.parent.name / (f.stem + '.jpg')
        if not dst.exists():
            try:
                im = Image.open(f).convert('RGB'); im.thumbnail((10_000, 10_000))
                w, h = im.size; k = 256 / min(w, h); im = im.resize((max(1, round(w * k)), max(1, round(h * k))), Image.BILINEAR)
                dst.parent.mkdir(parents=True, exist_ok=True); im.save(dst, quality=92)
            except Exception:
                bad += 1; continue
        out.append((dst, l))
    return out, bad

pv_all, b1 = cached(files_of(DS / 'plantvillage/raw/color', {c: c for c in TOMATO_PV}))
pd_train, b2 = cached(files_of(DS / 'plantdoc/train', PD_TO_PV))
pd_test, b3 = cached(files_of(DS / 'plantdoc/test', PD_TO_PV))
for name, f in [('PlantVillage', pv_all), ('PlantDoc train', pd_train), ('PlantDoc test', pd_test)]:
    log(f'{name:15s} {len(f):6d} photos', np.bincount([l for _, l in f], minlength=10).tolist())
log('unreadable photos dropped:', b1 + b2 + b3)
assert pv_all and pd_test

labels = [l for _, l in pv_all]
pv_tr, pv_rest = train_test_split(pv_all, test_size=0.2, stratify=labels, random_state=SEED)
pv_va, pv_te = train_test_split(pv_rest, test_size=0.5, stratify=[l for _, l in pv_rest], random_state=SEED)

MEAN, STD = [0.485, 0.456, 0.406], [0.229, 0.224, 0.225]
# Field-style augmentation, as in the notebook: angles, zoom, uneven light.
train_tf = T.Compose([T.RandomResizedCrop(IMG, scale=(0.6, 1.0)), T.RandomHorizontalFlip(), T.RandomVerticalFlip(),
                      T.RandomRotation(27), T.ColorJitter(0.3, 0.3, 0.2), T.ToTensor(), T.Normalize(MEAN, STD)])
test_tf = T.Compose([T.Resize(IMG), T.CenterCrop(IMG), T.ToTensor(), T.Normalize(MEAN, STD)])

class Photos(Dataset):
    def __init__(self, items, tf): self.items, self.tf = items, tf
    def __len__(self): return len(self.items)
    def __getitem__(self, i):
        f, l = self.items[i]
        return self.tf(Image.open(f).convert('RGB')), l
# num_workers=0: on macOS worker processes re-run this script from the top (spawn); the photos are pre-resized
# to 256 px, so loading them in the main process costs little.
loader = lambda items, train: DataLoader(Photos(items, train_tf if train else test_tf), batch_size=BATCH, shuffle=train,
                                        num_workers=0, generator=torch.Generator().manual_seed(SEED))

def make(arch):
    if arch == 'MobileNetV3-Large':
        m = models.mobilenet_v3_large(weights=models.MobileNet_V3_Large_Weights.IMAGENET1K_V2)
        m.classifier[-1] = nn.Linear(m.classifier[-1].in_features, 10)
        head = m.classifier
    else:
        m = models.convnext_tiny(weights=models.ConvNeXt_Tiny_Weights.IMAGENET1K_V1)
        m.classifier[-1] = nn.Linear(m.classifier[-1].in_features, 10)
        head = m.classifier
    return m.to(DEV), head

@torch.no_grad()
def probs(m, items):
    m.eval(); P, Y = [], []
    for x, y in loader(items, False):
        P.append(torch.softmax(m(x.to(DEV)), 1).cpu().numpy()); Y.append(y.numpy())
    return np.concatenate(Y), np.concatenate(P)
def predict(m, items):
    y, pr = probs(m, items); return y, pr.argmax(1)
# Answer only when the top class has at least this probability; otherwise "not sure, ask the officer".
# Cut-offs fixed here before any test photo is scored.
CUTS = [0.5, 0.6, 0.7, 0.8, 0.9]
def selective(y, pr):
    top, p = pr.max(1), pr.argmax(1)
    out = []
    for c in CUTS:
        keep = top >= c; n = int(keep.sum())
        out.append(dict(cut=c, coverage=float(keep.mean()), answered=n, accuracy=float((p[keep] == y[keep]).mean()) if n else None))
    return out

def wilson(k, n, z=1.96):
    p = k / n; d = 1 + z * z / n; c = (p + z * z / (2 * n)) / d; h = z * np.sqrt(p * (1 - p) / n + z * z / (4 * n * n)) / d
    return [float(c - h), float(c + h)]

def evaluate(m, items, name):
    y, pr = probs(m, items); p = pr.argmax(1); k = int((p == y).sum())
    r = dict(accuracy=k / len(y), ci95=wilson(k, len(y)), n=int(len(y)), confusion=confusion_matrix(y, p, labels=range(10)).tolist(),
             selective=selective(y, pr))
    log(f'{name:42s} accuracy {r["accuracy"]:.1%}  (95% CI {r["ci95"][0]:.1%}–{r["ci95"][1]:.1%}, {r["n"]} photos)')
    for x in r['selective']:
        if x['answered']: log(f'    answers when sure ≥ {x["cut"]:.0%}: {x["accuracy"]:.1%} right on the {x["coverage"]:.0%} it answers ({x["answered"]} photos)')
    return r

def train(arch, items, epochs_head=3, epochs_fine=5):
    m, head = make(arch)
    tr, va = loader(items, True), pv_va
    lossf = nn.CrossEntropyLoss(label_smoothing=0.1)
    def run(params, lr, epochs, tag):
        opt = torch.optim.AdamW(params, lr=lr, weight_decay=1e-4)
        sched = torch.optim.lr_scheduler.OneCycleLR(opt, lr, total_steps=epochs * len(tr))
        best, state = -1, None
        for ep in range(epochs):
            m.train()
            for x, y in tr:
                opt.zero_grad(); lossf(m(x.to(DEV)), y.to(DEV)).backward(); opt.step(); sched.step()
            yv, pvv = predict(m, va); acc = float((yv == pvv).mean())
            log(f'  {arch} {tag} epoch {ep + 1}/{epochs}: lab validation {acc:.1%}')
            if acc > best: best, state = acc, {k: v.detach().clone() for k, v in m.state_dict().items()}
        m.load_state_dict(state)
    for p in m.parameters(): p.requires_grad = False
    for p in head.parameters(): p.requires_grad = True
    run(head.parameters(), 1e-3, epochs_head, 'head')
    for p in m.parameters(): p.requires_grad = True
    run(m.parameters(), 1e-4, epochs_fine, 'fine-tune')
    return m

results, models_kept = {}, {}
only = sys.argv[1:] or ['MobileNetV3-Large', 'ConvNeXt-Tiny']
for arch in only:
    for run_name, items in (('A', pv_tr), ('B', pv_tr + pd_train * 5)):
        key = f'{arch} · run {run_name}'
        log('training', key, f'({len(items)} photos)')
        m = train(arch, items)
        results[key] = dict(lab=evaluate(m, pv_te, f'{key} · PlantVillage test (lab)'),
                            field=evaluate(m, pd_test, f'{key} · PlantDoc test (field)'))
        models_kept[key] = m.cpu() if key == 'MobileNetV3-Large · run B' or arch == only[-1] else None
        torch.mps.empty_cache() if DEV.type == 'mps' else None

# The model for the app is fixed in advance, not picked by its field score (that would use the test to choose):
# MobileNetV3-Large run B, phone-sized and trained on the most data. Every run's scores are still reported.
best = 'MobileNetV3-Large · run B' if 'MobileNetV3-Large · run B' in results else list(results)[-1]
TARGET = 0.95
bf = results[best]['field']['accuracy']
top = max(results, key=lambda k: results[k]['field']['accuracy'])
log(f'\nApp model: {best}, field {bf:.1%}. Highest field score of all runs: {top}, {results[top]["field"]["accuracy"]:.1%} '
    '(picked after seeing the test, so read it as optimistic).')
log(f'Target {TARGET:.0%} on field photos: {"met" if results[top]["field"]["accuracy"] >= TARGET else "NOT met"} by any run.')
log('Field accuracy is the number to report; lab accuracy only shows the network learned the lab photos.')

# Results first, then weights, then the ONNX export: a failed export (Dec 2026: onnx was not installed, after 12 hours of
# training) must never lose the measured scores or the trained model.
OUT.mkdir(parents=True, exist_ok=True)
json.dump(dict(status='MODEL', generated=datetime.datetime.utcnow().isoformat(timespec='seconds') + 'Z',
               ran_on=f'local {platform.machine()} ({platform.platform()}), {DEV}', seconds=round(time.time() - t0),
               data=dict(plantvillage=len(pv_all), plantdoc_train=len(pd_train), plantdoc_test=len(pd_test),
                         split='PlantVillage 80/10/10 stratified (several photos of one leaf can leak across it); PlantDoc test untouched'),
               classes=TOMATO_PV, results=results, best=best, target=TARGET,
               note='Validation and model choice on lab photos only; the field test was never used to pick or tune.'),
          open(OUT / 'doctor_colab_results.json', 'w'), indent=1)
log('saved', OUT / 'doctor_colab_results.json')
EXPORT.mkdir(parents=True, exist_ok=True)
for k, mk in models_kept.items():
    if mk is not None: torch.save(mk.state_dict(), EXPORT / f"{k.replace(' · ', '_').replace(' ', '_')}.pt")
try:
    m = models_kept[best].eval()
    torch.onnx.export(m, torch.zeros(1, 3, IMG, IMG), EXPORT / 'tomato_doctor.onnx', input_names=['image'], output_names=['logits'],
                      dynamic_axes={'image': {0: 'n'}, 'logits': {0: 'n'}}, opset_version=17, dynamo=False)
    json.dump(dict(classes=TOMATO_PV, app_key=APP_KEY, size=IMG, mean=MEAN, std=STD, model=best,
                   field_accuracy=bf, field_test='PlantDoc test, 8 of 10 classes'), open(EXPORT / 'labels.json', 'w'), indent=1)
    log('saved', EXPORT / 'tomato_doctor.onnx')
except Exception as e:
    log('ONNX export failed (results and weights are saved):', repr(e)[:200])

