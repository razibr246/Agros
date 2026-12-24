"""Pushes round 4 (field photos for the crops that failed the web photo test) as one Kaggle batch: b<n>, two crops at a time.
Round 5: the crop "gate37" is the crop check taught all 37 crops from field photos (AGROS_GATE_WILD), "gate37s" the same as a small
MobileNet for old phones; both write the ordinary "gate" files into their own folder, r4gate37 and r4gate37s.
Usage: python notebooks/kaggle/push_round4.py <name> <stop_after_h> [crop ...]     (--dry builds without pushing)
The outputs are r4<crop> folders; collect with: kaggle kernels output razibr246/agros-doctor-phone-<name> -p .cache/kaggle_out/<name>"""
import json, os, pathlib, subprocess, sys
HERE = pathlib.Path(__file__).resolve().parent; JOBS = HERE / 'jobs'; ROOT = HERE.parents[1]; USER = 'razibr246'
dry = '--dry' in sys.argv; a = [x for x in sys.argv[1:] if x != '--dry']
name, stop, crops = a[0], float(a[1]), a[2:] or ['wheat', 'mango', 'banana', 'mustard']
SET = dict(AGROS_ARCH='convnext_t', AGROS_IMG='288', AGROS_EPOCHS_HEAD='2', AGROS_EPOCHS_FINE='15', AGROS_AUG='field', AGROS_SETS_ONLY='1')
GATE = dict(SET, AGROS_GATE_WILD='1', AGROS_EPOCHS_FINE='12')
OWN = {'gate37': ('gate', GATE), 'gate37s': ('gate', {**GATE, 'AGROS_ARCH': 'mnv3', 'AGROS_IMG': '224', 'AGROS_EPOCHS_FINE': '20'})}
PRODUCE = {'tomatofruit', 'potatotuber'}   # the harvested part: only caltech256 comes from Kaggle, the photos from Hugging Face
# the Kaggle sets each crop needs, worked out by the one-crop builder
subprocess.run([sys.executable, HERE / 'make_kernel.py', USER, 'phone', *(dict.fromkeys(OWN.get(c, (c,))[0] for c in crops if c not in PRODUCE) or ['mustard'])], env=dict(os.environ, JOB_SUFFIX='r4sets'), check=True, capture_output=True)
tmp = JOBS / 'job_phone_r4sets'; sets = json.loads((tmp / 'kernel-metadata.json').read_text())['dataset_sources']
if set(crops) <= PRODUCE: sets = ['jessicali9530/caltech256']
for f in tmp.iterdir(): f.unlink()
tmp.rmdir()
batch = dict(stop_after_h=stop, items=[dict(name=f'r4{c}', crop=OWN.get(c, (c,))[0], env=OWN.get(c, (c, SET))[1]) for c in crops])
subprocess.run([sys.executable, HERE / 'make_kernel.py', USER, 'batch'], check=True,
               env=dict(os.environ, JOB_SUFFIX=name, BATCH=json.dumps(batch), BATCH_SETS=json.dumps(sets)))
print(len(sets), 'sets,', crops)
if not dry: print(subprocess.run(['kaggle', 'kernels', 'push', '-p', str(JOBS / f'job_phone_{name}'), '--accelerator', 'NvidiaTeslaT4'], capture_output=True, text=True).stdout)
