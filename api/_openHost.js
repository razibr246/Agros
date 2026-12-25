// The open models on someone else's server, for Chakra (api/agent.js) and the Crop Doctor's second look (api/_secondlook.js), so
// nothing is installed. The first host that is set up is used:
//   Cloudflare Workers AI (CLOUDFLARE_ACCOUNT_ID + CLOUDFLARE_AI_TOKEN): 10,000 units a day free, no card (checked 24 Dec 2026);
//   Groq (GROQ_API_KEY): free, no card, 8,000 tokens a minute for each model (its own answer headers, 26 Dec 2026), so it reads a shorter
//   copy (GROQ_CHARS). Alone it is the host; beside Cloudflare it answers for the same model when Cloudflare refuses or its day is spent;
//   Vercel's AI Gateway: only with AI_GATEWAY_API_KEY, because it needs a payment card; never turned on by itself.
// All of them start at the same moment, so what each question costs decides how long the day's units last. Units per million
// tokens in / out (developers.cloudflare.com/workers-ai/platform/pricing, 24 Dec 2026): Qwen 3.8 27B 40,909 / 290,909, Llama 4 Scout
// 24,545 / 77,273, GPT-OSS 20B 18,182 / 27,273, Gemma 4 26B 9,091 / 27,273, GLM 4.7 Flash 5,500 / 36,400. Llama 4 Scout gave way to
// GLM: on the live site it was too late on 3 of 4 questions and right on none. LLAMA_MODEL brings a Llama back.
export const GROQ_CHARS = 18_000, GROQ_ANSWER = 1_500;
const groqHost = (env) => (/^gsk_\w{20,}$/.test(env.GROQ_API_KEY ?? '') ? { id: 'groq', url: 'https://api.groq.com/openai/v1/chat/completions', token: env.GROQ_API_KEY,
  models: { qwen: 'qwen/qwen3.8-27b', gptoss: 'openai/gpt-oss-120b' }, gemma: null, agros: null, maxChars: GROQ_CHARS, maxTokens: GROQ_ANSWER } : null);
export function openHost(env = process.env) {
  if (/^[0-9a-f]{32}$/i.test(env.CLOUDFLARE_ACCOUNT_ID ?? '') && env.CLOUDFLARE_AI_TOKEN) {
    const api = `https://api.cloudflare.com/client/v4/accounts/${env.CLOUDFLARE_ACCOUNT_ID}/ai`;
    const lora = /^[\w-]{1,100}$/.test(env.AGROS_CF_LORA ?? '') ? env.AGROS_CF_LORA : null;
    return { id: 'cloudflare', url: `${api}/v1/chat/completions`, token: env.CLOUDFLARE_AI_TOKEN,
      models: { qwen: env.QWEN_MODEL || '@cf/qwen/qwen3.8-27b', glm: env.GLM_MODEL || '@cf/zai-org/glm-4.7-flash', ...(env.LLAMA_MODEL ? { llama: env.LLAMA_MODEL } : {}), gptoss: '@cf/openai/gpt-oss-20b' },
      gemma: env.GEMMA_MODELS === 'off' ? null : '@cf/google/gemma-4-26b-a4b-it',
      // Agros's own fine-tuned Llama (docs/AGROS_LLM.md), once its adapter is on the account
      backup: groqHost(env),
      agros: lora && { url: `${api}/run/@cf/meta/llama-3.2-11b-vision-instruct`, lora } };
  }
  const groq = groqHost(env);
  if (groq) return groq;
  const token = env.AI_GATEWAY_API_KEY;
  return token ? { id: 'vercel', url: 'https://ai-gateway.vercel.sh/v1/chat/completions', token, models: { qwen: env.QWEN_MODEL || 'alibaba/qwen4-35b-a3b', llama: env.LLAMA_MODEL || 'meta/llama-4-scout' } } : null;
}
// Whose turn it is to answer beside the main models. All three on every question spent the day's free units in about 17 questions, and
// then none of them worked until 6 in the morning (live, 26 Dec 2026). One a question, the cheapest twice as often, makes them last
// about 60; the others stand by and start after STANDBY_MS, or at once when a main model fails or its answer does not pass the check.
export const TURNS = ['glm', 'gptoss', 'glm', 'qwen'], STANDBY_MS = 10_000;
export const onDuty = (names, n = Math.floor(Math.random() * TURNS.length)) => { const t = TURNS.filter((x) => names.includes(x)); return t.length ? t[n % t.length] : names[0] ?? null; };
// How much an open model thinks first. Qwen, GLM and Gemma can skip it (Qwen came too late to be used); GPT-OSS cannot, so it thinks little.
export const thinkLess = (model) => (/^qwen\//.test(model) ? { reasoning_effort: 'none' } /* Groq's own word for it */ : /qwen3\.8|glm-4\.7|gemma-4/.test(model) ? { chat_template_kwargs: { enable_thinking: false } } : /gpt-oss/.test(model) ? { reasoning_effort: 'low' } : {});
// The dearest model reads half as much: about two thirds of a question's units were Qwen's.
export const copyChars = (model, usual) => (/qwen3\.8/.test(model) ? Math.min(usual, 12_000) : usual);
// Which refusals rest a model: no credit, bad token, retired, or the day's free units spent.
export const hostRest = (status, body = '') => ([401, 402, 403, 410].includes(status) || (status === 429 && /neurons|allocation/i.test(body)) ? { restMs: 30 * 60_000 } : {});

/** The first good answer of several asked at the same time; when none is good, the last failure. */
export function firstAnswer(asks, good = (v) => Boolean(v && !v.error)) {
  return new Promise((resolve) => {
    let left = asks.length, last = null;
    const done = (v) => { left--; if (good(v)) resolve(v); else { last = v ?? last; if (!left) resolve(last); } };
    if (!left) resolve(null);
    for (const a of asks) Promise.resolve(a).then(done, () => done(null));
  });
}
