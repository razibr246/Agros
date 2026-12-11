"""Leaf and fruit disease models for 19 more crops grown in Bangladesh, scored the same way as rice
(notebooks/local/run_rice.py): frozen DINOv2-base features, logistic regression with C chosen by inner CV, 5 grouped
folds (near-duplicate photos, cosine > 0.95, kept in one fold), and "answer only when sure" with the cut-off chosen
inside the training folds. Each crop's photos come from one published dataset (all CC BY 4.0, Project AgML copies on
Hugging Face); only the original photos are used, never a dataset's "augmented" copies (edited duplicates of the same
photos would leak into the test). One source per crop means one set of fields, cameras and seasons: the scores say
how well the model separates these classes in that collection, and are expected to drop on photos from elsewhere
(rice fell from 73% to 47% across sources). Writes src/data/models/colab/crop_disease_results.json.
Run: RICE_CPU=1 .cache/venv-train/bin/python notebooks/local/run_crops.py [crop ...]"""
import io, json, os, pathlib, sys, time, datetime, platform
import numpy as np
import pandas as pd
from PIL import Image

sys.path.insert(0, str(pathlib.Path(__file__).parent))
import run_rice as rr

ROOT = rr.ROOT
DS = ROOT / '.cache' / 'datasets' / 'crops'; DS.mkdir(parents=True, exist_ok=True)
CACHE = ROOT / '.cache' / 'crops'; CACHE.mkdir(parents=True, exist_ok=True)
# a stricter run (AGROS_TARGET=0.97) writes its own file, so the 95% results the app reads stay as measured
OUT = ROOT / 'src' / 'data' / 'models' / 'colab' / ('crop_disease_results.json' if rr.TARGET == 0.95 else f'crop_disease_results_{round(rr.TARGET * 100)}.json')
t0 = time.time(); log = lambda *a: print(f'[{time.time() - t0:6.0f}s]', *a, flush=True)

