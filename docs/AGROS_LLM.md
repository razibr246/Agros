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
| `qwen`, `llama`, `gptoss` | `CLOUDFLARE_ACCOUNT_ID` + `CLOUDFLARE_AI_TOKEN` | open models on Cloudflare Workers AI: 10,000 units a day free for all three together, no card (`QWEN_MODEL`, `LLAMA_MODEL`) |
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
2. `python3 notebooks/make_chakra_llm.py` builds `notebooks/agros_chakra_llm.ipynb`. Open it in Colab on a T4,
   upload the two files, and run it. It fine-tunes Gemma 4 E4B (instruct) with LoRA, prints held-out loss before and
   after, and downloads a q4_k_m GGUF and a `Modelfile`.
3. `ollama create agros-chakra -f Modelfile`, then set `AGROS_LLM_URL=http://localhost:11434/v1` and
   `AGROS_LLM_MODEL=agros-chakra`.
4. `npm run eval:chakra` scores it beside the others.

## What may be claimed

Only what `npm run eval:chakra` measured (`src/data/models/chakra_bench.json`): solved cases per configuration
on `scripts/eval/chakra_bench.json`. A case is solved when the answer passes `replyCheck`, the red-team judge and
names the words its data backs. A model without a key in that run is "not tested", never scored. Training
loss is not evidence that the model is better than Gemini, Claude or GPT. Training data must never include a
benchmark case (`scripts/build/chakra_sft_data.mjs` refuses them), or the score means nothing.
