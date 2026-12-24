#!/usr/bin/env python3
"""Crop yield history and this year's weather for every upazila, for the admin portal (/admin).
Yields: GDHY v1.2+v1.3 (Iizumi & Sakai 2020, doi:10.1594/PANGAEA.909132, CC BY 4.0), 0.5-degree cells, 1981-2016, t/ha:
  estimates from a satellite crop index scaled to FAO national yields, never crop-cut measurements (see gdhy.py).
Weather: NASA POWER (community AG), one regional request per variable on its 0.5 x 0.625 degree grid: monthly 2001-2025 and
  daily this year. Kept per cell and year: monsoon rain (June-September, mm) and the hottest day of March-May (deg C).
Many upazilas share a cell, so neighbours show the same numbers; the page says so. Writes src/data/region/national_crops.json.
Run: .cache/venv-train/bin/python scripts/fetch/national.py   (needs netCDF4; about 16 MB to .cache/gdhy, once)"""
import calendar, datetime, json, pathlib, urllib.request, zipfile
import numpy as np, netCDF4 as nc
from concurrent.futures import ThreadPoolExecutor

ROOT = pathlib.Path(__file__).resolve().parents[2]
CACHE = ROOT / '.cache' / 'gdhy'; CACHE.mkdir(parents=True, exist_ok=True)
CROPS = ['rice_major', 'rice_second', 'wheat_winter']
TODAY = datetime.date.today(); YEAR = TODAY.year; FIRST = 2001
BOX = 'latitude-min=20.5&latitude-max=26.7&longitude-min=88&longitude-max=92.8&community=AG&format=JSON'
units = json.loads((ROOT / 'src/data/region/upazilas_bd.json').read_text())['upazilas']

def power(kind, var, start, end):
    url = f'https://power.larc.nasa.gov/api/temporal/{kind}/regional?parameters={var}&start={start}&end={end}&{BOX}'
    with urllib.request.urlopen(url, timeout=120) as r: j = json.load(r)
    return {tuple(f['geometry']['coordinates'][1::-1]): f['properties']['parameter'][var] for f in j['features']}
end = (TODAY - datetime.timedelta(days=5)).strftime('%Y%m%d')
with ThreadPoolExecutor(4) as ex:
    rm, tm, rd, td = ex.map(lambda a: power(*a), [('monthly', 'PRECTOTCORR', FIRST, YEAR - 1), ('monthly', 'T2M_MAX', FIRST, YEAR - 1),
                                                  ('daily', 'PRECTOTCORR', f'{YEAR}0101', end), ('daily', 'T2M_MAX', f'{YEAR}0101', end)])
assert end >= f'{YEAR}1005', 'the monsoon of this year is not complete yet'
wcells = sorted(rm)
def weather(c):
    # monthly PRECTOTCORR is mm a day, so times the days of the month
    rain = [sum(rm[c][f'{y}{m:02d}'] * calendar.monthrange(y, m)[1] for m in (6, 7, 8, 9)) for y in range(FIRST, YEAR)]
    heat = [max(tm[c][f'{y}{m:02d}'] for m in (3, 4, 5)) for y in range(FIRST, YEAR)]
    days = [(k, v) for k, v in rd[c].items() if f'{YEAR}0601' <= k <= f'{YEAR}0930']; hot = [v for k, v in td[c].items() if f'{YEAR}0301' <= k <= f'{YEAR}0531']
    assert len(days) == 122 and min(v for _, v in days) >= 0 and min(hot) > -90, f'gap in {c}'
    return dict(rain=[round(x) for x in rain] + [round(sum(v for _, v in days))], heat=[round(x, 1) for x in heat] + [round(max(hot), 1)])

z = CACHE / 'gdhy.zip'
if not z.exists(): urllib.request.urlretrieve('https://doi.pangaea.de/10.1594/PANGAEA.909132?format=textfile', z)
zf = zipfile.ZipFile(z); grids = {}
for crop in CROPS:
    for n in sorted(n for n in zf.namelist() if n.startswith(crop + '/yield_') and n.endswith('.nc4')):
        p = CACHE / n; p.parent.mkdir(parents=True, exist_ok=True)
        if not p.exists(): p.write_bytes(zf.read(n))
        f = nc.Dataset(p); lat, lon = np.array(f['lat'][:]), np.array(f['lon'][:]); I = (lat > 19.5) & (lat < 27.5); J = (lon > 87) & (lon < 94)
        grids.setdefault(crop, {})[int(n[-8:-4])] = np.ma.filled(f['var'][:].astype(float), np.nan)[np.ix_(I, J)]; la, lo = lat[I], lon[J]
years = sorted(grids['rice_major']); ycells = {}
def ycell(crop, a, b):
    g = np.stack([grids[crop][y] for y in years]); ok = np.sum(np.isfinite(g) & (g > 0), axis=0) >= len(years) * .8
    d = (la[:, None] - a) ** 2 + (lo[None, :] - b) ** 2; d = np.where(ok, d, np.inf); i, j = np.unravel_index(np.argmin(d), d.shape)
    if not np.isfinite(d[i, j]) or d[i, j] > 1: return None
    k = f'{la[i]:.2f},{lo[j]:.2f}'; ycells.setdefault(crop, {}).setdefault(k, [None if not np.isfinite(v) or v <= 0 else round(float(v), 2) for v in g[:, i, j]])
    return k if abs(la[i] - a) <= .25 and abs(lo[j] - b) <= .25 else k + '*'          # * = the nearest cell with data, not its own
out = {}
for u in units:
    a, b = u['hq']; c = min(wcells, key=lambda c: (c[0] - a) ** 2 + (c[1] - b) ** 2)
    out[u['id']] = [wcells.index(c)] + [ycell(k, a, b) for k in CROPS]
used = sorted({v[0] for v in out.values()})
data = dict(provenance=dict(status='MODEL', retrieved=TODAY.isoformat(), script='scripts/fetch/national.py',
    yields='GDHY v1.2+v1.3 (Iizumi & Sakai 2020), doi:10.1594/PANGAEA.909132, CC BY 4.0; 0.5-degree estimates scaled to FAO national yields, 1981-2016',
    weather=f'NASA POWER regional API (PRECTOTCORR, T2M_MAX), 0.5 x 0.625 degree; {YEAR} from daily values to {end}'),
    crops=CROPS, yieldYears=[years[0], years[-1]], weatherYears=[FIRST, YEAR], yields=ycells, weather={str(i): weather(wcells[i]) for i in used}, places=out)
(ROOT / 'src/data/region/national_crops.json').write_text(json.dumps(data, ensure_ascii=False, separators=(',', ':')) + '\n')
print(len(out), 'places,', len(used), 'weather cells,', {k: len(v) for k, v in ycells.items()}, 'missing', {k: sum(v[i + 1] is None for v in out.values()) for i, k in enumerate(CROPS)})