# crop key -> (repo, bn name, en name, source note, doi). Licence of every repo checked on its card: cc-by-4.0.
CROPS = {
    'jute': ('jute_disease_classification', 'পাট', 'Jute', 'Islam & Sheikh 2025, Bangladesh', '10.7910/DVN/FJ1DM1'),
    'tea': ('tea_leaf_disease_classification_bangladesh', 'চা', 'Tea', 'Bormon et al. 2025, Bangladesh tea gardens', '10.17632/tt2smzrzrs.4'),
    'potato': ('potato_leaf_disease_classification', 'আলু', 'Potato', 'Shabrina et al. 2024, uncontrolled field conditions', '10.17632/ptz377bwb8.1'),
    'lentil': ('lentil_disease_classification', 'মসুর', 'Lentil', 'Mahamud et al. 2025', '10.17632/7vb77bz2st.2'),
    'chili': ('COLD_chili_leaf_disease_classification', 'মরিচ', 'Chili', 'Aishwarya et al. 2024 (COLD)', None),
    'onion': ('COLD_onion_leaf_disease_classification', 'পেঁয়াজ', 'Onion', 'Aishwarya et al. 2024 (COLD)', None),
    'blackgram': ('blackgram_plant_leaf_disease_classification', 'মাষকলাই', 'Black gram', 'Talasila et al. 2022', '10.17632/zfcv9fmrgv.3'),
    'banana': ('banana_leaf_disease_classification', 'কলা', 'Banana', 'Hailu 2021', '10.17632/rjykr62kdh.1'),
    'papaya': ('papaya_leaf_disease_classification_bangladesh', 'পেঁপে', 'Papaya', 'Bangladesh', None),
    'guava': ('guava_disease_classification', 'পেয়ারা', 'Guava', 'fruits and leaves', None),
    'cotton': ('cotton_leaf_disease_classification_bangladesh_2', 'তুলা', 'Cotton', 'Bangladesh', None),
    'groundnut': ('groundnut_leaf_disease_classification', 'চিনাবাদাম', 'Groundnut', 'Sasmal et al. 2024', '10.17632/x6x5jkk873.2'),
    'ashgourd': ('ash_gourd_disease_classification', 'চালকুমড়া', 'Ash gourd', 'Jahan & Hasan 2025', '10.17632/zj4th6xvdp.2'),
    'lemon': ('lemon_leaf_disease_classification', 'লেবু', 'Lemon', '', None),
    'betel': ('betel_leaf_disease_classification_2', 'পান', 'Betel leaf', 'Hridoy et al. 2025', None),
    'turmeric': ('turmeric_leaf_disease_classification', 'হলুদ', 'Turmeric', '', None),
    'bean': ('bean_cowpea_leaf_disease_classification', 'শিম ও বরবটি', 'Bean and cowpea', 'Hasan et al. 2024, Bangladesh vegetable fields', None),
    'malabar': ('malabar_spinach_disease_classification', 'পুঁইশাক', 'Malabar spinach', 'Rahman et al. 2025', None),
    'cauliflower': ('cauliflower_leaf_disease_classification', 'ফুলকপি', 'Cauliflower', 'Durjoy et al. 2025, Bangladesh', '10.17632/x995snz7p3.1'),
    # added 9 Dec 2026 (about 64 GB of photos, every card cc-by-4.0); a '2' key is a second, separate collection of a
    # crop above, scored on its own (collections are not mixed, so a model cannot learn which collection a photo is from)
    'rice_bd': ('rice_disease_classification_bangladesh', 'ধান (বাংলাদেশ)', 'Rice (Bangladesh)', 'Bangladesh rice fields', '10.17632/vwv3nry3wr.1'),
    'eggplant': ('eggplant_disease_classification', 'বেগুন (পাতা)', 'Brinjal leaf', '', '10.17632/d3ypkphghb.2'),
    'brinjal_fruit': ('BrinjalFruitX_disease_classification', 'বেগুন (ফল)', 'Brinjal fruit', 'BrinjalFruitX', '10.17632/ngc58fsxgd.1'),
    'maize': ('maize_disease_classification', 'ভুট্টা', 'Maize', 'Tanzania (MLN, MSV)', '10.17632/fkw49mz3xs.1'),
    'sugarcane': ('sugarcane_leaf_disease_classification', 'আখ', 'Sugarcane', '', '10.17632/9twjtv92vk.1'),
    'okra': ('OkraDiseaseNet_disease_classification', 'ঢেঁড়স', 'Okra', 'OkraDiseaseNet', '10.17632/nh7zk4hv8z.1'),
    'radish': ('radish_leaf_disease_classification', 'মুলা', 'Radish', 'Bangladesh', '10.17632/s973cz2jcd.1'),
    'spinach': ('IDDMSLD_spinach_leaf_disease_classification', 'পালংশাক', 'Spinach', 'IDDMSLD', '10.17632/sy69db2nz5.2'),
    'watermelon': ('watermelon_disease_classification', 'তরমুজ', 'Watermelon', '', '10.17632/ntzym554jp.1'),
    'sunflower': ('sunflower_disease_classification', 'সূর্যমুখী', 'Sunflower', '', '10.17632/b83hmrzth8.1'),
    'soybean': ('soybean_leaf_disease_classification', 'সয়াবিন', 'Soybean', 'India', '10.17632/bshkvgbzpt.1'),
    'tomato': ('TOM2024_disease_classification', 'টমেটো', 'Tomato', 'TOM2024: 24 diseases, pests and disorders', '10.17632/3d4yg89rtr.1'),
    'potato2': ('potato_leaf_blight_classification', 'আলু (২)', 'Potato (second set)', 'early and late blight', '10.5281/zenodo.8286529'),
    'tea2': ('teaLeafBD_disease_classification', 'চা (২)', 'Tea (second set)', 'teaLeafBD, Bangladesh', '10.17632/744vznw5k2.4'),
    'groundnut2': ('groundnut_leaf_disease_classification_2', 'চিনাবাদাম (২)', 'Groundnut (second set)', '', '10.17632/22p2vcbxfk.3'),
    'turmeric2': ('turmeric_disease_classification', 'হলুদ (২)', 'Turmeric (second set)', 'leaves and rhizomes', '10.17632/g46dvrcvwn.2'),
    'papaya_bd': ('papaya_leaf_disease_classification_bd', 'পেঁপে (বাংলাদেশ)', 'Papaya (Bangladesh)', 'Bangladesh, 8 classes, Apache-2.0', ''),
    'betel_pribel': ('PriBel_betel_leaf_disease_classification', 'পান (প্রিবেল)', 'Betel (PriBel)', 'Bangladesh', '10.17632/btdym2t6mt.2'),
    'betel2': ('betel_leaf_disease_classification', 'পান (২)', 'Betel (second set)', '', '10.17632/g7fpgj57wc.2'),
    'maize_pest': ('corn_leaf_pest_classification', 'ভুট্টার পোকা', 'Maize pests', '8 pest classes', '10.17632/ymvghfcww7.1'),
    'maize2': ('corn_leaf_disease_classification', 'ভুট্টা (২)', 'Maize (second set)', '', '10.6084/M9.FIGSHARE.30264037.V6'),
    'maize_n': ('maize_nitrogen_deficiency_classification', 'ভুট্টা (নাইট্রোজেন ঘাটতি)', 'Maize nitrogen deficiency', 'nutrient deficiency', '10.17632/g7xnn2bm4g.1'),
    'pests_ct': ('CT_PestNet_crop_pest_classification', 'ফসলের পোকা (১০২)', 'Crop pests (102 kinds)', 'CT-PestNet', '10.6084/M9.FIGSHARE.31768954.V1'),
    'crop_pest': ('crop_pest_disease_classification', 'ফসলের রোগ ও পোকা', 'Crop pests and diseases (36)', 'cashew, cassava, maize, tomato', '10.17632/bwh3zbpkpv.1'),
    'hogplum': ('hog_plum_leaf_disease_classification', 'আমড়া', 'Hog plum', 'Bangladesh', '10.17632/yvtn2gp8zg.1'),
    'luffa': ('Luffa_disease_classification', 'ধুন্দুল', 'Sponge gourd', '', ''),
    'pepper': ('pepper_disease_pest_classification', 'মরিচ (রোগ ও পোকা)', 'Chili (diseases and pests)', '', '10.17632/tg3z7xxkdb.1'),
    'chili_virus': ('chili_pepper_virus_classification', 'মরিচ (ভাইরাস)', 'Chili (virus)', '', '10.5281/ZENODO.17901489'),
    'tea_sick': ('tea_sickness_classification', 'চা (৩)', 'Tea (third set)', '', '10.17632/J32XDT2FF5.2'),
    'tea_bd2': ('tea_leaf_disease_classification_bangladesh_2', 'চা (বাংলাদেশ ২)', 'Tea (Bangladesh, second)', 'Bangladesh', '10.17632/3X42RBJ8YV.1'),
    'rice_india': ('rice_leaf_disease_classification_india', 'ধান (ভারত)', 'Rice (India)', '', '10.17632/fwcj7stb8r.2'),
    'rice_2': ('rice_leaf_disease_classification_2', 'ধান (৩)', 'Rice (third set)', '', '10.5281/ZENODO.15817084'),
    'rice_uci': ('uci_rice_leaf_diseases_classification', 'ধান (ইউসিআই)', 'Rice (UCI)', '', '10.3233/IDT-170301'),
    'guava_bd': ('guava_disease_classification_bangladesh', 'পেয়ারা (বাংলাদেশ)', 'Guava (Bangladesh)', 'Bangladesh', '10.17632/x84p2g3k6z.1'),
    'guava_damage': ('guava_damage_classification', 'পেয়ারা (ক্ষতি)', 'Guava damage', '', '10.17632/5kptnn7ycr.1'),
    'bean_tz': ('bean_disease_classification_tanzania', 'শিম (তানজানিয়া)', 'Bean (Tanzania)', 'field photos', '10.5281/zenodo.8286126'),
    'soybean_mh': ('MH_SoyaHealthVision_disease_classification_leaf', 'সয়াবিন (২)', 'Soybean (second set)', '', '10.17632/hkbgh5s3b7.1'),
    'soybean_br': ('soybean_leaf_disease_classification_brazil', 'সয়াবিন (৩)', 'Soybean (third set)', 'Brazil', '10.17632/bycbh73438.1'),
    'soybean_insect': ('soybean_insect_classification', 'সয়াবিনের পোকা', 'Soybean insects', 'Brazil', '10.17632/bycbh73438.1'),
    'banana_tz': ('banana_disease_classification_tanzania', 'কলা (তানজানিয়া)', 'Banana (Tanzania)', 'field photos, CC0', '10.7910/DVN/LQUWXW'),
    'banana_pfsd': ('PFSD_Musa_banana_disease_classification', 'কলা (৩)', 'Banana (third set)', '', '10.17632/4wyymrcpyz.1'),
    'carambola': ('carambola_disease_classification', 'কামরাঙা', 'Carambola', '', '10.17632/f35jp46gms.1'),
    'blackgram2': ('black_gram_disease_classification', 'মাষকলাই (২)', 'Black gram (second set)', '', '10.17632/z55yrbmn2d.3'),
    'citrus': ('citrusuat_disease_classification', 'লেবুজাতীয়', 'Citrus', '', '10.5281/zenodo.8294078'),
    'citrus_fruit': ('citrus_fruit_leaf_disease_classification', 'লেবু (ফল ও পাতা)', 'Citrus (fruit and leaf)', '', '10.17632/3f83gxmv57.2'),
    'citrus_hlb': ('orange_leaf_HLB_classification', 'লেবুজাতীয় (গ্রিনিং)', 'Citrus greening (HLB)', '', ''),
    'tomato_tuta': ('tuta_absoluta_tomato_damage_classification', 'টমেটো (টুটা পোকা)', 'Tomato (Tuta absoluta damage)', '', '10.5281/ZENODO.4305416'),
    'tomato_leaf': ('tomato_leaf_disease', 'টমেটো (২)', 'Tomato (second set)', 'CC0', ''),
    'cauliflower2': ('VegNet_cauliflower_disease_classification', 'ফুলকপি (২)', 'Cauliflower (second set)', 'VegNet, Bangladesh', '10.17632/t5sssfgn2v.3'),
    'cotton2': ('cotton_disease_classification', 'তুলা (২)', 'Cotton (second set)', '', '10.17632/6HM6PC3Y43.2'),
    'taro': ('taro_leaf_disease_classification', 'কচু', 'Taro', '', '10.17632/HMDR3DZ3V6.4'),
    'potato3': ('potato_disease_classification', 'আলু (৩)', 'Potato (third set)', '', '10.17632/7VM7XSKFG4.2'),
    'plantcity': ('plantcity_leaf_disease_classification', 'নানা ফসল (১০৪)', 'Many crops (104 classes)', 'PlantCity', '10.17632/W8KH2XKSPX.4'),
    'plant_leaf22': ('plant_leaf_disease_classification', 'নানা ফসল (২২)', 'Many crops (22 classes)', '', '10.17632/n67gctmjyj.3'),
}
# 10 Dec 2026: 38 more open photo sets (about 110 GB, CC BY / CC0 / Apache), cloud only
NEW_DEC10 = {'papaya_bd', 'betel_pribel', 'betel2', 'maize_pest', 'maize2', 'maize_n', 'pests_ct', 'crop_pest', 'hogplum', 'luffa', 'pepper', 'chili_virus', 'tea_sick', 'tea_bd2', 'rice_india', 'rice_2', 'rice_uci', 'guava_bd', 'guava_damage', 'bean_tz', 'soybean_mh', 'soybean_br', 'soybean_insect', 'banana_tz', 'banana_pfsd', 'carambola', 'blackgram2', 'citrus', 'citrus_fruit', 'citrus_hlb', 'tomato_tuta', 'tomato_leaf', 'cauliflower2', 'cotton2', 'taro', 'potato3', 'plantcity', 'plant_leaf22'}
NEW_DEC9 = {'rice_bd', 'eggplant', 'brinjal_fruit', 'maize', 'sugarcane', 'okra', 'radish', 'spinach', 'watermelon', 'sunflower',
            'soybean', 'tomato', 'potato2', 'tea2', 'groundnut2', 'turmeric2'}

