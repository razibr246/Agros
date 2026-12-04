# Local run of Part 1 of notebooks/agros_colab_training.ipynb (harvest years), same code as the notebook, on this
# machine instead of Colab. The notebook's Keras 1D-CNN/GRU cell is ported to PyTorch (same layers and settings).
# Run: .cache/venv-train/bin/python notebooks/local/run_harvest.py  -> src/data/models/colab/harvest_colab_results.json
import os, sys, json, pathlib, datetime, platform
sys.stdout.reconfigure(line_buffering=True)
ROOT = pathlib.Path(__file__).resolve().parents[2]
DATA = ROOT / 'notebooks' / 'data'
OUT = ROOT / 'src' / 'data' / 'models' / 'colab'
def display(x): print(x.to_string())
import numpy as np, pandas as pd
df = pd.read_csv(DATA / 'harvest_table.csv')
CLASSES = ['bad', 'average', 'good']
y = df['label'].map({c: i for i, c in enumerate(CLASSES)}).to_numpy()
years = df['year'].to_numpy()
FEAT = ['rain', 'heavyDays', 'dryRun', 'tmaxMean', 'hotDays', 'coldNights', 'rhMean', 'sradMean']
VARS = ['prec', 'tmax', 'tmin', 'rh', 'srad']
SEQ = [f'm{k}_{v}' for k in range(1, 13) for v in VARS]
season = pd.get_dummies(df['season'], prefix='season').astype(float)
crop = pd.get_dummies(df['crop'], prefix='crop').astype(float)
FEATURE_SETS = {
    'crop + season only (no weather)': pd.concat([season, crop], axis=1),  # the floor: what knowing the crop alone gives
    'weather + season (as in the app)': pd.concat([df[FEAT], season], axis=1),
    '+ crop + 12-month weather': pd.concat([df[FEAT], season, crop, df[SEQ]], axis=1),
}
print(f'{len(df)} crop-years, {df.crop.nunique()} crops, {df.year.min()}–{df.year.max()}, {df.year.nunique()} years')
print(df['label'].value_counts().to_string())

import warnings; warnings.filterwarnings('ignore')
from sklearn.model_selection import LeaveOneGroupOut, StratifiedKFold, cross_val_predict
from sklearn.pipeline import make_pipeline
from sklearn.impute import SimpleImputer
from sklearn.preprocessing import StandardScaler
from sklearn.metrics import accuracy_score, f1_score, recall_score, balanced_accuracy_score, confusion_matrix
from sklearn.dummy import DummyClassifier
from sklearn.linear_model import LogisticRegression
from sklearn.neighbors import KNeighborsClassifier
from sklearn.svm import SVC
from sklearn.ensemble import RandomForestClassifier, ExtraTreesClassifier, HistGradientBoostingClassifier
from sklearn.neural_network import MLPClassifier
from xgboost import XGBClassifier
from lightgbm import LGBMClassifier
from sklearn.naive_bayes import GaussianNB
from sklearn.linear_model import RidgeClassifier
from sklearn.ensemble import AdaBoostClassifier, VotingClassifier, StackingClassifier

SEED = 7
LOYO = LeaveOneGroupOut()

def score(yt, pred):
    return dict(accuracy=accuracy_score(yt, pred), macroF1=f1_score(yt, pred, average='macro'),
                balancedAcc=balanced_accuracy_score(yt, pred),
                badRecall=recall_score(yt, pred, labels=[0], average=None)[0])

def pipe(m):  # imputing and scaling are fitted inside each training fold only
    return make_pipeline(SimpleImputer(strategy='mean'), StandardScaler(), m)

