"""Deep features for the quantum evaluation (scripts/check/quantum_eval.mjs, part 2): healthy vs diseased tomato leaves
in FIELD photos. Every PlantDoc tomato photo (train and test splits, 731) goes through DINOv2-small (self-supervised on
LVD-142M; it never saw PlantDoc or PlantVillage), frozen, averaged over the photo and its mirror image.
Scoring: 5-fold cross-validation over all 731 field photos. Near-duplicate photos (cosine > 0.95 on these features;
PlantDoc has some) are kept in the same fold, so no leaf is in both training and test. In every fold the scaler and the
PCA to 8 numbers (one per qubit) are fitted on that fold's training photos only.
Lab photos (PlantVillage) are left out: in a first look they lowered field balanced accuracy (0.82 against 0.89).
Also writes the classical ceiling: logistic regression on all 768 numbers, its C chosen by inner cross-validation.
Writes .cache/quantum/deep.json (derived data, not committed).
Run: .cache/venv-train/bin/python notebooks/local/prep_quantum_deep.py"""
import json, pathlib, time
import numpy as np, torch
from PIL import Image
from torchvision import transforms as T
from sklearn.decomposition import PCA
from sklearn.linear_model import LogisticRegression
from sklearn.preprocessing import StandardScaler
from sklearn.metrics import balanced_accuracy_score, roc_auc_score, accuracy_score

ROOT = pathlib.Path(__file__).resolve().parents[2]
DS = ROOT / '.cache' / 'datasets'
OUT = ROOT / '.cache' / 'quantum'; OUT.mkdir(parents=True, exist_ok=True)
DEV = torch.device('mps' if torch.backends.mps.is_available() else 'cpu')
MODEL, K, DIMS = 'facebook/dinov2-small', 5, 8
t0 = time.time(); log = lambda *a: print(f'[{time.time() - t0:5.0f}s]', *a, flush=True)

items = []
for split in ('train', 'test'):
    for d in sorted((DS / 'plantdoc' / split).iterdir()):
        if d.is_dir() and d.name.lower().startswith('tomato'):
            items += [(p, 0 if d.name.strip().lower() == 'tomato leaf' else 1, split, d.name)
                      for p in sorted(d.iterdir()) if p.suffix.lower() in ('.jpg', '.jpeg', '.png')]
y = np.array([t[1] for t in items])
log('PlantDoc tomato photos', len(items), 'healthy', int((y == 0).sum()))

norm = T.Normalize([0.485, 0.456, 0.406], [0.229, 0.224, 0.225])
tfs = [T.Compose([T.Resize(256), T.CenterCrop(224), T.ToTensor(), norm]),
       T.Compose([T.Resize(256), T.CenterCrop(224), T.RandomHorizontalFlip(1.0), T.ToTensor(), norm])]
cache = OUT / f'emb_{MODEL.replace("/", "_")}_{len(items)}.npy'
if cache.exists(): X = np.load(cache)
else:
    from transformers import AutoModel
    m = AutoModel.from_pretrained(MODEL).eval().to(DEV); out = []
    with torch.no_grad():
        for i in range(0, len(items), 32):
            ims = [Image.open(p).convert('RGB') for p, *_ in items[i:i + 32]]; v = 0
            for tf in tfs:
                h = m(pixel_values=torch.stack([tf(im) for im in ims]).to(DEV)).last_hidden_state
                v = v + torch.cat([h[:, 0], h[:, 1:].mean(1)], 1).float().cpu().numpy()   # CLS + mean patch
            out.append(v / len(tfs))
    X = np.concatenate(out); np.save(cache, X)
log('features', X.shape)

# Near-duplicate groups (union-find on cosine > 0.95), then groups dealt into 5 folds at random.
Z = X / np.linalg.norm(X, axis=1, keepdims=True); S = Z @ Z.T; par = np.arange(len(Z))
def find(i):
    while par[i] != i: par[i] = par[par[i]]; i = par[i]
    return i
for i, j in zip(*np.where(np.triu(S, 1) > 0.95)): par[find(i)] = find(j)
roots = np.array([find(i) for i in range(len(Z))]); groups = np.unique(roots)
perm = {r: k for k, r in enumerate(np.random.default_rng(3).permutation(groups))}
fold = np.array([perm[r] % K for r in roots])
log('near-duplicate photos joined to a group', len(Z) - len(groups))

def fit_logistic(Xtr, ytr, Cs=(0.003, 0.01, 0.03, 0.1, 0.3)):
    """C by 3-fold inner CV on the training photos (balanced accuracy), then refit."""
    inner = np.arange(len(ytr)) % 3; best = None
    for C in Cs:
        b = []
        for k in range(3):
            sc = StandardScaler().fit(Xtr[inner != k])
            lr = LogisticRegression(C=C, max_iter=5000, class_weight='balanced').fit(sc.transform(Xtr[inner != k]), ytr[inner != k])
            b.append(balanced_accuracy_score(ytr[inner == k], lr.predict(sc.transform(Xtr[inner == k]))))
        if best is None or np.mean(b) > best[1]: best = (C, np.mean(b))
    sc = StandardScaler().fit(Xtr)
    return sc, LogisticRegression(C=best[0], max_iter=5000, class_weight='balanced').fit(sc.transform(Xtr), ytr), best[0]

folds, pred, chosen = [], np.zeros(len(y)), []
for k in range(K):
    tr, te = fold != k, fold == k
    sc, lr, C = fit_logistic(X[tr], y[tr]); chosen.append(C)
    pred[te] = lr.predict_proba(sc.transform(X[te]))[:, 1]
    pca = PCA(DIMS, random_state=0).fit(sc.transform(X[tr]))
    ztr, zte = pca.transform(sc.transform(X[tr])), pca.transform(sc.transform(X[te]))
    sd = ztr.std(0)                      # each component scaled to unit spread on the training photos
    r = lambda a: [[round(float(v), 4) for v in row] for row in a / sd]
    folds.append(dict(test=np.where(te)[0].tolist(), train=np.where(tr)[0].tolist(), ztrain=r(ztr), ztest=r(zte),
                      pcaVariance=round(float(pca.explained_variance_ratio_.sum()), 3)))
ceiling = dict(accuracy=round(float(accuracy_score(y, pred > 0.5)), 3), balancedAccuracy=round(float(balanced_accuracy_score(y, pred > 0.5)), 3),
               auc=round(float(roc_auc_score(y, pred)), 3), C=chosen, features=int(X.shape[1]))
log('classical ceiling (all 768 numbers, logistic):', ceiling)
json.dump(dict(source='PlantDoc tomato photos (train+test splits, field), DINOv2-small frozen features, grouped 5-fold CV',
               backbone=MODEL, label='0 healthy, 1 diseased', y=y.tolist(), split=[t[2] for t in items],
               dims=DIMS, duplicatesGrouped=int(len(Z) - len(groups)), folds=folds, ceilingLogistic=ceiling),
          open(OUT / 'deep.json', 'w'))
log('wrote', OUT / 'deep.json')
