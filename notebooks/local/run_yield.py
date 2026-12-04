# Next-year national yield forecast for every crop in src/data/harvest/harvest_records.json (FAOSTAT, Bangladesh, 1961-2024).
# Walk-forward: the forecast for year Y uses only years before Y (no peeking). A forecast is a "hit" when it is within
# ±10% of the real yield (fixed before any run). Goal: 95% hits.
# Honest selection: every method is scored on 2001-2012 (validation); the one with the most hits there is chosen, and
# only that one is reported on 2013-2024 (test). All methods' test scores are printed too, labelled as not chosen.
import json, time, datetime, pathlib, sys
import numpy as np
from sklearn.linear_model import Ridge, HuberRegressor
from sklearn.ensemble import GradientBoostingRegressor

sys.stdout.reconfigure(line_buffering=True)
ROOT = pathlib.Path(__file__).resolve().parents[2]
REC = json.load(open(ROOT / 'src/data/harvest/harvest_records.json'))
OUT = ROOT / 'src/data/models/colab/yield_forecast_results.json'
BAND, TARGET = 0.10, 0.95
VAL, TEST = range(2001, 2013), range(2013, 2025)
t0 = time.time()

series = {}
for cid, c in REC['crops'].items():
    ys = {r['year']: r['yieldTHa'] for r in c['records'] if r.get('yieldTHa')}
    series[cid] = ys

def hist(ys, Y, k=None):
    yrs = sorted(y for y in ys if y < Y)
    if k: yrs = yrs[-k:]
    return np.array(yrs, float), np.array([ys[y] for y in yrs], float)

# --- methods: each maps (yields-by-year, target year) -> forecast, using only years < Y -------------------------
def last_year(ys, Y):
    x, v = hist(ys, Y); return v[-1]
def mean3(ys, Y):
    x, v = hist(ys, Y, 3); return v.mean()
def trend(k):
    def f(ys, Y):
        x, v = hist(ys, Y, k)
        if len(v) < 3: return v[-1]
        b = np.polyfit(x, v, 1); return np.polyval(b, Y)
    f.__name__ = f'linear trend, last {k} years'; return f
def robust_trend(k):
    def f(ys, Y):
        x, v = hist(ys, Y, k)
        if len(v) < 4: return v[-1]
        m = HuberRegressor().fit(x.reshape(-1, 1) - Y, v); return float(m.predict([[0]])[0])
    f.__name__ = f'robust (Huber) trend, last {k} years'; return f
def holt(alpha=0.5, beta=0.3, phi=0.9):
    def f(ys, Y):
        x, v = hist(ys, Y)
        l, b = v[0], (v[1] - v[0]) if len(v) > 1 else 0.0
        for t in v[1:]:
            l2 = alpha * t + (1 - alpha) * (l + phi * b); b = beta * (l2 - l) + (1 - beta) * phi * b; l = l2
        return l + phi * b
    f.__name__ = f'damped Holt (a={alpha}, b={beta}, phi={phi})'; return f
def blend(ys, Y):
    return 0.5 * trend(10)(ys, Y) + 0.5 * holt()(ys, Y)
blend.__name__ = 'blend: trend(10) + damped Holt'

# Pooled ML on ratios: predict yield[Y]/yield[Y-1] from the last 5 growth ratios, trained on all crops' years < Y.
def pooled(model_fn, name):
    def f_all(Y):
        Xtr, ytr = [], []
        for ys in series.values():
            for t in range(1967, Y):
                if all((t - j) in ys for j in range(0, 7)):
                    g = [ys[t - j] / ys[t - j - 1] for j in range(1, 6)]
                    Xtr.append(g + [ys[t - 1] / np.mean([ys[t - j] for j in range(1, 6)])]); ytr.append(ys[t] / ys[t - 1])
        m = model_fn().fit(np.array(Xtr), np.array(ytr))
        out = {}
        for cid, ys in series.items():
            if all((Y - j) in ys for j in range(1, 7)):
                g = [ys[Y - j] / ys[Y - j - 1] for j in range(1, 6)]
                x = g + [ys[Y - 1] / np.mean([ys[Y - j] for j in range(1, 6)])]
                out[cid] = ys[Y - 1] * float(m.predict([x])[0])
        return out
    f_all.__name__ = name; f_all.pooled = True; return f_all