def fetch(repo):
    from huggingface_hub import snapshot_download
    d = DS / repo
    snapshot_download(repo_id=f'Project-AgML/{repo}', repo_type='dataset', local_dir=str(d), ignore_patterns=['augmented/*', '*augmented*'])
    return d

def names(d):
    head = (d / 'README.md').read_text().split('---')[1]
    out = []
    for line in head.split('names:')[1].splitlines()[1:]:
        line = line.strip()
        if not line.startswith("'"): break
        out.append(line.split(':', 1)[1].strip())
    return out

IMG = ('.jpg', '.jpeg', '.png', '.bmp', '.webp')

def label_of_path(path, cls):
    """The class a photo in a zip belongs to, from its folders: the deepest folder that names exactly one class
    ("earlyblt" also matches "Early_Blight": a name ending in "blt" matches its first part). None if no folder does."""
    keys = [(i, c.lower().strip("'\"")) for i, c in enumerate(cls)]
    for part in reversed([q.lower() for q in path.split('/')[:-1]]):
        hit = {i for i, c in keys if c and (c in part or (c.endswith('blt') and c[:-3] in part))}
        if len(hit) == 1: return hit.pop()
    return None

def zip_index(d, cls):
    """Photos in the set's zip files (some AgML sets ship one zip, no parquet): (zip, member, label) in a fixed order,
    and the folders whose photos could not be given a class, with counts. Nothing is unpacked to disk."""
    import zipfile, collections
    idx, skipped = [], collections.Counter()
    for zf in sorted(d.rglob('*.zip')):
        with zipfile.ZipFile(zf) as z:
            for m in sorted(z.namelist()):
                if not m.lower().endswith(IMG) or '__macosx' in m.lower() or 'augment' in m.lower(): continue
                lab = label_of_path(m, cls)
                if lab is None: skipped[m.rsplit('/', 1)[0]] += 1
                else: idx.append((zf, m, lab))
    return idx, skipped

