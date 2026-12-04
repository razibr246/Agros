// How much Chakra reads and writes per turn, in one place (api/agent.js, useChakra.js, ChakraAgent.jsx read it).
// Long input: a farmer can paste a whole notice, a soil report or a long description, and the last turns of the
// conversation stay in view. Every character still goes through the untrusted-text sandbox, the red-line gate and
// the reply checks (engine/replyCheck.js); the per-hour rate limit in api/agent.js is unchanged.
export const CHAKRA_LIMITS = Object.freeze({
  messageChars: 4000,       // one message typed or pasted (was 600)
  historyTurns: 30,         // earlier turns sent with each message (was 8)
  historyTurnChars: 4000,   // each earlier turn, clipped (was 800)
  historyTotalChars: 60000, // all earlier turns together; the oldest drop first
  replyChars: 8000,         // one answer (was 1500)
  outputTokens: 8192,       // model output budget for one answer (was 700 on the fallback models)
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