METHODS = [last_year, mean3, trend(5), trend(10), trend(20), robust_trend(10), robust_trend(20), holt(), holt(0.3, 0.1, 0.9),
           holt(0.7, 0.3, 0.8), blend,
           pooled(lambda: Ridge(alpha=1.0), 'pooled ridge on growth ratios'),
           pooled(lambda: GradientBoostingRegressor(n_estimators=200, max_depth=2, learning_rate=0.05, random_state=0), 'pooled gradient boosting on growth ratios')]

def run(method, years):
    rows = []
    for Y in years:
        preds = method(Y) if getattr(method, 'pooled', False) else {c: method(ys, Y) for c, ys in series.items() if Y in ys and len(hist(ys, Y)[1]) >= 5}
        for c, p in preds.items():
            if Y in series[c]:
                a = series[c][Y]; rows.append(dict(crop=c, year=Y, actual=a, forecast=float(p), err=abs(p - a) / a))
    e = np.array([r['err'] for r in rows])
    return dict(n=len(rows), hit=float((e <= BAND).mean()), mape=float(e.mean()), rows=rows)

res = []
for m in METHODS:
    v, t = run(m, VAL), run(m, TEST)
    res.append(dict(method=m.__name__, val=v, test=t))
    print(f"{m.__name__:48s} validation hit±10% {v['hit']:.3f}  MAPE {v['mape']:.3f} | test hit {t['hit']:.3f}  MAPE {t['mape']:.3f}  (n={t['n']})")

best = max(res, key=lambda r: (r['val']['hit'], -r['val']['mape']))
tr = best['test']
# Bootstrap CI over crops (forecasts of one crop are correlated).
rng = np.random.default_rng(0); crops = sorted({r['crop'] for r in tr['rows']})
by = {c: [r['err'] <= BAND for r in tr['rows'] if r['crop'] == c] for c in crops}
boots = [np.mean(sum((by[c] for c in rng.choice(crops, len(crops))), [])) for _ in range(2000)]
lo, hi = np.percentile(boots, [2.5, 97.5])
per_crop = {c: float(np.mean(by[c])) for c in crops}
print(f"\nChosen on 2001-2012: {best['method']}.")
print(f"Test 2013-2024: {tr['hit']*100:.1f}% of {tr['n']} forecasts within ±10% (95% CI over crops {lo*100:.0f}%-{hi*100:.0f}%), MAPE {tr['mape']*100:.1f}%.")
print(f"Target 95%: {'met' if tr['hit'] >= TARGET else 'not met'}.")
print('Crops below 95% on test:', {c: round(v, 2) for c, v in per_crop.items() if v < 0.95})
json.dump(dict(status='MODEL', generated=datetime.datetime.now(datetime.UTC).isoformat(timespec='seconds'),
               task='Next-year national yield (t/ha) per crop, walk-forward; hit = within ±10% of the FAOSTAT yield',
               band=BAND, target=TARGET, validation='2001-2012', test='2013-2024', chosen=best['method'],
               test_hit=tr['hit'], test_ci=[float(lo), float(hi)], test_mape=tr['mape'], test_n=tr['n'], per_crop=per_crop,
               methods=[dict(method=r['method'], val_hit=r['val']['hit'], val_mape=r['val']['mape'], test_hit=r['test']['hit'], test_mape=r['test']['mape']) for r in res],
               chosen_test_rows=tr['rows'], seconds=round(time.time() - t0)), open(OUT, 'w'), indent=1)