# Settings are fixed in advance, not tuned on these scores (tuning on the test years would flatter them).
MODELS = {
    'base rate (always the commonest)': DummyClassifier(strategy='most_frequent'),
    'logistic regression': LogisticRegression(C=0.5, class_weight='balanced', max_iter=3000),
    'kNN (k=15)': KNeighborsClassifier(15),
    'SVM (RBF)': SVC(C=1.0, class_weight='balanced'),
    'random forest': RandomForestClassifier(500, min_samples_leaf=5, class_weight='balanced', random_state=SEED, n_jobs=-1),
    'extra trees': ExtraTreesClassifier(500, min_samples_leaf=5, class_weight='balanced', random_state=SEED, n_jobs=-1),
    'hist. gradient boosting': HistGradientBoostingClassifier(max_depth=3, learning_rate=0.05, max_iter=200, class_weight='balanced', random_state=SEED),
    'XGBoost': XGBClassifier(n_estimators=300, max_depth=3, learning_rate=0.05, subsample=0.8, colsample_bytree=0.8, random_state=SEED, n_jobs=-1, eval_metric='mlogloss'),
    'LightGBM': LGBMClassifier(n_estimators=300, num_leaves=7, learning_rate=0.05, subsample=0.8, subsample_freq=1, colsample_bytree=0.8, class_weight='balanced', random_state=SEED, verbose=-1),
    'MLP (small neural net)': MLPClassifier((32, 16), alpha=1e-2, max_iter=2000, early_stopping=True, random_state=SEED),
    # Five more (local run only), settings fixed in advance like the ten above:
    'Gaussian naive Bayes': GaussianNB(),
    'ridge classifier': RidgeClassifier(alpha=1.0, class_weight='balanced'),
    'AdaBoost': AdaBoostClassifier(n_estimators=200, learning_rate=0.5, random_state=SEED),
    'soft-voting ensemble (LR + RF + LightGBM)': VotingClassifier([
        ('lr', LogisticRegression(C=0.5, class_weight='balanced', max_iter=3000)),
        ('rf', RandomForestClassifier(300, min_samples_leaf=5, class_weight='balanced', random_state=SEED, n_jobs=-1)),
        ('lgbm', LGBMClassifier(n_estimators=300, num_leaves=7, learning_rate=0.05, class_weight='balanced', random_state=SEED, verbose=-1))], voting='soft'),
    'stacking (LR + RF + LightGBM -> LR)': StackingClassifier([
        ('lr', LogisticRegression(C=0.5, class_weight='balanced', max_iter=3000)),
        ('rf', RandomForestClassifier(300, min_samples_leaf=5, class_weight='balanced', random_state=SEED, n_jobs=-1)),
        ('lgbm', LGBMClassifier(n_estimators=300, num_leaves=7, learning_rate=0.05, class_weight='balanced', random_state=SEED, verbose=-1))],
        final_estimator=LogisticRegression(max_iter=3000), cv=5),
}
rows, PRED = [], {}
for fs, X in FEATURE_SETS.items():
    for name, m in MODELS.items():
        p = cross_val_predict(pipe(m), X.to_numpy(dtype=float), y, groups=years, cv=LOYO)
        PRED[(fs, name)] = p
        rows.append(dict(features=fs, model=name, **score(y, p)))
        r = rows[-1]
        print(f"{fs[:26]:26s} | {name:32s} acc {r['accuracy']:.3f}  macro-F1 {r['macroF1']:.3f}  bad years caught {r['badRecall']:.3f}")

# 3 · Deep learning, PyTorch port of the notebook's Keras cell (same architecture, early stopping on a random 15%).
import torch, torch.nn as nn
torch.manual_seed(SEED)
seq = df[SEQ].to_numpy(dtype='float32').reshape(-1, 12, len(VARS))
static = pd.concat([season, crop], axis=1).to_numpy(dtype='float32')
class Net(nn.Module):
    def __init__(self, kind):
        super().__init__(); self.kind = kind
        if kind == '1D-CNN': self.body = nn.Sequential(nn.Conv1d(len(VARS), 16, 3, padding=1), nn.ReLU(), nn.Conv1d(16, 16, 3, padding=1), nn.ReLU())
        else: self.body = nn.GRU(len(VARS), 16, batch_first=True)
        self.head = nn.Sequential(nn.Linear(16 + static.shape[1], 16), nn.ReLU(), nn.Dropout(0.3), nn.Linear(16, 3))
    def forward(self, s, t):
        h = self.body(s.transpose(1, 2)).mean(2) if self.kind == '1D-CNN' else self.body(s)[1][0]
        return self.head(torch.cat([h, t], 1))
