// A language model that runs on the phone or laptop itself (WebGPU), so the Chakra team can think without any cloud
// key or network once the model is downloaded. WebLLM (MLC, Apache-2.0) runs open-weight models compiled for WebGPU;
// the script is fetched only when this is first used, and the weights are cached by the browser after the first
// download (about 1–1.5 GB, so the page asks before starting). Nothing typed leaves the device.
// The models are other people's open weights, not trained by this project; how well each follows the team's JSON
// protocol is measured by scripts/check/agent_eval.mjs (scores in src/data/models/colab/agent_eval_results.json).
const WEBLLM_VERSION = '0.2.89';

// Choices offered, smallest first. Ids are WebLLM's own prebuilt model ids.
// Measured on the team's 24 hand-written questions (scripts/check/agent_eval.mjs, MLX 4-bit on a Mac): Gemma 4 E2B
// answered 71% right (Bangla 67%, English 75%), Qwen3 1.7B 38% (58%, 17%); Qwen is about 8× faster per turn.
export const LOCAL_MODELS = [
  { id: 'gemma-4-E2B-it-q4f16_1-MLC', name: 'Gemma 4 E2B', size: '≈1.5 GB', note: { bn: 'বেশি ঠিক (৭১%), ধীর', en: 'More often right (71%), slower' } },
  { id: 'Qwen3-1.7B-q4f16_1-MLC', name: 'Qwen3 1.7B', size: '≈1.1 GB', note: { bn: 'দ্রুত, কম ঠিক (৩৮%)', en: 'Faster, less often right (38%)' } },
];

export const hasWebGPU = () => typeof navigator !== 'undefined' && 'gpu' in navigator;

let engine = null, engineModel = null;

/** Load (or reuse) a model. onProgress({ progress: 0..1, text }). */
export async function loadLocalModel(modelId = LOCAL_MODELS[0].id, { onProgress } = {}) {
  if (!hasWebGPU()) throw new Error('This browser has no WebGPU, so the on-device model cannot run here.');
  if (engine && engineModel === modelId) return engine;
  const webllm = await import(/* @vite-ignore */ `https://esm.run/@mlc-ai/web-llm@${WEBLLM_VERSION}`);
  if (engine) await engine.unload?.();
  engine = await webllm.CreateMLCEngine(modelId, { initProgressCallback: (r) => onProgress?.({ progress: r.progress ?? 0, text: r.text ?? '' }) });
  engineModel = modelId;
  return engine;
}

/** The `llm(messages) -> Promise<string>` the agent team expects, backed by the loaded on-device model. */
export function localLLM({ temperature = 0.2, maxTokens = 320 } = {}) {
  return async (messages) => {
    if (!engine) throw new Error('Load a local model first.');
    // Qwen3 thinks aloud unless told not to; the team needs one short JSON object per turn.
    const msgs = engineModel?.startsWith('Qwen3') ? messages.map((m, i) => (i === 0 && m.role === 'system' ? { ...m, content: `${m.content}\n/no_think` } : m)) : messages;
    const r = await engine.chat.completions.create({ messages: msgs, temperature, max_tokens: maxTokens });
    return r.choices?.[0]?.message?.content ?? '';
  };
}

export const localModelLoaded = () => engineModel;