print(f'saved {OUT} ({time.time()-t0:.0f}s)')

# ---- Knowing when it may be wrong (chosen method only; every quantity below uses only years before Y) ------------
chosen = next(m for m in METHODS if m.__name__ == best['method'])
assert not getattr(chosen, 'pooled', False)
past_err = {c: {} for c in series}           # signed relative error of the chosen method, every year from 1975
for c, ys in series.items():
    for Y in sorted(ys):
        if Y >= 1975 and len(hist(ys, Y)[1]) >= 5:
            past_err[c][Y] = (chosen(ys, Y) - ys[Y]) / ys[Y]

def interval(c, Y, q=0.95, window=20):
    # Split-conformal style: the q-quantile of |error| over all crops' last `window` years before Y, widened by the
    # crop's own spread when that is larger. Relative to the forecast.
    pool = [abs(e) for cc in past_err for y, e in past_err[cc].items() if Y - window <= y < Y]
    own = [abs(e) for y, e in past_err[c].items() if Y - window <= y < Y]
    w = max(np.quantile(pool, q), np.quantile(own, q) if len(own) >= 8 else 0)
    return w

def own_hit_rate(c, Y, window=12):
    e = [abs(v) <= BAND for y, v in past_err[c].items() if Y - window <= y < Y]
    return np.mean(e) if len(e) >= 6 else 0.0

def evaluate(years, cut):
    cov, inside, width, ans, hits = 0, 0, [], 0, 0
    for c, ys in series.items():
        for Y in years:
            if Y not in past_err[c]: continue
            f = chosen(ys, Y); a = ys[Y]; w = interval(c, Y)
            cov += 1; inside += (f * (1 - w) <= a <= f * (1 + w)); width.append(w)
            if own_hit_rate(c, Y) >= cut:
                ans += 1; hits += abs(f - a) / a <= BAND
    return dict(n=cov, interval_coverage=inside / cov, interval_halfwidth_median=float(np.median(width)),
                answered=ans / cov, hit_when_answered=(hits / ans if ans else None))

cuts = [0.5, 0.6, 0.7, 0.75, 0.8, 0.85, 0.9, 0.95, 1.0]
val = {k: evaluate(VAL, k) for k in cuts}
ok = [k for k in cuts if val[k]['hit_when_answered'] is not None and val[k]['hit_when_answered'] >= TARGET and val[k]['answered'] >= 0.3]
cut = min(ok) if ok else max(cuts)          # the lowest cut that reached 95% on validation answers the most
test = evaluate(TEST, cut)
print(f"\n(A) Range: 95% range = forecast ± median {test['interval_halfwidth_median']*100:.0f}%. Real yield inside the range on 2013-2024: {test['interval_coverage']*100:.1f}% (goal 95%).")
print(f"(B) Answer only when the crop's own last 12 forecasts were within ±10% at least {cut*100:.0f}% of the time (cut chosen on 2001-2012): "
      f"answers {test['answered']*100:.0f}% of 2013-2024 forecasts, and {test['hit_when_answered']*100:.1f}% of those are within ±10% (goal 95%). The rest get the range only.")
J = json.load(open(OUT))
J.update(range95=dict(method='conformal-style: 95th percentile of the chosen method\'s past |error| (last 20 years, all crops; widened by the crop\'s own when larger)',
                      test_coverage=test['interval_coverage'], test_halfwidth_median=test['interval_halfwidth_median'], validation_coverage=val[cut]['interval_coverage']),
         selective=dict(rule='answer when the crop\'s own last 12 walk-forward forecasts were within ±10% at least `cut` of the time; otherwise give the range only',
                        cut=cut, cut_chosen_on='2001-2012', validation={str(k): v for k, v in val.items()},
                        test_answered=test['answered'], test_hit_when_answered=test['hit_when_answered']),
         seconds=round(time.time() - t0))
json.dump(J, open(OUT, 'w'), indent=1)
print('updated', OUT)
