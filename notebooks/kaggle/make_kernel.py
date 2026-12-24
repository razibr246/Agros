"""Builds the Kaggle job that trains the crop doctor's big datasets on a free cloud GPU instead of the laptop.
It packs notebooks/local/run_rice.py, run_rice_ft.py and run_crops.py into one Kaggle script (no repository access is
needed, so unpushed work runs too), which on Kaggle:
  1. scores the 7 big crop datasets (cauliflower, papaya, turmeric, guava, ash gourd, bean/cowpea, malabar spinach),
     deleting each one's photos after its features are taken (Kaggle's disk is limited);
  2. runs the rice model and the fine-tuned rice model (ConvNeXt-Tiny) on the GPU;
  3. leaves crop_disease_results.json, rice_results.json and rice_ft_results.json in /kaggle/working (the job's output).
Usage (after `kaggle auth login`, or a token in ~/.kaggle/access_token):
  .cache/venv-train/bin/python notebooks/kaggle/make_kernel.py <kaggle-username>
  .cache/venv-train/bin/kaggle kernels push -p notebooks/kaggle/jobs/job --accelerator NvidiaTeslaT4
  .cache/venv-train/bin/kaggle kernels status <kaggle-username>/agros-crop-doctor
  .cache/venv-train/bin/kaggle kernels output <kaggle-username>/agros-crop-doctor -p .cache/kaggle_out
then copy the three JSON files into src/data/models/colab/. Nothing here holds a key."""
import json, os, pathlib, sys

HERE = pathlib.Path(__file__).resolve().parent
JOBS = HERE / 'jobs'   # every job folder that is built and pushed
LOCAL = HERE.parent / 'local'
user = sys.argv[1] if len(sys.argv) > 1 else 'YOUR-KAGGLE-USERNAME'
# optional: a second job that scores only the named crops (no rice), e.g. the small datasets
# third job ('ft'): fine-tune the crops that stayed below 95% when sure (run_crops_ft.py), on the GPU
MODE = sys.argv[2] if len(sys.argv) > 2 else 'big'
if MODE == 'voice':   # fourth job: speech recognition (notebooks/local/run_voice.py) on the GPU
    JOB = JOBS / 'job_voice'; JOB.mkdir(parents=True, exist_ok=True)
    src = (LOCAL / 'run_voice.py').read_text()
    CANDIDATES = ['openai/whisper-small', 'openai/whisper-large-v3-turbo', 'OmiKhan/bangla-asr-whisper-medium',
                  'bengaliAI/tugstugi_bengaliai-asr_whisper-medium', 'bengaliAI/tugstugi_bengaliai-regional-asr_whisper-medium',
                  'SayedShaun/bengali-whisper-medium', 'asif00/whisper-bangla', 'arif11/bangla-ASR-v5', 'ARTPARK-IISc/whisper-medium-vaani-bengali']
    (JOB / 'agros_voice.py').write_text(f'''# Agros speech recognition on Kaggle (built by notebooks/kaggle/make_kernel.py voice; edit run_voice.py, not this).
import os, subprocess, sys, shutil, pathlib, glob
ROOT = pathlib.Path('/kaggle/tmp/agros'); (ROOT / 'src/data/models/colab').mkdir(parents=True, exist_ok=True)
CODE = pathlib.Path('/kaggle/tmp/code'); CODE.mkdir(parents=True, exist_ok=True)
(CODE / 'run_voice.py').write_text({json.dumps(src)})
env = dict(os.environ, AGROS_ROOT=str(ROOT), DELETE_AFTER='1', PYTHONUNBUFFERED='1', VOICE_N='400', VOICE_N2='1035')
def run(*args):
    print('$', *args, flush=True)
    r = subprocess.run([sys.executable, 'run_voice.py', *args], cwd=CODE, env=env)
    print('exit', r.returncode, flush=True)
subprocess.run([sys.executable, '-m', 'pip', 'install', '-q', 'jiwer', 'huggingface_hub', 'pyarrow', 'soundfile', 'librosa'])
run('fetch'); run('prep')
run('baseline', *{CANDIDATES!r})
run('train', 'bn', '2000'); run('train', 'en', '600')
run('results')
shutil.copy(ROOT / 'src/data/models/colab/voice_results.json', '/kaggle/working/')
for d in (ROOT / '.cache/voice/models').glob('*'):   # the fine-tuned models, to use later without retraining
    shutil.copytree(d, pathlib.Path('/kaggle/working/models') / d.name, dirs_exist_ok=True)
print('outputs:', os.listdir('/kaggle/working'))
''')
    (JOB / 'kernel-metadata.json').write_text(json.dumps({
        'id': f'{user}/agros-voice', 'title': 'agros-voice', 'code_file': 'agros_voice.py', 'language': 'python',
        'kernel_type': 'script', 'is_private': True, 'enable_gpu': True, 'enable_tpu': False, 'enable_internet': True,
        'dataset_sources': [], 'competition_sources': [], 'kernel_sources': [], 'model_sources': []}, indent=1))
    print('built', JOB, 'for', user); sys.exit(0)
