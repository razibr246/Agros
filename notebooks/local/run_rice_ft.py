"""Rice leaf diseases, fine-tuned end to end (the step up from notebooks/local/run_rice.py, which only fits a linear
model on frozen DINOv2 features). Same photos (Dhan-Shomadhan + Rice Leaf Disease BD, CC BY 4.0), same near-duplicate
groups and the same 5 grouped folds, so the two are scored on identical splits.
Model: ConvNeXt-Tiny (ImageNet weights, torchvision), all layers trained, 224 px, random crops, flips, colour jitter,
AdamW, cosine schedule, label smoothing; 12 epochs per fold. A tenth of each training fold (by group) is held back to
pick the epoch and the "answer only when sure" cut-off (the lowest whose accuracy there reaches 95%), so the test fold
is touched once. The cross-source test (train on DS, test on BD, shared classes) is run the same way.
Writes src/data/models/colab/rice_ft_results.json.
Run: .cache/venv-train/bin/python notebooks/local/run_rice_ft.py   (after run_rice.py, which caches the features)"""
import io, json, pathlib, time, datetime, platform, sys
import numpy as np
from PIL import Image

sys.path.insert(0, str(pathlib.Path(__file__).parent))
import run_rice as rr

ROOT = rr.ROOT; OUT = ROOT / 'src' / 'data' / 'models' / 'colab' / 'rice_ft_results.json'
EPOCHS, BATCH, LR, SIZE = 12, 24, 3e-4, 224
TARGET = float(__import__('os').environ.get('AGROS_TARGET') or 0.95)   # 0.97 for the stricter check (see run_rice.TARGET)
t0 = time.time(); log = lambda *a: print(f'[{time.time() - t0:6.0f}s]', *a, flush=True)
LAST_PROBS = {}   # the last train_eval's probabilities: 'held' (held-back tenth, best epoch) and 'test' (run_crops_ft.py uses them)

def data():
    sets = {'DS': 'Dhan-Shomadhan_rice_leaf_disease_classification', 'BD': 'rice_leaf_disease_classification_bd'}
    imgs, labels, src = [], [], []
    for tag, name in sets.items():
        nm = rr.names_of(name)
        for b, l, t in rr.load(name, tag): imgs.append(b); labels.append(rr.MERGE[nm[l].lower()]); src.append(t)
    classes = sorted(set(labels))
    return imgs, np.array([classes.index(l) for l in labels]), np.array(src), classes

def groups_folds(n):
    X = np.load(next(rr.CACHE.glob(f'emb_*_{n}.npy')))
    Z = X / np.linalg.norm(X, axis=1, keepdims=True); S = Z @ Z.T; par = np.arange(len(Z))
    def find(i):
        while par[i] != i: par[i] = par[par[i]]; i = par[i]
        return i
    for i, j in zip(*np.where(np.triu(S, 1) > 0.95)): par[find(i)] = find(j)
    roots = np.array([find(i) for i in range(len(Z))]); groups = np.unique(roots)
    perm = {r: k for k, r in enumerate(np.random.default_rng(5).permutation(groups))}   # identical to run_rice.py
    return roots, np.array([perm[r] % 5 for r in roots])

