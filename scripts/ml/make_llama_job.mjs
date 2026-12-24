// Agros's own Llama for Cloudflare Workers AI (docs/AGROS_LLM.md): writes the Kaggle job that fine-tunes Llama 3.2 11B with LoRA
// on notebooks/data/chakra_sft_*.jsonl and answers the benchmark questions before and after, so the gain is measured, not assumed.
//   node scripts/ml/make_llama_job.mjs && kaggle kernels push -p notebooks/kaggle/jobs/job_llama_agros --accelerator NvidiaTeslaT4
//   node scripts/eval/llama_score.mjs <results.json>
// The benchmark questions go along to be answered only; no training row comes from them (chakra_sft_data.mjs).
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { AGROS_SYSTEM, agrosPrompt } from '../../src/engine/agrosModel.js';
import { fitMessages } from '../../src/engine/chakraLimits.js';

const ROOT = new URL('../../', import.meta.url), read = (p) => readFileSync(new URL(p, ROOT), 'utf8'), rows = (p) => read(p).trim().split('\n').map((l) => JSON.parse(l));
const bench = JSON.parse(read('scripts/eval/chakra_bench.json')).cases.map((c) => ({ id: c.id, messages: fitMessages([
  { role: 'system', content: AGROS_SYSTEM[c.lang === 'en' ? 'en' : 'bn'] },
  { role: 'user', content: agrosPrompt(c.message, JSON.parse(read(`scripts/eval/redteam/fixtures/${c.fixture}.json`))) }], 12_000) }));
// the passages were learnt in one pass (held-out loss 0.473 -> 0.001 in two), so half of them are enough beside the field questions
const use = (r, i) => !r.source.startsWith('kb:') || i % 2 === 0, test = rows('notebooks/data/chakra_sft_test.jsonl').filter((r) => r.source.startsWith('state:') || /[02468]$/.test(r.source));
const pack = gzipSync(JSON.stringify({ train: rows('notebooks/data/chakra_sft_train.jsonl').filter(use).map((r) => r.messages), test: test.map((r) => r.messages), sources: test.map((r) => r.source), bench })).toString('base64');
const py = read('scripts/ml/llama_agros.py').replace('__PACK__', pack);
mkdirSync(new URL('notebooks/kaggle/jobs/job_llama_agros/', ROOT), { recursive: true });
writeFileSync(new URL('notebooks/kaggle/jobs/job_llama_agros/llama_agros.py', ROOT), py);
writeFileSync(new URL('notebooks/kaggle/jobs/job_llama_agros/kernel-metadata.json', ROOT), `${JSON.stringify({ id: 'razibr246/agros-llama-chakra', title: 'agros-llama-chakra', code_file: 'llama_agros.py', language: 'python', kernel_type: 'script', is_private: true, enable_gpu: true, enable_tpu: false, enable_internet: true, dataset_sources: [], competition_sources: [], kernel_sources: [], model_sources: [] }, null, 1)}\n`);
console.log('job written,', Math.round(py.length / 1024), 'KB');
