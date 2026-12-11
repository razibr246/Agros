"""Crop doctor, step 2: find WHERE the sick leaf is in a field photo (object detection), not only which disease.
Model: RT-DETRv2-R18 (PekingU/rtdetr_v2_r18vd, Apache-2.0 code and COCO weights, via Hugging Face transformers).
Chosen over Ultralytics YOLO because YOLO is AGPL-3.0 and Agros is MIT.
Data: PlantDoc object-detection set (Singh et al. 2020, CoDS-COMAD, doi:10.1145/3371158.3371196; CC BY 4.0;
github.com/pratikkayal/PlantDoc-Object-Detection-Dataset): internet field photos, one box per leaf, 30 leaf classes
(13 species, healthy and diseased). Its own TRAIN / TEST split is used as given.
Honest test:
  * mAP@0.5 and mAP@0.5:0.95 (COCO definition, torchmetrics) on the official TEST photos, never seen in training;
  * the same on TEST minus photos that look like a TRAIN photo (8x8 average hash within 5 bits), because PlantDoc
    was scraped from the web and the same picture can sit in both halves;
  * per class AP@0.5, and the subset of classes for crops grown in Bangladesh (tomato, potato, maize, pepper, soybean,
    squash).
Epoch count, learning rates and image size are fixed below before scoring; nothing is tuned on TEST.
Writes src/data/models/colab/detector_results.json; weights go to .cache/models/detector (not committed).
Run: .cache/venv-train/bin/python notebooks/local/run_detector.py   (DET_EPOCHS / DET_LIMIT for a smoke test)"""
import os, csv, json, time, random, pathlib, datetime, platform, subprocess
import numpy as np
import torch
from PIL import Image
from transformers import RTDetrImageProcessor, RTDetrV2ForObjectDetection
from torchmetrics.detection import MeanAveragePrecision

ROOT = pathlib.Path(os.environ.get('AGROS_ROOT') or pathlib.Path(__file__).resolve().parents[2])
DS = ROOT / '.cache' / 'datasets' / 'plantdoc_det' / 'repo'
OUT = ROOT / 'src' / 'data' / 'models' / 'colab' / 'detector_results.json'
WEIGHTS = ROOT / '.cache' / 'models' / 'detector'
MODEL = 'PekingU/rtdetr_v2_r18vd'
EPOCHS = int(os.environ.get('DET_EPOCHS', 40))
LIMIT = int(os.environ.get('DET_LIMIT', 0))          # smoke test: use only this many photos per split
SIZE, BATCH, LR, LR_BACKBONE, SEED = 640, 8, 1e-4, 1e-5, 7
BD_CROPS = ('tomato', 'potato', 'corn', 'bell_pepper', 'soyabean', 'squash')
DEV = 'cuda' if torch.cuda.is_available() else ('mps' if torch.backends.mps.is_available() and not os.environ.get('DET_CPU') else 'cpu')
random.seed(SEED); np.random.seed(SEED); torch.manual_seed(SEED)
t0 = time.time()

if not DS.exists():
    DS.parent.mkdir(parents=True, exist_ok=True)
    subprocess.run(['git', 'clone', '-q', '--depth', '1', 'https://github.com/pratikkayal/PlantDoc-Object-Detection-Dataset', str(DS)], check=True)

skipped = []

def load(split):
    rows = {}
    for r in csv.DictReader(open(DS / f'{split.lower()}_labels.csv')):
        rows.setdefault(r['filename'], []).append(r)
    items = []
    for fn, rs in sorted(rows.items()):
        p = DS / split / fn
        if not p.exists(): continue
        if int(rs[0]['width']) <= 0 or int(rs[0]['height']) <= 0:   # 4 train rows (none in test) give size 0, so their
            skipped.append(fn); continue                             # boxes cannot be placed: left out and counted
        items.append(dict(path=p, w=int(rs[0]['width']), h=int(rs[0]['height']),
                          boxes=[[float(r['xmin']), float(r['ymin']), float(r['xmax']), float(r['ymax'])] for r in rs],
                          labels=[r['class'].strip() for r in rs]))
    return items[:LIMIT] if LIMIT else items

