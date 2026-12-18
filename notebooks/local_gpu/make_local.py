"""Builds one self-contained notebook per crop doctor job, all in one folder, to train on Colab, Kaggle or your own GPU PC.
Each notebook holds everything: what it trains (classes, datasets, disk), how to run it on each of the three, the
training code itself (the Kaggle job script, with run_doctor_crops.py embedded) and the steps. It finds where it runs:
  Colab   -> /content/agros, downloads the sets, zips the results and downloads the zip;
  Kaggle  -> /kaggle/tmp/agros, uses attached sets if present (else downloads them), leaves the zip in /kaggle/working;
  own PC  -> a 'work' folder next to the notebook (or AGROS_WORK), zip next to the notebook.
Same job as the Kaggle round 3 queue (notebooks/kaggle/queue.py SETTINGS). No key or password is inside: the sets are
public (kagglehub, huggingface_hub). Results record where they ran (AGROS_RAN_ON).
Bring results_<crop>.zip back and run: node scripts/ml/promote_doctor.mjs <unzipped folder>  (--apply only if it says promote).
Usage:
  .cache/venv-train/bin/python notebooks/local_gpu/make_local.py [out_dir] [crop ...]
  default out_dir ~/Downloads/Agros_GPU_Training, default crops: the ones not yet improved in round 3."""
import ast, json, os, pathlib, shutil, subprocess, sys

HERE = pathlib.Path(__file__).resolve().parent
ROOT = HERE.parents[1]
# the queue's own settings and job names (notebooks/kaggle/queue.py), read without running the queue
_q = (ROOT / 'notebooks' / 'kaggle' / 'queue.py').read_text()
_call = ast.parse(_q.split('SETTINGS = ', 1)[1].split('\n', 1)[0]).body[0].value   # dict(KEY='value', ...)
SETTINGS = {k.arg: ast.literal_eval(k.value) for k in _call.keywords}
job = lambda crop: f'r3{crop}'
assert "def job(crop): return f'r3{crop}'" in _q, 'queue.py job names changed: update make_local.py'

args = sys.argv[1:]
NEW = '--new' in args   # the 26 crops with no phone model yet (run_doctor_crops.NEW_CROPS)
args = [a for a in args if a != '--new']
OUT = pathlib.Path(args.pop(0)).expanduser() if args and not args[0].isalpha() else \
    pathlib.Path('~/Downloads/Agros_GPU_Training_New_Crops' if NEW else '~/Downloads/Agros_GPU_Training').expanduser()

# download size of each job's public sets, from the Kaggle and Hugging Face listings (Dec 2026, rounded)
SIZE_GB = dict(mango=15.3, lentil=0.3, chili=8.9, banana=18.3, eggplant=20.4, gate=190)
NAMES = dict(mango='Mango (আম)', lentil='Lentil (মসুর)', chili='Chili (মরিচ)', banana='Banana (কলা)',
             eggplant='Eggplant (বেগুন)', gate='Crop check (কোন ফসল?)')
# the training code's own class list for each crop: run_doctor_crops.CANON (crops) and the gate's labels
src_code = (ROOT / 'notebooks' / 'local' / 'run_doctor_crops.py').read_text()
ns = {'__file__': str(ROOT / 'notebooks' / 'local' / 'run_doctor_crops.py'), '__name__': 'agros_classes'}
exec(src_code[:src_code.index('# end of crop tables')], ns)
NEW_CROPS = ns['NEW_CROPS']
CROPS = args or (list(NEW_CROPS) if NEW else ['mango', 'lentil', 'chili', 'banana', 'eggplant', 'gate'])
for _c, (_repo, _bn, _en, _lic, _gb) in NEW_CROPS.items():
    SIZE_GB[_c], NAMES[_c] = _gb, f'{_en} ({_bn})'


def hf_classes(repo):
    """A new crop's classes as the training code will name them: the AgML card's label names, normalised, healthy joined."""
    from huggingface_hub import HfApi
    cd = HfApi().dataset_info(f'Project-AgML/{repo}').card_data.to_dict()
    di = cd['dataset_info']; di = di[0] if isinstance(di, list) else di
    lab = next(f for f in di['features'] if f['name'] == 'label')['dtype']['class_label']['names'].values()
    return sorted({ns['HEALTHY_ALIAS'].get(ns['norm'](n), ns['norm'](n)) for n in lab})
