# Notebooks and training

Everything that trains or measures a model. Nothing here runs in the app: finished models go to `public/models/`, their scores to
`src/data/models/`, and a photo model changes only through `node scripts/ml/promote_doctor.mjs <run> --apply`.

| Folder or file | What it holds |
| --- | --- |
| [`agros_colab_training.ipynb`](agros_colab_training.ipynb) | The public training notebook: harvest, tomato leaf and search models. It stays here because the judges' page links to it |
| [`chakra_llm/`](chakra_llm) | Agros's own language model for Chakra (Gemma, LoRA). `make_chakra_llm.py` writes the notebook: edit the script, not the notebook |
| [`colab/`](colab) | Kaggle jobs turned into Colab notebooks by `make_colab.py` |
| [`data/`](data) | Training and test inputs, written by `npm run colab:data` and `npm run data:chakra-sft` |
| [`kaggle/`](kaggle) | Kaggle training: `make_kernel.py` builds a job, `queue.py` sends and collects them by itself, `push_round4.py` sends round 4, `batch_runner.py` trains many crops in one session |
| [`kaggle/jobs/`](kaggle/jobs) | One folder for each job that was built. They are generated: change the script in `local/` and build again |
| [`local/`](local) | The training scripts themselves. `run_doctor_crops.py` trains the crop doctor's photo models |
| [`local_gpu/`](local_gpu) | `make_local.py` writes the same training as notebooks for a computer with its own GPU |
| [`modal/`](modal) | Runs a Kaggle job on Modal's GPUs |

Job names under `kaggle/jobs/`: `job_phone_*` are phone models (`r3…` round 3, `v…` earlier tries), `job_ft_*` fine-tuning, `job_small_*` small
measurements, `job_voice` speech recognition, `job_llama_agros` Agros's Llama (built by `scripts/ml/make_llama_job.mjs`, not committed).
