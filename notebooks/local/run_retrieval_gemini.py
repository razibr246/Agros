# Gemini embedding models on the same Chakra retrieval test as run_retrieval.py (194 passages, 60 questions),
# scored the same way (hit@1 with a 2,000-draw bootstrap interval, hit@3, MRR@10, rank fusion k = 60).
# Why: a server-side vector search (Qdrant) needs a query encoder at answer time; BGE-M3 cannot run on Vercel,
# but the Gemini embedding API can. This measures whether it is good enough before anything is built on it.
# Keys: GEMINI_API_KEYS (comma-separated) or GEMINI_API_KEY from the environment; never printed or saved.
# Run: GEMINI_API_KEYS=... python3 notebooks/local/run_retrieval_gemini.py -> src/data/models/colab/retrieval_gemini_results.json
import json, re, os, time, pathlib, datetime, urllib.request, urllib.error
import numpy as np
from rank_bm25 import BM25Okapi

ROOT = pathlib.Path(__file__).resolve().parents[2]
DATA, OUT = ROOT / 'notebooks' / 'data', ROOT / 'src' / 'data' / 'models' / 'colab'
SEED = 7
KEYS = [k.strip() for k in (os.environ.get('GEMINI_API_KEYS') or os.environ.get('GEMINI_API_KEY') or '').split(',') if k.strip()]
assert KEYS, 'set GEMINI_API_KEYS'
MODELS = ['gemini-embedding-001', 'gemini-embedding-2']
t0 = time.time()

chunks = json.load(open(DATA / 'chakra_chunks.json'))['chunks']
qs = json.load(open(DATA / 'chakra_retrieval_eval.json'))['questions']
docs = [f"{c['title']}\n{c.get('bn') or ''}\n{c.get('en') or ''}" for c in chunks]
target = []
for q in qs:
    hit = [i for i, c in enumerate(chunks) if q['expect'] in c['title']]
    assert len(hit) == 1, (q['expect'], len(hit)); target.append(hit[0])
target = np.array(target)

tok = lambda s: [t for t in re.split(r"[\s,.;:!?()\[\]\"'“”‘’/।\-–]+", s.lower()) if t]
bm25 = BM25Okapi([tok(d) for d in docs])

def metrics(ranks):
    pos = np.array([int(np.where(r == t)[0][0]) for r, t in zip(ranks, target)])
    h1 = pos == 0; boot = np.random.default_rng(SEED).choice(h1, (2000, len(h1))).mean(1)
    return dict(hit1=float(h1.mean()), hit3=float((pos < 3).mean()), mrr10=float(np.where(pos < 10, 1 / (pos + 1), 0).mean()),
                hit1_ci95=[float(np.percentile(boot, 2.5)), float(np.percentile(boot, 97.5))],
                misses=[qs[i]['q'] for i in np.where(pos >= 3)[0]])

def rrf(lists, n):
    s = np.zeros(n)
    for r in lists: s[r] += 1 / (60 + np.arange(1, n + 1))
    return np.argsort(-s)

ki = 0
def embed(model, text, task):
    """One text -> unit vector. Rotates keys on 429/5xx; stops on any other error."""
    global ki
    body = json.dumps({'content': {'parts': [{'text': text[:8000]}]}, 'taskType': task}).encode()
    for attempt in range(len(KEYS) * 3):
        req = urllib.request.Request(f'https://generativelanguage.googleapis.com/v1beta/models/{model}:embedContent',
                                     data=body, headers={'Content-Type': 'application/json', 'x-goog-api-key': KEYS[ki % len(KEYS)]})
        try:
            v = np.array(json.load(urllib.request.urlopen(req, timeout=60))['embedding']['values'], dtype=np.float32)
            return v / np.linalg.norm(v)
        except urllib.error.HTTPError as e:
            if e.code in (429, 500, 502, 503, 504):
                ki += 1; time.sleep(2 if (attempt + 1) % len(KEYS) else 20); continue
            raise SystemExit(f'{model}: HTTP {e.code}')
    raise SystemExit(f'{model}: every key rate-limited')

RANKS = {'BM25': [np.argsort(-bm25.get_scores(tok(q['q']))) for q in qs]}
dims = {}
for m in MODELS:
    D = np.stack([embed(m, d, 'RETRIEVAL_DOCUMENT') for d in docs])
    Q = np.stack([embed(m, q['q'], 'RETRIEVAL_QUERY') for q in qs])
    dims[m] = int(D.shape[1])
    RANKS[m] = [np.argsort(-(D @ v)) for v in Q]
    RANKS[f'BM25 + {m}'] = [rrf([RANKS['BM25'][i], RANKS[m][i]], len(docs)) for i in range(len(qs))]
    print(f'{m} done ({time.time() - t0:.0f}s)', flush=True)

res = {k: metrics(v) for k, v in RANKS.items()}
for k, v in res.items(): print(f"{k:40s} hit@1 {v['hit1']:.3f}  hit@3 {v['hit3']:.3f}  MRR@10 {v['mrr10']:.3f}")
json.dump(dict(status='MODEL', generated=datetime.datetime.now(datetime.timezone.utc).strftime('%Y-%m-%dT%H:%M:%SZ'),
               ran_on='Gemini API (embedContent), scored locally', seconds=round(time.time() - t0),
               data=dict(passages=len(docs), questions=len(qs), source='notebooks/data (npm run colab:data)'),
               dims=dims, method='Same test, metrics and RRF k=60 as run_retrieval.py. Task types RETRIEVAL_DOCUMENT / RETRIEVAL_QUERY. Not tuned on the questions.',
               results=res), open(OUT / 'retrieval_gemini_results.json', 'w'), ensure_ascii=False, indent=1)