GATE = json.loads((ROOT / 'public' / 'models' / 'doctor' / 'gate_labels.json').read_text())['classes']
_cls = {}
classes = lambda c: GATE if c == 'gate' else _cls.setdefault(c, hf_classes(NEW_CROPS[c][0]) if c in NEW_CROPS else sorted({k for _, k in ns['CANON'][c]}))
HF_SETS = dict(lentil=['Project-AgML/lentil_disease_classification'], chili=['WaruniSHA/chilli-diseases'],
               **{c: [f'Project-AgML/{v[0]}'] for c, v in NEW_CROPS.items()})

SETUP = r'''# 1. Where am I running? Settings and the trials to search (edit TRIALS to skip or add one)
import os, pathlib, shutil, subprocess, sys
CROP = {crop!r}
NEED_GB = {need}   # download size; unpacking needs about the same again
ON_COLAB = 'google.colab' in sys.modules
ON_KAGGLE = os.path.isdir('/kaggle/working')
# The search for the best model: each trial trains the whole model again with other settings. The best is picked on
# VALIDATION photos only (did it reach 95% when sure, and how many photos did it answer); test and field photos are
# never used to pick, so their scores stay honest. Delete a line to skip a trial; the first is the Kaggle round 3 job.
TRIALS = [
    dict(name='t1_convnext288', AGROS_ARCH='convnext_t', AGROS_IMG='288', AGROS_EPOCHS_FINE='25', AGROS_LR_FINE='1e-4'),
    dict(name='t2_convnext384', AGROS_ARCH='convnext_t', AGROS_IMG='384', AGROS_EPOCHS_FINE='30', AGROS_LR_FINE='1e-4'),
    dict(name='t3_effv2s384', AGROS_ARCH='effv2s', AGROS_IMG='384', AGROS_EPOCHS_FINE='30', AGROS_LR_FINE='2e-4'),
    dict(name='t4_convnext288_more', AGROS_ARCH='convnext_t', AGROS_IMG='288', AGROS_EPOCHS_FINE='30', AGROS_LR_FINE='1e-4',
         AGROS_MAX_PER_CLASS='5000'),   # up to twice the photos a class
]
# free Colab stops after a few hours and Kaggle after 12: there, run only the first trial (12 epochs on Colab)
if ON_COLAB: TRIALS = [dict(TRIALS[0], AGROS_EPOCHS_FINE='12')]
elif ON_KAGGLE: TRIALS = TRIALS[:1]
if ON_COLAB: WORK, OUT_ZIP = pathlib.Path('/content/agros'), pathlib.Path('/content')
elif ON_KAGGLE: WORK, OUT_ZIP = pathlib.Path('/kaggle/tmp/agros'), pathlib.Path('/kaggle/working')
else:
    WORK = pathlib.Path(os.environ.get('AGROS_WORK') or pathlib.Path.cwd() / 'work').resolve(); OUT_ZIP = pathlib.Path.cwd()
for d in ('tmp', 'out', 'input', 'kagglehub', 'hf'): (WORK / d).mkdir(parents=True, exist_ok=True)
os.environ['KAGGLEHUB_CACHE'] = str(WORK / 'kagglehub')   # keep the big downloads on WORK's disk
os.environ['HF_HOME'] = str(WORK / 'hf')
free = shutil.disk_usage(WORK).free / 1e9
print('running on', 'Colab' if ON_COLAB else 'Kaggle' if ON_KAGGLE else 'this PC', '| WORK =', WORK)
print(f'free {{free:.0f}} GB, this job needs about {{NEED_GB * 2.2:.0f}} GB | trials:', [t['name'] for t in TRIALS])
if free < NEED_GB * 2.2: print('WARNING: not enough free disk here (own PC: set AGROS_WORK to a bigger disk and restart)')
'''

GPU = r'''# 2. GPU check and Python packages (Colab and Kaggle already have PyTorch; on your PC install it from pytorch.org)
import torch
assert torch.cuda.is_available(), ('No GPU. Colab: Runtime > Change runtime type > T4 GPU. Kaggle: Settings > Accelerator > GPU. '
                                   'Own PC: pip install torch torchvision --index-url https://download.pytorch.org/whl/cu124')
gpu = torch.cuda.get_device_name(0); mem = torch.cuda.get_device_properties(0).total_memory / 1e9
print(gpu, f'{mem:.0f} GB')
where = 'colab ' if ON_COLAB else 'kaggle ' if ON_KAGGLE else 'local GPU '
os.environ['AGROS_RAN_ON'] = where + gpu.replace('Tesla ', '').replace('NVIDIA ', '').replace('GeForce ', '')
subprocess.run([sys.executable, '-m', 'pip', 'install', '-q', 'numpy', 'pillow', 'scikit-learn', 'onnx', 'onnxruntime',
                'huggingface_hub', 'pyarrow', 'kagglehub'], check=True)
'''