if MODE == 'batch':   # many crops in one session (batch_runner.py); BATCH = its JSON, JOB_SUFFIX = the batch's name
    sfx = os.environ['JOB_SUFFIX']; JOB = JOBS / f'job_phone_{sfx}'; JOB.mkdir(parents=True, exist_ok=True)
    (JOB / 'agros_doctor_batch.py').write_text(f'''# Agros crop doctor models, many crops in one Kaggle session (built by notebooks/kaggle/make_kernel.py batch; edit batch_runner.py, not this).
import os, pathlib, subprocess, sys
CODE = pathlib.Path('/kaggle/tmp/code'); CODE.mkdir(parents=True, exist_ok=True)
(CODE / 'run_doctor_crops.py').write_text({json.dumps((LOCAL / 'run_doctor_crops.py').read_text())})
(CODE / 'web_train_photos.json').write_text({json.dumps(pathlib.Path(os.environ.get('WEB_LIST') or LOCAL / 'web_train_photos.json').read_text())})
(CODE / 'batch_runner.py').write_text({json.dumps((HERE / 'batch_runner.py').read_text())})
subprocess.run([sys.executable, '-m', 'pip', 'install', '-q', 'onnx', 'onnxruntime', 'huggingface_hub', 'pyarrow'])
subprocess.run([sys.executable, 'batch_runner.py'], cwd=CODE, env=dict(os.environ, BATCH_CODE=str(CODE), BATCH={os.environ['BATCH']!r}))
''')
    (JOB / 'kernel-metadata.json').write_text(json.dumps({
        'id': f'{user}/agros-doctor-phone-{sfx}', 'title': f'agros-doctor-phone-{sfx}', 'code_file': 'agros_doctor_batch.py', 'language': 'python',
        'kernel_type': 'script', 'is_private': True, 'enable_gpu': True, 'enable_tpu': False, 'enable_internet': True,
        'dataset_sources': json.loads(os.environ.get('BATCH_SETS', '[]')), 'competition_sources': [], 'kernel_sources': [], 'model_sources': []}, indent=1))
    print('built', JOB, 'for', user); sys.exit(0)
