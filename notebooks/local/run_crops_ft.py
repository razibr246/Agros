"""Fine-tunes ConvNeXt-Tiny end to end on the crops whose frozen-feature model (run_crops.py) did not reach 95% when
sure, using run_rice_ft.py's training (same augmentations, epochs, held-back tenth for the epoch and the cut-off) and
run_crops.py's near-duplicate groups and 5 folds, so both models are scored on identical splits. Also scores the
average of the two models' probabilities (the frozen DINOv2 model is refitted inside each fold), the ensemble, with
its cut-off chosen on the same held-back tenth. Nothing here sees a test fold before scoring.
Writes src/data/models/colab/crop_ft_results.json.
Run (GPU): python notebooks/local/run_crops_ft.py papaya guava ashgourd malabar"""
import json, os, sys, datetime, platform, pathlib
import numpy as np

sys.path.insert(0, str(pathlib.Path(__file__).parent))
import run_rice as rr
import run_crops as rc
import run_rice_ft as ft

# a stricter run (AGROS_TARGET=0.97) writes its own file, so the 95% results stay as measured
OUT = rr.ROOT / 'src' / 'data' / 'models' / 'colab' / ('crop_ft_results.json' if ft.TARGET == 0.95 else f'crop_ft_results_{round(ft.TARGET * 100)}.json')


def groups_folds(X):
    Z = X / np.linalg.norm(X, axis=1, keepdims=True); S = Z @ Z.T; par = np.arange(len(Z))
    def find(i):
        while par[i] != i: par[i] = par[par[i]]; i = par[i]
        return i
    for i, j in zip(*np.where(np.triu(S, 1) > 0.95)): par[find(i)] = find(j)
    roots = np.array([find(i) for i in range(len(Z))]); groups = np.unique(roots)
    perm = {r: k for k, r in enumerate(np.random.default_rng(5).permutation(groups))}   # identical to run_crops.score
    return roots, np.array([perm[r] % 5 for r in roots])


def cut_on(p, y, target=None):
    target = ft.TARGET if target is None else target
    conf, right = p.max(1), p.argmax(1) == y
    for t in [*np.arange(0.30, 0.995, 0.005), 0.995, 0.998, 0.999]:
        keep = conf >= t
        if keep.sum() >= 15 and right[keep].mean() >= target: return round(float(t), 3)
    return None


