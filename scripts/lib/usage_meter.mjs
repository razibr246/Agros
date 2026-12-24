// Counts the tokens every AI call really used, by reading the usage each provider reports in its own response. It wraps
// global fetch while it runs, so retries, hedged second calls and council calls are all counted, and api/ needs no change.
//   const meter = usageMeter(); const { value, calls } = await meter.run(() => handler(req, res)); meter.stop();
//   calls: [{ model, status, input, cached, output, searches }]   output includes thinking tokens, as they are billed
import { AsyncLocalStorage } from 'node:async_hooks';

// The usage in one response body: Gemini JSON or SSE (usageMetadata, the last one is the total), or OpenAI-style `usage`.
export function usageOf(text) {
  let u = null, searches = 0;
  const parts = String(text ?? '').startsWith('data:') || /\ndata:/.test(text) ? text.split('\n').filter((l) => l.startsWith('data:')).map((l) => l.slice(5)) : [text];
  for (const p of parts) {
    let j; try { j = JSON.parse(p); } catch { continue; }
    const m = j.usageMetadata;
    if (m) u = { input: (m.promptTokenCount ?? 0) + (m.toolUsePromptTokenCount ?? 0), cached: m.cachedContentTokenCount ?? 0, output: (m.candidatesTokenCount ?? 0) + (m.thoughtsTokenCount ?? 0) };
    else if (j.usage) u = { input: j.usage.prompt_tokens ?? j.usage.input_tokens ?? 0, cached: j.usage.prompt_tokens_details?.cached_tokens ?? 0, output: j.usage.completion_tokens ?? j.usage.output_tokens ?? 0 };
    searches = Math.max(searches, j.candidates?.[0]?.groundingMetadata?.webSearchQueries?.length ?? 0);
  }
  return u && { ...u, searches };
}

const modelOf = (url, body) => /models\/([^:/?]+):/.exec(url)?.[1] ?? /"model"\s*:\s*"([^"]+)"/.exec(String(body ?? ''))?.[1] ?? null;

export function usageMeter() {
  const real = globalThis.fetch, scope = new AsyncLocalStorage();
  globalThis.fetch = async (url, init) => {
    const r = await real(url, init);
    const log = scope.getStore(), model = log && modelOf(String(url?.url ?? url), init?.body);
    if (log && model) {
      const copy = r.clone();
      log.push(copy.text().then((t) => ({ model, status: r.status, ...(usageOf(t) ?? { input: 0, cached: 0, output: 0, searches: 0 }) }), () => ({ model, status: r.status, input: 0, cached: 0, output: 0, searches: 0, aborted: true })));
    }
    return r;
  };
  return {
    async run(fn) { const log = []; const value = await scope.run(log, fn); return { value, calls: await Promise.all(log) }; },
    stop() { globalThis.fetch = real; },
  };
}
