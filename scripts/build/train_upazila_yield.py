#!/usr/bin/env python3
"""Next season's yield for each of the seven upazilas, and how good that forecast is, measured. [REAL data, MODEL]
Data: GDHY per-cell yields 1981-2016 (src/data/harvest/gdhy_upazila.json, scripts/fetch/gdhy.py) and NASA POWER
monthly weather and root-zone soil wetness at each upazila (src/data/climate/power_monthly.json,
scripts/fetch/power-monthly.mjs).
Every forecast of year Y uses only years before Y (walk-forward). Two kinds:
  before the season (no weather of Y): last year, 10-year trend, damped Holt (as engine/yieldForecast.js)
  in the season (weather of Y up to harvest known): damped Holt plus a correction learned from past years'
    weather (ridge, random forest, gradient boosting), pooled over the seven upazilas of one crop.
Weather windows: Nov(Y-1)-Feb(Y), Mar-May(Y), Jun-Oct(Y); in each, rain, mean max and min temperature, sunshine,
humidity and soil wetness, as departures from that upazila's own mean over the training years.
Methods are compared on 1991-2003 and the chosen one is scored once on 2004-2016, which no choice looked at.
Scores: share within +-5%, +-10%, +-20% of the GDHY yield, mean absolute % error, against the baselines.
Soil (SoilGrids pH, organic carbon, texture) does not change from year to year, so it cannot explain a good or bad
year; each upazila's own level and trend already carry it. Writes src/data/models/upazila_yield_model.json.
Run: .cache/venv-train/bin/python scripts/build/train_upazila_yield.py"""
import json, pathlib, datetime
import numpy as np
from sklearn.linear_model import Ridge
from sklearn.ensemble import RandomForestRegressor, GradientBoostingRegressor

ROOT = pathlib.Path(__file__).resolve().parents[2]
Y = json.loads((ROOT / 'src/data/harvest/gdhy_upazila.json').read_text())
W = json.loads((ROOT / 'src/data/climate/power_monthly.json').read_text())['upazilas']
HOLT = dict(alpha=0.7, beta=0.3, phi=0.8)
WINDOWS = {'winter': [(-1, 11), (-1, 12), (0, 1), (0, 2)], 'spring': [(0, 3), (0, 4), (0, 5)], 'monsoon': [(0, m) for m in range(6, 11)]}
VARS = ['PRECTOTCORR', 'T2M_MAX', 'T2M_MIN', 'ALLSKY_SFC_SW_DWN', 'RH2M', 'GWETROOT']
FEATS = [f'{w}_{v}' for w in WINDOWS for v in VARS]
SELECT, TEST = range(1991, 2004), range(2004, 2017)

def holt(vals, alpha, beta, phi):
    l, b = vals[0], (vals[1] - vals[0]) if len(vals) > 1 else 0.0
    for t in vals[1:]:
        l2 = alpha * t + (1 - alpha) * (l + phi * b); b = beta * (l2 - l) + (1 - beta) * phi * b; l = l2
    return l + phi * b

def trend(vals, n=10):
    v = np.array(vals[-n:]); x = np.arange(len(v))
    return float(np.polyval(np.polyfit(x, v, 1), len(v))) if len(v) >= 3 else float(v[-1])

def weather(uz, year):
    m = W[uz]['months']; out = []
    for w, months in WINDOWS.items():
        for v in VARS:
            xs = [m.get(f'{year + dy}{mo:02d}', {}).get(v) for dy, mo in months]
            xs = [x for x in xs if x is not None]
            out.append(float(np.mean(xs)) if xs else np.nan)
    return out

def score(err):
    e = np.abs(np.array(err))
    return dict(n=int(len(e)), within5=int((e <= 0.05).sum()), within10=int((e <= 0.10).sum()), within20=int((e <= 0.20).sum()),
                share10=round(float((e <= 0.10).mean()), 3), share5=round(float((e <= 0.05).mean()), 3), mape=round(float(e.mean() * 100), 2))

MODELS = {
    'ridge': lambda: Ridge(alpha=10.0),
    'forest': lambda: RandomForestRegressor(n_estimators=300, max_depth=4, min_samples_leaf=5, random_state=7),
    'boosting': lambda: GradientBoostingRegressor(n_estimators=150, max_depth=2, learning_rate=0.05, subsample=0.8, random_state=7),
}

