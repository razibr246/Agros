#!/usr/bin/env python3
"""Which rice season does a place's climate suit best? Tested on what all 64 districts actually grow. [REAL data, MODEL]
Label: each district's main rice season by area, Aus / Aman / Boro (BBS Yearbook of Agricultural Statistics 2023,
2022-23, in src/data/geo/bangladesh_crops.json). Clues: NASA POWER climatology (long-term monthly normals) at the
district's centre: rain, maximum and minimum temperature, humidity, sunshine and root-zone soil wetness, summarised
by season (Nov-Feb, Mar-May, Jun-Oct). No map position is given to the models.
What farmers grow also depends on irrigation, markets and flood depth, so this measures how far climate alone
explains the choice. Scored two ways: leave one district out, and leave out a whole region (8 spatial blocks), the
honest one, since neighbouring districts share both climate and habits. Applied to the seven upazilas at the end.
Writes src/data/models/rice_season_fit.json.  Run: .cache/venv-train/bin/python scripts/build/train_rice_season_fit.py"""
import json, math, pathlib, re, urllib.request, urllib.parse, datetime, time
import numpy as np
from sklearn.linear_model import LogisticRegression
from sklearn.ensemble import RandomForestClassifier
from sklearn.neighbors import KNeighborsClassifier
from sklearn.preprocessing import StandardScaler
from sklearn.pipeline import make_pipeline
from sklearn.cluster import KMeans

ROOT = pathlib.Path(__file__).resolve().parents[2]
CACHE = ROOT / '.cache' / 'power_clim'; CACHE.mkdir(parents=True, exist_ok=True)
LON0, LAT1, COS = 88.0, 26.65, math.cos(math.radians(23.7)); K = 600 / ((92.7 - LON0) * COS)   # build_bangladesh_crops.py
PARAMS = ['PRECTOTCORR', 'T2M_MAX', 'T2M_MIN', 'RH2M', 'ALLSKY_SFC_SW_DWN', 'GWETROOT']
MON = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC']
SEASONS = {'winter': ['NOV', 'DEC', 'JAN', 'FEB'], 'spring': ['MAR', 'APR', 'MAY'], 'monsoon': ['JUN', 'JUL', 'AUG', 'SEP', 'OCT']}
FEATS = [f'{s}_{p}' for s in SEASONS for p in PARAMS]
CLASSES = ['aus', 'aman', 'boro']

def centre(path):
    pts = np.array([[float(a), float(b)] for a, b in re.findall(r'(-?[\d.]+),(-?[\d.]+)', path)])
    x, y = pts.mean(0)
    return round(LAT1 - y / K, 3), round(LON0 + x / (COS * K), 3)

def climate(lat, lon):
    f = CACHE / f'{lat}_{lon}.json'
    if not f.exists():
        q = urllib.parse.urlencode(dict(parameters=','.join(PARAMS), community='AG', latitude=lat, longitude=lon, format='JSON'))
        for k in range(4):
            try: f.write_bytes(urllib.request.urlopen(f'https://power.larc.nasa.gov/api/temporal/climatology/point?{q}', timeout=120).read()); break
            except Exception as e: print('retry', lat, lon, e); time.sleep(5 * (k + 1))
    p = json.loads(f.read_text())['properties']['parameter']
    return [float(np.mean([p[par][m] for m in months])) for months in SEASONS.values() for par in PARAMS]

geo = json.loads((ROOT / 'src/data/geo/bangladesh_crops.json').read_text())
rows = []
for d in geo['districts']:
    r = d.get('rice') or {}
    if not r or sum(r.values()) <= 0: continue
    lat, lon = centre(d['d'])
    rows.append(dict(id=d['id'], lat=lat, lon=lon, label=max(CLASSES, key=lambda c: r.get(c, 0)), area=r, x=climate(lat, lon)))
X = np.array([r['x'] for r in rows]); y = np.array([CLASSES.index(r['label']) for r in rows])
coords = np.array([[r['lat'], r['lon']] for r in rows])
blocks = KMeans(8, n_init=10, random_state=3).fit_predict(coords)
print(len(rows), 'districts', {c: int((y == i).sum()) for i, c in enumerate(CLASSES)})

MODELS = {
    'logistic': lambda: make_pipeline(StandardScaler(), LogisticRegression(C=0.5, max_iter=5000)),
    'kNN': lambda: make_pipeline(StandardScaler(), KNeighborsClassifier(5)),
    'forest': lambda: RandomForestClassifier(400, max_depth=4, min_samples_leaf=2, random_state=7),
}
def cv(make, groups):
    pred = np.zeros(len(y), int)
    for g in np.unique(groups):
        te = groups == g; tr = ~te
        if len(np.unique(y[tr])) < 2: pred[te] = np.bincount(y[tr]).argmax(); continue
        m = make().fit(X[tr], y[tr]); pred[te] = m.predict(X[te])
    return pred
res = {}
for scheme, groups in (('leaveOneDistrictOut', np.arange(len(y))), ('leaveRegionOut', blocks)):
    base = np.zeros(len(y), int)
    for g in np.unique(groups):
        te = groups == g; base[te] = np.bincount(y[~te], minlength=3).argmax()
    res[scheme] = {'majority': dict(correct=int((base == y).sum()), n=int(len(y)))}
    for k, make in MODELS.items():
        p = cv(make, groups)
        res[scheme][k] = dict(correct=int((p == y).sum()), n=int(len(y)), accuracy=round(float((p == y).mean()), 3),
                              confusion=[[int(((y == a) & (p == b)).sum()) for b in range(3)] for a in range(3)],
                              wrong=[rows[i]['id'] for i in np.where(p != y)[0]])
    print(scheme, {k: f"{v['correct']}/{v['n']}" for k, v in res[scheme].items()})

best = max(MODELS, key=lambda k: res['leaveRegionOut'][k]['correct'])
final = MODELS[best]().fit(X, y)
UPZ = re.findall(r"id: '([a-z]+)',[\s\S]*?center: \[([\d.]+), ([\d.]+)\]", (ROOT / 'src/data/upazilas.js').read_text())
upaz = {}
for uz, a, b in UPZ:
    pr = final.predict_proba(np.array([climate(round(float(a), 3), round(float(b), 3))]))[0]
    upaz[uz] = {CLASSES[int(c)]: round(float(v), 3) for c, v in zip(final.classes_, pr)}
    print(uz, upaz[uz])
(ROOT / 'src/data/models/rice_season_fit.json').write_text(json.dumps(dict(
    provenance=dict(status='MODEL', label='BBS Yearbook of Agricultural Statistics 2023, district rice area 2022-23 (main season by area)',
                    climate='NASA POWER climatology point API (AG), at district centres from the geoBoundaries ADM2 outlines',
                    trained=datetime.date.today().isoformat(), features=FEATS, chosenOn='leaveRegionOut', chosen=best,
                    caveat='what is grown also depends on irrigation, flood depth and markets; one year of areas; climate normals, not a season forecast'),
    counts={c: int((y == i).sum()) for i, c in enumerate(CLASSES)}, results=res, upazilas=upaz), indent=1))
print('chosen', best, '; wrote src/data/models/rice_season_fit.json')