if MODE == 'phone':   # phone-sized ONNX models for crops with no on-phone model (notebooks/local/run_doctor_crops.py)
    sfx = os.environ.get('JOB_SUFFIX'); JOB = JOBS / ('job_phone' + ('_' + sfx if sfx else '')); JOB.mkdir(parents=True, exist_ok=True)
    src = (LOCAL / 'run_doctor_crops.py').read_text()
    crops = sys.argv[3:] or ['wheat', 'mustard']
    import ast, re as _re
    new_sets = ast.literal_eval(_re.search(r'NEW_CROP_SETS = (\[.*?\])', src, _re.S).group(1))
    # round 3: a job attaches only the sets its crops need (SETS_FOR in run_doctor_crops.py), not every set at once
    sys.path.insert(0, str(LOCAL)); os.environ.setdefault('AGROS_SETS_ONLY', '1')
    sets_for = None
    try:
        import importlib.util as _iu
        _m = _re.search(r"SETS_FOR = (\{.*?\n\})", src, _re.S)
        sets_for = ast.literal_eval(_m.group(1)) if _m else None
        r3 = {m.group(1): f"{m.group(2)}/{m.group(1)}" for m in _re.finditer(r"kag\('([^']+)', '([^']+)'", src)}
        r3_by_crop = {}
        _blk = _re.search(r"ROUND3 = \{(.*?)\n\}", src, _re.S).group(1)
        _pieces = _re.split(r"\n    '(\w+)': \[", '\n' + _blk)
        for _c, _body in zip(_pieces[1::2], _pieces[2::2]):
            r3_by_crop[_c] = [r3[m] for m in _re.findall(r"kag\('([^']+)'", _body)]
        for _c, _refs in r3_by_crop.items(): sets_for[_c] = [*sets_for.get(_c, []), *_refs]
        _skip = ast.literal_eval(_re.search(r'GATE_SKIP = (\[.*?\])', src, _re.S).group(1))
        sets_for['gate'] = sorted(({r for v in sets_for.values() for r in v} | {'emmarex/plantdisease', 'jessicali9530/caltech256'}) - set(_skip))
        # crops with one Project-AgML set each: read from Hugging Face inside the job, so no Kaggle set is attached
        for _c in _re.findall(r"^    '(\w+)': \(", _re.search(r'NEW_CROPS = \{.*?\n(.*?)\n\}', src, _re.S).group(1), _re.M): sets_for.setdefault(_c, [])
        sets_for['many'] = []   # one network for all of them (train_many)
    except Exception as _e:
        print('SETS_FOR not read, attaching every set:', _e); sets_for = None
    # training settings set here (AGROS_ARCH, AGROS_IMG, AGROS_EPOCHS_*, AGROS_LR_FINE, AGROS_BATCH, AGROS_MAX_PER_CLASS) go into the job
    tune = {k: v for k, v in os.environ.items() if k in ('AGROS_ARCH', 'AGROS_IMG', 'AGROS_EPOCHS_HEAD', 'AGROS_EPOCHS_FINE',
                                                         'AGROS_LR_FINE', 'AGROS_BATCH', 'AGROS_MAX_PER_CLASS', 'AGROS_AUG', 'AGROS_WHEAT_MORE')}
    (JOB / 'agros_doctor_phone.py').write_text(f'''# Agros phone crop doctor models on Kaggle (built by notebooks/kaggle/make_kernel.py phone; edit run_doctor_crops.py, not this).
import os, subprocess, sys, pathlib
ROOT = pathlib.Path('/kaggle/tmp/agros'); ROOT.mkdir(parents=True, exist_ok=True)
CODE = pathlib.Path('/kaggle/tmp/code'); CODE.mkdir(parents=True, exist_ok=True)
(CODE / 'run_doctor_crops.py').write_text({json.dumps(src)})
(CODE / 'web_train_photos.json').write_text({json.dumps(pathlib.Path(os.environ.get('WEB_LIST') or LOCAL / 'web_train_photos.json').read_text())})
env = dict(os.environ, AGROS_ROOT=str(ROOT), AGROS_COPY_TO='/kaggle/working', PYTHONUNBUFFERED='1', **{tune!r})
subprocess.run([sys.executable, '-m', 'pip', 'install', '-q', 'onnx', 'onnxruntime', 'huggingface_hub', 'pyarrow'])
r = subprocess.run([sys.executable, 'run_doctor_crops.py', *{crops!r}], cwd=CODE, env=env)
print('exit', r.returncode, 'outputs:', os.listdir('/kaggle/working'), flush=True)
''')
    (JOB / 'kernel-metadata.json').write_text(json.dumps({
        'id': f'{user}/agros-doctor-phone' + ('-' + sfx if sfx else ''), 'title': 'agros-doctor-phone' + ('-' + sfx if sfx else ''), 'code_file': 'agros_doctor_phone.py', 'language': 'python',
        'kernel_type': 'script', 'is_private': True, 'enable_gpu': True, 'enable_tpu': False, 'enable_internet': True,
        'dataset_sources': sorted({r for c in crops for r in sets_for[c]}) if sets_for and all(c in sets_for for c in crops) else ['kushagra3204/wheat-plant-diseases', 'ruhul20/mustard-flea-beetle-dataset', 'rtlmhjbn/ip02-dataset', 'imbikramsaha/paddy-doctor',
                            # field check (never trained on) and the crop check's plants and everyday things
                            'vbookshelf/rice-leaf-diseases', 'raihan150146/rice-leaf-diseases-dataset', 'olyadgetch/wheat-leaf-dataset',
                            'emmarex/plantdisease', 'jessicali9530/caltech256',
                            # more wheat sources for training (the Ethiopian olyadgetch set stays the field check)
                            'shadabhussain/cgiar-computer-vision-for-crop-disease', 'salmaneunus/wheat-blast-new-dataset-train-val-test',
                            'yasserhessein/wheat-disease-dataset-small', 'jocelyndumlao/wheat-nitrogen-deficiency-and-leaf-rust-image',
                            'shayanriyaz/riceleafs',
                            # mango, potato, maize, eggplant, banana, chili and their field checks (NEW_CROP_SETS in run_doctor_crops.py)
                            *new_sets],
        'competition_sources': [], 'kernel_sources': [], 'model_sources': []}, indent=1))
    print('built', JOB, 'for', user); sys.exit(0)
