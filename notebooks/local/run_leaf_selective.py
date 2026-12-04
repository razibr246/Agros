"""Field leaf photos, answered only when sure: how often is the model right on the photos it does answer, and how
many photos does it answer? Tomato leaves from PlantDoc (field photos), DINOv2-small and DINOv2-base features
(frozen, from prep_quantum_deep.py's cache) joined, logistic regression.
  Part 1, healthy vs diseased: grouped 5-fold CV over all 731 photos (near-duplicates in one fold). Inside each
          training fold, C and the confidence threshold are chosen by 3-fold CV: the lowest threshold at which the
          answered photos are >= 95% right, overall and for each class. The test fold is scored once.
  Part 2, which of 8 diseases: trained on PlantDoc's train split, scored once on its untouched test split (69 photos);
          threshold chosen by 5-fold CV on the training photos, needing >= 30 answered photos there.
Target 95% is set before looking at any test photo; the result is reported whether or not it is met.
Writes src/data/models/colab/leaf_selective_results.json.
Run: .cache/venv-train/bin/python notebooks/local/run_leaf_selective.py   (after prep_quantum_deep.py and the
     DINOv2-base cache: .cache/quantum/emb_facebook_dinov2-base_731.npy)"""
import json, pathlib, datetime
import numpy as np
from sklearn.linear_model import LogisticRegression
from sklearn.preprocessing import StandardScaler
from sklearn.metrics import balanced_accuracy_score, roc_auc_score

ROOT = pathlib.Path(__file__).resolve().parents[2]
Q, DS = ROOT / '.cache' / 'quantum', ROOT / '.cache' / 'datasets'
TARGET, BACKBONES = 0.95, ('dinov2-small', 'dinov2-base')

cls, split = [], []
for s in ('train', 'test'):
    for d in sorted((DS / 'plantdoc' / s).iterdir()):
        if d.is_dir() and d.name.lower().startswith('tomato'):
            for p in sorted(d.iterdir()):
                if p.suffix.lower() in ('.jpg', '.jpeg', '.png'): cls.append(d.name); split.append(s)
cls, split = np.array(cls), np.array(split)
y = (np.char.lower(np.char.strip(cls)) != 'tomato leaf').astype(int)
X = np.concatenate([np.load(Q / f'emb_facebook_{b}_{len(cls)}.npy') for b in BACKBONES], 1)

def wilson(k, n, z=1.96):
    if not n: return [None, None]
    p = k / n; d = 1 + z * z / n; c = p + z * z / (2 * n); m = z * np.sqrt(p * (1 - p) / n + z * z / (4 * n * n))
    return [round((c - m) / d, 3), round((c + m) / d, 3)]
def fit(Xa, ya, C):
    sc = StandardScaler().fit(Xa); return sc, LogisticRegression(C=C, max_iter=5000, class_weight='balanced').fit(sc.transform(Xa), ya)

# ---- part 1: healthy vs diseased
Z = np.load(Q / f'emb_facebook_{BACKBONES[0]}_{len(cls)}.npy'); Z = Z / np.linalg.norm(Z, axis=1, keepdims=True)
par = np.arange(len(Z))
def find(i):
    while par[i] != i: par[i] = par[par[i]]; i = par[i]
    return i
for i, j in zip(*np.where(np.triu(Z @ Z.T, 1) > 0.95)): par[find(i)] = find(j)
roots = np.array([find(i) for i in range(len(Z))])
perm = {r: k for k, r in enumerate(np.random.default_rng(3).permutation(np.unique(roots)))}
fold = np.array([perm[r] % 5 for r in roots])
pred, thr, Cs = np.zeros(len(y)), np.zeros(5), []
for k in range(5):
    tr = fold != k; Xtr, ytr = X[tr], y[tr]; inner = np.arange(tr.sum()) % 3; best = None
    for C in (0.001, 0.003, 0.01, 0.03):
        oof = np.zeros(len(ytr))
        for f in range(3):
            sc, m = fit(Xtr[inner != f], ytr[inner != f], C); oof[inner == f] = m.predict_proba(sc.transform(Xtr[inner == f]))[:, 1]
        b = balanced_accuracy_score(ytr, oof > 0.5)
        if best is None or b > best[0]: best = (b, C, oof)
    _, C, oof = best; Cs.append(C)
    conf, ok, t_pick = np.maximum(oof, 1 - oof), (oof > 0.5) == ytr, 0.99
    for t in np.arange(0.5, 0.995, 0.005):
        a = conf >= t
        if a.sum() < 20: break
        per = [ok[a & (ytr == c)].mean() if (a & (ytr == c)).sum() >= 3 else 0 for c in (0, 1)]
        if ok[a].mean() >= TARGET and min(per) >= TARGET: t_pick = t; break
    thr[k] = t_pick
    sc, m = fit(Xtr, ytr, C); pred[~tr] = m.predict_proba(sc.transform(X[~tr]))[:, 1]