def rows(d, batch=256, idx=None):
    """(image bytes, labels) a batch at a time, so a 4 GB set never sits in memory whole."""
    if idx is not None:   # photos read straight out of the zip
        import zipfile
        open_z = {}
        for a in range(0, len(idx), batch):
            part = idx[a:a + batch]
            out = []
            for zf, m, _ in part:
                z = open_z.get(zf) or open_z.setdefault(zf, zipfile.ZipFile(zf))
                out.append(z.read(m))
            yield out, [l for *_, l in part]
        for z in open_z.values(): z.close()
        return
    import pyarrow.parquet as pq
    for f in sorted(p for p in d.rglob('*.parquet') if 'augment' not in str(p).lower()):
        for b in pq.ParquetFile(f).iter_batches(batch_size=batch, columns=['image', 'label']):
            t = b.to_pydict()
            yield [im['bytes'] for im in t['image']], [int(l) for l in t['label']]

def features(images):
    import torch
    from torchvision import transforms as T
    from transformers import AutoModel
    dev = torch.device('cuda' if torch.cuda.is_available() else 'cpu' if os.environ.get('RICE_CPU') or not torch.backends.mps.is_available() else 'mps')   # cloud GPU, else the Mac's (CPU when it is busy)
    tf = T.Compose([T.Resize(256), T.CenterCrop(224), T.ToTensor(), T.Normalize([0.485, 0.456, 0.406], [0.229, 0.224, 0.225])])
    m = features.m = getattr(features, 'm', None) or AutoModel.from_pretrained(rr.MODEL).eval().to(dev)
    out = []; features.bad = []   # photos that cannot be decoded (e.g. a truncated file): left out and counted
    with torch.no_grad():
        for i in range(0, len(images), 16):
            ims = []
            for j, b in enumerate(images[i:i + 16]):
                try:
                    im = Image.open(io.BytesIO(b)); im.draft('RGB', (512, 512)); ims.append(im.convert('RGB'))
                except Exception:
                    features.bad.append(i + j); ims.append(Image.new('RGB', (224, 224)))   # placeholder row, dropped below
            h = m(pixel_values=torch.stack([tf(x) for x in ims]).to(dev)).last_hidden_state
            out.append(torch.cat([h[:, 0], h[:, 1:].mean(1)], 1).float().cpu().numpy())
    return np.concatenate(out)