SMALL, FT = MODE == 'small', MODE == 'ft'
CROPS = {'small': tuple(sys.argv[3:]) or ('jute', 'tea', 'potato', 'lentil', 'chili', 'onion', 'blackgram', 'cotton', 'groundnut', 'lemon', 'betel'),
         'ft': tuple(sys.argv[3:]) or ('papaya', 'guava', 'ashgourd', 'malabar'),
         'big': ('cauliflower', 'papaya', 'turmeric', 'guava', 'ashgourd', 'bean', 'malabar')}[MODE]
SLUG = {'small': 'agros-crop-doctor-small', 'ft': 'agros-crop-doctor-ft', 'big': 'agros-crop-doctor'}[MODE]
if (FT or SMALL) and os.environ.get('JOB_SUFFIX'): SLUG += '-' + os.environ['JOB_SUFFIX']   # a second fine-tune job alongside the first
# AGROS_TARGET=0.97: the stricter check, as its own job and results file (crop_disease_results_97.json), on the GPU
TGT = os.environ.get('AGROS_TARGET')
if TGT: SLUG += f'-t{round(float(TGT) * 100)}'
JOB = JOBS / ({'small': 'job_small', 'ft': 'job_ft', 'big': 'job'}[MODE] + (('_' + os.environ['JOB_SUFFIX']) if (FT or SMALL) and os.environ.get('JOB_SUFFIX') else '') + (f'_t{round(float(TGT) * 100)}' if TGT else '')); JOB.mkdir(parents=True, exist_ok=True)

mods = {n: (LOCAL / n).read_text() for n in ('run_rice.py', 'run_rice_ft.py', 'run_crops.py', 'run_crops_ft.py')}
script = f'''# Agros crop doctor training on Kaggle (built by notebooks/kaggle/make_kernel.py; edit the local scripts, not this).
import os, subprocess, sys, shutil, pathlib, glob
ROOT = pathlib.Path('/kaggle/tmp/agros'); (ROOT / 'src/data/models/colab').mkdir(parents=True, exist_ok=True)
CODE = pathlib.Path('/kaggle/tmp/code'); CODE.mkdir(parents=True, exist_ok=True)
MODS = {json.dumps(mods)}
for name, src in MODS.items(): (CODE / name).write_text(src)
env = dict(os.environ, AGROS_ROOT=str(ROOT), DELETE_AFTER='1', PYTHONUNBUFFERED='1', AGROS_COPY_TO='/kaggle/working'{', AGROS_TARGET=' + repr(TGT) if TGT else ''}{', AGROS_EXTRA_TARGETS=' + repr(os.environ['AGROS_EXTRA_TARGETS']) + ", AGROS_KEEP_FEATURES='/kaggle/working/features'" if os.environ.get('AGROS_EXTRA_TARGETS') else ''}{', AGROS_MAX_PER_CLASS=' + repr(os.environ['AGROS_MAX_PER_CLASS']) if os.environ.get('AGROS_MAX_PER_CLASS') else ''})
def run(*args):
    print('$', *args, flush=True)
    r = subprocess.run([sys.executable, *args], cwd=CODE, env=env)
    print('exit', r.returncode, flush=True)
subprocess.run([sys.executable, '-m', 'pip', 'install', '-q', 'huggingface_hub', 'pyarrow'])
run({'run_crops_ft.py' if FT else 'run_crops.py'!r}, *{list(CROPS)!r})
# rice: download the two Bangladeshi sets, then the frozen-feature model, then the fine-tuned one
from huggingface_hub import snapshot_download
for r in ([] if {SMALL or FT!r} else ('Dhan-Shomadhan_rice_leaf_disease_classification', 'rice_leaf_disease_classification_bd')):
    snapshot_download(repo_id='Project-AgML/' + r, repo_type='dataset', local_dir=str(ROOT / '.cache/datasets/rice' / r))
if not {SMALL or FT!r}:
    run('run_rice.py')
    run('run_rice_ft.py')
for f in glob.glob(str(ROOT / 'src/data/models/colab/*.json')): shutil.copy(f, '/kaggle/working/')
print('outputs:', os.listdir('/kaggle/working'))
'''
(JOB / 'agros_crop_doctor.py').write_text(script)
(JOB / 'kernel-metadata.json').write_text(json.dumps({
    'id': f'{user}/{SLUG}', 'title': SLUG, 'code_file': 'agros_crop_doctor.py',
    'language': 'python', 'kernel_type': 'script', 'is_private': True,
    'enable_gpu': not SMALL or bool(TGT) or bool(os.environ.get('AGROS_GPU')), 'enable_tpu': False, 'enable_internet': True,
    'dataset_sources': [], 'competition_sources': [], 'kernel_sources': [], 'model_sources': [],
}, indent=1))
print('built', JOB, 'for', user)
