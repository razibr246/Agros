"""Rice leaf diseases from Bangladeshi field photos, for the crop doctor's rice crops (Boro, Aman, Aus).
Data (both CC BY 4.0, downloaded from the Hugging Face copies made by Project AgML):
  DS  Dhan-Shomadhan (Hossain et al. 2021, Mendeley Data doi:10.17632/znsxdctwtt.1): 1,106 photos of Bangladeshi local
      rice; class names with typos in the source are merged (Browon Spot -> brown_spot, Rice Turgro -> tungro, ...).
  BD  Rice Leaf Disease BD (Masud et al. 2026, Zenodo doi:10.5281/zenodo.21140529): 773 field photos, Aman 2025,
      iPhone 12 Pro, six classes including healthy.
Features: DINOv2-base, frozen (self-supervised on LVD-142M; never saw these photos), CLS + mean patch, averaged with the
mirror image. Classifier: logistic regression, C chosen by inner cross-validation on training photos only.
Two honest tests:
  1. pooled: 5-fold cross-validation over both sets, near-duplicates (cosine > 0.95) kept in one fold;
  2. new place and year: train on DS only, test on the BD photos of the classes both sets share (brown_spot,
     leaf_blast, leaf_scald), so the test photos come from other fields, another camera and another season.
"Answer only when sure": the confidence cut-off is chosen inside the training folds (the lowest cut-off whose inner
accuracy reaches 95%), then applied once to the test fold; photos below it go to the officer.
Writes src/data/models/colab/rice_results.json. Run after the datasets are in .cache/datasets/rice:
  .cache/venv-train/bin/python notebooks/local/run_rice.py"""
import io, json, os, pathlib, time, datetime, platform
import numpy as np
import pandas as pd
from PIL import Image

ROOT = pathlib.Path(os.environ.get('AGROS_ROOT') or pathlib.Path(__file__).resolve().parents[2])   # AGROS_ROOT on Kaggle
DS_DIR = ROOT / '.cache' / 'datasets' / 'rice'
OUT = ROOT / 'src' / 'data' / 'models' / 'colab' / 'rice_results.json'
CACHE = ROOT / '.cache' / 'rice'; CACHE.mkdir(parents=True, exist_ok=True)
MODEL = 'facebook/dinov2-base'
t0 = time.time(); log = lambda *a: print(f'[{time.time() - t0:6.0f}s]', *a, flush=True)

MERGE = {'brown spot': 'brown_spot', 'browon spot': 'brown_spot', 'leaf scaled': 'leaf_scald', 'leaf_scald': 'leaf_scald',
         'rice blast': 'leaf_blast', 'leaf_blast': 'leaf_blast', 'rice tungro': 'tungro', 'rice turgro': 'tungro',
         'shath blight': 'sheath_blight', 'sheath blight': 'sheath_blight', 'bacterial_leaf_blight': 'bacterial_leaf_blight',
         'brown_spot': 'brown_spot', 'healthy': 'healthy', 'narrow_brown_spot': 'narrow_brown_spot'}

def load(name, tag):
    files = sorted((DS_DIR / name).rglob('*.parquet'))
    rows = []
    for f in files:
        df = pd.read_parquet(f)
        rows += [(r['image']['bytes'], int(r['label']), tag) for _, r in df.iterrows()]
    return rows

def names_of(name):
    """Class names in label order, from the dataset card's YAML header."""
    head = (DS_DIR / name / 'README.md').read_text().split('---')[1]
    out = []
    for line in head.split('names:')[1].splitlines()[1:]:
        line = line.strip()
        if not line.startswith("'"): break
        out.append(line.split(':', 1)[1].strip())
    return out

def features(images):
    import torch
    from torchvision import transforms as T
    from transformers import AutoModel
    import os
    dev = torch.device('cuda' if torch.cuda.is_available() else 'cpu' if os.environ.get('RICE_CPU') or not torch.backends.mps.is_available() else 'mps')   # cloud GPU, else the Mac's (CPU when it is busy)
    norm = T.Normalize([0.485, 0.456, 0.406], [0.229, 0.224, 0.225])
    tfs = [T.Compose([T.Resize(256), T.CenterCrop(224), T.ToTensor(), norm]),
           T.Compose([T.Resize(256), T.CenterCrop(224), T.RandomHorizontalFlip(1.0), T.ToTensor(), norm])]
    m = AutoModel.from_pretrained(MODEL).eval().to(dev); out = []
    with torch.no_grad():
        for i in range(0, len(images), 16):
            ims = [Image.open(io.BytesIO(b)).convert('RGB') for b in images[i:i + 16]]; v = 0
            for tf in tfs:
                h = m(pixel_values=torch.stack([tf(im) for im in ims]).to(dev)).last_hidden_state
                v = v + torch.cat([h[:, 0], h[:, 1:].mean(1)], 1).float().cpu().numpy()
            out.append(v / len(tfs))
            if i % 320 == 0: log('features', i, '/', len(images))
    return np.concatenate(out)

