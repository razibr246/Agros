"""Round 3 crop doctor queue: one Kaggle GPU job per crop, run one after another without a person (Dec 2026).

Every time it runs (a GitHub Actions schedule, or launchd on the Mac) it asks Kaggle for each job's state and
  - pushes the next crop not yet started while fewer than MAX_RUNNING jobs are running (Kaggle allows two GPU sessions),
  - downloads each finished job into .cache/kaggle_out/<job> and runs the promotion check on it as a dry run,
  - pushes a failed job again, at most RETRIES times (a job that keeps failing waits for a person).
Kaggle holds the state (each job's status), so the queue needs no server and survives the laptop being off: a job once
pushed runs on Kaggle's GPU on its own; the next tick on any machine picks up where the last one stopped.
After the first ten crops it trains the 26 new ones (NEW_CROPS in run_doctor_crops.py) in batches: one long session trains
many crops, one after another on each GPU (batch_runner.py), so the next crop starts with the laptop off. A new crop whose first run gives a
sure answer on under SECOND_BELOW of its validation photos (or on none) gets one more run with larger images ("<crop>+2");
`choice.json` then says which run is better, by validation photos only: test and field photos never pick.
Nothing here promotes a model or commits anything: `node scripts/ml/promote_doctor.mjs .cache/kaggle_out/<job> --apply`
stays a person's step, and the check (doctorRegistry.test.js) refuses any model file that changed another way.
Usage: python notebooks/kaggle/queue.py [--dry]    (needs the Kaggle CLI signed in; KAGGLE_USERNAME or razibr246)"""
import json, os, pathlib, re, shutil, subprocess, sys, time

HERE = pathlib.Path(__file__).resolve().parent
JOBS = HERE / 'jobs'   # every job folder that is built and pushed
ROOT = HERE.parents[1]
USER = os.environ.get('KAGGLE_USERNAME', 'razibr246')
DRY = '--dry' in sys.argv
MAX_RUNNING, RETRIES = 2, 2
# the ten crops on the Crop Doctor page (tomato has its own model), most-grown first (FAOSTAT 2024 area), crop check last
QUEUE = ['rice', 'wheat', 'potato', 'maize', 'mango', 'lentil', 'chili', 'banana', 'gate', 'eggplant']   # eggplant last: Colab (notebooks/colab/agros_r3eggplant_colab.ipynb) may finish it first
SETTINGS = dict(AGROS_ARCH='convnext_t', AGROS_IMG='288', AGROS_EPOCHS_HEAD='2', AGROS_EPOCHS_FINE='25', AGROS_AUG='field')
NEW = ['jute', 'onion', 'tea', 'sugarcane', 'cauliflower', 'betel', 'guava', 'turmeric', 'bean', 'okra', 'papaya', 'lemon', 'groundnut',
       'blackgram', 'watermelon', 'radish', 'spinach', 'taro', 'ashgourd', 'malabar', 'luffa', 'cotton', 'sunflower', 'soybean',
       'hogplum', 'carambola']
SETTINGS2 = dict(SETTINGS, AGROS_IMG='384', AGROS_EPOCHS_FINE='30', AGROS_BATCH='16')   # the second run
SECOND_BELOW = 0.9
# 'many': one 34 MB network for all the new crops (train_many), the one the app can carry; started once every new crop has
# its own first model to compare with
SETTINGS_MANY = dict(SETTINGS, AGROS_EPOCHS_FINE='15')
MANY_H = 9   # hours it may need
BATCH_H, LAST_CROP_H = 11.0, 2.0   # a batch ends within 11 h (Kaggle stops at 12); its last crop starts 2 h before that
MIN_QUOTA_H = 2.0
STATE = ROOT / '.cache' / 'kaggle_queue.json'   # local notes only (tries, collected); Kaggle stays the source of truth
OUT = ROOT / '.cache' / 'kaggle_out'


def sh(*a, check=False):
    r = subprocess.run(a, capture_output=True, text=True, cwd=ROOT)
    out = (r.stdout + r.stderr).strip()
    if check and r.returncode: raise RuntimeError(out[-500:])
    return r.returncode, out


def job(crop): return 'r3' + crop.replace('+', '')   # 'jute+2' is jute's second run
def ref(x): return f"{USER}/agros-doctor-phone-{x if re.fullmatch(r'b[0-9]+', x) else job(x)}"   # a crop's own job, or a batch (b1, b2 ...)


def status(crop):
    """'none' (never pushed), 'running', 'queued', 'complete', 'error' or 'cancel'."""
    rc, out = sh('kaggle', 'kernels', 'status', ref(crop))
    low = out.lower()
    # 'none' only when Kaggle itself says the notebook does not exist; a failed call (no network, rate limit,
    # expired key) is 'unknown', so the queue never re-pushes a job that may be running or finished
    # Kaggle answers a missing notebook of your own with 404 / not found or "Cannot access kernel"
    if '404' in low or 'not found' in low or 'cannot access kernel' in low: return 'none'
    if rc: return 'unknown'
    for s in ('complete', 'error', 'cancel', 'running', 'queued'):
        if s in low.split('has status')[-1]: return s
    return 'unknown'