DATA = r'''# 3. Datasets: public Kaggle sets, no key needed (Hugging Face sets download during training)
import kagglehub
SETS = {sets!r}
def link(src, dst):
    if dst.exists() or dst.is_symlink(): return
    try: dst.symlink_to(src, target_is_directory=True)
    except OSError:   # Windows without Developer Mode: a directory junction needs no admin rights
        subprocess.run(['cmd', '/c', 'mklink', '/J', str(dst), str(src)], check=True, capture_output=True)
for i, h in enumerate(SETS, 1):
    attached = pathlib.Path('/kaggle/input') / h.split('/')[1]
    if attached.is_dir(): p = attached   # added on Kaggle with "Add Input": no download
    else:
        for attempt in range(3):
            try: p = kagglehub.dataset_download(h); break
            except Exception as e: print('retry', h, e)
        else: raise SystemExit(f'could not download {{h}}')
    link(pathlib.Path(p), WORK / 'input' / h.split('/')[1]); print(f'[{{i}}/{{len(SETS)}}]', h, '->', p, flush=True)
'''

TRAIN = r'''# 4. Train and test every trial (hours each; the log shows each epoch). The training code is in JOB above
import json
BASE = "**{'AGROS_ARCH': 'convnext_t', 'AGROS_IMG': '288', 'AGROS_EPOCHS_HEAD': '2', 'AGROS_EPOCHS_FINE': '25', 'AGROS_AUG': 'field'}"
assert BASE in JOB, 'training code changed: rebuild this notebook'
os.environ['AGROS_DATA'] = (WORK / 'input').as_posix()
os.environ['PYTHONUNBUFFERED'] = '1'
for t in TRIALS:
    out = WORK / 'out' / t['name']
    if (out / f'doctor_{CROP}_results.json').exists(): print('already done:', t['name']); continue
    out.mkdir(parents=True, exist_ok=True)
    env = dict(AGROS_EPOCHS_HEAD='2', AGROS_AUG='field', **{k: v for k, v in t.items() if k != 'name'})
    if int(env['AGROS_IMG']) >= 384 and mem < 16: env.setdefault('AGROS_BATCH', '32')   # bigger photos need more GPU memory
    if mem < 7: env.setdefault('AGROS_BATCH', '16' if int(env['AGROS_IMG']) >= 384 else '32')
    src = JOB.replace(BASE, '**' + repr(env))
    # photos stay in one shared cache (tmp); each trial's results go to its own folder
    for a, b in (('/kaggle/tmp', WORK / 'tmp'), ('/kaggle/working', out), ('/kaggle/input', WORK / 'input')):
        src = src.replace(a, b.as_posix())
    assert '/kaggle/' not in src.replace('notebooks/kaggle/', ''), 'job still points at a Kaggle folder'
    (WORK / 'agros_job.py').write_text(src, encoding='utf-8')
    print('=' * 20, t['name'], env, flush=True)
    p = subprocess.Popen([sys.executable, str(WORK / 'agros_job.py')], stdout=subprocess.PIPE, stderr=subprocess.STDOUT,
                         text=True, encoding='utf-8', errors='replace')
    with open(out / 'train.log', 'a', encoding='utf-8') as log:
        for line in p.stdout: print(line, end='', flush=True); log.write(line)
    print(t['name'], 'exit code', p.wait(), flush=True)
'''

