"""Phone-sized crop doctor models for crops the tomato model does not cover, trained like run_doctor.py (MobileNetV3-Large,
ImageNet start, head first then the whole network, field-style augmentation) and exported to ONNX for the phone.
Data (photo folders, one folder per class; both read from Kaggle, where the job attaches them):
  wheat    kushagra3204/wheat-plant-diseases (CC0-1.0): 14,155 field photos, 15 diseases and pests plus healthy,
           including wheat blast (Bangladesh's 2016 outbreak) and aphid.
  mustard  ruhul20/mustard-flea-beetle-dataset (MIT): flea beetle damage on mustard, healthy / flea beetle (its three grades as one).
           Plus aphid photos from IP102 (other host plants). No open set has white rust or Alternaria blight on
           mustard; add your own with AGROS_EXTRA_MUSTARD (see extra_part) and the model learns them on the next run.
Honest test, fixed before training:
  * photos are pooled and grouped by a 64-bit difference hash, so a photo and its copies (resized, recompressed, or
    the same file in the source's train and test folders) always land in the same split;
  * groups are split 70 / 15 / 15 into train, validation and test with a fixed seed;
  * validation picks the epoch and the confidence cut-off (the lowest at which >= 95% of the answered validation photos
    were right, with at least 30 answered); the test photos are scored once, at that cut-off, after training ends.
  The test photos come from the same dataset as the training photos (same places and cameras), so read the score as an
  upper bound for a farmer's own field photo, not as a field trial.
Each class is capped at AGROS_MAX_PER_CLASS photos (default 2500, seeded), so mustard's 32,400 healthy photos do not
drown the three damage classes.
Writes src/data/models/colab/doctor_<crop>_results.json and public/models/doctor/<crop>_doctor.onnx + <crop>_labels.json.
Run (GPU): python notebooks/local/run_doctor_crops.py wheat mustard     (AGROS_DATA=/kaggle/input on Kaggle)"""
import json, os, re, sys, time, pathlib, datetime, platform
import numpy as np, torch, torch.nn as nn
from PIL import Image
from torch.utils.data import Dataset, DataLoader
from torchvision import models, transforms as T
from sklearn.metrics import confusion_matrix

ROOT = pathlib.Path(os.environ.get('AGROS_ROOT') or pathlib.Path(__file__).resolve().parents[2])
DATA = pathlib.Path(os.environ.get('AGROS_DATA') or ('/kaggle/input' if os.path.isdir('/kaggle/input') else ROOT / '.cache' / 'datasets'))
OUT = ROOT / 'src' / 'data' / 'models' / 'colab'
EXPORT = ROOT / 'public' / 'models' / 'doctor'
IMG = int(os.environ.get('AGROS_IMG', '224'))
CACHE_PX = max(256, round(IMG * 1.15))   # cached short side: never smaller than the network's input (a 320 run once read 256 px photos)
CACHE = ROOT / '.cache' / f'doctor_crops_{CACHE_PX}'
COPY_TO = os.environ.get('AGROS_COPY_TO')
SEED, TARGET, MIN_ANSWERED = 7, 0.95, 30
# the network: mnv3 (MobileNetV3-Large, 17 MB), effb2 (EfficientNet-B2, 35 MB), effv2s (EfficientNetV2-S, 80 MB) or
# convnext_t (ConvNeXt-Tiny, 110 MB; its Linear layers shrink to int8 on export, about 30 MB)
ARCH = os.environ.get('AGROS_ARCH', 'mnv3')
BATCH = int(os.environ.get('AGROS_BATCH', '64'))
# augmentation: 'field' (wide crops, zoom out, blur, light, colour, erased patches: a farmer's photo, not a dataset's) or 'basic'
AUG = os.environ.get('AGROS_AUG', 'basic')
LR_FINE = float(os.environ.get('AGROS_LR_FINE', '1e-4'))
MAX_PER_CLASS = int(os.environ.get('AGROS_MAX_PER_CLASS', '2500'))
EPOCHS_HEAD, EPOCHS_FINE = int(os.environ.get('AGROS_EPOCHS_HEAD', '2')), int(os.environ.get('AGROS_EPOCHS_FINE', '8'))
DEV = torch.device('cuda' if torch.cuda.is_available() else 'mps' if torch.backends.mps.is_available() else 'cpu')
WORKERS = int(os.environ.get('AGROS_WORKERS') or (4 if DEV.type == 'cuda' else 0))   # macOS workers re-run the script (spawn); Linux forks; AGROS_WORKERS overrides (local GPU PCs)
MEAN, STD = [0.485, 0.456, 0.406], [0.229, 0.224, 0.225]
CUTS = [0.5, 0.6, 0.7, 0.8, 0.85, 0.9, 0.95]
t0 = time.time()
log = lambda *a: print(f'[{time.time() - t0:6.0f}s]', *a, flush=True)

# folder name -> class: lower case, the source's split suffix removed ("aphid_test" -> "aphid")
# (also with stray characters after the suffix: wheat's "blast_test" folder came through unmerged in two runs)
norm = lambda name: re.sub(r'[\W_]*(train|test|valid|val|training|testing)[\W_\d]*$', '', name.strip().lower()).replace(' ', '_')
# IP102 (Wu et al., CVPR 2019; 75,222 photos, 102 pests): folders are numbered 0-101 in classes.txt order. Only the pests of
# Bangladesh's field crops are kept, under one name each; the aphid species are pooled as "aphid".
IP102_BD = {0: 'rice_leaf_roller', 1: 'rice_leaf_caterpillar', 2: 'paddy_stem_maggot', 3: 'stem_borer', 4: 'stem_borer',
            5: 'rice_gall_midge', 6: 'rice_stemfly', 7: 'brown_planthopper', 8: 'whitebacked_planthopper',
            9: 'small_brown_planthopper', 10: 'rice_water_weevil', 11: 'green_leafhopper', 12: 'thrips', 13: 'rice_hispa_or_shell_pest',
            15: 'mole_cricket', 18: 'cutworm', 19: 'cutworm', 20: 'cutworm', 21: 'red_spider_mite', 22: 'corn_borer', 23: 'armyworm',
            24: 'aphid', 27: 'aphid', 28: 'aphid', 29: 'aphid', 89: 'aphid', 90: 'aphid', 91: 'aphid',
            37: 'flea_beetle', 38: 'cabbage_armyworm', 39: 'beet_armyworm', 54: 'thrips', 56: 'cabbage_butterfly',
            71: 'whitefly', 84: 'fruit_fly', 86: 'spodoptera_litura', 101: 'leafhopper'}
ip102 = lambda only=None: dict(kind='folder', slug='ip02-dataset', source='rtlmhjbn/ip02-dataset (IP102, Wu et al. 2019)',
                               licence='research use (copyright authors)', keep=lambda p: '/classification/' in p.as_posix(),
                               cls=lambda f: (lambda c: c if c and (only is None or c in only) else None)(IP102_BD.get(int(f.parent.name)) if f.parent.name.isdigit() else None))
# rice: three Bangladeshi sets, their spellings merged; "Rice" and "Insect" (no disease named) are left out
RICE = {'browon_spot': 'brown_spot', 'leaf_scaled': 'leaf_scald', 'shath_blight': 'sheath_blight', 'rice_turgro': 'tungro',
        'rice_tungro': 'tungro', 'rice_blast': 'blast', 'leaf_blast': 'blast', 'rice_leaffolder': 'leaf_folder', 'rice_stripes': 'stripe_virus',
        'rice': None, 'insect': None}
RICE.update({'narrow_brown_leaf_spot': 'narrow_brown_spot', 'rice_hispa': 'hispa', 'healthy_rice_leaf': 'healthy',
             'brownspot': 'brown_spot', 'leafblast': 'blast'})
rice_name = lambda f: (lambda c: RICE.get(c, c))(norm(f.parent.name))
hf = lambda repo, alias=None: dict(kind='hf', repo=repo, source=f'huggingface.co/datasets/Project-AgML/{repo}', licence='CC-BY-4.0', alias=alias or {})
def wheat_name(f):
    """Other wheat sets' folder names -> this model's classes; anything else (nitrogen deficiency, unlabelled) is left out."""
    n = norm(f.parent.name).replace('_', '')
    for words, c in ((('healthy', 'control'), 'healthy'), (('blast',), 'blast'), (('leafrust', 'brownrust', 'diseased'), 'brown_rust'),
                     (('stemrust', 'blackrust'), 'black_rust'), (('yellowrust', 'striperust'), 'yellow_rust'), (('septoria',), 'septoria')):
        if any(w in n for w in words): return c
    return None
# a farmer's photo is not one dataset's photo: wheat also learns from Ethiopia's rust fields (CGIAR), Bangladesh's wheat
# blast spikes and two more rust sets; olyadgetch/wheat-leaf-dataset (Ethiopia) stays out as the field check
WHEAT_MORE = [
    dict(kind='folder', slug='cgiar-computer-vision-for-crop-disease', source='shadabhussain/cgiar-computer-vision-for-crop-disease (CGIAR / Zindi, Ethiopia)',
         licence='as published on Kaggle', keep=lambda p: '/train/' in p.as_posix().lower(), cls=wheat_name),
    dict(kind='folder', slug='wheat-blast-new-dataset-train-val-test', source='salmaneunus/wheat-blast-new-dataset-train-val-test (Bangladesh)',
         licence='as published on Kaggle', cls=wheat_name),
    dict(kind='folder', slug='wheat-disease-dataset-small', source='yasserhessein/wheat-disease-dataset-small', licence='as published on Kaggle', cls=wheat_name),
    dict(kind='folder', slug='wheat-nitrogen-deficiency-and-leaf-rust-image', source='jocelyndumlao/wheat-nitrogen-deficiency-and-leaf-rust-image (Mendeley)',
         licence='CC-BY-4.0', keep=lambda p: 'leafrust' in p.as_posix().lower().replace('_', ''), cls=wheat_name),
]
CROPS = {
    'wheat': dict(bn='গম', en='Wheat', parts=[dict(kind='folder', slug='wheat-plant-diseases', source='kushagra3204/wheat-plant-diseases', licence='CC0-1.0'),
                                            # AGROS_WHEAT_MORE=0 leaves the four extra sets out: with them, v5w called most
                                            # independent Ethiopian leaves "blast" (a source shortcut)
                                            *(WHEAT_MORE if os.environ.get('AGROS_WHEAT_MORE', '1') != '0' else [])]),
    # flea beetle severity (Bangladesh's mustard set) plus aphids from IP102: no open set of aphids on mustard exists, so these
    # are aphid photos from other host plants, and the record says so
    'mustard': dict(bn='সরিষা', en='Mustard', parts=[
        # its mild / moderate / severe grades are one class: one photo could not tell them apart (round 2: 57-75% right),
        # and how bad the attack is comes from how much of the field is hit, not from one leaf
        dict(kind='folder', slug='mustard-flea-beetle-dataset', source='ruhul20/mustard-flea-beetle-dataset', licence='MIT',
             keep=lambda p: '/classification/' in p.as_posix(),
             cls=lambda f: (lambda c: 'flea_beetle' if c in ('mild', 'moderate', 'severe') else c)(norm(f.parent.name))),
        ip102({'aphid'})]),
    'lentil': dict(bn='মসুর', en='Lentil', parts=[hf('lentil_disease_classification', {'normal': 'healthy', 'lentil_rust': 'rust'})]),
    # plus Paddy Doctor (Petchiammal et al. 2023): 10,407 labelled field photos from Tamil Nadu; its unlabelled test folder is left out
    'rice': dict(bn='ধান', en='Rice', parts=[hf('rice_disease_classification_bangladesh', RICE), hf('rice_leaf_disease_classification_bd', RICE),
                                            hf('Dhan-Shomadhan_rice_leaf_disease_classification', RICE),
                                            dict(kind='folder', slug='paddy-doctor', source='imbikramsaha/paddy-doctor (Paddy Doctor, Petchiammal et al. 2023)',
                                                 licence='CC0-1.0 (as published on Kaggle)', keep=lambda p: '/train_images/' in p.as_posix(),
                                                 cls=lambda f: (lambda c: RICE.get(c, c))({'normal': 'healthy'}.get(norm(f.parent.name), norm(f.parent.name)))),
                                            # Bangladesh field photos, 2023 (busy backgrounds, as a farmer takes them); its Testing folder is the field check
                                            dict(kind='folder', slug='rice-leaf-diseases-dataset', source='raihan150146/rice-leaf-diseases-dataset (Bangladesh, 2023)',
                                                 licence='as published on Kaggle', keep=lambda p: '/testing data/' not in p.as_posix().lower(), cls=lambda f: rice_name(f)),
                                            # phone photos taken in rice fields (brown spot, hispa, leaf blast, healthy)
                                            dict(kind='folder', slug='riceleafs', source='shayanriyaz/riceleafs', licence='as published on Kaggle',
                                                 cls=lambda f: rice_name(f))]),
    # insects of Bangladesh's field crops, for any crop: "which pest is this?"
    'pest': dict(bn='পোকা', en='Crop pests', parts=[ip102()]),
}