QUOTA_HIT = False


def push(crop):
    env = dict(os.environ, JOB_SUFFIX=job(crop), **(SETTINGS2 if crop.endswith('+2') else SETTINGS_MANY if crop == 'many' else SETTINGS))
    rc, out = subprocess.run([sys.executable, str(HERE / 'make_kernel.py'), USER, 'phone', crop.split('+')[0]], env=env, cwd=ROOT,
                             capture_output=True, text=True).returncode, ''
    if rc: print(crop, 'build failed'); return False
    rc, out = sh('kaggle', 'kernels', 'push', '-p', str(JOBS / f'job_phone_{job(crop)}'), '--accelerator', 'NvidiaTeslaT4')
    print(crop, 'push:', out.splitlines()[-1] if out else rc)
    global QUOTA_HIT
    if 'quota' in out.lower(): QUOTA_HIT = True
    return rc == 0 and 'error' not in out.lower()


def collect(crop):
    d = OUT / job(crop); d.mkdir(parents=True, exist_ok=True)
    rc, out = sh('kaggle', 'kernels', 'output', ref(crop), '-p', str(d))
    if rc: print(crop, 'download failed:', out[-300:]); return False
    if not (d / ('many_labels.json' if crop == 'many' else f"doctor_{crop.split('+')[0]}_results.json")).exists():   # the job ended, but training failed inside it
        print(crop, 'finished without a result; see the log in', d); return None
    rc, rep = sh('node', 'scripts/ml/promote_doctor.mjs', str(d), '--kernel', ref(crop))
    (d / 'promotion_check.txt').write_text(rep)
    print(crop, 'collected; promotion check (dry run):'); print('  ' + '\n  '.join(rep.splitlines()[-12:]))
    return True


def quota_left():
    """GPU hours left this week, or None when Kaggle does not say (then pushing goes on as before)."""
    m = re.search(r'^GPU\s+[\d.]+h\s+([\d.]+)h', sh('kaggle', 'quota')[1], re.M)
    return float(m.group(1)) if m else None


def val_score(crop):
    """(answers when 95% sure at all, share of validation photos answered, accuracy), or None before the run is in."""
    f = OUT / job(crop) / f"doctor_{crop.split('+')[0]}_results.json"
    if not f.exists(): return None
    v = json.loads(f.read_text()).get('validation') or {}; at = v.get('at_cut') or {}
    return (bool(at), at.get('coverage') or 0, v.get('accuracy') or 0)


def new_items(st):
    """Every new crop's first run, then the second runs that weak crops earned; writes choice.json when both are in."""
    items = list(NEW)
    for c in NEW:
        a = val_score(c) if st.get(c, {}).get('collected') is True else None
        if a and a[1] < SECOND_BELOW or st.get(c + '+2'): items.append(c + '+2')
        b = val_score(c + '+2') if st.get(c + '+2', {}).get('collected') is True else None
        if a and b: (OUT / job(c) / 'choice.json').write_text(json.dumps(dict(
            use=job(c + '+2') if b > a else job(c), picked_on='validation photos only', first=a, second=b), indent=1))
    return items


def push_batch(name, crops, stop):
    spec = dict(stop_after_h=stop, items=[dict(name=job(c), crop=c.split('+')[0], env=SETTINGS2 if c.endswith('+2') else SETTINGS) for c in crops])
    env = dict(os.environ, JOB_SUFFIX=name, BATCH=json.dumps(spec))
    if subprocess.run([sys.executable, str(HERE / 'make_kernel.py'), USER, 'batch'], env=env, cwd=ROOT, capture_output=True).returncode:
        print(name, 'build failed'); return False
    rc, out = sh('kaggle', 'kernels', 'push', '-p', str(JOBS / f'job_phone_{name}'), '--accelerator', 'NvidiaTeslaT4')
    print(name, 'push:', out.splitlines()[-1] if out else rc)
    return rc == 0 and 'error' not in out.lower()


def collect_batch(name, crops, st):
    """Downloads a finished batch, files each crop's folder under OUT and checks it. A crop that failed inside gets another try."""
    d = OUT / name; d.mkdir(parents=True, exist_ok=True)
    rc, out = sh('kaggle', 'kernels', 'output', ref(name), '-p', str(d))
    if rc: print(name, 'download failed:', out[-300:]); return False
    ran = json.loads((d / 'batch.json').read_text()) if (d / 'batch.json').exists() else {}
    for c in crops:
        rec, src = st[c], d / job(c); rec.pop('batch', None)
        if (src / f"doctor_{c.split('+')[0]}_results.json").exists():
            dst = OUT / job(c); shutil.copytree(src, dst, dirs_exist_ok=True); rec['collected'] = True
            rep = sh('node', 'scripts/ml/promote_doctor.mjs', str(dst), '--kernel', ref(name))[1]
            (dst / 'promotion_check.txt').write_text(rep); print(c, 'collected:', [l for l in rep.splitlines() if l.startswith('| ')][-1:])
        elif src.exists() or job(c) in ran:   # it started and gave no result (a crop that never started costs no try)
            rec['tries'] += 1; print(c, 'gave no result; see', src / 'train.log')
            if rec['tries'] > RETRIES: rec['collected'] = 'no result'
    return True