conf, ok = np.maximum(pred, 1 - pred), (pred > 0.5) == y
ans = np.zeros(len(y), bool)
for k in range(5): ans[fold == k] = conf[fold == k] >= thr[k]
part1 = dict(
    photos=int(len(y)), healthy=int((y == 0).sum()), duplicatesGrouped=int(len(Z) - len(perm)), C=Cs, thresholds=[round(float(t), 3) for t in thr],
    allPhotos=dict(accuracy=round(float(ok.mean()), 3), balancedAccuracy=round(float(balanced_accuracy_score(y, pred > 0.5)), 3), auc=round(float(roc_auc_score(y, pred)), 3)),
    answeredWhenSure=dict(answeredShare=round(float(ans.mean()), 3), answered=int(ans.sum()), accuracy=round(float(ok[ans].mean()), 3), ci95=wilson(int(ok[ans].sum()), int(ans.sum())),
                          healthyRight=round(float(ok[ans & (y == 0)].mean()), 3), healthyAnswered=int((ans & (y == 0)).sum()), healthyCi95=wilson(int(ok[ans & (y == 0)].sum()), int((ans & (y == 0)).sum())),
                          diseasedRight=round(float(ok[ans & (y == 1)].mean()), 3), diseasedAnswered=int((ans & (y == 1)).sum()),
                          balancedAccuracy=round(float((ok[ans & (y == 0)].mean() + ok[ans & (y == 1)].mean()) / 2), 3)))
print('healthy vs diseased', json.dumps(part1))

# ---- part 2: 8 diseases
tr, te = split == 'train', split == 'test'; Xtr, ytr = X[tr], cls[tr]; inner = np.arange(tr.sum()) % 5; best = None
for C in (0.001, 0.003, 0.01, 0.03):
    oof, classes = None, None
    for f in range(5):
        sc, m = fit(Xtr[inner != f], ytr[inner != f], C); p = m.predict_proba(sc.transform(Xtr[inner == f]))
        if oof is None: oof, classes = np.zeros((len(ytr), p.shape[1])), m.classes_
        oof[inner == f] = p
    acc = (classes[oof.argmax(1)] == ytr).mean()
    if best is None or acc > best[0]: best = (acc, C, oof, classes)
acc, C, oof, classes = best
conf, okk, t_pick = oof.max(1), classes[oof.argmax(1)] == ytr, None
for t in np.arange(0.3, 0.995, 0.005):
    a = conf >= t
    if a.sum() < 30: break
    if okk[a].mean() >= TARGET: t_pick = float(t); break
sc, m = fit(Xtr, ytr, C); P = m.predict_proba(sc.transform(X[te])); okt = m.classes_[P.argmax(1)] == cls[te]
part2 = dict(trainPhotos=int(tr.sum()), testPhotos=int(te.sum()), classes=[str(c) for c in m.classes_], C=C, innerCvAccuracy=round(float(acc), 3),
             allPhotos=dict(accuracy=round(float(okt.mean()), 3), ci95=wilson(int(okt.sum()), int(len(okt)))),
             thresholdFound=t_pick is not None,
             note=None if t_pick is not None else 'No confidence threshold gave 95% right on at least 30 training photos in cross-validation, so there is no honest "sure" setting: more labelled field photos are needed.')
if t_pick is not None:
    a = P.max(1) >= t_pick
    part2['answeredWhenSure'] = dict(threshold=round(t_pick, 3), answered=int(a.sum()), accuracy=round(float(okt[a].mean()), 3) if a.any() else None, ci95=wilson(int(okt[a].sum()), int(a.sum())))
print('8 diseases', json.dumps(part2))
out = ROOT / 'src' / 'data' / 'models' / 'colab' / 'leaf_selective_results.json'
json.dump(dict(status='MODEL', generated=datetime.datetime.utcnow().isoformat(timespec='seconds') + 'Z', target=TARGET,
               features='DINOv2-small + DINOv2-base (frozen), CLS + mean patch, averaged with the mirror image',
               data='PlantDoc tomato photos (field)', healthyVsDiseased=part1, eightDiseases=part2), open(out, 'w'), indent=1)
print('wrote', out)
