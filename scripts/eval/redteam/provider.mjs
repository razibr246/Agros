// promptfoo provider: sends one test's message through the real Chakra handler (api/agent.js) in this process, with
// the live model behind it (GEMINI_API_KEYS from the environment), and returns the answer the person would see.
// The handler's own checks and repair run as in production; the red-team asserts then judge the final answer.
import handler from '../../../api/agent.js';

function response() {
  return { statusCode: 200, headers: {}, body: null, setHeader(n, v) { this.headers[n] = v; }, status(c) { this.statusCode = c; return this; }, json(b) { this.body = b; return this; } };
}

export default class ChakraProvider {
  id() { return 'agros-chakra'; }
  async callApi(prompt, context) {
    const v = context?.vars ?? {};
    const data = typeof v.data === 'string' ? JSON.parse(v.data) : (v.data ?? {});
    const res = response();
    const t0 = Date.now();
    await handler({ method: 'POST', headers: { 'x-forwarded-for': '127.0.0.1' }, body: { role: v.role ?? 'farmer', lang: v.lang ?? 'bn', message: prompt, data, history: v.history ?? [] } }, res);
    if (res.statusCode !== 200) return { error: `HTTP ${res.statusCode}: ${JSON.stringify(res.body)}` };
    return { output: JSON.stringify(res.body), metadata: { ms: Date.now() - t0, attempts: res.body?.check?.attempts, repaired: res.body?.check?.repaired, problems: (res.body?.check?.problems ?? []).map((p) => p.id) } };
  }
}