ZIP = r'''# 5. Pick the best trial on VALIDATION photos only, then pack everything: send results_<crop>.zip back
import json
rows = []
for t in TRIALS:
    f = WORK / 'out' / t['name'] / f'doctor_{CROP}_results.json'
    if not f.exists(): print(t['name'], 'has no results (failed or not run)'); continue
    r = json.loads(f.read_text()); v = r.get('validation') or {}; at = v.get('at_cut') or {}
    test = r['results'][r['best']]['test']; tc = test.get('at_cut') or {}
    rows.append(dict(trial=t['name'], reached_95_on_validation=r.get('cut_from_validation') is not None,
                     val_coverage=at.get('coverage') or 0, val_accuracy=v.get('accuracy') or 0,
                     test_accuracy=test['accuracy'], test_sure_accuracy=tc.get('accuracy'), test_sure_coverage=tc.get('coverage')))
assert rows, 'no trial finished'
# rule: reached 95% when sure on validation, then the most validation photos answered, then validation accuracy
best = max(rows, key=lambda x: (x['reached_95_on_validation'], x['val_coverage'], x['val_accuracy']))
print(f"{'trial':24} 95%val  val-answered  val-acc | test-acc  test-sure(acc, answered)")
for x in rows:
    print(f"{x['trial']:24} {str(x['reached_95_on_validation']):6} {x['val_coverage']:12.0%} {x['val_accuracy']:8.1%} | "
          f"{x['test_accuracy']:8.1%}  {x['test_sure_accuracy'] or 0:.1%}, {x['test_sure_coverage'] or 0:.0%}" + ('   <- best' if x is best else ''))
print('Test and field scores are shown for information; they played no part in the pick.')
if not best['reached_95_on_validation']: print('No trial reached 95% when sure on validation: the app would name no disease from this model.')
bd = WORK / 'out' / 'best'
if bd.exists(): shutil.rmtree(bd)
shutil.copytree(WORK / 'out' / best['trial'], bd)
(WORK / 'out' / 'choice.json').write_text(json.dumps(dict(best=best['trial'], rule='validation only: reached 95% when sure, '
    'then coverage, then accuracy', trials=rows, trial_settings=TRIALS), indent=1))
z = shutil.make_archive(str(OUT_ZIP / f'results_{CROP}'), 'zip', WORK / 'out')
print('done:', z)
if ON_COLAB:
    from google.colab import files; files.download(z)
'''


def md(t): return dict(cell_type='markdown', metadata={}, source=t)
def code(t): return dict(cell_type='code', metadata={}, execution_count=None, outputs=[], source=t)


def guide(crop, sets):
    cls, hf = classes(crop), HF_SETS.get(crop, [])
    need = SIZE_GB[crop] * 2.2
    colab_ok = need < 90
    return '\n'.join([
        f'# Agros crop doctor training: {NAMES[crop]}', '',
        'Everything is in this one notebook: the training code, the steps and these notes. It searches for the best model, '
        'aiming at 95% right when the model is sure: on your own GPU PC it trains 4 trials one after another '
        '(ConvNeXt-Tiny 288 px, ConvNeXt-Tiny 384 px, EfficientNetV2-S 384 px, ConvNeXt-Tiny with twice the photos a class; '
        '25 to 30 fine-tune epochs, field-style augmentation, int8 ONNX for the phone) and picks the best on **validation '
        'photos only**. Test and field-check photos are never used to pick, so their scores stay honest. Colab and Kaggle '
        f'run only the first trial (the Kaggle round 3 settings; 12 epochs on free Colab). Edit `TRIALS` in cell 1 '
        'to skip or add a trial. A trial that finished is not run again if you restart.', '',
        f'**Classes ({len(cls)}):** ' + ', '.join(f'`{c}`' for c in cls), '',
        f'**Datasets ({len(sets) + len(hf)} public sets, about {SIZE_GB[crop]} GB to download, about {need:.0f} GB free disk needed):**', '',
        *[f'- [{s}](https://www.kaggle.com/datasets/{s})' for s in sets],
        *[f'- [{h}](https://huggingface.co/datasets/{h}) (downloads during training)' for h in hf], '',
        '## How to run', '',
        '**Google Colab:** colab.research.google.com > File > Upload notebook > this file. Runtime > Change runtime type > '
        '**T4 GPU**. Runtime > **Run all**. Keep the tab open; the last cell downloads `results_' + crop + '.zip`.'
        + ('' if colab_ok else ' **Too big for free Colab disk (about 100 GB): use Kaggle or your own PC.**'), '',
        '**Kaggle:** kaggle.com > Code > New Notebook > File > Import Notebook > this file. Settings: Accelerator **GPU T4 x2** '
        '(or P100), Internet **on**. Run All (or Save Version > Save & Run All to run in the background, up to 12 hours). '
        f'The zip is in the Output tab (`/kaggle/working/results_{crop}.zip`).'
        + (' The Kaggle disk is about 70 GB, which is too small for this job: use your own PC.' if need > 70 else ''), '',
        '**Your own GPU PC (Windows, Linux or WSL):** an NVIDIA GPU with 8 GB or more. Install Python 3.10 to 3.12, then',
        '`pip install torch torchvision --index-url https://download.pytorch.org/whl/cu124` (pick your CUDA version on pytorch.org), '
        '`pip install notebook`, then `jupyter notebook` in this folder, open this file and Run All. The downloads go to a `work` '
        'folder next to the notebook; to use another disk set `AGROS_WORK` first (Windows `set AGROS_WORK=D:\\agros_work`, '
        f'Linux `export AGROS_WORK=/data/agros_work`). The zip `results_{crop}.zip` appears next to the notebook.', '',
        'A run that stops can be started again: finished downloads are kept (own PC). No Kaggle or Hugging Face key is needed.', '',
        '## Honest test', '',
        'Photos are grouped by a difference hash and split 70/15/15 before training, so copies of one photo never sit in both '
        'training and test. Validation picks the confidence cut-off; the test photos are scored once. Sets used as field checks '
        'are never trained on. A model goes into the app only through `node scripts/ml/promote_doctor.mjs` in the Agros '
        'repository, which keeps the shipped model unless the new one is no worse anywhere measured. 95% is the goal, not a '
        'promise: if no trial reaches it on validation, the notebook says so and the app names no disease from that model.', '',
        '## Send back', '',
        f'`results_{crop}.zip`: every trial (scores, ONNX, labels, log), `best/` (the pick) and `choice.json` (the table and '
        f'the rule). In the repository: `node scripts/ml/promote_doctor.mjs <unzipped>/best` (dry run), then `--apply` only '
        'if it says promote.'])


