# Agros's own LLM and the Chakra council

Chakra does not trust any one model. It can put the same question to every model it has a key for and send the
answer that best passes the app's own checks (`src/engine/replyCheck.js`: numbers it cannot back, watering against
the water balance and the forecast, a dose of its own, invented sources, wrong language, red lines).

## The council (`src/engine/chakraCouncil.js`, `api/agent.js`)

| Member | Turned on by | Model |
|---|---|---|
| `gemini` | `GEMINI_API_KEYS` | Gemini 4 (`GEMINI_AGENT_MODEL`, deep: `GEMINI_DEEP_MODEL`) |
| `claude` | `ANTHROPIC_API_KEY` | Claude (`claude-opus-5-5`, deep: `ANTHROPIC_DEEP_MODEL`) |
| `gemma` | the Gemini keys, always on | Gemma 4 26B and 31B, Google's open models, served by Google (`GEMMA_MODELS`, `off` to stop) |
| `qwen`, `glm`, `gptoss` | `CLOUDFLARE_ACCOUNT_ID` + `CLOUDFLARE_AI_TOKEN` | open models on Cloudflare Workers AI: 10,000 units a day free for all together, no card (`QWEN_MODEL`, `GLM_MODEL`; `LLAMA_MODEL` adds a Llama). Gemma runs there too, beside Google's. |
| `agros` | `AGROS_CF_LORA` | Agros's own fine-tuned Llama 3.2 11B on the same Cloudflare account, a helper until the benchmark says more |
| `hf` | `HF_TOKEN` | open models in turn: Qwen, Llama, DeepSeek, Kimi, OpenAI gpt-oss, Mistral (`HF_AGENT_MODELS`) |
| `meta` | `META_API_KEYS` | Meta AI (`META_AGENT_MODEL`) |
| `agros` | `AGROS_LLM_URL` | Agros's own fine-tuned Gemma, on Ollama, vLLM or a Hugging Face endpoint |

- `CHAKRA_COUNCIL=all` (default since 24 Dec 2026, the owner's wish): every model starts at the same moment. An open helper loses
  5 points, so an equally good answer from Agros's own model or the main online AI is the one sent.
- `help`: the open models are on call for every question. Gemini (and Agros's own model once served)
  answers first; the helpers start after 3 s (`CHAKRA_HELP_AFTER_MS`), or at once when that answer fails or does not pass the
  check. The first answer with nothing against it is sent. Nothing is downloaded to a phone. Gemma alone solved 5 of 14 bench
  questions on 23 Dec 2026 (7 had no answer within 20 s), so it is a backup, not the first voice.
- `deep`: the council meets for deep thinking only; `off`: never.
  It needs at least two members; with one, Chakra answers as before.
- Every member answers at once. Each answer is scored: passing the checks counts most, then fewer problems, the
  check's confidence ceiling, cited passages and speed. A red line or an empty reply never wins.
- The council waits for everyone, but at most 20 s (55 s deep), and stops 2.5 s (6 s deep) after the first answer
  with nothing against it. The winner alone gets the one retry with the problems listed (`api/_answerGraph.js`).
- The response carries `council`: who answered, their score, time and rule ids. No reply texts.
- Cost: one call per member per question. Cloudflare's free units run out after a number of questions a day; those
  models then rest and the others go on. Set `help` to make the units last longer.

## Agros's own model

1. `npm run data:chakra-sft` writes `notebooks/data/chakra_sft_train.jsonl` / `_test.jsonl`. These are the knowledge
   base's own passages and crop-problem symptoms as Chakra JSON answers. Sample parcels and farmers, the dated plan
   and passages with a spray dose are left out. Train and test never share a passage.
2. `python3 notebooks/chakra_llm/make_chakra_llm.py` builds `notebooks/chakra_llm/agros_chakra_llm.ipynb`. Open it in Colab on a T4,
   upload the two files, and run it. It fine-tunes Gemma 4 E4B (instruct) with LoRA, prints held-out loss before and
   after, and downloads a q4_k_m GGUF and a `Modelfile`.
3. `ollama create agros-chakra -f Modelfile`, then set `AGROS_LLM_URL=http://localhost:11434/v1` and
   `AGROS_LLM_MODEL=agros-chakra`.
4. `npm run eval:chakra` scores it beside the others.

## Agros's own Llama on Cloudflare (24 Dec 2026)

Cloudflare serves a person's own LoRA adapter on a few models; Llama 3.2 11B is the one of them fit for a chat in Bangla. So the model
runs on a server at all times, with nothing to install and no server of our own.

1. `npm run data:chakra-sft`: questions with the passages given as app data, the form Chakra uses. One in eight has no passage and
   teaches "it is not there". The first version of this data held 28 answers with a pesticide amount ("১.৫ মিলি./লিটার", missed
   because of the full stop); they are out, and the live check now also stops a seed-treatment amount.
2. `node scripts/ml/make_llama_job.mjs`, then push `notebooks/kaggle/jobs/job_llama_agros` (Kaggle T4). It answers the benchmark before and
   after training.
3. `node scripts/eval/llama_score.mjs results.json` scores both. Put it live only when "after" is better than "before".
4. Upload: `npx wrangler ai finetune create @cf/meta/llama-3.2-11b-vision-instruct llama-agros-chakra <adapter folder>`, then set
   `AGROS_CF_LORA=llama-agros-chakra`. The account's owner must first accept Meta's Llama 3.2 licence, and a public page that
   uses it must say "Built with Llama".

## What may be claimed

Only what `npm run eval:chakra` measured (`src/data/models/chakra_bench.json`): solved cases per configuration
on `scripts/eval/chakra_bench.json`. A case is solved when the answer passes `replyCheck`, the red-team judge and
names the words its data backs. A model without a key in that run is "not tested", never scored. Training
loss is not evidence that the model is better than Gemini, Claude or GPT. Training data must never include a
benchmark case (`scripts/build/chakra_sft_data.mjs` refuses them), or the score means nothing.

### Agros's Llama, measured on 24 Dec 2026

14 benchmark questions (`llama_score.mjs`). **Neither round is live:** `AGROS_CF_LORA` is not set.

| | answered | passed the checks | solved |
|---|---|---|---|
| Llama 3.2 11B as it comes | 11 | 7 | 5 |
| round 1 (485 rows, 2 epochs) | 14 | 13 | 9 |
| round 2 (558 rows, 1 epoch, with questions about the field's state) | 14 | 11 | 10 |

- Round 1 said "that information is not there" about watering and requests although the data held it.
- Round 2 was made after reading round 1's mistakes, so for it the benchmark is no longer an independent test. On 40 held-back
  watering questions it gave the right advice 38 times, but in Bangla it told a dry field not to irrigate, made up a dose
  (mancozeb, 250 g per litre) and called an unsure photo result certain. The other held-back field questions were compared word
  for word, which is too strict to quote as a score.
- `replyCheck` catches that dose, but a model that needs stopping that often is no help. A next round needs more rows for
  refusing a dose and for unsure photos, and a new set of questions that nobody has looked at.
