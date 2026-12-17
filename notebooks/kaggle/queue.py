"""Round 3 crop doctor queue: one Kaggle GPU job per crop, run one after another without a person (Dec 2026).

Every time it runs (a GitHub Actions schedule, or launchd on the Mac) it asks Kaggle for each job's state and
  - pushes the next crop not yet started while fewer than MAX_RUNNING jobs are running (Kaggle allows two GPU sessions),
  - downloads each finished job into .cache/kaggle_out/<job> and runs the promotion check on it as a dry run,
  - pushes a failed job again, at most RETRIES times (a job that keeps failing waits for a person).
Kaggle holds the state (each job's status), so the queue needs no server and survives the laptop being off: a job once
pushed runs on Kaggle's GPU on its own; the next tick on any machine picks up where the last one stopped.
Nothing here promotes a model or commits anything: `node scripts/ml/promote_doctor.mjs .cache/kaggle_out/<job> --apply`
stays a person's step, and the check (doctorRegistry.test.js) refuses any model file that changed another way.
Usage: python notebooks/kaggle/queue.py [--dry]    (needs the Kaggle CLI signed in; KAGGLE_USERNAME or razibr246)"""
import json, os, pathlib, subprocess, sys, time

HERE = pathlib.Path(__file__).resolve().parent
ROOT = HERE.parents[1]
USER = os.environ.get('KAGGLE_USERNAME', 'razibr246')
DRY = '--dry' in sys.argv
MAX_RUNNING, RETRIES = 2, 2
# the ten crops on the Crop Doctor page (tomato has its own model), most-grown first (FAOSTAT 2024 area), crop check last
QUEUE = ['rice', 'wheat', 'potato', 'maize', 'mango', 'lentil', 'chili', 'banana', 'gate', 'eggplant']   # eggplant last: Colab (notebooks/colab/agros_r3eggplant_colab.ipynb) may finish it first
SETTINGS = dict(AGROS_ARCH='convnext_t', AGROS_IMG='288', AGROS_EPOCHS_HEAD='2', AGROS_EPOCHS_FINE='25', AGROS_AUG='field')
STATE = ROOT / '.cache' / 'kaggle_queue.json'   # local notes only (tries, collected); Kaggle stays the source of truth
OUT = ROOT / '.cache' / 'kaggle_out'


def sh(*a, check=False):
    r = subprocess.run(a, capture_output=True, text=True, cwd=ROOT)
    out = (r.stdout + r.stderr).strip()
    if check and r.returncode: raise RuntimeError(out[-500:])
    return r.returncode, out


def job(crop): return f'r3{crop}'
def ref(crop): return f'{USER}/agros-doctor-phone-{job(crop)}'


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
    env = dict(os.environ, JOB_SUFFIX=job(crop), **SETTINGS)
    rc, out = subprocess.run([sys.executable, str(HERE / 'make_kernel.py'), USER, 'phone', crop], env=env, cwd=ROOT,
                             capture_output=True, text=True).returncode, ''
    if rc: print(crop, 'build failed'); return False
    rc, out = sh('kaggle', 'kernels', 'push', '-p', str(HERE / f'job_phone_{job(crop)}'), '--accelerator', 'NvidiaTeslaT4')
    print(crop, 'push:', out.splitlines()[-1] if out else rc)
    global QUOTA_HIT
    if 'quota' in out.lower(): QUOTA_HIT = True
    return rc == 0 and 'error' not in out.lower()


def collect(crop):
    d = OUT / job(crop); d.mkdir(parents=True, exist_ok=True)
    rc, out = sh('kaggle', 'kernels', 'output', ref(crop), '-p', str(d))
    if rc: print(crop, 'download failed:', out[-300:]); return False
    rc, rep = sh('node', 'scripts/ml/promote_doctor.mjs', str(d), '--kernel', ref(crop))
    (d / 'promotion_check.txt').write_text(rep)
    print(crop, 'collected; promotion check (dry run):'); print('  ' + '\n  '.join(rep.splitlines()[-12:]))
    return True


def main():
    st = json.loads(STATE.read_text()) if STATE.exists() else {}
    now = {c: status(c) for c in QUEUE}
    print(time.strftime('%Y-%m-%d %H:%M'), {c: s for c, s in now.items()})
    running = sum(s in ('running', 'queued') for s in now.values())
    for c in QUEUE:
        rec = st.setdefault(c, {'tries': 0, 'collected': False})
        if now[c] == 'complete' and not rec['collected'] and not DRY:
            rec['collected'] = collect(c)
        elif now[c] in ('error', 'cancel') and rec['tries'] <= RETRIES and running < MAX_RUNNING and not DRY \
                and 'unknown' not in now.values():
            print(c, f'failed ({now[c]}): pushing again, try {rec["tries"] + 1}')
            if push(c): rec['tries'] += 1; running += 1; rec['collected'] = False
    blind = 'unknown' in now.values()   # Kaggle did not answer for some job: push nothing, the count may be wrong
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
    STATE.parent.mkdir(parents=True, exist_ok=True); STATE.write_text(json.dumps(st, indent=1))
    done = [c for c in QUEUE if st[c].get('collected')]
    print('collected:', done or 'none yet', '| still to run:', [c for c in QUEUE if now[c] == 'none'])


if __name__ == '__main__':
    main()
