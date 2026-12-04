# Local run of Part 3 of notebooks/agros_colab_training.ipynb (Chakra agent: finding the right passage), plus one step
# the notebook does not have: a multilingual cross-encoder reranker over the hybrid's top 20.
# Every setting is fixed here before scoring (k = 60 for rank fusion, top 20 to rerank); none is tuned on the
# questions, which would flatter the score. With 60 questions one miss is 1.7 points: read the confidence interval.
# Run: .cache/venv-train/bin/python notebooks/local/run_retrieval.py -> src/data/models/colab/retrieval_colab_results.json
import json, re, time, pathlib, datetime, platform
import numpy as np
from rank_bm25 import BM25Okapi
from sentence_transformers import SentenceTransformer, CrossEncoder
import torch

ROOT = pathlib.Path(__file__).resolve().parents[2]
DATA, OUT = ROOT / 'notebooks' / 'data', ROOT / 'src' / 'data' / 'models' / 'colab'
SEED = 7
import os
DEV = 'cpu' if os.environ.get('RETR_CPU') or not torch.backends.mps.is_available() else 'mps'   # CPU when the GPU is training
t0 = time.time()

chunks = json.load(open(DATA / 'chakra_chunks.json'))['chunks']
qs = json.load(open(DATA / 'chakra_retrieval_eval.json'))['questions']
docs = [f"{c['title']}\n{c.get('bn') or ''}\n{c.get('en') or ''}" for c in chunks]
target = []
for q in qs:
    hit = [i for i, c in enumerate(chunks) if q['expect'] in c['title']]
    assert len(hit) == 1, (q['expect'], len(hit)); target.append(hit[0])
target = np.array(target)
print(f'{len(docs)} passages, {len(qs)} questions, device {DEV}')

tok = lambda s: [t for t in re.split(r"[\s,.;:!?()\[\]\"'“”‘’/।\-–]+", s.lower()) if t]
bm25 = BM25Okapi([tok(d) for d in docs])
rank_bm25 = lambda q: np.argsort(-bm25.get_scores(tok(q)))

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

RET, RANKS = {}, {}
RANKS['BM25'] = [rank_bm25(q['q']) for q in qs]
EMB = {  # (model, query prefix, passage prefix)
    'multilingual-MiniLM-L12': ('sentence-transformers/paraphrase-multilingual-MiniLM-L12-v2', '', ''),
    'multilingual-e5-small': ('intfloat/multilingual-e5-small', 'query: ', 'passage: '),   # phone-sized: could run in the browser
    'multilingual-e5-base': ('intfloat/multilingual-e5-base', 'query: ', 'passage: '),
    'BGE-M3': ('BAAI/bge-m3', '', ''),
}
for name, (mid, qp, pp) in EMB.items():
    m = SentenceTransformer(mid, device=DEV)
    D = m.encode([pp + d for d in docs], normalize_embeddings=True, batch_size=16, show_progress_bar=False)
    Q = m.encode([qp + q['q'] for q in qs], normalize_embeddings=True)
    RANKS[name] = [np.argsort(-(D @ v)) for v in Q]
    RANKS[f'BM25 + {name}'] = [rrf([RANKS['BM25'][i], RANKS[name][i]], len(docs)) for i in range(len(qs))]
    print(f'{name} done ({time.time() - t0:.0f}s)')
RANKS['BM25 + e5 + BGE-M3'] = [rrf([RANKS['BM25'][i], RANKS['multilingual-e5-base'][i], RANKS['BGE-M3'][i]], len(docs)) for i in range(len(qs))]

# Rerank: a cross-encoder reads each (question, passage) pair together, over the top 20 of the three-way hybrid.
TOPN = 20
ce = CrossEncoder('BAAI/bge-reranker-v2-m3', device=DEV, max_length=512)
rr = []
for i, q in enumerate(qs):
    base = RANKS['BM25 + e5 + BGE-M3'][i]
    cand = base[:TOPN]
    sc = ce.predict([(q['q'], docs[j]) for j in cand], batch_size=8, show_progress_bar=False)
    rr.append(np.concatenate([cand[np.argsort(-sc)], base[TOPN:]]))
RANKS['BM25 + e5 + BGE-M3 → reranker (bge-reranker-v2-m3)'] = rr
print(f'reranker done ({time.time() - t0:.0f}s)')

for k, r in RANKS.items(): RET[k] = metrics(r)
order = sorted(RET, key=lambda k: (-RET[k]['hit1'], -RET[k]['hit3']))
print(f"\n{'method':58s} hit@1  hit@3  MRR@10  hit@1 95% CI")
for k in order:
    r = RET[k]; print(f"{k:58s} {r['hit1']:.3f}  {r['hit3']:.3f}  {r['mrr10']:.3f}   {r['hit1_ci95'][0]:.0%}–{r['hit1_ci95'][1]:.0%}")
best = order[0]
TARGET = 0.95
print(f"\nBest: {best}. hit@1 {RET[best]['hit1']:.1%}, hit@3 {RET[best]['hit3']:.1%}; target {TARGET:.0%}: "
      f"hit@1 {'met' if RET[best]['hit1'] >= TARGET else 'NOT met'}, hit@3 {'met' if max(r['hit3'] for r in RET.values()) >= TARGET else 'NOT met'}.")
print('Picking the best of', len(RET), 'methods on the same 60 questions flatters it a little.')
OUT.mkdir(parents=True, exist_ok=True)
json.dump(dict(status='MODEL', generated=datetime.datetime.utcnow().isoformat(timespec='seconds') + 'Z',
               ran_on=f'local {platform.machine()} ({platform.platform()}), {DEV}', seconds=round(time.time() - t0),
               data=dict(passages=len(docs), questions=len(qs), source='notebooks/data (npm run colab:data)'),
               method='Settings fixed before scoring: RRF k=60, rerank top 20. Not tuned on the questions.',
               results=RET, best=best, target=TARGET),
          open(OUT / 'retrieval_colab_results.json', 'w'), indent=1, ensure_ascii=False)
print('saved', OUT / 'retrieval_colab_results.json', f'({time.time() - t0:.0f}s)')