if __name__ == '__main__':
    res = json.loads(OUT.read_text())['crops'] if OUT.exists() else {}
    for key in sys.argv[1:]:
        repo, bn, en, note, doi = rc.CROPS[key]
        d = rc.fetch(repo); cls = rc.names(d)
        # rc.rows yields (photos, labels) a batch at a time; a set shipped as a zip is read through its index, as in
        # run_crops.py
        idx = None if any(p for p in d.rglob('*.parquet') if 'augment' not in str(p).lower()) else rc.zip_index(d, cls)[0]
        imgs, labels = [], []
        for bs, ls in rc.rows(d, idx=idx): imgs += bs; labels += ls
        y = np.array(labels)
        cache = rc.CACHE / f'{key}_{len(y)}.npy'   # the frozen features run_crops.py saved, if any
        bad_f = cache.with_suffix('.bad.npy')
        if cache.exists():
            X = np.load(cache); bad = np.load(bad_f).tolist() if bad_f.exists() else []
        else:
            X = rc.features(imgs); bad = list(rc.features.bad); np.save(cache, X); np.save(bad_f, np.array(bad, int))
        if bad:   # unreadable photos leave the photos, the labels and the features, as in run_crops.py
            keep = np.ones(len(y), bool); keep[bad] = False
            X, y = X[keep], y[keep]; imgs = [b for b, k in zip(imgs, keep) if k]
            print(f'[{key}] {len(bad)} unreadable photos left out', flush=True)
        roots, fold = groups_folds(X)
        n = len(y); ncls = len(cls)
        pred = {m: np.zeros(n, int) for m in ('finetuned', 'ensemble')}
        conf = {m: np.zeros(n) for m in pred}; cuts = {m: [None] * n for m in pred}; eps = []
        for k in range(5):
            tr, te = fold != k, fold == k
            # the fine-tuned model, with its held-back tenth (the same split run_rice_ft makes for seed k)
            p_ft, c_ft, cut_ft, ep = ft.train_eval(imgs, y, tr, te, roots, ncls, seed=k)
            eps.append(ep)
            # rebuild that held-back tenth to choose the ensemble's cut-off without touching the test fold
            rng = np.random.default_rng(k); g = np.unique(roots[tr]); held = set(rng.choice(g, max(1, len(g) // 10), replace=False))
            va = np.array([i for i in np.where(tr)[0] if roots[i] in held]); fit = np.array([i for i in np.where(tr)[0] if roots[i] not in held])
            sc, lr, C, _ = rr.fit(X[fit], y[fit])
            def lr_proba(idx):
                q = np.zeros((len(idx), ncls)); q[:, lr.classes_] = lr.predict_proba(sc.transform(X[idx])); return q
            P_te_ft = ft.LAST_PROBS['test']; P_va_ft = ft.LAST_PROBS['held']
            P_te = (P_te_ft + lr_proba(np.where(te)[0])) / 2; P_va = (P_va_ft + lr_proba(va)) / 2
            cut_en = cut_on(P_va, y[va])
            for i, idx in enumerate(np.where(te)[0]):
                pred['finetuned'][idx], conf['finetuned'][idx], cuts['finetuned'][idx] = p_ft[i], c_ft[i], cut_ft
                pred['ensemble'][idx], conf['ensemble'][idx], cuts['ensemble'][idx] = P_te[i].argmax(), P_te[i].max(), cut_en
            print(f'[{key}] fold {k}: fine-tuned {float((p_ft == y[te]).mean()):.3f}, ensemble {float((P_te.argmax(1) == y[te]).mean()):.3f}, cut-offs {cut_ft} / {cut_en}', flush=True)
        out = {m: rr.report(y, pred[m], conf[m], cuts[m], cls) for m in pred}
        res[key] = dict(bn=bn, en=en, dataset=f'Project-AgML/{repo}', license='CC BY 4.0', photos=int(n), classes=cls, bestEpochs=eps, **out)
        print(key, {m: (out[m]['accuracy'], out[m]['whenSure']['accuracy'], out[m]['whenSure']['share']) for m in out}, flush=True)
        if os.environ.get('DELETE_AFTER'):
            import shutil; shutil.rmtree(d, ignore_errors=True)
        json.dump(dict(status='MODEL', generated=datetime.datetime.now(datetime.UTC).isoformat(timespec='seconds'),
                       ran_on=__import__('os').environ.get('AGROS_RAN_ON') or (('kaggle T4' if __import__('torch').cuda.is_available() else 'kaggle CPU') if os.environ.get('KAGGLE_KERNEL_RUN_TYPE') else f'local {platform.machine()}'),
                       model='ConvNeXt-Tiny (ImageNet) fine-tuned end to end; ensemble = mean of its probabilities and the frozen DINOv2-base logistic model',
                       settings=dict(epochs=ft.EPOCHS, batch=ft.BATCH, lr=ft.LR, size=ft.SIZE, target=ft.TARGET),
                       splits='same near-duplicate groups and 5 folds as run_crops.py; epoch and cut-offs chosen on a held-back tenth of each training fold',
                       crops=res), open(OUT, 'w'), indent=1, ensure_ascii=False)
        # AGROS_COPY_TO (Kaggle: /kaggle/working): copy after every crop, so a job stopped at the time limit keeps
        # what it finished
        if os.environ.get('AGROS_COPY_TO'):
            import shutil; shutil.copy(OUT, os.environ['AGROS_COPY_TO'])
    print('wrote', OUT)
