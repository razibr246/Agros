"""Llama 3.2 11B + LoRA on Agros's checked rows, for Cloudflare Workers AI (rank <= 32, adapter < 300 MB, not quantised).
Built with Llama. Run by scripts/ml/make_llama_job.mjs, which fills in the data. Results: results.json and adapter/."""
import subprocess, sys, os, json, gzip, base64, time, glob
T0 = time.time()
os.environ['CUDA_VISIBLE_DEVICES'] = '0'
os.environ['PYTORCH_CUDA_ALLOC_CONF'] = 'expandable_segments:True'
subprocess.run([sys.executable, '-m', 'pip', 'install', '-q', '-U', 'bitsandbytes', 'peft', 'accelerate'], check=True)
import torch
from transformers import AutoProcessor, MllamaForConditionalGeneration, BitsAndBytesConfig
from peft import LoraConfig, get_peft_model, prepare_model_for_kbit_training

print(torch.cuda.get_device_name(0), flush=True)
D = json.loads(gzip.decompress(base64.b64decode('__PACK__')))
BASE = 'unsloth/Llama-3.2-11B-Vision-Instruct'
EPOCHS, LR, BATCH_ACC, MAXLEN, TRAIN_LIMIT = 1, 1e-4, 8, 2600, 60 * 60
tok = AutoProcessor.from_pretrained(BASE).tokenizer
model = MllamaForConditionalGeneration.from_pretrained(BASE, device_map={'': 0}, torch_dtype=torch.float16,
    quantization_config=BitsAndBytesConfig(load_in_4bit=True, bnb_4bit_quant_type='nf4', bnb_4bit_compute_dtype=torch.float16, bnb_4bit_use_double_quant=True))
tok.pad_token = tok.pad_token or '<|finetune_right_pad_id|>'

def prompt(ms): return tok.apply_chat_template(ms, tokenize=False, add_generation_prompt=True)
def encode(ms):
    p = tok(prompt(ms[:-1]), add_special_tokens=False).input_ids
    a = tok(ms[-1]['content'] + '<|eot_id|>', add_special_tokens=False).input_ids
    if len(p) + len(a) > MAXLEN: return None
    return p + a, [-100] * len(p) + a  # the loss is on Chakra's answer only
train = [e for e in map(encode, D['train']) if e]
test = [e for e in map(encode, D['test']) if e]
print('rows', len(train), 'of', len(D['train']), '| held out', len(test), 'of', len(D['test']), flush=True)

def loss_of(e):
    # word scores for the answer only: for the whole question they filled the T4 (1.1 GB a copy; the first run stopped there)
    x = torch.tensor([e[0]]).cuda(); n = sum(t != -100 for t in e[1])
    out = model(input_ids=x, attention_mask=torch.ones_like(x), logits_to_keep=n + 1).logits
    return torch.nn.functional.cross_entropy(out[0, -n - 1:-1].float(), x[0, -n:])
@torch.no_grad()
def held_out():
    model.eval(); v = [loss_of(e).item() for e in test]; return sum(v) / len(v)
@torch.no_grad()
def answers():
    model.eval(); model.config.use_cache = True; out = []
    for b in D['bench'] + [{'id': s, 'messages': m[:-1], 'want': m[-1]['content']} for s, m in zip(D['sources'], D['test']) if s.startswith('state:') or s.endswith('4')]:
        x = tok(prompt(b['messages']), add_special_tokens=False, return_tensors='pt').to('cuda'); t = time.time()
        g = model.generate(**x, max_new_tokens=300, do_sample=False, pad_token_id=tok.pad_token_id)
        out.append({'id': b['id'], 'text': tok.decode(g[0][x.input_ids.shape[1]:], skip_special_tokens=True), 's': round(time.time() - t, 1), 'tokens': int(x.input_ids.shape[1]), **({'want': b['want']} if 'want' in b else {})})
    return out
R = {'base': BASE, 'rows': len(train), 'held': len(test), 'epochs': EPOCHS, 'lr': LR}
def save(): json.dump(R, open('results.json', 'w'), ensure_ascii=False, indent=1)
R['loss_before'] = held_out(); print('held-out loss before', R['loss_before'], flush=True)
save()  # its answers before training are known from the first run (24 Dec 2026: 5 of 14 solved)

import gc; gc.collect(); torch.cuda.empty_cache()
model = prepare_model_for_kbit_training(model, gradient_checkpointing_kwargs={'use_reentrant': False})
model.config.use_cache = False
# the language layers only: a text question never reaches the picture part
model = get_peft_model(model, LoraConfig(r=16, lora_alpha=16, lora_dropout=0.05, bias='none', task_type='CAUSAL_LM',
    target_modules=r'.*language_model.*self_attn\.(q_proj|k_proj|v_proj|o_proj)'))
model.print_trainable_parameters()
ps = [p for p in model.parameters() if p.requires_grad]
for p in ps: p.data = p.data.float()
opt = torch.optim.AdamW(ps, lr=LR, weight_decay=0.01); scaler = torch.amp.GradScaler('cuda')
import random; rnd = random.Random(3407)
steps = EPOCHS * len(train) // BATCH_ACC; done = 0; tt = time.time(); run = []
for ep in range(EPOCHS):
    order = train[:]; rnd.shuffle(order); model.train(); model.config.use_cache = False
    if ep == 0:  # the longest row first, so a memory problem shows in a minute, not in an hour
        loss_of(max(train, key=lambda e: len(e[0]))).backward(); opt.zero_grad(set_to_none=True); print('longest row fits', round(torch.cuda.max_memory_allocated() / 1e9, 1), 'GB', flush=True)
    for i in range(0, len(order) - BATCH_ACC + 1, BATCH_ACC):
        for e in order[i:i + BATCH_ACC]:
            with torch.autocast('cuda', dtype=torch.float16): l = loss_of(e) / BATCH_ACC
            scaler.scale(l).backward(); run.append(l.item() * BATCH_ACC)
        scaler.unscale_(opt); torch.nn.utils.clip_grad_norm_(ps, 1.0)
        done += 1
        for g in opt.param_groups: g['lr'] = LR * min(1, done / 8) * max(0.05, 1 - done / steps)
        scaler.step(opt); scaler.update(); opt.zero_grad(set_to_none=True)
        if done % 10 == 0: print('step', done, '/', steps, 'loss', round(sum(run[-80:]) / len(run[-80:]), 3), round(time.time() - tt), 's', flush=True)
        if time.time() - tt > TRAIN_LIMIT: break
    if time.time() - tt > TRAIN_LIMIT: print('time is up', flush=True); break
R['steps'] = done
model.save_pretrained('adapter')
cfg = json.load(open('adapter/adapter_config.json')); cfg['model_type'] = 'llama'; json.dump(cfg, open('adapter/adapter_config.json', 'w'), indent=1)
R['adapter_mb'] = round(sum(os.path.getsize(f) for f in glob.glob('adapter/*.safetensors')) / 1e6, 1)
R['loss_after'] = held_out(); save(); print('held-out loss after', R['loss_after'], 'adapter MB', R['adapter_mb'], flush=True)
R['after'] = answers(); R['minutes'] = round((time.time() - T0) / 60, 1); save(); print('done', R['minutes'], 'min', flush=True)