def wilson(k, n, z=1.96):
    if not n: return [None, None]
    p = k / n; d = 1 + z * z / n; c = (p + z * z / (2 * n)) / d; h = z * np.sqrt(p * (1 - p) / n + z * z / (4 * n * n)) / d
    return [round(float(c - h), 3), round(float(c + h), 3)]

# The share a model must get right on what it answers. 0.95 is the app's bar (src/engine/answerGate.js); AGROS_TARGET=0.97
# runs the stricter 97% check: the cut-off rises, so the model answers fewer photos and sends more to an officer.
TARGET = float(__import__('os').environ.get('AGROS_TARGET') or 0.95)
# cut-offs tried, lowest first; the steps above 0.98 only matter when no lower cut-off reaches the target
CUT_GRID = [round(float(t), 2) for t in __import__('numpy').arange(0.30, 0.99, 0.01)] + [0.99, 0.995, 0.998, 0.999]

def fit(Xtr, ytr, Cs=(0.01, 0.03, 0.1, 0.3, 1.0), target=None, groups=None):
    """C by 3-fold inner CV (balanced accuracy); the confidence cut-off from the same inner predictions.
    `groups` (near-duplicate group ids) keeps copies of one photo in the same inner fold; without it, a set full of
    near-duplicates looks almost perfect inside and the cut-off comes out far too low."""
    target = TARGET if target is None else target
    from sklearn.linear_model import LogisticRegression
    from sklearn.preprocessing import StandardScaler
    from sklearn.metrics import balanced_accuracy_score
    inner = (np.asarray(groups) // 5) % 3 if groups is not None else np.arange(len(ytr)) % 3; best = None
    for C in Cs:
        prob = np.zeros((len(ytr), len(np.unique(ytr)))); classes = np.unique(ytr)
        for k in range(3):
            tr, te = inner != k, inner == k
            sc = StandardScaler().fit(Xtr[tr]); lr = LogisticRegression(C=C, max_iter=4000, class_weight='balanced').fit(sc.transform(Xtr[tr]), ytr[tr])
            p = np.zeros((te.sum(), len(classes))); p[:, np.searchsorted(classes, lr.classes_)] = lr.predict_proba(sc.transform(Xtr[te])); prob[te] = p
        b = balanced_accuracy_score(ytr, classes[prob.argmax(1)])
        if best is None or b > best[1]: best = (C, b, prob, classes)
    C, _, prob, classes = best
    conf, right = prob.max(1), classes[prob.argmax(1)] == ytr
    cut = None
    for t in sorted(set(CUT_GRID)):
        keep = conf >= t
        if keep.sum() >= 20 and right[keep].mean() >= target: cut = float(t); break
    sc = StandardScaler().fit(Xtr)
    return sc, LogisticRegression(C=C, max_iter=4000, class_weight='balanced').fit(sc.transform(Xtr), ytr), C, cut

def report(y, pred, conf, cuts, names):
    from sklearn.metrics import balanced_accuracy_score
    right = pred == y; out = dict(n=int(len(y)), correct=int(right.sum()), accuracy=round(float(right.mean()), 3), ci=wilson(int(right.sum()), len(y)),
                                  balancedAccuracy=round(float(balanced_accuracy_score(y, pred)), 3))
    keep = np.array([c >= (k if k is not None else 2) for c, k in zip(conf, cuts)])
    # exact counts kept beside the rounded share, so the 95% rule (src/engine/answerGate.js) never decides on rounding.
    # noCutoffFolds counts entries of `cuts` with no cut-off: folds here, but PHOTOS when the caller passes one cut-off
    # per photo (run_crops.py does), e.g. okra's 577 = photos in folds where no cut-off reached the bar.
    out['whenSure'] = dict(answered=int(keep.sum()), correct=int(right[keep].sum()), share=round(float(keep.mean()), 3),
                           accuracy=round(float(right[keep].mean()), 3) if keep.any() else None,
                           ci=wilson(int(right[keep].sum()), int(keep.sum())), cutoffs=sorted({c for c in cuts if c is not None}),
                           noCutoffFolds=int(sum(c is None for c in cuts)))
    out['perClass'] = {names[c]: dict(n=int((y == c).sum()), recall=round(float(right[y == c].mean()), 3)) for c in np.unique(y)}
    return out

if __name__ == '__main__':
    sets = {'DS': 'Dhan-Shomadhan_rice_leaf_disease_classification', 'BD': 'rice_leaf_disease_classification_bd'}
    imgs, labels, src = [], [], []
    for tag, name in sets.items():
        nm = names_of(name)
        for b, l, t in load(name, tag):
            imgs.append(b); labels.append(MERGE[nm[l].lower()]); src.append(t)
    classes = sorted(set(labels)); y = np.array([classes.index(l) for l in labels]); src = np.array(src)
    log('photos', len(y), {c: int((y == i).sum()) for i, c in enumerate(classes)})
    cache = CACHE / f'emb_{MODEL.replace("/", "_")}_{len(y)}.npy'
    X = np.load(cache) if cache.exists() else features(imgs)
    np.save(cache, X)

    # near-duplicate groups, then 5 folds
    Z = X / np.linalg.norm(X, axis=1, keepdims=True); S = Z @ Z.T; par = np.arange(len(Z))
    def find(i):
        while par[i] != i: par[i] = par[par[i]]; i = par[i]
        return i
    for i, j in zip(*np.where(np.triu(S, 1) > 0.95)): par[find(i)] = find(j)
    roots = np.array([find(i) for i in range(len(Z))]); groups = np.unique(roots)
    perm = {r: k for k, r in enumerate(np.random.default_rng(5).permutation(groups))}
    fold = np.array([perm[r] % 5 for r in roots])
    log('near-duplicates joined', len(Z) - len(groups))

    pred, conf, cuts, Cs = np.zeros(len(y), int), np.zeros(len(y)), [None] * len(y), []
    for k in range(5):
        tr, te = fold != k, fold == k
        sc, lr, C, cut = fit(X[tr], y[tr]); Cs.append(C)
        p = lr.predict_proba(sc.transform(X[te])); pred[te] = lr.classes_[p.argmax(1)]; conf[te] = p.max(1)
        for i in np.where(te)[0]: cuts[i] = cut
        log(f'fold {k}: C={C} cut-off={cut}')
    pooled = report(y, pred, conf, cuts, classes); pooled['C'] = Cs
    log('pooled', {k: v for k, v in pooled.items() if k != 'perClass'})

    shared = [classes.index(c) for c in ('brown_spot', 'leaf_blast', 'leaf_scald')]
    tr = (src == 'DS') & np.isin(y, shared); te = (src == 'BD') & np.isin(y, shared)
    sc, lr, C, cut = fit(X[tr], y[tr]); p = lr.predict_proba(sc.transform(X[te]))
    transfer = report(y[te], lr.classes_[p.argmax(1)], p.max(1), [cut] * int(te.sum()), classes); transfer['C'] = C
    log('new place and year', {k: v for k, v in transfer.items() if k != 'perClass'})

    json.dump(dict(status='MODEL', generated=datetime.datetime.utcnow().isoformat(timespec='seconds') + 'Z',
                   ran_on=__import__('os').environ.get('AGROS_RAN_ON') or (('kaggle T4' if __import__('torch').cuda.is_available() else 'kaggle CPU') if os.environ.get('KAGGLE_KERNEL_RUN_TYPE') else f'local {platform.machine()}'), backbone=MODEL, classes=classes,
                   data=dict(DS=dict(name='Dhan-Shomadhan (Bangladeshi local rice)', license='CC BY 4.0', doi='10.17632/znsxdctwtt.1', photos=int((src == 'DS').sum())),
                             BD=dict(name='Rice Leaf Disease BD (Aman 2025 field photos)', license='CC BY 4.0', doi='10.5281/zenodo.21140529', photos=int((src == 'BD').sum()))),
                   duplicatesGrouped=int(len(Z) - len(groups)),
                   pooledCv=pooled, newPlaceAndYear=dict(trainedOn='DS', testedOn='BD', classes=[classes[c] for c in shared], **transfer),
                   note='Answer-when-sure cut-offs were chosen inside training photos only; photos below the cut-off go to the officer.'),
              open(OUT, 'w'), indent=1)
    log('wrote', OUT)