# Six more crops (Dec 2026). Only each set's original photos: its "Augmented" folders hold rotated and recoloured copies
# of the same leaves, which would sit on both sides of the split (dhash groups exact copies only) and inflate the test.
def named(alias):
    """folder name -> class through `alias` (None leaves the photo out); a folder not in alias keeps its own name."""
    return lambda f: (lambda c: alias.get(c, c))(norm(f.parent.name))
no_aug = lambda p: 'augment' not in p.as_posix().lower()
CROPS.update({
    # MangoLeafBD (Ahmed et al. 2023, Bangladesh): 4,000 photos of 8 classes, 500 each
    'mango': dict(bn='আম', en='Mango', parts=[
        dict(kind='folder', slug='mango-leaf-disease-dataset', source='aryashah2k/mango-leaf-disease-dataset (MangoLeafBD, Bangladesh)',
             licence='CC BY-NC 4.0', cls=named({}))]),
    # potato leaves photographed in the field, not on a table (uncontrolled light and background); its classes are the
    # kind of cause (bacteria, fungi, virus, pest, nematode) except Phytophthora, which is late blight
    'potato': dict(bn='আলু', en='Potato', parts=[
        dict(kind='folder', slug='field-based-potato-leaf-disease-dataset', source='srkuhin/field-based-potato-leaf-disease-dataset (uncontrolled field photos)',
             licence='Apache-2.0', cls=named({'phytopthora': 'late_blight', 'bacteria': 'bacterial', 'fungi': 'fungal', 'virus': 'viral'}))]),
    # PlantVillage and PlantDoc maize leaves (northern leaf blight, common rust, gray leaf spot, healthy)
    'maize': dict(bn='ভুট্টা', en='Maize', parts=[
        dict(kind='folder', slug='corn-or-maize-leaf-disease-dataset', source='smaranjitghose/corn-or-maize-leaf-disease-dataset (PlantVillage + PlantDoc)',
             licence='copyright authors (as published on Kaggle)', cls=named({'blight': 'leaf_blight'}))]),
    # Bangladesh eggplant field photos, original images only (392); BELDD's test folder stays out as the field check
    'eggplant': dict(bn='বেগুন', en='Eggplant', parts=[
        dict(kind='folder', slug='eggplant-disease-recognition-dataset', source='kamalmoha/eggplant-disease-recognition-dataset (Bangladesh), original images',
             licence='not stated on Kaggle', keep=no_aug,
             cls=named({'healthy_leaf': 'healthy', 'insect_pest_disease': 'insect_pest', 'leaf_spot_disease': 'leaf_spot',
                        'mosaic_virus_disease': 'mosaic_virus', 'small_leaf_disease': 'little_leaf', 'white_mold_disease': 'white_mold',
                        'wilt_disease': 'wilt', 'eggplant_disease_recognition_dataset': None})),
        # round 2: a second Bangladeshi set, its de-duplicated "Cleaned" folders only (no augmented copies); photos that
        # repeat the first set fall into the same difference-hash group, so they never sit on both sides of the split
        dict(kind='folder', slug='eggplant-leaf-disease-dataset-from-bangladesh', source='ohmahler91/eggplant-leaf-disease-dataset-from-bangladesh, Cleaned folders',
             licence='not stated on Kaggle', keep=lambda p: '/cleaned/' in p.as_posix().lower(),
             cls=named({'healthy_leaf': 'healthy', 'insect_pest_disease': 'insect_pest', 'leaf_spot_disease': 'leaf_spot',
                        'mosaic_virus_disease': 'mosaic_virus', 'white_mold_disease': 'white_mold', 'wilt_disease': 'wilt',
                        'cleaned': None, 'train': None, 'val': None, 'test': None}))]),
    # two Bangladeshi banana sets, original photos only; black, yellow and unnamed Sigatoka are one class (one leaf photo
    # does not separate them reliably, and the advice is the same)
    'banana': dict(bn='কলা', en='Banana', parts=[
        dict(kind='folder', slug='bananalsd', source='shifatearman/bananalsd (BananaLSD, Bangladesh), OriginalSet', licence='CC-BY-SA-4.0',
             keep=lambda p: '/originalset/' in p.as_posix().lower(), cls=named({})),
        dict(kind='folder', slug='banana-disease-recognition-dataset', source='sujaykapadnis/banana-disease-recognition-dataset (Bangladesh), original images',
             licence='CC BY 4.0', keep=no_aug,
             cls=named({'banana_black_sigatoka_disease': 'sigatoka', 'banana_yellow_sigatoka_disease': 'sigatoka',
                        'banana_bract_mosaic_virus_disease': 'bract_mosaic_virus', 'banana_healthy_leaf': 'healthy',
                        'banana_insect_pest_disease': 'insect_pest', 'banana_moko_disease': 'moko', 'banana_panama_disease': 'panama_wilt',
                        'original_images': None}))]),
    # chili leaves (Indonesia, 500 photos); the Ponorogo set stays out as the field check
    'chili': dict(bn='মরিচ', en='Chili', parts=[
        dict(kind='folder', slug='chili-plant-disease', source='dhenyd/chili-plant-disease (Indonesia)', licence='not stated on Kaggle', cls=named({})),
        # round 2: a second chili set with the same five classes
        dict(kind='folder', slug='chili-leaf-disease-image-dataset', source='crewsat/chili-leaf-disease-image-dataset', licence='not stated on Kaggle',
             cls=named({'curl': 'leaf_curl', 'spot': 'leaf_spot', 'yellowfish': 'yellowish', 'train': None, 'test': None, 'validation': None,
                        'chili_leaf_disease_dataset': None}))]),
})
NEW_CROP_SETS = ['aryashah2k/mango-leaf-disease-dataset', 'srkuhin/field-based-potato-leaf-disease-dataset',
                 'smaranjitghose/corn-or-maize-leaf-disease-dataset', 'kamalmoha/eggplant-disease-recognition-dataset',
                 'shifatearman/bananalsd', 'sujaykapadnis/banana-disease-recognition-dataset', 'dhenyd/chili-plant-disease',
                 # field checks only, never trained on
                 'shuvokumarbasak4004/the-mango-leaf-disease-classification-dataset', 'soysob/preprocessed-dataset',
                 'abdulrosyidkun/chili-leaf-disease-ponorogo-east-java',
                 # round 2: more training sources, and field checks never trained on
                 'ohmahler91/eggplant-leaf-disease-dataset-from-bangladesh', 'crewsat/chili-leaf-disease-image-dataset',
                 'rayhanarlistya/banana-leaf-disease-dataset-v4', 'qramkrishna/corn-leaf-infection-dataset', 'mdrezaulkarimkyau/brinjal-leaf-dataset']
# "Is this the crop the farmer chose, or a crop photo at all?": every crop's photos under the crop's name, insects, other
# plants and everyday things, so the phone can say "this does not look like wheat" before it names a wheat disease
as_ = lambda part, name: {**part, 'cls': (lambda f, c0=part.get('cls'), n=name: n if (c0 is None or c0(f)) else None)}
# Caltech-256 object classes that are plants are left out of "not a plant"
CALTECH_PLANTS = ('bonsai', 'cactus', 'fern', 'flower', 'grapes', 'hibiscus', 'palm', 'mushroom', 'sunflower', 'tomato',
                  'watermelon', 'corn', 'strawberry', 'iris', 'leaf', 'tree', 'plant')
CROPS['gate'] = dict(bn='ফসল যাচাই', en='Crop check', parts=[
    *[as_(p, c) for c in ('rice', 'wheat', 'lentil') for p in CROPS[c]['parts']],
    as_(CROPS['mustard']['parts'][0], 'mustard'),
    *[as_(p, c) for c in ('mango', 'potato', 'maize', 'eggplant', 'banana', 'chili') for p in CROPS[c]['parts']],
    as_(ip102(), 'insect'),
    # PlantVillage potato leaves are potato too; bell pepper is not chili, so it stays "another plant"
    dict(kind='folder', slug='plantdisease', source='emmarex/plantdisease (PlantVillage: tomato, pepper, potato)', licence='as published on Kaggle',
         cls=lambda f: 'tomato' if 'tomato' in f.parent.name.lower() else 'potato' if 'potato' in f.parent.name.lower() else 'other_plant'),
    dict(kind='folder', slug='caltech256', source='jessicali9530/caltech256 (Caltech-256, Griffin et al. 2007)', licence='research use',
         cls=lambda f: None if any(w in f.parent.name.lower() for w in CALTECH_PLANTS) or 'clutter' in f.parent.name.lower() else 'not_plant'),
])

