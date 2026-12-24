"""Runs a Kaggle job built by notebooks/kaggle/make_kernel.py on Modal (modal.com), a third GPU pool next to Kaggle and
Colab: its free Starter plan includes $30 of compute a month and allows several GPUs at once. The job script is
self-contained (it carries its own copy of the training code), so nothing from the repository is uploaded but that one
file, and no key goes into it; Modal's own token lives in ~/.modal.toml (from `modal token new`), never in the repo.
Only the folders change: /kaggle/tmp -> /tmp (scratch), /kaggle/working -> /out (a Modal volume), and the run is
labelled AGROS_RAN_ON='modal <gpu>' so a result never claims to come from Kaggle, Colab or the laptop.
Usage:
  .cache/venv-train/bin/modal run --detach notebooks/modal/run_job.py --job notebooks/kaggle/jobs/job_voice --gpu L4
  .cache/venv-train/bin/modal volume get agros-out <job>/ .cache/modal_out/      # results, once it has finished"""
import pathlib
import modal

app = modal.App('agros-train')
image = (modal.Image.debian_slim(python_version='3.12')
         .apt_install('ffmpeg', 'libsndfile1')
         .pip_install('torch', 'torchvision', 'transformers', 'accelerate', 'scikit-learn', 'pandas', 'numpy', 'pillow',
                      'jiwer', 'huggingface_hub', 'pyarrow', 'soundfile', 'librosa', 'timm'))
out = modal.Volume.from_name('agros-out', create_if_missing=True)


def run(name: str, src: str, gpu: str):
    import os, subprocess, sys
    src = src.replace('/kaggle/tmp', '/tmp').replace('/kaggle/working', f'/out/{name}')
    os.makedirs(f'/out/{name}', exist_ok=True)
    pathlib.Path('/tmp/agros_job.py').write_text(src)
    env = dict(os.environ, AGROS_RAN_ON=f'modal {gpu}', PYTHONUNBUFFERED='1')
    r = subprocess.run([sys.executable, '/tmp/agros_job.py'], env=env)
    out.commit()
    print('exit', r.returncode, 'outputs', os.listdir(f'/out/{name}'))


# one function per GPU type, 24 h limit (the voice job is the longest, about 6 h on a T4)
@app.function(image=image, gpu='L4', timeout=24 * 3600, volumes={'/out': out})
def run_l4(name: str, src: str): run(name, src, 'L4')

@app.function(image=image, gpu='T4', timeout=24 * 3600, volumes={'/out': out})
def run_t4(name: str, src: str): run(name, src, 'T4')

@app.function(image=image, gpu='A10G', timeout=24 * 3600, volumes={'/out': out})
def run_a10g(name: str, src: str): run(name, src, 'A10G')


@app.local_entrypoint()
def main(job: str, gpu: str = 'L4'):
    d = pathlib.Path(job)
    script = next(p for p in sorted(d.glob('*.py')))
    src = script.read_text()
    assert '/kaggle/' in src, 'not a job built by make_kernel.py'
    fn = {'L4': run_l4, 'T4': run_t4, 'A10G': run_a10g}[gpu.upper()]
    print('starting', d.name, 'on a Modal', gpu)
    fn.remote(d.name, src)