def main():
    st = json.loads(STATE.read_text()) if STATE.exists() else {}
    batches = st.setdefault('batches', {})
    save = lambda: (STATE.parent.mkdir(parents=True, exist_ok=True), STATE.write_text(json.dumps(st, indent=1)))
    # the first ten crops, and any new crop once pushed as a job of its own, are followed one by one; a job already
    # downloaded is not asked about again (fewer calls, and one failed call stops all pushes)
    singles = QUEUE + [c for c in NEW if st.get(c, {}).get('solo')] + ['many'] * bool(st.get('many'))
    now = {c: 'complete' if st.get(c, {}).get('collected') else status(c) for c in singles}
    now.update({b: status(b) for b, r in batches.items() if not r.get('collected')})
    print(time.strftime('%Y-%m-%d %H:%M'), {c: s for c, s in now.items() if not st.get(c, {}).get('collected')})
    running = sum(s in ('running', 'queued') for s in now.values())
    blind = 'unknown' in now.values()   # Kaggle did not answer for some job: push nothing, the count may be wrong
    for c in singles:
        rec = st.setdefault(c, {'tries': 0, 'collected': False})
        if DRY: continue
        if now[c] == 'complete' and not rec['collected']:
            got = collect(c)
            if got is None:   # no result inside a finished job: run it again, then leave it to a person
                if rec['tries'] > RETRIES: rec['collected'] = 'no result'
                elif running < MAX_RUNNING and not blind and push(c): rec['tries'] += 1; running += 1
            else: rec['collected'] = got
        elif now[c] in ('error', 'cancel') and rec['tries'] <= RETRIES and running < MAX_RUNNING and not blind:
            print(c, f'failed ({now[c]}): pushing again, try {rec["tries"] + 1}')
            if push(c): rec['tries'] += 1; running += 1; rec['collected'] = False
    if not DRY:
        for b, r in batches.items():
            if not r.get('collected') and now[b] in ('complete', 'error', 'cancel'): r['collected'] = collect_batch(b, r['crops'], st)
    if blind: print('Kaggle did not answer for every job (network or key?); nothing is pushed this run.')
    for c in QUEUE:   # start the next crops not yet pushed, in order
        if running >= MAX_RUNNING or blind: break
        # a crop this queue already pushed is never pushed as "new" again: a 404 after a lost sign-in must not
        # overwrite a finished run (retries of failed runs go through the error branch above)
        if now[c] == 'none' and not DRY and not st[c].get('tries') and not st[c].get('collected'):
            ok = push(c)
            if ok: st[c]['tries'] = 1; running += 1
            elif QUOTA_HIT: print('Kaggle weekly GPU quota reached: no more pushes until it resets.'); break
            time.sleep(5)
    if not st.get('many') and all(st.get(c, {}).get('collected') for c in NEW) and running < MAX_RUNNING and not blind and not DRY:
        left = quota_left()
        if left is not None and left >= MANY_H + 1 and push('many'): st['many'] = {'tries': 1, 'collected': False}; now['many'] = 'queued'; running += 1
    # the new crops go in batches, so Kaggle goes from one crop to the next by itself. Only this Mac's notes know which
    # crop is in which batch, so GitHub Actions leaves the batches alone (they would train the same crop twice)
    wait = []
    if not os.environ.get('GITHUB_ACTIONS'):
        for c in new_items(st): st.setdefault(c, {'tries': 0, 'collected': False})
        wait = [c for c in new_items(st) if not st[c].get('collected') and not st[c].get('batch') and not st[c].get('solo')]
        while wait and running < MAX_RUNNING and not blind and not DRY:
            left = quota_left()
            if left is None: print('GPU hours left not known: no batch started.'); break
            # hours the jobs already running may still use this week: a batch its planned end, any other job 3 h
            for c, s in now.items():
                if s in ('running', 'queued'): left -= max(0, batches[c]['ends'] - time.time() / 3600) if c in batches else 3
            free = MAX_RUNNING - running; hours = min(BATCH_H, left / free)
            if hours < MIN_QUOTA_H + 1: print(f'{left:.1f} GPU hours free this week: no new batch until Kaggle resets it.'); break
            name = f'b{len(batches) + 1}'; crops = wait[:: free] if free > 1 else wait   # two free places share the crops
            stop = round(hours - LAST_CROP_H, 1)
            if not push_batch(name, crops, stop): break
            batches[name] = dict(crops=crops, ends=time.time() / 3600 + hours, stop_after_h=stop)
            now[name] = 'queued'; running += 1
            for c in crops: st[c]['batch'] = name
            wait = [c for c in wait if c not in crops]; save(); time.sleep(5)
    if not DRY: save()
    print('collected:', [c for c in st if c != 'batches' and st[c].get('collected') is True] or 'none yet', '| in a batch:',
          [c for c in st if c != 'batches' and st[c].get('batch')], '| waiting:', [c for c in QUEUE if now[c] == 'none'] + wait)


if __name__ == '__main__':
    main()