def train_eval(imgs, y, tr, te, roots, ncls, seed=0):
    import torch, torch.nn as nn
    from torchvision import models, transforms as T
    dev = torch.device('cuda' if torch.cuda.is_available() else 'mps' if torch.backends.mps.is_available() else 'cpu'); torch.manual_seed(seed)
    rng = np.random.default_rng(seed)
    g = np.unique(roots[tr]); held = set(rng.choice(g, max(1, len(g) // 10), replace=False))
    va = np.array([i for i in np.where(tr)[0] if roots[i] in held]); fit = np.array([i for i in np.where(tr)[0] if roots[i] not in held])
    norm = T.Normalize([0.485, 0.456, 0.406], [0.229, 0.224, 0.225])
    aug = T.Compose([T.RandomResizedCrop(SIZE, scale=(0.5, 1.0)), T.RandomHorizontalFlip(), T.RandomVerticalFlip(),
                     T.ColorJitter(0.3, 0.3, 0.3, 0.03), T.ToTensor(), norm])
    plain = T.Compose([T.Resize(256), T.CenterCrop(SIZE), T.ToTensor(), norm])
    pil = {}
    def im(i):
        if i not in pil: pil[i] = Image.open(io.BytesIO(imgs[i])).convert('RGB').resize((288, 288))
        return pil[i]
    m = models.convnext_tiny(weights=models.ConvNeXt_Tiny_Weights.IMAGENET1K_V1)
    m.classifier[2] = nn.Linear(m.classifier[2].in_features, ncls); m = m.to(dev)
    opt = torch.optim.AdamW(m.parameters(), lr=LR, weight_decay=0.05)
    steps = EPOCHS * int(np.ceil(len(fit) / BATCH)); sched = torch.optim.lr_scheduler.OneCycleLR(opt, LR, total_steps=steps, pct_start=0.1)
    w = torch.tensor(len(fit) / (ncls * np.maximum(1, np.bincount(y[fit], minlength=ncls))), dtype=torch.float32, device=dev)
    lossf = nn.CrossEntropyLoss(weight=w, label_smoothing=0.1)
    def predict(idx):
        m.eval(); out = []
        with torch.no_grad():
            for k in range(0, len(idx), 48):
                b = idx[k:k + 48]
                x = torch.stack([plain(im(i)) for i in b]).to(dev)
                p = (m(x).softmax(1) + m(torch.flip(x, [3])).softmax(1)) / 2   # photo and its mirror
                out.append(p.cpu().numpy())
        return np.concatenate(out)
    best = None
    for ep in range(EPOCHS):
        m.train(); order = rng.permutation(fit)
        for k in range(0, len(order), BATCH):
            b = order[k:k + BATCH]
            x = torch.stack([aug(im(i)) for i in b]).to(dev); t = torch.tensor(y[b], device=dev)
            loss = lossf(m(x), t); opt.zero_grad(); loss.backward(); opt.step(); sched.step()
        pv = predict(va); acc = float((pv.argmax(1) == y[va]).mean())
        if best is None or acc >= best[0]: best = (acc, ep, {k: v.detach().clone() for k, v in m.state_dict().items()}, pv)
        log(f'  epoch {ep + 1}/{EPOCHS} loss {loss.item():.3f} held-back {acc:.3f}')
        if dev.type == 'mps': torch.mps.empty_cache()
    m.load_state_dict(best[2]); pv = best[3]
    conf, right = pv.max(1), pv.argmax(1) == y[va]; cut = None
    for t in [*np.arange(0.30, 0.995, 0.005), 0.995, 0.998, 0.999]:
        keep = conf >= t
        if keep.sum() >= 15 and right[keep].mean() >= TARGET: cut = round(float(t), 3); break
    p = predict(np.where(te)[0])
    LAST_PROBS.update(held=pv, test=p)
    return p.argmax(1), p.max(1), cut, best[1] + 1

if __name__ == '__main__':
    imgs, y, src, classes = data()
    roots, fold = groups_folds(len(y))
    log('photos', len(y), 'classes', classes)
    pred, conf, cuts, eps = np.zeros(len(y), int), np.zeros(len(y)), [None] * len(y), []
    for k in range(5):
        tr, te = fold != k, fold == k
        p, c, cut, ep = train_eval(imgs, y, tr, te, roots, len(classes), seed=k)
        pred[te], conf[te] = p, c; eps.append(ep)
        for i in np.where(te)[0]: cuts[i] = cut
        log(f'fold {k}: test {float((p == y[te]).mean()):.3f}, epoch {ep}, cut-off {cut}')
    pooled = rr.report(y, pred, conf, cuts, classes); pooled['bestEpochs'] = eps
    log('pooled', {k: v for k, v in pooled.items() if k != 'perClass'})

    shared = [classes.index(c) for c in ('brown_spot', 'leaf_blast', 'leaf_scald')]
    keep = np.isin(y, shared); idx = np.where(keep)[0]
    remap = {c: i for i, c in enumerate(shared)}; y2 = np.array([remap.get(v, -1) for v in y])
    tr = keep & (src == 'DS'); te = keep & (src == 'BD')
    p, c, cut, ep = train_eval(imgs, np.where(y2 < 0, 0, y2), tr, te, roots, 3, seed=9)
    transfer = rr.report(y2[te], p, c, [cut] * int(te.sum()), [classes[s] for s in shared]); transfer['bestEpoch'] = ep
    log('new place and year', {k: v for k, v in transfer.items() if k != 'perClass'})

    json.dump(dict(status='MODEL', generated=datetime.datetime.now(datetime.UTC).isoformat(timespec='seconds'),
                   ran_on=__import__('os').environ.get('AGROS_RAN_ON') or (('kaggle T4' if __import__('torch').cuda.is_available() else 'kaggle CPU') if __import__('os').environ.get('KAGGLE_KERNEL_RUN_TYPE') else f'local {platform.machine()}'), model='ConvNeXt-Tiny (ImageNet), fine-tuned end to end',
                   settings=dict(epochs=EPOCHS, batch=BATCH, lr=LR, size=SIZE, target=TARGET), classes=classes,
                   splits='same near-duplicate groups and folds as run_rice.py; epoch and cut-off chosen on a held-back tenth of each training fold',
                   pooledCv=pooled, newPlaceAndYear=dict(trainedOn='DS', testedOn='BD', classes=[classes[s] for s in shared], **transfer)),
              open(OUT, 'w'), indent=1)
    log('wrote', OUT)