def score(X, y, classes):
    Z = (X / np.linalg.norm(X, axis=1, keepdims=True)).astype(np.float32); par = np.arange(len(Z))
    def find(i):
        while par[i] != i: par[i] = par[par[i]]; i = par[i]
        return i
    for a in range(0, len(Z), 2048):   # near-duplicates (cosine > 0.95), a block of rows at a time
        S = Z[a:a + 2048] @ Z.T
        for i, j in zip(*np.where(S > 0.95)):
            if a + i < j: par[find(a + i)] = find(j)
    roots = np.array([find(i) for i in range(len(Z))]); groups = np.unique(roots)
    perm = {r: k for k, r in enumerate(np.random.default_rng(5).permutation(groups))}
    gid = np.array([perm[r] for r in roots]); fold = gid % 5
    pred, conf, cuts = np.zeros(len(y), int), np.zeros(len(y)), [None] * len(y)
    for k in range(5):
        tr, te = fold != k, fold == k
        sc, lr, C, cut = rr.fit(X[tr], y[tr], groups=gid[tr])
        p = lr.predict_proba(sc.transform(X[te])); pred[te] = lr.classes_[p.argmax(1)]; conf[te] = p.max(1)
        for i in np.where(te)[0]: cuts[i] = cut
    r = rr.report(y, pred, conf, cuts, classes); r['duplicatesGrouped'] = int(len(Z) - len(groups))
    return r

