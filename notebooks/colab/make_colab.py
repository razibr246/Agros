"""Turns a Kaggle job built by notebooks/kaggle/make_kernel.py into a Google Colab notebook, so a second free GPU can run
work while Kaggle's two GPU slots are busy. The job script is self-contained (it carries its own copy of the training
code), so the notebook needs no repository access and holds no key; only the folders change:
  /kaggle/tmp -> /content/tmp (scratch), /kaggle/working -> /content/out (results).
The run is labelled with AGROS_RAN_ON ('colab <GPU name>'), so results never claim to come from Kaggle or the laptop.
Usage:
  .cache/venv-train/bin/python notebooks/colab/make_colab.py notebooks/kaggle/jobs/job_ft_colab [name]
then open https://colab.research.google.com, File > Upload notebook, pick notebooks/colab/<name>.ipynb,
Runtime > Change runtime type > T4 GPU, and Runtime > Run all. Keep the tab open; the last cell downloads a zip."""
import json, pathlib, sys

job = pathlib.Path(sys.argv[1]).resolve()
script = next(p for p in sorted(job.glob('*.py')))
name = sys.argv[2] if len(sys.argv) > 2 else job.name.replace('job_', 'agros_') + '_colab'
# optional third argument: the Kaggle sets to fetch, comma-separated (owner/slug), e.g. for a wheat job
KAGGLE_SETS = [h for h in (sys.argv[3] if len(sys.argv) > 3 else '').split(',') if h]
src = script.read_text().replace('/kaggle/tmp', '/content/tmp').replace('/kaggle/working', '/content/out').replace('/kaggle/input', '/content/input')  # Colab has no attached Kaggle sets
assert '/kaggle/' not in src.replace('/kaggle/make_kernel.py', ''), 'job still refers to a Kaggle folder'

def md(text): return dict(cell_type='markdown', metadata={}, source=text)
def code(text): return dict(cell_type='code', metadata={}, execution_count=None, outputs=[], source=text)

cells = [
    md(f'# Agros training job on Colab ({script.name})\n\nBuilt by `notebooks/colab/make_colab.py` from `{job.name}`. '
       'Runtime > Change runtime type > **T4 GPU**, then Runtime > **Run all**. Keep this tab open until the last cell '
       'downloads `results.zip`; put its JSON files in `src/data/models/colab/`. No key or password is needed.'),
    code("import os, torch, pathlib\n"
         "assert torch.cuda.is_available(), 'No GPU: Runtime > Change runtime type > T4 GPU'\n"
         "gpu = torch.cuda.get_device_name(0); print(gpu)\n"
         "os.environ['AGROS_RAN_ON'] = 'colab ' + gpu.replace('Tesla ', '').replace('NVIDIA ', '')\n"
         "pathlib.Path('/content/out').mkdir(parents=True, exist_ok=True)"),
    *([code("# Kaggle sets this job reads (Colab has none attached): public, so kagglehub needs no key\n"
            "import os, pathlib, subprocess, sys\n"
            "subprocess.run([sys.executable, '-m', 'pip', 'install', '-q', 'kagglehub'])\n"
            "import kagglehub\n"
            "pathlib.Path('/content/input').mkdir(parents=True, exist_ok=True)\n"
            f"for h in {KAGGLE_SETS!r}:\n"
            "    p = kagglehub.dataset_download(h); link = pathlib.Path('/content/input') / h.split('/')[1]\n"
            "    link.exists() or link.symlink_to(p); print(h, '->', p)")] if KAGGLE_SETS else []),
    code('%%writefile /content/agros_job.py\n' + src),
    code('!python /content/agros_job.py'),
    code("import shutil\nfrom google.colab import files\n"
         "shutil.make_archive('/content/results', 'zip', '/content/out')\nfiles.download('/content/results.zip')"),
]
nb = dict(nbformat=4, nbformat_minor=5, cells=cells,
          metadata=dict(accelerator='GPU', colab=dict(provenance=[], gpuType='T4'),
                        kernelspec=dict(name='python3', display_name='Python 3'), language_info=dict(name='python')))
out = pathlib.Path(__file__).resolve().parent / f'{name}.ipynb'
out.write_text(json.dumps(nb, indent=1, ensure_ascii=False))
print('wrote', out)
