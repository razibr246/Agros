#!/usr/bin/env python3
"""Yields per place and year for the seven upazilas: GDHY (Global Dataset of Historical Yields v1.2+v1.3, Iizumi &
Sakai 2020, Scientific Data 7:97; PANGAEA doi:10.1594/PANGAEA.909132, CC BY 4.0). 0.5-degree cells, 1981-2016, t/ha.
The cell yields were estimated from a satellite crop vegetation index and scaled to FAO's national yields, so they are
MODEL estimates, not crop-cut measurements; a cell is about 55 km across, larger than an upazila.
Kept: rice (main and second season, the dataset's Sacks et al. calendar), wheat (winter). Maize has no Bangladesh cells.
Each upazila takes the cell holding its centre; where that cell has no data (the sea for Sitakunda) the nearest cell
with data, and the cell used is recorded. Writes src/data/harvest/gdhy_upazila.json.
Run: .cache/venv-train/bin/python scripts/fetch/gdhy.py   (needs netCDF4; downloads about 16 MB to .cache/gdhy)"""
import json, pathlib, re, urllib.request, zipfile, datetime
import numpy as np, netCDF4 as nc

ROOT = pathlib.Path(__file__).resolve().parents[2]
CACHE = ROOT / '.cache' / 'gdhy'; CACHE.mkdir(parents=True, exist_ok=True)
URL = 'https://doi.pangaea.de/10.1594/PANGAEA.909132?format=textfile'
CROPS = {'rice_major': 'Rice, main season', 'rice_second': 'Rice, second season', 'wheat_winter': 'Wheat'}

def centres():
    src = (ROOT / 'src/data/upazilas.js').read_text()
    return {m[0]: (float(m[1]), float(m[2])) for m in re.findall(r"id: '([a-z]+)',[\s\S]*?center: \[([\d.]+), ([\d.]+)\]", src)}

z = CACHE / 'gdhy.zip'
if not z.exists(): urllib.request.urlretrieve(URL, z)
zf = zipfile.ZipFile(z)
out = {}
for crop, label in CROPS.items():
    names = sorted(n for n in zf.namelist() if n.startswith(crop + '/yield_') and n.endswith('.nc4'))
    grids = {}
    for n in names:
        p = CACHE / n; p.parent.mkdir(parents=True, exist_ok=True)
        if not p.exists(): p.write_bytes(zf.read(n))
        f = nc.Dataset(p); grids[int(n[-8:-4])] = (f['lat'][:], f['lon'][:], np.ma.filled(f['var'][:].astype(float), np.nan))
    lat, lon, _ = next(iter(grids.values()))
    valid = np.sum([np.isfinite(g[2]) for g in grids.values()], axis=0) >= len(grids) * 0.8   # cells with data most years
    series = {}
    for uz, (a, b) in centres().items():
        I, J = np.meshgrid(np.arange(len(lat)), np.arange(len(lon)), indexing='ij')
        d = (lat[I] - a) ** 2 + (lon[J] - b) ** 2
        d[~valid] = np.inf
        i, j = np.unravel_index(np.argmin(d), d.shape)
        if not np.isfinite(d[i, j]) or d[i, j] > 1.0: continue   # nothing within about 1 degree
        ys = {y: round(float(g[2][i, j]), 3) for y, g in sorted(grids.items()) if np.isfinite(g[2][i, j]) and g[2][i, j] > 0}
        series[uz] = dict(cell=[float(lat[i]), float(lon[j])], ownCell=bool(abs(lat[i] - a) <= 0.25 and abs(lon[j] - b) <= 0.25), yields=ys)
    out[crop] = dict(label=label, upazilas=series)
    print(crop, {k: (len(v['yields']), v['ownCell']) for k, v in series.items()})

(ROOT / 'src/data/harvest/gdhy_upazila.json').write_text(json.dumps(dict(
    status='MODEL', dataset='GDHY v1.2+v1.3 aligned (Iizumi & Sakai 2020)', doi='10.1594/PANGAEA.909132', license='CC BY 4.0',
    attribution='Iizumi T., Sakai T. (2020) The global dataset of historical yields for major crops 1981-2016. Scientific Data 7:97',
    note='0.5-degree grid-cell yield estimates (t/ha) from a satellite vegetation index scaled to FAO national yields; not field measurements.',
    fetched=datetime.date.today().isoformat(), crops=out), ensure_ascii=False, indent=1))
print('wrote src/data/harvest/gdhy_upazila.json')
