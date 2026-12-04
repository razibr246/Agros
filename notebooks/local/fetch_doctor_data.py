# Fetches the doctor's photos from Hugging Face (the GitHub sparse clones kept dropping): PlantVillage (lab photos,
# mohanty/PlantVillage data.zip, tomato colour folders only) and PlantDoc (field photos, agyaatcoder/PlantDoc, its own
# train/test split). A PlantDoc photo is kept only when every boxed leaf in it has the same tomato label, as in
# PlantDoc's classification folders. Writes .cache/datasets/{plantvillage/raw/color,plantdoc/{train,test}}/<class>/.
import pathlib, zipfile, collections, sys
from huggingface_hub import hf_hub_download
import pyarrow.parquet as pq
sys.stdout.reconfigure(line_buffering=True)
DS = pathlib.Path(__file__).resolve().parents[2] / '.cache' / 'datasets'
PD = {'Tomato leaf bacterial spot', 'Tomato Early blight leaf', 'Tomato leaf late blight', 'Tomato mold leaf', 'Tomato Septoria leaf spot',
      'Tomato leaf yellow virus', 'Tomato leaf mosaic virus', 'Tomato leaf'}

for split, files in [('test', ['data/test-00000-of-00001.parquet']), ('train', ['data/train-00000-of-00002.parquet', 'data/train-00001-of-00002.parquet'])]:
    n = collections.Counter()
    for f in files:
        t = pq.read_table(hf_hub_download('agyaatcoder/PlantDoc', f, repo_type='dataset'), columns=['image_id', 'image', 'objects'])
        for r in t.to_pylist():
            cats = set(r['objects']['category'])
            if len(cats) == 1 and (c := cats.pop()) in PD:
                d = DS / 'plantdoc' / split / c; d.mkdir(parents=True, exist_ok=True)
                (d / f"{r['image_id']}.jpg").write_bytes(r['image']['bytes']); n[c] += 1
    print('PlantDoc', split, sum(n.values()), dict(n))

z = hf_hub_download('mohanty/PlantVillage', 'data.zip', repo_type='dataset')
out = DS / 'plantvillage' / 'raw' / 'color'; n = collections.Counter()
with zipfile.ZipFile(z) as zf:
    for m in zf.infolist():
        p = pathlib.PurePosixPath(m.filename)
        if m.is_dir() or 'color' not in p.parts or not p.parent.name.startswith('Tomato___'): continue
        d = out / p.parent.name; d.mkdir(parents=True, exist_ok=True)
        (d / p.name).write_bytes(zf.read(m)); n[p.parent.name] += 1
print('PlantVillage', sum(n.values()), dict(n))