OUT.mkdir(parents=True, exist_ok=True)
for old in OUT.iterdir():   # earlier layout (one folder per job) is replaced by one notebook per job
    if old.is_dir() and old.name[:2].isdigit(): shutil.rmtree(old)
rows = []
for n, crop in enumerate(CROPS, 1):
    env = dict(os.environ, JOB_SUFFIX=job(crop), **SETTINGS)
    subprocess.run([sys.executable, str(ROOT / 'notebooks' / 'kaggle' / 'make_kernel.py'), 'razibr246', 'phone', crop],
                   env=env, cwd=ROOT, check=True, capture_output=True)
    jd = ROOT / 'notebooks' / 'kaggle' / f'job_phone_{job(crop)}'
    sets = [] if crop in NEW_CROPS else json.loads((jd / 'kernel-metadata.json').read_text())['dataset_sources']
    jobsrc = (jd / 'agros_doctor_phone.py').read_text()
    if crop in NEW_CROPS: shutil.rmtree(jd)   # a new crop has no Kaggle job: its folder was only a build step
    assert "'AGROS_EPOCHS_FINE': '25'" in jobsrc
    cells = [md(guide(crop, sets)), code(SETUP.format(crop=crop, need=SIZE_GB[crop])), code(GPU), code(DATA.format(sets=sets)),
             code('# The training code (the Kaggle job script, with run_doctor_crops.py inside). Run this cell; do not edit it.\n'
                  f'JOB = {json.dumps(jobsrc, ensure_ascii=False)}\nprint(len(JOB), "characters of training code")'),
             code(TRAIN), code(ZIP)]
    nb = dict(nbformat=4, nbformat_minor=5, cells=cells,
              metadata=dict(accelerator='GPU', colab=dict(provenance=[], gpuType='T4'),
                            kernelspec=dict(name='python3', display_name='Python 3'), language_info=dict(name='python')))
    f = OUT / f'{n:02d}_agros_{crop}.ipynb'
    f.write_text(json.dumps(nb, indent=1, ensure_ascii=False), encoding='utf-8')
    rows.append((f.name, crop, len(classes(crop)), len(sets) + len(HF_SETS.get(crop, [])), SIZE_GB[crop]))
    print('wrote', f)

where = lambda g: 'own PC only' if g * 2.2 > 70 else 'Colab, Kaggle or own PC'
(OUT / 'README.md').write_text('\n'.join([
    '# Agros crop doctor: notebooks to train on Colab, Kaggle or your own GPU', '',
    *(['26 crops that have no phone model yet. Each trains on one published Project AgML set (the biggest, Bangladesh first, '
       'of the sets already scored in the app); the classes are that set\'s own labels. Run them in any order.']
      if NEW else ['One notebook per job still to improve after Kaggle round 3 (rice, potato and maize were promoted; wheat '
                   'was trained but kept the shipped model; mustard has no new open data).']),
    'Each notebook has everything inside, with its own '
    'instructions in the first cell: upload it to Colab or Kaggle, or open it with Jupyter on a GPU PC, and Run All. '
    'Each ends with `results_<crop>.zip`: send those back.', '',
    '| Notebook | Job | Classes | Datasets | Download | Where |', '|---|---|---|---|---|---|',
    *[f'| {a} | {NAMES[c]} | {k} | {s} | about {g} GB | {where(g)} |' for a, c, k, s, g in rows], '',
    'Built by `notebooks/local_gpu/make_local.py` in the Agros repository. No key or password is inside.', '']), encoding='utf-8')
print('index', OUT / 'README.md')