def fit_predict(kind, Xs, Xt, yy, Ts, Tt, cw):
    rng = np.random.default_rng(SEED); idx = rng.permutation(len(yy)); nv = max(1, int(0.15 * len(yy)))
    va, tr = idx[:nv], idx[nv:]
    m = Net(kind); opt = torch.optim.Adam(m.parameters(), 1e-3, weight_decay=1e-3)
    lossf = nn.CrossEntropyLoss(weight=torch.tensor(cw, dtype=torch.float32))
    T = lambda a: torch.tensor(a)
    best, state, bad = 1e9, None, 0
    for ep in range(80):
        m.train()
        for b in np.array_split(rng.permutation(tr), max(1, len(tr) // 32)):
            opt.zero_grad(); l = lossf(m(T(Xs[b]), T(Ts[b])), T(yy[b]).long()); l.backward(); opt.step()
        m.eval()
        with torch.no_grad(): v = lossf(m(T(Xs[va]), T(Ts[va])), T(yy[va]).long()).item()
        if v < best - 1e-4: best, state, bad = v, {k: x.clone() for k, x in m.state_dict().items()}, 0
        else:
            bad += 1
            if bad >= 10: break
    m.load_state_dict(state); m.eval()
    with torch.no_grad(): return m(T(Xt), T(Tt)).argmax(1).numpy()
def loyo_dl(kind):
    pred = np.zeros(len(y), dtype=int)
    for tr, te in LOYO.split(seq, y, years):
        mu, sd = np.nanmean(seq[tr], axis=0), np.nanstd(seq[tr], axis=0) + 1e-6
        norm = lambda a: np.nan_to_num((a - mu) / sd).astype('float32')
        cw = len(tr) / (3 * np.bincount(y[tr], minlength=3).clip(1))
        pred[te] = fit_predict(kind, norm(seq[tr]), norm(seq[te]), y[tr], static[tr], static[te], cw)
    return pred
for kind in ['1D-CNN', 'GRU']:
    p = loyo_dl(kind)
    fs = 'DL: 12-month weather + season + crop'
    PRED[(fs, kind)] = p
    rows.append(dict(features=fs, model=kind, **score(y, p)))
    r = rows[-1]
    print(f"{kind:8s} acc {r['accuracy']:.3f}  macro-F1 {r['macroF1']:.3f}  bad years caught {r['badRecall']:.3f}")

res = pd.DataFrame(rows).sort_values('macroF1', ascending=False).reset_index(drop=True)
display(res.round(3))
best = res.iloc[0]
print(f"\nBest by macro-F1: {best.model} ({best.features}) - accuracy {best.accuracy:.1%}, bad years caught {best.badRecall:.1%}")
base = res[res.model.str.startswith('base rate')].accuracy.max()
print(f"Always saying 'average' is right {base:.1%} of the time, so accuracy alone flatters; macro-F1 and bad-year recall are the fair scores.")
print('Confusion matrix of the best (rows = truth bad/average/good):')
print(confusion_matrix(y, PRED[(best.features, best.model)]))

# (a) Luck: shuffle the labels within each crop and score the same model again, five times.
X_best = FEATURE_SETS.get(best.features, FEATURE_SETS['+ crop + 12-month weather']).to_numpy(dtype=float)
m_best = MODELS.get(best.model, MODELS['logistic regression'])
rng = np.random.default_rng(SEED); luck = []
for _ in range(5):
    ys = y.copy()
    for c in df.crop.unique():
        ix = np.where(df.crop == c)[0]; ys[ix] = rng.permutation(ys[ix])
    luck.append(score(ys, cross_val_predict(pipe(m_best), X_best, ys, groups=years, cv=LOYO))['macroF1'])
print(f"\n(a) Same model on labels shuffled within each crop: macro-F1 {np.mean(luck):.3f} ± {np.std(luck):.3f}. That is what crop base rates plus luck give; the real score must clear it.")

# (b) A leaky split (random 5-fold, years mixed between train and test). Shown only to see the inflation. Do not report it.
leak = score(y, cross_val_predict(pipe(m_best), X_best, y, cv=StratifiedKFold(5, shuffle=True, random_state=SEED)))
gap = leak['accuracy'] - best.accuracy
print(f"(b) Leaky random split: accuracy {leak['accuracy']:.1%} vs {best.accuracy:.1%} held out by year"
      + (f" - {gap:.1%} higher, which is how much a wrong test flatters." if gap > 0.005 else " - no inflation here, but only the by-year test is safe to report."))
floor = res[res.features.str.startswith('crop + season only')].macroF1.max()
print(f"(c) Crop identity alone reaches macro-F1 {floor:.3f}; the best model {best.macroF1:.3f}. The weather adds {best.macroF1 - floor:+.3f}.")
print(f"    Picking the best of {len(res)} runs on the same test also flatters it a little; treat a lead of under ~0.02 as a tie.")
print(f"\nTarget asked for: 97%. Measured held-out accuracy: {best.accuracy:.1%}. National yields swing on seed, fertiliser, pests, prices and policy too, which the weather does not show.")

harvest_out = dict(
    status='REAL', generated=datetime.datetime.utcnow().isoformat(timespec='seconds') + 'Z',
    data=dict(rows=int(len(df)), crops=int(df.crop.nunique()), years=[int(df.year.min()), int(df.year.max())],
              source='FAOSTAT Production_Crops_Livestock (Bangladesh) + NASA POWER, notebooks/data/harvest_table.csv'),
    method='Leave one whole year out; settings fixed in advance; scaling and imputing fitted on each training fold.',
    results=res.round(4).to_dict('records'), best=dict(model=best.model, features=best.features),
    luck_macroF1=dict(mean=float(np.mean(luck)), sd=float(np.std(luck))), crop_only_macroF1=float(floor), leaky_split_not_for_report=leak,
    ran_on=f'local {platform.machine()} ({platform.platform()}), notebook code; deep-learning cell ported to PyTorch',
)
json.dump(harvest_out, open(OUT / 'harvest_colab_results.json', 'w'), indent=1, default=float)
print('saved', OUT / 'harvest_colab_results.json')