def write_extra(EXTRA):
    for t, crops in EXTRA.items():
        f = OUT.with_name(f'crop_disease_results_{round(t * 100)}.json')
        json.dump(dict(status='MODEL', generated=datetime.datetime.now(datetime.UTC).isoformat(timespec='seconds'), target=t,
                       ran_on=os.environ.get('AGROS_RAN_ON') or 'kaggle', backbone=rr.MODEL,
                       method=f'same features and folds as crop_disease_results.json; cut-off chosen inside training folds ({t:.0%} target)',
                       crops=crops), open(f, 'w'), indent=1, ensure_ascii=False)
        log('wrote', f)

if __name__ == '__main__':
    # Big datasets (over 0.7 GB each, about 19 GB together) run only when named, to spare the laptop's disk and heat;
    # they are better run on a cloud GPU (Colab/Kaggle).
    BIG = {'cauliflower', 'papaya', 'turmeric', 'guava', 'ashgourd', 'bean', 'malabar'}
    want = sys.argv[1:] or [k for k in CROPS if k not in BIG and k not in NEW_DEC9 and k not in NEW_DEC10]   # the Dec 9 sets: name them (cloud only)
    res = json.loads(OUT.read_text())['crops'] if OUT.exists() else {}
    EXTRA = {}
    EXTRA_NOTES = {}
    for key in want:
        repo, bn, en, note, doi = CROPS[key]
        try:
            d = fetch(repo); cls = names(d)
            import pyarrow.parquet as pq
            pqs = sorted(p for p in d.rglob('*.parquet') if 'augment' not in str(p).lower())
            idx = None
            if pqs:
                y = np.array([l for f in pqs for l in pq.read_table(f, columns=['label'])['label'].to_pylist()])
            else:   # a set shipped as a zip of class folders (potato2)
                idx, skipped = zip_index(d, cls)
                y = np.array([l for *_, l in idx])
                log(key, 'read from zip;', 'folders with no class left out:', dict(skipped.most_common(10)) or 'none')
                if skipped: EXTRA_NOTES.setdefault(key, {})['zipPhotosWithNoClass'] = int(sum(skipped.values()))
            # AGROS_MAX_PER_CLASS: a fixed random sample of at most that many photos per class (seed 5), for sets too big
            # for one 12-hour CPU session (potato2 58,709 photos, pests_ct 75,222); recorded in the result as a sample
            cap = int(os.environ.get('AGROS_MAX_PER_CLASS', '0') or 0)
            pick = None
            if cap:
                g = np.random.default_rng(5)
                sel = np.sort(np.concatenate([np.sort(g.permutation(np.where(y == c)[0])[:cap]) for c in np.unique(y)]))
                if len(sel) < len(y):
                    EXTRA_NOTES.setdefault(key, {})['sample'] = {'photosUsed': int(len(sel)), 'photosInSet': int(len(y)), 'maxPerClass': cap, 'seed': 5}
                    pick = sel; y = y[sel]
                    if idx is not None: idx = [idx[i] for i in sel]; pick = None   # zip: read only the chosen photos
            classes = [cls[i] for i in range(len(cls))]
            log(key, len(y), 'photos', {classes[c]: int((y == c).sum()) for c in np.unique(y)})
            cache = CACHE / f'{key}_{len(y)}.npy'
            bad_f = cache.with_suffix('.bad.npy')
            if cache.exists():
                X = np.load(cache); bad = np.load(bad_f).tolist() if bad_f.exists() else []
            else:
                parts, bad, off = [], [], 0
                want_i = set(pick.tolist()) if pick is not None else None; seen = 0
                for b, _ in rows(d, idx=idx):
                    if want_i is not None:   # parquet sample: keep only the chosen rows of this batch, in order
                        b2 = [x for j, x in enumerate(b) if seen + j in want_i]; seen += len(b); b = b2
                        if not b: continue
                    parts.append(features(b)); bad += [off + i for i in features.bad]; off += len(b)
                X = np.concatenate(parts); np.save(cache, X); np.save(bad_f, np.array(bad, int))
            if bad:   # unreadable photos leave both the features and the labels
                keep = np.ones(len(y), bool); keep[bad] = False; X, y = X[keep], y[keep]; log(key, len(bad), 'unreadable photos left out')
            if os.environ.get('DELETE_AFTER'):   # cloud disk: keep the features, drop the photos
                import shutil; shutil.rmtree(d, ignore_errors=True)
            r = score(X, y, classes)
            # the same features scored at stricter bars too (AGROS_EXTRA_TARGETS="0.97,0.99"), each into its own file
            for t in [float(v) for v in os.environ.get('AGROS_EXTRA_TARGETS', '').split(',') if v.strip()]:
                keep_t, rr.TARGET = rr.TARGET, t
                try: EXTRA.setdefault(t, {})[key] = dict(bn=bn, en=en, dataset=f'Project-AgML/{repo}', license='CC BY 4.0', photos=int(len(y)), classes=classes, **score(X, y, classes), **EXTRA_NOTES.get(key, {}))
                finally: rr.TARGET = keep_t
            if os.environ.get('AGROS_KEEP_FEATURES'):   # so a later re-score needs no GPU and no photos
                kf = pathlib.Path(os.environ['AGROS_KEEP_FEATURES']); kf.mkdir(parents=True, exist_ok=True)
                np.save(kf / f'{key}_X.npy', X.astype(np.float16)); np.save(kf / f'{key}_y.npy', y)
            res[key] = dict(bn=bn, en=en, dataset=f'Project-AgML/{repo}', license='CC BY 4.0', source=note, doi=doi,
                            photos=int(len(y)), classes=classes, **r, **({'unreadableLeftOut': len(bad)} if bad else {}), **EXTRA_NOTES.get(key, {}))
            log(key, 'all photos', r['accuracy'], 'when sure', r['whenSure']['accuracy'], 'on', r['whenSure']['share'])
        except Exception as e:   # one bad dataset does not stop the others; it is reported, not hidden
            res[key] = dict(bn=bn, en=en, dataset=f'Project-AgML/{repo}', error=str(e)[:300]); log(key, 'FAILED', e)
        json.dump(dict(status='MODEL', generated=datetime.datetime.now(datetime.UTC).isoformat(timespec='seconds'),
                       ran_on=__import__('os').environ.get('AGROS_RAN_ON') or (('kaggle T4' if __import__('torch').cuda.is_available() else 'kaggle CPU') if os.environ.get('KAGGLE_KERNEL_RUN_TYPE') else f'local {platform.machine()}'), backbone=rr.MODEL,
                       method='frozen DINOv2-base (CLS + mean patch), logistic regression, 5 grouped folds; cut-off for answering when sure chosen inside training folds, inner folds grouped by near-duplicates too (' + f'{rr.TARGET:.0%} target)', target=rr.TARGET,
                       caveat='one published dataset per crop: scores are within that collection and will be lower on photos from other fields, cameras and seasons',
                       crops=res), open(OUT, 'w'), indent=1, ensure_ascii=False)
        write_extra(EXTRA)
        # AGROS_COPY_TO (Kaggle: /kaggle/working): copy the results there after every crop, so a job stopped at the
        # 12-hour limit keeps the crops it finished (the copy at the end of the job alone lost them)
        if os.environ.get('AGROS_COPY_TO'):
            import shutil
            for f in OUT.parent.glob('crop_disease_results*.json'): shutil.copy(f, os.environ['AGROS_COPY_TO'])
    log('wrote', OUT)