# Field check: photos from other farms and cameras that the model never trains on, scored after training (folder -> class;
# None = a problem this model does not know: every sure answer there is a false alarm). Not used to pick anything.
FIELD = {
    'rice': [dict(slug='rice-leaf-diseases', source='vbookshelf/rice-leaf-diseases (UCI, India)',
                  map={'bacterial_leaf_blight': 'bacterial_leaf_blight', 'brown_spot': 'brown_spot', 'leaf_smut': None}),
             dict(slug='rice-leaf-diseases-dataset', source='raihan150146/rice-leaf-diseases-dataset, Testing folder only (Bangladesh, 2023)', map='auto',
                  keep=lambda p: '/testing data/' in p.as_posix().lower())],
    'wheat': [dict(slug='wheat-leaf-dataset', source='olyadgetch/wheat-leaf-dataset (Ethiopia)',
                   map={'healthy': 'healthy', 'septoria': 'septoria', 'stripe_rust': 'yellow_rust'})],
    # a second mango set: its rust is a problem the mango model does not know, so a sure answer there is a false alarm
    'mango': [dict(slug='the-mango-leaf-disease-classification-dataset', source='shuvokumarbasak4004/the-mango-leaf-disease-classification-dataset, test folder',
                   keep=lambda p: '/test/' in p.as_posix().lower(),
                   map={'anthracnose_fungal_leaf_disease_mango': 'anthracnose', 'healthy': 'healthy', 'rust_leaf_disease_mango': None})],
    # BELDD (Bangladesh): its test folder only (its train folder holds augmented copies)
    'eggplant': [dict(slug='preprocessed-dataset', source='soysob/preprocessed-dataset (BELDD, Bangladesh), test folder',
                      keep=lambda p: '/test/' in p.as_posix().lower(),
                      map={'cercospora_leaf_spot': 'leaf_spot', 'healthy': 'healthy', 'insect_disease': 'insect_pest',
                           'mosaic_virus_disease': 'mosaic_virus', 'wilt_disease': 'wilt', 'phomopsis_blight': None, 'powdery_mildew': None}),
                 dict(slug='brinjal-leaf-dataset', source='mdrezaulkarimkyau/brinjal-leaf-dataset (Bangladesh), Test folder, healthy leaves only',
                      keep=lambda p: '/test/' in p.as_posix().lower(), map={'healthy': 'healthy', 'fresh_brinjal_leaf': 'healthy'})],
    # round 2 field checks: only folders that name one of the model's classes are scored
    'banana': [dict(slug='banana-leaf-disease-dataset-v4', source='rayhanarlistya/banana-leaf-disease-dataset-v4',
                    map={'cordana': 'cordana', 'healthy': 'healthy', 'panama_disease': 'panama_wilt', 'yellow_and_black_sigatoka': 'sigatoka'})],
    'maize': [dict(slug='corn-leaf-infection-dataset', source='qramkrishna/corn-leaf-infection-dataset (India), healthy leaves only',
                   map={'healthy': 'healthy'})],
    'chili': [dict(slug='chili-leaf-disease-ponorogo-east-java', source='abdulrosyidkun/chili-leaf-disease-ponorogo-east-java (Indonesia)',
                   map={'healthy': 'healthy', 'health': 'healthy', 'curly': 'leaf_curl', 'leaf_spot': 'leaf_spot', 'yellow_light': 'yellowish'})],
}
EXT = ('.jpg', '.jpeg', '.png', '.bmp', '.webp')

# ---- Round 3 (Dec 2026): more public photos for the ten crops on the Crop Doctor page, found by searching Kaggle and
# Hugging Face per crop. A new set's folders are read by keyword into the crop's own classes (CANON); a folder that names
# none of them is left out and counted, never guessed. Augmented, annotated (boxes drawn on), mask and segmentation
# folders are left out: they repeat or alter the same leaves. Photos repeated across sets share a difference-hash
# group, so a copy never sits on both sides of the split, and the field check drops near-copies of training photos.
CANON = {
    'rice': [(('narrowbrown',), 'narrow_brown_spot'), (('leafstreak',), 'bacterial_leaf_streak'),
             (('bacterialleafblight', 'bacterialblight', 'blb'), 'bacterial_leaf_blight'), (('brownspot',), 'brown_spot'),
             (('sheathblight',), 'sheath_blight'), (('blast',), 'blast'), (('scald',), 'leaf_scald'), (('hispa',), 'hispa'),
             (('tungro',), 'tungro'), (('leaffolder', 'leafroller'), 'leaf_folder'), (('healthy', 'normal'), 'healthy')],
    'wheat': [(('healthy', 'control'), 'healthy'), (('blast',), 'blast'), (('leafrust', 'brownrust'), 'brown_rust'),
              (('stemrust', 'blackrust'), 'black_rust'), (('yellowrust', 'striperust'), 'yellow_rust'), (('septoria',), 'septoria'),
              (('aphid',), 'aphid'), (('mildew',), 'mildew'), (('smut',), 'smut'), (('mite',), 'mite'), (('stemfly',), 'stem_fly'),
              (('fusarium', 'headblight', 'scab'), 'fusarium_head_blight'), (('tanspot',), 'tan_spot'),
              (('rootrot',), 'common_root_rot'), (('leafblight',), 'leaf_blight')],
    'tomato': [(('healthy',), 'healthy'), (('bacterialspot',), 'bacterial_spot'), (('earlyblight',), 'early_blight'), (('lateblight',), 'late_blight'),
               (('leafmold', 'leafmould', 'moldleaf'), 'leaf_mold'), (('septoria',), 'septoria_leaf_spot'), (('spidermite',), 'spider_mites'),
               (('targetspot',), 'target_spot'), (('curl', 'yellowvirus'), 'leaf_curl'), (('mosaic',), 'mosaic_virus'), (('leafminer',), 'leaf_miner')],
    'lentil': [(('ascochyta',), 'ascochyta_blight'), (('rust',), 'rust'), (('mildew',), 'powdery_mildew'), (('normal', 'healthy'), 'healthy')],
    'potato': [(('healthy',), 'healthy'), (('lateblight', 'phytop'), 'late_blight'), (('earlyblight', 'alternaria', 'fungi', 'fungal'), 'fungal'),
               (('virus', 'viral', 'mosaic', 'leafroll'), 'viral'), (('bacteri', 'blackleg'), 'bacterial'), (('nematode',), 'nematode'),
               (('pest', 'insect'), 'pest')],
    'maize': [(('healthy',), 'healthy'), (('rust',), 'common_rust'), (('grayleaf', 'greyleaf', 'cercospora'), 'gray_leaf_spot'),
              (('leafblight', 'northern', 'nlb', 'blight'), 'leaf_blight'), (('mln', 'lethal'), 'maize_lethal_necrosis'),
              (('msv', 'streak'), 'maize_streak_virus')],
    # ahsanurparul/brinjal-dataset spells healthy "Healty" and names fruit problems; first match wins, borer before pest
    'eggplant': [(('healthy', 'fresh', 'healty'), 'healthy'), (('fruitborer', 'shootborer'), 'fruit_shoot_borer'),
                 (('phomopsis',), 'phomopsis_blight'), (('wetrot', 'fruitrot'), 'fruit_rot'), (('creaking', 'cracking'), 'fruit_cracking'),
                 (('insect', 'pest'), 'insect_pest'), (('mosaic',), 'mosaic_virus'),
                 (('littleleaf', 'smallleaf'), 'little_leaf'), (('whitemold', 'sclerotinia'), 'white_mold'), (('wilt',), 'wilt'),
                 (('cercospora', 'leafspot'), 'leaf_spot')],
    'chili': [(('healthy', 'good'), 'healthy'), (('curl', 'chilcv'), 'leaf_curl'), (('whitefly',), 'whitefly'), (('yellow',), 'yellowish'),
              (('cercospora', 'leafspot', 'bacterialspot'), 'leaf_spot')],
    'mango': [(('healthy',), 'healthy'), (('anthracnose',), 'anthracnose'), (('canker',), 'bacterial_canker'), (('weevil',), 'cutting_weevil'),
              (('dieback',), 'die_back'), (('gall',), 'gall_midge'), (('powdery', 'mildew'), 'powdery_mildew'), (('sooty',), 'sooty_mould')],
    'banana': [(('healthy',), 'healthy'), (('cordana',), 'cordana'), (('sigatoka',), 'sigatoka'), (('panama', 'fusarium'), 'panama_wilt'),
               (('moko',), 'moko'), (('bract', 'mosaic'), 'bract_mosaic_virus'), (('pestalotiopsis',), 'pestalotiopsis'),
               (('insect', 'pest', 'weevil'), 'insect_pest')],
}
SKIP_WORDS = ('augment', 'annotat', 'visuali', 'mask', 'segment', 'bbox', 'yolo', 'label')
clean = lambda p: not any(w in p.as_posix().lower() for w in SKIP_WORDS)


def canon(crop):
    """folder -> class by CANON[crop]: the photo's own folder first, then its parent (a set with Train/<class>/x.jpg or
    <class>/Train/x.jpg); None when no folder names one of the crop's classes."""
    table = CANON[crop]
    def cls(f):
        for d in (f.parent, f.parent.parent):
            n = norm(d.name).replace('_', '')
            for words, c in table:
                if any(w in n for w in words): return c
        return None
    return cls


kag = lambda slug, owner, note, crop, keep=clean, lic='as published on Kaggle': dict(
    kind='folder', slug=slug, ref=f'{owner}/{slug}', source=f'{owner}/{slug} ({note})', licence=lic, keep=keep, cls=canon(crop))
hfr = lambda repo, crop, note, lic='as published on Hugging Face': dict(
    kind='hf', repo=repo, source=f'huggingface.co/datasets/{repo} ({note})', licence=lic, alias={}, cls=canon(crop))
