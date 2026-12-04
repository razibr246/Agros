"""Builds the Kaggle job that trains the crop doctor's big datasets on a free cloud GPU instead of the laptop.
It packs notebooks/local/run_rice.py, run_rice_ft.py and run_crops.py into one Kaggle script (no repository access is
needed, so unpushed work runs too), which on Kaggle:
  1. scores the 7 big crop datasets (cauliflower, papaya, turmeric, guava, ash gourd, bean/cowpea, malabar spinach),
     deleting each one's photos after its features are taken (Kaggle's disk is limited);
  2. runs the rice model and the fine-tuned rice model (ConvNeXt-Tiny) on the GPU;
  3. leaves crop_disease_results.json, rice_results.json and rice_ft_results.json in /kaggle/working (the job's output).
Usage (after `kaggle auth login`, or a token in ~/.kaggle/access_token):
  .cache/venv-train/bin/python notebooks/kaggle/make_kernel.py <kaggle-username>
  .cache/venv-train/bin/kaggle kernels push -p notebooks/kaggle/job --accelerator NvidiaTeslaT4
  .cache/venv-train/bin/kaggle kernels status <kaggle-username>/agros-crop-doctor
  .cache/venv-train/bin/kaggle kernels output <kaggle-username>/agros-crop-doctor -p .cache/kaggle_out
then copy the three JSON files into src/data/models/colab/. Nothing here holds a key."""
import json, pathlib, sys

HERE = pathlib.Path(__file__).resolve().parent
LOCAL = HERE.parent / 'local'
user = sys.argv[1] if len(sys.argv) > 1 else 'YOUR-KAGGLE-USERNAME'
# optional: a second job that scores only the named crops (no rice), e.g. the small datasets
# third job ('ft'): fine-tune the crops that stayed below 95% when sure (run_crops_ft.py), on the GPU
MODE = sys.argv[2] if len(sys.argv) > 2 else 'big'
SMALL, FT = MODE == 'small', MODE == 'ft'
CROPS = {'small': tuple(sys.argv[3:]) or ('jute', 'tea', 'potato', 'lentil', 'chili', 'onion', 'blackgram', 'cotton', 'groundnut', 'lemon', 'betel'),
         'ft': tuple(sys.argv[3:]) or ('papaya', 'guava', 'ashgourd', 'malabar'),
         'big': ('cauliflower', 'papaya', 'turmeric', 'guava', 'ashgourd', 'bean', 'malabar')}[MODE]
SLUG = {'small': 'agros-crop-doctor-small', 'ft': 'agros-crop-doctor-ft', 'big': 'agros-crop-doctor'}[MODE]
JOB = HERE / {'small': 'job_small', 'ft': 'job_ft', 'big': 'job'}[MODE]; JOB.mkdir(exist_ok=True)

mods = {n: (LOCAL / n).read_text() for n in ('run_rice.py', 'run_rice_ft.py', 'run_crops.py', 'run_crops_ft.py')}
script = f'''# Agros crop doctor training on Kaggle (built by notebooks/kaggle/make_kernel.py; edit the local scripts, not this).
import os, subprocess, sys, shutil, pathlib, glob
ROOT = pathlib.Path('/kaggle/tmp/agros'); (ROOT / 'src/data/models/colab').mkdir(parents=True, exist_ok=True)
CODE = pathlib.Path('/kaggle/tmp/code'); CODE.mkdir(parents=True, exist_ok=True)
MODS = {json.dumps(mods)}
for name, src in MODS.items(): (CODE / name).write_text(src)
env = dict(os.environ, AGROS_ROOT=str(ROOT), DELETE_AFTER='1', PYTHONUNBUFFERED='1')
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
    'enable_gpu': not SMALL, 'enable_tpu': False, 'enable_internet': True,
    'dataset_sources': [], 'competition_sources': [], 'kernel_sources': [], 'model_sources': [],
}, indent=1))
print('built', JOB, 'for', user)
