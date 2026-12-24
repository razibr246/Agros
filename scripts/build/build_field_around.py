"""What lies around every registered field -> src/data/fields/field_around.json

For the 300 m round each field's outline (the field itself left out), through Microsoft Planetary Computer (no key):
  1. land cover: shares of crops, trees, built-up land, water and the rest, from the Esri / Impact Observatory 10 m
     annual map (io-lulc-annual-v02), the newest year it has there;
  2. how much of that ground was green, bare or open water on the field's own latest Sentinel-2 pass (field_watch.json).
Run after build_field_watch.py:  python3 scripts/build/build_field_around.py
"""
import json
import math
import urllib.parse
from concurrent.futures import ThreadPoolExecutor
from datetime import date

from _common import SRC_DATA, write_json
from build_field_watch import DATA, STAC, area_of, http

REACH = 300  # metres
CLASSES = {1: 'water', 2: 'trees', 4: 'flooded', 5: 'crops', 7: 'built', 8: 'bare', 9: 'snow', 10: 'cloud', 11: 'range'}


def ring_round(p):
    """A square REACH metres past the field's outline, with the field cut out."""
    hole = area_of(p)
    xs, ys = [c[0] for c in hole], [c[1] for c in hole]
    dy, dx = REACH / 111320, REACH / (111320 * math.cos(math.radians(p['lat'])))
    w, e, s, n = min(xs) - dx, max(xs) + dx, min(ys) - dy, max(ys) + dy
    return {'type': 'Feature', 'properties': {}, 'geometry': {'type': 'Polygon', 'coordinates': [[[w, s], [e, s], [e, n], [w, n], [w, s]], hole]}}


def stats(collection, item, feat, **q):
    j = json.loads(http(f"{DATA}/statistics?{urllib.parse.urlencode({'collection': collection, 'item': item, **q})}", feat))
    return list(j['properties']['statistics'].values())


def read(p, watch):
    feat = ring_round(p)
    items = json.loads(http(STAC, {'collections': ['io-lulc-annual-v02'], 'intersects': {'type': 'Point', 'coordinates': [p['lon'], p['lat']]}, 'limit': 50}))['features']
    year = lambda f: (f['properties'].get('start_datetime') or f['properties']['datetime'])[:4]
    newest = max(year(f) for f in items)
    # near 90° E two map tiles overlap and one is blank there: keep the one with data
    best = None
    for lc in [f for f in items if year(f) == newest]:
        counts, values = stats('io-lulc-annual-v02', lc['id'], feat, assets='data', categorical='true')[0]['histogram']
        got = [(c, v) for c, v in zip(counts, values) if v]
        if best is None or sum(c for c, _ in got) > sum(c for c, _ in best):
            best = got
    total = sum(c for c, _ in best) or 1
    cover = {}
    for c, v in best:
        k = CLASSES.get(int(v), 'other')
        cover[k] = cover.get(k, 0) + c / total
    off = 2000 if int(watch['scene'].split('_')[2][:4]) >= 2022 else 0
    nd = f'((B08-B04)/(B08+B04-{off}))'
    ok = '((SCL==4)|(SCL==5)|(SCL==6))'
    s = stats('sentinel-2-l2a', watch['scene'], feat, asset_as_band='true',
              expression=f'where({ok},1,0);where({ok}&({nd}>=0.45),1,0);where({ok}&({nd}<0.3)&(SCL!=6),1,0);where(SCL==6,1,0)')
    clear, green, bare, water = [x['mean'] for x in s]
    r = {'landcover_year': newest, 'cover': {k: round(v, 3) for k, v in sorted(cover.items(), key=lambda kv: -kv[1])},
         'pass': watch['latest'], 'clear': round(clear, 2)}
    if clear >= 0.6:
        r['now'] = {'green': round(green / clear, 2), 'bare': round(bare / clear, 2), 'water': round(water / clear, 2)}
    print(f"  {p['id']}: {r}", flush=True)
    return p['id'], r


def main():
    parcels = json.loads((SRC_DATA / 'fields' / 'parcels.json').read_text(encoding='utf-8'))['parcels']
    watch = json.loads((SRC_DATA / 'fields' / 'field_watch.json').read_text(encoding='utf-8'))['parcels']
    with ThreadPoolExecutor(5) as ex:
        out = dict(ex.map(lambda p: read(p, watch[p['id']]), parcels))
    write_json(SRC_DATA / 'fields' / 'field_around.json', {
        'provenance': {'status': 'REAL', 'dataset': 'Esri / Impact Observatory 10 m annual land cover and Copernicus Sentinel-2 Level-2A', 'via': 'Microsoft Planetary Computer data API',
                       'reach_m': REACH, 'retrieved': date.today().isoformat(), 'script': 'scripts/build/build_field_around.py'},
        'parcels': out,
    })


if __name__ == '__main__':
    main()
