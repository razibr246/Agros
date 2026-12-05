// How much Chakra reads and writes per turn, in one place (api/agent.js, useChakra.js, ChakraAgent.jsx read it).
// Long input: a farmer can paste a whole notice, a soil report or a long description, and the last turns of the
// conversation stay in view. Every character still goes through the untrusted-text sandbox, the red-line gate and
// the reply checks (engine/replyCheck.js); the per-hour rate limit in api/agent.js is unchanged.
export const CHAKRA_LIMITS = Object.freeze({
  messageChars: 12000,       // one message typed or pasted (was 4000; a long notice or soil report fits)
  historyTurns: 80,          // earlier turns sent with each message (was 30)
  historyTurnChars: 8000,    // each earlier turn, clipped (was 4000)
  historyTotalChars: 200000, // all earlier turns together; the oldest drop first (was 60000). Gemini and Claude take
                             // far more; Bangla is token-heavy, so this stays well inside their windows.
  smallModelChars: 48000,    // what the small fallback model (Qwen2.5-72B on Hugging Face, ~32k tokens) is sent in
                             // all, system prompt included; older turns drop first (fitMessages)
  replyChars: 8000,          // one answer (was 1500)
  outputTokens: 8192,        // model output budget for one answer (was 700 on the fallback models)
});

/** Keeps the newest turns that fit: at most `historyTurns`, each clipped, all within `historyTotalChars`. */
export function trimHistory(history, L = CHAKRA_LIMITS) {
  const out = [];
  let total = 0;
  for (const m of (Array.isArray(history) ? history : []).slice(-L.historyTurns).reverse()) {
    const text = String(m?.text ?? '').slice(0, L.historyTurnChars);
    if (!text) continue;
    if (total + text.length > L.historyTotalChars) break;
    total += text.length;
    out.unshift({ ...m, text });
  }
  return out;
}

/**
 * Fits a chat message list into `maxChars`: keeps the system message (first, if any) and the last message (the
 * current question and the app data), then as many of the newest turns in between as fit; older turns drop first.
 * If the last message alone is too long it is clipped from the front of its text, keeping the end, where the app
 * data and language rule sit. Pure; does not change its input.
 */
export function fitMessages(messages, maxChars) {
  const list = Array.isArray(messages) ? messages : [];
  if (!list.length || !(maxChars > 0)) return list.slice();
  const len = (m) => String(m?.content ?? '').length;
  const head = list[0]?.role === 'system' ? [list[0]] : [];
  const middle = list.slice(head.length, -1);
  const last = list[list.length - 1];
  if (last === head[0]) return head;
  let room = maxChars - head.reduce((s, m) => s + len(m), 0) - len(last);
  let tail = last;
  if (room < 0) {
    const keep = Math.max(0, len(last) + room);
    tail = { ...last, content: String(last.content ?? '').slice(-keep) };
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
