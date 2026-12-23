"""Trains many crop doctor models one after another inside ONE Kaggle session, so the next crop starts by itself with no
laptop and no key (make_kernel.py batch puts this file and run_doctor_crops.py into the job).
One worker per GPU; each crop has its own folder in the output, copied as soon as that crop is done. No new crop starts
after STOP_AFTER_H hours, so the session ends cleanly before Kaggle's 12 hour limit; notebooks/kaggle/queue.py puts the
crops that did not start into the next batch. Reads BATCH (JSON: items [{name, crop, env}], stop_after_h)."""
import json, os, pathlib, queue, shutil, subprocess, sys, threading, time

CODE = pathlib.Path(os.environ['BATCH_CODE'])
WORK = pathlib.Path(os.environ.get('BATCH_WORK', '/kaggle/tmp'))
OUT = pathlib.Path(os.environ.get('BATCH_OUT', '/kaggle/working'))
B = json.loads(os.environ['BATCH'])
T0 = time.time()
todo = queue.Queue()
for it in B['items']: todo.put(it)
done = {}


def gpus():
    if os.environ.get('BATCH_GPUS'): return int(os.environ['BATCH_GPUS'])
    r = subprocess.run(['nvidia-smi', '-L'], capture_output=True, text=True)
    return max(1, r.stdout.count('GPU '))


def worker(g, n):
    while (time.time() - T0) / 3600 < B['stop_after_h']:
        try: it = todo.get_nowait()
        except queue.Empty: return
        name = it['name']; out = OUT / name; root = WORK / name; out.mkdir(parents=True, exist_ok=True); root.mkdir(parents=True, exist_ok=True)
        env = dict(os.environ, CUDA_VISIBLE_DEVICES=str(g), AGROS_ROOT=str(root), AGROS_COPY_TO=str(out), HF_HOME=str(root / 'hf'),
                   AGROS_WORKERS=str(max(2, (os.cpu_count() or 4) // n)), PYTHONUNBUFFERED='1', **it['env'])
        t = time.time(); print(f'[{(t - T0) / 60:.0f} min] GPU {g}: {name} starts', flush=True)
        with open(out / 'train.log', 'w') as f:
            rc = subprocess.run([sys.executable, str(CODE / 'run_doctor_crops.py'), it['crop']], cwd=CODE, env=env, stdout=f, stderr=subprocess.STDOUT).returncode
        ok = (out / f"doctor_{it['crop']}_results.json").exists()
        done[name] = dict(ok=ok, exit=rc, minutes=round((time.time() - t) / 60, 1))
        (OUT / 'batch.json').write_text(json.dumps(done, indent=1))
        print(f'[{(time.time() - T0) / 60:.0f} min] GPU {g}: {name}', done[name], flush=True)
        print((out / 'train.log').read_text()[-1500:], flush=True)
        shutil.rmtree(root, ignore_errors=True)   # this crop's photos: Kaggle's disk is limited


n = gpus(); print('GPUs:', n, '| crops:', [i['name'] for i in B['items']], flush=True)
ts = [threading.Thread(target=worker, args=(g, n)) for g in range(n)]
for t in ts: t.start()
for t in ts: t.join()
print('finished', done, '| not started:', todo.qsize(), flush=True)