ROUND3 = {
    'rice': [kag('riceleafdiseasebd-dataset', 'shahiismyname', 'RiceLeafDiseaseBD, Bangladesh smartphone field photos', 'rice'),
             kag('rice-leaf-disease-an-images-dataset', 'alamshihab075', 'Bangladesh', 'rice'),
             kag('complete-rice-disease-dataset-southern-asia', 'promitsarker', 'South Asia', 'rice'),
             hfr('Project-AgML/rice_leaf_bacterial_fungal', 'rice', 'AgML, raw photos only', 'CC-BY-4.0')],
    'wheat': [kag('wheat-disease', 'freedomfighter1290', 'wheat diseases and pests', 'wheat'),
              kag('new-wheat-leaf-disease-multiclass-dataset', 'srkuhin', 'WLD multiclass', 'wheat')],
    'lentil': [kag('lentil', 'truongnhatquangk18dn', 'Lentil Disease Dataset', 'lentil')],
    'potato': [kag('potato-crop-disease-and-health-dataset', 'shuvokumarbasak4004', 'Bangladesh', 'potato'),
               kag('potato-leaf-disease-dataset', 'nirmalsankalana', 'potato leaves', 'potato')],
    'maize': [kag('maize-diseases', 'kaustavbiswal', 'maize leaves', 'maize'), kag('corn-leaf-disease', 'ndisan', 'corn leaves', 'maize'),
              hfr('Project-AgML/maize_disease_classification', 'maize', 'AgML, East Africa: lethal necrosis and streak virus', 'CC-BY-4.0')],
    'eggplant': [kag('eggplant-leaf-disease-classification-dataset', 'rakibrabbi', 'eggplant leaves', 'eggplant'),
                 kag('eggplant-leaf-disease-dataset', 'researchforus', 'eggplant leaves', 'eggplant'),
                 kag('brinjal-dataset', 'ahsanurparul', 'Bangladesh', 'eggplant')],
    'chili': [kag('chili-leaf-disease-image-dataset', 'arniyusfin', 'chili leaves', 'chili'),
              kag('chilli-plant-diseases-dataset', 'ravindubandara3002', 'Sri Lanka', 'chili'),
              hfr('WaruniSHA/chilli-diseases', 'chili', 'Sri Lanka')],
    'mango': [kag('mango-disease-dataset', 'sahilsinghchahar', 'mango leaves', 'mango'),
              kag('leaf-disease-dataset-mango-rice-wheat', 'salehrafi', 'Bangladesh, mango folders', 'mango',
                  keep=lambda p: clean(p) and 'mango' in p.as_posix().lower()),
              kag('mango-leaf-dataset-bd', 'sayeedbinkamal', 'Bangladesh', 'mango')],
    'banana': [kag('banana-leaf-disease', 'twakihasan', 'BLD', 'banana'), kag('banana-leaf-disease-dataset', 'twakihasan', 'banana leaves', 'banana'),
               kag('banana-and-lychee-disease-dataset', 'mirshaon', 'banana folders only', 'banana',
                   keep=lambda p: clean(p) and 'banana' in p.as_posix().lower())],
}
if os.environ.get('AGROS_ROUND3', '1') != '0':
    for _c, _parts in ROUND3.items(): CROPS[_c]['parts'] = [*CROPS[_c]['parts'], *_parts]
    # wheat's main set: read through the same names, so its stray "blast_test" folder joins blast
    CROPS['wheat']['parts'][0] = {**CROPS['wheat']['parts'][0], 'cls': canon('wheat')}
    # the crop check learns the new photos too, under each crop's name
    CROPS['gate']['parts'] = [*CROPS['gate']['parts'], *[as_(p, c) for c, v in ROUND3.items() for p in v]]
    # new field checks: sets never trained on, from other farms and cameras
    FIELD['rice'] = [*FIELD['rice'], dict(slug='rice-disease', source='jonathanrjpereira/rice-disease (field photos)', map='canon')]
    FIELD['wheat'] = [*FIELD['wheat'], dict(slug='wheat-leaf-disease-dataset-for-dl-classification',
                                            source='yilikalfikru/wheat-leaf-disease-dataset-for-dl-classification', map='canon')]
    FIELD['maize'] = [*FIELD['maize'], dict(slug='maize-leaf-disease-tanzania-planthead',
                                            source='nelsonkiptanui/maize-leaf-disease-tanzania-planthead (Tanzania field)', map='canon')]
    FIELD['potato'] = [dict(hf='InriaXagriscienceFM/potato_field_leaves_with_disease_symptom_classification',
                            source='InriaXagriscienceFM potato field leaves (Alt = early blight, Mil = late blight, Vir = virus)',
                            map={'alt': 'fungal', 'mil': 'late_blight', 'vir': 'viral', 'oth': None, 'syl': None})]
# ---- Round 4 (23 Dec 2026): on 265 web photos the phone models were right on 121 (mango 3 of 39, wheat yellow rust 1 of
# 16): they had learned leaves laid on paper, not plants in a field. So these crops also learn field photos:
#   web_train_photos.json: iNaturalist, openly licensed, without any photographer of the web test (doctor_web_photos.json);
#   Tanzania banana (CC0, field); Yellow-Rust-19 (CC0, leaf strips): only its clearly rusted leaves, few, so they do not lead.
# 'cap' = photos per class taken from a part; 'boost' = how often its training photos are shown per epoch (training only).
# Looked at and left out: PFSD banana (rotated copies with black corners), PlantWild and PlantSeg (licence forbids derivatives).
web = lambda crop, boost: dict(kind='web', crop=crop, source='iNaturalist open data (web_train_photos.json)', licence='CC0, CC BY, CC BY-SA, CC BY-NC, CC BY-NC-SA', boost=boost)
ROUND4 = {
    'mango': [web('mango', 6)],
    'mustard': [web('mustard', 2)],
    'wheat': [web('wheat', 4), dict(kind='hf', repo='InriaXagriscienceFM/bread_wheat_yellow_rust_19_wheat_classification', licence='CC0-1.0', cap=500,
                                    source='huggingface.co/datasets/InriaXagriscienceFM/bread_wheat_yellow_rust_19_wheat_classification (MS and S leaves)',
                                    alias={'ms': 'yellow_rust', 's': 'yellow_rust', '0': None, 'r': None, 'mr': None, 'mrms': None})],
    'banana': [web('banana', 4), {**hfr('Project-AgML/banana_disease_classification_tanzania', 'banana', 'Tanzania, field photos', 'CC0-1.0'), 'cap': 1200}],
}
# Eggplant: SLIF-Brinjal, 13,689 phone photos in Sri Lankan fields (its 8,987 originals and their copies are not marked apart, so
# read the held-back score as an upper bound and the field checks as the measure). 'bacterial_blight', 'bacterial_leaf_spot' and
# 'powdery_mildew' are new classes. Tomato: a first ConvNeXt model, taught mostly by field photos; the photos of one of West
# Java's three regions (Sanghiang) and all of PlantDoc are only ever scored.
ROUND4['eggplant'] = [dict(kind='hf', repo='InriaXagriscienceFM/eggplant_aubergine_slif_brinjal_in_field_leaf_for_d_classifi', licence='CC-BY-4.0', cap=1500,
                           source='SLIF-Brinjal (George et al. 2026, Mendeley 6yg6vktrc2, Sri Lanka field photos)',
                           alias={'bacterial_wilt': 'wilt', 'cercospora_leaf_spot': 'leaf_spot'})]
_sanghiang = lambda p: 'sanghiang' in p.as_posix().lower()
TOMATO = [
    dict(kind='hf_files', repo='tomatica/tomato-leaf-disease', licence='CC-BY-4.0', source='tomatica/tomato-leaf-disease (West Java field photos, Garut and Gunungmanik)',
         keep=lambda p: not _sanghiang(p), cls=canon('tomato')),
    dict(kind='folder', slug='tomato-village', source='mamtag/tomato-village, Variant-a (India, field photos; CC-BY-4.0 on its Hugging Face copy)', licence='CC-BY-4.0',
         keep=lambda p: 'variant-a' in p.as_posix().lower(), cls=canon('tomato'), cap=900),
    {**hfr('InriaXagriscienceFM/ad_greenhouse_tomato_leaf_diseas_classification', 'tomato', 'greenhouse photos', 'CC-BY-4.0')},
    {**hfr('Project-AgML/tomato_leaf_disease', 'tomato', 'leaves on plain backgrounds; few, so they do not lead', 'CC0-1.0'), 'cap': 400},
]
if os.environ.get('AGROS_ROUND4', '1') != '0':
    CROPS['tomato'] = dict(bn='টমেটো', en='Tomato', parts=TOMATO)
    FIELD['tomato'] = [dict(hf_files='tomatica/tomato-leaf-disease', source='tomatica/tomato-leaf-disease, Sanghiang region only (never trained on)', map='canon', keep=_sanghiang),
                       dict(hf='Project-AgML/plant_doc_classification', source='PlantDoc (Singh et al. 2020), tomato photos', map='canon',
                            keep=lambda p: 'tomato' in p.parent.name.lower())]
    for _f in FIELD['eggplant']:   # a problem the model now knows is scored, no longer a false alarm
        if 'powdery_mildew' in _f['map']: _f['map'] = {**_f['map'], 'powdery_mildew': 'powdery_mildew'}
    for _c, _parts in ROUND4.items(): CROPS[_c]['parts'] = [*CROPS[_c]['parts'], *_parts]
    # photos the learning loop found (scripts/learn/) reach every crop that has rows in the list, not only the four above
    _wl = pathlib.Path(__file__).with_name('web_train_photos.json')
    for _c in sorted({r[3] for r in json.loads(_wl.read_text())['rows']} if _wl.exists() else ()):
        if _c != 'gate' and _c in CROPS and not any(p.get('kind') == 'web' for p in CROPS[_c]['parts']): CROPS[_c]['parts'] = [*CROPS[_c]['parts'], web(_c, 3)]
    # the Kaggle copy of the Ethiopian set matched no folder, so wheat had no field check; this copy carries its class names
    FIELD['wheat'] = [dict(hf='InriaXagriscienceFM/bread_wheat_wheat_leaf_ethiopia_stripe_rust_classification',
                           source='olyadgetch/wheat-leaf-dataset (Ethiopia), Hugging Face copy',
                           map={'healthy': 'healthy', 'septoria': 'septoria', 'stripe_rust': 'yellow_rust'}), *FIELD['wheat'][1:]]
# every Kaggle set each crop needs (training and field check), so a crop's job attaches only its own data
SETS_FOR = {
    'tomato': ['mamtag/tomato-village'],
    'rice': ['rtlmhjbn/ip02-dataset', 'imbikramsaha/paddy-doctor', 'raihan150146/rice-leaf-diseases-dataset', 'shayanriyaz/riceleafs',
             'vbookshelf/rice-leaf-diseases', 'jonathanrjpereira/rice-disease'],
    'wheat': ['kushagra3204/wheat-plant-diseases', 'shadabhussain/cgiar-computer-vision-for-crop-disease', 'salmaneunus/wheat-blast-new-dataset-train-val-test',
              'yasserhessein/wheat-disease-dataset-small', 'jocelyndumlao/wheat-nitrogen-deficiency-and-leaf-rust-image', 'olyadgetch/wheat-leaf-dataset',
              'yilikalfikru/wheat-leaf-disease-dataset-for-dl-classification'],
    'mustard': ['ruhul20/mustard-flea-beetle-dataset', 'rtlmhjbn/ip02-dataset'],
    'lentil': [], 'pest': ['rtlmhjbn/ip02-dataset'],
    'mango': ['aryashah2k/mango-leaf-disease-dataset', 'shuvokumarbasak4004/the-mango-leaf-disease-classification-dataset'],
    'potato': ['srkuhin/field-based-potato-leaf-disease-dataset'],
    'maize': ['smaranjitghose/corn-or-maize-leaf-disease-dataset', 'qramkrishna/corn-leaf-infection-dataset', 'nelsonkiptanui/maize-leaf-disease-tanzania-planthead'],
    'eggplant': ['kamalmoha/eggplant-disease-recognition-dataset', 'ohmahler91/eggplant-leaf-disease-dataset-from-bangladesh',
                 'soysob/preprocessed-dataset', 'mdrezaulkarimkyau/brinjal-leaf-dataset'],
    'banana': ['shifatearman/bananalsd', 'sujaykapadnis/banana-disease-recognition-dataset', 'rayhanarlistya/banana-leaf-disease-dataset-v4'],
    'chili': ['dhenyd/chili-plant-disease', 'crewsat/chili-leaf-disease-image-dataset', 'abdulrosyidkun/chili-leaf-disease-ponorogo-east-java'],
}
for _c, _parts in ROUND3.items():
    SETS_FOR[_c] = [*SETS_FOR[_c], *[p['ref'] for p in _parts if p.get('ref')]]
# other crops' field checks: the crop check never reads them, and Kaggle refuses a job with more than 50 sets (it had 53)
GATE_SKIP = ['abdulrosyidkun/chili-leaf-disease-ponorogo-east-java', 'jonathanrjpereira/rice-disease', 'mdrezaulkarimkyau/brinjal-leaf-dataset',
             'nelsonkiptanui/maize-leaf-disease-tanzania-planthead', 'olyadgetch/wheat-leaf-dataset', 'qramkrishna/corn-leaf-infection-dataset',
             'rayhanarlistya/banana-leaf-disease-dataset-v4', 'shuvokumarbasak4004/the-mango-leaf-disease-classification-dataset',
             'soysob/preprocessed-dataset', 'vbookshelf/rice-leaf-diseases', 'yilikalfikru/wheat-leaf-disease-dataset-for-dl-classification']