train, test = load('TRAIN'), load('TEST')
CLASSES = sorted({l for it in train + test for l in it['labels']})
C2I = {c: i for i, c in enumerate(CLASSES)}
print(f'{len(skipped)} photos left out (size 0 in the CSV)', flush=True)
print(f'{len(train)} train photos, {len(test)} test photos, {len(CLASSES)} classes, device {DEV}', flush=True)

def ahash(p):
    a = np.asarray(Image.open(p).convert('L').resize((8, 8), Image.BILINEAR), dtype=np.float32)
    return (a > a.mean()).flatten()
H_tr = np.stack([ahash(it['path']) for it in train])
dup = [bool((np.count_nonzero(H_tr != ahash(it['path']), axis=1) <= 5).any()) for it in test]
print(f'{sum(dup)} test photos look like a train photo', flush=True)

proc = RTDetrImageProcessor.from_pretrained(MODEL, size={'height': SIZE, 'width': SIZE})

def sample(it, flip=False):
    img = Image.open(it['path']).convert('RGB')
    W, H = img.size
    sx, sy = W / it['w'], H / it['h']   # the CSV sizes do not always match the file
    anns = []
    for (x0, y0, x1, y1), l in zip(it['boxes'], it['labels']):
        x0, x1 = max(0, x0 * sx), min(W, x1 * sx); y0, y1 = max(0, y0 * sy), min(H, y1 * sy)
        if x1 - x0 < 2 or y1 - y0 < 2: continue
        if flip: x0, x1 = W - x1, W - x0
        anns.append(dict(bbox=[x0, y0, x1 - x0, y1 - y0], category_id=C2I[l], area=(x1 - x0) * (y1 - y0), iscrowd=0))
    if flip: img = img.transpose(Image.FLIP_LEFT_RIGHT)
    return img, dict(image_id=0, annotations=anns)

model = RTDetrV2ForObjectDetection.from_pretrained(MODEL, num_labels=len(CLASSES), id2label=dict(enumerate(CLASSES)),
                                                   label2id=C2I, ignore_mismatched_sizes=True).to(DEV)
