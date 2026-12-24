"""Builds notebooks/chakra_llm/agros_chakra_llm.ipynb: fine-tunes Google's open Gemma 4 (E4B, instruct) on Agros's checked
training data (npm run data:chakra-sft) on a free Colab T4, then exports a GGUF that Ollama serves as `agros-chakra`.
Edit this file, not the notebook:   python3 notebooks/chakra_llm/make_chakra_llm.py
The notebook measures only its own held-out loss. Whether the model is better than Gemini, Claude or GPT on Agros
questions is decided by npm run eval:chakra, never by this notebook.
"""
import json, pathlib

HERE = pathlib.Path(__file__).parent

def md(s): return {"cell_type": "markdown", "metadata": {}, "source": s.strip("\n")}
def code(s): return {"cell_type": "code", "metadata": {}, "execution_count": None, "outputs": [], "source": s.strip("\n")}

cells = [
md("""
# Agros's own model: Gemma 4 fine-tuned for Chakra

Fine-tunes **Gemma 4 E4B (instruct)** with LoRA on the Agros training set, so Chakra has a model of its own that
runs on a laptop through Ollama, with no API key and no internet.

* **Data**: `notebooks/data/chakra_sft_train.jsonl` and `chakra_sft_test.jsonl` from `npm run data:chakra-sft`. They
  are the knowledge base's own passages and crop-problem symptoms, written as Chakra's JSON answers. Sample farmers,
  parcels and any passage giving a spray dose are left out. The test set shares no passage with training.
* **Runtime**: Colab → Runtime → Change runtime type → **T4 GPU**. About 20–40 minutes.
* **What this notebook proves**: only that the loss on held-out passages went down. It does **not** show the model
  is better than Gemini, Claude or GPT. Serve it, then run `npm run eval:chakra` on the Mac: that scores it on Agros
  questions beside the others, and inside the council it only wins answers that pass the app's checks.
"""),
code("""
%%capture
!pip install --upgrade unsloth
"""),
md("Upload the two files from `notebooks/data/` when asked."),
code("""
import os
from google.colab import files
need = ['chakra_sft_train.jsonl', 'chakra_sft_test.jsonl']
if not all(os.path.exists(f) for f in need):
    files.upload()
for f in need:
    print(f, sum(1 for _ in open(f)), 'examples')
"""),
code("""
from unsloth import FastModel
from unsloth.chat_templates import get_chat_template, train_on_responses_only
BASE = 'unsloth/gemma-4-E4B-it'   # Google's open Gemma 4, instruct; E2B is smaller if memory runs short
model, tokenizer = FastModel.from_pretrained(model_name=BASE, dtype=None, max_seq_length=2048,
                                             load_in_4bit=True, full_finetuning=False)
model = FastModel.get_peft_model(model, finetune_vision_layers=False, finetune_language_layers=True,
                                 finetune_attention_modules=True, finetune_mlp_modules=True,
                                 r=16, lora_alpha=16, lora_dropout=0, bias='none', random_state=3407)
tokenizer = get_chat_template(tokenizer, chat_template='gemma-4')
"""),
code("""
from datasets import load_dataset
ds = load_dataset('json', data_files={'train': 'chakra_sft_train.jsonl', 'test': 'chakra_sft_test.jsonl'})
def to_text(batch):
    out = []
    for msgs in batch['messages']:
        t = tokenizer.apply_chat_template(msgs, tokenize=False, add_generation_prompt=False)
        out.append(t.removeprefix('<bos>'))
    return {'text': out}
ds = ds.map(to_text, batched=True, remove_columns=[c for c in ds['train'].column_names if c != 'messages'])
print(ds['train'][0]['text'][:600])
"""),
code("""
from trl import SFTTrainer, SFTConfig
trainer = SFTTrainer(
    model=model, tokenizer=tokenizer, train_dataset=ds['train'], eval_dataset=ds['test'],
    args=SFTConfig(dataset_text_field='text', per_device_train_batch_size=2, gradient_accumulation_steps=4,
                   warmup_steps=10, num_train_epochs=2, learning_rate=2e-4, logging_steps=10,
                   eval_strategy='epoch', optim='adamw_8bit', weight_decay=0.001, lr_scheduler_type='linear',
                   seed=3407, output_dir='outputs', report_to='none'),
)
trainer = train_on_responses_only(trainer)   # loss on Chakra's answers only, not on the questions
before = trainer.evaluate()['eval_loss']
trainer.train()
after = trainer.evaluate()['eval_loss']
print(f'held-out loss: {before:.3f} before, {after:.3f} after (measured on chakra_sft_test.jsonl)')
"""),
md("A few held-out questions, answered by the tuned model (read them: a lower loss is not the same as a right answer)."),
code("""
import json, random
FastModel.for_inference(model)
tests = [json.loads(l) for l in open('chakra_sft_test.jsonl')]
for ex in random.Random(1).sample(tests, 3):
    msgs = ex['messages'][:-1]
    inputs = tokenizer.apply_chat_template(msgs, add_generation_prompt=True, return_tensors='pt',
                                           tokenize=True, return_dict=True).to('cuda')
    out = model.generate(**inputs, max_new_tokens=200, temperature=1.0, top_p=0.95, top_k=64)
    print('Q:', msgs[-1]['content'])
    print('A:', tokenizer.decode(out[0][inputs['input_ids'].shape[1]:], skip_special_tokens=True))
    print('expected:', ex['messages'][-1]['content'][:300], '\\n')
"""),
md("Export for Ollama (q4_k_m, about 5 GB), with a Modelfile, and download both."),
code("""
import glob, shutil
model.save_pretrained_gguf('agros-chakra', tokenizer, quantization_method='q4_k_m')
gguf = sorted(glob.glob('agros-chakra*/*.gguf') + glob.glob('*.gguf'), key=os.path.getsize)[-1]
shutil.copy(gguf, 'agros-chakra.Q4_K_M.gguf')
open('Modelfile', 'w').write('FROM ./agros-chakra.Q4_K_M.gguf\\nPARAMETER temperature 0.3\\n')
files.download('Modelfile')
files.download('agros-chakra.Q4_K_M.gguf')
"""),
md("""
## On the Mac

```bash
ollama create agros-chakra -f Modelfile          # in the folder with the two downloaded files
# .env.local
AGROS_LLM_URL=http://localhost:11434/v1
AGROS_LLM_MODEL=agros-chakra
npm run eval:chakra                               # scores it beside Gemini (and any other model with a key)
```

Chakra then asks it alongside the other models (`CHAKRA_COUNCIL=all`, or deep questions by default) and sends
whichever answer passes the app's checks best.
"""),
]

nb = {"cells": cells, "metadata": {"accelerator": "GPU", "colab": {"gpuType": "T4", "provenance": []},
      "kernelspec": {"display_name": "Python 3", "name": "python3"}, "language_info": {"name": "python"}},
      "nbformat": 4, "nbformat_minor": 0}
(HERE / "agros_chakra_llm.ipynb").write_text(json.dumps(nb, ensure_ascii=False, indent=1) + "\n")
print("wrote notebooks/chakra_llm/agros_chakra_llm.ipynb")