SETS_FOR['gate'] = sorted(({r for c, v in SETS_FOR.items() for r in v} | {'emmarex/plantdisease', 'jessicali9530/caltech256'}) - set(GATE_SKIP))
assert not {r.split('/')[1] for r in GATE_SKIP} & {p.get('slug') for p in CROPS['gate']['parts']}, 'GATE_SKIP leaves out a set the crop check trains on'

# 18 Dec 2026: 26 more crops get a phone model of their own, each from ONE Project AgML set (the biggest, Bangladesh first,
# of the sets already scored in crop_disease_results.json; sets of one crop are not mixed, their class names differ).
# Classes are the set's own label names; only the different spellings of a healthy leaf are joined. Not in the crop check.
NEW_CROPS = {   # crop: (AgML repo, bn, en, licence on the card, GB of parquet)
    'papaya': ('papaya_leaf_disease_classification_bd', 'পেঁপে', 'Papaya', 'Apache-2.0', 13.4),
    'betel': ('betel_leaf_disease_classification', 'পান', 'Betel leaf', 'CC-BY-4.0', 6.07),
    'cauliflower': ('cauliflower_leaf_disease_classification', 'ফুলকপি', 'Cauliflower', 'CC-BY-4.0', 5.26),
    'turmeric': ('turmeric_disease_classification', 'হলুদ', 'Turmeric', 'CC-BY-4.0', 0.26),
    'guava': ('guava_disease_classification', 'পেয়ারা', 'Guava', 'CC-BY-4.0', 2.16),
    'ashgourd': ('ash_gourd_disease_classification', 'চালকুমড়া', 'Ash gourd', 'CC-BY-4.0', 1.17),
    'bean': ('bean_cowpea_leaf_disease_classification', 'শিম ও বরবটি', 'Bean and cowpea', 'CC-BY-4.0', 1.25),
    'malabar': ('malabar_spinach_disease_classification', 'পুঁইশাক', 'Malabar spinach', 'CC-BY-4.0', 0.71),
    'jute': ('jute_disease_classification', 'পাট', 'Jute', 'CC-BY-4.0', 0.39),
    'tea': ('teaLeafBD_disease_classification', 'চা', 'Tea', 'CC-BY-4.0', 1.35),
    'onion': ('COLD_onion_leaf_disease_classification', 'পেঁয়াজ', 'Onion', 'CC-BY-4.0', 0.02),
    'blackgram': ('black_gram_disease_classification', 'মাষকলাই', 'Black gram', 'CC-BY-4.0', 1.96),
    'cotton': ('cotton_leaf_disease_classification_bangladesh_2', 'তুলা', 'Cotton', 'CC-BY-4.0', 0.3),
    'groundnut': ('groundnut_leaf_disease_classification_2', 'চিনাবাদাম', 'Groundnut', 'CC-BY-4.0', 0.81),
    'lemon': ('lemon_leaf_disease_classification', 'লেবু', 'Lemon', 'CC-BY-4.0', 0.36),
    'okra': ('OkraDiseaseNet_disease_classification', 'ঢেঁড়স', 'Okra', 'CC-BY-4.0', 8.79),
    'sunflower': ('sunflower_disease_classification', 'সূর্যমুখী', 'Sunflower', 'CC-BY-4.0', 1.84),
    'radish': ('radish_leaf_disease_classification', 'মুলা', 'Radish', 'CC-BY-4.0', 0.47),
    'watermelon': ('watermelon_disease_classification', 'তরমুজ', 'Watermelon', 'CC-BY-4.0', 2.39),
    'sugarcane': ('sugarcane_leaf_disease_classification', 'আখ', 'Sugarcane', 'CC-BY-4.0', 0.79),
    'spinach': ('IDDMSLD_spinach_leaf_disease_classification', 'পালংশাক', 'Spinach', 'CC-BY-4.0', 0.34),
    'taro': ('taro_leaf_disease_classification', 'কচু', 'Taro', 'CC-BY-4.0', 0.61),
    'carambola': ('carambola_disease_classification', 'কামরাঙা', 'Carambola', 'CC-BY-4.0', 2.58),
    'hogplum': ('hog_plum_leaf_disease_classification', 'আমড়া', 'Hog plum', 'CC-BY-4.0', 2.75),
    'luffa': ('Luffa_disease_classification', 'ধুন্দুল', 'Sponge gourd', 'CC-BY-4.0', 0.99),
    'soybean': ('soybean_leaf_disease_classification_brazil', 'সয়াবিন', 'Soybean', 'CC-BY-4.0', 0.87),
}
HEALTHY_ALIAS = {'healthy_leaf': 'healthy', 'healthy-leaf': 'healthy', 'fresh_leaf': 'healthy', 'fresh': 'healthy'}
for _c, (_repo, _bn, _en, _lic, _gb) in NEW_CROPS.items():
    CROPS[_c] = dict(bn=_bn, en=_en, parts=[dict(kind='hf', repo=_repo, source=f'huggingface.co/datasets/Project-AgML/{_repo}',
                                               licence=_lic, alias=HEALTHY_ALIAS)])
    SETS_FOR[_c] = []   # Hugging Face only: no Kaggle set to attach
# Round 5 (23 Dec 2026): on 422 iNaturalist photos of whole plants the crop check named 23 of 130 of its crops, because it had
# seen leaves close up only. AGROS_GATE_WILD=1 teaches it all 37 crops, from the disease sets (a cap each) and from field photos
# of whole plants (web_train_photos.json, crop "gate"; no photographer of the test in scripts/eval/crop_photos.json).
if os.environ.get('AGROS_GATE_WILD') == '1':
    # rice alone has some 15 sets: a small cap each keeps the crops even, and keeps the field photos from being drowned out
    _per = int(os.environ.get('AGROS_GATE_CAP', '60'))
    CROPS['gate']['parts'] = [*[{**p, 'files': 2, 'cap': 900 if p.get('slug') in ('caltech256', 'plantdisease', 'ip02-dataset') else _per} for p in CROPS['gate']['parts']],
                              *[{**as_(CROPS[c]['parts'][0], c), 'cap': 500, 'files': 2} for c in NEW_CROPS], web('gate', 3)]
# end of crop tables


# 23 Dec 2026: the harvested part, not the leaf. tomatofruit learns from one district and is field-checked in another;
# potatotuber's set holds many turned copies of the same potatoes, so both are split by look-alike groups (LOOKALIKE), never
# photo by photo. The class 'other' (leaves, the other crop's harvest, everyday things) lets a model say "not my photo".
_other = lambda f: 'other'
_FRUIT = dict(kind='hf_files', repo='tomatica/tomato-fruit-disease', licence='CC-BY-4.0', source='tomatica/tomato-fruit-disease, Sanghiang (Majalengka, West Java) only', keep=_sanghiang)
_TUBER = dict(kind='hf', repo='potato_disease_classification', licence='CC-BY-4.0', source='Project-AgML/potato_disease_classification (PotatoCare, Islam & Afrin 2025)',
              alias={'miscellaneous': None, 'healthy_potatoes': 'healthy', 'blackspot_bruising': 'bruising'})
_LEAVES = dict(kind='hf', repo='tomato_leaf_disease', licence='CC0-1.0', source='Project-AgML/tomato_leaf_disease, as "other"', alias={}, cls=_other, cap=250)
_THINGS = dict(kind='folder', slug='caltech256', source='jessicali9530/caltech256, as "other"', licence='as published on Kaggle', cls=_other, cap=250)
CROPS['tomatofruit'] = dict(bn='টমেটোর ফল', en='Tomato fruit', parts=[_FRUIT, {**_TUBER, 'source': _TUBER['source'] + ', as "other"', 'cls': _other, 'cap': 250}, _LEAVES, _THINGS])
CROPS['potatotuber'] = dict(bn='আলুর কন্দ', en='Potato tuber', parts=[_TUBER, {**_FRUIT, 'source': _FRUIT['source'] + ', as "other"', 'cls': _other, 'cap': 250}, _LEAVES, _THINGS])
FIELD['tomatofruit'] = [dict(hf_files='tomatica/tomato-fruit-disease', source='tomatica/tomato-fruit-disease, Samarang (Garut) only, another district', map='auto', keep=lambda p: not _sanghiang(p))]
LOOKALIKE = {'tomatofruit', 'potatotuber'}


def find_root(slug):
    """Kaggle mounts an attached dataset under /kaggle/input/<slug> (or deeper, by owner); locally under .cache/datasets."""
    for d in [DATA / slug, *DATA.glob(f'**/{slug}')]:
        if d.is_dir(): return d
    raise SystemExit(f'dataset {slug} not found under {DATA}')


