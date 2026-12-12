// Local / self-hosted Ollama LLM runtime adapter for cost-free, privacy-preserving, offline-capable inference.
// Any Ollama model tag works; SUPPORTED_LOCAL_MODELS lists the ones run through the team's 24-question eval
// (scripts/check/agent_eval.mjs, results in src/data/models/colab/agent_eval_results.json). The default is the best
// measured there. Kimi is not listed: Ollama has no local Kimi model to pull (checked 2026-12-11).
// Never sends data off-device when pointed at localhost / LAN Ollama (`http://127.0.0.1:11434`).

export const DEFAULT_OLLAMA_URL = 'http://127.0.0.1:11434';
export const DEFAULT_OLLAMA_MODEL = process.env.OLLAMA_MODEL || 'qwen2.5:3b';

export const SUPPORTED_LOCAL_MODELS = [
  'qwen2.5:3b',
  'llama3.2:3b',
  'gemma2:2b',
  'phi4-mini',
  'deepseek-r1:1.5b',
];

export function isValidOllamaUrl(raw) {
  if (!raw || typeof raw !== 'string') return false;
  try {
    const u = new URL(raw.trim());
    return (u.protocol === 'http:' || u.protocol === 'https:') && Boolean(u.hostname);
  } catch {
    return false;
  }
}

export function ollamaConfig(env = process.env) {
  const baseUrl = env.OLLAMA_BASE_URL || (env.AGROS_LOCAL_LLM === 'ollama' ? DEFAULT_OLLAMA_URL : '');
  const enabled = isValidOllamaUrl(baseUrl);
  return {
    enabled,
    baseUrl: enabled ? baseUrl.trim().replace(/\/+$/, '') : null,
    model: env.OLLAMA_MODEL || DEFAULT_OLLAMA_MODEL,
  };
}

/**
 * Call Ollama's `/api/chat` endpoint with bounded timeout and structured JSON or text output.
 */
export async function ollamaChat({
  system,
  user,
  model,
  baseUrl,
  timeoutMs = 15_000,
  format,
} = {}) {
  const cfg = ollamaConfig();
  const url = isValidOllamaUrl(baseUrl) ? baseUrl.trim().replace(/\/+$/, '') : cfg.baseUrl;
  if (!url) throw new Error('Ollama base URL is not configured');

  const chosenModel = model || cfg.model || DEFAULT_OLLAMA_MODEL;
  const messages = [];
  if (system) messages.push({ role: 'system', content: String(system) });
  messages.push({ role: 'user', content: String(user ?? '') });

  const body = {
    model: chosenModel,
    messages,
    stream: false,
    options: { temperature: 0.2 },
    ...(format ? { format } : {}),
  };

  const resp = await fetch(`${url}/api/chat`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(timeoutMs),
  });

  if (!resp.ok) {
    const detail = await resp.text().catch(() => '');
    throw new Error(`Ollama ${resp.status}: ${detail.slice(0, 120)}`);
  }

  const data = await resp.json();
  const content = data?.message?.content ?? '';
  return {
    text: String(content).trim(),
    model: data?.model || chosenModel,
    provider: 'ollama',
    evalCount: data?.eval_count ?? null,
  };
}
