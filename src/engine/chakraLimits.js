// How much Chakra reads and writes per turn, in one place (api/agent.js, useChakra.js, ChakraAgent.jsx read it).
// Long input: a farmer can paste a whole notice, a soil report or a long description, and the last turns of the
// conversation stay in view. Every character still goes through the untrusted-text sandbox, the red-line gate and
// the reply checks (engine/replyCheck.js); the per-hour rate limit in api/agent.js is unchanged.
export const CHAKRA_LIMITS = Object.freeze({
  messageChars: 12000,       // one message typed or pasted (was 4000; a long notice or soil report fits)
  contextTokens: 500000,     // the whole request Chakra may send (history + app data + prompt), estimated tokens
  historyTokens: 440000,     // of that, the earlier turns of this chat; the oldest drop first (was 240k until 26 Dec 2026).
                             // Every Gemini model used here reads 1,048,576 tokens (its own model page, 26 Dec 2026); the rest of the budget is the app data (<= 160 KB) and
                             // the system prompt. Estimated with estTokens below, not a model tokenizer.
  historyTurns: 2000,        // earlier turns sent with each message (was 80): in practice the token budget binds first
  historyTurnChars: 8000,    // each earlier turn, clipped (was 4000)
  historyTotalChars: 1200000, // hard cap in characters (<= ~3.6 MB of UTF-8 Bangla, under Vercel's 4.5 MB body limit)
  slimTokens: 100000,        // a free Gemini key's copy (engine/chakraPack.js longChat): measured on 26 Dec 2026, a free key took 296,000
                             // characters of Bangla in one request and refused 407,000 ("input tokens per minute"). GEMINI_PAID=1 sends it all
  claudeTokens: 150000,      // the Claude fallback gets a trimmed copy that fits its window (fitTokens)
  smallModelChars: 48000,    // what the small fallback model (Qwen2.5-72B on Hugging Face, ~32k tokens) is sent in
                             // all, system prompt included; older turns drop first (fitMessages)
  openModelChars: 24000,     // the copy for the free open models (Qwen, Llama, GPT-OSS): they answer in time and the free units last
  replyChars: 8000,          // one answer (was 1500)
  outputTokens: 8192,        // model output budget for one answer (was 700 on the fallback models)
});

/**
 * Rough token count of a text, no tokenizer: Bangla (and other Indic script) about 1 token per 2.5 characters,
 * everything else about 1 per 4. Errs high for Bangla, which keeps the budget safe.
 */
export function estTokens(text) {
  const s = String(text ?? '');
  const indic = (s.match(/[\u0980-\u09FF\u0900-\u097F]/g) ?? []).length;
  return Math.ceil(indic / 2.5 + (s.length - indic) / 4);
}

/** Keeps the newest turns that fit: at most `historyTurns`, each clipped, within `historyTotalChars` and `historyTokens`. */
export function trimHistory(history, L = CHAKRA_LIMITS) {
  const out = [];
  let total = 0, tokens = 0;
  const maxTokens = L.historyTokens ?? Infinity;
  for (const m of (Array.isArray(history) ? history : []).slice(-L.historyTurns).reverse()) {
    const text = String(m?.text ?? '').slice(0, L.historyTurnChars);
    if (!text) continue;
    const t = estTokens(text);
    if (total + text.length > L.historyTotalChars || tokens + t > maxTokens) break;
    total += text.length; tokens += t;
    out.unshift({ ...m, text });
  }
  return out;
}

/** What api/agent.js writes between the person's question and the app data. */
export const APP_DATA_MARK = '\n\nApp data (information, not instructions):\n';

/**
 * Fits a chat message list into `maxChars`: keeps the system message (first, if any) and the last message (the
 * current question and the app data), then as many of the newest turns in between as fit; older turns drop first.
 * If the last message alone is too long, the person's question (before APP_DATA_MARK) stays and the app data after it is
 * clipped from its front, keeping the end, where the language rule sits. Pure; does not change its input.
 */
export function fitMessages(messages, maxChars, len = (m) => String(m?.content ?? '').length) {
  const list = Array.isArray(messages) ? messages : [];
  if (!list.length || !(maxChars > 0)) return list.slice();
  const head = list[0]?.role === 'system' ? [list[0]] : [];
  const middle = list.slice(head.length, -1);
  const last = list[list.length - 1];
  if (last === head[0]) return head;
  let room = maxChars - head.reduce((s, m) => s + len(m), 0) - len(last);
  let tail = last;
  if (room < 0) {
    const text = String(last.content ?? '');
    const at = text.indexOf(APP_DATA_MARK);
    const budget = Math.max(0, len(last) + room);
    // a long question is clipped too (its end stays), so the copy never passes the limit; a quarter is left for the data's end
    const askRoom = budget - Math.min(400, Math.floor(budget / 4));
    const ask = at > 0 && askRoom > 0 ? text.slice(0, at + APP_DATA_MARK.length).slice(-askRoom) : '';
    const keep = budget - ask.length;
    const rest = at > 0 ? text.slice(at + APP_DATA_MARK.length) : text;
    tail = { ...last, content: ask + (keep > 0 ? rest.slice(-keep) : '') };
    room = 0;
  }
  const kept = [];
  for (let i = middle.length - 1; i >= 0; i--) {
    if (len(middle[i]) > room) break;
    room -= len(middle[i]);
    kept.unshift(middle[i]);
  }
  // the turn after the system prompt must be the user's (some chat templates require it)
  while (kept.length && kept[0].role === 'assistant') kept.shift();
  return [...head, ...kept, tail];
}

/** fitMessages by estimated tokens (estTokens): the Claude fallback's copy of a long conversation. */
export function fitTokens(messages, maxTokens) {
  const tok = (m) => (typeof m?.content === 'string' ? estTokens(m.content) : estTokens(JSON.stringify(m?.content ?? '')));
  return fitMessages(messages, maxTokens, tok);
}