def hf_folder(repo, alias, files=None):
    """An AgML parquet set written out as class folders once (label names from the parquet's own feature metadata)."""
    import pyarrow.parquet as pq, io
    from huggingface_hub import snapshot_download
    out = CACHE.parent / 'hf_folders' / repo
    if out.exists(): return out
    rid = repo if '/' in repo else f'Project-AgML/{repo}'; only = None
    if files:   # a part of a big set: its first parquet files (their rows are shuffled across classes or not: 'cap' evens the crops)
        from huggingface_hub import HfApi
        only = [f for f in sorted(HfApi().list_repo_files(rid, repo_type='dataset')) if f.endswith('.parquet') and 'augmented' not in f]
        only = only[::max(1, len(only) // files)][:files]
    src = snapshot_download(repo_id=rid, repo_type='dataset', local_dir=str(CACHE.parent / 'hf' / repo), allow_patterns=only,
                            ignore_patterns=['augmented/*', '*augmented*'])
    for f in sorted(pathlib.Path(src).rglob('*.parquet')):
        t = pq.read_table(f); meta = json.loads(t.schema.metadata[b'huggingface'])
        names = meta['info']['features']['label']['names']
        for i, (im, lab) in enumerate(zip(t.column('image').to_pylist(), t.column('label').to_pylist())):
            c = norm(names[lab]); c = alias.get(c, c)
            if c is None: continue
            d = out / c; d.mkdir(parents=True, exist_ok=True)
            Image.open(io.BytesIO(im['bytes'])).convert('RGB').save(d / f'{f.stem}_{i:06d}.jpg', quality=92)
    return out


def hf_files(repo):
    """A Hugging Face set kept as plain photo folders (<region>/<class>/x.jpg)."""
    from huggingface_hub import snapshot_download
    return pathlib.Path(snapshot_download(repo_id=repo, repo_type='dataset', local_dir=str(CACHE.parent / 'hf' / repo)))


def web_folder(crop):
    """The photos of web_train_photos.json for one crop as class folders; a photo that does not load is left out."""
    from concurrent.futures import ThreadPoolExecutor
    import urllib.request
    out = CACHE.parent / 'web' / crop
    rows = [r for r in json.load(open(pathlib.Path(__file__).with_name('web_train_photos.json')))['rows'] if r[3] == crop]
    def one(r):
        d = out / r[4]; d.mkdir(parents=True, exist_ok=True); f = d / f'obs{r[1]}_{r[0]}.jpg'
        if f.exists(): return 1
        for k in range(3):
            try:
                b = urllib.request.urlopen(f'https://inaturalist-open-data.s3.amazonaws.com/photos/{r[0]}/large.{r[6]}', timeout=30).read()
                f.write_bytes(b); return 1
            except Exception: time.sleep(1 + k)
        return 0
    with ThreadPoolExecutor(8) as ex: got = sum(ex.map(one, rows))
    log(crop, f'web photos {got}/{len(rows)}')
    return out


def extra_part(crop):
    """Photos a person adds for a crop, when no open set has them (mustard white rust and Alternaria blight: the only mustard
    sets with them, HDMLS and the 4,191-photo Springer set, are not downloadable). AGROS_EXTRA_<CROP>=folder of class
    folders (e.g. white_rust/, alternaria/), with AGROS_EXTRA_<CROP>_SOURCE and _LICENCE saying where they came from;
    the run refuses without both, so the record never shows photos of unknown origin."""
    k = f'AGROS_EXTRA_{crop.upper()}'
    if not os.environ.get(k): return None
    src, lic = os.environ.get(k + '_SOURCE'), os.environ.get(k + '_LICENCE')
    if not (src and lic): raise SystemExit(f'{k} is set: also set {k}_SOURCE and {k}_LICENCE')
    return dict(kind='local', path=os.environ[k], source=src, licence=lic)


def parts_of(crop):
    return [*CROPS[crop]['parts'], *filter(None, [extra_part(crop)])]


def photos_of(crop):
    rng = np.random.default_rng(SEED); by = {}
    for part in parts_of(crop):
        try:
            root = (hf_folder(part['repo'], part['alias'], part.get('files')) if part['kind'] == 'hf' else web_folder(crop) if part['kind'] == 'web' else
                    hf_files(part['repo']) if part['kind'] == 'hf_files' else
                    pathlib.Path(part['path']) if part['kind'] == 'local' else find_root(part['slug']))
        except (Exception, SystemExit) as e:   # one missing or unreadable set must not cost the crop its run: logged, skipped
            log(crop, 'SKIPPED source', part['source'], repr(e)[:200]); continue
        n0 = sum(map(len, by.values()))
        keep, cls = part.get('keep', lambda p: True), part.get('cls', lambda f: norm(f.parent.name))
        new = {}
        for f in sorted(root.rglob('*')):
            if f.suffix.lower() in EXT and keep(f):
                c = cls(f)
                if c: new.setdefault(c, []).append(f)
        for c, fs in new.items():
            if part.get('cap') and len(fs) > part['cap']: fs = sorted(rng.choice(fs, part['cap'], replace=False).tolist())
            by.setdefault(c, []).extend(fs)
        log(crop, 'source', part['source'], 'photos kept', sum(map(len, by.values())) - n0)
    kept = {c: sorted(rng.choice(fs, MAX_PER_CLASS, replace=False).tolist()) if len(fs) > MAX_PER_CLASS else fs for c, fs in by.items()}
    log(crop, {c: f'{len(kept[c])}/{len(by[c])}' for c in sorted(by)})
    return {c: len(by[c]) for c in by}, [(f, c) for c in sorted(kept) for f in kept[c]]


def dhash(im):
    g = np.asarray(im.convert('L').resize((9, 8), Image.BILINEAR), dtype=np.int16)
    return int(''.join('1' if b else '0' for b in (g[:, 1:] > g[:, :-1]).ravel()), 2)


WEB = set()   # prepared web photos, for 'boost'


def cached(crop, items):
    """Each photo resized once to CACHE_PX on the short side (never enlarged), with its hash; unreadable files are dropped and counted."""
    out, bad = [], 0
    for i, (f, c) in enumerate(items):
        dst = CACHE / crop / c / f'{i:06d}.jpg'
        try:
            if not dst.exists():
                im = Image.open(f).convert('RGB'); w, h = im.size; k = min(1.0, CACHE_PX / min(w, h))
                im = im.resize((max(1, round(w * k)), max(1, round(h * k))), Image.BILINEAR)
                dst.parent.mkdir(parents=True, exist_ok=True); im.save(dst, quality=92)
            else:
                im = Image.open(dst)
            # photos of one iNaturalist observation (one plant) stay on one side of the split
            ob = re.match(r'obs(\d+)_', pathlib.Path(f).name)
            out.append((dst, c, int(ob.group(1)) if ob else dhash(im)))
            if ob: WEB.add(str(dst))
        except Exception:
            bad += 1
        if i and i % 2000 == 0: log(f'  {crop}: {i}/{len(items)} photos prepared')
    return out, bad


def split_groups(rows):
    """70/15/15 by hash group: copies of one photo never sit on both sides of a split."""
    groups = sorted({h for _, _, h in rows}); rng = np.random.default_rng(SEED); rng.shuffle(groups)
    n = len(groups); part = {h: ('train' if k < 0.70 * n else 'val' if k < 0.85 * n else 'test') for k, h in enumerate(groups)}
    out = {'train': [], 'val': [], 'test': []}
    for f, c, h in rows: out[part[h]].append((f, c))
    return out, len(rows) - n


def split_lookalikes(rows, per=12):
    """70/15/15 by groups of photos that look alike, within each class: a photo and its turned, cropped or relit copy share a
    group (k-means on ImageNet features averaged over four turns), so the test holds potatoes the model has not seen."""
    from sklearn.cluster import KMeans
    net = models.mobilenet_v3_large(weights=models.MobileNet_V3_Large_Weights.IMAGENET1K_V2); net.classifier = nn.Identity(); net = net.to(DEV).eval()
    tf = T.Compose([T.Resize((224, 224)), T.ToTensor(), T.Normalize(MEAN, STD)]); X = []
    with torch.no_grad():
        for i in range(0, len(rows), 64):
            x = torch.stack([tf(Image.open(f).convert('RGB')) for f, _, _ in rows[i:i + 64]]).to(DEV)
            z = sum(net(torch.rot90(x, k, (2, 3))) for k in range(4)); X.append(nn.functional.normalize(z, dim=1).cpu().numpy())
    X = np.concatenate(X); rng = np.random.default_rng(SEED); out = {'train': [], 'val': [], 'test': []}
    for c in sorted({c for _, c, _ in rows}):
        at = [i for i, x in enumerate(rows) if x[1] == c]
        g = KMeans(min(per, max(3, len(at) // 4)), n_init=4, random_state=SEED).fit_predict(X[at])
        ks = sorted(set(g)); rng.shuffle(ks); size = {k: int((g == k).sum()) for k in ks}; want = 0.15 * len(at); side = {}
        for name in ('test', 'val'):   # whole groups until the side has its share
            n = 0
            for k in ks:
                if n >= want or len(ks) - len(side) <= 1: break
                if k in side or (n and n + size[k] > 1.6 * want): continue
                side[k] = name; n += size[k]
        for i, k in zip(at, g): out[side.get(k, 'train')].append(rows[i][:2])
    return out


train_tf = (T.Compose([T.RandomResizedCrop(IMG, scale=(0.25, 1.0), ratio=(0.5, 2.0)), T.RandomHorizontalFlip(), T.RandomVerticalFlip(),
                       T.RandomRotation(30), T.TrivialAugmentWide(), T.RandomApply([T.GaussianBlur(5, (0.1, 2.0))], p=0.25),
                       T.RandomGrayscale(0.03), T.ToTensor(), T.Normalize(MEAN, STD), T.RandomErasing(p=0.25, scale=(0.02, 0.15))])
            if AUG == 'field' else
            T.Compose([T.RandomResizedCrop(IMG, scale=(0.6, 1.0)), T.RandomHorizontalFlip(), T.RandomVerticalFlip(),
                       T.RandomRotation(27), T.ColorJitter(0.3, 0.3, 0.2), T.ToTensor(), T.Normalize(MEAN, STD)]))
test_tf = T.Compose([T.Resize(IMG), T.CenterCrop(IMG), T.ToTensor(), T.Normalize(MEAN, STD)])


AMP = DEV.type == 'cuda'   # mixed precision on the GPU: about twice as fast, same accuracy


def build(n):
    """ImageNet-pretrained network with a new last layer for n classes; m.classifier is the head trained first."""
    if ARCH == 'effb2':
        m = models.efficientnet_b2(weights=models.EfficientNet_B2_Weights.IMAGENET1K_V1); name = 'EfficientNet-B2'
    elif ARCH == 'effv2s':
        m = models.efficientnet_v2_s(weights=models.EfficientNet_V2_S_Weights.IMAGENET1K_V1); name = 'EfficientNetV2-S'
    elif ARCH == 'convnext_t':
        m = models.convnext_tiny(weights=models.ConvNeXt_Tiny_Weights.IMAGENET1K_V1); name = 'ConvNeXt-Tiny'
    else:
        m = models.mobilenet_v3_large(weights=models.MobileNet_V3_Large_Weights.IMAGENET1K_V2); name = 'MobileNetV3-Large'
    m.classifier[-1] = nn.Linear(m.classifier[-1].in_features, n)
    return m, name


class Photos(Dataset):
    def __init__(self, items, idx, tf): self.items, self.idx, self.tf = items, idx, tf
    def __len__(self): return len(self.items)
    def __getitem__(self, i):
        f, c = self.items[i]
        return self.tf(Image.open(f).convert('RGB')), self.idx[c]


def wilson(k, n, z=1.96):
    if not n: return [None, None]
    p = k / n; d = 1 + z * z / n; c = (p + z * z / (2 * n)) / d; h = z * np.sqrt(p * (1 - p) / n + z * z / (4 * n * n)) / d
    return [float(c - h), float(c + h)]


def selective(y, pr, cuts):
    top, p = pr.max(1), pr.argmax(1); out = []
    for c in cuts:
        keep = top >= c; n = int(keep.sum()); k = int((p[keep] == y[keep]).sum())
        out.append(dict(cut=float(c), coverage=float(keep.mean()), answered=n, right=k, accuracy=k / n if n else None))
    return out


def field_check(crop, m, classes, idx, cut, train_hashes=None):
    """Score the trained network on each FIELD set (never trained on, never used to choose anything)."""
    out = []
    for fs in FIELD.get(crop, []):
        try:
            root = hf_folder(fs['hf'], {}) if fs.get('hf') else hf_files(fs['hf_files']) if fs.get('hf_files') else find_root(fs['slug'])
        except (Exception, SystemExit) as e:
            out.append(dict(source=fs['source'], error=f'not found: {e!r}'[:200])); continue
        items = []
        for f in sorted(root.rglob('*')):
            if f.suffix.lower() not in EXT or not fs.get('keep', lambda p: True)(f): continue
            c = norm(f.parent.name); c = RICE.get(c, c) if crop == 'rice' else c
            c = 'healthy' if 'healthy' in c else c   # "Healthy Rice Leaf" and the like
            if fs['map'] == 'canon':   # read by the crop's keywords; a folder naming none of its classes is not scored
                k = canon(crop)(f); want = k if k in idx else 'skip'
            else:
                want = fs['map'].get(c, 'skip') if isinstance(fs['map'], dict) else (c if c in idx else None)
            if want != 'skip': items.append((f, want))
        # a photo almost the same as a training photo (a burst of shots of one leaf) is not a field test: left out, counted
        near = 0
        if train_hashes is not None and len(items):
            th = np.array(sorted(train_hashes), dtype=np.uint64); kept = []
            for f, want in items:
                try: h = np.uint64(dhash(Image.open(f)))
                except Exception: continue
                d = np.unpackbits((th ^ h).view(np.uint8).reshape(-1, 8), axis=1).sum(1)
                if d.min() <= 5: near += 1
                else: kept.append((f, want))
            items = kept
        if not items:
            out.append(dict(source=fs['source'], error='no photos matched')); continue
        tf = test_tf; m.eval(); rows = []
        with torch.no_grad():
            for i in range(0, len(items), BATCH):
                chunk = items[i:i + BATCH]
                x = torch.stack([tf(Image.open(f).convert('RGB')) for f, _ in chunk]).to(DEV)
                with torch.autocast(DEV.type, enabled=AMP): pr = torch.softmax(m(x).float(), 1).cpu().numpy()
                for (f, want), p in zip(chunk, pr): rows.append((want, classes[int(p.argmax())], float(p.max())))
        mine = [r for r in rows if r[0]]; off = [r for r in rows if not r[0]]
        sure = [r for r in mine if cut is not None and r[2] >= cut]
        rec = dict(source=fs['source'], photos=len(rows), near_copies_of_training_left_out=near, own_classes=len(mine),
                   accuracy=sum(r[0] == r[1] for r in mine) / len(mine) if mine else None,
                   sure=len(sure), sure_right=sum(r[0] == r[1] for r in sure),
                   unknown_problem=len(off), false_alarms=sum(1 for r in off if cut is not None and r[2] >= cut),
                   per_class={w: dict(n=sum(r[0] == w for r in mine), right=sum(r[0] == w == r[1] for r in mine)) for w in sorted({r[0] for r in mine})})
        acc = 'n/a' if rec['accuracy'] is None else f"{rec['accuracy']:.1%}"
        log(f"{crop} FIELD {fs['source']}: {acc} right over {len(mine)}; sure on {len(sure)}, right {rec['sure_right']}; "
            f"false alarms {rec['false_alarms']}/{len(off)}")
        out.append(rec)
    return out


def shrink(crop, test_items, idx, fp32_acc):
    """int8 weights for the Linear (MatMul/Gemm) layers, which the phone's wasm runtime runs; kept only if the int8 model is
    right on the same test photos within half a point of the full-size one, and its own score is recorded."""
    try:
        import onnxruntime as rt
        from onnxruntime.quantization import quantize_dynamic, QuantType
    except ImportError:
        log('onnxruntime not installed: model kept at full size'); return
    src, dst = EXPORT / f'{crop}_doctor.onnx', EXPORT / f'{crop}_doctor.int8.onnx'
    quantize_dynamic(str(src), str(dst), weight_type=QuantType.QInt8, op_types_to_quantize=['MatMul', 'Gemm'])
    s = rt.InferenceSession(str(dst), providers=['CPUExecutionProvider']); k = n = 0
    for f, c in test_items:
        x = test_tf(Image.open(f).convert('RGB')).unsqueeze(0).numpy()
        k += int(s.run(None, {'image': x})[0].argmax() == idx[c]); n += 1
    acc = k / n; mb = lambda p: p.stat().st_size / 1e6
    log(f'{crop} int8: {mb(dst):.0f} MB (full {mb(src):.0f} MB), test {acc:.1%} vs {fp32_acc:.1%}')
    lab = EXPORT / f'{crop}_labels.json'; L = json.load(open(lab))
    if acc >= fp32_acc - 0.005 and mb(dst) < 0.8 * mb(src):
        dst.replace(src); L.update(int8=True, test_accuracy=acc)
    else:
        dst.unlink(); L.update(int8=False)
    json.dump(L, open(lab, 'w'), indent=1)


def train_crop(crop):
    cfg = CROPS[crop]
    totals, items = photos_of(crop)
    rows, bad = cached(crop, items)
    sp, dup = split_groups(rows)
    if crop in LOOKALIKE: sp = split_lookalikes(rows)
    classes = sorted({c for _, c, _ in rows}); idx = {c: i for i, c in enumerate(classes)}
    boost = max([p.get('boost', 1) for p in parts_of(crop)])
    n_web = sum(str(f) in WEB for f, _ in sp['train'])
    sp['train'] = [x for x in sp['train'] for _ in range(boost if str(x[0]) in WEB else 1)]
    log(crop, 'classes', classes, '| unreadable', bad, '| copies grouped', dup, '|', {k: len(v) for k, v in sp.items()}, f'| web photos in training {n_web}, shown {boost}x')
    load = lambda it, tr: DataLoader(Photos(it, idx, train_tf if tr else test_tf), batch_size=BATCH, shuffle=tr,
                                     num_workers=WORKERS, generator=torch.Generator().manual_seed(SEED))
    m, name = build(len(classes)); m = m.to(DEV)

    @torch.no_grad()
    def probs(items):
        m.eval(); P, Y = [], []
        for x, y in load(items, False): P.append(torch.softmax(m(x.to(DEV)).float(), 1).cpu().numpy()); Y.append(y.numpy())
        return np.concatenate(Y), np.concatenate(P)

    lossf = nn.CrossEntropyLoss(label_smoothing=0.1); tr = load(sp['train'], True); history = []
    scaler = torch.amp.GradScaler(enabled=AMP)
    def run(params, lr, epochs, tag):
        opt = torch.optim.AdamW(params, lr=lr, weight_decay=1e-4)
        sched = torch.optim.lr_scheduler.OneCycleLR(opt, lr, total_steps=epochs * len(tr)); best, state = -1, None
        for ep in range(epochs):
            m.train()
            for x, y in tr:
                opt.zero_grad()
                with torch.autocast(DEV.type, enabled=AMP): loss = lossf(m(x.to(DEV)), y.to(DEV))
                scaler.scale(loss).backward(); scaler.step(opt); scaler.update(); sched.step()
            yv, pv = probs(sp['val']); acc = float((pv.argmax(1) == yv).mean()); history.append(dict(stage=tag, epoch=ep + 1, val=acc))
            log(f'  {crop} {tag} {ep + 1}/{epochs}: validation {acc:.1%}')
            if acc > best: best, state = acc, {k: v.detach().clone() for k, v in m.state_dict().items()}
        m.load_state_dict(state)
    for p in m.parameters(): p.requires_grad = False
    for p in m.classifier.parameters(): p.requires_grad = True
    run(m.classifier.parameters(), 1e-3, EPOCHS_HEAD, 'head')
    for p in m.parameters(): p.requires_grad = True
    run(m.parameters(), LR_FINE, EPOCHS_FINE, 'fine-tune')

    # the cut-off comes from validation photos only; the test photos have not been looked at yet
    yv, pv = probs(sp['val']); fine = [*np.arange(0.30, 0.995, 0.005), 0.995, 0.998, 0.999]
    cut = next((round(float(r['cut']), 3) for r in selective(yv, pv, fine)
                if r['answered'] >= MIN_ANSWERED and r['accuracy'] >= TARGET), None)
    # kept so several runs can be compared on validation photos only (notebooks/local_gpu: picking by test or field would leak)
    validation = dict(accuracy=float((pv.argmax(1) == yv).mean()), n=int(len(yv)),
                      at_cut=selective(yv, pv, [cut])[0] if cut is not None else None)
    yt, pt = probs(sp['test']); p = pt.argmax(1); k = int((p == yt).sum())
    at = selective(yt, pt, [cut])[0] if cut is not None else None
    test = dict(accuracy=k / len(yt), ci95=wilson(k, len(yt)), n=int(len(yt)), selective=selective(yt, pt, CUTS),
                at_cut=at, at_cut_ci95=wilson(at['right'], at['answered']) if at and at['answered'] else None,
                confusion=confusion_matrix(yt, p, labels=range(len(classes))).tolist(),
                # per class at the cut-off, by the class the model NAMED: of its sure "blast" answers, how many were blast.
                # The app lets a class be named on its own only when this is high enough (cropModels.classGate).
                at_cut_per_class={c: dict(named=int(((pt.max(1) >= cut) & (p == i)).sum()),
                                          right=int(((pt.max(1) >= cut) & (p == i) & (yt == i)).sum()),
                                          n=int((yt == i).sum())) for c, i in idx.items()} if cut is not None else None,
                per_class={c: dict(n=int((yt == i).sum()), right=int(((p == yt) & (yt == i)).sum())) for c, i in idx.items()})
    log(f'{crop} TEST: {test["accuracy"]:.1%} right over all {len(yt)} photos (95% CI {test["ci95"][0]:.1%}–{test["ci95"][1]:.1%})')
    if at: log(f'{crop} TEST at validation cut-off {cut}: answered {at["answered"]} ({at["coverage"]:.0%}), right {at["right"]} ({(at["accuracy"] or 0):.1%})')
    else: log(f'{crop}: no cut-off reached {TARGET:.0%} on validation, so the app must name nothing')

    try:
        field = field_check(crop, m, classes, idx, cut, {h for _, _, h in rows})
    except Exception as e:   # a field-check bug must not cost the trained model
        log(crop, 'field check failed:', repr(e)[:300]); field = [dict(error=repr(e)[:300])]

    res = dict(status='MODEL', generated=datetime.datetime.utcnow().isoformat(timespec='seconds') + 'Z',
               ran_on=(os.environ.get('AGROS_RAN_ON') + ', ' if os.environ.get('AGROS_RAN_ON') else '') +   # 'colab T4' from make_colab.py
                      f'{platform.node()} {platform.machine()}, {DEV}' + (f' ({torch.cuda.get_device_name(0)})' if DEV.type == 'cuda' else ''),
               seconds=round(time.time() - t0), crop=crop, name=dict(bn=cfg['bn'], en=cfg['en']),
               data=dict(sources=[dict(source=x['source'], licence=x['licence']) for x in parts_of(crop)], photos_in_source=totals,
                         used=len(rows), unreadable=bad, copies_grouped=dup, max_per_class=MAX_PER_CLASS,
                         split={k: len(v) for k, v in sp.items()},
                         split_rule='70/15/15 by groups of look-alike photos (k-means on ImageNet features, 12 a class): copies of one potato or fruit stay on one side' if crop in LOOKALIKE else '70/15/15 by difference-hash group, seed 7; test from the same dataset as training (not other farms)'),
               classes=classes, model=name, image_size=IMG, epochs=dict(head=EPOCHS_HEAD, fine=EPOCHS_FINE), history=history,
               target=TARGET, cut_from_validation=cut, validation=validation, results={name: dict(test=test)}, best=name, augmentation=AUG, field_check=field,
               note='Epoch and cut-off chosen on validation photos only; test photos scored once after training.')
    OUT.mkdir(parents=True, exist_ok=True); EXPORT.mkdir(parents=True, exist_ok=True)
    out = OUT / f'doctor_{crop}_results.json'; json.dump(res, open(out, 'w'), indent=1); log('saved', out)
    torch.save(m.state_dict(), EXPORT / f'{crop}_doctor.pt')   # results and weights first: a failed export loses neither
    try:
        m = m.cpu().eval()
        torch.onnx.export(m, torch.zeros(1, 3, IMG, IMG), EXPORT / f'{crop}_doctor.onnx', input_names=['image'], output_names=['logits'],
                          dynamic_axes={'image': {0: 'n'}, 'logits': {0: 'n'}}, opset_version=17, dynamo=False)
        json.dump(dict(crop=crop, classes=classes, size=IMG, mean=MEAN, std=STD, model=f'{name} · {crop}', cut=cut,
                       test_accuracy=test['accuracy'], sources=[x['source'] for x in parts_of(crop)]), open(EXPORT / f'{crop}_labels.json', 'w'), indent=1)
        log('saved', EXPORT / f'{crop}_doctor.onnx')
        shrink(crop, sp['test'], idx, test['accuracy'])
    except Exception as e:
        log('ONNX export failed (results and weights are saved):', repr(e)[:200])
    if COPY_TO:
        import shutil
        for f in [out, EXPORT / f'{crop}_doctor.onnx', EXPORT / f'{crop}_labels.json']:
            if f.exists(): shutil.copy(f, COPY_TO)
    if DEV.type == 'cuda': torch.cuda.empty_cache()


def train_many():
    """One network for all NEW_CROPS (crop "many"), so the app carries one file and not 26. Each crop keeps the split of its
    own single model (same photos, seed and hash groups), so the two are scored on the same test photos. The farmer has
    chosen the crop, so an answer is read among that crop's classes only (softmax over those logits); each crop has its own
    cut-off from its own validation photos. Writes doctor_<crop>_results.json per crop, many_doctor.onnx, many_labels.json."""
    import shutil
    crops = [c for c in (os.environ.get('AGROS_MANY') or ' '.join(NEW_CROPS)).split()]
    sp, info, classes = {'train': [], 'val': [], 'test': []}, {}, []
    for c in crops:
        try:
            totals, items = photos_of(c); rows, bad = cached(c, items); s, dup = split_groups(rows)
        except Exception as e:
            log(c, 'LEFT OUT:', repr(e)[:300]); continue
        own = sorted({k for _, k, _ in rows})
        info[c] = dict(totals=totals, used=len(rows), bad=bad, dup=dup, classes=own, at=[len(classes) + i for i in range(len(own))], split={k: len(v) for k, v in s.items()})
        classes += [f'{c}:{k}' for k in own]
        for k in sp: sp[k] += [(f, f'{c}:{k2}') for f, k2 in s[k]]
        for d in ('hf', 'hf_folders'): shutil.rmtree(CACHE.parent / d, ignore_errors=True)   # the small copies are enough
        log(c, info[c]['split'], own)
    idx = {k: i for i, k in enumerate(classes)}; crop_of = [k.split(':')[0] for k in classes]
    log('many:', len(info), 'crops', len(classes), 'classes', {k: len(v) for k, v in sp.items()})
    mask = torch.zeros(len(classes), len(classes), dtype=torch.bool)   # row = true class, columns = the classes of its crop
    for i, a in enumerate(crop_of):
        for j, b in enumerate(crop_of): mask[i, j] = a == b
    load = lambda it, tr: DataLoader(Photos(it, idx, train_tf if tr else test_tf), batch_size=BATCH, shuffle=tr, num_workers=WORKERS,
                                     drop_last=tr, generator=torch.Generator().manual_seed(SEED))
    m, name = build(len(classes)); m = m.to(DEV)
    net = nn.DataParallel(m) if DEV.type == 'cuda' and torch.cuda.device_count() > 1 else m

    @torch.no_grad()
    def probs(items):
        """Probabilities among the photo's own crop's classes (the farmer chose the crop); zero elsewhere."""
        m.eval(); P, Y = [], []
        for x, y in load(items, False):
            z = net(x.to(DEV)).float().cpu().masked_fill(~mask[y], -1e9)
            P.append(torch.softmax(z, 1).numpy()); Y.append(y.numpy())
        return np.concatenate(Y), np.concatenate(P)

    def per_crop(y, pr):
        who = np.array(crop_of)[y]; ok = pr.argmax(1) == y
        return {c: float(ok[who == c].mean()) for c in info if (who == c).any()}

    lossf = nn.CrossEntropyLoss(label_smoothing=0.1); tr = load(sp['train'], True); history = []; scaler = torch.amp.GradScaler(enabled=AMP)
    def run(params, lr, epochs, tag):
        opt = torch.optim.AdamW(params, lr=lr, weight_decay=1e-4)
        sched = torch.optim.lr_scheduler.OneCycleLR(opt, lr, total_steps=epochs * len(tr)); best, state = -1, None
        for ep in range(epochs):
            net.train()
            for x, y in tr:
                opt.zero_grad()
                with torch.autocast(DEV.type, enabled=AMP): loss = lossf(net(x.to(DEV)), y.to(DEV))
                scaler.scale(loss).backward(); scaler.step(opt); scaler.update(); sched.step()
            pc = per_crop(*probs(sp['val'])); acc = float(np.mean(list(pc.values())))   # every crop counts the same
            history.append(dict(stage=tag, epoch=ep + 1, val=acc)); log(f'  many {tag} {ep + 1}/{epochs}: validation, mean of crops {acc:.1%}, lowest {min(pc, key=pc.get)} {min(pc.values()):.1%}')
            if acc > best: best, state = acc, {k: v.detach().clone() for k, v in m.state_dict().items()}
        m.load_state_dict(state)
    for q in m.parameters(): q.requires_grad = False
    for q in m.classifier.parameters(): q.requires_grad = True
    run(m.classifier.parameters(), 1e-3, EPOCHS_HEAD, 'head')
    for q in m.parameters(): q.requires_grad = True
    run(m.parameters(), LR_FINE, EPOCHS_FINE, 'fine-tune')

    OUT.mkdir(parents=True, exist_ok=True); EXPORT.mkdir(parents=True, exist_ok=True)
    yv, pv = probs(sp['val']); yt, pt = probs(sp['test']); when = datetime.datetime.utcnow().isoformat(timespec='seconds') + 'Z'
    fine = [*np.arange(0.30, 0.995, 0.005), 0.995, 0.998, 0.999]; index = {}; files = []
    for c, d in info.items():
        at = d['at']; pick = lambda y, pr: (y[np.isin(y, at)] - at[0], pr[np.isin(y, at)][:, at])
        v, V = pick(yv, pv); t, Q = pick(yt, pt); p = Q.argmax(1); k = int((p == t).sum()); n = len(d['classes'])
        cut = next((round(float(r['cut']), 3) for r in selective(v, V, fine) if r['answered'] >= MIN_ANSWERED and r['accuracy'] >= TARGET), None)
        a = selective(t, Q, [cut])[0] if cut is not None else None; sure = Q.max(1) >= (cut if cut is not None else 2)
        test = dict(accuracy=k / len(t), ci95=wilson(k, len(t)), n=int(len(t)), selective=selective(t, Q, CUTS), at_cut=a,
                    at_cut_ci95=wilson(a['right'], a['answered']) if a and a['answered'] else None,
                    confusion=confusion_matrix(t, p, labels=range(n)).tolist(),
                    at_cut_per_class={x: dict(named=int((sure & (p == i)).sum()), right=int((sure & (p == i) & (t == i)).sum()), n=int((t == i).sum()))
                                      for i, x in enumerate(d['classes'])} if cut is not None else None,
                    per_class={x: dict(n=int((t == i).sum()), right=int(((p == t) & (t == i)).sum())) for i, x in enumerate(d['classes'])})
        res = dict(status='MODEL', generated=when, ran_on=f'{platform.node()} {platform.machine()}, {DEV}', seconds=round(time.time() - t0), crop=c, name=dict(bn=CROPS[c]['bn'], en=CROPS[c]['en']),
                   data=dict(sources=[dict(source=x['source'], licence=x['licence']) for x in parts_of(c)], photos_in_source=d['totals'], used=d['used'], unreadable=d['bad'],
                             copies_grouped=d['dup'], max_per_class=MAX_PER_CLASS, split=d['split'],
                             split_rule='70/15/15 by difference-hash group, seed 7; test from the same dataset as training (not other farms)'),
                   classes=d['classes'], model=name, image_size=IMG, epochs=dict(head=EPOCHS_HEAD, fine=EPOCHS_FINE), history=history, target=TARGET, cut_from_validation=cut,
                   validation=dict(accuracy=float((V.argmax(1) == v).mean()), n=int(len(v)), at_cut=selective(v, V, [cut])[0] if cut is not None else None),
                   results={name: dict(test=test)}, best=name, augmentation=AUG, field_check=[], shared=dict(file='many', at=at),
                   note='One network shared by all these crops; read among this crop\'s classes only. Epoch and cut-off chosen on validation photos only; test photos scored once after training.')
        f = OUT / f'doctor_{c}_results.json'; json.dump(res, open(f, 'w'), indent=1); files.append(f); index[c] = dict(classes=d['classes'], at=at, cut=cut)
        log(f"{c} TEST {k}/{len(t)} = {k / len(t):.1%}; at cut-off {cut}: " + (f"right {a['right']}/{a['answered']}, answered {a['coverage']:.0%}" if a else 'names nothing'))
    torch.save(m.state_dict(), EXPORT / 'many_doctor.pt')
    onnx, lab = EXPORT / 'many_doctor.onnx', EXPORT / 'many_labels.json'; small = EXPORT / 'many_doctor.int8.onnx'
    m = m.cpu().eval()
    torch.onnx.export(m, torch.zeros(1, 3, IMG, IMG), onnx, input_names=['image'], output_names=['logits'],
                      dynamic_axes={'image': {0: 'n'}, 'logits': {0: 'n'}}, opset_version=17, dynamo=False)
    # int8 for the phone, kept only if it is right as often (within half a point) on every 4th test photo
    import onnxruntime as rt
    from onnxruntime.quantization import quantize_dynamic, QuantType
    quantize_dynamic(str(onnx), str(small), weight_type=QuantType.QInt8, op_types_to_quantize=['MatMul', 'Gemm'])
    net8 = rt.InferenceSession(str(small), providers=['CPUExecutionProvider']); some = range(0, len(sp['test']), 4); r8 = 0
    for i in some:
        z = net8.run(None, {'image': test_tf(Image.open(sp['test'][i][0]).convert('RGB')).unsqueeze(0).numpy()})[0][0]
        r8 += int(np.where(mask[yt[i]].numpy(), z, -1e9).argmax() == yt[i])
    r32 = int((pt.argmax(1) == yt)[list(some)].sum()); n8 = len(some); int8 = r8 / n8 >= r32 / n8 - 0.005
    log(f'many int8: {small.stat().st_size / 1e6:.0f} MB, right {r8}/{n8} against {r32}/{n8} at full size; {"kept" if int8 else "not kept"}')
    small.replace(onnx) if int8 else small.unlink()
    json.dump(dict(crop='many', classes=classes, crops=index, size=IMG, mean=MEAN, std=STD, model=f'{name} · many', cut=None, int8=int8,
                   int8_check=dict(photos=n8, right=r8, full_size_right=r32)), open(lab, 'w'), indent=1)
    if COPY_TO:
        for f in [*files, onnx, lab]: shutil.copy(f, COPY_TO)


if __name__ == '__main__':
    for crop in sys.argv[1:] or list(CROPS):
        try:   # one crop's failure (a missing set, a download error) must not cost the others their run
            train_many() if crop == 'many' else train_crop(crop)
        except Exception as e:
            import traceback; traceback.print_exc(); log(crop, 'FAILED:', repr(e)[:300])