result = {}
for crop, cd in Y['crops'].items():
    ups = cd['upazilas']
    # walk-forward: Holt residual (relative) per upazila-year, from years before
    rows = []   # (year, uz, actual, preds dict, holt_rel_resid, weather)
    for uz, s in ups.items():
        ys = {int(k): v for k, v in s['yields'].items()}
        years = sorted(ys)
        for y in years:
            past = [ys[t] for t in years if t < y]
            if len(past) < 8 or y < 1982: continue
            h = holt(past, **HOLT)
            rows.append(dict(year=y, uz=uz, actual=ys[y], last=past[-1], trend=trend(past), holt=h, w=weather(uz, y)))
    preds = {k: [] for k in ('last', 'trend', 'holt', *MODELS)}
    for r in rows:
        for k in ('last', 'trend', 'holt'): r[k + '_err'] = r[k] / r['actual'] - 1
    for y in sorted({r['year'] for r in rows}):
        train = [r for r in rows if r['year'] < y]; now = [r for r in rows if r['year'] == y]
        if len(train) < 40:
            for r in now:
                for k in MODELS: r[k + '_err'] = r['holt_err']
            continue
        # weather as departures from each upazila's own training mean
        mu = {uz: np.nanmean([t['w'] for t in train if t['uz'] == uz], axis=0) for uz in ups}
        X = np.array([np.array(t['w']) - mu[t['uz']] for t in train]); X = np.nan_to_num(X)
        sd = X.std(0) + 1e-9; X /= sd
        target = np.array([t['actual'] / t['holt'] - 1 for t in train])
        Xn = np.nan_to_num(np.array([np.array(r['w']) - mu[r['uz']] for r in now])) / sd
        for k, make in MODELS.items():
            m = make().fit(X, target); corr = m.predict(Xn)
            for r, c in zip(now, corr): r[k + '_err'] = r['holt'] * (1 + c) / r['actual'] - 1
    res = {}
    for k in preds:
        res[k] = dict(select=score([r[k + '_err'] for r in rows if r['year'] in SELECT]))
    inseason = max(MODELS, key=lambda k: (res[k]['select']['share10'], -res[k]['select']['mape']))
    preseason = max(('last', 'trend', 'holt'), key=lambda k: (res[k]['select']['share10'], -res[k]['select']['mape']))
    for k in preds: res[k]['test'] = score([r[k + '_err'] for r in rows if r['year'] in TEST])
    # "sure" rule as in yieldForecast.js: give a single number only when that upazila's last 12 forecasts were all within 10%
    def sure(k):
        kept = []
        for r in rows:
            if r['year'] not in TEST: continue
            hist = [q[k + '_err'] for q in rows if q['uz'] == r['uz'] and q['year'] < r['year']][-12:]
            if len(hist) == 12 and max(abs(e) for e in hist) <= 0.10: kept.append(r[k + '_err'])
        n = sum(1 for r in rows if r['year'] in TEST)
        return dict(**score(kept), shareAnswered=round(len(kept) / n, 3)) if kept else dict(n=0, shareAnswered=0)
    # final models for the app: Holt is a formula; the in-season correction is refit on all years
    mu = {uz: np.nanmean([r['w'] for r in rows if r['uz'] == uz], axis=0).round(4).tolist() for uz in ups}
    X = np.nan_to_num(np.array([np.array(r['w']) - np.array(mu[r['uz']]) for r in rows])); sd = X.std(0) + 1e-9
    ridge = Ridge(alpha=10.0).fit(X / sd, np.array([r['actual'] / r['holt'] - 1 for r in rows]))
    result[crop] = dict(label=cd['label'], upazilas=sorted(ups), rows=len(rows), results=res,
                        chosen=dict(preseason=preseason, inseason=inseason),
                        test=dict(preseason=res[preseason]['test'], inseason=res[inseason]['test'], holtWhenSure=sure('holt'), inseasonWhenSure=sure(inseason)),
                        ridge=dict(features=FEATS, mean=mu, sd=sd.round(5).tolist(), coef=ridge.coef_.round(6).tolist(), intercept=round(float(ridge.intercept_), 6)),
                        last=dict((uz, dict(years=sorted(int(y) for y in s['yields'])[-12:], yields=[s['yields'][y] for y in sorted(s['yields'], key=int)[-12:]])) for uz, s in ups.items()))
    t = result[crop]['test']
    print(crop, 'pre', preseason, t['preseason']['share10'], 'mape', t['preseason']['mape'], '| in', inseason, t['inseason']['share10'], 'mape', t['inseason']['mape'],
          '| holt sure', t['holtWhenSure'].get('share10'), 'on', t['holtWhenSure']['shareAnswered'])

(ROOT / 'src/data/models/upazila_yield_model.json').write_text(json.dumps(dict(
    provenance=dict(status='MODEL', yields=Y['dataset'] + ' (' + Y['license'] + ')', weather='NASA POWER monthly, AG community',
                    trained=datetime.date.today().isoformat(), holt=HOLT, select='1991-2003', test='2004-2016',
                    method='walk-forward: each year forecast from earlier years only; in-season adds a weather correction learned from earlier years',
                    caveat='GDHY cells are about 55 km and scaled to FAO national yields; a single field can differ a lot'),
    crops=result), indent=1))
print('wrote src/data/models/upazila_yield_model.json')