bb = [p for n, p in model.named_parameters() if 'backbone' in n]
rest = [p for n, p in model.named_parameters() if 'backbone' not in n]
opt = torch.optim.AdamW([{'params': bb, 'lr': LR_BACKBONE}, {'params': rest, 'lr': LR}], weight_decay=1e-4)
steps = EPOCHS * ((len(train) + BATCH - 1) // BATCH)
sched = torch.optim.lr_scheduler.OneCycleLR(opt, max_lr=[LR_BACKBONE, LR], total_steps=max(steps, 1), pct_start=0.05)
amp = DEV == 'cuda'
scaler = torch.amp.GradScaler('cuda', enabled=amp)

for ep in range(EPOCHS):
    model.train(); order = list(range(len(train))); random.shuffle(order); tot = 0.0
    for b in range(0, len(order), BATCH):
        imgs, tgts = zip(*[sample(train[i], flip=random.random() < 0.5) for i in order[b:b + BATCH]])
        enc = proc(images=list(imgs), annotations=list(tgts), return_tensors='pt')
        labels = [{k: v.to(DEV) for k, v in t.items()} for t in enc['labels']]
        with torch.autocast('cuda', enabled=amp):
            loss = model(pixel_values=enc['pixel_values'].to(DEV), labels=labels).loss
        opt.zero_grad(); scaler.scale(loss).backward(); scaler.unscale_(opt)
        torch.nn.utils.clip_grad_norm_(model.parameters(), 0.1); scaler.step(opt); scaler.update(); sched.step()
        tot += float(loss)
    print(f'[{time.time() - t0:6.0f}s] epoch {ep + 1}/{EPOCHS} loss {tot / max(1, len(order) // BATCH):.3f}', flush=True)

@torch.no_grad()
def predict(items):
    model.eval(); preds, gts = [], []
    for b in range(0, len(items), BATCH):
        chunk = items[b:b + BATCH]; imgs = [Image.open(it['path']).convert('RGB') for it in chunk]
        enc = proc(images=imgs, return_tensors='pt')
        out = model(pixel_values=enc['pixel_values'].to(DEV))
        res = proc.post_process_object_detection(out, threshold=0.0, target_sizes=[(im.height, im.width) for im in imgs])
        for it, im, r in zip(chunk, imgs, res):
            preds.append({k: r[k].float().cpu() if k != 'labels' else r[k].cpu() for k in ('boxes', 'scores', 'labels')})
            _, t = sample(it)
            gts.append(dict(boxes=torch.tensor([[a['bbox'][0], a['bbox'][1], a['bbox'][0] + a['bbox'][2], a['bbox'][1] + a['bbox'][3]] for a in t['annotations']]).reshape(-1, 4),
                            labels=torch.tensor([a['category_id'] for a in t['annotations']], dtype=torch.long)))
    return preds, gts

def score(preds, gts, keep=None, classes=None):
    m = MeanAveragePrecision(iou_type='bbox', class_metrics=True)
    P, G = [], []
    for i, (p, g) in enumerate(zip(preds, gts)):
        if keep is not None and not keep[i]: continue
        if classes is not None:
            pk = torch.tensor([int(l) in classes for l in p['labels']], dtype=torch.bool); gk = torch.tensor([int(l) in classes for l in g['labels']], dtype=torch.bool)
            p = {k: v[pk] for k, v in p.items()}; g = {k: v[gk] for k, v in g.items()}
            if not len(g['labels']): continue
        P.append(p); G.append(g)
    r = m(P, G) if P else None
    if r is None: return dict(photos=0)
    per = {CLASSES[int(c)]: round(float(v), 4) for c, v in zip(r['classes'], r['map_per_class'])} if r['classes'].numel() > 1 else {}
    return dict(photos=len(P), map50=round(float(r['map_50']), 4), map50_95=round(float(r['map']), 4), mar100=round(float(r['mar_100']), 4), map50_95_per_class=per)

preds, gts = predict(test)
bd = {C2I[c] for c in CLASSES if c.lower().startswith(BD_CROPS)}
res = dict(all_test=score(preds, gts), test_without_lookalikes=score(preds, gts, keep=[not d for d in dup]),
           bangladesh_crops=score(preds, gts, classes=bd))
for k, v in res.items(): print(k, {x: v.get(x) for x in ('photos', 'map50', 'map50_95')}, flush=True)

WEIGHTS.mkdir(parents=True, exist_ok=True)
if not LIMIT: model.save_pretrained(WEIGHTS); proc.save_pretrained(WEIGHTS)
OUT.parent.mkdir(parents=True, exist_ok=True)
json.dump(dict(status='MODEL', smoke_test=bool(LIMIT), generated=datetime.datetime.now(datetime.timezone.utc).strftime('%Y-%m-%dT%H:%M:%SZ'),
               ran_on=f'{platform.platform()} {DEV}' + (f' ({torch.cuda.get_device_name(0)})' if DEV == 'cuda' else ''), seconds=round(time.time() - t0),
               model=dict(id=MODEL, licence='Apache-2.0', why='Apache-2.0 instead of Ultralytics YOLO (AGPL-3.0); Agros is MIT'),
               data=dict(name='PlantDoc object detection', licence='CC BY 4.0', doi='10.1145/3371158.3371196',
                         train_photos=len(train), test_photos=len(test), test_lookalikes=int(sum(dup)), left_out_size_zero=skipped, classes=CLASSES),
               settings=dict(epochs=EPOCHS, batch=BATCH, lr=LR, lr_backbone=LR_BACKBONE, size=SIZE, flip=True, seed=SEED),
               note='Boxes are whole leaves labelled with the disease, as PlantDoc draws them, not single lesions. Fixed before scoring; not tuned on TEST.',
               results=res), open(OUT, 'w'), indent=1)
print(f'wrote {OUT} ({time.time() - t0:.0f}s)')
